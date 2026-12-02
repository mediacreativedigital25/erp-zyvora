import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_BUSINESS_ID, DEFAULT_TENANT_ID } from './authContext';
import { getCachedPgStore, hydratePgStore, persistPgStore } from './pgStoreSync';

export type AccountCategory =
  | 'ASSET'
  | 'LIABILITY'
  | 'EQUITY'
  | 'REVENUE'
  | 'COGS'
  | 'EXPENSE';

export type NormalBalance = 'DEBIT' | 'CREDIT';
export type AccountStatus = 'ACTIVE' | 'INACTIVE';

export interface ChartAccountRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  category: AccountCategory;
  subCategory: string;
  normalBalance: NormalBalance;
  parentId: string | null;
  isHeader: boolean;
  openingBalance: number;
  currentBalance: number;
  linkedCashBankAccountId?: string | null;
  isSystem: boolean;
  status: AccountStatus;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type JournalSourceType =
  | 'MANUAL'
  | 'RECEIPT'
  | 'EXPENSE'
  | 'PAYABLE'
  | 'PAYABLE_PAYMENT'
  | 'TRANSFER'
  | 'INVOICE'
  | 'DEPRECIATION'
  | 'CLOSING';

export type JournalStatus = 'POSTED' | 'VOID';

export interface JournalLineRecord {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  description: string;
  debit: number;
  credit: number;
}

export interface JournalEntryRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string; // JRNYYYYMM00001
  journalDate: string; // YYYY-MM-DD
  sourceType: JournalSourceType;
  sourceId?: string;
  referenceCode: string;
  description: string;
  totalDebit: number;
  totalCredit: number;
  lines: JournalLineRecord[];
  status: JournalStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type FixedAssetCategory =
  | 'PERALATAN'
  | 'KENDARAAN'
  | 'FURNITUR'
  | 'ELEKTRONIK'
  | 'BANGUNAN'
  | 'LAINNYA';

export type DepreciationMethod = 'STRAIGHT_LINE' | 'DECLINING_BALANCE';
export type FixedAssetStatus = 'ACTIVE' | 'FULLY_DEPRECIATED' | 'DISPOSED';

export interface FixedAssetRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // ASTYYYYMM00001
  name: string;
  category: FixedAssetCategory;
  acquisitionDate: string; // YYYY-MM-DD
  acquisitionCost: number;
  salvageValue: number;
  usefulLifeMonths: number;
  depreciationMethod: DepreciationMethod;
  assetAccountId: string;
  assetAccountCode: string;
  assetAccountName: string;
  accumDeprAccountId: string;
  accumDeprAccountCode: string;
  accumDeprAccountName: string;
  deprExpenseAccountId: string;
  deprExpenseAccountCode: string;
  deprExpenseAccountName: string;
  accumulatedDepreciation: number;
  lastDepreciatedPeriod?: string | null; // YYYY-MM
  location: string;
  serialNumber: string;
  status: FixedAssetStatus;
  disposedAt?: string | null;
  disposalNotes?: string;
  disposalProceeds?: number;
  acquisitionJournalId?: string | null;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DepreciationRunItem {
  assetId: string;
  assetCode: string;
  assetName: string;
  category: FixedAssetCategory;
  method: DepreciationMethod;
  acquisitionCost: number;
  salvageValue: number;
  prevAccumulated: number;
  depreciationAmount: number;
  newAccumulated: number;
  netBookValueAfter: number;
  deprExpenseAccountId: string;
  accumDeprAccountId: string;
}

export interface DepreciationRunRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // DEPYYYYMM00001
  period: string; // YYYY-MM
  postingDate: string; // YYYY-MM-DD
  assetCount: number;
  totalAmount: number;
  items: DepreciationRunItem[];
  journalId: string;
  journalCode: string;
  status: 'POSTED' | 'VOID';
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ClosingPeriodType = 'MONTHLY' | 'YEARLY';

export interface ClosingPeriodRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // CLSYYYYMM00001
  periodType: ClosingPeriodType;
  periodKey: string; // YYYY-MM or YYYY
  periodLabel: string;
  closingDate: string; // YYYY-MM-DD
  totalRevenue: number;
  totalCogs: number;
  totalExpense: number;
  netIncome: number;
  retainedEarningsAccountId: string;
  retainedEarningsAccountCode: string;
  retainedEarningsAccountName: string;
  closingJournalId: string;
  closingJournalCode: string;
  status: 'CLOSED' | 'REOPENED';
  reopenReason?: string;
  reopenedAt?: string | null;
  reopenedBy?: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountingStoreData {
  accounts: ChartAccountRecord[];
  journals?: JournalEntryRecord[];
  fixedAssets?: FixedAssetRecord[];
  depreciationRuns?: DepreciationRunRecord[];
  closingPeriods?: ClosingPeriodRecord[];
}

export const ALLOWED_CATEGORIES: AccountCategory[] = [
  'ASSET',
  'LIABILITY',
  'EQUITY',
  'REVENUE',
  'COGS',
  'EXPENSE',
];

export const CATEGORY_PREFIX: Record<AccountCategory, string> = {
  ASSET: '1',
  LIABILITY: '2',
  EQUITY: '3',
  REVENUE: '4',
  COGS: '5',
  EXPENSE: '6',
};

export const DEFAULT_NORMAL_BALANCE: Record<AccountCategory, NormalBalance> = {
  ASSET: 'DEBIT',
  LIABILITY: 'CREDIT',
  EQUITY: 'CREDIT',
  REVENUE: 'CREDIT',
  COGS: 'DEBIT',
  EXPENSE: 'DEBIT',
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const ACCOUNTING_STORAGE_FILE = path.join(STORAGE_DIR, 'accounting.json');
const FINANCE_STORAGE_FILE = path.join(STORAGE_DIR, 'finance.json');
const INVOICE_STORAGE_FILE = path.join(STORAGE_DIR, 'invoices.json');

const nowIso = () => new Date().toISOString();
const SEED_TS = '2026-11-01T08:00:00.000Z';

export const DEFAULT_CHART_ACCOUNTS: ChartAccountRecord[] = [
  // 1. ASET
  {
    id: 'coa-1-0000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-0000',
    name: 'ASET',
    category: 'ASSET',
    subCategory: 'Induk Aset',
    normalBalance: 'DEBIT',
    parentId: null,
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kelompok induk seluruh harta dan aset perusahaan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-1000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-1000',
    name: 'Aset Lancar',
    category: 'ASSET',
    subCategory: 'Aset Lancar',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-0000',
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kas, bank, piutang, persediaan, dan uang muka jangka pendek.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-1101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-1101',
    name: 'Kas Kecil Operasional',
    category: 'ASSET',
    subCategory: 'Kas & Bank',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-1000',
    isHeader: false,
    openingBalance: 15000000,
    currentBalance: 15000000,
    linkedCashBankAccountId: 'cb-default-kas-01',
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kas tunai operasional harian dan pengeluaran mendesak lapangan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-1102',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-1102',
    name: 'Bank BCA Operasional Utama',
    category: 'ASSET',
    subCategory: 'Kas & Bank',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-1000',
    isHeader: false,
    openingBalance: 125000000,
    currentBalance: 125000000,
    linkedCashBankAccountId: 'cb-default-bank-01',
    isSystem: true,
    status: 'ACTIVE',
    description: 'Rekening bank utama penerimaan faktur dan pembayaran vendor.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-1201',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-1201',
    name: 'Piutang Usaha',
    category: 'ASSET',
    subCategory: 'Piutang',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-1000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Tagihan faktur penjualan jasa event dan layanan yang belum dibayar klien.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-1301',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-1301',
    name: 'Persediaan Perlengkapan & Barang',
    category: 'ASSET',
    subCategory: 'Persediaan',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-1000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Nilai stok persediaan gudang dan perlengkapan acara.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-1401',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-1401',
    name: 'Uang Muka Vendor & Biaya Dibayar Dimuka',
    category: 'ASSET',
    subCategory: 'Uang Muka',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-1000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'DP vendor event atau sewa dibayar dimuka sebelum realisasi.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-2000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-2000',
    name: 'Aset Tetap',
    category: 'ASSET',
    subCategory: 'Aset Tetap',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-0000',
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kelompok aset tetap berwujud beserta akumulasi penyusutannya.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-2101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-2101',
    name: 'Peralatan Event, Audio & Dekorasi',
    category: 'ASSET',
    subCategory: 'Aset Tetap',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-2000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Nilai perolehan aset peralatan produksi acara, lighting, dan dekorasi.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-2102',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-2102',
    name: 'Kendaraan Operasional',
    category: 'ASSET',
    subCategory: 'Aset Tetap',
    normalBalance: 'DEBIT',
    parentId: 'coa-1-2000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Nilai perolehan kendaraan operasional pengiriman dan tim lapangan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-2201',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-2201',
    name: 'Akumulasi Penyusutan Peralatan',
    category: 'ASSET',
    subCategory: 'Akumulasi Penyusutan',
    normalBalance: 'CREDIT',
    parentId: 'coa-1-2000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Akun kontra aset untuk akumulasi penyusutan peralatan event.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-1-2202',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '1-2202',
    name: 'Akumulasi Penyusutan Kendaraan',
    category: 'ASSET',
    subCategory: 'Akumulasi Penyusutan',
    normalBalance: 'CREDIT',
    parentId: 'coa-1-2000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Akun kontra aset untuk akumulasi penyusutan kendaraan operasional.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },

  // 2. LIABILITAS
  {
    id: 'coa-2-0000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '2-0000',
    name: 'LIABILITAS',
    category: 'LIABILITY',
    subCategory: 'Induk Liabilitas',
    normalBalance: 'CREDIT',
    parentId: null,
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kelompok induk seluruh kewajiban dan utang perusahaan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-2-1101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '2-1101',
    name: 'Utang Usaha Vendor & Supplier',
    category: 'LIABILITY',
    subCategory: 'Utang Lancar',
    normalBalance: 'CREDIT',
    parentId: 'coa-2-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kewajiban tagihan pembelian dan jasa vendor yang belum dilunasi.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-2-1201',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '2-1201',
    name: 'Uang Muka Pelanggan (DP Event)',
    category: 'LIABILITY',
    subCategory: 'Pendapatan Diterima Dimuka',
    normalBalance: 'CREDIT',
    parentId: 'coa-2-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Pembayaran uang muka klien sebelum pelaksanaan layanan selesai.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-2-1301',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '2-1301',
    name: 'Utang Pajak (PPN & PPh)',
    category: 'LIABILITY',
    subCategory: 'Utang Pajak',
    normalBalance: 'CREDIT',
    parentId: 'coa-2-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kewajiban pajak PPN Keluaran dan PPh yang masih harus disetorkan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-2-1401',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '2-1401',
    name: 'Utang Gaji & Honor Tim',
    category: 'LIABILITY',
    subCategory: 'Beban Akrual',
    normalBalance: 'CREDIT',
    parentId: 'coa-2-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Kewajiban gaji karyawan atau honor tim lapangan yang masih harus dibayar.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },

  // 3. EKUITAS
  {
    id: 'coa-3-0000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '3-0000',
    name: 'EKUITAS',
    category: 'EQUITY',
    subCategory: 'Induk Ekuitas',
    normalBalance: 'CREDIT',
    parentId: null,
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kelompok induk modal pemilik dan akumulasi laba.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-3-1101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '3-1101',
    name: 'Modal Disetor Pemilik',
    category: 'EQUITY',
    subCategory: 'Modal',
    normalBalance: 'CREDIT',
    parentId: 'coa-3-0000',
    isHeader: false,
    openingBalance: 140000000,
    currentBalance: 140000000,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Modal awal dan tambahan modal yang disetorkan ke perusahaan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-3-2101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '3-2101',
    name: 'Laba Ditahan',
    category: 'EQUITY',
    subCategory: 'Laba Ditahan',
    normalBalance: 'CREDIT',
    parentId: 'coa-3-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Akumulasi laba bersih dari periode akuntansi yang telah ditutup.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-3-3101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '3-3101',
    name: 'Ikhtisar Laba Rugi',
    category: 'EQUITY',
    subCategory: 'Tutup Buku',
    normalBalance: 'CREDIT',
    parentId: 'coa-3-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Akun perantara saat proses jurnal penutup akhir periode.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },

  // 4. PENDAPATAN
  {
    id: 'coa-4-0000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '4-0000',
    name: 'PENDAPATAN',
    category: 'REVENUE',
    subCategory: 'Induk Pendapatan',
    normalBalance: 'CREDIT',
    parentId: null,
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kelompok induk seluruh pendapatan usaha dan non-usaha.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-4-1101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '4-1101',
    name: 'Pendapatan Jasa Event & Wedding',
    category: 'REVENUE',
    subCategory: 'Pendapatan Usaha',
    normalBalance: 'CREDIT',
    parentId: 'coa-4-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Pendapatan utama dari paket wedding organizer dan corporate event.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-4-1201',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '4-1201',
    name: 'Pendapatan Sewa Perlengkapan & Dekorasi',
    category: 'REVENUE',
    subCategory: 'Pendapatan Usaha',
    normalBalance: 'CREDIT',
    parentId: 'coa-4-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Pendapatan penyewaan properti dekorasi, sound system, dan tenda.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-4-2101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '4-2101',
    name: 'Pendapatan Lain-Lain & Bunga Bank',
    category: 'REVENUE',
    subCategory: 'Pendapatan Lainnya',
    normalBalance: 'CREDIT',
    parentId: 'coa-4-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Pendapatan jasa giro bank dan pendapatan di luar usaha utama.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },

  // 5. BEBAN POKOK / HPP
  {
    id: 'coa-5-0000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '5-0000',
    name: 'BEBAN POKOK EVENT (HPP)',
    category: 'COGS',
    subCategory: 'Induk HPP',
    normalBalance: 'DEBIT',
    parentId: null,
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kelompok induk biaya langsung pelaksanaan project dan event.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-5-1101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '5-1101',
    name: 'Beban Vendor & Subkontraktor Event',
    category: 'COGS',
    subCategory: 'HPP Event',
    normalBalance: 'DEBIT',
    parentId: 'coa-5-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Biaya vendor katering, sound lighting, dokumentasi, dan tenda.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-5-1201',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '5-1201',
    name: 'Beban Bahan Dekorasi & Florist',
    category: 'COGS',
    subCategory: 'HPP Event',
    normalBalance: 'DEBIT',
    parentId: 'coa-5-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Biaya bunga segar, properti habis pakai, dan percetakan backdrop.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-5-1301',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '5-1301',
    name: 'Beban Honor Kru & Talent Acara',
    category: 'COGS',
    subCategory: 'HPP Event',
    normalBalance: 'DEBIT',
    parentId: 'coa-5-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Upah kru freelance, MC, dan tim produksi saat hari-H event.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },

  // 6. BEBAN OPERASIONAL
  {
    id: 'coa-6-0000',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-0000',
    name: 'BEBAN OPERASIONAL & UMUM',
    category: 'EXPENSE',
    subCategory: 'Induk Beban',
    normalBalance: 'DEBIT',
    parentId: null,
    isHeader: true,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Kelompok induk biaya operasional rutin kantor, SDM, dan administrasi.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-6-1101',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-1101',
    name: 'Beban Gaji & Tunjangan Karyawan',
    category: 'EXPENSE',
    subCategory: 'Beban SDM',
    normalBalance: 'DEBIT',
    parentId: 'coa-6-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Gaji pokok, tunjangan, dan bonus karyawan tetap perusahaan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-6-1201',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-1201',
    name: 'Beban Sewa Kantor & Gudang',
    category: 'EXPENSE',
    subCategory: 'Beban Operasional',
    normalBalance: 'DEBIT',
    parentId: 'coa-6-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Biaya sewa ruang kantor operasional dan gudang penyimpanan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-6-1301',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-1301',
    name: 'Beban Listrik, Air & Internet',
    category: 'EXPENSE',
    subCategory: 'Beban Operasional',
    normalBalance: 'DEBIT',
    parentId: 'coa-6-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Tagihan utilitas kantor dan layanan internet operasional.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-6-1401',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-1401',
    name: 'Beban BBM, Parkir & Operasional Kendaraan',
    category: 'EXPENSE',
    subCategory: 'Beban Kendaraan',
    normalBalance: 'DEBIT',
    parentId: 'coa-6-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Biaya BBM, tol, parkir, dan perawatan berkala armada perusahaan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-6-1501',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-1501',
    name: 'Beban ATK & Perlengkapan Kantor',
    category: 'EXPENSE',
    subCategory: 'Beban Administrasi',
    normalBalance: 'DEBIT',
    parentId: 'coa-6-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: false,
    status: 'ACTIVE',
    description: 'Pembelian alat tulis kantor, kertas, tinta, dan keperluan umum.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-6-1601',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-1601',
    name: 'Beban Administrasi Bank',
    category: 'EXPENSE',
    subCategory: 'Beban Keuangan',
    normalBalance: 'DEBIT',
    parentId: 'coa-6-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Biaya admin transfer antar bank, kliring, dan admin bulanan rekening.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'coa-6-1701',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: '6-1701',
    name: 'Beban Penyusutan Aset Tetap',
    category: 'EXPENSE',
    subCategory: 'Beban Penyusutan',
    normalBalance: 'DEBIT',
    parentId: 'coa-6-0000',
    isHeader: false,
    openingBalance: 0,
    currentBalance: 0,
    isSystem: true,
    status: 'ACTIVE',
    description: 'Beban alokasi penyusutan bulanan aset tetap peralatan dan kendaraan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
];

function ensureAccountsForScope(
  store: AccountingStoreData,
  tenantId: string,
  businessId: string
): boolean {
  const hasScoped = store.accounts.some(
    (a) => a.tenantId === tenantId && a.businessId === businessId
  );
  if (hasScoped) return false;

  const idMap = new Map<string, string>();
  for (const tpl of DEFAULT_CHART_ACCOUNTS) {
    idMap.set(
      tpl.id,
      tenantId === DEFAULT_TENANT_ID && businessId === DEFAULT_BUSINESS_ID
        ? tpl.id
        : `coa-${crypto.randomUUID()}`
    );
  }
  for (const tpl of DEFAULT_CHART_ACCOUNTS) {
    store.accounts.push({
      ...tpl,
      id: idMap.get(tpl.id)!,
      tenantId,
      businessId,
      parentId: tpl.parentId ? idMap.get(tpl.parentId) || null : null,
    });
  }
  return true;
}

export const DEFAULT_FIXED_ASSETS: FixedAssetRecord[] = [
  {
    id: 'ast-default-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'AST20260100001',
    name: 'Paket Sound System & Lighting Ballroom 10.000W',
    category: 'PERALATAN',
    acquisitionDate: '2026-01-15',
    acquisitionCost: 60000000,
    salvageValue: 6000000,
    usefulLifeMonths: 48,
    depreciationMethod: 'STRAIGHT_LINE',
    assetAccountId: 'coa-1-2101',
    assetAccountCode: '1-2101',
    assetAccountName: 'Peralatan Event, Audio & Dekorasi',
    accumDeprAccountId: 'coa-1-2201',
    accumDeprAccountCode: '1-2201',
    accumDeprAccountName: 'Akumulasi Penyusutan Peralatan',
    deprExpenseAccountId: 'coa-6-1701',
    deprExpenseAccountCode: '6-1701',
    deprExpenseAccountName: 'Beban Penyusutan Aset Tetap',
    accumulatedDepreciation: 0,
    lastDepreciatedPeriod: null,
    location: 'Gudang Produksi Utama',
    serialNumber: 'SND-HZK-2026-01',
    status: 'ACTIVE',
    disposedAt: null,
    acquisitionJournalId: null,
    notes: 'Set audio line array, mixer digital, dan moving head beam untuk produksi event besar.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'ast-default-02',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'AST20260300002',
    name: 'Set Properti Dekorasi Pelaminan Moduler Premium',
    category: 'FURNITUR',
    acquisitionDate: '2026-03-10',
    acquisitionCost: 36000000,
    salvageValue: 3600000,
    usefulLifeMonths: 36,
    depreciationMethod: 'STRAIGHT_LINE',
    assetAccountId: 'coa-1-2101',
    assetAccountCode: '1-2101',
    assetAccountName: 'Peralatan Event, Audio & Dekorasi',
    accumDeprAccountId: 'coa-1-2201',
    accumDeprAccountCode: '1-2201',
    accumDeprAccountName: 'Akumulasi Penyusutan Peralatan',
    deprExpenseAccountId: 'coa-6-1701',
    deprExpenseAccountCode: '6-1701',
    deprExpenseAccountName: 'Beban Penyusutan Aset Tetap',
    accumulatedDepreciation: 0,
    lastDepreciatedPeriod: null,
    location: 'Gudang Dekorasi A',
    serialNumber: 'DEC-HZK-2026-02',
    status: 'ACTIVE',
    disposedAt: null,
    acquisitionJournalId: null,
    notes: 'Backdrop struktur besi modular, panggung acrylic, dan set kursi pelaminan.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'ast-default-03',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'AST20260500003',
    name: 'Mobil Box Operasional Logistik Event',
    category: 'KENDARAAN',
    acquisitionDate: '2026-05-05',
    acquisitionCost: 180000000,
    salvageValue: 30000000,
    usefulLifeMonths: 60,
    depreciationMethod: 'STRAIGHT_LINE',
    assetAccountId: 'coa-1-2102',
    assetAccountCode: '1-2102',
    assetAccountName: 'Kendaraan Operasional',
    accumDeprAccountId: 'coa-1-2202',
    accumDeprAccountCode: '1-2202',
    accumDeprAccountName: 'Akumulasi Penyusutan Kendaraan',
    deprExpenseAccountId: 'coa-6-1701',
    deprExpenseAccountCode: '6-1701',
    deprExpenseAccountName: 'Beban Penyusutan Aset Tetap',
    accumulatedDepreciation: 0,
    lastDepreciatedPeriod: null,
    location: 'Pool Armada Kantor Pusat',
    serialNumber: 'B 9482 HZK',
    status: 'ACTIVE',
    disposedAt: null,
    acquisitionJournalId: null,
    notes: 'Armada angkutan perlengkapan dekorasi dan peralatan audio ke venue acara.',
    createdBy: 'System',
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
];

function ensureFixedAssetsForScope(
  store: AccountingStoreData,
  tenantId: string,
  businessId: string
): boolean {
  if (!Array.isArray(store.fixedAssets)) store.fixedAssets = [];
  const hasScoped = store.fixedAssets.some(
    (a) => a.tenantId === tenantId && a.businessId === businessId
  );
  if (hasScoped) return false;
  if (tenantId !== DEFAULT_TENANT_ID || businessId !== DEFAULT_BUSINESS_ID) {
    return false;
  }
  for (const tpl of DEFAULT_FIXED_ASSETS) {
    store.fixedAssets.push({ ...tpl });
  }
  return true;
}

function normalizeAccountingStoreData(parsed?: Partial<AccountingStoreData> | null): AccountingStoreData {
  const accounts =
    Array.isArray(parsed?.accounts) && parsed.accounts.length > 0
      ? parsed.accounts
      : DEFAULT_CHART_ACCOUNTS.map((a) => ({ ...a }));
  const journals = Array.isArray(parsed?.journals) ? parsed.journals : [];
  const fixedAssets = Array.isArray(parsed?.fixedAssets)
    ? parsed.fixedAssets
    : DEFAULT_FIXED_ASSETS.map((a) => ({ ...a }));
  const depreciationRuns = Array.isArray(parsed?.depreciationRuns)
    ? parsed.depreciationRuns
    : [];
  const closingPeriods = Array.isArray(parsed?.closingPeriods)
    ? parsed.closingPeriods
    : [];
  return { accounts, journals, fixedAssets, depreciationRuns, closingPeriods };
}

function readAccountingLocalOrSeed(): AccountingStoreData {
  try {
    if (!fs.existsSync(ACCOUNTING_STORAGE_FILE)) {
      const initial: AccountingStoreData = {
        accounts: DEFAULT_CHART_ACCOUNTS.map((a) => ({ ...a })),
        journals: [],
        fixedAssets: DEFAULT_FIXED_ASSETS.map((a) => ({ ...a })),
        depreciationRuns: [],
        closingPeriods: [],
      };
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(ACCOUNTING_STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(ACCOUNTING_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AccountingStoreData>;
    return normalizeAccountingStoreData(parsed);
  } catch {
    return normalizeAccountingStoreData(null);
  }
}

export async function hydrateAccountingStore(): Promise<void> {
  await hydratePgStore<AccountingStoreData>('accounting', readAccountingLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(ACCOUNTING_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
  });
}

export function readAccountingStore(): AccountingStoreData {
  const cached = getCachedPgStore<Partial<AccountingStoreData>>('accounting');
  if (cached && Array.isArray(cached.accounts)) {
    return normalizeAccountingStoreData(cached);
  }
  return readAccountingLocalOrSeed();
}

export function writeAccountingStore(store: AccountingStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(ACCOUNTING_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
  void persistPgStore('accounting', store);
}

export function recalculateAccountBalances(
  store: AccountingStoreData,
  tenantId: string,
  businessId: string
): void {
  const deltaMap = new Map<string, { debit: number; credit: number }>();
  for (const j of store.journals || []) {
    if (j.tenantId !== tenantId || j.businessId !== businessId || j.status !== 'POSTED') {
      continue;
    }
    for (const line of j.lines || []) {
      const prev = deltaMap.get(line.accountId) || { debit: 0, credit: 0 };
      deltaMap.set(line.accountId, {
        debit: prev.debit + Number(line.debit || 0),
        credit: prev.credit + Number(line.credit || 0),
      });
    }
  }

  for (let i = 0; i < store.accounts.length; i++) {
    const acc = store.accounts[i];
    if (acc.tenantId !== tenantId || acc.businessId !== businessId) continue;
    if (acc.isHeader) {
      store.accounts[i] = { ...acc, currentBalance: 0 };
      continue;
    }
    const d = deltaMap.get(acc.id) || { debit: 0, credit: 0 };
    const net =
      acc.normalBalance === 'DEBIT' ? d.debit - d.credit : d.credit - d.debit;
    store.accounts[i] = {
      ...acc,
      currentBalance: Number(acc.openingBalance || 0) + net,
    };
  }
}

export function generateNextJournalCode(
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
  const prefix = `JRN${yyyy}${mm}`;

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

export function generateNextPrefixedCode(
  prefixBase: string,
  existingCodes: string[],
  referenceDateStr?: string
): string {
  let dateObj = new Date();
  if (referenceDateStr && /^\d{4}-\d{2}(-\d{2})?$/.test(referenceDateStr)) {
    const normalized = referenceDateStr.length === 7 ? `${referenceDateStr}-01` : referenceDateStr;
    const parsed = new Date(`${normalized}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) dateObj = parsed;
  }
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const prefix = `${prefixBase}${yyyy}${mm}`;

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

export function calculateMonthlyDepreciation(asset: FixedAssetRecord): number {
  if (asset.status === 'DISPOSED') return 0;
  const cost = Math.max(0, Number(asset.acquisitionCost || 0));
  const salvage = Math.max(0, Math.min(cost, Number(asset.salvageValue || 0)));
  const lifeMonths = Math.max(1, Math.round(Number(asset.usefulLifeMonths || 1)));
  const accum = Math.max(0, Number(asset.accumulatedDepreciation || 0));
  const depreciableBase = Math.max(0, cost - salvage);
  const remaining = Math.max(0, depreciableBase - accum);

  if (remaining <= 0) return 0;

  let monthly = 0;
  if (asset.depreciationMethod === 'DECLINING_BALANCE') {
    // Double declining balance annual rate = 2 / (lifeMonths / 12), monthly = bookValue * annualRate / 12
    const bookValue = Math.max(0, cost - accum);
    const annualRate = 2 / (lifeMonths / 12);
    monthly = Math.round((bookValue * annualRate) / 12);
  } else {
    monthly = Math.round(depreciableBase / lifeMonths);
  }

  return Math.max(0, Math.min(remaining, monthly));
}

export function generateNextCoaCode(
  accounts: ChartAccountRecord[],
  category: AccountCategory,
  parentCode?: string
): string {
  const catPrefix = CATEGORY_PREFIX[category] || '1';
  if (parentCode && /^\d-\d{4}$/.test(parentCode)) {
    const childCodes = accounts
      .filter((a) => a.category === category && !a.isHeader)
      .map((a) => a.code);
    const parentGroupDigit = parentCode.split('-')[1]?.slice(0, 1) || '1';
    const matchingPrefix = `${catPrefix}-${parentGroupDigit}`;
    let maxNum = parseInt(`${parentGroupDigit}100`, 10);
    for (const c of childCodes) {
      if (c.startsWith(matchingPrefix)) {
        const numPart = parseInt(c.split('-')[1] || '0', 10);
        if (!Number.isNaN(numPart) && numPart > maxNum) {
          maxNum = numPart;
        }
      }
    }
    return `${catPrefix}-${String(maxNum + 1).padStart(4, '0')}`;
  }

  let maxTail = 1100;
  for (const a of accounts) {
    if (a.category === category && /^\d-\d{4}$/.test(a.code)) {
      const tail = parseInt(a.code.split('-')[1] || '0', 10);
      if (!Number.isNaN(tail) && tail > maxTail) maxTail = tail;
    }
  }
  return `${catPrefix}-${String(maxTail + 1).padStart(4, '0')}`;
}

function readJsonFileSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface RawCashBankAccount {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  accountName: string;
  accountType: string;
  openingBalance: number;
  status: string;
  notes?: string;
}

interface RawFinanceStore {
  accounts?: RawCashBankAccount[];
  receipts?: Array<Record<string, any>>;
  expenses?: Array<Record<string, any>>;
  payables?: Array<Record<string, any>>;
  payablePayments?: Array<Record<string, any>>;
  transfers?: Array<Record<string, any>>;
  transactions?: Array<Record<string, any>>;
}

interface RawInvoiceRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  clientName: string;
  companyName?: string;
  eventTitle?: string;
  invoiceDate: string;
  subtotal?: number;
  taxAmount?: number;
  amount: number;
}

export interface SyncAccountingResult {
  syncedCount: number;
  upgradedCount: number;
  voidedCount: number;
  totalJournals: number;
}

export function syncAccountingForTenant(
  tenantId: string,
  businessId: string,
  actorName = 'Auto-Sync Real-Time'
): SyncAccountingResult {
  const store = readAccountingStore();
  if (!Array.isArray(store.journals)) store.journals = [];

  let changed = ensureAccountsForScope(store, tenantId, businessId);
  if (ensureFixedAssetsForScope(store, tenantId, businessId)) {
    changed = true;
  }
  const timestamp = nowIso();

  const finStore =
    getCachedPgStore<RawFinanceStore>('finance') ||
    readJsonFileSafe<RawFinanceStore>(FINANCE_STORAGE_FILE, {});
  const invStore = readJsonFileSafe<{ invoices?: RawInvoiceRecord[] }>(
    INVOICE_STORAGE_FILE,
    { invoices: [] }
  );

  const finAccounts = (finStore.accounts || []).filter(
    (a) => a.tenantId === tenantId && a.businessId === businessId
  );
  const finAccMap = new Map(finAccounts.map((a) => [a.id, a]));

  // 0. Ensure every Cash & Bank account has a linked COA 1-11xx account
  const currentAssetHeader = store.accounts.find(
    (a) => a.tenantId === tenantId && a.businessId === businessId && a.code === '1-1000'
  );
  for (const cb of finAccounts) {
    const existingCoaIdx = store.accounts.findIndex(
      (a) =>
        a.tenantId === tenantId &&
        a.businessId === businessId &&
        (a.linkedCashBankAccountId === cb.id ||
          (a.subCategory === 'Kas & Bank' &&
            !a.isHeader &&
            a.name.toLowerCase() === cb.accountName.toLowerCase()))
    );

    if (existingCoaIdx === -1) {
      const scopedCashCoas = store.accounts.filter(
        (a) =>
          a.tenantId === tenantId &&
          a.businessId === businessId &&
          !a.isHeader &&
          /^1-11\d{2}$/.test(a.code)
      );
      let maxCashTail = 1100;
      for (const ca of scopedCashCoas) {
        const num = parseInt(ca.code.split('-')[1] || '1100', 10);
        if (!Number.isNaN(num) && num > maxCashTail) maxCashTail = num;
      }
      const nextCode = `1-${String(maxCashTail + 1).padStart(4, '0')}`;
      const opening = Math.max(0, Math.round(Number(cb.openingBalance || 0)));

      store.accounts.push({
        id: `coa-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code: nextCode,
        name: cb.accountName,
        category: 'ASSET',
        subCategory: 'Kas & Bank',
        normalBalance: 'DEBIT',
        parentId: currentAssetHeader?.id || null,
        isHeader: false,
        openingBalance: opening,
        currentBalance: opening,
        linkedCashBankAccountId: cb.id,
        isSystem: false,
        status: cb.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        description: `Terhubung otomatis dengan akun Kas & Bank ${cb.code} (${cb.accountType}).`,
        createdBy: 'Auto-Sync Real-Time',
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      changed = true;
    } else {
      const coa = store.accounts[existingCoaIdx];
      const nextStatus: AccountStatus = cb.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      if (
        !coa.linkedCashBankAccountId ||
        coa.name !== cb.accountName ||
        coa.status !== nextStatus
      ) {
        store.accounts[existingCoaIdx] = {
          ...coa,
          linkedCashBankAccountId: cb.id,
          name: cb.accountName,
          status: nextStatus,
          updatedAt: timestamp,
        };
        changed = true;
      }
    }
  }

  const scopedAccounts = store.accounts.filter(
    (a) => a.tenantId === tenantId && a.businessId === businessId && !a.isHeader
  );
  const byCode = new Map(scopedAccounts.map((a) => [a.code, a]));
  const byLinkedCb = new Map<string, ChartAccountRecord>();
  for (const a of scopedAccounts) {
    if (a.linkedCashBankAccountId) {
      byLinkedCb.set(a.linkedCashBankAccountId, a);
    }
  }

  const resolveCoaForCashBank = (cbAccountId: string): ChartAccountRecord | undefined => {
    if (byLinkedCb.has(cbAccountId)) return byLinkedCb.get(cbAccountId);
    const cb = finAccMap.get(cbAccountId);
    if (cb) {
      const exactName = scopedAccounts.find(
        (a) =>
          a.subCategory === 'Kas & Bank' &&
          a.name.toLowerCase() === cb.accountName.toLowerCase()
      );
      if (exactName) return exactName;
      if (cb.accountType === 'KAS') return byCode.get('1-1101') || byCode.get('1-1102');
    }
    return byCode.get('1-1102') || byCode.get('1-1101') || scopedAccounts[0];
  };

  const resolveExpenseCoa = (
    categoryName: string,
    isVendorEvent: boolean
  ): ChartAccountRecord | undefined => {
    const lower = (categoryName || '').toLowerCase();
    if (
      lower.includes('bbm') ||
      lower.includes('kendaraan') ||
      lower.includes('parkir') ||
      lower.includes('tol')
    ) {
      return byCode.get('6-1401');
    }
    if (
      lower.includes('gaji') ||
      lower.includes('tunjangan') ||
      lower.includes('bonus') ||
      lower.includes('karyawan')
    ) {
      return byCode.get('6-1101');
    }
    if (lower.includes('sewa kantor') || lower.includes('gudang')) return byCode.get('6-1201');
    if (lower.includes('listrik') || lower.includes('air') || lower.includes('internet')) {
      return byCode.get('6-1301');
    }
    if (lower.includes('admin bank') || lower.includes('kliring') || lower.includes('materai')) {
      return byCode.get('6-1601');
    }
    if (lower.includes('dekorasi') || lower.includes('florist')) {
      return byCode.get('5-1201');
    }
    if (lower.includes('kru') || lower.includes('talent') || lower.includes('mc')) {
      return byCode.get('5-1301');
    }
    if (
      isVendorEvent ||
      lower.includes('vendor') ||
      lower.includes('supplier') ||
      lower.includes('katering') ||
      lower.includes('sound')
    ) {
      return byCode.get('5-1101');
    }
    return byCode.get('6-1501') || byCode.get('5-1101') || scopedAccounts[0];
  };

  const existingCodes = store.journals
    .filter((j) => j.tenantId === tenantId && j.businessId === businessId)
    .map((j) => j.code);

  const findExisting = (sourceType: JournalSourceType, sourceId: string) =>
    store.journals!.findIndex(
      (j) =>
        j.tenantId === tenantId &&
        j.businessId === businessId &&
        j.sourceType === sourceType &&
        j.sourceId === sourceId
    );

  let syncedCount = 0;
  let upgradedCount = 0;
  let voidedCount = 0;

  const arCoa = byCode.get('1-1201') || scopedAccounts[0];
  const apCoa = byCode.get('2-1101') || scopedAccounts[0];
  const taxPayableCoa = byCode.get('2-1301') || scopedAccounts[0];
  const revEventCoa = byCode.get('4-1101') || scopedAccounts[0];
  const revOtherCoa = byCode.get('4-2101') || revEventCoa;
  const bankFeeCoa = byCode.get('6-1601') || byCode.get('6-1501') || scopedAccounts[0];

  // 1. Sync Invoices (Penjualan -> Piutang Usaha = Pendapatan Jasa + Utang Pajak PPN)
  for (const inv of invStore.invoices || []) {
    if (inv.tenantId !== tenantId || inv.businessId !== businessId) continue;
    const amount = Math.round(Number(inv.amount || 0));
    if (amount <= 0 || !arCoa || !revEventCoa) continue;

    const rawTax = Math.round(Number(inv.taxAmount || 0));
    const taxAmount = rawTax > 0 && rawTax <= amount ? rawTax : 0;
    const netRevenue = Math.max(0, amount - taxAmount);

    const buildInvoiceLines = (): JournalLineRecord[] => {
      const invLines: JournalLineRecord[] = [
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: arCoa.id,
          accountCode: arCoa.code,
          accountName: arCoa.name,
          description: `Piutang usaha faktur ${inv.code}`,
          debit: amount,
          credit: 0,
        },
      ];
      if (netRevenue > 0) {
        invLines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: revEventCoa.id,
          accountCode: revEventCoa.code,
          accountName: revEventCoa.name,
          description: `Pendapatan jasa (DPP) ${inv.eventTitle || inv.code}`,
          debit: 0,
          credit: netRevenue,
        });
      }
      if (taxAmount > 0 && taxPayableCoa) {
        invLines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: taxPayableCoa.id,
          accountCode: taxPayableCoa.code,
          accountName: taxPayableCoa.name,
          description: `PPN Keluaran faktur ${inv.code}`,
          debit: 0,
          credit: taxAmount,
        });
      } else if (taxAmount > 0) {
        // Fallback if 2-1301 deleted: credit full to revenue so journal stays balanced
        invLines[1] = {
          ...invLines[1],
          credit: amount,
        };
      }
      return invLines;
    };

    const exIdx = findExisting('INVOICE', inv.id);
    if (exIdx !== -1) {
      const existing = store.journals[exIdx];
      const hasTaxLine = existing.lines.some((l) => l.accountCode === '2-1301');
      if (existing.status === 'POSTED' && taxAmount > 0 && taxPayableCoa && !hasTaxLine) {
        store.journals[exIdx] = {
          ...existing,
          description: `Pengakuan piutang, pendapatan & PPN faktur ${inv.code} (${
            inv.companyName || inv.clientName
          })`,
          lines: buildInvoiceLines(),
          updatedAt: timestamp,
        };
        upgradedCount += 1;
        changed = true;
      }
      continue;
    }

    const jCode = generateNextJournalCode(existingCodes, inv.invoiceDate);
    existingCodes.push(jCode);
    store.journals.unshift({
      id: `jrn-${crypto.randomUUID()}`,
      tenantId,
      businessId,
      businessUnitId: businessId,
      businessUnitName: 'Unit Bisnis Utama',
      code: jCode,
      journalDate: inv.invoiceDate,
      sourceType: 'INVOICE',
      sourceId: inv.id,
      referenceCode: inv.code,
      description:
        taxAmount > 0
          ? `Pengakuan piutang, pendapatan & PPN faktur ${inv.code} (${
              inv.companyName || inv.clientName
            })`
          : `Pengakuan piutang & pendapatan faktur ${inv.code} (${
              inv.companyName || inv.clientName
            })`,
      totalDebit: amount,
      totalCredit: amount,
      lines: buildInvoiceLines(),
      status: 'POSTED',
      voidedAt: null,
      createdBy: actorName || 'Auto-Sync Real-Time',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    syncedCount += 1;
    changed = true;
  }

  // 2. Sync Receipts (Penerimaan)
  for (const rcp of finStore.receipts || []) {
    if (rcp.tenantId !== tenantId || rcp.businessId !== businessId) continue;
    const exIdx = findExisting('RECEIPT', rcp.id);
    if (exIdx !== -1) {
      if (rcp.status === 'VOID' && store.journals[exIdx].status === 'POSTED') {
        store.journals[exIdx] = {
          ...store.journals[exIdx],
          status: 'VOID',
          voidReason: rcp.voidReason || 'Dokumen penerimaan dibatalkan di modul Keuangan',
          voidedAt: timestamp,
          voidedBy: actorName,
          updatedAt: timestamp,
        };
        voidedCount += 1;
        changed = true;
      }
      continue;
    }
    if (rcp.status !== 'POSTED' || Number(rcp.amount || 0) <= 0) continue;

    const cashCoa = resolveCoaForCashBank(rcp.accountId);
    const creditCoa = rcp.sourceType === 'INVOICE_PAYMENT' ? arCoa : revOtherCoa;
    if (!cashCoa || !creditCoa) continue;

    const amount = Math.round(Number(rcp.amount));
    const jCode = generateNextJournalCode(existingCodes, rcp.receiptDate);
    existingCodes.push(jCode);
    store.journals.unshift({
      id: `jrn-${crypto.randomUUID()}`,
      tenantId,
      businessId,
      businessUnitId: rcp.businessUnitId || businessId,
      businessUnitName: rcp.businessUnitName || 'Unit Bisnis Utama',
      code: jCode,
      journalDate: rcp.receiptDate,
      sourceType: 'RECEIPT',
      sourceId: rcp.id,
      referenceCode: rcp.code,
      description: `Penerimaan ${rcp.code} dari ${rcp.payerName}${
        rcp.invoiceCode && rcp.invoiceCode !== '-' ? ` (${rcp.invoiceCode})` : ''
      }`,
      totalDebit: amount,
      totalCredit: amount,
      lines: [
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: cashCoa.id,
          accountCode: cashCoa.code,
          accountName: cashCoa.name,
          description: `Kas masuk ${rcp.code}`,
          debit: amount,
          credit: 0,
        },
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: creditCoa.id,
          accountCode: creditCoa.code,
          accountName: creditCoa.name,
          description:
            rcp.sourceType === 'INVOICE_PAYMENT'
              ? `Pelunasan piutang ${rcp.invoiceCode}`
              : rcp.category,
          debit: 0,
          credit: amount,
        },
      ],
      status: 'POSTED',
      voidedAt: null,
      createdBy: actorName || 'Auto-Sync Real-Time',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    syncedCount += 1;
    changed = true;
  }

  // 3. Sync Expenses (Pengeluaran)
  for (const exp of finStore.expenses || []) {
    if (exp.tenantId !== tenantId || exp.businessId !== businessId) continue;
    const exIdx = findExisting('EXPENSE', exp.id);
    if (exIdx !== -1) {
      if (exp.status === 'VOID' && store.journals[exIdx].status === 'POSTED') {
        store.journals[exIdx] = {
          ...store.journals[exIdx],
          status: 'VOID',
          voidReason: exp.voidReason || 'Dokumen pengeluaran dibatalkan di modul Keuangan',
          voidedAt: timestamp,
          voidedBy: actorName,
          updatedAt: timestamp,
        };
        voidedCount += 1;
        changed = true;
      }
      continue;
    }
    if (exp.status !== 'POSTED' || Number(exp.amount || 0) <= 0) continue;

    const cashCoa = resolveCoaForCashBank(exp.accountId);
    if (!cashCoa) continue;

    const totalExp = Math.round(Number(exp.amount));
    const lines: JournalLineRecord[] = [];
    let journalDesc = `Pengeluaran ${exp.code} (${exp.category}) kepada ${exp.payeeName}`;

    if (exp.sourceType === 'BILL_PAYMENT') {
      if (!apCoa) continue;
      const billRef = exp.billCode || exp.payableCode || exp.referenceNumber || exp.code;
      lines.push(
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: apCoa.id,
          accountCode: apCoa.code,
          accountName: apCoa.name,
          description: `Pelunasan tagihan/utang ${billRef}`,
          debit: totalExp,
          credit: 0,
        },
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: cashCoa.id,
          accountCode: cashCoa.code,
          accountName: cashCoa.name,
          description: `Kas keluar ${exp.code} (${exp.payeeName})`,
          debit: 0,
          credit: totalExp,
        }
      );
      journalDesc = `Pelunasan tagihan ${billRef} via ${exp.code} (${exp.payeeName})`;
    } else {
      const isVendor = exp.sourceType === 'VENDOR_EVENT';
      const expItems = Array.isArray(exp.items) && exp.items.length > 0 ? exp.items : [];
      let debitSum = 0;

      if (expItems.length > 0) {
        for (const item of expItems) {
          const sub = Math.round(Number(item.subtotal || 0));
          if (sub <= 0) continue;
          const debitCoa = resolveExpenseCoa(item.category || exp.category, isVendor);
          if (!debitCoa) continue;
          debitSum += sub;
          lines.push({
            id: `jl-${crypto.randomUUID()}`,
            accountId: debitCoa.id,
            accountCode: debitCoa.code,
            accountName: debitCoa.name,
            description: item.description || item.category || exp.category,
            debit: sub,
            credit: 0,
          });
        }
      }

      if (lines.length === 0 || debitSum !== totalExp) {
        lines.length = 0;
        const fallbackExpCoa = resolveExpenseCoa(exp.category, isVendor);
        if (!fallbackExpCoa) continue;
        lines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: fallbackExpCoa.id,
          accountCode: fallbackExpCoa.code,
          accountName: fallbackExpCoa.name,
          description: `${exp.category} — ${exp.payeeName}`,
          debit: totalExp,
          credit: 0,
        });
      }

      lines.push({
        id: `jl-${crypto.randomUUID()}`,
        accountId: cashCoa.id,
        accountCode: cashCoa.code,
        accountName: cashCoa.name,
        description: `Kas keluar ${exp.code} (${exp.payeeName})`,
        debit: 0,
        credit: totalExp,
      });
    }

    const jCode = generateNextJournalCode(existingCodes, exp.expenseDate);
    existingCodes.push(jCode);
    store.journals.unshift({
      id: `jrn-${crypto.randomUUID()}`,
      tenantId,
      businessId,
      businessUnitId: exp.businessUnitId || businessId,
      businessUnitName: exp.businessUnitName || 'Unit Bisnis Utama',
      code: jCode,
      journalDate: exp.expenseDate,
      sourceType: 'EXPENSE',
      sourceId: exp.id,
      referenceCode: exp.code,
      description: journalDesc,
      totalDebit: totalExp,
      totalCredit: totalExp,
      lines,
      status: 'POSTED',
      voidedAt: null,
      createdBy: actorName || 'Auto-Sync Real-Time',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    syncedCount += 1;
    changed = true;
  }

  // 4. Sync Payables (Pencatatan Utang Usaha Baru - UTG)
  for (const p of finStore.payables || []) {
    if (p.tenantId !== tenantId || p.businessId !== businessId) continue;
    const exIdx = findExisting('PAYABLE', p.id);
    if (exIdx !== -1) {
      if (p.status === 'VOID' && store.journals[exIdx].status === 'POSTED') {
        store.journals[exIdx] = {
          ...store.journals[exIdx],
          status: 'VOID',
          voidReason: p.voidReason || 'Catatan utang dibatalkan di modul Keuangan',
          voidedAt: timestamp,
          voidedBy: actorName,
          updatedAt: timestamp,
        };
        voidedCount += 1;
        changed = true;
      }
      continue;
    }
    if (p.status === 'VOID' || Number(p.totalAmount || 0) <= 0) continue;
    if (!apCoa) continue;

    const isSupplier = p.vendorType === 'SUPPLIER';
    const debitCoa =
      p.vendorType === 'KARYAWAN'
        ? byCode.get('6-1101') || resolveExpenseCoa(p.category, false)
        : resolveExpenseCoa(p.category, isSupplier);
    if (!debitCoa) continue;

    const amount = Math.round(Number(p.totalAmount));
    const jCode = generateNextJournalCode(existingCodes, p.billDate);
    existingCodes.push(jCode);
    store.journals.unshift({
      id: `jrn-${crypto.randomUUID()}`,
      tenantId,
      businessId,
      businessUnitId: p.businessUnitId || businessId,
      businessUnitName: p.businessUnitName || 'Unit Bisnis Utama',
      code: jCode,
      journalDate: p.billDate,
      sourceType: 'PAYABLE',
      sourceId: p.id,
      referenceCode: p.code,
      description: `Pengakuan utang usaha ${p.code} (${p.vendorName})`,
      totalDebit: amount,
      totalCredit: amount,
      lines: [
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: debitCoa.id,
          accountCode: debitCoa.code,
          accountName: debitCoa.name,
          description: p.description || p.category,
          debit: amount,
          credit: 0,
        },
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: apCoa.id,
          accountCode: apCoa.code,
          accountName: apCoa.name,
          description: `Utang usaha ${p.vendorName} (${p.code})`,
          debit: 0,
          credit: amount,
        },
      ],
      status: 'POSTED',
      voidedAt: null,
      createdBy: actorName || 'Auto-Sync Real-Time',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    syncedCount += 1;
    changed = true;
  }

  // 5. Sync Payable Payments (Pembayaran Utang - BYR)
  const payableMap = new Map(
    (finStore.payables || [])
      .filter((p) => p.tenantId === tenantId && p.businessId === businessId)
      .map((p) => [p.id, p])
  );
  for (const pm of finStore.payablePayments || []) {
    if (pm.tenantId !== tenantId || pm.businessId !== businessId) continue;
    const exIdx = findExisting('PAYABLE_PAYMENT', pm.id);
    if (exIdx !== -1) {
      if (pm.status === 'VOID' && store.journals[exIdx].status === 'POSTED') {
        store.journals[exIdx] = {
          ...store.journals[exIdx],
          status: 'VOID',
          voidReason: pm.voidReason || 'Pembayaran utang dibatalkan di modul Keuangan',
          voidedAt: timestamp,
          voidedBy: actorName,
          updatedAt: timestamp,
        };
        voidedCount += 1;
        changed = true;
      }
      continue;
    }
    if (pm.status !== 'POSTED' || Number(pm.amount || 0) <= 0) continue;
    if ((pm as { expenseId?: string }).expenseId) continue;

    const cashCoa = resolveCoaForCashBank(pm.accountId);
    if (!cashCoa || !apCoa) continue;

    const parentPayable = payableMap.get(pm.payableId);
    const amount = Math.round(Number(pm.amount));
    const jCode = generateNextJournalCode(existingCodes, pm.paymentDate);
    existingCodes.push(jCode);
    store.journals.unshift({
      id: `jrn-${crypto.randomUUID()}`,
      tenantId,
      businessId,
      businessUnitId: parentPayable?.businessUnitId || businessId,
      businessUnitName: parentPayable?.businessUnitName || 'Unit Bisnis Utama',
      code: jCode,
      journalDate: pm.paymentDate,
      sourceType: 'PAYABLE_PAYMENT',
      sourceId: pm.id,
      referenceCode: pm.code,
      description: `Pembayaran utang ${pm.payableCode}${
        parentPayable ? ` (${parentPayable.vendorName})` : ''
      }`,
      totalDebit: amount,
      totalCredit: amount,
      lines: [
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: apCoa.id,
          accountCode: apCoa.code,
          accountName: apCoa.name,
          description: `Pelunasan utang ${pm.payableCode}`,
          debit: amount,
          credit: 0,
        },
        {
          id: `jl-${crypto.randomUUID()}`,
          accountId: cashCoa.id,
          accountCode: cashCoa.code,
          accountName: cashCoa.name,
          description: `Kas keluar ${pm.code}`,
          debit: 0,
          credit: amount,
        },
      ],
      status: 'POSTED',
      voidedAt: null,
      createdBy: actorName || 'Auto-Sync Real-Time',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    syncedCount += 1;
    changed = true;
  }

  // 6. Sync Fund Transfers (Mutasi Akun - TRF)
  for (const trf of finStore.transfers || []) {
    if (trf.tenantId !== tenantId || trf.businessId !== businessId) continue;
    const exIdx = findExisting('TRANSFER', trf.id);
    if (exIdx !== -1) {
      if (trf.status === 'VOID' && store.journals[exIdx].status === 'POSTED') {
        store.journals[exIdx] = {
          ...store.journals[exIdx],
          status: 'VOID',
          voidReason: trf.voidReason || 'Transfer dana dibatalkan di modul Keuangan',
          voidedAt: timestamp,
          voidedBy: actorName,
          updatedAt: timestamp,
        };
        voidedCount += 1;
        changed = true;
      }
      continue;
    }
    if (trf.status !== 'POSTED' || Number(trf.amount || 0) <= 0) continue;

    const fromCoa = resolveCoaForCashBank(trf.fromAccountId);
    const toCoa = resolveCoaForCashBank(trf.toAccountId);
    if (!fromCoa || !toCoa) continue;

    const amount = Math.round(Number(trf.amount));
    const fee = Math.round(Number(trf.adminFee || 0));
    const totalOut = amount + fee;
    const lines: JournalLineRecord[] = [
      {
        id: `jl-${crypto.randomUUID()}`,
        accountId: toCoa.id,
        accountCode: toCoa.code,
        accountName: toCoa.name,
        description: `Mutasi masuk dari ${trf.fromAccountName}`,
        debit: amount,
        credit: 0,
      },
    ];
    if (fee > 0 && bankFeeCoa) {
      lines.push({
        id: `jl-${crypto.randomUUID()}`,
        accountId: bankFeeCoa.id,
        accountCode: bankFeeCoa.code,
        accountName: bankFeeCoa.name,
        description: `Biaya admin transfer ${trf.code}`,
        debit: fee,
        credit: 0,
      });
    }
    lines.push({
      id: `jl-${crypto.randomUUID()}`,
      accountId: fromCoa.id,
      accountCode: fromCoa.code,
      accountName: fromCoa.name,
      description: `Mutasi keluar ke ${trf.toAccountName}`,
      debit: 0,
      credit: fee > 0 && bankFeeCoa ? totalOut : amount,
    });

    const journalTotal = fee > 0 && bankFeeCoa ? totalOut : amount;
    const jCode = generateNextJournalCode(existingCodes, trf.transferDate);
    existingCodes.push(jCode);
    store.journals.unshift({
      id: `jrn-${crypto.randomUUID()}`,
      tenantId,
      businessId,
      businessUnitId: trf.businessUnitId || businessId,
      businessUnitName: trf.businessUnitName || 'Unit Bisnis Utama',
      code: jCode,
      journalDate: trf.transferDate,
      sourceType: 'TRANSFER',
      sourceId: trf.id,
      referenceCode: trf.code,
      description: `Mutasi akun ${trf.code}: ${trf.fromAccountName} → ${trf.toAccountName}`,
      totalDebit: journalTotal,
      totalCredit: journalTotal,
      lines,
      status: 'POSTED',
      voidedAt: null,
      createdBy: actorName || 'Auto-Sync Real-Time',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    syncedCount += 1;
    changed = true;
  }

  // 7. Sync standalone manual Cash/Bank Adjustments (excluding void reversals)
  for (const trx of finStore.transactions || []) {
    if (trx.tenantId !== tenantId || trx.businessId !== businessId) continue;
    if (trx.sourceType !== 'ADJUSTMENT') continue;
    const desc = String(trx.description || '');
    if (desc.startsWith('Pembatalan ')) continue;

    const exIdx = findExisting('MANUAL', `cb-adj-${trx.id}`);
    if (exIdx !== -1) continue;

    const amount = Math.round(Number(trx.amount || 0));
    if (amount <= 0) continue;
    const cashCoa = resolveCoaForCashBank(trx.accountId);
    const otherRev = revOtherCoa;
    const otherExp = byCode.get('6-1501') || bankFeeCoa;
    if (!cashCoa || !otherRev || !otherExp) continue;

    const isIn = trx.direction === 'IN';
    const jCode = generateNextJournalCode(existingCodes, trx.transactionDate);
    existingCodes.push(jCode);
    store.journals.unshift({
      id: `jrn-${crypto.randomUUID()}`,
      tenantId,
      businessId,
      businessUnitId: businessId,
      businessUnitName: 'Unit Bisnis Utama',
      code: jCode,
      journalDate: trx.transactionDate,
      sourceType: 'MANUAL',
      sourceId: `cb-adj-${trx.id}`,
      referenceCode: trx.referenceCode || trx.transactionCode,
      description: `Penyesuaian Kas/Bank ${trx.transactionCode}: ${desc}`,
      totalDebit: amount,
      totalCredit: amount,
      lines: isIn
        ? [
            {
              id: `jl-${crypto.randomUUID()}`,
              accountId: cashCoa.id,
              accountCode: cashCoa.code,
              accountName: cashCoa.name,
              description: desc,
              debit: amount,
              credit: 0,
            },
            {
              id: `jl-${crypto.randomUUID()}`,
              accountId: otherRev.id,
              accountCode: otherRev.code,
              accountName: otherRev.name,
              description: `Penyesuaian saldo masuk ${trx.accountName}`,
              debit: 0,
              credit: amount,
            },
          ]
        : [
            {
              id: `jl-${crypto.randomUUID()}`,
              accountId: otherExp.id,
              accountCode: otherExp.code,
              accountName: otherExp.name,
              description: desc,
              debit: amount,
              credit: 0,
            },
            {
              id: `jl-${crypto.randomUUID()}`,
              accountId: cashCoa.id,
              accountCode: cashCoa.code,
              accountName: cashCoa.name,
              description: `Penyesuaian saldo keluar ${trx.accountName}`,
              debit: 0,
              credit: amount,
            },
          ],
      status: 'POSTED',
      voidedAt: null,
      createdBy: actorName || 'Auto-Sync Real-Time',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    syncedCount += 1;
    changed = true;
  }

  if (changed) {
    recalculateAccountBalances(store, tenantId, businessId);
    writeAccountingStore(store);
  }

  return {
    syncedCount,
    upgradedCount,
    voidedCount,
    totalJournals: (store.journals || []).filter(
      (j) => j.tenantId === tenantId && j.businessId === businessId
    ).length,
  };
}
