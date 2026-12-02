import { Router, type Request, type Response } from 'express';
import { hashPassword } from 'better-auth/crypto';
import { getAuth } from '../../lib/auth';
import {
  countSuperAdmins,
  createRole,
  deleteRole,
  deleteUserAccount,
  getRoleByCode,
  getUserById,
  listRoles,
  listUsers,
  revokeUserSessions,
  setUserPasswordHash,
  updateRole,
  updateUserAccount,
  type UserAccountStatus,
} from '../utils/accessStore';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  resolveActorContext,
} from '../utils/authContext';
import { PERMISSION_CATALOG } from '../utils/permissionsCatalog';
import { listPlatformTenants } from '../utils/platformStore';

function isSuperAdmin(actor: Awaited<ReturnType<typeof resolveActorContext>>): boolean {
  return actor.role === 'SUPER_ADMIN';
}

function canReadUsers(actor: Awaited<ReturnType<typeof resolveActorContext>>): boolean {
  return isSuperAdmin(actor);
}

function canManageUsers(actor: Awaited<ReturnType<typeof resolveActorContext>>): boolean {
  return isSuperAdmin(actor);
}

function canReadRoles(actor: Awaited<ReturnType<typeof resolveActorContext>>): boolean {
  return isSuperAdmin(actor);
}

function canManageRoles(actor: Awaited<ReturnType<typeof resolveActorContext>>): boolean {
  return isSuperAdmin(actor);
}

export function createAccessControlRouter(): Router {
  const router = Router();

  // ── Permission Catalog ───────────────────────────────────────────────────
  router.get('/permissions-catalog', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canReadRoles(actor) && !canReadUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin melihat katalog permission.' });
      return;
    }
    res.json({ data: PERMISSION_CATALOG });
  });

  // ── Roles & Permissions ──────────────────────────────────────────────────
  router.get('/roles', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canReadRoles(actor) && !canReadUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin melihat daftar role.' });
      return;
    }
    try {
      const roles = await listRoles();
      res.json({ data: roles });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat daftar role.' });
    }
  });

  router.post('/roles', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageRoles(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin membuat role baru.' });
      return;
    }

    const codeRaw = String(req.body?.code ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.map((p: unknown) => String(p))
      : [];

    if (!codeRaw || codeRaw.length < 2 || codeRaw.length > 40) {
      res.status(400).json({ error: 'Kode role wajib 2–40 karakter huruf/angka.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Nama role wajib diisi.' });
      return;
    }

    const existing = await getRoleByCode(codeRaw);
    if (existing) {
      res.status(409).json({ error: `Kode role ${codeRaw} sudah digunakan.` });
      return;
    }

    try {
      const created = await createRole({
        code: codeRaw,
        name,
        description,
        permissions,
      });
      res.status(201).json({ data: created });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal membuat role baru.' });
    }
  });

  router.put('/roles/:code', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageRoles(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mengubah role & permission.' });
      return;
    }

    const code = String(req.params.code ?? '').trim().toUpperCase();
    const existing = await getRoleByCode(code);
    if (!existing) {
      res.status(404).json({ error: 'Role tidak ditemukan.' });
      return;
    }

    if (code === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Hanya SUPER_ADMIN yang dapat mengubah role SUPER_ADMIN.' });
      return;
    }

    const name = String(req.body?.name ?? existing.name).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.map((p: unknown) => String(p))
      : existing.permissions;

    if (!name) {
      res.status(400).json({ error: 'Nama role tidak boleh kosong.' });
      return;
    }

    try {
      const updated = await updateRole(code, { name, description, permissions });
      res.json({ data: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memperbarui permission role.' });
    }
  });

  router.delete('/roles/:code', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageRoles(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin menghapus role.' });
      return;
    }

    const code = String(req.params.code ?? '').trim().toUpperCase();
    const existing = await getRoleByCode(code);
    if (!existing) {
      res.status(404).json({ error: 'Role tidak ditemukan.' });
      return;
    }
    if (existing.isSystem) {
      res.status(400).json({ error: 'Role bawaan sistem tidak dapat dihapus.' });
      return;
    }
    if (existing.userCount > 0) {
      res.status(400).json({
        error: `Role ${code} masih dipakai oleh ${existing.userCount} pengguna. Pindahkan pengguna terlebih dahulu.`,
      });
      return;
    }

    const deleted = await deleteRole(code);
    res.json({ ok: deleted });
  });

  // ── Pengguna (Users) ─────────────────────────────────────────────────────
  router.get('/users', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canReadUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin melihat daftar pengguna.' });
      return;
    }

    try {
      const users = await listUsers();
      res.json({ data: users });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat daftar pengguna.' });
    }
  });

  router.post('/users', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin menambah pengguna baru.' });
      return;
    }

    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const role = String(req.body?.role ?? 'STAFF').trim().toUpperCase();
    const department = String(req.body?.department ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    const notes = String(req.body?.notes ?? '').trim();
    const status: UserAccountStatus =
      String(req.body?.status ?? 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    if (role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Hanya SUPER_ADMIN yang dapat membuat akun SUPER_ADMIN.' });
      return;
    }

    const roleRecord = await getRoleByCode(role);
    if (!roleRecord) {
      res.status(400).json({ error: `Role ${role} tidak terdaftar.` });
      return;
    }

    const targetTenantId =
      String(req.body?.tenantId ?? actor.tenantId ?? DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
    const allTenants = await listPlatformTenants();
    if (!allTenants.some((t) => t.id === targetTenantId)) {
      res.status(400).json({ error: 'Tenant tujuan tidak ditemukan.' });
      return;
    }

    const existingUsers = await listUsers();
    if (existingUsers.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: `Email ${email} sudah terdaftar.` });
      return;
    }

    try {
      const signUpResult = await getAuth().api.signUpEmail({
        body: {
          name,
          email,
          password,
        },
      });

      const createdUserId = signUpResult?.user?.id;
      if (!createdUserId) {
        res.status(500).json({ error: 'Gagal membuat akun pengguna pada Better Auth.' });
        return;
      }

      const updated = await updateUserAccount(createdUserId, {
        name,
        role,
        tenantId: targetTenantId,
        businessId: actor.businessId || DEFAULT_BUSINESS_ID,
        status,
        department,
        phone,
        notes,
      });

      res.status(201).json({ data: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Gagal mendaftarkan pengguna baru.' });
    }
  });

  router.put('/users/:id', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mengubah data pengguna.' });
      return;
    }

    const userId = String(req.params.id ?? '').trim();
    const target = await getUserById(userId);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : target.name;
    const nextRole =
      req.body?.role !== undefined ? String(req.body.role).trim().toUpperCase() : target.role;
    const nextStatus: UserAccountStatus =
      req.body?.status !== undefined
        ? String(req.body.status).toUpperCase() === 'SUSPENDED'
          ? 'SUSPENDED'
          : 'ACTIVE'
        : target.status;

    if (nextName.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }

    const roleRecord = await getRoleByCode(nextRole);
    if (!roleRecord) {
      res.status(400).json({ error: `Role ${nextRole} tidak ditemukan.` });
      return;
    }

    if ((target.role === 'SUPER_ADMIN' || nextRole === 'SUPER_ADMIN') && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Hanya SUPER_ADMIN yang dapat mengubah akun SUPER_ADMIN.' });
      return;
    }

    if (userId === actor.userId && nextStatus === 'SUSPENDED') {
      res.status(400).json({ error: 'Anda tidak dapat menangguhkan akun Anda sendiri yang sedang login.' });
      return;
    }

    if (target.role === 'SUPER_ADMIN' && (nextRole !== 'SUPER_ADMIN' || nextStatus === 'SUSPENDED')) {
      const superCount = await countSuperAdmins();
      if (superCount <= 1) {
        res.status(400).json({ error: 'Minimal harus ada 1 akun SUPER_ADMIN aktif di sistem.' });
        return;
      }
    }

    let nextTenantId = target.tenantId;
    if (req.body?.tenantId !== undefined) {
      nextTenantId = String(req.body.tenantId).trim();
      const allTenants = await listPlatformTenants();
      if (!allTenants.some((t) => t.id === nextTenantId)) {
        res.status(400).json({ error: 'Tenant tujuan tidak ditemukan.' });
        return;
      }
    }

    try {
      const updated = await updateUserAccount(userId, {
        name: nextName,
        role: nextRole,
        tenantId: nextTenantId,
        status: nextStatus,
        department:
          req.body?.department !== undefined ? String(req.body.department).trim() : target.department,
        phone: req.body?.phone !== undefined ? String(req.body.phone).trim() : target.phone,
        notes: req.body?.notes !== undefined ? String(req.body.notes).trim() : target.notes,
      });
      res.json({ data: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memperbarui data pengguna.' });
    }
  });

  router.post('/users/:id/reset-password', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mereset kata sandi pengguna.' });
      return;
    }

    const userId = String(req.params.id ?? '').trim();
    const target = await getUserById(userId);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Hanya SUPER_ADMIN yang dapat mereset kata sandi SUPER_ADMIN.' });
      return;
    }

    const newPassword = String(req.body?.newPassword ?? '');
    const revokeSessions = req.body?.revokeSessions !== false;
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    try {
      const hashed = await hashPassword(newPassword);
      await setUserPasswordHash(userId, hashed);
      if (revokeSessions && userId !== actor.userId) {
        await revokeUserSessions(userId);
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal mereset kata sandi pengguna.' });
    }
  });

  router.post('/users/:id/revoke-sessions', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin mencabut sesi pengguna.' });
      return;
    }

    const userId = String(req.params.id ?? '').trim();
    if (userId === actor.userId) {
      res.status(400).json({ error: 'Gunakan tombol Keluar untuk mengakhiri sesi Anda sendiri.' });
      return;
    }

    await revokeUserSessions(userId);
    res.json({ ok: true });
  });

  router.delete('/users/:id', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!canManageUsers(actor)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin menghapus pengguna.' });
      return;
    }

    const userId = String(req.params.id ?? '').trim();
    const target = await getUserById(userId);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    if (userId === actor.userId) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan login.' });
      return;
    }

    if (target.role === 'SUPER_ADMIN') {
      if (actor.role !== 'SUPER_ADMIN') {
        res.status(403).json({ error: 'Hanya SUPER_ADMIN yang dapat menghapus akun SUPER_ADMIN.' });
        return;
      }
      const superCount = await countSuperAdmins();
      if (superCount <= 1) {
        res.status(400).json({ error: 'Minimal harus ada 1 akun SUPER_ADMIN aktif di sistem.' });
        return;
      }
    }

    const ok = await deleteUserAccount(userId);
    res.json({ ok });
  });

  return router;
}
