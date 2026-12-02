import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { hashPassword } from 'better-auth/crypto';
import { getAuth } from '../../lib/auth';
import {
  getUserById,
  listUsers,
  revokeUserSessions,
  setUserPasswordHash,
  updateUserAccount,
  type UserAccountStatus,
} from '../utils/accessStore';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  hasPermission,
  resolveActorContext,
} from '../utils/authContext';
import {
  appendAuditLog,
  normalizeAddress,
  resolveTenantScope,
  type HeadquartersAddress,
} from './businessIdentity';
import { getCachedPgStore, hydratePgStore, persistPgStore } from '../utils/pgStoreSync';

export type EmploymentStatus = 'TETAP' | 'KONTRAK' | 'FREELANCE' | 'MAGANG';
export type EmployeeStatus = 'ACTIVE' | 'INACTIVE' | 'TERMINATED';

export interface EmployeeRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchId: string;
  nik: string;
  salesCode: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  employmentStatus: EmploymentStatus;
  status: EmployeeStatus;
  joinDate: string;
  employeeAddress: HeadquartersAddress;
  salaryBase: number;
  photo?: any | null;
  hasSystemAccess?: boolean;
  userId?: string | null;
  userRole?: string | null;
  userStatus?: UserAccountStatus | null;
  createdAt: string;
  updatedAt: string;
}

interface EmployeeStoreData {
  employees: EmployeeRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const EMPLOYEE_STORAGE_FILE = path.join(STORAGE_DIR, 'employees.json');

const nowIso = () => new Date().toISOString();

function generateNik(storeEmployees: EmployeeRecord[], dateStr?: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const prefix = `${yyyy}${mm}${dd}`;

  const todayEmployees = storeEmployees.filter((e) => e.nik && e.nik.startsWith(prefix));
  let maxSeq = 0;
  for (const emp of todayEmployees) {
    const seqStr = emp.nik.slice(8);
    const seq = parseInt(seqStr, 10);
    if (!isNaN(seq) && seq > maxSeq) {
      maxSeq = seq;
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(3, '0');
  return `${prefix}${nextSeq}`;
}

function generateSalesCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 4; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

const DEFAULT_EMPLOYEES: EmployeeRecord[] = [
  {
    id: 'emp10001-1111-4111-8111-111111111001',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchId: 'b1000001-1111-4111-8111-111111111101',
    nik: '20261128001',
    salesCode: '8ADE',
    fullName: 'Siti Rahmawati, S.E.',
    email: 'siti.rahma@hizaki.co.id',
    phone: '+62 812-3456-7890',
    department: 'Keuangan & Akuntansi',
    position: 'Finance Manager',
    employmentStatus: 'TETAP',
    status: 'ACTIVE',
    joinDate: '2026-11-28',
    employeeAddress: {
      negara: 'ID',
      provinsi: 'DKI Jakarta',
      kabupatenKota: 'Kota Jakarta Selatan',
      kecamatan: 'Mampang Prapatan',
      kelurahanDesa: 'Pela Mampang',
      kodePos: '12720',
      alamatLengkap: 'Jl. Mampang Prapatan Raya No. 18',
      koordinatPeta: '-6.2411, 106.8242',
    },
    salaryBase: 12500000,
    photo: null,
    createdAt: '2026-11-28T08:00:00.000Z',
    updatedAt: '2026-11-28T15:00:00.000Z',
  },
  {
    id: 'emp10002-1111-4111-8111-111111111002',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchId: 'b1000002-1111-4111-8111-111111111102',
    nik: '20261128002',
    salesCode: '3B9F',
    fullName: 'Budi Santoso',
    email: 'budi.santoso@hizaki.co.id',
    phone: '+62 813-9876-5432',
    department: 'Operasional & Dekorasi',
    position: 'Operations Supervisor',
    employmentStatus: 'TETAP',
    status: 'ACTIVE',
    joinDate: '2026-11-28',
    employeeAddress: {
      negara: 'ID',
      provinsi: 'Jawa Barat',
      kabupatenKota: 'Kota Bandung',
      kecamatan: 'Coblong',
      kelurahanDesa: 'Dago',
      kodePos: '40135',
      alamatLengkap: 'Jl. Dago Asri II No. 12',
      koordinatPeta: '-6.8850, 107.6150',
    },
    salaryBase: 8500000,
    photo: null,
    createdAt: '2026-11-28T08:00:00.000Z',
    updatedAt: '2026-11-28T15:00:00.000Z',
  },
];

function readEmployeeLocalOrSeed(): EmployeeStoreData {
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    if (!fs.existsSync(EMPLOYEE_STORAGE_FILE)) {
      const initial: EmployeeStoreData = { employees: DEFAULT_EMPLOYEES };
      fs.writeFileSync(EMPLOYEE_STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(EMPLOYEE_STORAGE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed.employees || !Array.isArray(parsed.employees)) {
      return { employees: DEFAULT_EMPLOYEES };
    }
    return parsed;
  } catch {
    return { employees: DEFAULT_EMPLOYEES };
  }
}

export async function hydrateEmployeeStore(): Promise<void> {
  await hydratePgStore<EmployeeStoreData>('employees', readEmployeeLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(EMPLOYEE_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  });
}

function readStore(): EmployeeStoreData {
  const cached = getCachedPgStore<EmployeeStoreData>('employees');
  if (cached && Array.isArray(cached.employees)) {
    return cached;
  }
  return readEmployeeLocalOrSeed();
}

function writeStore(data: EmployeeStoreData) {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(EMPLOYEE_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  void persistPgStore('employees', data);
}

export const employeeRouter = Router();

employeeRouter.get('/', async (req: Request, res: Response) => {
  const actor = await resolveActorContext(req);
  const scope = resolveTenantScope(req, actor);
  const store = readStore();
  const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
  const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
  const list = store.employees.filter(
    (e) => e.tenantId === tenantId && (!businessId || e.businessId === businessId)
  );

  try {
    const users = await listUsers();
    const userById = new Map(users.map((u) => [u.id, u]));
    const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));

    const enriched = list.map((emp) => {
      const matched =
        (emp.userId && userById.get(emp.userId)) ||
        (emp.email ? userByEmail.get(emp.email.toLowerCase()) : undefined);

      return {
        ...emp,
        hasSystemAccess: Boolean(matched && matched.status !== 'SUSPENDED'),
        userId: matched ? matched.id : (emp.userId || null),
        userRole: matched ? matched.role : (emp.userRole || null),
        userStatus: matched ? matched.status : (emp.userStatus || null),
      };
    });

    res.json({ employees: enriched });
  } catch {
    res.json({ employees: list });
  }
});

employeeRouter.post('/', async (req: Request, res: Response) => {
  const actor = await resolveActorContext(req);
  if (!hasPermission(actor, 'org_structure:create_business') && actor.role !== 'OWNER' && actor.role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Akses ditolak: Memerlukan izin HR/Admin' });
    return;
  }

  const scope = resolveTenantScope(req, actor);
  const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
  const businessId = scope.ok && scope.businessId ? scope.businessId : DEFAULT_BUSINESS_ID;

  const body = req.body || {};
  const store = readStore();

  const fullName = (body.fullName || '').trim();
  if (!fullName) {
    res.status(400).json({ error: 'Nama lengkap karyawan wajib diisi.' });
    return;
  }

  const email = (body.email || '').trim().toLowerCase();
  const hasSystemAccess = Boolean(body.hasSystemAccess);
  const userRole = String(body.userRole || 'STAFF').trim().toUpperCase();
  const userStatus: UserAccountStatus =
    String(body.userStatus || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
  const password = String(body.password || '');

  if (hasSystemAccess) {
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Email wajib diisi dan valid jika memberikan akses login sistem.' });
      return;
    }
  }

  let linkedUserId: string | null = null;
  let finalUserRole: string | null = null;
  let finalUserStatus: UserAccountStatus | null = null;

  if (hasSystemAccess) {
    const existingUsers = await listUsers();
    const existingUser = existingUsers.find((u) => u.email.toLowerCase() === email);

    if (existingUser) {
      linkedUserId = existingUser.id;
      finalUserRole = userRole || existingUser.role;
      finalUserStatus = userStatus;
      await updateUserAccount(existingUser.id, {
        name: fullName,
        role: finalUserRole,
        department: (body.department || 'Operasional').trim(),
        phone: (body.phone || '').trim(),
        status: userStatus,
      });
      if (password && password.length >= 6) {
        const hashed = await hashPassword(password);
        await setUserPasswordHash(existingUser.id, hashed);
      }
    } else {
      if (password.length < 6) {
        res.status(400).json({ error: 'Kata sandi akun login minimal 6 karakter.' });
        return;
      }
      try {
        const signUpResult = await getAuth().api.signUpEmail({
          body: {
            name: fullName,
            email,
            password,
          },
        });
        linkedUserId = signUpResult?.user?.id || null;
        if (linkedUserId) {
          finalUserRole = userRole;
          finalUserStatus = userStatus;
          await updateUserAccount(linkedUserId, {
            name: fullName,
            role: userRole,
            tenantId,
            businessId,
            status: userStatus,
            department: (body.department || 'Operasional').trim(),
            phone: (body.phone || '').trim(),
          });
        }
      } catch (authErr: any) {
        res.status(400).json({ error: `Gagal membuat akun login: ${authErr?.message || 'Error autentikasi'}` });
        return;
      }
    }
  }

  const joinDate = body.joinDate || new Date().toISOString().split('T')[0];
  const nik = (body.nik || '').trim() || generateNik(store.employees, joinDate);
  const salesCode = (body.salesCode || '').trim() || generateSalesCode();

  const newEmp: EmployeeRecord = {
    id: crypto.randomUUID(),
    tenantId,
    businessId: body.businessId || businessId,
    branchId: body.branchId || 'b1000001-1111-4111-8111-111111111101',
    nik,
    salesCode,
    fullName,
    email,
    phone: (body.phone || '').trim(),
    department: (body.department || 'Operasional').trim(),
    position: (body.position || 'Staff').trim(),
    employmentStatus: body.employmentStatus || 'TETAP',
    status: body.status || 'ACTIVE',
    joinDate,
    employeeAddress: normalizeAddress(body.employeeAddress),
    salaryBase: Number(body.salaryBase) || 0,
    photo: body.photo || null,
    hasSystemAccess: Boolean(linkedUserId && finalUserStatus !== 'SUSPENDED'),
    userId: linkedUserId,
    userRole: finalUserRole,
    userStatus: finalUserStatus,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  store.employees.unshift(newEmp);
  writeStore(store);

  await appendAuditLog({
    id: crypto.randomUUID(),
    tenantId,
    businessId: newEmp.businessId,
    module: 'HR_PAYROLL',
    entityType: 'EMPLOYEE',
    entityId: newEmp.id,
    action: 'CREATE',
    actorId: actor.userId,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    beforeData: {},
    afterData: newEmp as unknown as Record<string, unknown>,
    changedFields: [{ field: 'fullName', label: 'Karyawan Baru', from: '-', to: `${newEmp.nik} (${newEmp.salesCode}) — ${newEmp.fullName}` }],
    createdAt: nowIso(),
  });

  res.status(201).json({ success: true, employee: newEmp });
});

employeeRouter.put('/:id', async (req: Request, res: Response) => {
  const actor = await resolveActorContext(req);
  if (!hasPermission(actor, 'org_structure:create_business') && actor.role !== 'OWNER' && actor.role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Akses ditolak: Memerlukan izin HR/Admin' });
    return;
  }

  const { id } = req.params;
  const body = req.body || {};
  const store = readStore();
  const index = store.employees.findIndex((e) => e.id === id);

  if (index === -1) {
    res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
    return;
  }

  const existing = store.employees[index];
  const nextFullName = body.fullName !== undefined ? body.fullName.trim() : existing.fullName;
  const nextEmail = body.email !== undefined ? body.email.trim().toLowerCase() : existing.email.toLowerCase();
  const nextPhone = body.phone !== undefined ? body.phone.trim() : existing.phone;
  const nextDept = body.department !== undefined ? body.department.trim() : existing.department;
  const nextStatus: EmployeeStatus = body.status || existing.status;

  const users = await listUsers();
  const matchedUser =
    (existing.userId && users.find((u) => u.id === existing.userId)) ||
    (nextEmail && users.find((u) => u.email.toLowerCase() === nextEmail));

  let finalUserId = matchedUser ? matchedUser.id : (existing.userId || null);
  let finalUserRole = existing.userRole || (matchedUser ? matchedUser.role : null);
  let finalUserStatus: UserAccountStatus | null = existing.userStatus || (matchedUser ? matchedUser.status : null);
  let finalHasAccess = existing.hasSystemAccess;

  // Auto-offboarding: if employee status is terminated/inactive, suspend user and revoke sessions
  if (nextStatus === 'TERMINATED' || nextStatus === 'INACTIVE') {
    if (finalUserId) {
      await updateUserAccount(finalUserId, { status: 'SUSPENDED' });
      await revokeUserSessions(finalUserId);
      finalUserStatus = 'SUSPENDED';
      finalHasAccess = false;
    }
  } else if (body.hasSystemAccess !== undefined) {
    if (body.hasSystemAccess) {
      const requestedRole = String(body.userRole || finalUserRole || 'STAFF').trim().toUpperCase();
      const requestedStatus: UserAccountStatus =
        String(body.userStatus || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
      const requestedPassword = String(body.password || '');

      if (!nextEmail || !nextEmail.includes('@')) {
        res.status(400).json({ error: 'Email wajib valid untuk memberikan akses login sistem.' });
        return;
      }

      if (finalUserId) {
        await updateUserAccount(finalUserId, {
          name: nextFullName,
          role: requestedRole,
          department: nextDept,
          phone: nextPhone,
          status: requestedStatus,
        });
        if (requestedPassword && requestedPassword.length >= 6) {
          const hashed = await hashPassword(requestedPassword);
          await setUserPasswordHash(finalUserId, hashed);
        }
        finalUserRole = requestedRole;
        finalUserStatus = requestedStatus;
        finalHasAccess = requestedStatus !== 'SUSPENDED';
      } else {
        if (requestedPassword.length < 6) {
          res.status(400).json({ error: 'Kata sandi minimal 6 karakter untuk akun login baru.' });
          return;
        }
        try {
          const signUpResult = await getAuth().api.signUpEmail({
            body: {
              name: nextFullName,
              email: nextEmail,
              password: requestedPassword,
            },
          });
          finalUserId = signUpResult?.user?.id || null;
          if (finalUserId) {
            await updateUserAccount(finalUserId, {
              name: nextFullName,
              role: requestedRole,
              tenantId: existing.tenantId,
              businessId: existing.businessId,
              status: requestedStatus,
              department: nextDept,
              phone: nextPhone,
            });
            finalUserRole = requestedRole;
            finalUserStatus = requestedStatus;
            finalHasAccess = requestedStatus !== 'SUSPENDED';
          }
        } catch (authErr: any) {
          res.status(400).json({ error: `Gagal membuat akun login: ${authErr?.message || 'Error autentikasi'}` });
          return;
        }
      }
    } else {
      // Access unchecked: suspend linked user account and revoke sessions
      if (finalUserId) {
        await updateUserAccount(finalUserId, { status: 'SUSPENDED' });
        await revokeUserSessions(finalUserId);
        finalUserStatus = 'SUSPENDED';
      }
      finalHasAccess = false;
    }
  }

  const updated: EmployeeRecord = {
    ...existing,
    fullName: nextFullName,
    email: nextEmail,
    phone: nextPhone,
    department: nextDept,
    position: body.position !== undefined ? body.position.trim() : existing.position,
    employmentStatus: body.employmentStatus || existing.employmentStatus,
    status: nextStatus,
    joinDate: body.joinDate || existing.joinDate,
    employeeAddress: body.employeeAddress ? normalizeAddress(body.employeeAddress) : existing.employeeAddress,
    salaryBase: body.salaryBase !== undefined ? Number(body.salaryBase) || 0 : existing.salaryBase,
    photo: body.photo !== undefined ? body.photo : existing.photo,
    salesCode: body.salesCode || existing.salesCode,
    hasSystemAccess: finalHasAccess,
    userId: finalUserId,
    userRole: finalUserRole,
    userStatus: finalUserStatus,
    updatedAt: nowIso(),
  };

  store.employees[index] = updated;
  writeStore(store);

  await appendAuditLog({
    id: crypto.randomUUID(),
    tenantId: existing.tenantId,
    businessId: existing.businessId,
    module: 'HR_PAYROLL',
    entityType: 'EMPLOYEE',
    entityId: updated.id,
    action: 'UPDATE',
    actorId: actor.userId,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    beforeData: existing as unknown as Record<string, unknown>,
    afterData: updated as unknown as Record<string, unknown>,
    changedFields: [{ field: 'fullName', label: 'Ubah Karyawan', from: existing.fullName, to: updated.fullName }],
    createdAt: nowIso(),
  });

  res.json({ success: true, employee: updated });
});

employeeRouter.delete('/:id', async (req: Request, res: Response) => {
  const actor = await resolveActorContext(req);
  if (actor.role !== 'OWNER' && actor.role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Hanya Owner atau Super Admin yang dapat menghapus data karyawan.' });
    return;
  }

  const { id } = req.params;
  const store = readStore();
  const index = store.employees.findIndex((e) => e.id === id);

  if (index === -1) {
    res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
    return;
  }

  const removed = store.employees.splice(index, 1)[0];
  writeStore(store);

  // If removed employee had a user account, suspend it and revoke active sessions
  if (removed.userId) {
    try {
      await updateUserAccount(removed.userId, { status: 'SUSPENDED' });
      await revokeUserSessions(removed.userId);
    } catch {
      // non-fatal
    }
  }

  await appendAuditLog({
    id: crypto.randomUUID(),
    tenantId: removed.tenantId,
    businessId: removed.businessId,
    module: 'HR_PAYROLL',
    entityType: 'EMPLOYEE',
    entityId: removed.id,
    action: 'UPDATE',
    actorId: actor.userId,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    beforeData: removed as unknown as Record<string, unknown>,
    afterData: {},
    changedFields: [{ field: 'status', label: 'Hapus Karyawan', from: removed.fullName, to: 'DELETED' }],
    createdAt: nowIso(),
  });

  res.json({ success: true, message: 'Karyawan berhasil dihapus.' });
});
