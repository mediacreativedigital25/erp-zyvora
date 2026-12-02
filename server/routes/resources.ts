import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  resolveActorContext,
} from '../utils/authContext';
import { resolveTenantScope } from './businessIdentity';
import { readScheduleStore, writeScheduleStore } from './schedules';
import { getCachedPgStore, hydratePgStore, persistPgStore } from '../utils/pgStoreSync';

export type ResourceCategory =
  | 'TIM_CREW'
  | 'PERALATAN'
  | 'KENDARAAN'
  | 'RUANGAN_VENUE';

export type ResourceStatus = 'PLANNED' | 'READY' | 'DEPLOYED' | 'COMPLETED';

export interface ResourceItemInput {
  id: string;
  category: ResourceCategory;
  referenceId?: string;
  referenceCode?: string;
  resourceName: string;
  roleOrSpec: string;
  quantity: number;
  unit: string;
  picName: string;
  picPhone: string;
  notes: string;
}

export interface ResourceAllocationRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // Format: RSCYYYYMM00001
  allocationDate: string; // YYYY-MM-DD

  // Authoritative reference from saved Schedule (No Jadwal BK...)
  scheduleId: string;
  scheduleCode: string;
  scheduleDate: string;
  invoiceCode: string;
  orderCode: string;
  quotationCode: string;
  eventTitle: string;
  companyName: string;
  clientName: string;
  customerContactName: string;
  customerPhone: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime: string;
  eventEndTime: string;
  eventDuration: string;
  projectLocation: string;
  eventAddressSummary: string;
  eventParticipantCount: number | '';

  // Resource allocation specifics
  coordinatorName: string;
  coordinatorPhone: string;
  warehouseId: string;
  warehouseName: string;
  items: ResourceItemInput[];
  notes: string;
  status: ResourceStatus;
  completedAt?: string | null;
  completedBy?: string;
  completionNotes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface ResourceStoreData {
  resources: ResourceAllocationRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const RESOURCE_STORAGE_FILE = path.join(STORAGE_DIR, 'resources.json');

const ALLOWED_CATEGORIES: ResourceCategory[] = [
  'TIM_CREW',
  'PERALATAN',
  'KENDARAAN',
  'RUANGAN_VENUE',
];

const ALLOWED_STATUSES: ResourceStatus[] = [
  'PLANNED',
  'READY',
  'DEPLOYED',
  'COMPLETED',
];

const nowIso = () => new Date().toISOString();

function readResourceLocalOrSeed(): ResourceStoreData {
  try {
    if (!fs.existsSync(RESOURCE_STORAGE_FILE)) {
      const initial: ResourceStoreData = { resources: [] };
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(RESOURCE_STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(RESOURCE_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as ResourceStoreData;
    if (!Array.isArray(parsed?.resources)) {
      return { resources: [] };
    }
    return parsed;
  } catch {
    return { resources: [] };
  }
}

export async function hydrateResourceStore(): Promise<void> {
  await hydratePgStore<ResourceStoreData>('resources', readResourceLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(RESOURCE_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
  });
}

export function readResourceStore(): ResourceStoreData {
  const cached = getCachedPgStore<ResourceStoreData>('resources');
  if (cached && Array.isArray(cached.resources)) {
    return cached;
  }
  return readResourceLocalOrSeed();
}

export function writeResourceStore(store: ResourceStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(RESOURCE_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
  void persistPgStore('resources', store);
}

export function generateNextResourceCode(
  existingCodes: string[],
  referenceDateStr?: string
): string {
  let dateObj = new Date();
  if (referenceDateStr && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateStr)) {
    const parsed = new Date(`${referenceDateStr}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) dateObj = parsed;
  }
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const prefix = `RSC${yyyy}${mm}`;

  let maxSeq = 0;
  for (const code of existingCodes) {
    if (code && code.startsWith(prefix)) {
      const tail = code.slice(prefix.length);
      if (/^\d+$/.test(tail)) {
        const parsed = parseInt(tail, 10);
        if (!Number.isNaN(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(5, '0')}`;
}

function sanitizeItems(rawItems: unknown): ResourceItemInput[] {
  if (!Array.isArray(rawItems)) return [];
  const normalized: ResourceItemInput[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const resourceName = String(item.resourceName ?? '').trim().slice(0, 180);
    if (!resourceName) continue;
    const rawCat = String(item.category ?? 'TIM_CREW').trim().toUpperCase() as ResourceCategory;
    const category = ALLOWED_CATEGORIES.includes(rawCat) ? rawCat : 'TIM_CREW';
    const qtyNum = Number(item.quantity);
    const quantity = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(qtyNum, 100000) : 1;

    normalized.push({
      id: String(item.id || `ri-${crypto.randomUUID()}`).slice(0, 64),
      category,
      referenceId: item.referenceId ? String(item.referenceId).trim().slice(0, 80) : undefined,
      referenceCode: item.referenceCode ? String(item.referenceCode).trim().slice(0, 60) : undefined,
      resourceName,
      roleOrSpec: String(item.roleOrSpec ?? '').trim().slice(0, 180),
      quantity,
      unit: String(item.unit ?? 'Unit').trim().slice(0, 40) || 'Unit',
      picName: String(item.picName ?? '').trim().slice(0, 120),
      picPhone: String(item.picPhone ?? '').trim().slice(0, 40),
      notes: String(item.notes ?? '').trim().slice(0, 300),
    });
  }
  return normalized;
}

export function createResourcesRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readResourceStore();
      let list = store.resources.filter(
        (r) => r.tenantId === tenantId && r.businessId === businessId
      );

      const scheduleIdFilter = String(req.query.scheduleId || '').trim();
      if (scheduleIdFilter) {
        list = list.filter((r) => r.scheduleId === scheduleIdFilter);
      }

      const statusFilter = String(req.query.status || '').trim().toUpperCase();
      if (statusFilter && ALLOWED_STATUSES.includes(statusFilter as ResourceStatus)) {
        list = list.filter((r) => r.status === statusFilter);
      }

      list = list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ resources: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar alokasi resource.',
      });
    }
  });

  router.get('/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readResourceStore();
      const existingCodes = store.resources
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .map((r) => r.code);

      const allocationDate = String(req.query.allocationDate || '');
      const code = generateNextResourceCode(existingCodes, allocationDate);
      res.json({ code });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor resource.',
      });
    }
  });

  router.post('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin menambahkan alokasi resource.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const scheduleId = String(body.scheduleId ?? '').trim();
      const scheduleCode = String(body.scheduleCode ?? '').trim();

      if (!scheduleId && !scheduleCode) {
        res.status(400).json({
          error: 'Nomor Jadwal (BK...) wajib dipilih terlebih dahulu.',
        });
        return;
      }

      // Resolve authoritative Schedule from saved Jadwal store
      const scheduleStore = readScheduleStore();
      const linkedSchedule = scheduleStore.schedules.find(
        (s) =>
          s.tenantId === tenantId &&
          s.businessId === businessId &&
          ((scheduleId && s.id === scheduleId) || (scheduleCode && s.code === scheduleCode))
      );

      if (!linkedSchedule) {
        res.status(404).json({
          error: 'Data No. Jadwal tersimpan tidak ditemukan untuk tenant/bisnis ini.',
        });
        return;
      }

      const items = sanitizeItems(body.items);
      if (items.length === 0) {
        res.status(400).json({
          error: 'Minimal satu item resource (Tim/Peralatan/Kendaraan/Ruangan) wajib ditambahkan.',
        });
        return;
      }

      const rawDate = String(body.allocationDate ?? '').trim();
      const allocationDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);

      const rawStatus = String(body.status ?? 'PLANNED').trim().toUpperCase() as ResourceStatus;
      const status = ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : 'PLANNED';

      const store = readResourceStore();
      const existingCodes = store.resources
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .map((r) => r.code);

      const code = generateNextResourceCode(existingCodes, allocationDate);
      const timestamp = nowIso();

      const addressSummary =
        [
          linkedSchedule.eventAddressDetail,
          linkedSchedule.eventVillage ? `Desa/Kel. ${linkedSchedule.eventVillage}` : '',
          linkedSchedule.eventDistrict ? `Kec. ${linkedSchedule.eventDistrict}` : '',
          linkedSchedule.eventRegency,
          linkedSchedule.eventProvince,
          linkedSchedule.eventPostalCode,
        ]
          .filter(Boolean)
          .join(', ') ||
        linkedSchedule.customerAddress ||
        '-';

      const created: ResourceAllocationRecord = {
        id: `res-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code,
        allocationDate,

        scheduleId: linkedSchedule.id,
        scheduleCode: linkedSchedule.code,
        scheduleDate: linkedSchedule.scheduleDate,
        invoiceCode: linkedSchedule.invoiceCode,
        orderCode: linkedSchedule.orderCode,
        quotationCode: linkedSchedule.quotationCode,
        eventTitle: linkedSchedule.eventTitle,
        companyName: linkedSchedule.companyName,
        clientName: linkedSchedule.clientName,
        customerContactName: linkedSchedule.customerContactName,
        customerPhone: linkedSchedule.customerPhone,
        eventStartDate: linkedSchedule.eventStartDate,
        eventEndDate: linkedSchedule.eventEndDate,
        eventStartTime: linkedSchedule.eventStartTime,
        eventEndTime: linkedSchedule.eventEndTime,
        eventDuration: linkedSchedule.eventDuration,
        projectLocation: linkedSchedule.projectLocation,
        eventAddressSummary: addressSummary,
        eventParticipantCount: linkedSchedule.eventParticipantCount,

        coordinatorName: String(body.coordinatorName ?? '').trim().slice(0, 120),
        coordinatorPhone: String(body.coordinatorPhone ?? '').trim().slice(0, 40),
        warehouseId: String(body.warehouseId ?? '').trim().slice(0, 80),
        warehouseName: String(body.warehouseName ?? '').trim().slice(0, 160),
        items,
        notes: String(body.notes ?? '').trim().slice(0, 500),
        status,
        completedAt: status === 'COMPLETED' ? timestamp : null,
        completedBy: status === 'COMPLETED' ? actor.name : '',
        completionNotes: '',
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.resources.unshift(created);
      writeResourceStore(store);

      if (status === 'COMPLETED') {
        const schStore = readScheduleStore();
        const schIdx = schStore.schedules.findIndex(
          (s) =>
            s.id === created.scheduleId &&
            s.tenantId === tenantId &&
            s.businessId === businessId
        );
        if (schIdx !== -1 && schStore.schedules[schIdx].status !== 'COMPLETED') {
          schStore.schedules[schIdx] = {
            ...schStore.schedules[schIdx],
            status: 'COMPLETED',
            updatedAt: timestamp,
          };
          writeScheduleStore(schStore);
        }
      }

      res.status(201).json({ resource: created });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan alokasi resource.',
      });
    }
  });

  router.put('/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin memperbarui alokasi resource.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readResourceStore();
      const idx = store.resources.findIndex(
        (r) =>
          r.id === req.params.id &&
          r.tenantId === tenantId &&
          r.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Data alokasi resource tidak ditemukan.' });
        return;
      }

      const current = store.resources[idx];
      const body = (req.body ?? {}) as Record<string, unknown>;

      let nextItems = current.items;
      if (body.items !== undefined) {
        const sanitized = sanitizeItems(body.items);
        if (sanitized.length === 0) {
          res.status(400).json({
            error: 'Minimal satu item resource wajib ada.',
          });
          return;
        }
        nextItems = sanitized;
      }

      let nextStatus = current.status;
      if (body.status !== undefined) {
        const rawStatus = String(body.status).trim().toUpperCase() as ResourceStatus;
        if (!ALLOWED_STATUSES.includes(rawStatus)) {
          res.status(400).json({ error: 'Status resource tidak valid.' });
          return;
        }
        nextStatus = rawStatus;
      }

      let nextDate = current.allocationDate;
      if (body.allocationDate !== undefined) {
        const rawDate = String(body.allocationDate).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
          nextDate = rawDate;
        }
      }

      const timestamp = nowIso();
      const updated: ResourceAllocationRecord = {
        ...current,
        allocationDate: nextDate,
        coordinatorName:
          body.coordinatorName !== undefined
            ? String(body.coordinatorName).trim().slice(0, 120)
            : current.coordinatorName,
        coordinatorPhone:
          body.coordinatorPhone !== undefined
            ? String(body.coordinatorPhone).trim().slice(0, 40)
            : current.coordinatorPhone,
        warehouseId:
          body.warehouseId !== undefined
            ? String(body.warehouseId).trim().slice(0, 80)
            : current.warehouseId,
        warehouseName:
          body.warehouseName !== undefined
            ? String(body.warehouseName).trim().slice(0, 160)
            : current.warehouseName,
        notes:
          body.notes !== undefined
            ? String(body.notes).trim().slice(0, 500)
            : current.notes,
        completionNotes:
          body.completionNotes !== undefined
            ? String(body.completionNotes).trim().slice(0, 500)
            : current.completionNotes || '',
        completedAt:
          nextStatus === 'COMPLETED'
            ? current.completedAt || timestamp
            : nextStatus !== current.status
            ? null
            : current.completedAt || null,
        completedBy:
          nextStatus === 'COMPLETED'
            ? current.completedBy || actor.name
            : nextStatus !== current.status
            ? ''
            : current.completedBy || '',
        items: nextItems,
        status: nextStatus,
        updatedAt: timestamp,
      };

      store.resources[idx] = updated;
      writeResourceStore(store);

      if (nextStatus === 'COMPLETED') {
        const schStore = readScheduleStore();
        const schIdx = schStore.schedules.findIndex(
          (s) =>
            s.id === updated.scheduleId &&
            s.tenantId === tenantId &&
            s.businessId === businessId
        );
        if (schIdx !== -1 && schStore.schedules[schIdx].status !== 'COMPLETED') {
          schStore.schedules[schIdx] = {
            ...schStore.schedules[schIdx],
            status: 'COMPLETED',
            updatedAt: timestamp,
          };
          writeScheduleStore(schStore);
        }
      }

      res.json({ resource: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui alokasi resource.',
      });
    }
  });

  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin menghapus alokasi resource.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readResourceStore();
      const idx = store.resources.findIndex(
        (r) =>
          r.id === req.params.id &&
          r.tenantId === tenantId &&
          r.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Data alokasi resource tidak ditemukan.' });
        return;
      }

      store.resources.splice(idx, 1);
      writeResourceStore(store);

      res.json({ success: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus alokasi resource.',
      });
    }
  });

  return router;
}
