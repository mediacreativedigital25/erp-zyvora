import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  hasPermission,
  resolveActorContext,
} from '../utils/authContext';
import { getStorageMode, getSupabaseAdminClient } from '../utils/supabaseClient';
import {
  appendAuditLog,
  EMPTY_ADDRESS,
  listBusinessesByTenant,
  normalizeAddress,
  resolveTenantScope,
  type HeadquartersAddress,
} from './businessIdentity';
import { listBranchesByTenant } from './organizationStructure';
import { readInventoryStore } from '../utils/inventoryStockStore';

export type WarehouseType = 'UTAMA' | 'TRANSIT' | 'PRODUKSI' | 'RETUR' | 'SHOWROOM';
export type WarehouseStatus = 'ACTIVE' | 'INACTIVE';

const VALID_WAREHOUSE_TYPES: WarehouseType[] = [
  'UTAMA',
  'TRANSIT',
  'PRODUKSI',
  'RETUR',
  'SHOWROOM',
];

const WAREHOUSE_READ_PERMISSIONS = [
  'org_structure:read',
  'inventory:read',
  'inventory:manage',
  'sales:read',
  'sales:manage',
  'purchasing:read',
  'purchasing:manage',
  'ops:read',
  'ops:manage',
];

export interface WarehouseRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchId: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: WarehouseType;
  warehouseAddress: HeadquartersAddress;
  picName: string;
  picPhone: string;
  status: WarehouseStatus;
  createdAt: string;
  updatedAt: string;
}

interface WarehouseStoreData {
  warehouses: WarehouseRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const WAREHOUSE_STORAGE_FILE = path.join(STORAGE_DIR, 'warehouses.json');

const nowIso = () => new Date().toISOString();

const DEFAULT_WAREHOUSES: WarehouseRecord[] = [
  {
    id: 'w1000001-1111-4111-8111-111111111001',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchId: 'b1000001-1111-4111-8111-111111111101',
    warehouseCode: 'WH-JKT-01',
    warehouseName: 'Gudang Utama Logistik & Dekorasi Jakarta',
    warehouseType: 'UTAMA',
    warehouseAddress: {
      negara: 'ID',
      provinsi: 'DKI Jakarta',
      kabupatenKota: 'Kota Jakarta Selatan',
      kecamatan: 'Kebayoran Baru',
      kelurahanDesa: 'Senayan',
      kodePos: '12190',
      alamatLengkap: 'Jl. Jend. Sudirman Kav. 52-53, Gudang Logistik B2',
      koordinatPeta: '-6.2255, 106.8095',
    },
    picName: 'Ahmad Fauzi',
    picPhone: '+62 812-9988-7766',
    status: 'ACTIVE',
    createdAt: '2024-01-10T08:00:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
  {
    id: 'w1000002-1111-4111-8111-111111111002',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchId: 'b1000002-1111-4111-8111-111111111102',
    warehouseCode: 'WH-BDG-01',
    warehouseName: 'Gudang Transit & Display Bandung',
    warehouseType: 'TRANSIT',
    warehouseAddress: {
      negara: 'ID',
      provinsi: 'Jawa Barat',
      kabupatenKota: 'Kota Bandung',
      kecamatan: 'Coblong',
      kelurahanDesa: 'Dago',
      kodePos: '40135',
      alamatLengkap: 'Jl. Ir. H. Juanda No. 88 Gudang Belakang',
      koordinatPeta: '-6.8852, 107.6138',
    },
    picName: 'Hendra Setiawan',
    picPhone: '+62 813-4455-6677',
    status: 'ACTIVE',
    createdAt: '2024-06-15T09:00:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
];

let memoryWarehouseStore: WarehouseStoreData | null = null;

function readLocalWarehouseStore(): WarehouseStoreData {
  if (memoryWarehouseStore) return memoryWarehouseStore;
  try {
    if (fs.existsSync(WAREHOUSE_STORAGE_FILE)) {
      const raw = fs.readFileSync(WAREHOUSE_STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<WarehouseStoreData>;
      if (parsed && Array.isArray(parsed.warehouses)) {
        memoryWarehouseStore = { warehouses: parsed.warehouses };
        return memoryWarehouseStore;
      }
    }
  } catch {
    // Fallback
  }

  memoryWarehouseStore = { warehouses: DEFAULT_WAREHOUSES.map((w) => ({ ...w })) };
  return memoryWarehouseStore;
}

function writeLocalWarehouseStore(next: WarehouseStoreData): void {
  memoryWarehouseStore = next;
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(WAREHOUSE_STORAGE_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore
  }
}

function mapSupabaseWarehouse(row: Record<string, unknown>): WarehouseRecord {
  const rawType = String(row.warehouse_type ?? 'UTAMA').trim().toUpperCase() as WarehouseType;
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    businessId: String(row.business_id),
    branchId: String(row.branch_id ?? ''),
    warehouseCode: String(row.warehouse_code ?? ''),
    warehouseName: String(row.warehouse_name ?? ''),
    warehouseType: VALID_WAREHOUSE_TYPES.includes(rawType) ? rawType : 'UTAMA',
    warehouseAddress: normalizeAddress(row.warehouse_address ?? EMPTY_ADDRESS),
    picName: String(row.pic_name ?? ''),
    picPhone: String(row.pic_phone ?? ''),
    status: String(row.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  };
}

async function listWarehousesByTenant(tenantId: string): Promise<WarehouseRecord[]> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('warehouses')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('warehouse_code', { ascending: true });

    if (!error && data) {
      return data.map((row) => mapSupabaseWarehouse(row as Record<string, unknown>));
    }
  }

  return readLocalWarehouseStore()
    .warehouses.filter((w) => w.tenantId === tenantId)
    .sort((a, b) => a.warehouseCode.localeCompare(b.warehouseCode));
}

async function findWarehouseById(tenantId: string, warehouseId: string): Promise<WarehouseRecord | null> {
  const list = await listWarehousesByTenant(tenantId);
  return list.find((w) => w.id === warehouseId) ?? null;
}

function canReadWarehouses(actor: Parameters<typeof hasPermission>[0]): boolean {
  return WAREHOUSE_READ_PERMISSIONS.some((perm) => hasPermission(actor, perm));
}

function canManageWarehouses(actor: Parameters<typeof hasPermission>[0]): boolean {
  return (
    hasPermission(actor, 'org_structure:create_business') ||
    hasPermission(actor, 'inventory:manage')
  );
}

export function createWarehouseRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!canReadWarehouses(actor)) {
        res.status(403).json({ error: 'Akses ditolak untuk melihat data Gudang.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const [warehouses, branches, businesses] = await Promise.all([
        listWarehousesByTenant(scope.tenantId),
        listBranchesByTenant(scope.tenantId).catch(() => []),
        listBusinessesByTenant(scope.tenantId).catch(() => []),
      ]);

      res.json({
        data: {
          warehouses,
          branches: branches.map((b) => ({
            id: b.id,
            businessId: b.businessId,
            branchCode: b.branchCode,
            branchName: b.branchName,
            status: b.status,
          })),
          businesses: businesses.map((biz) => ({
            businessId: biz.businessId,
            businessCode: biz.businessCode,
            businessName: biz.businessName,
            businessStatus: biz.businessStatus,
          })),
          storageMode: getStorageMode(),
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar Gudang.',
      });
    }
  });

  router.post('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!canManageWarehouses(actor)) {
        res.status(403).json({ error: 'Akses ditolak: Role Anda tidak memiliki izin mengelola Gudang.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const businessId = String(body.businessId ?? '').trim();
      const branchId = String(body.branchId ?? '').trim();
      const warehouseCode = String(body.warehouseCode ?? '').trim().toUpperCase();
      const warehouseName = String(body.warehouseName ?? '').trim();
      const rawType = String(body.warehouseType ?? 'UTAMA').trim().toUpperCase() as WarehouseType;
      const warehouseAddress = normalizeAddress(body.warehouseAddress ?? EMPTY_ADDRESS);
      const picName = String(body.picName ?? '').trim();
      const picPhone = String(body.picPhone ?? '').trim();
      const status = String(body.status ?? 'ACTIVE').trim().toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

      const fieldErrors: Record<string, string> = {};
      if (!businessId) fieldErrors.businessId = 'Business induk wajib dipilih.';
      if (!branchId) fieldErrors.branchId = 'Cabang terkait wajib dipilih.';
      if (!warehouseCode || !/^[A-Z0-9-]{2,20}$/.test(warehouseCode)) {
        fieldErrors.warehouseCode = 'Kode Gudang harus 2–20 karakter alfanumerik huruf besar atau tanda hubung.';
      }
      if (!warehouseName || warehouseName.length < 2) {
        fieldErrors.warehouseName = 'Nama Gudang minimal 2 karakter.';
      }
      if (!VALID_WAREHOUSE_TYPES.includes(rawType)) {
        fieldErrors.warehouseType = 'Jenis Gudang tidak valid.';
      }
      if (!warehouseAddress.provinsi || !warehouseAddress.kabupatenKota || !warehouseAddress.alamatLengkap) {
        fieldErrors['warehouseAddress.alamatLengkap'] = 'Alamat lengkap Gudang dari provinsi hingga detail jalan wajib diisi.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({ error: 'Periksa kembali data Gudang.', fieldErrors });
        return;
      }

      const existingList = await listWarehousesByTenant(scope.tenantId);
      if (existingList.some((w) => w.warehouseCode.toUpperCase() === warehouseCode)) {
        res.status(400).json({ error: `Kode Gudang "${warehouseCode}" sudah terdaftar.` });
        return;
      }

      const newId = crypto.randomUUID();
      const timestamp = nowIso();
      const record: WarehouseRecord = {
        id: newId,
        tenantId: scope.tenantId,
        businessId,
        branchId,
        warehouseCode,
        warehouseName,
        warehouseType: rawType,
        warehouseAddress,
        picName,
        picPhone,
        status,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const supabase = getSupabaseAdminClient();
      if (supabase) {
        const { error } = await supabase.from('warehouses').insert({
          id: record.id,
          tenant_id: record.tenantId,
          business_id: record.businessId,
          branch_id: record.branchId,
          warehouse_code: record.warehouseCode,
          warehouse_name: record.warehouseName,
          warehouse_type: record.warehouseType,
          warehouse_address: record.warehouseAddress,
          pic_name: record.picName,
          pic_phone: record.picPhone,
          status: record.status,
          created_at: record.createdAt,
          updated_at: record.updatedAt,
        });
        if (error) {
          throw new Error(`Gagal menyimpan Gudang ke Supabase: ${error.message}`);
        }
      }

      const store = readLocalWarehouseStore();
      store.warehouses.push(record);
      writeLocalWarehouseStore(store);

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: scope.tenantId,
        businessId,
        module: 'INVENTORY_WAREHOUSE',
        entityType: 'ORG_WAREHOUSE',
        entityId: record.id,
        action: 'CREATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {},
        afterData: record as unknown as Record<string, unknown>,
        changedFields: [
          { field: 'warehouseCode', label: 'Gudang Baru', from: '-', to: `${warehouseCode} — ${warehouseName}` },
        ],
        createdAt: timestamp,
      });

      res.status(201).json({
        data: record,
        message: `Gudang "${warehouseName}" (${warehouseCode}) berhasil ditambahkan.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan Gudang.',
      });
    }
  });

  router.put('/:warehouseId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!canManageWarehouses(actor)) {
        res.status(403).json({ error: 'Akses ditolak: Role Anda tidak memiliki izin memperbarui Gudang.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const warehouseId = String(req.params.warehouseId || '').trim();
      if (!warehouseId) {
        res.status(400).json({ error: 'ID Gudang tidak valid.' });
        return;
      }

      const current = await findWarehouseById(scope.tenantId, warehouseId);
      if (!current) {
        res.status(404).json({ error: 'Gudang tidak ditemukan.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const businessId = String(body.businessId ?? current.businessId).trim();
      const branchId = String(body.branchId ?? current.branchId).trim();
      const warehouseName = String(body.warehouseName ?? current.warehouseName).trim();
      const rawType = String(body.warehouseType ?? current.warehouseType).trim().toUpperCase() as WarehouseType;
      const warehouseAddress = normalizeAddress(body.warehouseAddress ?? current.warehouseAddress);
      const picName = String(body.picName ?? current.picName).trim();
      const picPhone = String(body.picPhone ?? current.picPhone).trim();
      const status = String(body.status ?? current.status).trim().toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

      const fieldErrors: Record<string, string> = {};
      if (!businessId) fieldErrors.businessId = 'Business induk wajib dipilih.';
      if (!branchId) fieldErrors.branchId = 'Cabang terkait wajib dipilih.';
      if (!warehouseName || warehouseName.length < 2) {
        fieldErrors.warehouseName = 'Nama Gudang minimal 2 karakter.';
      }
      if (!VALID_WAREHOUSE_TYPES.includes(rawType)) {
        fieldErrors.warehouseType = 'Jenis Gudang tidak valid.';
      }
      if (!warehouseAddress.provinsi || !warehouseAddress.kabupatenKota || !warehouseAddress.alamatLengkap) {
        fieldErrors['warehouseAddress.alamatLengkap'] = 'Alamat lengkap Gudang dari provinsi hingga detail jalan wajib diisi.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({ error: 'Periksa kembali data Gudang.', fieldErrors });
        return;
      }

      const timestamp = nowIso();
      const updated: WarehouseRecord = {
        ...current,
        businessId,
        branchId,
        warehouseName,
        warehouseType: rawType,
        warehouseAddress,
        picName,
        picPhone,
        status,
        updatedAt: timestamp,
      };

      const supabase = getSupabaseAdminClient();
      if (supabase) {
        const { error } = await supabase
          .from('warehouses')
          .update({
            business_id: updated.businessId,
            branch_id: updated.branchId,
            warehouse_name: updated.warehouseName,
            warehouse_type: updated.warehouseType,
            warehouse_address: updated.warehouseAddress,
            pic_name: updated.picName,
            pic_phone: updated.picPhone,
            status: updated.status,
            updated_at: updated.updatedAt,
          })
          .eq('id', warehouseId)
          .eq('tenant_id', scope.tenantId);

        if (error) {
          throw new Error(`Gagal memperbarui Gudang di Supabase: ${error.message}`);
        }
      }

      const store = readLocalWarehouseStore();
      const idx = store.warehouses.findIndex((w) => w.tenantId === scope.tenantId && w.id === warehouseId);
      if (idx >= 0) {
        store.warehouses[idx] = updated;
      } else {
        store.warehouses.push(updated);
      }
      writeLocalWarehouseStore(store);

      const changedFields: Array<{ field: string; label: string; from: string; to: string }> = [];
      if (current.warehouseName !== updated.warehouseName) {
        changedFields.push({ field: 'warehouseName', label: 'Nama Gudang', from: current.warehouseName, to: updated.warehouseName });
      }
      if (current.branchId !== updated.branchId) {
        changedFields.push({ field: 'branchId', label: 'Cabang Terkait', from: current.branchId, to: updated.branchId });
      }
      if (current.warehouseType !== updated.warehouseType) {
        changedFields.push({ field: 'warehouseType', label: 'Jenis Gudang', from: current.warehouseType, to: updated.warehouseType });
      }
      if (current.status !== updated.status) {
        changedFields.push({ field: 'status', label: 'Status', from: current.status, to: updated.status });
      }

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: scope.tenantId,
        businessId: updated.businessId,
        module: 'INVENTORY_WAREHOUSE',
        entityType: 'ORG_WAREHOUSE',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: current as unknown as Record<string, unknown>,
        afterData: updated as unknown as Record<string, unknown>,
        changedFields: changedFields.length > 0
          ? changedFields
          : [{ field: 'updatedAt', label: 'Pembaruan Gudang', from: current.updatedAt, to: updated.updatedAt }],
        createdAt: timestamp,
      });

      res.json({
        data: updated,
        message: `Gudang "${updated.warehouseName}" berhasil diperbarui.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui Gudang.',
      });
    }
  });

  router.delete('/:warehouseId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!canManageWarehouses(actor)) {
        res.status(403).json({ error: 'Akses ditolak: Role Anda tidak memiliki izin menghapus Gudang.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const warehouseId = String(req.params.warehouseId || '').trim();
      if (!warehouseId) {
        res.status(400).json({ error: 'ID Gudang tidak valid.' });
        return;
      }

      const current = await findWarehouseById(scope.tenantId, warehouseId);
      if (!current) {
        res.status(404).json({ error: 'Gudang tidak ditemukan.' });
        return;
      }

      const invStore = readInventoryStore();
      const hasBalances = invStore.balances.some(
        (b) => b.tenantId === scope.tenantId && b.warehouseId === warehouseId && Number(b.qty) !== 0
      );
      const hasHistory =
        invStore.movements.some((m) => m.tenantId === scope.tenantId && m.warehouseId === warehouseId) ||
        invStore.receipts.some((r) => r.tenantId === scope.tenantId && r.warehouseId === warehouseId) ||
        invStore.issues.some((i) => i.tenantId === scope.tenantId && i.warehouseId === warehouseId) ||
        invStore.adjustments.some((a) => a.tenantId === scope.tenantId && a.warehouseId === warehouseId) ||
        invStore.transfers.some(
          (t) =>
            t.tenantId === scope.tenantId &&
            (t.fromWarehouseId === warehouseId || t.toWarehouseId === warehouseId)
        );

      if (hasBalances || hasHistory) {
        res.status(400).json({
          error: `Gudang "${current.warehouseName}" sudah memiliki saldo atau riwayat transaksi stok. Ubah statusnya menjadi Nonaktif sebagai gantinya.`,
        });
        return;
      }

      const supabase = getSupabaseAdminClient();
      if (supabase) {
        const { error } = await supabase
          .from('warehouses')
          .delete()
          .eq('id', warehouseId)
          .eq('tenant_id', scope.tenantId);

        if (error) {
          throw new Error(`Gagal menghapus Gudang dari Supabase: ${error.message}`);
        }
      }

      const store = readLocalWarehouseStore();
      store.warehouses = store.warehouses.filter(
        (w) => !(w.tenantId === scope.tenantId && w.id === warehouseId)
      );
      writeLocalWarehouseStore(store);

      const timestamp = nowIso();
      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: scope.tenantId,
        businessId: current.businessId,
        module: 'INVENTORY_WAREHOUSE',
        entityType: 'ORG_WAREHOUSE',
        entityId: current.id,
        action: 'STATUS_CHANGE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: current as unknown as Record<string, unknown>,
        afterData: {},
        changedFields: [
          { field: 'warehouseCode', label: 'Hapus Gudang', from: `${current.warehouseCode} — ${current.warehouseName}`, to: 'DELETED' },
        ],
        createdAt: timestamp,
      });

      res.json({
        message: `Gudang "${current.warehouseName}" (${current.warehouseCode}) berhasil dihapus.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus Gudang.',
      });
    }
  });

  return router;
}
