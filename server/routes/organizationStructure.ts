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
  createBusinessWithAutoCode,
  DATE_REGEX,
  EMAIL_REGEX,
  EMPTY_ADDRESS,
  EMPTY_BRANDING,
  EMPTY_TAX_INFO,
  fetchBusinessByScope,
  listBusinessesByTenant,
  listOrganizationAuditLogs,
  normalizeAddress,
  peekNextBusinessCode,
  persistBusinessUpdate,
  resolveTenantScope,
  VALID_STATUSES,
  VALID_TYPES,
  type AuditFieldChange,
  type BusinessIdentityRecord,
  type BusinessStatus,
  type BusinessType,
  type HeadquartersAddress,
} from './businessIdentity';
import { validateRegionHierarchy } from '../../src/components/business-management/legal/legalOptions';

export type OrgUnitStatus = 'ACTIVE' | 'INACTIVE';

export type LocationCategory =
  | 'OFFICE'
  | 'OUTLET'
  | 'STUDIO'
  | 'VENUE'
  | 'SERVICE_POINT';

export const VALID_ORG_UNIT_STATUSES: OrgUnitStatus[] = ['ACTIVE', 'INACTIVE'];
export const VALID_LOCATION_CATEGORIES: LocationCategory[] = [
  'OFFICE',
  'OUTLET',
  'STUDIO',
  'VENUE',
  'SERVICE_POINT',
];

export interface TenantOrganizationSummary {
  tenantId: string;
  tenantCode: string;
  tenantName: string;
  tier: 'STARTER' | 'PRO' | 'ENTERPRISE';
  status: OrgUnitStatus;
}

export interface BranchRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchCode: string;
  branchName: string;
  isHeadquarters: boolean;
  negara: string;
  province: string;
  city: string;
  district: string;
  village: string;
  postalCode: string;
  address: string;
  mapCoordinate: string;
  branchAddress: HeadquartersAddress;
  phone: string;
  email: string;
  managerName: string;
  status: OrgUnitStatus;
  historicalTransactionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocationRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchId: string;
  locationCode: string;
  locationName: string;
  locationType: LocationCategory;
  floorOrZone: string;
  addressDetail: string;
  picName: string;
  picPhone: string;
  status: OrgUnitStatus;
  historicalTransactionCount: number;
  createdAt: string;
  updatedAt: string;
}

interface OrganizationStoreData {
  tenants: TenantOrganizationSummary[];
  branches: BranchRecord[];
  locations: LocationRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const ORG_STORAGE_FILE = path.join(STORAGE_DIR, 'organization-structure.json');

const UNIT_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{1,19}$/;
const WAREHOUSE_KEYWORDS_REGEX = /\b(warehouse|gudang|storage\s*depot|inventory\s*hub)\b/i;

const nowIso = () => new Date().toISOString();

const DEFAULT_TENANTS: TenantOrganizationSummary[] = [
  {
    tenantId: DEFAULT_TENANT_ID,
    tenantCode: 'TNT-001',
    tenantName: 'Hizaki Enterprise Group',
    tier: 'ENTERPRISE',
    status: 'ACTIVE',
  },
];

const SECOND_BUSINESS_ID = '8a1b2c3d-4e5f-4a6b-9c7d-0e1f2a3b4c5d';
const BRANCH_JKT_ID = 'b1000001-1111-4111-8111-111111111101';
const BRANCH_BDG_ID = 'b1000002-1111-4111-8111-111111111102';
const BRANCH_DPK_ID = 'b1000003-1111-4111-8111-111111111103';

const DEFAULT_BRANCHES: BranchRecord[] = [
  {
    id: BRANCH_JKT_ID,
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchCode: 'BR-JKT-01',
    branchName: 'Cabang Utama Jakarta Selatan',
    isHeadquarters: true,
    negara: 'ID',
    province: 'DKI Jakarta',
    city: 'Kota Jakarta Selatan',
    district: 'Kebayoran Baru',
    village: 'Senayan',
    postalCode: '12190',
    address: 'Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A',
    mapCoordinate: '-6.2255, 106.8095',
    branchAddress: {
      negara: 'ID',
      provinsi: 'DKI Jakarta',
      kabupatenKota: 'Kota Jakarta Selatan',
      kecamatan: 'Kebayoran Baru',
      kelurahanDesa: 'Senayan',
      kodePos: '12190',
      alamatLengkap: 'Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A',
      koordinatPeta: '-6.2255, 106.8095',
    },
    phone: '+62 21-5150-8820',
    email: 'jakarta@hizakiwedding.id',
    managerName: 'Iklas Padli',
    status: 'ACTIVE',
    historicalTransactionCount: 142,
    createdAt: '2024-01-10T08:00:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
  {
    id: BRANCH_BDG_ID,
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchCode: 'BR-BDG-01',
    branchName: 'Cabang Operasional Bandung',
    isHeadquarters: false,
    negara: 'ID',
    province: 'Jawa Barat',
    city: 'Kota Bandung',
    district: 'Coblong',
    village: 'Dago',
    postalCode: '40135',
    address: 'Jl. Ir. H. Juanda No. 88',
    mapCoordinate: '-6.8852, 107.6138',
    branchAddress: {
      negara: 'ID',
      provinsi: 'Jawa Barat',
      kabupatenKota: 'Kota Bandung',
      kecamatan: 'Coblong',
      kelurahanDesa: 'Dago',
      kodePos: '40135',
      alamatLengkap: 'Jl. Ir. H. Juanda No. 88',
      koordinatPeta: '-6.8852, 107.6138',
    },
    phone: '+62 22-4209-1122',
    email: 'bandung@hizakiwedding.id',
    managerName: 'Raka Pratama',
    status: 'ACTIVE',
    historicalTransactionCount: 28,
    createdAt: '2024-06-15T09:00:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
  {
    id: BRANCH_DPK_ID,
    tenantId: DEFAULT_TENANT_ID,
    businessId: SECOND_BUSINESS_ID,
    branchCode: 'BR-DPK-01',
    branchName: 'Cabang Produksi & Dekorasi Depok',
    isHeadquarters: true,
    negara: 'ID',
    province: 'Jawa Barat',
    city: 'Kota Depok',
    district: 'Beji',
    village: 'Kemiri Muka',
    postalCode: '16423',
    address: 'Jl. Margonda Raya No. 210',
    mapCoordinate: '',
    branchAddress: {
      negara: 'ID',
      provinsi: 'Jawa Barat',
      kabupatenKota: 'Kota Depok',
      kecamatan: 'Beji',
      kelurahanDesa: 'Kemiri Muka',
      kodePos: '16423',
      alamatLengkap: 'Jl. Margonda Raya No. 210',
      koordinatPeta: '',
    },
    phone: '+62 21-7721-9090',
    email: 'depok.dekor@hizakiwedding.id',
    managerName: 'Dimas Aditya',
    status: 'ACTIVE',
    historicalTransactionCount: 37,
    createdAt: '2024-09-01T08:30:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
];

const DEFAULT_LOCATIONS: LocationRecord[] = [
  {
    id: 'c2000001-1111-4111-8111-111111111201',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchId: BRANCH_JKT_ID,
    locationCode: 'LOC-SCBD-01',
    locationName: 'Kantor Operasional & Konsultasi SCBD',
    locationType: 'OFFICE',
    floorOrZone: 'Lantai 12 Suite A',
    addressDetail: 'Gedung SCBD Suite 12A, Senayan, Kebayoran Baru',
    picName: 'Nadia Kusuma',
    picPhone: '+62 812-3456-7891',
    status: 'ACTIVE',
    historicalTransactionCount: 98,
    createdAt: '2024-01-10T08:15:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
  {
    id: 'c2000002-1111-4111-8111-111111111202',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchId: BRANCH_JKT_ID,
    locationCode: 'LOC-KMG-02',
    locationName: 'Bridal Gallery & Client Lounge Kemang',
    locationType: 'OUTLET',
    floorOrZone: 'Lantai 1–2',
    addressDetail: 'Jl. Kemang Raya No. 45B, Mampang Prapatan',
    picName: 'Sinta Larasati',
    picPhone: '+62 812-8877-5544',
    status: 'ACTIVE',
    historicalTransactionCount: 44,
    createdAt: '2024-03-20T10:00:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
  {
    id: 'c2000003-1111-4111-8111-111111111203',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    branchId: BRANCH_BDG_ID,
    locationCode: 'LOC-DGO-01',
    locationName: 'Studio Konsultasi & Fitting Dago',
    locationType: 'STUDIO',
    floorOrZone: 'Paviliun Timur',
    addressDetail: 'Jl. Ir. H. Juanda No. 88, Dago, Bandung',
    picName: 'Raka Pratama',
    picPhone: '+62 813-2200-4455',
    status: 'ACTIVE',
    historicalTransactionCount: 28,
    createdAt: '2024-06-15T09:15:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
  {
    id: 'c2000004-1111-4111-8111-111111111204',
    tenantId: DEFAULT_TENANT_ID,
    businessId: SECOND_BUSINESS_ID,
    branchId: BRANCH_DPK_ID,
    locationCode: 'LOC-MRG-01',
    locationName: 'Studio Desain & Mockup Pelaminan Margonda',
    locationType: 'STUDIO',
    floorOrZone: 'Area Display Utama',
    addressDetail: 'Jl. Margonda Raya No. 210, Beji, Depok',
    picName: 'Dimas Aditya',
    picPhone: '+62 812-9001-3344',
    status: 'ACTIVE',
    historicalTransactionCount: 37,
    createdAt: '2024-09-01T08:45:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
  {
    id: 'c2000005-1111-4111-8111-111111111205',
    tenantId: DEFAULT_TENANT_ID,
    businessId: SECOND_BUSINESS_ID,
    branchId: BRANCH_DPK_ID,
    locationCode: 'LOC-BKS-02',
    locationName: 'Venue Showcase Bekasi Barat',
    locationType: 'VENUE',
    floorOrZone: 'Hall A',
    addressDetail: 'Jl. Ahmad Yani Kav. 9, Bekasi Selatan',
    picName: 'Tari Putri',
    picPhone: '+62 815-1100-7766',
    status: 'INACTIVE',
    historicalTransactionCount: 0,
    createdAt: '2025-02-01T10:00:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
  },
];

let memoryOrgStore: OrganizationStoreData | null = null;

function readLocalOrgStore(): OrganizationStoreData {
  if (memoryOrgStore) return memoryOrgStore;
  try {
    if (fs.existsSync(ORG_STORAGE_FILE)) {
      const raw = fs.readFileSync(ORG_STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<OrganizationStoreData>;
      if (parsed && Array.isArray(parsed.branches) && Array.isArray(parsed.locations)) {
        memoryOrgStore = {
          tenants:
            Array.isArray(parsed.tenants) && parsed.tenants.length > 0
              ? parsed.tenants
              : DEFAULT_TENANTS.map((t) => ({ ...t })),
          branches: parsed.branches.map((b) => normalizeBranchRecord(b)),
          locations: parsed.locations,
        };
        return memoryOrgStore;
      }
    }
  } catch {
    // Fallback to seeded in-memory structure
  }

  memoryOrgStore = {
    tenants: DEFAULT_TENANTS.map((t) => ({ ...t })),
    branches: DEFAULT_BRANCHES.map((b) => ({ ...b })),
    locations: DEFAULT_LOCATIONS.map((l) => ({ ...l })),
  };
  return memoryOrgStore;
}

function writeLocalOrgStore(next: OrganizationStoreData): void {
  memoryOrgStore = next;
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(ORG_STORAGE_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // Keep memory store active if disk write is unavailable
  }
}

async function fetchTenantSummary(tenantId: string): Promise<TenantOrganizationSummary> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('tenants')
      .select('id, tenant_code, tenant_name, tier, status')
      .eq('id', tenantId)
      .maybeSingle();

    if (!error && data) {
      return {
        tenantId: String(data.id),
        tenantCode: String(data.tenant_code),
        tenantName: String(data.tenant_name),
        tier: String(data.tier || 'ENTERPRISE') as TenantOrganizationSummary['tier'],
        status: String(data.status || 'ACTIVE') === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      };
    }
  }

  const store = readLocalOrgStore();
  return (
    store.tenants.find((t) => t.tenantId === tenantId) || {
      tenantId,
      tenantCode: 'TNT-001',
      tenantName: 'Hizaki Enterprise Group',
      tier: 'ENTERPRISE',
      status: 'ACTIVE',
    }
  );
}

function normalizeBranchRecord(raw: BranchRecord): BranchRecord {
  const rawAddr = raw.branchAddress || {
    negara: raw.negara || 'ID',
    provinsi: raw.province || '',
    kabupatenKota: raw.city || '',
    kecamatan: raw.district || '',
    kelurahanDesa: raw.village || '',
    kodePos: raw.postalCode || '',
    alamatLengkap: raw.address || '',
    koordinatPeta: raw.mapCoordinate || '',
  };
  const addr = normalizeAddress(rawAddr);
  return {
    ...raw,
    negara: addr.negara,
    province: addr.provinsi,
    city: addr.kabupatenKota,
    district: addr.kecamatan,
    village: addr.kelurahanDesa,
    postalCode: addr.kodePos,
    address: addr.alamatLengkap,
    mapCoordinate: addr.koordinatPeta,
    branchAddress: addr,
  };
}

function mapSupabaseBranch(row: Record<string, unknown>): BranchRecord {
  const addrObj =
    row.branch_address && typeof row.branch_address === 'object'
      ? (row.branch_address as Record<string, unknown>)
      : {};
  const addr = normalizeAddress({
    negara: row.country ?? addrObj.negara ?? 'ID',
    provinsi: row.province ?? addrObj.provinsi ?? '',
    kabupatenKota: row.city ?? addrObj.kabupatenKota ?? '',
    kecamatan: row.district ?? addrObj.kecamatan ?? '',
    kelurahanDesa: row.village ?? addrObj.kelurahanDesa ?? '',
    kodePos: row.postal_code ?? addrObj.kodePos ?? '',
    alamatLengkap: row.address ?? addrObj.alamatLengkap ?? '',
    koordinatPeta: row.map_coordinate ?? addrObj.koordinatPeta ?? '',
  });
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    businessId: String(row.business_id),
    branchCode: String(row.branch_code ?? ''),
    branchName: String(row.branch_name ?? ''),
    isHeadquarters: Boolean(row.is_headquarters),
    negara: addr.negara,
    province: addr.provinsi,
    city: addr.kabupatenKota,
    district: addr.kecamatan,
    village: addr.kelurahanDesa,
    postalCode: addr.kodePos,
    address: addr.alamatLengkap,
    mapCoordinate: addr.koordinatPeta,
    branchAddress: addr,
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    managerName: String(row.manager_name ?? ''),
    status: String(row.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    historicalTransactionCount: Math.max(0, Number(row.historical_transaction_count) || 0),
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  };
}

function mapSupabaseLocation(row: Record<string, unknown>): LocationRecord {
  const rawType = String(row.location_type ?? 'OFFICE').toUpperCase() as LocationCategory;
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    businessId: String(row.business_id),
    branchId: String(row.branch_id),
    locationCode: String(row.location_code ?? ''),
    locationName: String(row.location_name ?? ''),
    locationType: VALID_LOCATION_CATEGORIES.includes(rawType) ? rawType : 'OFFICE',
    floorOrZone: String(row.floor_or_zone ?? ''),
    addressDetail: String(row.address_detail ?? ''),
    picName: String(row.pic_name ?? ''),
    picPhone: String(row.pic_phone ?? ''),
    status: String(row.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    historicalTransactionCount: Math.max(0, Number(row.historical_transaction_count) || 0),
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  };
}

export async function listBranchesByTenant(tenantId: string): Promise<BranchRecord[]> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('branches')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('branch_code', { ascending: true });

    if (error) {
      throw new Error(`Gagal memuat data Branch dari Supabase: ${error.message}`);
    }
    return (data || []).map((r) => mapSupabaseBranch(r as Record<string, unknown>));
  }

  return readLocalOrgStore()
    .branches.filter((b) => b.tenantId === tenantId)
    .sort((a, b) => a.branchCode.localeCompare(b.branchCode));
}

async function listLocationsByTenant(tenantId: string): Promise<LocationRecord[]> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('locations')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('location_code', { ascending: true });

    if (error) {
      throw new Error(`Gagal memuat data Location dari Supabase: ${error.message}`);
    }
    return (data || []).map((r) => mapSupabaseLocation(r as Record<string, unknown>));
  }

  return readLocalOrgStore()
    .locations.filter((l) => l.tenantId === tenantId)
    .sort((a, b) => a.locationCode.localeCompare(b.locationCode));
}

async function persistBranchCreate(branch: BranchRecord): Promise<BranchRecord> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('branches')
      .insert({
        id: branch.id,
        tenant_id: branch.tenantId,
        business_id: branch.businessId,
        branch_code: branch.branchCode,
        branch_name: branch.branchName,
        is_headquarters: branch.isHeadquarters,
        country: branch.negara,
        province: branch.province,
        city: branch.city,
        district: branch.district,
        village: branch.village,
        postal_code: branch.postalCode,
        address: branch.address,
        map_coordinate: branch.mapCoordinate,
        branch_address: branch.branchAddress,
        phone: branch.phone,
        email: branch.email,
        manager_name: branch.managerName,
        status: branch.status,
        historical_transaction_count: branch.historicalTransactionCount,
        created_at: branch.createdAt,
        updated_at: branch.updatedAt,
      })
      .select('*')
      .single();

    if (error) {
      throw new Error(`Gagal menyimpan Branch ke Supabase: ${error.message}`);
    }
    return mapSupabaseBranch(data as Record<string, unknown>);
  }

  const store = readLocalOrgStore();
  writeLocalOrgStore({
    ...store,
    branches: [...store.branches, branch],
  });
  return branch;
}

async function persistBranchUpdate(
  branch: BranchRecord,
  cascadeLocationsBusinessId?: string
): Promise<BranchRecord> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('branches')
      .update({
        business_id: branch.businessId,
        branch_code: branch.branchCode,
        branch_name: branch.branchName,
        is_headquarters: branch.isHeadquarters,
        country: branch.negara,
        province: branch.province,
        city: branch.city,
        district: branch.district,
        village: branch.village,
        postal_code: branch.postalCode,
        address: branch.address,
        map_coordinate: branch.mapCoordinate,
        branch_address: branch.branchAddress,
        phone: branch.phone,
        email: branch.email,
        manager_name: branch.managerName,
        status: branch.status,
        updated_at: branch.updatedAt,
      })
      .eq('tenant_id', branch.tenantId)
      .eq('id', branch.id)
      .select('*')
      .single();

    if (error) {
      throw new Error(`Gagal memperbarui Branch di Supabase: ${error.message}`);
    }

    if (cascadeLocationsBusinessId) {
      const { error: locErr } = await supabase
        .from('locations')
        .update({
          business_id: cascadeLocationsBusinessId,
          updated_at: branch.updatedAt,
        })
        .eq('tenant_id', branch.tenantId)
        .eq('branch_id', branch.id);
      if (locErr) {
        throw new Error(`Gagal menyelaraskan Business pada Location turunan: ${locErr.message}`);
      }
    }

    return mapSupabaseBranch(data as Record<string, unknown>);
  }

  const store = readLocalOrgStore();
  const nextBranches = store.branches.map((b) =>
    b.tenantId === branch.tenantId && b.id === branch.id ? branch : b
  );
  const nextLocations = cascadeLocationsBusinessId
    ? store.locations.map((loc) =>
        loc.tenantId === branch.tenantId && loc.branchId === branch.id
          ? { ...loc, businessId: cascadeLocationsBusinessId, updatedAt: branch.updatedAt }
          : loc
      )
    : store.locations;

  writeLocalOrgStore({
    ...store,
    branches: nextBranches,
    locations: nextLocations,
  });
  return branch;
}

async function persistLocationCreate(location: LocationRecord): Promise<LocationRecord> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('locations')
      .insert({
        id: location.id,
        tenant_id: location.tenantId,
        business_id: location.businessId,
        branch_id: location.branchId,
        location_code: location.locationCode,
        location_name: location.locationName,
        location_type: location.locationType,
        floor_or_zone: location.floorOrZone,
        address_detail: location.addressDetail,
        pic_name: location.picName,
        pic_phone: location.picPhone,
        status: location.status,
        historical_transaction_count: location.historicalTransactionCount,
        created_at: location.createdAt,
        updated_at: location.updatedAt,
      })
      .select('*')
      .single();

    if (error) {
      throw new Error(`Gagal menyimpan Location ke Supabase: ${error.message}`);
    }
    return mapSupabaseLocation(data as Record<string, unknown>);
  }

  const store = readLocalOrgStore();
  writeLocalOrgStore({
    ...store,
    locations: [...store.locations, location],
  });
  return location;
}

async function persistLocationUpdate(location: LocationRecord): Promise<LocationRecord> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('locations')
      .update({
        business_id: location.businessId,
        branch_id: location.branchId,
        location_code: location.locationCode,
        location_name: location.locationName,
        location_type: location.locationType,
        floor_or_zone: location.floorOrZone,
        address_detail: location.addressDetail,
        pic_name: location.picName,
        pic_phone: location.picPhone,
        status: location.status,
        updated_at: location.updatedAt,
      })
      .eq('tenant_id', location.tenantId)
      .eq('id', location.id)
      .select('*')
      .single();

    if (error) {
      throw new Error(`Gagal memperbarui Location di Supabase: ${error.message}`);
    }
    return mapSupabaseLocation(data as Record<string, unknown>);
  }

  const store = readLocalOrgStore();
  const nextLocations = store.locations.map((l) =>
    l.tenantId === location.tenantId && l.id === location.id ? location : l
  );
  writeLocalOrgStore({
    ...store,
    locations: nextLocations,
  });
  return location;
}

function isWarehouseViolation(rawType: string, rawName: string, body: Record<string, unknown>): boolean {
  const normalizedType = rawType.trim().toUpperCase();
  if (
    normalizedType === 'WAREHOUSE' ||
    normalizedType === 'GUDANG' ||
    normalizedType === 'INVENTORY_WAREHOUSE' ||
    Boolean(body.isWarehouse)
  ) {
    return true;
  }
  if (WAREHOUSE_KEYWORDS_REGEX.test(rawName)) {
    return true;
  }
  return false;
}

function diffSimpleRecord(
  fields: { key: string; label: string }[],
  before: Record<string, unknown>,
  after: Record<string, unknown>
): AuditFieldChange[] {
  const changes: AuditFieldChange[] = [];
  for (const item of fields) {
    const fromVal = String(before[item.key] ?? '');
    const toVal = String(after[item.key] ?? '');
    if (fromVal !== toVal) {
      changes.push({
        field: item.key,
        label: item.label,
        from: fromVal,
        to: toVal,
      });
    }
  }
  return changes;
}

const COORDINATE_REGEX = /^-?\d{1,2}(?:\.\d+)?\s*,\s*-?\d{1,3}(?:\.\d+)?$/;

function parseAndValidateBranchAddress(
  body: Record<string, unknown>,
  fallback?: BranchRecord
): { ok: true; data: HeadquartersAddress } | { ok: false; fieldErrors: Record<string, string> } {
  const addrPayload =
    body.branchAddress && typeof body.branchAddress === 'object'
      ? (body.branchAddress as Record<string, unknown>)
      : null;

  const pick = (nestedKey: keyof HeadquartersAddress, flatKeys: string[], fallbackVal: string) => {
    if (addrPayload && addrPayload[nestedKey] !== undefined) {
      return String(addrPayload[nestedKey] ?? '').trim();
    }
    for (const fk of flatKeys) {
      if (body[fk] !== undefined) {
        return String(body[fk] ?? '').trim();
      }
    }
    return fallbackVal;
  };

  const addr: HeadquartersAddress = {
    negara: pick('negara', ['negara', 'country'], fallback?.negara ?? '').toUpperCase(),
    provinsi: pick('provinsi', ['provinsi', 'province'], fallback?.province ?? ''),
    kabupatenKota: pick('kabupatenKota', ['kabupatenKota', 'city'], fallback?.city ?? ''),
    kecamatan: pick('kecamatan', ['kecamatan', 'district'], fallback?.district ?? ''),
    kelurahanDesa: pick('kelurahanDesa', ['kelurahanDesa', 'village'], fallback?.village ?? ''),
    kodePos: pick('kodePos', ['kodePos', 'postalCode'], fallback?.postalCode ?? ''),
    alamatLengkap: pick(
      'alamatLengkap',
      ['alamatLengkap', 'address'],
      fallback?.address ?? ''
    ),
    koordinatPeta: pick(
      'koordinatPeta',
      ['koordinatPeta', 'mapCoordinate'],
      fallback?.mapCoordinate ?? ''
    ),
  };

  const fieldErrors: Record<string, string> = {};
  const regionErrors = validateRegionHierarchy(addr);
  for (const [k, msg] of Object.entries(regionErrors)) {
    fieldErrors[`branchAddress.${k}`] = msg;
  }

  if (!addr.kodePos) {
    fieldErrors['branchAddress.kodePos'] = 'Kode Pos Branch wajib diisi.';
  } else if (addr.negara === 'ID' && !/^\d{5}$/.test(addr.kodePos)) {
    fieldErrors['branchAddress.kodePos'] = 'Kode Pos Indonesia harus 5 digit angka.';
  } else if (addr.kodePos.length < 3 || addr.kodePos.length > 12) {
    fieldErrors['branchAddress.kodePos'] = 'Kode Pos harus 3–12 karakter.';
  }

  if (!addr.alamatLengkap) {
    fieldErrors['branchAddress.alamatLengkap'] =
      'Alamat jalan, nomor, atau detail lokasi Branch wajib diisi.';
  } else if (addr.alamatLengkap.length < 5 || addr.alamatLengkap.length > 500) {
    fieldErrors['branchAddress.alamatLengkap'] =
      'Alamat detail Branch harus 5–500 karakter.';
  }

  if (addr.koordinatPeta) {
    if (addr.koordinatPeta.length > 255) {
      fieldErrors['branchAddress.koordinatPeta'] =
        'Titik koordinat / link Google Maps maksimal 255 karakter.';
    } else if (/^(javascript|data|vbscript):/i.test(addr.koordinatPeta)) {
      fieldErrors['branchAddress.koordinatPeta'] = 'Skema tautan peta tidak diizinkan.';
    } else if (!COORDINATE_REGEX.test(addr.koordinatPeta)) {
      try {
        const parsed = new URL(addr.koordinatPeta);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          fieldErrors['branchAddress.koordinatPeta'] =
            'Link Google Maps harus menggunakan protokol http atau https.';
        }
      } catch {
        fieldErrors['branchAddress.koordinatPeta'] =
          'Masukkan koordinat (mis. -6.2255, 106.8095) atau URL Google Maps yang valid.';
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }
  return { ok: true, data: addr };
}

export function createOrganizationStructureRouter(): Router {
  const router = Router();

  // 1. Hierarchical Organization Tree (Tenant -> Business -> Branch -> Location)
  router.get('/tree', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk melihat Struktur Organisasi.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const [tenant, businesses, branches, locations] = await Promise.all([
        fetchTenantSummary(scope.tenantId),
        listBusinessesByTenant(scope.tenantId),
        listBranchesByTenant(scope.tenantId),
        listLocationsByTenant(scope.tenantId),
      ]);

      res.json({
        data: {
          tenant,
          businesses,
          branches,
          locations,
          stats: {
            businessCount: businesses.length,
            activeBusinessCount: businesses.filter((b) => b.businessStatus === 'ACTIVE').length,
            branchCount: branches.length,
            activeBranchCount: branches.filter((b) => b.status === 'ACTIVE').length,
            locationCount: locations.length,
            activeLocationCount: locations.filter((l) => l.status === 'ACTIVE').length,
          },
          storageMode: getStorageMode(),
        },
        permissions: actor.permissions,
        role: actor.role,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat Struktur Organisasi.',
      });
    }
  });

  function summarizeBusinessRecord(
    biz: BusinessIdentityRecord,
    branches: BranchRecord[],
    locations: LocationRecord[]
  ) {
    const bizBranches = branches.filter((br) => br.businessId === biz.businessId);
    const bizLocations = locations.filter((loc) => loc.businessId === biz.businessId);
    const branchTxSum = bizBranches.reduce(
      (sum, br) => sum + (Number(br.historicalTransactionCount) || 0),
      0
    );
    const historicalTransactionCount = Math.max(
      Number(biz.historicalTransactionCount) || 0,
      branchTxSum
    );
    return {
      ...biz,
      branchCount: bizBranches.length,
      activeBranchCount: bizBranches.filter((br) => br.status === 'ACTIVE').length,
      locationCount: bizLocations.length,
      historicalTransactionCount,
      canAcceptNewTransactions: biz.businessStatus === 'ACTIVE',
      branches: bizBranches,
    };
  }

  // 1b. List Businesses within Tenant (Daftar Business)
  router.get('/businesses', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk melihat Daftar Business.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const [tenant, businesses, branches, locations] = await Promise.all([
        fetchTenantSummary(scope.tenantId),
        listBusinessesByTenant(scope.tenantId),
        listBranchesByTenant(scope.tenantId),
        listLocationsByTenant(scope.tenantId),
      ]);

      const nextAutoBusinessCode = await peekNextBusinessCode(scope.tenantId, tenant.tenantCode);
      const summaries = businesses.map((biz) =>
        summarizeBusinessRecord(biz, branches, locations)
      );

      res.json({
        data: {
          tenant,
          businesses: summaries,
          allBranches: branches,
          nextAutoBusinessCode,
          storageMode: getStorageMode(),
        },
        permissions: actor.permissions,
        role: actor.role,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat Daftar Business.',
      });
    }
  });

  // 1c. Get Single Business Detail & Connected Branches
  router.get('/businesses/:businessId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:read')) {
        res.status(403).json({ error: 'Anda tidak memiliki izin melihat detail Business.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const targetBusinessId = String(req.params.businessId || '').trim();
      const biz = await fetchBusinessByScope(scope.tenantId, targetBusinessId);
      if (!biz) {
        res.status(404).json({ error: 'Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const [branches, locations] = await Promise.all([
        listBranchesByTenant(scope.tenantId),
        listLocationsByTenant(scope.tenantId),
      ]);

      res.json({
        data: {
          ...summarizeBusinessRecord(biz, branches, locations),
          canAccessHistory: true,
        },
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat detail Business.',
      });
    }
  });

  // 1d. Transaction Eligibility Check for Downstream Modules (inactive Business blocks new tx, preserves history access)
  router.get(
    '/businesses/:businessId/transaction-eligibility',
    async (req: Request, res: Response) => {
      try {
        const actor = await resolveActorContext(req);
        if (!hasPermission(actor, 'org_structure:read')) {
          res.status(403).json({ error: 'Akses ditolak.' });
          return;
        }

        const scope = resolveTenantScope(req, actor);
        if (!scope.ok) {
          res.status(403).json({ error: scope.message });
          return;
        }

        const targetBusinessId = String(req.params.businessId || '').trim();
        const biz = await fetchBusinessByScope(scope.tenantId, targetBusinessId);
        if (!biz) {
          res.status(404).json({ error: 'Business tidak ditemukan dalam scope Tenant ini.' });
          return;
        }

        const allowed = biz.businessStatus === 'ACTIVE';
        const enforce = String(req.query.enforce || '').toLowerCase() === 'true';
        const consumerModule = String(req.query.module || 'TRANSACTION').trim().toUpperCase();

        if (!allowed && enforce) {
          res.status(409).json({
            error: `Business "${biz.businessName}" (${biz.businessCode}) berstatus ${biz.businessStatus} sehingga tidak dapat menerima transaksi baru (${consumerModule}). Histori transaksi tetap dapat diakses.`,
            data: {
              businessId: biz.businessId,
              businessCode: biz.businessCode,
              businessName: biz.businessName,
              businessStatus: biz.businessStatus,
              allowed: false,
              canAccessHistory: true,
              consumerModule,
            },
          });
          return;
        }

        res.json({
          data: {
            businessId: biz.businessId,
            businessCode: biz.businessCode,
            businessName: biz.businessName,
            businessStatus: biz.businessStatus,
            allowed,
            canAccessHistory: true,
            consumerModule,
            reason: allowed
              ? 'Business aktif dan dapat menerima transaksi baru.'
              : `Business berstatus ${biz.businessStatus}. Transaksi baru diblokir, namun histori transaksi tetap dapat diakses.`,
          },
        });
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error ? err.message : 'Gagal memeriksa kelayakan transaksi Business.',
        });
      }
    }
  );

  // 2. Add Business within Tenant with automatic permanent code BUS+TENANT+3DIGIT (concurrency-safe)
  router.post('/businesses', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:create_business')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} tidak memiliki izin menambahkan Business baru.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const businessName = String(body.businessName ?? '').trim();
      const commercialName = String(body.commercialName ?? businessName).trim();
      const businessType = String(body.businessType ?? 'COMPANY')
        .trim()
        .toUpperCase() as BusinessType;
      const businessCategory = String(body.businessCategory ?? 'EVENT_WEDDING').trim();
      const description = String(body.description ?? '').trim();
      const establishedDate = String(body.establishedDate ?? '').trim();
      const businessStatus = String(body.businessStatus ?? 'ACTIVE')
        .trim()
        .toUpperCase() as BusinessStatus;
      const primaryContact = String(body.primaryContact ?? actor.name).trim();
      const contactEmail = String(body.contactEmail ?? '').trim();
      const contactPhone = String(body.contactPhone ?? '').trim();
      const hq = normalizeAddress(body.headquartersAddress ?? EMPTY_ADDRESS);
      const costCenterCode = String(body.costCenterCode ?? '').trim();
      const costBudgetMonthly = Number(body.costBudgetMonthly ?? 0);
      const expenseCategory = String(body.expenseCategory ?? 'OPERATIONAL').trim();
      const profitCenterCode = String(body.profitCenterCode ?? '').trim();
      const targetOmzetMonthly = Number(body.targetOmzetMonthly ?? 0);
      const omzetReportCategory = String(body.omzetReportCategory ?? 'GENERAL_REVENUE').trim();

      const fieldErrors: Record<string, string> = {};
      if (!businessName || businessName.length < 2 || businessName.length > 150) {
        fieldErrors.businessName = 'Nama Business wajib diisi (2–150 karakter).';
      }
      if (!commercialName || commercialName.length < 2 || commercialName.length > 150) {
        fieldErrors.commercialName = 'Nama Komersial harus 2–150 karakter.';
      }
      if (!VALID_TYPES.includes(businessType)) {
        fieldErrors.businessType = 'Pilih Jenis Usaha yang valid.';
      }
      if (!businessCategory || businessCategory.length < 2) {
        fieldErrors.businessCategory = 'Kategori Usaha wajib diisi.';
      }
      if (description.length > 1000) {
        fieldErrors.description = 'Deskripsi Business maksimal 1000 karakter.';
      }
      if (
        establishedDate &&
        (!DATE_REGEX.test(establishedDate) || Number.isNaN(Date.parse(establishedDate)))
      ) {
        fieldErrors.establishedDate = 'Format Tanggal Berdiri harus YYYY-MM-DD.';
      }
      if (!VALID_STATUSES.includes(businessStatus)) {
        fieldErrors.businessStatus = 'Status Business harus ACTIVE, INACTIVE, atau SUSPENDED.';
      }
      if (contactEmail && !EMAIL_REGEX.test(contactEmail)) {
        fieldErrors.contactEmail = 'Format Contact Email tidak valid.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: 'Periksa kembali data Business yang wajib diisi atau formatnya belum valid.',
          fieldErrors,
        });
        return;
      }

      const tenantSummary = await fetchTenantSummary(scope.tenantId);
      const newBusinessId = crypto.randomUUID();
      const timestamp = nowIso();

      // Kode Business dibuat otomatis & concurrency-safe (BUS + KODE TENANT + 3 DIGIT) terpisah dari sequence Branch
      const saved = await createBusinessWithAutoCode(
        scope.tenantId,
        tenantSummary.tenantCode,
        (generatedCode) => ({
          tenantId: scope.tenantId,
          businessId: newBusinessId,
          businessCode: generatedCode,
          businessName,
          commercialName,
          displayName: commercialName,
          businessType,
          businessCategory,
          description,
          establishedDate,
          businessStatus,
          logo: null,
          headquartersAddress: hq,
          taxInfo: { ...EMPTY_TAX_INFO },
          taxVersion: 1,
          taxUpdatedAt: timestamp,
          branding: { ...EMPTY_BRANDING },
          brandingUpdatedAt: timestamp,
          primaryContact,
          contactEmail,
          contactPhone,
          website: '',
          createdAt: timestamp,
          updatedAt: timestamp,
          historicalTransactionCount: 0,
          costCenterCode,
          costBudgetMonthly,
          expenseCategory,
          profitCenterCode,
          targetOmzetMonthly,
          omzetReportCategory,
        })
      );

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'STRUKTUR_ORGANISASI',
        entityType: 'ORG_BUSINESS',
        entityId: saved.businessId,
        action: 'CREATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {},
        afterData: {
          businessId: saved.businessId,
          businessCode: saved.businessCode,
          businessName: saved.businessName,
          commercialName: saved.commercialName,
          businessType: saved.businessType,
          businessCategory: saved.businessCategory,
          description: saved.description,
          businessStatus: saved.businessStatus,
          createdAt: saved.createdAt,
        },
        changedFields: [
          {
            field: 'businessName',
            label: 'Business Baru',
            from: '-',
            to: `${saved.businessCode} — ${saved.businessName} (${saved.businessStatus})`,
          },
        ],
        createdAt: timestamp,
      });

      const nextAutoBusinessCode = await peekNextBusinessCode(
        scope.tenantId,
        tenantSummary.tenantCode
      );

      res.status(201).json({
        data: saved,
        nextAutoBusinessCode,
        message: `Business "${saved.businessName}" berhasil ditambahkan dengan kode permanen ${saved.businessCode}.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menambahkan Business baru.',
      });
    }
  });

  // 2b. Update Business Info (Kode Business bersifat permanen & tidak dapat diedit manual)
  router.put('/businesses/:businessId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (
        !hasPermission(actor, 'business_profile:update') &&
        !hasPermission(actor, 'org_structure:create_business')
      ) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} tidak memiliki izin mengubah informasi Business.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const targetBusinessId = String(req.params.businessId || '').trim();
      const current = await fetchBusinessByScope(scope.tenantId, targetBusinessId);
      if (!current) {
        res.status(404).json({ error: 'Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      if (
        body.businessCode !== undefined &&
        String(body.businessCode).trim().toUpperCase() !== current.businessCode
      ) {
        res.status(400).json({
          error: 'Kode Business bersifat permanen dan tidak dapat diedit manual.',
          fieldErrors: {
            businessCode: `Kode Business (${current.businessCode}) bersifat permanen dan tidak dapat diubah.`,
          },
        });
        return;
      }

      const businessName = String(body.businessName ?? '').trim();
      const commercialName =
        body.commercialName !== undefined
          ? String(body.commercialName ?? '').trim() || businessName
          : current.commercialName || businessName;
      const businessType = String(body.businessType ?? current.businessType)
        .trim()
        .toUpperCase() as BusinessType;
      const businessCategory = String(body.businessCategory ?? current.businessCategory).trim();
      const description =
        body.description !== undefined
          ? String(body.description ?? '').trim()
          : current.description;
      const primaryContact =
        body.primaryContact !== undefined
          ? String(body.primaryContact ?? '').trim()
          : current.primaryContact;
      const contactEmail =
        body.contactEmail !== undefined
          ? String(body.contactEmail ?? '').trim()
          : current.contactEmail;
      const contactPhone =
        body.contactPhone !== undefined
          ? String(body.contactPhone ?? '').trim()
          : current.contactPhone;
      const hq =
        body.headquartersAddress !== undefined
          ? normalizeAddress(body.headquartersAddress)
          : current.headquartersAddress;
      const costCenterCode =
        body.costCenterCode !== undefined
          ? String(body.costCenterCode ?? '').trim()
          : current.costCenterCode || '';
      const costBudgetMonthly =
        body.costBudgetMonthly !== undefined
          ? Number(body.costBudgetMonthly ?? 0)
          : current.costBudgetMonthly || 0;
      const expenseCategory =
        body.expenseCategory !== undefined
          ? String(body.expenseCategory ?? '').trim()
          : current.expenseCategory || 'OPERATIONAL';
      const profitCenterCode =
        body.profitCenterCode !== undefined
          ? String(body.profitCenterCode ?? '').trim()
          : current.profitCenterCode || '';
      const targetOmzetMonthly =
        body.targetOmzetMonthly !== undefined
          ? Number(body.targetOmzetMonthly ?? 0)
          : current.targetOmzetMonthly || 0;
      const omzetReportCategory =
        body.omzetReportCategory !== undefined
          ? String(body.omzetReportCategory ?? '').trim()
          : current.omzetReportCategory || 'GENERAL_REVENUE';

      const fieldErrors: Record<string, string> = {};
      if (!businessName || businessName.length < 2 || businessName.length > 150) {
        fieldErrors.businessName = 'Nama Business wajib diisi (2–150 karakter).';
      }
      if (!VALID_TYPES.includes(businessType)) {
        fieldErrors.businessType = 'Pilih Jenis Usaha yang valid.';
      }
      if (!businessCategory || businessCategory.length < 2 || businessCategory.length > 100) {
        fieldErrors.businessCategory = 'Kategori Usaha wajib dipilih.';
      }
      if (description.length > 1000) {
        fieldErrors.description = 'Deskripsi Business maksimal 1000 karakter.';
      }
      if (contactEmail && !EMAIL_REGEX.test(contactEmail)) {
        fieldErrors.contactEmail = 'Format email tidak valid.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: 'Periksa kembali informasi Business yang wajib diisi atau formatnya belum valid.',
          fieldErrors,
        });
        return;
      }

      const timestamp = nowIso();
      const updatedRecord: BusinessIdentityRecord = {
        ...current,
        businessCode: current.businessCode, // Permanen
        businessName,
        commercialName,
        displayName: commercialName,
        businessType,
        businessCategory,
        description,
        primaryContact,
        contactEmail,
        contactPhone,
        headquartersAddress: hq,
        costCenterCode,
        costBudgetMonthly,
        expenseCategory,
        profitCenterCode,
        targetOmzetMonthly,
        omzetReportCategory,
        updatedAt: timestamp,
      };

      const changedFields = diffSimpleRecord(
        [
          { key: 'businessName', label: 'Nama Business' },
          { key: 'commercialName', label: 'Nama Komersial' },
          { key: 'businessType', label: 'Jenis Usaha' },
          { key: 'businessCategory', label: 'Kategori Usaha' },
          { key: 'description', label: 'Deskripsi' },
          { key: 'primaryContact', label: 'Primary Contact' },
          { key: 'contactEmail', label: 'Email Bisnis' },
          { key: 'contactPhone', label: 'Telepon' },
          { key: 'costCenterCode', label: 'Kode Cost Center' },
          { key: 'costBudgetMonthly', label: 'Budget Biaya Bulanan' },
          { key: 'expenseCategory', label: 'Kategori Biaya' },
          { key: 'profitCenterCode', label: 'Kode Profit Center' },
          { key: 'targetOmzetMonthly', label: 'Target Omzet Bulanan' },
          { key: 'omzetReportCategory', label: 'Kategori Omzet' },
        ],
        current as unknown as Record<string, unknown>,
        updatedRecord as unknown as Record<string, unknown>
      );

      if (changedFields.length === 0) {
        res.json({
          data: current,
          message: 'Tidak ada perubahan informasi Business.',
          auditRecorded: false,
        });
        return;
      }

      const saved = await persistBusinessUpdate(updatedRecord);

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'STRUKTUR_ORGANISASI',
        entityType: 'ORG_BUSINESS',
        entityId: saved.businessId,
        action: 'UPDATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {
          businessCode: current.businessCode,
          businessName: current.businessName,
          businessType: current.businessType,
          businessCategory: current.businessCategory,
          description: current.description,
        },
        afterData: {
          businessCode: saved.businessCode,
          businessName: saved.businessName,
          businessType: saved.businessType,
          businessCategory: saved.businessCategory,
          description: saved.description,
        },
        changedFields,
        createdAt: timestamp,
      });

      res.json({
        data: saved,
        message: `Informasi Business "${saved.businessName}" (${saved.businessCode}) berhasil diperbarui.`,
        auditRecorded: true,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui informasi Business.',
      });
    }
  });

  // 3. Activate / Deactivate Business (requires business_profile:manage_status)
  router.patch('/businesses/:businessId/status', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:manage_status')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} tidak memiliki izin mengaktifkan atau menonaktifkan Business.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const targetBusinessId = String(req.params.businessId || '').trim();
      const current = await fetchBusinessByScope(scope.tenantId, targetBusinessId);
      if (!current) {
        res.status(404).json({
          error: 'Business tidak ditemukan dalam scope Tenant ini.',
        });
        return;
      }

      const nextStatus = String(req.body?.status ?? req.body?.businessStatus ?? '')
        .trim()
        .toUpperCase() as BusinessStatus;
      if (!VALID_STATUSES.includes(nextStatus)) {
        res.status(400).json({
          error: 'Status Business tidak valid. Gunakan ACTIVE, INACTIVE, atau SUSPENDED.',
        });
        return;
      }

      if (nextStatus === current.businessStatus) {
        res.json({
          data: current,
          canAcceptNewTransactions: current.businessStatus === 'ACTIVE',
          canAccessHistory: true,
          message: 'Status Business tidak berubah.',
          auditRecorded: false,
        });
        return;
      }

      const timestamp = nowIso();
      const saved = await persistBusinessUpdate({
        ...current,
        businessStatus: nextStatus,
        updatedAt: timestamp,
      });

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'STRUKTUR_ORGANISASI',
        entityType: 'ORG_BUSINESS',
        entityId: saved.businessId,
        action: 'STATUS_CHANGE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {
          businessCode: current.businessCode,
          businessName: current.businessName,
          businessStatus: current.businessStatus,
        },
        afterData: {
          businessCode: saved.businessCode,
          businessName: saved.businessName,
          businessStatus: saved.businessStatus,
          canAcceptNewTransactions: saved.businessStatus === 'ACTIVE',
          historicalTransactionsPreserved: true,
        },
        changedFields: [
          {
            field: 'businessStatus',
            label: `Status Business (${saved.businessCode})`,
            from: current.businessStatus,
            to: saved.businessStatus,
          },
        ],
        createdAt: timestamp,
      });

      res.json({
        data: saved,
        canAcceptNewTransactions: saved.businessStatus === 'ACTIVE',
        canAccessHistory: true,
        message:
          nextStatus === 'ACTIVE'
            ? `Business "${saved.businessName}" berhasil diaktifkan kembali dan dapat menerima transaksi baru.`
            : `Business "${saved.businessName}" berhasil dinonaktifkan. Transaksi baru diblokir, namun data & transaksi historis tetap dapat diakses.`,
        auditRecorded: true,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengubah status Business.',
      });
    }
  });

  // 3b. Non-destructive Business deletion protection (blocks deleting businesses with historical transactions / branches)
  router.delete('/businesses/:businessId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (
        !hasPermission(actor, 'org_structure:create_business') &&
        !hasPermission(actor, 'business_profile:manage_status')
      ) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const targetBusinessId = String(req.params.businessId || '').trim();
      const biz = await fetchBusinessByScope(scope.tenantId, targetBusinessId);
      if (!biz) {
        res.status(404).json({ error: 'Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const branches = await listBranchesByTenant(scope.tenantId);
      const bizBranches = branches.filter((b) => b.businessId === biz.businessId);
      const branchTx = bizBranches.reduce(
        (sum, b) => sum + (Number(b.historicalTransactionCount) || 0),
        0
      );
      const totalHistoricalTx = Math.max(Number(biz.historicalTransactionCount) || 0, branchTx);

      if (totalHistoricalTx > 0 || bizBranches.length > 0) {
        res.status(409).json({
          error: `Business "${biz.businessName}" (${biz.businessCode}) memiliki ${totalHistoricalTx} transaksi historis dan ${bizBranches.length} Branch terkait sehingga tidak boleh dihapus. Gunakan status INACTIVE untuk menonaktifkan Business tanpa merusak histori.`,
        });
        return;
      }

      res.status(409).json({
        error: `Penghapusan permanen dinonaktifkan demi integritas kode permanen (${biz.businessCode}) dan jejak audit Tenant. Gunakan status INACTIVE untuk menonaktifkan Business.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memproses penghapusan Business.',
      });
    }
  });

  // 4. Create Branch under a parent Business (Tenant -> Business -> Branch)
  router.post('/branches', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:manage_relations')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} tidak memiliki izin mengelola Branch.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const businessId = String(body.businessId ?? '').trim();
      const branchCode = String(body.branchCode ?? '').trim().toUpperCase();
      const branchName = String(body.branchName ?? '').trim();
      const isHeadquarters = Boolean(body.isHeadquarters);
      const phone = String(body.phone ?? '').trim();
      const email = String(body.email ?? '').trim();
      const managerName = String(body.managerName ?? '').trim();
      const status = String(body.status ?? 'ACTIVE').trim().toUpperCase() as OrgUnitStatus;

      const fieldErrors: Record<string, string> = {};
      if (!businessId) {
        fieldErrors.businessId = 'Setiap Branch wajib memiliki Business induk.';
      }
      if (!branchCode) {
        fieldErrors.branchCode = 'Kode Branch wajib diisi.';
      } else if (!UNIT_CODE_REGEX.test(branchCode)) {
        fieldErrors.branchCode =
          'Kode Branch harus 2–20 karakter alfanumerik huruf besar atau tanda hubung (-).';
      }
      if (!branchName || branchName.length < 2 || branchName.length > 150) {
        fieldErrors.branchName = 'Nama Branch harus 2–150 karakter.';
      }
      if (email && !EMAIL_REGEX.test(email)) {
        fieldErrors.email = 'Format email Branch tidak valid.';
      }
      if (!VALID_ORG_UNIT_STATUSES.includes(status)) {
        fieldErrors.status = 'Status Branch harus ACTIVE atau INACTIVE.';
      }

      // Strictly validate Branch's own full address against master wilayah (NEVER copy Business address)
      const addrCheck = parseAndValidateBranchAddress(body);
      if (!addrCheck.ok) {
        Object.assign(fieldErrors, addrCheck.fieldErrors);
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: 'Periksa kembali data dan alamat lengkap wilayah Branch yang wajib diisi.',
          fieldErrors,
        });
        return;
      }

      const validatedAddress = (addrCheck as { ok: true; data: HeadquartersAddress }).data;

      const parentBusiness = await fetchBusinessByScope(scope.tenantId, businessId);
      if (!parentBusiness) {
        res.status(404).json({
          error: 'Business induk tidak ditemukan dalam scope Tenant ini.',
          fieldErrors: {
            businessId: 'Pilih Business induk yang valid dalam Tenant aktif.',
          },
        });
        return;
      }

      if (parentBusiness.businessStatus !== 'ACTIVE' && status === 'ACTIVE') {
        res.status(400).json({
          error: `Tidak dapat menambahkan Branch aktif di bawah Business "${parentBusiness.businessName}" karena berstatus ${parentBusiness.businessStatus}.`,
          fieldErrors: {
            businessId: 'Business induk harus berstatus ACTIVE untuk menerima Branch aktif.',
          },
        });
        return;
      }

      const existingBranches = await listBranchesByTenant(scope.tenantId);
      const duplicateCode = existingBranches.some(
        (b) => b.branchCode.trim().toLowerCase() === branchCode.toLowerCase()
      );
      if (duplicateCode) {
        res.status(409).json({
          error: `Kode Branch "${branchCode}" sudah digunakan dalam Tenant ini.`,
          fieldErrors: {
            branchCode: `Kode Branch "${branchCode}" sudah terdaftar.`,
          },
        });
        return;
      }

      const timestamp = nowIso();
      const newBranch: BranchRecord = {
        id: crypto.randomUUID(),
        tenantId: scope.tenantId,
        businessId: parentBusiness.businessId,
        branchCode,
        branchName,
        isHeadquarters,
        negara: validatedAddress.negara,
        province: validatedAddress.provinsi,
        city: validatedAddress.kabupatenKota,
        district: validatedAddress.kecamatan,
        village: validatedAddress.kelurahanDesa,
        postalCode: validatedAddress.kodePos,
        address: validatedAddress.alamatLengkap,
        mapCoordinate: validatedAddress.koordinatPeta,
        branchAddress: validatedAddress,
        phone,
        email,
        managerName,
        status,
        historicalTransactionCount: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const saved = await persistBranchCreate(newBranch);

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'STRUKTUR_ORGANISASI',
        entityType: 'ORG_BRANCH',
        entityId: saved.id,
        action: 'CREATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {},
        afterData: {
          ...saved,
          parentBusinessCode: parentBusiness.businessCode,
          parentBusinessName: parentBusiness.businessName,
        },
        changedFields: [
          {
            field: 'branchName',
            label: 'Branch Baru',
            from: '-',
            to: `${saved.branchCode} — ${saved.branchName} (${saved.village}, ${saved.district}, ${saved.city})`,
          },
        ],
        createdAt: timestamp,
      });

      res.status(201).json({
        data: saved,
        message: `Branch "${saved.branchName}" beserta alamat lengkap berhasil ditambahkan di bawah ${parentBusiness.businessName}.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat Branch baru.',
      });
    }
  });

  // 5. Update Branch &/or Change Parent Business Relationship (non-destructive to historical transactions)
  router.put('/branches/:branchId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:manage_relations')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} tidak memiliki izin mengubah Branch atau relasi struktur.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const branchId = String(req.params.branchId || '').trim();
      const allBranches = await listBranchesByTenant(scope.tenantId);
      const current = allBranches.find((b) => b.id === branchId);
      if (!current) {
        res.status(404).json({
          error: 'Branch tidak ditemukan dalam scope Tenant ini.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const targetBusinessId = String(body.businessId ?? current.businessId).trim();
      const branchCode = String(body.branchCode ?? current.branchCode).trim().toUpperCase();
      const branchName = String(body.branchName ?? current.branchName).trim();
      const isHeadquarters =
        body.isHeadquarters !== undefined ? Boolean(body.isHeadquarters) : current.isHeadquarters;
      const phone = String(body.phone ?? current.phone).trim();
      const email = String(body.email ?? current.email).trim();
      const managerName = String(body.managerName ?? current.managerName).trim();
      const status = String(body.status ?? current.status).trim().toUpperCase() as OrgUnitStatus;

      const fieldErrors: Record<string, string> = {};
      if (!targetBusinessId) {
        fieldErrors.businessId = 'Setiap Branch wajib memiliki Business induk.';
      }
      if (!UNIT_CODE_REGEX.test(branchCode)) {
        fieldErrors.branchCode =
          'Kode Branch harus 2–20 karakter alfanumerik huruf besar atau tanda hubung (-).';
      }
      if (!branchName || branchName.length < 2 || branchName.length > 150) {
        fieldErrors.branchName = 'Nama Branch harus 2–150 karakter.';
      }
      if (email && !EMAIL_REGEX.test(email)) {
        fieldErrors.email = 'Format email Branch tidak valid.';
      }
      if (!VALID_ORG_UNIT_STATUSES.includes(status)) {
        fieldErrors.status = 'Status Branch harus ACTIVE atau INACTIVE.';
      }

      const addrCheck = parseAndValidateBranchAddress(body, current);
      if (!addrCheck.ok) {
        Object.assign(fieldErrors, addrCheck.fieldErrors);
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: 'Periksa kembali perubahan data dan alamat lengkap Branch.',
          fieldErrors,
        });
        return;
      }

      const validatedAddress = (addrCheck as { ok: true; data: HeadquartersAddress }).data;

      const targetBusiness = await fetchBusinessByScope(scope.tenantId, targetBusinessId);
      if (!targetBusiness) {
        res.status(404).json({
          error: 'Business induk tujuan tidak ditemukan dalam scope Tenant ini.',
          fieldErrors: {
            businessId: 'Business tujuan harus berada dalam Tenant yang sama.',
          },
        });
        return;
      }

      const parentChanged = targetBusiness.businessId !== current.businessId;
      if (parentChanged && targetBusiness.businessStatus !== 'ACTIVE') {
        res.status(400).json({
          error: `Relasi tidak dapat dipindahkan ke Business "${targetBusiness.businessName}" karena berstatus ${targetBusiness.businessStatus}.`,
          fieldErrors: {
            businessId: 'Business induk tujuan harus berstatus ACTIVE.',
          },
        });
        return;
      }

      if (status === 'ACTIVE' && targetBusiness.businessStatus !== 'ACTIVE') {
        res.status(400).json({
          error: `Branch tidak dapat diaktifkan selama Business induk "${targetBusiness.businessName}" berstatus ${targetBusiness.businessStatus}.`,
        });
        return;
      }

      const duplicateCode = allBranches.some(
        (b) => b.id !== current.id && b.branchCode.trim().toLowerCase() === branchCode.toLowerCase()
      );
      if (duplicateCode) {
        res.status(409).json({
          error: `Kode Branch "${branchCode}" sudah digunakan dalam Tenant ini.`,
          fieldErrors: {
            branchCode: `Kode Branch "${branchCode}" sudah terdaftar.`,
          },
        });
        return;
      }

      const timestamp = nowIso();
      const updatedBranch: BranchRecord = {
        ...current,
        businessId: targetBusiness.businessId,
        branchCode,
        branchName,
        isHeadquarters,
        negara: validatedAddress.negara,
        province: validatedAddress.provinsi,
        city: validatedAddress.kabupatenKota,
        district: validatedAddress.kecamatan,
        village: validatedAddress.kelurahanDesa,
        postalCode: validatedAddress.kodePos,
        address: validatedAddress.alamatLengkap,
        mapCoordinate: validatedAddress.koordinatPeta,
        branchAddress: validatedAddress,
        phone,
        email,
        managerName,
        status,
        updatedAt: timestamp,
      };

      const prevBusiness = await fetchBusinessByScope(scope.tenantId, current.businessId);
      const changedFields = diffSimpleRecord(
        [
          { key: 'branchCode', label: 'Kode Branch' },
          { key: 'branchName', label: 'Nama Branch' },
          { key: 'negara', label: 'Negara Branch' },
          { key: 'province', label: 'Provinsi Branch' },
          { key: 'city', label: 'Kabupaten / Kota Branch' },
          { key: 'district', label: 'Kecamatan Branch' },
          { key: 'village', label: 'Desa / Kelurahan Branch' },
          { key: 'postalCode', label: 'Kode Pos Branch' },
          { key: 'address', label: 'Alamat Jalan Branch' },
          { key: 'mapCoordinate', label: 'Titik Koordinat / Maps' },
          { key: 'managerName', label: 'Penanggung Jawab' },
          { key: 'status', label: 'Status Branch' },
        ],
        current as unknown as Record<string, unknown>,
        updatedBranch as unknown as Record<string, unknown>
      );

      if (parentChanged) {
        changedFields.unshift({
          field: 'businessId',
          label: 'Business Induk',
          from: prevBusiness
            ? `${prevBusiness.businessCode} — ${prevBusiness.businessName}`
            : current.businessId,
          to: `${targetBusiness.businessCode} — ${targetBusiness.businessName}`,
        });
      }

      if (changedFields.length === 0) {
        res.json({
          data: current,
          message: 'Tidak ada perubahan pada Branch.',
          auditRecorded: false,
        });
        return;
      }

      const saved = await persistBranchUpdate(
        updatedBranch,
        parentChanged ? targetBusiness.businessId : undefined
      );

      const statusOnlyChanged =
        changedFields.length === 1 && changedFields[0].field === 'status';

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'STRUKTUR_ORGANISASI',
        entityType: parentChanged ? 'ORG_MAPPING_RELATION' : 'ORG_BRANCH',
        entityId: saved.id,
        action: statusOnlyChanged ? 'STATUS_CHANGE' : 'UPDATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {
          ...current,
          parentBusinessCode: prevBusiness?.businessCode || '',
        },
        afterData: {
          ...saved,
          parentBusinessCode: targetBusiness.businessCode,
          historicalTransactionsPreserved: true,
        },
        changedFields,
        createdAt: timestamp,
      });

      res.json({
        data: saved,
        message: parentChanged
          ? `Relasi Branch "${saved.branchName}" dipindahkan ke ${targetBusiness.businessName}. Transaksi historis tetap menggunakan snapshot sebelumnya.`
          : `Data Branch "${saved.branchName}" berhasil diperbarui.`,
        auditRecorded: true,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui Branch.',
      });
    }
  });

  // 6. Create Location under a parent Branch (Tenant -> Business -> Branch -> Location, NO Warehouse)
  router.post('/locations', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:manage_relations')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} tidak memiliki izin mengelola Location.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const branchId = String(body.branchId ?? '').trim();
      const locationCode = String(body.locationCode ?? '').trim().toUpperCase();
      const locationName = String(body.locationName ?? '').trim();
      const rawLocationType = String(body.locationType ?? 'OFFICE').trim().toUpperCase();
      const floorOrZone = String(body.floorOrZone ?? '').trim();
      const addressDetail = String(body.addressDetail ?? '').trim();
      const picName = String(body.picName ?? '').trim();
      const picPhone = String(body.picPhone ?? '').trim();
      const status = String(body.status ?? 'ACTIVE').trim().toUpperCase() as OrgUnitStatus;

      if (isWarehouseViolation(rawLocationType, locationName, body)) {
        res.status(400).json({
          error:
            'Warehouse tidak dapat ditambahkan ke dalam Location Struktur Organisasi karena Warehouse dikelola terpisah oleh modul Inventory.',
          fieldErrors: {
            locationType:
              'Warehouse dikelola di modul Inventory. Pilih tipe lokasi operasional (OFFICE, OUTLET, STUDIO, VENUE, SERVICE_POINT).',
          },
        });
        return;
      }

      const fieldErrors: Record<string, string> = {};
      if (!branchId) {
        fieldErrors.branchId = 'Setiap Location wajib memiliki Branch induk.';
      }
      if (!locationCode) {
        fieldErrors.locationCode = 'Kode Location wajib diisi.';
      } else if (!UNIT_CODE_REGEX.test(locationCode)) {
        fieldErrors.locationCode =
          'Kode Location harus 2–20 karakter alfanumerik huruf besar atau tanda hubung (-).';
      }
      if (!locationName || locationName.length < 2 || locationName.length > 150) {
        fieldErrors.locationName = 'Nama Location harus 2–150 karakter.';
      }
      if (!VALID_LOCATION_CATEGORIES.includes(rawLocationType as LocationCategory)) {
        fieldErrors.locationType = `Tipe Location harus salah satu dari: ${VALID_LOCATION_CATEGORIES.join(', ')}.`;
      }
      if (!addressDetail) {
        fieldErrors.addressDetail = 'Detail alamat atau letak lokasi wajib diisi.';
      }
      if (!VALID_ORG_UNIT_STATUSES.includes(status)) {
        fieldErrors.status = 'Status Location harus ACTIVE atau INACTIVE.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: 'Periksa kembali data Location yang wajib diisi.',
          fieldErrors,
        });
        return;
      }

      const branches = await listBranchesByTenant(scope.tenantId);
      const parentBranch = branches.find((b) => b.id === branchId);
      if (!parentBranch) {
        res.status(404).json({
          error: 'Branch induk tidak ditemukan dalam scope Tenant ini.',
          fieldErrors: {
            branchId: 'Pilih Branch induk yang valid dalam Tenant aktif.',
          },
        });
        return;
      }

      const parentBusiness = await fetchBusinessByScope(scope.tenantId, parentBranch.businessId);
      if (!parentBusiness) {
        res.status(404).json({
          error: 'Business induk dari Branch ini tidak ditemukan.',
        });
        return;
      }

      if (
        status === 'ACTIVE' &&
        (parentBranch.status !== 'ACTIVE' || parentBusiness.businessStatus !== 'ACTIVE')
      ) {
        res.status(400).json({
          error:
            'Location aktif tidak dapat dibuat di bawah Branch atau Business yang sedang nonaktif.',
          fieldErrors: {
            branchId: 'Pastikan Branch induk dan Business induknya berstatus ACTIVE.',
          },
        });
        return;
      }

      const existingLocations = await listLocationsByTenant(scope.tenantId);
      const duplicateCode = existingLocations.some(
        (l) => l.locationCode.trim().toLowerCase() === locationCode.toLowerCase()
      );
      if (duplicateCode) {
        res.status(409).json({
          error: `Kode Location "${locationCode}" sudah digunakan dalam Tenant ini.`,
          fieldErrors: {
            locationCode: `Kode Location "${locationCode}" sudah terdaftar.`,
          },
        });
        return;
      }

      const timestamp = nowIso();
      const newLocation: LocationRecord = {
        id: crypto.randomUUID(),
        tenantId: scope.tenantId,
        businessId: parentBranch.businessId,
        branchId: parentBranch.id,
        locationCode,
        locationName,
        locationType: rawLocationType as LocationCategory,
        floorOrZone,
        addressDetail,
        picName,
        picPhone,
        status,
        historicalTransactionCount: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const saved = await persistLocationCreate(newLocation);

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'STRUKTUR_ORGANISASI',
        entityType: 'ORG_LOCATION',
        entityId: saved.id,
        action: 'CREATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {},
        afterData: {
          ...saved,
          parentBranchCode: parentBranch.branchCode,
          parentBranchName: parentBranch.branchName,
        },
        changedFields: [
          {
            field: 'locationName',
            label: 'Location Baru',
            from: '-',
            to: `${saved.locationCode} — ${saved.locationName} (Branch: ${parentBranch.branchCode})`,
          },
        ],
        createdAt: timestamp,
      });

      res.status(201).json({
        data: saved,
        message: `Location "${saved.locationName}" berhasil ditambahkan di bawah ${parentBranch.branchName}.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menambahkan Location baru.',
      });
    }
  });

  // 7. Update Location &/or Re-parent to Another Branch within Tenant
  router.put('/locations/:locationId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:manage_relations')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} tidak memiliki izin mengubah Location atau relasi struktur.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const locationId = String(req.params.locationId || '').trim();
      const allLocations = await listLocationsByTenant(scope.tenantId);
      const current = allLocations.find((l) => l.id === locationId);
      if (!current) {
        res.status(404).json({
          error: 'Location tidak ditemukan dalam scope Tenant ini.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const targetBranchId = String(body.branchId ?? current.branchId).trim();
      const locationCode = String(body.locationCode ?? current.locationCode).trim().toUpperCase();
      const locationName = String(body.locationName ?? current.locationName).trim();
      const rawLocationType = String(body.locationType ?? current.locationType)
        .trim()
        .toUpperCase();
      const floorOrZone = String(body.floorOrZone ?? current.floorOrZone).trim();
      const addressDetail = String(body.addressDetail ?? current.addressDetail).trim();
      const picName = String(body.picName ?? current.picName).trim();
      const picPhone = String(body.picPhone ?? current.picPhone).trim();
      const status = String(body.status ?? current.status).trim().toUpperCase() as OrgUnitStatus;

      if (isWarehouseViolation(rawLocationType, locationName, body)) {
        res.status(400).json({
          error:
            'Warehouse tidak dapat dicampurkan ke dalam struktur Location karena Warehouse dikelola terpisah oleh modul Inventory.',
          fieldErrors: {
            locationType:
              'Warehouse dikelola modul Inventory. Gunakan tipe lokasi operasional non-gudang.',
          },
        });
        return;
      }

      const fieldErrors: Record<string, string> = {};
      if (!targetBranchId) {
        fieldErrors.branchId = 'Setiap Location wajib memiliki Branch induk.';
      }
      if (!UNIT_CODE_REGEX.test(locationCode)) {
        fieldErrors.locationCode =
          'Kode Location harus 2–20 karakter alfanumerik huruf besar atau tanda hubung (-).';
      }
      if (!locationName || locationName.length < 2 || locationName.length > 150) {
        fieldErrors.locationName = 'Nama Location harus 2–150 karakter.';
      }
      if (!VALID_LOCATION_CATEGORIES.includes(rawLocationType as LocationCategory)) {
        fieldErrors.locationType = `Tipe Location harus salah satu dari: ${VALID_LOCATION_CATEGORIES.join(', ')}.`;
      }
      if (!addressDetail) {
        fieldErrors.addressDetail = 'Detail alamat Location wajib diisi.';
      }
      if (!VALID_ORG_UNIT_STATUSES.includes(status)) {
        fieldErrors.status = 'Status Location harus ACTIVE atau INACTIVE.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: 'Periksa kembali perubahan data Location.',
          fieldErrors,
        });
        return;
      }

      const branches = await listBranchesByTenant(scope.tenantId);
      const targetBranch = branches.find((b) => b.id === targetBranchId);
      if (!targetBranch) {
        res.status(404).json({
          error: 'Branch induk tujuan tidak ditemukan dalam scope Tenant ini.',
          fieldErrors: {
            branchId: 'Branch tujuan harus berada dalam Tenant yang sama.',
          },
        });
        return;
      }

      const targetBusiness = await fetchBusinessByScope(scope.tenantId, targetBranch.businessId);
      if (!targetBusiness) {
        res.status(404).json({ error: 'Business induk dari Branch tujuan tidak ditemukan.' });
        return;
      }

      const parentChanged = targetBranch.id !== current.branchId;
      if (parentChanged && (targetBranch.status !== 'ACTIVE' || targetBusiness.businessStatus !== 'ACTIVE')) {
        res.status(400).json({
          error: `Location tidak dapat dipindahkan ke Branch "${targetBranch.branchName}" karena Branch atau Business induknya sedang nonaktif.`,
          fieldErrors: {
            branchId: 'Branch tujuan dan Business induknya harus berstatus ACTIVE.',
          },
        });
        return;
      }

      if (status === 'ACTIVE' && (targetBranch.status !== 'ACTIVE' || targetBusiness.businessStatus !== 'ACTIVE')) {
        res.status(400).json({
          error: 'Location tidak dapat diaktifkan selama Branch atau Business induknya nonaktif.',
        });
        return;
      }

      const duplicateCode = allLocations.some(
        (l) => l.id !== current.id && l.locationCode.trim().toLowerCase() === locationCode.toLowerCase()
      );
      if (duplicateCode) {
        res.status(409).json({
          error: `Kode Location "${locationCode}" sudah digunakan dalam Tenant ini.`,
          fieldErrors: {
            locationCode: `Kode Location "${locationCode}" sudah terdaftar.`,
          },
        });
        return;
      }

      const timestamp = nowIso();
      const updatedLocation: LocationRecord = {
        ...current,
        businessId: targetBranch.businessId,
        branchId: targetBranch.id,
        locationCode,
        locationName,
        locationType: rawLocationType as LocationCategory,
        floorOrZone,
        addressDetail,
        picName,
        picPhone,
        status,
        updatedAt: timestamp,
      };

      const prevBranch = branches.find((b) => b.id === current.branchId);
      const changedFields = diffSimpleRecord(
        [
          { key: 'locationCode', label: 'Kode Location' },
          { key: 'locationName', label: 'Nama Location' },
          { key: 'locationType', label: 'Tipe Location' },
          { key: 'floorOrZone', label: 'Lantai / Zona' },
          { key: 'addressDetail', label: 'Detail Alamat' },
          { key: 'picName', label: 'PIC Lokasi' },
          { key: 'status', label: 'Status Location' },
        ],
        current as unknown as Record<string, unknown>,
        updatedLocation as unknown as Record<string, unknown>
      );

      if (parentChanged) {
        changedFields.unshift({
          field: 'branchId',
          label: 'Branch Induk',
          from: prevBranch
            ? `${prevBranch.branchCode} — ${prevBranch.branchName}`
            : current.branchId,
          to: `${targetBranch.branchCode} — ${targetBranch.branchName}`,
        });
      }

      if (changedFields.length === 0) {
        res.json({
          data: current,
          message: 'Tidak ada perubahan pada Location.',
          auditRecorded: false,
        });
        return;
      }

      const saved = await persistLocationUpdate(updatedLocation);
      const statusOnlyChanged =
        changedFields.length === 1 && changedFields[0].field === 'status';

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'STRUKTUR_ORGANISASI',
        entityType: parentChanged ? 'ORG_MAPPING_RELATION' : 'ORG_LOCATION',
        entityId: saved.id,
        action: statusOnlyChanged ? 'STATUS_CHANGE' : 'UPDATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {
          ...current,
          parentBranchCode: prevBranch?.branchCode || '',
        },
        afterData: {
          ...saved,
          parentBranchCode: targetBranch.branchCode,
          historicalTransactionsPreserved: true,
        },
        changedFields,
        createdAt: timestamp,
      });

      res.json({
        data: saved,
        message: parentChanged
          ? `Relasi Location "${saved.locationName}" dipindahkan ke Branch ${targetBranch.branchName}. Transaksi historis tetap terjaga.`
          : `Data Location "${saved.locationName}" berhasil diperbarui.`,
        auditRecorded: true,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui Location.',
      });
    }
  });

  // 8. Non-destructive delete protection (blocks deleting nodes with children or historical transactions)
  router.delete('/branches/:branchId', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!hasPermission(actor, 'org_structure:manage_relations')) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }
    const branchId = String(req.params.branchId || '').trim();
    const branches = await listBranchesByTenant(scope.tenantId);
    const branch = branches.find((b) => b.id === branchId);
    if (!branch) {
      res.status(404).json({ error: 'Branch tidak ditemukan.' });
      return;
    }
    const locations = await listLocationsByTenant(scope.tenantId);
    const hasChildren = locations.some((l) => l.branchId === branch.id);
    if (hasChildren || branch.historicalTransactionCount > 0) {
      res.status(409).json({
        error:
          'Branch tidak dapat dihapus karena masih memiliki Location turunan atau referensi transaksi historis. Ubah status menjadi INACTIVE untuk menonaktifkan tanpa merusak transaksi historis.',
      });
      return;
    }
    res.status(409).json({
      error:
        'Penghapusan permanen dinonaktifkan demi integritas jejak audit organisasi. Gunakan status INACTIVE untuk menonaktifkan Branch.',
    });
  });

  router.delete('/locations/:locationId', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (!hasPermission(actor, 'org_structure:manage_relations')) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }
    const locationId = String(req.params.locationId || '').trim();
    const locations = await listLocationsByTenant(scope.tenantId);
    const loc = locations.find((l) => l.id === locationId);
    if (!loc) {
      res.status(404).json({ error: 'Location tidak ditemukan.' });
      return;
    }
    res.status(409).json({
      error:
        loc.historicalTransactionCount > 0
          ? 'Location memiliki referensi transaksi historis sehingga tidak dapat dihapus. Ubah status menjadi INACTIVE.'
          : 'Penghapusan permanen dinonaktifkan demi integritas struktur. Gunakan status INACTIVE untuk menonaktifkan Location.',
    });
  });

  // 9. Read-only Audit Logs for Organization Structure (Tenant-scoped)
  router.get('/audit-logs', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'audit_log:read')) {
        res.status(403).json({
          error: `Role ${actor.role} tidak memiliki izin untuk melihat Riwayat Log Struktur Organisasi.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const entityType = String(req.query.entityType ?? '').trim() || undefined;
      const logs = await listOrganizationAuditLogs(scope.tenantId, entityType, 100);

      res.json({
        data: logs,
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memuat Riwayat Log Struktur Organisasi.',
      });
    }
  });

  // 10. Branch operational / document / shipping / service address context
  router.get('/branches/:branchId/address-context', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'org_structure:read')) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const branchId = String(req.params.branchId || '').trim();
      const branches = await listBranchesByTenant(scope.tenantId);
      const branch = branches.find((b) => b.id === branchId);
      if (!branch) {
        res.status(404).json({ error: 'Branch tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const business = await fetchBusinessByScope(scope.tenantId, branch.businessId);
      const consumerModule = String(req.query.module || 'OPERATIONS').trim().toUpperCase();
      const formattedAddress = [
        branch.address,
        branch.village ? `Kel. ${branch.village}` : '',
        branch.district ? `Kec. ${branch.district}` : '',
        branch.city,
        branch.province,
        branch.postalCode,
      ]
        .filter(Boolean)
        .join(', ');

      res.json({
        data: {
          tenantId: branch.tenantId,
          businessId: branch.businessId,
          businessCode: business?.businessCode || '',
          businessName: business?.businessName || '',
          branchId: branch.id,
          branchCode: branch.branchCode,
          branchName: branch.branchName,
          consumerModule,
          branchAddress: branch.branchAddress,
          formattedAddress,
          phone: branch.phone,
          email: branch.email,
          managerName: branch.managerName,
        },
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengambil konteks alamat Branch.',
      });
    }
  });

  return router;
}
