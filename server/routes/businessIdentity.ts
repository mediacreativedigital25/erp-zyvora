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
  type ActorContext,
  type UserRole,
} from '../utils/authContext';
import { getStorageMode, getSupabaseAdminClient, disableSupabase } from '../utils/supabaseClient';
import type { FileAttachment } from './legalEntities';

export type BusinessType =
  | 'COMPANY'
  | 'GROUP'
  | 'ORGANIZATION'
  | 'PT'
  | 'CV'
  | 'FIRMA'
  | 'UMKM'
  | 'INDIVIDUAL';

export type BusinessStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface HeadquartersAddress {
  negara: string;
  provinsi: string;
  kabupatenKota: string;
  kecamatan: string;
  kelurahanDesa: string;
  kodePos: string;
  alamatLengkap: string;
  koordinatPeta: string;
}

export type TaxConsumerModule =
  | 'SALES'
  | 'PURCHASING'
  | 'FINANCE'
  | 'ACCOUNTING'
  | 'INVOICE';

export const TAX_CONSUMER_MODULES: TaxConsumerModule[] = [
  'SALES',
  'PURCHASING',
  'FINANCE',
  'ACCOUNTING',
  'INVOICE',
];

export interface BusinessTaxInfo {
  taxpayerName: string;
  npwp: string;
  isPkp: boolean;
  pkpNumber: string;
  taxAddress: string;
  taxEmail: string;
}

export interface TaxSnapshotRecord {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  taxVersion: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  capturedAt: string;
  consumerModule?: TaxConsumerModule;
  taxInfo: BusinessTaxInfo;
  actorName?: string;
  actorRole?: UserRole;
}

export type BrandingDocumentType =
  | 'INVOICE'
  | 'QUOTATION'
  | 'SALES_ORDER'
  | 'COMPANY_DOCUMENT';

export const BRANDING_DOCUMENT_TYPES: BrandingDocumentType[] = [
  'INVOICE',
  'QUOTATION',
  'SALES_ORDER',
  'COMPANY_DOCUMENT',
];

export interface BusinessBranding {
  primaryLogo: FileAttachment | null;
  documentLogo: FileAttachment | null;
  favicon: FileAttachment | null;
  primaryColor: string;
  secondaryColor: string;
  tagline: string;
}

export interface ResolvedBrandingProfile {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
  documentType?: BrandingDocumentType;
  configured: BusinessBranding;
  effective: {
    primaryLogo: FileAttachment | null;
    documentLogo: FileAttachment | null;
    favicon: FileAttachment | null;
    primaryColor: string;
    secondaryColor: string;
    tagline: string;
  };
  defaultsApplied: {
    primaryLogo: boolean;
    documentLogo: boolean;
    favicon: boolean;
    primaryColor: boolean;
    secondaryColor: boolean;
    tagline: boolean;
    usingZyvoraDefault: boolean;
  };
  brandingUpdatedAt: string;
}

export interface BusinessIdentityRecord {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
  displayName: string;
  businessType: BusinessType;
  businessCategory: string;
  description: string;
  establishedDate: string;
  businessStatus: BusinessStatus;
  logo: FileAttachment | null;
  headquartersAddress: HeadquartersAddress;
  taxInfo: BusinessTaxInfo;
  taxVersion: number;
  taxUpdatedAt: string;
  branding: BusinessBranding;
  brandingUpdatedAt: string;
  primaryContact: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  createdAt: string;
  updatedAt: string;
  historicalTransactionCount: number;
  costCenterCode?: string;
  costBudgetMonthly?: number;
  expenseCategory?: string;
  profitCenterCode?: string;
  targetOmzetMonthly?: number;
  omzetReportCategory?: string;
}

export interface AuditFieldChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  businessId: string;
  module: string;
  entityType: string;
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE';
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: UserRole;
  beforeData: Record<string, unknown>;
  afterData: Record<string, unknown>;
  changedFields: AuditFieldChange[];
  createdAt: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const STORAGE_FILE = path.join(STORAGE_DIR, 'business-identity.json');
const AUDIT_FILE = path.join(STORAGE_DIR, 'business-audit-logs.json');

const nowIso = () => new Date().toISOString();

export const EMPTY_ADDRESS: HeadquartersAddress = {
  negara: 'ID',
  provinsi: '',
  kabupatenKota: '',
  kecamatan: '',
  kelurahanDesa: '',
  kodePos: '',
  alamatLengkap: '',
  koordinatPeta: '',
};

export const EMPTY_TAX_INFO: BusinessTaxInfo = {
  taxpayerName: '',
  npwp: '',
  isPkp: false,
  pkpNumber: '',
  taxAddress: '',
  taxEmail: '',
};

export const ZYVORA_DEFAULT_BRANDING = {
  primaryColor: '#0D5C7A',
  secondaryColor: '#09465E',
  tagline: 'Zyvora Enterprise ERP',
} as const;

export const EMPTY_BRANDING: BusinessBranding = {
  primaryLogo: null,
  documentLogo: null,
  favicon: null,
  primaryColor: '',
  secondaryColor: '',
  tagline: '',
};

const DEFAULT_RECORDS: BusinessIdentityRecord[] = [
  {
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    businessCode: 'BUS001001',
    businessName: 'PT Hizaki Kreasi Nusantara',
    commercialName: 'Hizaki Wedding Planner',
    displayName: 'Hizaki Wedding Planner',
    businessType: 'COMPANY',
    businessCategory: 'EVENT_WEDDING',
    description:
      'Perusahaan penyelenggara pernikahan, event korporat, dekorasi, dan penyewaan perlengkapan acara terpadu.',
    establishedDate: '2021-03-15',
    businessStatus: 'ACTIVE',
    logo: null,
    headquartersAddress: {
      negara: 'ID',
      provinsi: 'DKI Jakarta',
      kabupatenKota: 'Kota Jakarta Selatan',
      kecamatan: 'Kebayoran Baru',
      kelurahanDesa: 'Senayan',
      kodePos: '12190',
      alamatLengkap: 'Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A',
      koordinatPeta: '-6.2255, 106.8095',
    },
    taxInfo: {
      taxpayerName: 'PT HIZAKI KREASI NUSANTARA',
      npwp: '0941285540012000',
      isPkp: true,
      pkpNumber: 'S-120PKP/WPJ.04/KP.0203/2022',
      taxAddress:
        'Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A, Senayan, Kebayoran Baru, Jakarta Selatan 12190',
      taxEmail: 'tax@hizakiwedding.id',
    },
    taxVersion: 1,
    taxUpdatedAt: '2026-11-21T17:41:28.724Z',
    branding: { ...EMPTY_BRANDING },
    brandingUpdatedAt: '2026-11-21T17:41:28.724Z',
    primaryContact: 'Iklas Padli',
    contactEmail: 'iklaspadli85@gmail.com',
    contactPhone: '+62 812-3456-7890',
    website: 'https://hizakiwedding.id',
    createdAt: '2024-01-10T08:00:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
    historicalTransactionCount: 170,
  },
  {
    tenantId: DEFAULT_TENANT_ID,
    businessId: '8a1b2c3d-4e5f-4a6b-9c7d-0e1f2a3b4c5d',
    businessCode: 'BUS001002',
    businessName: 'CV Hizaki Dekorasi Utama',
    commercialName: 'Hizaki Dekor',
    displayName: 'Hizaki Dekor',
    businessType: 'CV',
    businessCategory: 'EVENT_WEDDING',
    description: 'Unit usaha dekorasi dan produksi properti acara di bawah grup Hizaki.',
    establishedDate: '2023-08-20',
    businessStatus: 'ACTIVE',
    logo: null,
    headquartersAddress: {
      negara: 'ID',
      provinsi: 'Jawa Barat',
      kabupatenKota: 'Kota Depok',
      kecamatan: 'Beji',
      kelurahanDesa: 'Kemiri Muka',
      kodePos: '16423',
      alamatLengkap: 'Jl. Margonda Raya No. 210',
      koordinatPeta: '',
    },
    taxInfo: {
      taxpayerName: 'CV HIZAKI DEKORASI UTAMA',
      npwp: '842901125014000',
      isPkp: false,
      pkpNumber: '',
      taxAddress: 'Jl. Margonda Raya No. 210, Kemiri Muka, Beji, Kota Depok 16423',
      taxEmail: 'finance.dekor@hizakiwedding.id',
    },
    taxVersion: 1,
    taxUpdatedAt: '2026-11-21T17:41:28.724Z',
    branding: { ...EMPTY_BRANDING },
    brandingUpdatedAt: '2026-11-21T17:41:28.724Z',
    primaryContact: 'Iklas Padli',
    contactEmail: 'dekor@hizakiwedding.id',
    contactPhone: '+62 812-9001-3344',
    website: '',
    createdAt: '2024-09-01T08:30:00.000Z',
    updatedAt: '2026-11-21T17:41:28.724Z',
    historicalTransactionCount: 37,
  },
];

let memoryBusinesses: BusinessIdentityRecord[] | null = null;
let memoryAuditLogs: AuditLogEntry[] | null = null;
const memoryBusinessSeqByTenant = new Map<string, number>();
const tenantBusinessLockQueue = new Map<string, Promise<unknown>>();

export function extractTenantShortCode(tenantCode: string): string {
  const cleaned = String(tenantCode || 'TNT-001')
    .trim()
    .toUpperCase()
    .replace(/^TNT-?/, '')
    .replace(/[^A-Z0-9]/g, '');
  if (!cleaned) return '001';
  if (/^\d+$/.test(cleaned) && cleaned.length < 3) {
    return cleaned.padStart(3, '0');
  }
  return cleaned.slice(0, 6);
}

function computeNextBusinessSeq(
  businesses: BusinessIdentityRecord[],
  tenantId: string,
  shortTenant: string
): number {
  const prefix = `BUS${shortTenant}`;
  const prefixRegex = new RegExp(`^${prefix}(\\d{3,})$`);
  let maxSeq = memoryBusinessSeqByTenant.get(tenantId) || 0;
  for (const b of businesses) {
    if (b.tenantId !== tenantId) continue;
    const match = prefixRegex.exec(String(b.businessCode || '').trim().toUpperCase());
    if (match) {
      const seq = Number.parseInt(match[1], 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return maxSeq + 1;
}

function withTenantBusinessLock<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
  const prev = tenantBusinessLockQueue.get(tenantId) || Promise.resolve();
  const next = prev.then(fn, fn);
  tenantBusinessLockQueue.set(
    tenantId,
    next.catch(() => undefined)
  );
  return next;
}

function sanitizeFileAttachment(raw: unknown): FileAttachment | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const fileName = String(obj.fileName ?? '').trim();
  if (!fileName) return null;

  const rawViewUrl = String(obj.viewUrl ?? '').trim();
  const isSafeViewUrl =
    !rawViewUrl ||
    rawViewUrl.startsWith('/api/files/view') ||
    /^https:\/\//i.test(rawViewUrl);

  const objectKey = String(obj.objectKey ?? '').trim();
  const safeViewUrl = isSafeViewUrl
    ? rawViewUrl || (objectKey ? `/api/files/view?key=${encodeURIComponent(objectKey)}` : undefined)
    : undefined;

  return {
    fileName: fileName.slice(0, 255),
    fileSize: Number(obj.fileSize) || 0,
    mimeType: String(obj.mimeType ?? 'application/octet-stream').trim().slice(0, 120),
    uploadedAt: String(obj.uploadedAt || nowIso()),
    storageProvider: obj.storageProvider === 'R2' ? 'R2' : 'LOCAL',
    ...(objectKey ? { objectKey } : {}),
    ...(obj.bucket ? { bucket: String(obj.bucket) } : {}),
    ...(safeViewUrl ? { viewUrl: safeViewUrl } : {}),
  };
}

export function normalizeAddress(raw: unknown): HeadquartersAddress {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_ADDRESS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    negara: String(obj.negara ?? 'ID').trim().toUpperCase() || 'ID',
    provinsi: String(obj.provinsi ?? '').trim(),
    kabupatenKota: String(obj.kabupatenKota ?? '').trim(),
    kecamatan: String(obj.kecamatan ?? '').trim(),
    kelurahanDesa: String(obj.kelurahanDesa ?? '').trim(),
    kodePos: String(obj.kodePos ?? '').trim(),
    alamatLengkap: String(obj.alamatLengkap ?? '').trim(),
    koordinatPeta: String(obj.koordinatPeta ?? '').trim(),
  };
}

export function normalizeNpwpDigits(raw: unknown): string {
  return String(raw ?? '').replace(/[.\-\s]/g, '').trim();
}

export function formatNpwpDisplay(digits: string): string {
  const clean = normalizeNpwpDigits(digits);
  if (clean.length === 15) {
    return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}.${clean.slice(8, 9)}-${clean.slice(9, 12)}.${clean.slice(12, 15)}`;
  }
  if (clean.length === 16) {
    return `${clean.slice(0, 4)}.${clean.slice(4, 8)}.${clean.slice(8, 12)}.${clean.slice(12, 16)}`;
  }
  return clean;
}

function normalizeTaxInfo(raw: unknown, fallback?: BusinessTaxInfo): BusinessTaxInfo {
  if (!raw || typeof raw !== 'object' || Object.keys(raw as Record<string, unknown>).length === 0) {
    return fallback ? { ...fallback } : { ...EMPTY_TAX_INFO };
  }
  const obj = raw as Record<string, unknown>;
  const isPkp =
    typeof obj.isPkp === 'boolean'
      ? obj.isPkp
      : ['true', 'ya', 'pkp', '1'].includes(String(obj.isPkp ?? '').trim().toLowerCase());
  const pkpNumber = isPkp ? String(obj.pkpNumber ?? '').trim() : '';

  return {
    taxpayerName: String(obj.taxpayerName ?? fallback?.taxpayerName ?? '').trim(),
    npwp: normalizeNpwpDigits(obj.npwp ?? fallback?.npwp ?? ''),
    isPkp,
    pkpNumber,
    taxAddress: String(obj.taxAddress ?? fallback?.taxAddress ?? '').trim(),
    taxEmail: String(obj.taxEmail ?? fallback?.taxEmail ?? '').trim(),
  };
}

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

function normalizeHexColor(raw: unknown): string {
  const val = String(raw ?? '').trim().toUpperCase();
  if (!val) return '';
  return HEX_COLOR_REGEX.test(val) ? val : '';
}

function normalizeBranding(
  raw: unknown,
  fallbackLogo: FileAttachment | null = null
): BusinessBranding {
  if (!raw || typeof raw !== 'object') {
    return {
      ...EMPTY_BRANDING,
      primaryLogo: fallbackLogo,
    };
  }
  const obj = raw as Record<string, unknown>;
  const primaryLogo = sanitizeFileAttachment(obj.primaryLogo) || fallbackLogo;
  return {
    primaryLogo,
    documentLogo: sanitizeFileAttachment(obj.documentLogo),
    favicon: sanitizeFileAttachment(obj.favicon),
    primaryColor: normalizeHexColor(obj.primaryColor),
    secondaryColor: normalizeHexColor(obj.secondaryColor),
    tagline: String(obj.tagline ?? '').trim().slice(0, 160),
  };
}

function normalizeRecord(raw: Partial<BusinessIdentityRecord>): BusinessIdentityRecord {
  const commercial = String(raw.commercialName || raw.displayName || raw.businessName || '').trim();
  const defaultMatch = DEFAULT_RECORDS.find((d) => d.businessId === raw.businessId);
  const fallbackHq = defaultMatch?.headquartersAddress || EMPTY_ADDRESS;
  const fallbackTax = defaultMatch?.taxInfo || EMPTY_TAX_INFO;
  const updatedAt = String(raw.updatedAt || nowIso());
  const createdAt = String(raw.createdAt || defaultMatch?.createdAt || updatedAt);
  const sanitizedLogo = sanitizeFileAttachment(raw.logo);
  const branding = normalizeBranding(raw.branding, sanitizedLogo);
  const syncedLogo = branding.primaryLogo || sanitizedLogo;

  let code = String(raw.businessCode || defaultMatch?.businessCode || 'BUS001001')
    .trim()
    .toUpperCase();
  if (raw.businessId === DEFAULT_BUSINESS_ID && code === '001') {
    code = 'BUS001001';
  } else if (raw.businessId === '8a1b2c3d-4e5f-4a6b-9c7d-0e1f2a3b4c5d' && code === '002') {
    code = 'BUS001002';
  }

  return {
    tenantId: String(raw.tenantId || DEFAULT_TENANT_ID),
    businessId: String(raw.businessId || DEFAULT_BUSINESS_ID),
    businessCode: code,
    businessName: String(raw.businessName || 'Hizaki Wedding Planner').trim(),
    commercialName: commercial || 'Hizaki Wedding Planner',
    displayName: commercial || 'Hizaki Wedding Planner',
    businessType: VALID_TYPES.includes(raw.businessType as BusinessType)
      ? (raw.businessType as BusinessType)
      : 'COMPANY',
    businessCategory: String(raw.businessCategory || 'EVENT_WEDDING').trim(),
    description: String(raw.description ?? '').trim(),
    establishedDate: String(raw.establishedDate ?? '').trim(),
    businessStatus: VALID_STATUSES.includes(raw.businessStatus as BusinessStatus)
      ? (raw.businessStatus as BusinessStatus)
      : 'ACTIVE',
    logo: syncedLogo,
    headquartersAddress: raw.headquartersAddress
      ? normalizeAddress(raw.headquartersAddress)
      : { ...fallbackHq },
    taxInfo: normalizeTaxInfo(raw.taxInfo, fallbackTax),
    taxVersion: Math.max(1, Number(raw.taxVersion) || defaultMatch?.taxVersion || 1),
    taxUpdatedAt: String(raw.taxUpdatedAt || defaultMatch?.taxUpdatedAt || updatedAt),
    branding: {
      ...branding,
      primaryLogo: syncedLogo,
    },
    brandingUpdatedAt: String(
      raw.brandingUpdatedAt || defaultMatch?.brandingUpdatedAt || updatedAt
    ),
    primaryContact: String(raw.primaryContact ?? '').trim(),
    contactEmail: String(raw.contactEmail ?? '').trim(),
    contactPhone: String(raw.contactPhone ?? '').trim(),
    website: String(raw.website ?? '').trim(),
    createdAt,
    updatedAt,
    historicalTransactionCount: Math.max(
      0,
      Number(raw.historicalTransactionCount ?? defaultMatch?.historicalTransactionCount ?? 0) || 0
    ),
  };
}

function readLocalBusinesses(): BusinessIdentityRecord[] {
  if (memoryBusinesses) return memoryBusinesses;
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const raw = fs.readFileSync(STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryBusinesses = parsed.map((item) => normalizeRecord(item));
        return memoryBusinesses;
      }
      if (parsed && typeof parsed === 'object' && parsed.businessId) {
        memoryBusinesses = [normalizeRecord(parsed), ...DEFAULT_RECORDS.slice(1)];
        writeLocalBusinesses(memoryBusinesses);
        return memoryBusinesses;
      }
    }
  } catch {
    // Fallback to default in-memory state if filesystem read fails
  }
  memoryBusinesses = DEFAULT_RECORDS.map((r) => ({
    ...r,
    headquartersAddress: { ...r.headquartersAddress },
    taxInfo: { ...r.taxInfo },
    branding: { ...r.branding },
  }));
  return memoryBusinesses;
}

function writeLocalBusinesses(records: BusinessIdentityRecord[]): void {
  memoryBusinesses = records;
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(records, null, 2), 'utf-8');
  } catch {
    // Continue in memory if disk write is unavailable
  }
}

function readLocalAuditLogs(): AuditLogEntry[] {
  if (memoryAuditLogs) return memoryAuditLogs;
  try {
    if (fs.existsSync(AUDIT_FILE)) {
      const raw = fs.readFileSync(AUDIT_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryAuditLogs = parsed as AuditLogEntry[];
        return memoryAuditLogs;
      }
    }
  } catch {
    // Fallback to empty array
  }
  memoryAuditLogs = [];
  return memoryAuditLogs;
}

function writeLocalAuditLogs(logs: AuditLogEntry[]): void {
  memoryAuditLogs = logs;
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(AUDIT_FILE, JSON.stringify(logs, null, 2), 'utf-8');
  } catch {
    // Continue in memory if disk write is unavailable
  }
}

export function getBusinessIdentity(
  tenantId = DEFAULT_TENANT_ID,
  businessId = DEFAULT_BUSINESS_ID
): BusinessIdentityRecord {
  const list = readLocalBusinesses();
  return (
    list.find((b) => b.tenantId === tenantId && b.businessId === businessId) ||
    list.find((b) => b.tenantId === tenantId) ||
    list.find((b) => b.businessId === businessId) ||
    list[0]
  );
}

export const VALID_TYPES: BusinessType[] = [
  'COMPANY',
  'GROUP',
  'ORGANIZATION',
  'PT',
  'CV',
  'FIRMA',
  'UMKM',
  'INDIVIDUAL',
];
export const VALID_STATUSES: BusinessStatus[] = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];
export const BUSINESS_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{1,19}$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const AUDITED_SCALAR_FIELDS: { key: keyof BusinessIdentityRecord; label: string }[] = [
  { key: 'businessName', label: 'Nama Business' },
  { key: 'commercialName', label: 'Nama Komersial' },
  { key: 'businessCode', label: 'Kode Business' },
  { key: 'businessType', label: 'Jenis Usaha' },
  { key: 'businessCategory', label: 'Kategori Usaha' },
  { key: 'description', label: 'Deskripsi Business' },
  { key: 'establishedDate', label: 'Tanggal Berdiri' },
  { key: 'businessStatus', label: 'Status Business' },
  { key: 'primaryContact', label: 'Primary Contact' },
  { key: 'contactEmail', label: 'Contact Email' },
  { key: 'contactPhone', label: 'Contact Phone' },
  { key: 'website', label: 'Website' },
];

const AUDITED_HQ_FIELDS: { key: keyof HeadquartersAddress; label: string }[] = [
  { key: 'negara', label: 'Negara (Kantor Pusat)' },
  { key: 'provinsi', label: 'Provinsi (Kantor Pusat)' },
  { key: 'kabupatenKota', label: 'Kabupaten/Kota (Kantor Pusat)' },
  { key: 'kecamatan', label: 'Kecamatan (Kantor Pusat)' },
  { key: 'kelurahanDesa', label: 'Kelurahan/Desa (Kantor Pusat)' },
  { key: 'kodePos', label: 'Kode Pos (Kantor Pusat)' },
  { key: 'alamatLengkap', label: 'Alamat Lengkap (Kantor Pusat)' },
  { key: 'koordinatPeta', label: 'Koordinat / Peta (Kantor Pusat)' },
];

function computeChangedFields(
  before: BusinessIdentityRecord,
  after: BusinessIdentityRecord
): AuditFieldChange[] {
  const changes: AuditFieldChange[] = [];

  for (const item of AUDITED_SCALAR_FIELDS) {
    const prevVal = String(before[item.key] ?? '');
    const nextVal = String(after[item.key] ?? '');
    if (prevVal !== nextVal) {
      changes.push({
        field: item.key,
        label: item.label,
        from: prevVal,
        to: nextVal,
      });
    }
  }

  const prevLogoKey = before.logo?.objectKey || before.logo?.fileName || '';
  const nextLogoKey = after.logo?.objectKey || after.logo?.fileName || '';
  if (prevLogoKey !== nextLogoKey) {
    changes.push({
      field: 'logo',
      label: 'Logo Perusahaan',
      from: before.logo?.fileName || '',
      to: after.logo?.fileName || '',
    });
  }

  for (const item of AUDITED_HQ_FIELDS) {
    const prevVal = String(before.headquartersAddress?.[item.key] ?? '');
    const nextVal = String(after.headquartersAddress?.[item.key] ?? '');
    if (prevVal !== nextVal) {
      changes.push({
        field: `headquartersAddress.${item.key}`,
        label: item.label,
        from: prevVal,
        to: nextVal,
      });
    }
  }

  return changes;
}

const AUDITED_TAX_FIELDS: { key: keyof BusinessTaxInfo; label: string }[] = [
  { key: 'taxpayerName', label: 'Nama Wajib Pajak' },
  { key: 'npwp', label: 'NPWP' },
  { key: 'isPkp', label: 'Status PKP' },
  { key: 'pkpNumber', label: 'Nomor Pengukuhan PKP' },
  { key: 'taxAddress', label: 'Alamat Pajak' },
  { key: 'taxEmail', label: 'Email Pajak' },
];

function formatTaxFieldForAudit(key: keyof BusinessTaxInfo, value: unknown): string {
  if (key === 'isPkp') {
    return value ? 'Ya (PKP)' : 'Tidak (Non-PKP)';
  }
  if (key === 'npwp') {
    return formatNpwpDisplay(String(value ?? ''));
  }
  return String(value ?? '');
}

function computeTaxChangedFields(
  before: BusinessTaxInfo,
  after: BusinessTaxInfo
): AuditFieldChange[] {
  const changes: AuditFieldChange[] = [];
  for (const item of AUDITED_TAX_FIELDS) {
    const prevRaw = before[item.key];
    const nextRaw = after[item.key];
    if (String(prevRaw ?? '') !== String(nextRaw ?? '')) {
      changes.push({
        field: `taxInfo.${item.key}`,
        label: item.label,
        from: formatTaxFieldForAudit(item.key, prevRaw),
        to: formatTaxFieldForAudit(item.key, nextRaw),
      });
    }
  }
  return changes;
}

function validateAndNormalizeTaxInfo(
  body: Record<string, unknown>
): { ok: true; data: BusinessTaxInfo } | { ok: false; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};

  const taxpayerName = String(body.taxpayerName ?? '').trim();
  const rawNpwpInput = String(body.npwp ?? '').trim();
  const hasInvalidNpwpChars = rawNpwpInput !== '' && /[^\d.\-\s]/.test(rawNpwpInput);
  const npwpDigits = normalizeNpwpDigits(rawNpwpInput);

  let isPkp = false;
  if (typeof body.isPkp === 'boolean') {
    isPkp = body.isPkp;
  } else {
    const pkpRaw = String(body.isPkp ?? '').trim().toLowerCase();
    if (['true', 'ya', 'pkp', '1'].includes(pkpRaw)) {
      isPkp = true;
    } else if (['false', 'tidak', 'non_pkp', 'non-pkp', '0', ''].includes(pkpRaw)) {
      isPkp = false;
    } else {
      fieldErrors.isPkp = 'Status PKP harus dipilih (Ya atau Tidak).';
    }
  }

  const rawPkpNumber = String(body.pkpNumber ?? '').trim();
  const pkpNumber = isPkp ? rawPkpNumber : '';
  const taxAddress = String(body.taxAddress ?? '').trim();
  const taxEmail = String(body.taxEmail ?? '').trim();

  if (!taxpayerName) {
    fieldErrors.taxpayerName = 'Nama Wajib Pajak wajib diisi.';
  } else if (taxpayerName.length < 2 || taxpayerName.length > 150) {
    fieldErrors.taxpayerName = 'Nama Wajib Pajak harus 2–150 karakter.';
  }

  if (!rawNpwpInput) {
    fieldErrors.npwp = 'NPWP wajib diisi.';
  } else if (hasInvalidNpwpChars) {
    fieldErrors.npwp = 'NPWP hanya boleh berisi angka serta pemisah titik (.) atau tanda hubung (-).';
  } else if (npwpDigits.length !== 15 && npwpDigits.length !== 16) {
    fieldErrors.npwp = 'NPWP harus 15 digit (format lama) atau 16 digit (format baru/NIK/Coretax).';
  } else if (/^0+$/.test(npwpDigits)) {
    fieldErrors.npwp = 'NPWP tidak boleh seluruhnya angka nol.';
  }

  if (isPkp) {
    if (!pkpNumber) {
      fieldErrors.pkpNumber = 'Nomor Pengukuhan PKP wajib diisi jika Status PKP adalah Ya.';
    } else if (pkpNumber.length < 5 || pkpNumber.length > 100) {
      fieldErrors.pkpNumber = 'Nomor Pengukuhan PKP harus 5–100 karakter.';
    }
  }

  if (!taxAddress) {
    fieldErrors.taxAddress = 'Alamat Pajak wajib diisi.';
  } else if (taxAddress.length < 5 || taxAddress.length > 500) {
    fieldErrors.taxAddress = 'Alamat Pajak harus 5–500 karakter.';
  }

  if (taxEmail) {
    if (taxEmail.length > 150 || !EMAIL_REGEX.test(taxEmail)) {
      fieldErrors.taxEmail = 'Format Email Pajak tidak valid.';
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      taxpayerName,
      npwp: npwpDigits,
      isPkp,
      pkpNumber,
      taxAddress,
      taxEmail,
    },
  };
}

const BRANDING_LOGO_ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);
const BRANDING_FAVICON_ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

function validateBrandingAttachment(
  raw: unknown,
  fieldKey: 'primaryLogo' | 'documentLogo' | 'favicon',
  fieldLabel: string,
  fieldErrors: Record<string, string>
): FileAttachment | null {
  if (raw === null || raw === undefined) return null;
  const sanitized = sanitizeFileAttachment(raw);
  if (!sanitized) {
    fieldErrors[fieldKey] = `${fieldLabel} tidak valid.`;
    return null;
  }
  const mime = sanitized.mimeType.toLowerCase();
  if (fieldKey === 'favicon') {
    if (!BRANDING_FAVICON_ALLOWED_MIMES.has(mime)) {
      fieldErrors[fieldKey] = `${fieldLabel} harus berformat ICO, PNG, JPG, atau WebP.`;
      return null;
    }
    if (sanitized.fileSize > 1 * 1024 * 1024) {
      fieldErrors[fieldKey] = `Ukuran ${fieldLabel} maksimal 1 MB.`;
      return null;
    }
  } else {
    if (!BRANDING_LOGO_ALLOWED_MIMES.has(mime)) {
      fieldErrors[fieldKey] = `${fieldLabel} harus berformat PNG, JPG, atau WebP.`;
      return null;
    }
    if (sanitized.fileSize > 5 * 1024 * 1024) {
      fieldErrors[fieldKey] = `Ukuran ${fieldLabel} maksimal 5 MB.`;
      return null;
    }
  }
  return sanitized;
}

function validateAndNormalizeBranding(
  body: Record<string, unknown>
): { ok: true; data: BusinessBranding } | { ok: false; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};

  const primaryLogo = validateBrandingAttachment(
    body.primaryLogo,
    'primaryLogo',
    'Logo Utama Business',
    fieldErrors
  );
  const documentLogo = validateBrandingAttachment(
    body.documentLogo,
    'documentLogo',
    'Logo untuk Dokumen',
    fieldErrors
  );
  const favicon = validateBrandingAttachment(
    body.favicon,
    'favicon',
    'Favicon',
    fieldErrors
  );

  const rawPrimaryColor = String(body.primaryColor ?? '').trim().toUpperCase();
  const rawSecondaryColor = String(body.secondaryColor ?? '').trim().toUpperCase();
  const tagline = String(body.tagline ?? '').trim();

  if (rawPrimaryColor && !HEX_COLOR_REGEX.test(rawPrimaryColor)) {
    fieldErrors.primaryColor =
      'Warna Utama Brand harus berformat hex valid (contoh: #0D5C7A).';
  }

  if (rawSecondaryColor && !HEX_COLOR_REGEX.test(rawSecondaryColor)) {
    fieldErrors.secondaryColor =
      'Warna Sekunder Brand harus berformat hex valid (contoh: #09465E).';
  }

  if (tagline.length > 160) {
    fieldErrors.tagline = 'Slogan atau Tagline maksimal 160 karakter.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      primaryLogo,
      documentLogo,
      favicon,
      primaryColor: rawPrimaryColor,
      secondaryColor: rawSecondaryColor,
      tagline,
    },
  };
}

function computeBrandingChangedFields(
  before: BusinessBranding,
  after: BusinessBranding
): AuditFieldChange[] {
  const changes: AuditFieldChange[] = [];

  const fileFields: {
    key: 'primaryLogo' | 'documentLogo' | 'favicon';
    label: string;
  }[] = [
    { key: 'primaryLogo', label: 'Logo Utama Business' },
    { key: 'documentLogo', label: 'Logo untuk Dokumen' },
    { key: 'favicon', label: 'Favicon' },
  ];

  for (const item of fileFields) {
    const prevKey = before[item.key]?.objectKey || before[item.key]?.fileName || '';
    const nextKey = after[item.key]?.objectKey || after[item.key]?.fileName || '';
    if (prevKey !== nextKey) {
      changes.push({
        field: `branding.${item.key}`,
        label: item.label,
        from: before[item.key]?.fileName || '(Default Zyvora)',
        to: after[item.key]?.fileName || '(Default Zyvora)',
      });
    }
  }

  if (before.primaryColor !== after.primaryColor) {
    changes.push({
      field: 'branding.primaryColor',
      label: 'Warna Utama Brand',
      from: before.primaryColor || `${ZYVORA_DEFAULT_BRANDING.primaryColor} (Default Zyvora)`,
      to: after.primaryColor || `${ZYVORA_DEFAULT_BRANDING.primaryColor} (Default Zyvora)`,
    });
  }

  if (before.secondaryColor !== after.secondaryColor) {
    changes.push({
      field: 'branding.secondaryColor',
      label: 'Warna Sekunder Brand',
      from: before.secondaryColor || `${ZYVORA_DEFAULT_BRANDING.secondaryColor} (Default Zyvora)`,
      to: after.secondaryColor || `${ZYVORA_DEFAULT_BRANDING.secondaryColor} (Default Zyvora)`,
    });
  }

  if (before.tagline !== after.tagline) {
    changes.push({
      field: 'branding.tagline',
      label: 'Slogan atau Tagline',
      from: before.tagline || `${ZYVORA_DEFAULT_BRANDING.tagline} (Default Zyvora)`,
      to: after.tagline || `${ZYVORA_DEFAULT_BRANDING.tagline} (Default Zyvora)`,
    });
  }

  return changes;
}

export function resolveBusinessBrandingProfile(
  business: BusinessIdentityRecord,
  documentType?: BrandingDocumentType
): ResolvedBrandingProfile {
  const configured = business.branding || { ...EMPTY_BRANDING };
  const effectivePrimaryLogo = configured.primaryLogo || business.logo || null;
  const effectiveDocumentLogo = configured.documentLogo || effectivePrimaryLogo || null;
  const effectiveFavicon = configured.favicon || null;
  const effectivePrimaryColor = configured.primaryColor || ZYVORA_DEFAULT_BRANDING.primaryColor;
  const effectiveSecondaryColor =
    configured.secondaryColor || ZYVORA_DEFAULT_BRANDING.secondaryColor;
  const effectiveTagline = configured.tagline || ZYVORA_DEFAULT_BRANDING.tagline;

  const defaultsApplied = {
    primaryLogo: !effectivePrimaryLogo,
    documentLogo: !effectiveDocumentLogo,
    favicon: !effectiveFavicon,
    primaryColor: !configured.primaryColor,
    secondaryColor: !configured.secondaryColor,
    tagline: !configured.tagline,
    usingZyvoraDefault:
      !effectivePrimaryLogo &&
      !configured.documentLogo &&
      !effectiveFavicon &&
      !configured.primaryColor &&
      !configured.secondaryColor &&
      !configured.tagline,
  };

  return {
    tenantId: business.tenantId,
    businessId: business.businessId,
    businessCode: business.businessCode,
    businessName: business.businessName,
    commercialName: business.commercialName,
    ...(documentType ? { documentType } : {}),
    configured: {
      primaryLogo: effectivePrimaryLogo,
      documentLogo: configured.documentLogo || null,
      favicon: effectiveFavicon,
      primaryColor: configured.primaryColor || '',
      secondaryColor: configured.secondaryColor || '',
      tagline: configured.tagline || '',
    },
    effective: {
      primaryLogo: effectivePrimaryLogo,
      documentLogo: effectiveDocumentLogo,
      favicon: effectiveFavicon,
      primaryColor: effectivePrimaryColor,
      secondaryColor: effectiveSecondaryColor,
      tagline: effectiveTagline,
    },
    defaultsApplied,
    brandingUpdatedAt: business.brandingUpdatedAt || business.updatedAt,
  };
}

function mapSupabaseRow(row: Record<string, unknown>): BusinessIdentityRecord {
  const commercial = String(row.commercial_name ?? row.business_name ?? '');
  const logo = sanitizeFileAttachment(row.logo);
  return normalizeRecord({
    tenantId: String(row.tenant_id),
    businessId: String(row.id),
    businessCode: String(row.business_code ?? ''),
    businessName: String(row.business_name ?? ''),
    commercialName: commercial,
    displayName: commercial,
    businessType: String(row.business_type ?? 'COMPANY').toUpperCase() as BusinessType,
    businessCategory: String(row.business_category ?? ''),
    description: String(row.description ?? ''),
    establishedDate: row.established_date ? String(row.established_date).slice(0, 10) : '',
    businessStatus: String(row.business_status ?? 'ACTIVE').toUpperCase() as BusinessStatus,
    logo,
    headquartersAddress: normalizeAddress(row.headquarters_address),
    taxInfo: normalizeTaxInfo(row.tax_info),
    taxVersion: Number(row.tax_version) || 1,
    taxUpdatedAt: row.tax_updated_at ? String(row.tax_updated_at) : String(row.updated_at ?? nowIso()),
    branding: normalizeBranding(row.branding, logo),
    brandingUpdatedAt: row.branding_updated_at
      ? String(row.branding_updated_at)
      : String(row.updated_at ?? nowIso()),
    primaryContact: String(row.primary_contact ?? ''),
    contactEmail: String(row.contact_email ?? ''),
    contactPhone: String(row.contact_phone ?? ''),
    website: String(row.website ?? ''),
    createdAt: row.created_at ? String(row.created_at) : String(row.updated_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
    historicalTransactionCount: Math.max(0, Number(row.historical_transaction_count) || 0),
  });
}

function handleSupabaseError(error: any) {
  if (error && typeof error.message === 'string') {
    const msg = error.message.toLowerCase();
    if (msg.includes('permission denied') || msg.includes('policy') || msg.includes('does not exist')) {
      disableSupabase();
    }
  }
}

export async function listBusinessesByTenant(tenantId: string): Promise<BusinessIdentityRecord[]> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('business_code', { ascending: true });

    if (!error) {
      return (data || []).map((row) => mapSupabaseRow(row as Record<string, unknown>));
    }
    handleSupabaseError(error);
  }

  return readLocalBusinesses()
    .filter((item) => item.tenantId === tenantId)
    .sort((a, b) => a.businessCode.localeCompare(b.businessCode));
}

export async function fetchBusinessByScope(
  tenantId: string,
  businessId: string
): Promise<BusinessIdentityRecord | null> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('id', businessId)
      .maybeSingle();

    if (!error) {
      return data ? mapSupabaseRow(data as Record<string, unknown>) : null;
    }
    handleSupabaseError(error);
  }

  return (
    readLocalBusinesses().find(
      (item) => item.tenantId === tenantId && item.businessId === businessId
    ) || null
  );
}

export async function isBusinessCodeTaken(
  tenantId: string,
  businessCode: string,
  excludeBusinessId: string
): Promise<boolean> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('businesses')
      .select('id')
      .eq('tenant_id', tenantId)
      .ilike('business_code', businessCode)
      .neq('id', excludeBusinessId)
      .limit(1);

    if (!error) {
      return Boolean(data && data.length > 0);
    }
    handleSupabaseError(error);
  }

  const normalized = businessCode.trim().toLowerCase();
  return readLocalBusinesses().some(
    (item) =>
      item.tenantId === tenantId &&
      item.businessId !== excludeBusinessId &&
      item.businessCode.trim().toLowerCase() === normalized
  );
}

export async function persistBusinessCreate(
  created: BusinessIdentityRecord
): Promise<BusinessIdentityRecord> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('businesses')
      .insert({
        id: created.businessId,
        tenant_id: created.tenantId,
        business_code: created.businessCode,
        business_name: created.businessName,
        commercial_name: created.commercialName,
        business_type: created.businessType,
        business_category: created.businessCategory,
        description: created.description,
        established_date: created.establishedDate || null,
        business_status: created.businessStatus,
        logo: created.logo,
        headquarters_address: created.headquartersAddress,
        tax_info: created.taxInfo,
        tax_version: created.taxVersion,
        tax_updated_at: created.taxUpdatedAt,
        branding: created.branding,
        branding_updated_at: created.brandingUpdatedAt,
        primary_contact: created.primaryContact,
        contact_email: created.contactEmail,
        contact_phone: created.contactPhone,
        website: created.website,
        historical_transaction_count: created.historicalTransactionCount ?? 0,
        created_at: created.createdAt || created.updatedAt,
        updated_at: created.updatedAt,
      })
      .select('*')
      .single();

    if (!error && data) {
      return mapSupabaseRow(data as Record<string, unknown>);
    }
    if (error) {
      handleSupabaseError(error);
    }
  }

  const list = readLocalBusinesses();
  writeLocalBusinesses([...list, created]);
  return created;
}

export async function peekNextBusinessCode(
  tenantId: string,
  tenantCode: string
): Promise<string> {
  const shortTenant = extractTenantShortCode(tenantCode);
  const existing = await listBusinessesByTenant(tenantId);
  const seq = computeNextBusinessSeq(existing, tenantId, shortTenant);
  return `BUS${shortTenant}${String(seq).padStart(3, '0')}`;
}

export async function createBusinessWithAutoCode(
  tenantId: string,
  tenantCode: string,
  buildRecord: (generatedCode: string) => BusinessIdentityRecord
): Promise<BusinessIdentityRecord> {
  const shortTenant = extractTenantShortCode(tenantCode);
  const supabase = getSupabaseAdminClient();

  if (supabase) {
    // Try PostgreSQL atomic sequence RPC first, with retry on unique constraint conflict
    for (let attempt = 0; attempt < 5; attempt++) {
      let candidateCode = '';
      const { data: rpcCode, error: rpcErr } = await supabase.rpc('next_business_code', {
        p_tenant_id: tenantId,
      });
      if (!rpcErr && typeof rpcCode === 'string' && rpcCode.trim()) {
        candidateCode = rpcCode.trim().toUpperCase();
      } else {
        const list = await listBusinessesByTenant(tenantId);
        const seq = computeNextBusinessSeq(list, tenantId, shortTenant) + attempt;
        candidateCode = `BUS${shortTenant}${String(seq).padStart(3, '0')}`;
      }

      const record = buildRecord(candidateCode);
      try {
        return await persistBusinessCreate(record);
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (attempt < 4 && (msg.includes('duplicate') || msg.includes('23505') || msg.includes('unique'))) {
          continue;
        }
        throw err;
      }
    }
    throw new Error('Gagal menghasilkan Kode Business unik secara bersamaan. Coba lagi.');
  }

  return withTenantBusinessLock(tenantId, async () => {
    const list = readLocalBusinesses();
    const seq = computeNextBusinessSeq(list, tenantId, shortTenant);
    memoryBusinessSeqByTenant.set(tenantId, seq);
    const generatedCode = `BUS${shortTenant}${String(seq).padStart(3, '0')}`;
    const record = buildRecord(generatedCode);
    writeLocalBusinesses([...list, record]);
    return record;
  });
}

export async function persistBusinessUpdate(
  updated: BusinessIdentityRecord
): Promise<BusinessIdentityRecord> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('businesses')
      .update({
        business_name: updated.businessName,
        commercial_name: updated.commercialName,
        business_type: updated.businessType,
        business_category: updated.businessCategory,
        description: updated.description,
        established_date: updated.establishedDate || null,
        business_status: updated.businessStatus,
        logo: updated.logo,
        headquarters_address: updated.headquartersAddress,
        tax_info: updated.taxInfo,
        tax_version: updated.taxVersion,
        tax_updated_at: updated.taxUpdatedAt,
        branding: updated.branding,
        branding_updated_at: updated.brandingUpdatedAt,
        primary_contact: updated.primaryContact,
        contact_email: updated.contactEmail,
        contact_phone: updated.contactPhone,
        website: updated.website,
        updated_at: updated.updatedAt,
      })
      .eq('tenant_id', updated.tenantId)
      .eq('id', updated.businessId)
      .select('*')
      .single();

    if (!error && data) {
      return mapSupabaseRow(data as Record<string, unknown>);
    }
    if (error) {
      handleSupabaseError(error);
    }
  }

  const list = readLocalBusinesses();
  const idx = list.findIndex(
    (item) => item.tenantId === updated.tenantId && item.businessId === updated.businessId
  );
  if (idx === -1) {
    writeLocalBusinesses([updated, ...list]);
  } else {
    const next = [...list];
    next[idx] = updated;
    writeLocalBusinesses(next);
  }
  return updated;
}

export async function appendAuditLog(entry: AuditLogEntry): Promise<void> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    const { error } = await supabase.from('audit_logs').insert({
      id: entry.id,
      tenant_id: entry.tenantId,
      business_id: entry.businessId,
      module: entry.module,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      action: entry.action,
      actor_id: entry.actorId,
      actor_name: entry.actorName,
      actor_email: entry.actorEmail,
      actor_role: entry.actorRole,
      before_data: entry.beforeData,
      after_data: entry.afterData,
      changed_fields: entry.changedFields,
      created_at: entry.createdAt,
    });
    if (!error) {
      return;
    }
    handleSupabaseError(error);
  }

  const logs = readLocalAuditLogs();
  writeLocalAuditLogs([entry, ...logs]);
}

export async function listAuditLogs(
  tenantId: string,
  businessId: string,
  entityType?: string,
  limit = 50
): Promise<AuditLogEntry[]> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    let query = supabase
      .from('audit_logs')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('business_id', businessId)
      .eq('module', 'PROFIL_BISNIS');

    if (entityType) {
      query = query.eq('entity_type', entityType);
    }

    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(limit);

    if (!error) {
      return (data || []).map((row) => ({
        id: String(row.id),
        tenantId: String(row.tenant_id),
        businessId: String(row.business_id),
        module: String(row.module),
        entityType: String(row.entity_type),
        entityId: String(row.entity_id),
        action: String(row.action) as AuditLogEntry['action'],
        actorId: String(row.actor_id),
        actorName: String(row.actor_name),
        actorEmail: String(row.actor_email),
        actorRole: String(row.actor_role) as UserRole,
        beforeData: (row.before_data as Record<string, unknown>) || {},
        afterData: (row.after_data as Record<string, unknown>) || {},
        changedFields: (row.changed_fields as AuditFieldChange[]) || [],
        createdAt: String(row.created_at),
      }));
    }
    handleSupabaseError(error);
  }

  return readLocalAuditLogs()
    .filter(
      (item) =>
        item.tenantId === tenantId &&
        item.businessId === businessId &&
        item.module === 'PROFIL_BISNIS' &&
        (!entityType || item.entityType === entityType)
    )
    .slice(0, limit);
}

export async function listOrganizationAuditLogs(
  tenantId: string,
  entityType?: string,
  limit = 100
): Promise<AuditLogEntry[]> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    let query = supabase
      .from('audit_logs')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('module', 'STRUKTUR_ORGANISASI');

    if (entityType) {
      query = query.eq('entity_type', entityType);
    }

    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(limit);

    if (!error) {
      return (data || []).map((row) => ({
        id: String(row.id),
        tenantId: String(row.tenant_id),
        businessId: String(row.business_id),
        module: String(row.module),
        entityType: String(row.entity_type),
        entityId: String(row.entity_id),
        action: String(row.action) as AuditLogEntry['action'],
        actorId: String(row.actor_id),
        actorName: String(row.actor_name),
        actorEmail: String(row.actor_email),
        actorRole: String(row.actor_role) as UserRole,
        beforeData: (row.before_data as Record<string, unknown>) || {},
        afterData: (row.after_data as Record<string, unknown>) || {},
        changedFields: (row.changed_fields as AuditFieldChange[]) || [],
        createdAt: String(row.created_at),
      }));
    }
    handleSupabaseError(error);
  }

  return readLocalAuditLogs()
    .filter(
      (item) =>
        item.tenantId === tenantId &&
        item.module === 'STRUKTUR_ORGANISASI' &&
        (!entityType || item.entityType === entityType)
    )
    .slice(0, limit);
}

async function listTaxHistory(
  tenantId: string,
  business: BusinessIdentityRecord
): Promise<{ versions: TaxSnapshotRecord[]; logs: AuditLogEntry[] }> {
  const logs = await listAuditLogs(tenantId, business.businessId, 'BUSINESS_TAX_INFO', 100);
  const chronological = [...logs].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  if (chronological.length === 0) {
    return {
      logs,
      versions: [
        {
          tenantId: business.tenantId,
          businessId: business.businessId,
          businessCode: business.businessCode,
          businessName: business.businessName,
          taxVersion: business.taxVersion,
          effectiveFrom: business.taxUpdatedAt || business.updatedAt,
          effectiveTo: null,
          capturedAt: nowIso(),
          taxInfo: { ...business.taxInfo },
        },
      ],
    };
  }

  const versionsAsc: TaxSnapshotRecord[] = [];
  const firstLog = chronological[0];
  const initialTax = normalizeTaxInfo(firstLog.beforeData);
  const initialVersion = Math.max(1, Number(firstLog.beforeData?.taxVersion) || 1);
  const initialEffectiveFrom = String(
    firstLog.beforeData?.effectiveFrom || business.establishedDate || firstLog.createdAt
  );

  versionsAsc.push({
    tenantId: business.tenantId,
    businessId: business.businessId,
    businessCode: business.businessCode,
    businessName: business.businessName,
    taxVersion: initialVersion,
    effectiveFrom: initialEffectiveFrom,
    effectiveTo: firstLog.createdAt,
    capturedAt: firstLog.createdAt,
    taxInfo: initialTax,
  });

  chronological.forEach((log, idx) => {
    const nextLog = chronological[idx + 1];
    const ver = Math.max(
      initialVersion + idx + 1,
      Number(log.afterData?.taxVersion) || initialVersion + idx + 1
    );
    versionsAsc.push({
      tenantId: business.tenantId,
      businessId: business.businessId,
      businessCode: business.businessCode,
      businessName: business.businessName,
      taxVersion: ver,
      effectiveFrom: String(log.afterData?.effectiveFrom || log.createdAt),
      effectiveTo: nextLog ? nextLog.createdAt : null,
      capturedAt: log.createdAt,
      taxInfo: normalizeTaxInfo(log.afterData),
      actorName: log.actorName,
      actorRole: log.actorRole,
    });
  });

  // Ensure the latest version always aligns with the active business record
  const latest = versionsAsc[versionsAsc.length - 1];
  if (latest) {
    latest.taxVersion = Math.max(latest.taxVersion, business.taxVersion);
    latest.taxInfo = { ...business.taxInfo };
    latest.effectiveTo = null;
  }

  return {
    logs,
    versions: [...versionsAsc].reverse(),
  };
}

export async function resolveBusinessTaxSnapshot(
  tenantId: string,
  businessId: string,
  issuedAt?: string,
  consumerModule?: TaxConsumerModule
): Promise<TaxSnapshotRecord | null> {
  const business = await fetchBusinessByScope(tenantId, businessId);
  if (!business) return null;

  const { versions } = await listTaxHistory(tenantId, business);
  const now = nowIso();

  if (!issuedAt) {
    const active = versions[0];
    return {
      ...active,
      capturedAt: now,
      ...(consumerModule ? { consumerModule } : {}),
    };
  }

  const targetMs = Date.parse(issuedAt);
  if (Number.isNaN(targetMs)) {
    throw new Error('Format tanggal dokumen (at) tidak valid. Gunakan format ISO 8601.');
  }

  // versions is newest-first; sort ascending to find exact interval
  const ascending = [...versions].sort((a, b) => a.taxVersion - b.taxVersion);
  let matched = ascending[0];
  for (const ver of ascending) {
    const fromMs = Date.parse(ver.effectiveFrom);
    const toMs = ver.effectiveTo ? Date.parse(ver.effectiveTo) : Number.POSITIVE_INFINITY;
    if (!Number.isNaN(fromMs) && targetMs >= fromMs && targetMs < toMs) {
      matched = ver;
      break;
    }
    if (!Number.isNaN(fromMs) && targetMs >= fromMs && ver.effectiveTo === null) {
      matched = ver;
    }
  }

  return {
    ...matched,
    capturedAt: now,
    ...(consumerModule ? { consumerModule } : {}),
  };
}

export function resolveTenantScope(
  req: Request,
  actor: ActorContext
): { ok: true; tenantId: string; businessId: string } | { ok: false; message: string } {
  const headerTenant = String(req.headers['x-tenant-id'] ?? '').trim();
  const headerBusiness = String(req.headers['x-business-id'] ?? '').trim();
  const queryBusiness = String(req.query.businessId ?? '').trim();

  if (headerTenant && headerTenant !== actor.tenantId) {
    return {
      ok: false,
      message: 'Akses ditolak: Tenant ID pada permintaan tidak sesuai dengan hak akses pengguna.',
    };
  }

  return {
    ok: true,
    tenantId: actor.tenantId,
    businessId: queryBusiness || headerBusiness || actor.businessId,
  };
}

export function createBusinessIdentityRouter(): Router {
  const router = Router();

  router.get('/businesses', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk melihat daftar Business.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const list = await listBusinessesByTenant(scope.tenantId);
      res.json({
        data: list.map((b) => {
          const resolved = resolveBusinessBrandingProfile(b);
          return {
            tenantId: b.tenantId,
            businessId: b.businessId,
            businessCode: b.businessCode,
            businessName: b.businessName,
            commercialName: b.commercialName,
            businessStatus: b.businessStatus,
            taxVersion: b.taxVersion,
            taxInfo: b.taxInfo,
            brandingUpdatedAt: b.brandingUpdatedAt,
            usingZyvoraDefaultBranding: resolved.defaultsApplied.usingZyvoraDefault,
          };
        }),
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar Business.',
      });
    }
  });

  router.get('/branding', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk melihat Branding Profil Bisnis.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const business = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!business) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const resolved = resolveBusinessBrandingProfile(business);
      res.json({
        data: {
          ...resolved,
          headquartersAddress: business.headquartersAddress,
          contactEmail: business.contactEmail,
          contactPhone: business.contactPhone,
          website: business.website,
          taxInfo: business.taxInfo,
          storageMode: getStorageMode(),
        },
        zyvoraDefaults: ZYVORA_DEFAULT_BRANDING,
        permissions: actor.permissions,
        role: actor.role,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat Branding.',
      });
    }
  });

  router.put('/branding', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:update')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} hanya memiliki akses baca dan tidak dapat mengubah Branding.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const current = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!current) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const validation = validateAndNormalizeBranding(body);
      if (!validation.ok) {
        res.status(400).json({
          error: 'Periksa kembali aset atau format warna Branding yang dimasukkan.',
          fieldErrors: validation.fieldErrors,
        });
        return;
      }

      const nextBranding = validation.data;
      const beforeBranding = resolveBusinessBrandingProfile(current).configured;
      const changedFields = computeBrandingChangedFields(beforeBranding, nextBranding);

      if (changedFields.length === 0) {
        const resolved = resolveBusinessBrandingProfile(current);
        res.json({
          data: {
            ...resolved,
            headquartersAddress: current.headquartersAddress,
            contactEmail: current.contactEmail,
            contactPhone: current.contactPhone,
            website: current.website,
            taxInfo: current.taxInfo,
            storageMode: getStorageMode(),
          },
          message: 'Tidak ada perubahan Branding untuk disimpan.',
          auditRecorded: false,
        });
        return;
      }

      const timestamp = nowIso();
      const candidateRecord: BusinessIdentityRecord = {
        ...current,
        logo: nextBranding.primaryLogo,
        branding: nextBranding,
        brandingUpdatedAt: timestamp,
        updatedAt: timestamp,
      };

      const saved = await persistBusinessUpdate(candidateRecord);
      const savedResolved = resolveBusinessBrandingProfile(saved);

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'PROFIL_BISNIS',
        entityType: 'BUSINESS_BRANDING',
        entityId: saved.businessId,
        action: 'UPDATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: { ...beforeBranding },
        afterData: { ...savedResolved.configured },
        changedFields,
        createdAt: timestamp,
      });

      res.json({
        data: {
          ...savedResolved,
          headquartersAddress: saved.headquartersAddress,
          contactEmail: saved.contactEmail,
          contactPhone: saved.contactPhone,
          website: saved.website,
          taxInfo: saved.taxInfo,
          storageMode: getStorageMode(),
        },
        message: savedResolved.defaultsApplied.usingZyvoraDefault
          ? 'Branding dikembalikan ke identitas default Zyvora dan dicatat dalam Audit Log.'
          : 'Branding Business berhasil diperbarui dan dicatat dalam Audit Log.',
        auditRecorded: true,
        changedFieldsCount: changedFields.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan Branding.',
      });
    }
  });

  router.get('/branding/document-context', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin membaca konteks Branding dokumen.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const rawDocType = String(req.query.docType ?? 'INVOICE').trim().toUpperCase();
      if (!BRANDING_DOCUMENT_TYPES.includes(rawDocType as BrandingDocumentType)) {
        res.status(400).json({
          error: `Tipe dokumen tidak valid. Gunakan salah satu: ${BRANDING_DOCUMENT_TYPES.join(', ')}.`,
        });
        return;
      }

      const business = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!business) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const resolved = resolveBusinessBrandingProfile(
        business,
        rawDocType as BrandingDocumentType
      );

      res.json({
        data: {
          ...resolved,
          documentHeader: {
            logo: resolved.effective.documentLogo,
            usingZyvoraDefaultLogo: resolved.defaultsApplied.documentLogo,
            businessName: business.businessName,
            commercialName: business.commercialName,
            tagline: resolved.effective.tagline,
            primaryColor: resolved.effective.primaryColor,
            secondaryColor: resolved.effective.secondaryColor,
            address: business.headquartersAddress,
            contactEmail: business.contactEmail,
            contactPhone: business.contactPhone,
            website: business.website,
            taxInfo: business.taxInfo,
          },
        },
        supportedDocumentTypes: BRANDING_DOCUMENT_TYPES,
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengambil konteks Branding dokumen.',
      });
    }
  });

  router.get('/tax', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk melihat Informasi Pajak.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const business = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!business) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      res.json({
        data: {
          tenantId: business.tenantId,
          businessId: business.businessId,
          businessCode: business.businessCode,
          businessName: business.businessName,
          commercialName: business.commercialName,
          taxInfo: business.taxInfo,
          taxVersion: business.taxVersion,
          taxUpdatedAt: business.taxUpdatedAt,
          headquartersAddress: business.headquartersAddress,
          storageMode: getStorageMode(),
        },
        permissions: actor.permissions,
        role: actor.role,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat Informasi Pajak.',
      });
    }
  });

  router.put('/tax', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:update')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} hanya memiliki akses baca dan tidak dapat mengubah Informasi Pajak.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const current = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!current) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const validation = validateAndNormalizeTaxInfo(body);
      if (!validation.ok) {
        res.status(400).json({
          error: 'Periksa kembali data pajak yang wajib diisi atau format NPWP/Email belum valid.',
          fieldErrors: validation.fieldErrors,
        });
        return;
      }

      const nextTaxInfo = validation.data;
      const changedFields = computeTaxChangedFields(current.taxInfo, nextTaxInfo);

      if (changedFields.length === 0) {
        res.json({
          data: {
            tenantId: current.tenantId,
            businessId: current.businessId,
            businessCode: current.businessCode,
            businessName: current.businessName,
            commercialName: current.commercialName,
            taxInfo: current.taxInfo,
            taxVersion: current.taxVersion,
            taxUpdatedAt: current.taxUpdatedAt,
            headquartersAddress: current.headquartersAddress,
            storageMode: getStorageMode(),
          },
          message: 'Tidak ada perubahan Informasi Pajak untuk disimpan.',
          auditRecorded: false,
        });
        return;
      }

      const timestamp = nowIso();
      const nextVersion = current.taxVersion + 1;
      const candidateRecord: BusinessIdentityRecord = {
        ...current,
        taxInfo: nextTaxInfo,
        taxVersion: nextVersion,
        taxUpdatedAt: timestamp,
        updatedAt: timestamp,
      };

      const saved = await persistBusinessUpdate(candidateRecord);

      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'PROFIL_BISNIS',
        entityType: 'BUSINESS_TAX_INFO',
        entityId: saved.businessId,
        action: 'UPDATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: {
          taxVersion: current.taxVersion,
          effectiveFrom: current.taxUpdatedAt || current.updatedAt,
          effectiveTo: timestamp,
          ...current.taxInfo,
        },
        afterData: {
          taxVersion: saved.taxVersion,
          effectiveFrom: timestamp,
          effectiveTo: null,
          ...saved.taxInfo,
        },
        changedFields,
        createdAt: timestamp,
      });

      res.json({
        data: {
          tenantId: saved.tenantId,
          businessId: saved.businessId,
          businessCode: saved.businessCode,
          businessName: saved.businessName,
          commercialName: saved.commercialName,
          taxInfo: saved.taxInfo,
          taxVersion: saved.taxVersion,
          taxUpdatedAt: saved.taxUpdatedAt,
          headquartersAddress: saved.headquartersAddress,
          storageMode: getStorageMode(),
        },
        message: `Informasi Pajak berhasil disimpan (Versi ${saved.taxVersion}) dan dicatat dalam Audit Log.`,
        auditRecorded: true,
        changedFieldsCount: changedFields.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan Informasi Pajak.',
      });
    }
  });

  router.get('/tax/history', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'audit_log:read')) {
        res.status(403).json({
          error: `Role ${actor.role} tidak memiliki izin untuk melihat histori dan Audit Log Informasi Pajak.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const business = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!business) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const { versions, logs } = await listTaxHistory(scope.tenantId, business);
      res.json({
        data: {
          versions,
          auditLogs: logs,
        },
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat histori Informasi Pajak.',
      });
    }
  });

  router.get('/tax/snapshot', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin membaca snapshot Informasi Pajak.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const rawModule = String(req.query.module ?? '').trim().toUpperCase();
      let consumerModule: TaxConsumerModule | undefined;
      if (rawModule) {
        if (!TAX_CONSUMER_MODULES.includes(rawModule as TaxConsumerModule)) {
          res.status(400).json({
            error: `Modul konsumen tidak dikenali. Gunakan salah satu: ${TAX_CONSUMER_MODULES.join(', ')}.`,
          });
          return;
        }
        consumerModule = rawModule as TaxConsumerModule;
      }

      const issuedAt = String(req.query.at ?? '').trim() || undefined;
      if (issuedAt && Number.isNaN(Date.parse(issuedAt))) {
        res.status(400).json({
          error: 'Parameter tanggal dokumen (at) tidak valid. Gunakan format ISO 8601.',
        });
        return;
      }

      const snapshot = await resolveBusinessTaxSnapshot(
        scope.tenantId,
        scope.businessId,
        issuedAt,
        consumerModule
      );
      if (!snapshot) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      res.json({
        data: snapshot,
        supportedModules: TAX_CONSUMER_MODULES,
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengambil snapshot Informasi Pajak.',
      });
    }
  });

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:read')) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk melihat Informasi Umum Profil Bisnis.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const record = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!record) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      res.json({
        data: {
          ...record,
          storageMode: getStorageMode(),
        },
        permissions: actor.permissions,
        role: actor.role,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat Informasi Umum.',
      });
    }
  });

  router.get('/audit-logs', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'audit_log:read')) {
        res.status(403).json({
          error: `Role ${actor.role} tidak memiliki izin untuk melihat Audit Log.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const entityType = String(req.query.entityType ?? '').trim() || undefined;
      const logs = await listAuditLogs(scope.tenantId, scope.businessId, entityType);
      res.json({
        data: logs,
        storageMode: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat Audit Log.',
      });
    }
  });

  router.put('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'business_profile:update')) {
        res.status(403).json({
          error: `Akses ditolak: Role ${actor.role} hanya memiliki akses baca dan tidak dapat mengubah Informasi Umum.`,
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const current = await fetchBusinessByScope(scope.tenantId, scope.businessId);
      if (!current) {
        res.status(404).json({ error: 'Data Business tidak ditemukan dalam scope Tenant ini.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;

      const businessName = String(body.businessName ?? '').trim();
      const commercialName = String(body.commercialName ?? body.displayName ?? '').trim();
      const businessCode = String(body.businessCode ?? current.businessCode)
        .trim()
        .toUpperCase();
      const businessType = String(body.businessType ?? '')
        .trim()
        .toUpperCase() as BusinessType;
      const businessCategory = String(body.businessCategory ?? '').trim();
      const description = String(body.description ?? '').trim();
      const establishedDate = String(body.establishedDate ?? '').trim();
      const businessStatus = String(body.businessStatus ?? current.businessStatus)
        .trim()
        .toUpperCase() as BusinessStatus;

      const logo =
        body.logo !== undefined ? sanitizeFileAttachment(body.logo) : current.logo;

      const headquartersAddress =
        body.headquartersAddress !== undefined
          ? normalizeAddress(body.headquartersAddress)
          : current.headquartersAddress;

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
      const websiteRaw =
        body.website !== undefined ? String(body.website ?? '').trim() : current.website;

      // Kode Business bersifat permanen dan tidak dapat diedit manual
      if (businessCode !== current.businessCode) {
        res.status(400).json({
          error: 'Kode Business bersifat permanen dan tidak dapat diedit manual.',
          fieldErrors: {
            businessCode: `Kode Business (${current.businessCode}) bersifat permanen dan tidak boleh diubah.`,
          },
        });
        return;
      }

      if (
        businessStatus !== current.businessStatus &&
        !hasPermission(actor, 'business_profile:manage_status')
      ) {
        res.status(403).json({
          error: `Role ${actor.role} tidak memiliki izin mengubah Status Business.`,
          fieldErrors: {
            businessStatus: 'Hanya Owner atau Super Admin yang dapat mengubah Status Business.',
          },
        });
        return;
      }

      const fieldErrors: Record<string, string> = {};

      if (!businessName) {
        fieldErrors.businessName = 'Nama Business wajib diisi.';
      } else if (businessName.length < 2 || businessName.length > 150) {
        fieldErrors.businessName = 'Nama Business harus 2–150 karakter.';
      }

      if (!commercialName) {
        fieldErrors.commercialName = 'Nama Komersial wajib diisi.';
      } else if (commercialName.length < 2 || commercialName.length > 150) {
        fieldErrors.commercialName = 'Nama Komersial harus 2–150 karakter.';
      }

      if (!VALID_TYPES.includes(businessType)) {
        fieldErrors.businessType = 'Pilih Jenis Usaha yang valid.';
      }

      if (!businessCategory) {
        fieldErrors.businessCategory = 'Kategori Usaha wajib diisi.';
      } else if (businessCategory.length < 2 || businessCategory.length > 100) {
        fieldErrors.businessCategory = 'Kategori Usaha harus 2–100 karakter.';
      }

      if (description.length > 1000) {
        fieldErrors.description = 'Deskripsi Business maksimal 1000 karakter.';
      }

      if (establishedDate) {
        if (!DATE_REGEX.test(establishedDate) || Number.isNaN(Date.parse(establishedDate))) {
          fieldErrors.establishedDate = 'Format Tanggal Berdiri harus YYYY-MM-DD.';
        } else {
          const todayStr = new Date().toISOString().slice(0, 10);
          if (establishedDate > todayStr) {
            fieldErrors.establishedDate = 'Tanggal Berdiri tidak boleh melebihi tanggal hari ini.';
          }
        }
      }

      if (!VALID_STATUSES.includes(businessStatus)) {
        fieldErrors.businessStatus = 'Status Business harus ACTIVE, INACTIVE, atau SUSPENDED.';
      }

      // Headquarters Address validation (Tab 2)
      if (!headquartersAddress.negara) {
        fieldErrors['hq.negara'] = 'Negara kantor pusat wajib dipilih.';
      }
      if (!headquartersAddress.provinsi) {
        fieldErrors['hq.provinsi'] = 'Provinsi kantor pusat wajib diisi.';
      }
      if (!headquartersAddress.kabupatenKota) {
        fieldErrors['hq.kabupatenKota'] = 'Kabupaten / Kota kantor pusat wajib diisi.';
      }
      if (!headquartersAddress.alamatLengkap) {
        fieldErrors['hq.alamatLengkap'] = 'Alamat lengkap kantor pusat wajib diisi.';
      } else if (headquartersAddress.alamatLengkap.length > 500) {
        fieldErrors['hq.alamatLengkap'] = 'Alamat lengkap maksimal 500 karakter.';
      }
      if (headquartersAddress.kodePos) {
        if (headquartersAddress.negara === 'ID' && !/^\d{5}$/.test(headquartersAddress.kodePos)) {
          fieldErrors['hq.kodePos'] = 'Kode pos Indonesia harus 5 digit angka.';
        } else if (headquartersAddress.kodePos.length > 12) {
          fieldErrors['hq.kodePos'] = 'Kode pos maksimal 12 karakter.';
        }
      }
      if (headquartersAddress.koordinatPeta.length > 255) {
        fieldErrors['hq.koordinatPeta'] = 'Koordinat atau tautan peta maksimal 255 karakter.';
      }

      if (!primaryContact) {
        fieldErrors.primaryContact = 'Primary Contact (PIC) wajib diisi.';
      }

      if (!contactEmail) {
        fieldErrors.contactEmail = 'Contact Email wajib diisi.';
      } else if (!EMAIL_REGEX.test(contactEmail)) {
        fieldErrors.contactEmail = 'Format email tidak valid.';
      }

      if (!contactPhone) {
        fieldErrors.contactPhone = 'Contact Phone wajib diisi.';
      }

      let normalizedWebsite = '';
      if (websiteRaw) {
        const candidate = /^https?:\/\//i.test(websiteRaw) ? websiteRaw : `https://${websiteRaw}`;
        try {
          const parsedUrl = new URL(candidate);
          if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
            fieldErrors.website = 'Website harus menggunakan protokol http atau https.';
          } else {
            normalizedWebsite = candidate;
          }
        } catch {
          fieldErrors.website = 'Format URL website tidak valid.';
        }
      }

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: 'Periksa kembali field yang wajib diisi atau formatnya belum sesuai.',
          fieldErrors,
        });
        return;
      }

      const candidateRecord: BusinessIdentityRecord = {
        tenantId: current.tenantId,
        businessId: current.businessId,
        businessCode: current.businessCode,
        businessName,
        commercialName,
        displayName: commercialName,
        businessType,
        businessCategory,
        description,
        establishedDate,
        businessStatus,
        logo,
        headquartersAddress,
        taxInfo: current.taxInfo,
        taxVersion: current.taxVersion,
        taxUpdatedAt: current.taxUpdatedAt,
        branding: {
          ...current.branding,
          primaryLogo: logo,
        },
        brandingUpdatedAt: current.brandingUpdatedAt,
        primaryContact,
        contactEmail,
        contactPhone,
        website: normalizedWebsite,
        createdAt: current.createdAt,
        updatedAt: nowIso(),
        historicalTransactionCount: current.historicalTransactionCount,
      };

      const changedFields = computeChangedFields(current, candidateRecord);
      if (changedFields.length === 0) {
        res.json({
          data: {
            ...current,
            storageMode: getStorageMode(),
          },
          message: 'Tidak ada perubahan data untuk disimpan.',
          auditRecorded: false,
        });
        return;
      }

      const saved = await persistBusinessUpdate(candidateRecord);

      const statusOnlyChanged =
        changedFields.length === 1 && changedFields[0].field === 'businessStatus';
      await appendAuditLog({
        id: crypto.randomUUID(),
        tenantId: saved.tenantId,
        businessId: saved.businessId,
        module: 'PROFIL_BISNIS',
        entityType: 'BUSINESS_GENERAL_INFO',
        entityId: saved.businessId,
        action: statusOnlyChanged ? 'STATUS_CHANGE' : 'UPDATE',
        actorId: actor.userId,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        beforeData: { ...current },
        afterData: { ...saved },
        changedFields,
        createdAt: saved.updatedAt,
      });

      res.json({
        data: {
          ...saved,
          storageMode: getStorageMode(),
        },
        message: 'Informasi Umum Profil Bisnis berhasil diperbarui dan dicatat dalam Audit Log.',
        auditRecorded: true,
        changedFieldsCount: changedFields.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan Informasi Umum.',
      });
    }
  });

  return router;
}
