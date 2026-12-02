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
import { syncAccountingForTenant } from '../utils/accountingEngine';
import { resolveTenantScope } from './businessIdentity';
import {
  listInvoicesForScope,
  readInvoiceStore,
  syncInvoicePaymentInDb,
  writeInvoiceStore,
} from './invoices';
import { getCachedPgStore, hydratePgStore, persistPgStore } from '../utils/pgStoreSync';

function triggerRealtimeAccountingSync(
  tenantId: string,
  businessId: string,
  actorName: string
): void {
  try {
    syncAccountingForTenant(tenantId, businessId, actorName);
  } catch {
    // Non-blocking accounting sync fallback
  }
}

export type CashBankAccountType = 'KAS' | 'BANK' | 'E_WALLET';
export type CashBankStatus = 'ACTIVE' | 'INACTIVE';
export type CashBankDirection = 'IN' | 'OUT';
export type CashBankSourceType =
  | 'OPENING_BALANCE'
  | 'RECEIPT'
  | 'EXPENSE'
  | 'PAYABLE_PAYMENT'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'ADJUSTMENT';

export interface CashBankAccountRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // e.g. KB-001
  accountName: string;
  accountType: CashBankAccountType;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  branchName: string;
  currency: string;
  openingBalance: number;
  openingBalanceDate: string; // YYYY-MM-DD
  currentBalance: number;
  isDefault: boolean;
  status: CashBankStatus;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CashBankTransactionRecord {
  id: string;
  tenantId: string;
  businessId: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  transactionCode: string; // TRXYYYYMM00001
  transactionDate: string; // YYYY-MM-DD
  direction: CashBankDirection;
  sourceType: CashBankSourceType;
  referenceCode: string;
  description: string;
  amount: number;
  balanceAfter: number;
  createdBy: string;
  createdAt: string;
}

export type ReceiptSourceType = 'INVOICE_PAYMENT' | 'OTHER_INCOME';
export type ReceiptStatus = 'POSTED' | 'VOID';

export interface ReceiptLineItem {
  id: string;
  invoiceId?: string;
  invoiceCode?: string;
  category: string;
  description: string;
  amount: number;
  attachmentName?: string;
}

export interface ReceiptRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string; // RCPYYYYMM00001
  receiptDate: string; // YYYY-MM-DD
  sourceType: ReceiptSourceType;
  invoiceId: string;
  invoiceCode: string;
  invoiceCodes?: string[];
  orderCode: string;
  customerId: string;
  customerName: string;
  payerName: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  category: string;
  amount: number;
  items?: ReceiptLineItem[];
  notes: string;
  transactionId: string;
  transactionCode: string;
  status: ReceiptStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

function getReceiptAmountForInvoice(rcp: ReceiptRecord, invoiceId: string): number {
  if (Array.isArray(rcp.items) && rcp.items.some((it) => Boolean(it.invoiceId))) {
    return rcp.items
      .filter((it) => it.invoiceId === invoiceId)
      .reduce((sum, it) => sum + Number(it.amount || 0), 0);
  }
  return rcp.invoiceId === invoiceId ? Number(rcp.amount || 0) : 0;
}

function getPostedAmountForInvoice(
  receipts: ReceiptRecord[],
  tenantId: string,
  businessId: string,
  invoiceId: string
): number {
  return receipts
    .filter((r) => r.tenantId === tenantId && r.businessId === businessId && r.status === 'POSTED')
    .reduce((sum, r) => sum + getReceiptAmountForInvoice(r, invoiceId), 0);
}

export type ExpenseSourceType = 'OPERATIONAL' | 'VENDOR_EVENT' | 'BILL_PAYMENT';
export type ExpenseStatus = 'POSTED' | 'VOID';

export interface ExpenseLineItem {
  id: string;
  payableId?: string;
  payableCode?: string;
  billId?: string;
  billCode?: string;
  category: string;
  activity?: string;
  vehicleNumber?: string;
  km?: number;
  liters?: number;
  purchaseDate?: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
  attachmentUrl?: string;
}

export interface VehicleRecord {
  id: string;
  tenantId: string;
  businessId: string;
  policeNumber: string;
  vehicleName: string;
  driverName?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface SupplierRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  category: string;
  contactPerson?: string;
  phone?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string; // EXPYYYYMM00001
  expenseDate: string; // YYYY-MM-DD
  sourceType: ExpenseSourceType;
  payableId?: string;
  payableCode?: string;
  payableCodes?: string[];
  billCode?: string;
  billCodes?: string[];
  scheduleId: string;
  scheduleCode: string;
  eventTitle: string;
  payeeName: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  category: string;
  amount: number;
  items?: ExpenseLineItem[];
  notes: string;
  transactionId: string;
  transactionCode: string;
  status: ExpenseStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type CashCategoryType = 'OPERATIONAL' | 'VENDOR_EVENT' | 'GENERAL';

export interface CashCategoryRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  groupName: string; // Pos Induk (e.g. "Operasional", "Kendaraan", "Vendor & Event", "SDM & Tim", "Umum & Administrasi")
  sourceType: CashCategoryType;
  description: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export type PayableStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'VOID';

export interface PayablePaymentRecord {
  id: string;
  tenantId: string;
  businessId: string;
  payableId: string;
  payableCode: string;
  code: string; // BYRYYYYMM00001
  paymentDate: string; // YYYY-MM-DD
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  amount: number;
  notes: string;
  transactionId: string;
  transactionCode: string;
  expenseId?: string;
  expenseCode?: string;
  status: 'POSTED' | 'VOID';
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
}

export interface PayableRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string; // UTGYYYYMM00001
  billDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  vendorType: 'SUPPLIER' | 'KARYAWAN' | 'LAINNYA';
  vendorName: string;
  vendorInvoiceNumber: string;
  category: string;
  scheduleId?: string;
  scheduleCode?: string;
  eventTitle?: string;
  description: string;
  totalAmount: number;
  notes: string;
  status: PayableStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type FundTransferStatus = 'POSTED' | 'VOID';

export interface FundTransferRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string; // TRFYYYYMM00001
  transferDate: string; // YYYY-MM-DD
  fromAccountId: string;
  fromAccountCode: string;
  fromAccountName: string;
  fromAccountType: CashBankAccountType;
  toAccountId: string;
  toAccountCode: string;
  toAccountName: string;
  toAccountType: CashBankAccountType;
  amount: number;
  adminFee: number;
  totalOutAmount: number;
  transferMethod: string;
  referenceNumber: string;
  notes: string;
  outTransactionId: string;
  outTransactionCode: string;
  inTransactionId: string;
  inTransactionCode: string;
  feeTransactionId?: string;
  feeTransactionCode?: string;
  status: FundTransferStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface FinanceStoreData {
  accounts: CashBankAccountRecord[];
  transactions: CashBankTransactionRecord[];
  receipts: ReceiptRecord[];
  expenses: ExpenseRecord[];
  payables?: PayableRecord[];
  payablePayments?: PayablePaymentRecord[];
  transfers?: FundTransferRecord[];
  categories?: CashCategoryRecord[];
  vehicles?: VehicleRecord[];
  suppliers?: SupplierRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const FINANCE_STORAGE_FILE = path.join(STORAGE_DIR, 'finance.json');
const PURCHASING_STORAGE_FILE = path.join(STORAGE_DIR, 'purchasing.json');

function syncPurchasingBillsForPayables(
  tenantId: string,
  businessId: string,
  payableIds: Set<string>,
  payablePayments: PayablePaymentRecord[],
  timestamp: string
) {
  if (payableIds.size === 0) return;
  try {
    const cachedPurchasing = getCachedPgStore<any>('purchasing');
    let parsed = cachedPurchasing;
    if (!parsed && fs.existsSync(PURCHASING_STORAGE_FILE)) {
      const raw = fs.readFileSync(PURCHASING_STORAGE_FILE, 'utf-8');
      parsed = JSON.parse(raw);
    }
    if (!parsed || !Array.isArray(parsed.bills) || parsed.bills.length === 0) return;

    let changed = false;
    parsed.bills = parsed.bills.map((bill: any) => {
      if (
        bill.tenantId !== tenantId ||
        bill.businessId !== businessId ||
        !payableIds.has(bill.payableId) ||
        bill.status === 'VOID'
      ) {
        return bill;
      }
      const paidAmount = payablePayments
        .filter(
          (pm) =>
            pm.payableId === bill.payableId &&
            pm.tenantId === tenantId &&
            pm.businessId === businessId &&
            pm.status === 'POSTED'
        )
        .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
      const grandTotal = Number(bill.grandTotal || 0);
      const nextStatus =
        paidAmount >= grandTotal ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'UNPAID';
      changed = true;
      return {
        ...bill,
        paidAmount,
        status: nextStatus,
        updatedAt: timestamp,
      };
    });

    if (changed) {
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(PURCHASING_STORAGE_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
      void persistPgStore('purchasing', parsed);
    }
  } catch {
    // Non-blocking purchasing sync
  }
}

const ALLOWED_TYPES: CashBankAccountType[] = ['KAS', 'BANK', 'E_WALLET'];
const ALLOWED_STATUSES: CashBankStatus[] = ['ACTIVE', 'INACTIVE'];

const nowIso = () => new Date().toISOString();

const DEFAULT_ACCOUNTS: CashBankAccountRecord[] = [
  {
    id: 'cb-default-kas-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KB-001',
    accountName: 'Kas Kecil Operasional',
    accountType: 'KAS',
    bankName: 'Kas Tunai',
    accountNumber: '-',
    accountHolderName: 'Hizaki Wedding Planner',
    branchName: 'Kantor Pusat Jakarta',
    currency: 'IDR',
    openingBalance: 15000000,
    openingBalanceDate: '2026-11-01',
    currentBalance: 15000000,
    isDefault: false,
    status: 'ACTIVE',
    notes: 'Kas tunai operasional harian tim lapangan dan kebutuhan mendesak.',
    createdBy: 'System',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cb-default-bank-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KB-002',
    accountName: 'Bank BCA Operasional Utama',
    accountType: 'BANK',
    bankName: 'Bank BCA',
    accountNumber: '5220481920',
    accountHolderName: 'PT Hizaki Wedding Planner',
    branchName: 'KCU Sudirman Jakarta',
    currency: 'IDR',
    openingBalance: 125000000,
    openingBalanceDate: '2026-11-01',
    currentBalance: 125000000,
    isDefault: true,
    status: 'ACTIVE',
    notes: 'Rekening utama penerimaan pembayaran faktur dan vendor event.',
    createdBy: 'System',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
];

const DEFAULT_TRANSACTIONS: CashBankTransactionRecord[] = [
  {
    id: 'trx-default-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    accountId: 'cb-default-kas-01',
    accountCode: 'KB-001',
    accountName: 'Kas Kecil Operasional',
    transactionCode: 'TRX20261100001',
    transactionDate: '2026-11-01',
    direction: 'IN',
    sourceType: 'OPENING_BALANCE',
    referenceCode: 'OPEN-KB-001',
    description: 'Saldo awal Kas Kecil Operasional',
    amount: 15000000,
    balanceAfter: 15000000,
    createdBy: 'System',
    createdAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'trx-default-02',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    accountId: 'cb-default-bank-01',
    accountCode: 'KB-002',
    accountName: 'Bank BCA Operasional Utama',
    transactionCode: 'TRX20261100002',
    transactionDate: '2026-11-01',
    direction: 'IN',
    sourceType: 'OPENING_BALANCE',
    referenceCode: 'OPEN-KB-002',
    description: 'Saldo awal Bank BCA Operasional Utama',
    amount: 125000000,
    balanceAfter: 125000000,
    createdBy: 'System',
    createdAt: '2026-11-01T08:00:00.000Z',
  },
];

export const DEFAULT_CASH_CATEGORIES: CashCategoryRecord[] = [
  {
    id: 'cat-kas-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-OPR-01',
    name: 'Claim Expense ATK',
    groupName: 'Operasional',
    sourceType: 'OPERATIONAL',
    description: 'Klaim pembelian perlengkapan & alat tulis kantor',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-02',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-KDR-01',
    name: 'BBM',
    groupName: 'Kendaraan',
    sourceType: 'OPERATIONAL',
    description: 'Bahan bakar minyak operasional armada & mobil dinas',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-03',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-KDR-02',
    name: 'Tol & Parkir Operasional',
    groupName: 'Kendaraan',
    sourceType: 'OPERATIONAL',
    description: 'Biaya tol dan tiket parkir armada transportasi',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-04',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-KDR-03',
    name: 'Perawatan & Servis Kendaraan',
    groupName: 'Kendaraan',
    sourceType: 'OPERATIONAL',
    description: 'Servis rutin, ganti oli, dan perbaikan armada',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-05',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-OPR-02',
    name: 'Listrik, Air & Internet',
    groupName: 'Operasional',
    sourceType: 'OPERATIONAL',
    description: 'Tagihan utilitas bulanan kantor operasional',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-06',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-OPR-03',
    name: 'Konsumsi & Makan Tim',
    groupName: 'Operasional',
    sourceType: 'OPERATIONAL',
    description: 'Konsumsi meeting operasional & makan tim lembur',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-07',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-SDM-01',
    name: 'Gaji & Fee Freelance Tim',
    groupName: 'SDM & Tim',
    sourceType: 'OPERATIONAL',
    description: 'Honorarium tim pembantu dan kru event lepas',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-08',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-VND-01',
    name: 'Biaya Dekorasi & Florist Event',
    groupName: 'Vendor & Event',
    sourceType: 'VENDOR_EVENT',
    description: 'Pembayaran dekorasi venue, florist, dan perlengkapan panggung',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-09',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-VND-02',
    name: 'Sewa Peralatan & Sound System',
    groupName: 'Vendor & Event',
    sourceType: 'VENDOR_EVENT',
    description: 'Sewa sound system, lighting, multimedia, dan genset',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-10',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-VND-03',
    name: 'Katering & Konsumsi Event',
    groupName: 'Vendor & Event',
    sourceType: 'VENDOR_EVENT',
    description: 'Konsumsi prasmanan vendor dan snack box event',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-11',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-VND-04',
    name: 'Dokumentasi, Foto & Video',
    groupName: 'Vendor & Event',
    sourceType: 'VENDOR_EVENT',
    description: 'Jasa vendor fotografi, videografi, dan live streaming',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-12',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-VND-05',
    name: 'Logistik & Pengiriman Event',
    groupName: 'Vendor & Event',
    sourceType: 'VENDOR_EVENT',
    description: 'Sewa armada truk/pickup dan biaya angkut barang event',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cat-kas-13',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'KAS-ADM-01',
    name: 'Pajak & Administrasi Bank',
    groupName: 'Umum & Administrasi',
    sourceType: 'OPERATIONAL',
    description: 'Biaya admin bank bulanan, transfer kliring, dan materai',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
];

export const DEFAULT_VEHICLES: VehicleRecord[] = [
  {
    id: 'veh-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    policeNumber: 'B 1234 XYZ',
    vehicleName: 'Toyota HiAce Commuter',
    driverName: 'Budi Santoso',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'veh-02',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    policeNumber: 'B 8888 ABC',
    vehicleName: 'Isuzu Elf Long 19 Seat',
    driverName: 'Joko Widodo',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'veh-03',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    policeNumber: 'D 5678 DEF',
    vehicleName: 'Daihatsu Grand Max Pickup',
    driverName: 'Asep Saepudin',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
];

export const DEFAULT_SUPPLIERS: SupplierRecord[] = [
  {
    id: 'sup-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'SUP-001',
    name: 'CV Sound & Lighting Pro',
    category: 'Audio Visual & Lighting',
    contactPerson: 'Hendra Wijaya',
    phone: '0811223344',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'sup-02',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'SUP-002',
    name: 'Floral Garden Florist',
    category: 'Dekorasi & Florist',
    contactPerson: 'Maya Indriana',
    phone: '0812998877',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'sup-03',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'SUP-003',
    name: 'Catering Rasa Nusantara',
    category: 'Konsumsi & F&B',
    contactPerson: 'Chef Junaedi',
    phone: '081566778899',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'sup-04',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'SUP-004',
    name: 'PT Sumber Berkah Tenda',
    category: 'Tenda & Rigging Panggung',
    contactPerson: 'H. Ridwan',
    phone: '081377889900',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'sup-05',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'SUP-005',
    name: 'Prima Printing & Digital',
    category: 'Percetakan & Backdrop',
    contactPerson: 'Andre Kurniawan',
    phone: '081822334455',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'sup-06',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'SUP-006',
    name: 'Studio Foto Cahaya Abadi',
    category: 'Foto & Video Dokumentasi',
    contactPerson: 'Dimas Setiawan',
    phone: '081933445566',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'sup-07',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    code: 'SUP-007',
    name: 'SPBU Pertamina 31.12902',
    category: 'Bahan Bakar & Pelumas',
    contactPerson: 'Petugas SPBU',
    phone: '021-5250011',
    status: 'ACTIVE',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
];

function normalizeFinanceStoreData(parsed?: Partial<FinanceStoreData> | null): FinanceStoreData {
  const loadedCategories =
    Array.isArray(parsed?.categories) && parsed.categories.length > 0
      ? parsed.categories
      : DEFAULT_CASH_CATEGORIES.map((c) => ({ ...c }));
  const loadedVehicles =
    Array.isArray(parsed?.vehicles) && parsed.vehicles.length > 0
      ? parsed.vehicles
      : DEFAULT_VEHICLES.map((v) => ({ ...v }));
  const loadedSuppliers =
    Array.isArray(parsed?.suppliers) && parsed.suppliers.length > 0
      ? parsed.suppliers
      : DEFAULT_SUPPLIERS.map((s) => ({ ...s }));
  return {
    accounts: Array.isArray(parsed?.accounts) ? parsed.accounts : [],
    transactions: Array.isArray(parsed?.transactions) ? parsed.transactions : [],
    receipts: Array.isArray(parsed?.receipts) ? parsed.receipts : [],
    expenses: Array.isArray(parsed?.expenses) ? parsed.expenses : [],
    payables: Array.isArray(parsed?.payables) ? parsed.payables : [],
    payablePayments: Array.isArray(parsed?.payablePayments) ? parsed.payablePayments : [],
    transfers: Array.isArray(parsed?.transfers) ? parsed.transfers : [],
    categories: loadedCategories,
    vehicles: loadedVehicles,
    suppliers: loadedSuppliers,
  };
}

function readFinanceLocalOrSeed(): FinanceStoreData {
  try {
    if (!fs.existsSync(FINANCE_STORAGE_FILE)) {
      const initial: FinanceStoreData = {
        accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
        transactions: DEFAULT_TRANSACTIONS.map((t) => ({ ...t })),
        receipts: [],
        expenses: [],
        payables: [],
        payablePayments: [],
        transfers: [],
        categories: DEFAULT_CASH_CATEGORIES.map((c) => ({ ...c })),
        vehicles: DEFAULT_VEHICLES.map((v) => ({ ...v })),
        suppliers: DEFAULT_SUPPLIERS.map((s) => ({ ...s })),
      };
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(FINANCE_STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(FINANCE_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FinanceStoreData>;
    return normalizeFinanceStoreData(parsed);
  } catch {
    return normalizeFinanceStoreData(null);
  }
}

export async function hydrateFinanceStore(): Promise<void> {
  await hydratePgStore<FinanceStoreData>('finance', readFinanceLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(FINANCE_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
  });
}

export function readFinanceStore(): FinanceStoreData {
  const cached = getCachedPgStore<Partial<FinanceStoreData>>('finance');
  if (cached && Array.isArray(cached.accounts)) {
    return normalizeFinanceStoreData(cached);
  }
  return readFinanceLocalOrSeed();
}

export function writeFinanceStore(store: FinanceStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(FINANCE_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
  void persistPgStore('finance', store);
}

export function generateNextAccountCode(existingCodes: string[]): string {
  const prefix = 'KB-';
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
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function generateNextTransactionCode(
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
  const prefix = `TRX${yyyy}${mm}`;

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
  if (referenceDateStr && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateStr)) {
    const parsed = new Date(`${referenceDateStr}T00:00:00`);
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

export function generateNextCashCategoryCode(
  existingCodes: string[],
  groupName?: string
): string {
  let prefix = 'KAS-';
  if (groupName) {
    const gn = groupName.trim().toUpperCase();
    if (gn.includes('OPERASIONAL')) prefix = 'KAS-OPR-';
    else if (gn.includes('KENDARAAN')) prefix = 'KAS-KDR-';
    else if (gn.includes('VENDOR') || gn.includes('EVENT')) prefix = 'KAS-VND-';
    else if (gn.includes('SDM') || gn.includes('TIM') || gn.includes('KARYAWAN')) prefix = 'KAS-SDM-';
    else if (gn.includes('UMUM') || gn.includes('ADMIN')) prefix = 'KAS-ADM-';
  }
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
  return `${prefix}${String(maxSeq + 1).padStart(2, '0')}`;
}

export function createFinanceRouter(): Router {
  const router = Router();

  router.get('/accounts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const list = store.accounts
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .sort((a, b) => a.code.localeCompare(b.code));

      const summary = {
        totalBalance: list.reduce((sum, a) => sum + Number(a.currentBalance || 0), 0),
        totalKas: list
          .filter((a) => a.accountType === 'KAS')
          .reduce((sum, a) => sum + Number(a.currentBalance || 0), 0),
        totalBank: list
          .filter((a) => a.accountType === 'BANK')
          .reduce((sum, a) => sum + Number(a.currentBalance || 0), 0),
        totalEwallet: list
          .filter((a) => a.accountType === 'E_WALLET')
          .reduce((sum, a) => sum + Number(a.currentBalance || 0), 0),
        activeCount: list.filter((a) => a.status === 'ACTIVE').length,
      };

      res.json({ accounts: list, summary });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar akun kas & bank.',
      });
    }
  });

  router.get('/accounts/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const existingCodes = store.accounts
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .map((a) => a.code);

      res.json({ code: generateNextAccountCode(existingCodes) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat kode akun.',
      });
    }
  });

  router.post('/accounts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin menambahkan akun Kas & Bank.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const accountName = String(body.accountName ?? '').trim().slice(0, 140);
      const rawType = String(body.accountType ?? 'BANK').trim().toUpperCase() as CashBankAccountType;
      const accountType = ALLOWED_TYPES.includes(rawType) ? rawType : 'BANK';
      const bankName = String(body.bankName ?? (accountType === 'KAS' ? 'Kas Tunai' : ''))
        .trim()
        .slice(0, 100);
      const accountNumber = String(body.accountNumber ?? (accountType === 'KAS' ? '-' : ''))
        .trim()
        .slice(0, 60);
      const accountHolderName = String(body.accountHolderName ?? '').trim().slice(0, 140);
      const branchName = String(body.branchName ?? '').trim().slice(0, 120);
      const openingBalanceNum = Number(body.openingBalance ?? 0);
      const rawDate = String(body.openingBalanceDate ?? '').trim();
      const openingBalanceDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);
      const isDefault = Boolean(body.isDefault);
      const rawStatus = String(body.status ?? 'ACTIVE').trim().toUpperCase() as CashBankStatus;
      const status = ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : 'ACTIVE';
      const notes = String(body.notes ?? '').trim().slice(0, 400);

      if (!accountName || accountName.length < 2) {
        res.status(400).json({ error: 'Nama akun Kas & Bank wajib diisi (minimal 2 karakter).' });
        return;
      }
      if (accountType === 'BANK' && (!bankName || !accountNumber)) {
        res.status(400).json({
          error: 'Nama Bank dan Nomor Rekening wajib diisi untuk akun bertipe Bank.',
        });
        return;
      }
      if (!Number.isFinite(openingBalanceNum) || openingBalanceNum < 0) {
        res.status(400).json({ error: 'Saldo awal harus berupa angka >= 0.' });
        return;
      }

      const store = readFinanceStore();
      const scopedAccounts = store.accounts.filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId
      );

      const requestedCode = String(body.code ?? '').trim().toUpperCase().slice(0, 24);
      const code = requestedCode || generateNextAccountCode(scopedAccounts.map((a) => a.code));

      if (scopedAccounts.some((a) => a.code.toUpperCase() === code)) {
        res.status(400).json({ error: `Kode akun "${code}" sudah terdaftar.` });
        return;
      }

      const timestamp = nowIso();
      if (isDefault) {
        for (let i = 0; i < store.accounts.length; i++) {
          if (
            store.accounts[i].tenantId === tenantId &&
            store.accounts[i].businessId === businessId
          ) {
            store.accounts[i] = { ...store.accounts[i], isDefault: false };
          }
        }
      }

      const created: CashBankAccountRecord = {
        id: `cb-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code,
        accountName,
        accountType,
        bankName: bankName || (accountType === 'KAS' ? 'Kas Tunai' : 'Dompet Digital'),
        accountNumber: accountNumber || '-',
        accountHolderName,
        branchName,
        currency: 'IDR',
        openingBalance: openingBalanceNum,
        openingBalanceDate,
        currentBalance: openingBalanceNum,
        isDefault,
        status,
        notes,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.accounts.push(created);

      if (openingBalanceNum > 0) {
        const existingTrxCodes = store.transactions
          .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
          .map((t) => t.transactionCode);

        store.transactions.unshift({
          id: `trx-${crypto.randomUUID()}`,
          tenantId,
          businessId,
          accountId: created.id,
          accountCode: created.code,
          accountName: created.accountName,
          transactionCode: generateNextTransactionCode(existingTrxCodes, openingBalanceDate),
          transactionDate: openingBalanceDate,
          direction: 'IN',
          sourceType: 'OPENING_BALANCE',
          referenceCode: `OPEN-${created.code}`,
          description: `Saldo awal ${created.accountName}`,
          amount: openingBalanceNum,
          balanceAfter: openingBalanceNum,
          createdBy: actor.name,
          createdAt: timestamp,
        });
      }

      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);
      res.status(201).json({ account: created });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan akun Kas & Bank.',
      });
    }
  });

  router.put('/accounts/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mengubah akun Kas & Bank.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const idx = store.accounts.findIndex(
        (a) =>
          a.id === req.params.id &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank tidak ditemukan.' });
        return;
      }

      const current = store.accounts[idx];
      const body = (req.body ?? {}) as Record<string, unknown>;

      const accountName =
        body.accountName !== undefined
          ? String(body.accountName).trim().slice(0, 140)
          : current.accountName;
      if (!accountName || accountName.length < 2) {
        res.status(400).json({ error: 'Nama akun Kas & Bank wajib diisi.' });
        return;
      }

      const rawType =
        body.accountType !== undefined
          ? (String(body.accountType).trim().toUpperCase() as CashBankAccountType)
          : current.accountType;
      const accountType = ALLOWED_TYPES.includes(rawType) ? rawType : current.accountType;

      const bankName =
        body.bankName !== undefined
          ? String(body.bankName).trim().slice(0, 100)
          : current.bankName;
      const accountNumber =
        body.accountNumber !== undefined
          ? String(body.accountNumber).trim().slice(0, 60)
          : current.accountNumber;

      if (accountType === 'BANK' && (!bankName || !accountNumber)) {
        res.status(400).json({
          error: 'Nama Bank dan Nomor Rekening wajib diisi untuk akun bertipe Bank.',
        });
        return;
      }

      const rawStatus =
        body.status !== undefined
          ? (String(body.status).trim().toUpperCase() as CashBankStatus)
          : current.status;
      const status = ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : current.status;

      const isDefault =
        body.isDefault !== undefined ? Boolean(body.isDefault) : current.isDefault;

      if (isDefault) {
        for (let i = 0; i < store.accounts.length; i++) {
          if (
            store.accounts[i].tenantId === tenantId &&
            store.accounts[i].businessId === businessId &&
            store.accounts[i].id !== current.id
          ) {
            store.accounts[i] = { ...store.accounts[i], isDefault: false };
          }
        }
      }

      const updated: CashBankAccountRecord = {
        ...current,
        accountName,
        accountType,
        bankName,
        accountNumber,
        accountHolderName:
          body.accountHolderName !== undefined
            ? String(body.accountHolderName).trim().slice(0, 140)
            : current.accountHolderName,
        branchName:
          body.branchName !== undefined
            ? String(body.branchName).trim().slice(0, 120)
            : current.branchName,
        isDefault,
        status,
        notes:
          body.notes !== undefined
            ? String(body.notes).trim().slice(0, 400)
            : current.notes,
        updatedAt: nowIso(),
      };

      store.accounts[idx] = updated;
      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.json({ account: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui akun Kas & Bank.',
      });
    }
  });

  router.delete('/accounts/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin menghapus akun Kas & Bank.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const idx = store.accounts.findIndex(
        (a) =>
          a.id === req.params.id &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank tidak ditemukan.' });
        return;
      }

      const target = store.accounts[idx];
      const hasExternalMutations = store.transactions.some(
        (t) =>
          t.accountId === target.id &&
          t.tenantId === tenantId &&
          t.businessId === businessId &&
          t.sourceType !== 'OPENING_BALANCE'
      );

      if (hasExternalMutations) {
        res.status(400).json({
          error:
            'Akun yang sudah memiliki riwayat mutasi transaksi tidak dapat dihapus. Ubah status menjadi Nonaktif jika tidak digunakan lagi.',
        });
        return;
      }

      store.accounts.splice(idx, 1);
      store.transactions = store.transactions.filter(
        (t) =>
          !(
            t.accountId === target.id &&
            t.tenantId === tenantId &&
            t.businessId === businessId
          )
      );
      writeFinanceStore(store);

      res.json({ success: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus akun Kas & Bank.',
      });
    }
  });

  router.get('/accounts/:id/mutations', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const account = store.accounts.find(
        (a) =>
          a.id === req.params.id &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (!account) {
        res.status(404).json({ error: 'Akun Kas & Bank tidak ditemukan.' });
        return;
      }

      const mutations = store.transactions
        .filter(
          (t) =>
            t.accountId === account.id &&
            t.tenantId === tenantId &&
            t.businessId === businessId
        )
        .sort((a, b) => {
          const cmp = b.transactionDate.localeCompare(a.transactionDate);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        });

      res.json({ account, mutations });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat mutasi akun.',
      });
    }
  });

  router.post('/accounts/:id/adjust', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mencatat mutasi penyesuaian saldo.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const idx = store.accounts.findIndex(
        (a) =>
          a.id === req.params.id &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank tidak ditemukan.' });
        return;
      }

      const account = store.accounts[idx];
      if (account.status !== 'ACTIVE') {
        res.status(400).json({
          error: 'Mutasi tidak dapat dicatat pada akun berstatus Nonaktif.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const directionRaw = String(body.direction ?? 'IN').trim().toUpperCase();
      const direction: CashBankDirection = directionRaw === 'OUT' ? 'OUT' : 'IN';
      const amount = Number(body.amount);
      const description = String(body.description ?? '').trim().slice(0, 240);
      const referenceCode = String(body.referenceCode ?? '').trim().slice(0, 60);
      const rawDate = String(body.transactionDate ?? '').trim();
      const transactionDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);

      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Nominal mutasi harus lebih besar dari 0.' });
        return;
      }
      if (!description) {
        res.status(400).json({ error: 'Keterangan mutasi wajib diisi.' });
        return;
      }
      if (direction === 'OUT' && amount > account.currentBalance) {
        res.status(400).json({
          error: 'Saldo akun tidak mencukupi untuk pengeluaran/penarikan ini.',
        });
        return;
      }

      const nextBalance =
        direction === 'IN'
          ? account.currentBalance + amount
          : account.currentBalance - amount;

      const timestamp = nowIso();
      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);

      const txCode = generateNextTransactionCode(existingTrxCodes, transactionDate);

      const newMutation: CashBankTransactionRecord = {
        id: `trx-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        accountId: account.id,
        accountCode: account.code,
        accountName: account.accountName,
        transactionCode: txCode,
        transactionDate,
        direction,
        sourceType: 'ADJUSTMENT',
        referenceCode: referenceCode || txCode,
        description,
        amount,
        balanceAfter: nextBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      };

      const updatedAccount: CashBankAccountRecord = {
        ...account,
        currentBalance: nextBalance,
        updatedAt: timestamp,
      };

      store.accounts[idx] = updatedAccount;
      store.transactions.unshift(newMutation);
      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.status(201).json({
        account: updatedAccount,
        mutation: newMutation,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan mutasi penyesuaian saldo.',
      });
    }
  });

  // =========================================================================
  // PENERIMAAN (RECEIPTS)
  // =========================================================================

  router.get('/receipts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const list = store.receipts
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .sort((a, b) => {
          const cmp = b.receiptDate.localeCompare(a.receiptDate);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        });

      const posted = list.filter((r) => r.status === 'POSTED');
      const summary = {
        totalPosted: posted.reduce((sum, r) => sum + Number(r.amount || 0), 0),
        totalInvoicePayments: posted
          .filter((r) => r.sourceType === 'INVOICE_PAYMENT')
          .reduce((sum, r) => sum + Number(r.amount || 0), 0),
        totalOtherIncome: posted
          .filter((r) => r.sourceType === 'OTHER_INCOME')
          .reduce((sum, r) => sum + Number(r.amount || 0), 0),
        postedCount: posted.length,
      };

      res.json({ receipts: list, summary });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar penerimaan.',
      });
    }
  });

  router.get('/receipts/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const existingCodes = store.receipts
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .map((r) => r.code);

      const receiptDate = String(req.query.receiptDate || '');
      res.json({ code: generateNextPrefixedCode('RCP', existingCodes, receiptDate) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor penerimaan.',
      });
    }
  });

  router.post('/receipts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mencatat penerimaan keuangan.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const sourceTypeRaw = String(body.sourceType ?? 'INVOICE_PAYMENT').trim().toUpperCase();
      const sourceType: ReceiptSourceType =
        sourceTypeRaw === 'OTHER_INCOME' ? 'OTHER_INCOME' : 'INVOICE_PAYMENT';

      const businessUnitId = String(body.businessUnitId ?? '').trim() || undefined;
      const businessUnitName = String(body.businessUnitName ?? '').trim() || undefined;

      const rawItems = Array.isArray(body.items) ? body.items : [];
      const parsedItems: ReceiptLineItem[] = rawItems.map((it: any) => ({
        id: String(it.id || crypto.randomUUID()),
        invoiceId: it.invoiceId ? String(it.invoiceId).trim() : undefined,
        invoiceCode: it.invoiceCode ? String(it.invoiceCode).trim() : undefined,
        category: String(it.category || '').trim(),
        description: String(it.description || '').trim(),
        amount: Number(it.amount || 0),
        attachmentName: it.attachmentName ? String(it.attachmentName) : undefined,
      }));
      const itemsSum = parsedItems.reduce(
        (sum, it) => sum + (Number.isFinite(it.amount) && it.amount > 0 ? it.amount : 0),
        0
      );
      const amount = itemsSum > 0 ? itemsSum : Number(body.amount);

      const accountId = String(body.accountId ?? '').trim();
      const paymentMethod = String(body.paymentMethod ?? 'Transfer Bank').trim().slice(0, 60);
      const referenceNumber = String(body.referenceNumber ?? '').trim().slice(0, 80);
      const fallbackCategory = String(
        body.category ??
          (sourceType === 'INVOICE_PAYMENT' ? 'Pembayaran Faktur' : 'Pendapatan Lain-Lain')
      )
        .trim()
        .slice(0, 80);
      const validItems = parsedItems.filter((it) => it.amount > 0);
      const category =
        validItems.length > 1
          ? `${validItems[0].category || fallbackCategory} (+${validItems.length - 1} item)`.slice(
              0,
              80
            )
          : (validItems[0]?.category || fallbackCategory).slice(0, 80);
      const notes = String(body.notes ?? '').trim().slice(0, 400);
      const rawDate = String(body.receiptDate ?? '').trim();
      const receiptDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);

      if (!accountId) {
        res.status(400).json({ error: 'Akun Kas & Bank tujuan wajib dipilih.' });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Nominal penerimaan harus lebih besar dari 0.' });
        return;
      }

      const store = readFinanceStore();
      const accIdx = store.accounts.findIndex(
        (a) =>
          a.id === accountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (accIdx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank tujuan tidak ditemukan.' });
        return;
      }
      const targetAccount = store.accounts[accIdx];
      if (targetAccount.status !== 'ACTIVE') {
        res.status(400).json({
          error: 'Penerimaan hanya dapat dicatat pada akun Kas & Bank berstatus Aktif.',
        });
        return;
      }

      let invoiceId = '';
      let invoiceCode = '';
      let invoiceCodes: string[] | undefined = undefined;
      let orderCode = '';
      let customerId = '';
      let customerName = '';
      let payerName = String(body.payerName ?? '').trim().slice(0, 140);

      await listInvoicesForScope(tenantId, businessId);
      const invoiceStore = readInvoiceStore();
      const invoiceUpdates: Array<{ idx: number; nextPaidAmount: number }> = [];

      if (sourceType === 'INVOICE_PAYMENT') {
        const itemInvoiceRows = parsedItems.filter((it) => Boolean(it.invoiceId));
        if (itemInvoiceRows.length > 0) {
          // Multi-invoice allocation mode
          const allocationByInvId = new Map<string, number>();
          for (const row of itemInvoiceRows) {
            if (!row.invoiceId) continue;
            if (!Number.isFinite(row.amount) || row.amount <= 0) {
              res.status(400).json({
                error: `Nominal pembayaran faktur ${row.invoiceCode || ''} harus lebih besar dari 0.`,
              });
              return;
            }
            allocationByInvId.set(
              row.invoiceId,
              (allocationByInvId.get(row.invoiceId) || 0) + row.amount
            );
          }

          const linkedCodes: string[] = [];
          const linkedOrderCodes: string[] = [];
          let firstInv: (typeof invoiceStore.invoices)[number] | null = null;

          for (const [targetInvId, allocAmount] of allocationByInvId.entries()) {
            const idx = invoiceStore.invoices.findIndex(
              (inv) =>
                inv.tenantId === tenantId &&
                inv.businessId === businessId &&
                inv.id === targetInvId
            );
            if (idx === -1) {
              res.status(404).json({
                error: `Faktur Penjualan (${targetInvId}) tidak ditemukan.`,
              });
              return;
            }
            const linkedInv = invoiceStore.invoices[idx];
            const postedForInvoice = getPostedAmountForInvoice(
              store.receipts,
              tenantId,
              businessId,
              linkedInv.id
            );
            const previouslyPaid =
              postedForInvoice > 0
                ? postedForInvoice
                : linkedInv.paidAmount !== undefined
                ? Number(linkedInv.paidAmount)
                : linkedInv.status === 'PAID'
                ? linkedInv.amount
                : 0;
            const remaining = Math.max(0, Number(linkedInv.amount || 0) - previouslyPaid);
            if (remaining <= 0) {
              res.status(400).json({
                error: `Faktur ${linkedInv.code} sudah lunas sepenuhnya.`,
              });
              return;
            }
            if (allocAmount > remaining) {
              res.status(400).json({
                error: `Nominal bayar melebihi sisa tagihan faktur ${linkedInv.code} (Rp ${remaining.toLocaleString(
                  'id-ID'
                )}).`,
              });
              return;
            }

            if (!firstInv) firstInv = linkedInv;
            linkedCodes.push(linkedInv.code);
            if (linkedInv.orderCode) linkedOrderCodes.push(linkedInv.orderCode);
            invoiceUpdates.push({ idx, nextPaidAmount: previouslyPaid + allocAmount });
          }

          if (firstInv) {
            invoiceId = firstInv.id;
            invoiceCode = linkedCodes.join(', ');
            invoiceCodes = linkedCodes;
            orderCode = Array.from(new Set(linkedOrderCodes)).join(', ');
            customerId = firstInv.customerId || '';
            customerName = firstInv.companyName || firstInv.clientName || '';
            if (!payerName) payerName = customerName;
          }
        } else {
          // Legacy single-invoice mode
          const requestedInvId = String(body.invoiceId ?? '').trim();
          const requestedInvCode = String(body.invoiceCode ?? '').trim();
          const invoiceIdx = invoiceStore.invoices.findIndex(
            (inv) =>
              inv.tenantId === tenantId &&
              inv.businessId === businessId &&
              ((requestedInvId && inv.id === requestedInvId) ||
                (requestedInvCode && inv.code === requestedInvCode))
          );

          if (invoiceIdx === -1) {
            res.status(404).json({
              error: 'Faktur Penjualan sumber penerimaan tidak ditemukan.',
            });
            return;
          }

          const linkedInv = invoiceStore.invoices[invoiceIdx];
          const postedForInvoice = getPostedAmountForInvoice(
            store.receipts,
            tenantId,
            businessId,
            linkedInv.id
          );

          const previouslyPaid =
            postedForInvoice > 0
              ? postedForInvoice
              : linkedInv.paidAmount !== undefined
              ? Number(linkedInv.paidAmount)
              : linkedInv.status === 'PAID'
              ? linkedInv.amount
              : 0;

          const remaining = Math.max(0, Number(linkedInv.amount || 0) - previouslyPaid);
          if (remaining <= 0) {
            res.status(400).json({
              error: `Faktur ${linkedInv.code} sudah lunas sepenuhnya.`,
            });
            return;
          }
          if (amount > remaining) {
            res.status(400).json({
              error: `Nominal melebihi sisa tagihan faktur ${linkedInv.code} (Rp ${remaining.toLocaleString(
                'id-ID'
              )}).`,
            });
            return;
          }

          invoiceId = linkedInv.id;
          invoiceCode = linkedInv.code;
          invoiceCodes = [linkedInv.code];
          orderCode = linkedInv.orderCode || '';
          customerId = linkedInv.customerId || '';
          customerName = linkedInv.companyName || linkedInv.clientName || '';
          if (!payerName) payerName = customerName;
          invoiceUpdates.push({ idx: invoiceIdx, nextPaidAmount: previouslyPaid + amount });
        }
      } else {
        if (!payerName) {
          res.status(400).json({ error: 'Nama Pembayar / Sumber Dana wajib diisi.' });
          return;
        }
      }

      const timestamp = nowIso();
      const existingReceiptCodes = store.receipts
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .map((r) => r.code);
      const code = generateNextPrefixedCode('RCP', existingReceiptCodes, receiptDate);

      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);
      const transactionCode = generateNextTransactionCode(existingTrxCodes, receiptDate);

      const nextBalance = targetAccount.currentBalance + amount;
      const transactionId = `trx-${crypto.randomUUID()}`;

      const trxDescription =
        sourceType === 'INVOICE_PAYMENT'
          ? `Penerimaan ${code} — Pembayaran Faktur ${invoiceCode} (${payerName})`
          : `Penerimaan ${code} — ${category} (${payerName})`;

      const newMutation: CashBankTransactionRecord = {
        id: transactionId,
        tenantId,
        businessId,
        accountId: targetAccount.id,
        accountCode: targetAccount.code,
        accountName: targetAccount.accountName,
        transactionCode,
        transactionDate: receiptDate,
        direction: 'IN',
        sourceType: 'RECEIPT',
        referenceCode: code,
        description: trxDescription,
        amount,
        balanceAfter: nextBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      };

      const created: ReceiptRecord = {
        id: `rcp-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        businessUnitId,
        businessUnitName,
        code,
        receiptDate,
        sourceType,
        invoiceId,
        invoiceCode,
        invoiceCodes,
        orderCode,
        customerId,
        customerName,
        payerName,
        accountId: targetAccount.id,
        accountCode: targetAccount.code,
        accountName: targetAccount.accountName,
        paymentMethod: paymentMethod || 'Transfer Bank',
        referenceNumber,
        category,
        amount,
        items: parsedItems.length > 0 ? parsedItems : undefined,
        notes,
        transactionId,
        transactionCode,
        status: 'POSTED',
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.accounts[accIdx] = {
        ...targetAccount,
        currentBalance: nextBalance,
        updatedAt: timestamp,
      };
      store.transactions.unshift(newMutation);
      store.receipts.unshift(created);
      writeFinanceStore(store);

      if (sourceType === 'INVOICE_PAYMENT' && invoiceUpdates.length > 0) {
        for (const upd of invoiceUpdates) {
          const inv = invoiceStore.invoices[upd.idx];
          const nextStatus = upd.nextPaidAmount >= inv.amount ? 'PAID' : 'UNPAID';
          invoiceStore.invoices[upd.idx] = {
            ...inv,
            paidAmount: upd.nextPaidAmount,
            status: nextStatus,
            updatedAt: timestamp,
          };
          await syncInvoicePaymentInDb({
            invoiceId: inv.id,
            tenantId,
            businessId,
            paidAmount: upd.nextPaidAmount,
            status: nextStatus,
          });
        }
        writeInvoiceStore(invoiceStore);
      }

      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.status(201).json({
        receipt: created,
        account: store.accounts[accIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan penerimaan keuangan.',
      });
    }
  });

  router.post('/receipts/:id/void', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin membatalkan penerimaan keuangan.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const idx = store.receipts.findIndex(
        (r) =>
          r.id === req.params.id &&
          r.tenantId === tenantId &&
          r.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Data penerimaan tidak ditemukan.' });
        return;
      }

      const current = store.receipts[idx];
      if (current.status === 'VOID') {
        res.status(400).json({ error: 'Penerimaan ini sudah berstatus Dibatalkan.' });
        return;
      }

      const accIdx = store.accounts.findIndex(
        (a) =>
          a.id === current.accountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );
      if (accIdx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank terkait tidak ditemukan.' });
        return;
      }

      const targetAccount = store.accounts[accIdx];
      if (targetAccount.currentBalance < current.amount) {
        res.status(400).json({
          error:
            'Saldo akun Kas & Bank saat ini lebih kecil dari nominal penerimaan yang akan dibatalkan.',
        });
        return;
      }

      const timestamp = nowIso();
      const voidDate = timestamp.slice(0, 10);
      const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);
      const nextBalance = targetAccount.currentBalance - current.amount;

      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);
      const reversalTrxCode = generateNextTransactionCode(existingTrxCodes, voidDate);

      store.transactions.unshift({
        id: `trx-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        accountId: targetAccount.id,
        accountCode: targetAccount.code,
        accountName: targetAccount.accountName,
        transactionCode: reversalTrxCode,
        transactionDate: voidDate,
        direction: 'OUT',
        sourceType: 'ADJUSTMENT',
        referenceCode: current.code,
        description: `Pembatalan penerimaan ${current.code}${
          voidReason ? ` (${voidReason})` : ''
        }`,
        amount: current.amount,
        balanceAfter: nextBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      });

      store.accounts[accIdx] = {
        ...targetAccount,
        currentBalance: nextBalance,
        updatedAt: timestamp,
      };

      const updatedReceipt: ReceiptRecord = {
        ...current,
        status: 'VOID',
        voidReason,
        voidedAt: timestamp,
        voidedBy: actor.name,
        updatedAt: timestamp,
      };
      store.receipts[idx] = updatedReceipt;
      writeFinanceStore(store);

      if (current.sourceType === 'INVOICE_PAYMENT') {
        const affectedInvoiceIds = new Set<string>();
        if (current.invoiceId) affectedInvoiceIds.add(current.invoiceId);
        if (Array.isArray(current.items)) {
          for (const it of current.items) {
            if (it.invoiceId) affectedInvoiceIds.add(it.invoiceId);
          }
        }

        if (affectedInvoiceIds.size > 0) {
          await listInvoicesForScope(tenantId, businessId);
          const invoiceStore = readInvoiceStore();
          let changed = false;
          for (const invId of affectedInvoiceIds) {
            const invIdx = invoiceStore.invoices.findIndex(
              (inv) =>
                inv.id === invId &&
                inv.tenantId === tenantId &&
                inv.businessId === businessId
            );
            if (invIdx !== -1) {
              const remainingPosted = getPostedAmountForInvoice(
                store.receipts,
                tenantId,
                businessId,
                invId
              );
              const inv = invoiceStore.invoices[invIdx];
              const nextStatus = remainingPosted >= inv.amount ? 'PAID' : 'UNPAID';
              invoiceStore.invoices[invIdx] = {
                ...inv,
                paidAmount: remainingPosted,
                status: nextStatus,
                updatedAt: timestamp,
              };
              await syncInvoicePaymentInDb({
                invoiceId: inv.id,
                tenantId,
                businessId,
                paidAmount: remainingPosted,
                status: nextStatus,
              });
              changed = true;
            }
          }
          if (changed) writeInvoiceStore(invoiceStore);
        }
      }

      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.json({
        receipt: updatedReceipt,
        account: store.accounts[accIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan penerimaan.',
      });
    }
  });

  // =========================================================================
  // PIUTANG (ACCOUNTS RECEIVABLE)
  // =========================================================================

  router.get('/receivables', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const financeStore = readFinanceStore();
      await listInvoicesForScope(tenantId, businessId);
      const invoiceStore = readInvoiceStore();
      const today = nowIso().slice(0, 10);

      const scopedReceipts = financeStore.receipts.filter(
        (r) => r.tenantId === tenantId && r.businessId === businessId
      );

      const receiptsByInvoiceId = new Map<string, ReceiptRecord[]>();
      for (const rcp of scopedReceipts) {
        const invIdsForRcp = new Set<string>();
        if (Array.isArray(rcp.items) && rcp.items.some((it) => Boolean(it.invoiceId))) {
          for (const it of rcp.items) {
            if (it.invoiceId) invIdsForRcp.add(it.invoiceId);
          }
        } else if (rcp.invoiceId) {
          invIdsForRcp.add(rcp.invoiceId);
        }

        for (const invId of invIdsForRcp) {
          const arr = receiptsByInvoiceId.get(invId) || [];
          arr.push(rcp);
          receiptsByInvoiceId.set(invId, arr);
        }
      }

      const receivables = invoiceStore.invoices
        .filter((inv) => inv.tenantId === tenantId && inv.businessId === businessId)
        .map((inv) => {
          const totalAmount = Number(inv.amount || 0);
          const linkedReceipts = (receiptsByInvoiceId.get(inv.id) || []).slice().sort((a, b) => {
            const cmp = a.receiptDate.localeCompare(b.receiptDate);
            return cmp !== 0 ? cmp : a.createdAt.localeCompare(b.createdAt);
          });

          const postedReceipts = linkedReceipts.filter((r) => r.status === 'POSTED');
          const postedSum = postedReceipts.reduce(
            (sum, r) => sum + getReceiptAmountForInvoice(r, inv.id),
            0
          );

          const paidAmount =
            postedSum > 0
              ? postedSum
              : inv.paidAmount !== undefined
              ? Number(inv.paidAmount || 0)
              : inv.status === 'PAID'
              ? totalAmount
              : 0;

          const remainingAmount = Math.max(0, totalAmount - paidAmount);
          const paymentProgress =
            totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;

          let runningPaid = 0;
          let postedSeq = 0;
          const payments = linkedReceipts.map((r) => {
            const isPosted = r.status === 'POSTED';
            const allocatedAmount = getReceiptAmountForInvoice(r, inv.id);
            if (isPosted) {
              postedSeq += 1;
              runningPaid += allocatedAmount;
            }
            return {
              id: r.id,
              installmentNumber: isPosted ? postedSeq : null,
              code: r.code,
              receiptDate: r.receiptDate,
              amount: allocatedAmount,
              cumulativePaid: isPosted ? runningPaid : runningPaid,
              balanceAfterPayment: isPosted ? Math.max(0, totalAmount - runningPaid) : null,
              accountId: r.accountId,
              accountCode: r.accountCode,
              accountName: r.accountName,
              paymentMethod: r.paymentMethod,
              referenceNumber: r.referenceNumber,
              category: r.category,
              notes: r.notes,
              status: r.status,
              voidReason: r.voidReason,
              voidedAt: r.voidedAt,
              createdBy: r.createdBy,
              createdAt: r.createdAt,
            };
          });

          const isOverdue = Boolean(inv.dueDate && inv.dueDate < today && remainingAmount > 0);
          let daysOverdue = 0;
          if (isOverdue && inv.dueDate) {
            const dueMs = new Date(`${inv.dueDate}T00:00:00Z`).getTime();
            const todayMs = new Date(`${today}T00:00:00Z`).getTime();
            if (Number.isFinite(dueMs) && Number.isFinite(todayMs) && todayMs > dueMs) {
              daysOverdue = Math.floor((todayMs - dueMs) / (24 * 3600 * 1000));
            }
          }

          return {
            id: inv.id,
            code: inv.code,
            orderId: inv.orderId,
            orderCode: inv.orderCode,
            quotationCode: inv.quotationCode || '',
            customerId: inv.customerId,
            customerCode: inv.customerCode || '',
            customerType: inv.customerType || 'INDIVIDU',
            clientName: inv.clientName,
            companyName: inv.companyName || inv.clientName,
            customerPhone: inv.customerPhone || '',
            customerEmail: inv.customerEmail || '',
            eventTitle: inv.eventTitle || '',
            invoiceDate: inv.invoiceDate,
            dueDate: inv.dueDate,
            paymentTermLabel: inv.paymentTermLabel,
            items: Array.isArray(inv.items) ? inv.items : [],
            notes: inv.notes || '',
            totalAmount,
            paidAmount,
            remainingAmount,
            paymentProgress,
            receivableStatus: paidAmount > 0 ? ('PARTIAL' as const) : ('UNPAID' as const),
            isOverdue,
            daysOverdue,
            installmentCount: postedReceipts.length,
            payments,
          };
        })
        .filter((item) => item.remainingAmount > 0)
        .sort((a, b) => {
          if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
          const dueCmp = (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
          return dueCmp !== 0 ? dueCmp : b.invoiceDate.localeCompare(a.invoiceDate);
        });

      const partialItems = receivables.filter((r) => r.receivableStatus === 'PARTIAL');
      const unpaidItems = receivables.filter((r) => r.receivableStatus === 'UNPAID');
      const overdueItems = receivables.filter((r) => r.isOverdue);

      const summary = {
        totalRemaining: receivables.reduce((sum, r) => sum + r.remainingAmount, 0),
        totalBilled: receivables.reduce((sum, r) => sum + r.totalAmount, 0),
        totalPaidOnInstallments: receivables.reduce((sum, r) => sum + r.paidAmount, 0),
        totalCount: receivables.length,
        partialCount: partialItems.length,
        partialRemaining: partialItems.reduce((sum, r) => sum + r.remainingAmount, 0),
        unpaidCount: unpaidItems.length,
        unpaidRemaining: unpaidItems.reduce((sum, r) => sum + r.remainingAmount, 0),
        overdueCount: overdueItems.length,
        overdueAmount: overdueItems.reduce((sum, r) => sum + r.remainingAmount, 0),
      };

      res.json({ receivables, summary });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar piutang usaha.',
      });
    }
  });

  // =========================================================================
  // PENGELUARAN (EXPENSES)
  // =========================================================================

  router.get('/expenses', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const list = store.expenses
        .filter((e) => e.tenantId === tenantId && e.businessId === businessId)
        .sort((a, b) => {
          const cmp = b.expenseDate.localeCompare(a.expenseDate);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        });

      const posted = list.filter((e) => e.status === 'POSTED');
      const currentMonthPrefix = nowIso().slice(0, 7);
      const summary = {
        totalPosted: posted.reduce((sum, e) => sum + Number(e.amount || 0), 0),
        totalOperational: posted
          .filter((e) => e.sourceType === 'OPERATIONAL')
          .reduce((sum, e) => sum + Number(e.amount || 0), 0),
        totalVendorEvent: posted
          .filter((e) => e.sourceType === 'VENDOR_EVENT')
          .reduce((sum, e) => sum + Number(e.amount || 0), 0),
        totalBillPayment: posted
          .filter((e) => e.sourceType === 'BILL_PAYMENT')
          .reduce((sum, e) => sum + Number(e.amount || 0), 0),
        thisMonthTotal: posted
          .filter((e) => e.expenseDate.startsWith(currentMonthPrefix))
          .reduce((sum, e) => sum + Number(e.amount || 0), 0),
        postedCount: posted.length,
      };

      res.json({ expenses: list, summary });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar pengeluaran.',
      });
    }
  });

  router.get('/expenses/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const existingCodes = store.expenses
        .filter((e) => e.tenantId === tenantId && e.businessId === businessId)
        .map((e) => e.code);

      const expenseDate = String(req.query.expenseDate || '');
      res.json({ code: generateNextPrefixedCode('EXP', existingCodes, expenseDate) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor pengeluaran.',
      });
    }
  });

  router.post('/expenses', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mencatat pengeluaran keuangan.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const sourceTypeRaw = String(body.sourceType ?? 'OPERATIONAL').trim().toUpperCase();
      const sourceType: ExpenseSourceType =
        sourceTypeRaw === 'BILL_PAYMENT'
          ? 'BILL_PAYMENT'
          : sourceTypeRaw === 'VENDOR_EVENT'
          ? 'VENDOR_EVENT'
          : 'OPERATIONAL';

      const accountId = String(body.accountId ?? '').trim();
      const businessUnitId = String(body.businessUnitId ?? businessId).trim();
      const businessUnitName = String(body.businessUnitName ?? '').trim().slice(0, 140);
      let payeeName = String(body.payeeName ?? '').trim().slice(0, 140);
      const paymentMethod = String(body.paymentMethod ?? 'Transfer Bank').trim().slice(0, 60);
      const referenceNumber = String(body.referenceNumber ?? '').trim().slice(0, 80);
      const scheduleId = String(body.scheduleId ?? '').trim().slice(0, 80);
      const scheduleCode = String(body.scheduleCode ?? '').trim().slice(0, 40);
      const eventTitle = String(body.eventTitle ?? '').trim().slice(0, 140);
      const notes = String(body.notes ?? '').trim().slice(0, 400);
      const rawDate = String(body.expenseDate ?? '').trim();
      const expenseDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);
      const rawItems = Array.isArray(body.items) ? body.items : [];
      const fallbackCategory = String(
        body.category ??
          (sourceType === 'BILL_PAYMENT'
            ? 'Pelunasan Tagihan Supplier'
            : sourceType === 'VENDOR_EVENT'
            ? 'Biaya Vendor & Event'
            : 'Operasional Kantor')
      )
        .trim()
        .slice(0, 80);

      let normalizedItems: ExpenseLineItem[] = [];
      let amount = 0;

      if (rawItems.length > 0) {
        for (let i = 0; i < rawItems.length; i++) {
          const itemObj = (rawItems[i] ?? {}) as Record<string, unknown>;
          const itemCategory = String(itemObj.category ?? fallbackCategory)
            .trim()
            .slice(0, 80);
          const description = String(itemObj.description ?? '').trim().slice(0, 200);
          const quantity = Number(itemObj.quantity ?? 1);
          const unit = String(itemObj.unit ?? (sourceType === 'BILL_PAYMENT' ? 'Tagihan' : 'Unit'))
            .trim()
            .slice(0, 30) || 'Unit';
          const unitPrice = Number(itemObj.unitPrice ?? itemObj.amount ?? 0);
          const itemPayableId = itemObj.payableId ? String(itemObj.payableId).trim() : undefined;
          const itemPayableCode = itemObj.payableCode
            ? String(itemObj.payableCode).trim()
            : undefined;
          const itemBillId = itemObj.billId ? String(itemObj.billId).trim() : undefined;
          const itemBillCode = itemObj.billCode ? String(itemObj.billCode).trim() : undefined;

          if (!description || description.length < 2) {
            res.status(400).json({
              error: `Uraian item pengeluaran baris ke-${i + 1} wajib diisi (min. 2 karakter).`,
            });
            return;
          }
          if (!itemCategory) {
            res.status(400).json({
              error: `Kategori item pengeluaran baris ke-${i + 1} wajib dipilih.`,
            });
            return;
          }
          if (!Number.isFinite(quantity) || quantity <= 0) {
            res.status(400).json({
              error: `Qty item pengeluaran baris ke-${i + 1} harus lebih besar dari 0.`,
            });
            return;
          }
          if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
            res.status(400).json({
              error: `Nominal/harga satuan baris ke-${i + 1} harus lebih besar dari 0.`,
            });
            return;
          }

          const subtotal = Math.round(quantity * unitPrice);
          normalizedItems.push({
            id: `expi-${crypto.randomUUID()}`,
            payableId: sourceType === 'BILL_PAYMENT' ? itemPayableId : undefined,
            payableCode: sourceType === 'BILL_PAYMENT' ? itemPayableCode : undefined,
            billId: sourceType === 'BILL_PAYMENT' ? itemBillId : undefined,
            billCode: sourceType === 'BILL_PAYMENT' ? itemBillCode : undefined,
            category: itemCategory,
            description,
            quantity,
            unit,
            unitPrice,
            subtotal,
          });
        }
        amount = normalizedItems.reduce((sum, it) => sum + it.subtotal, 0);
      } else {
        if (sourceType === 'BILL_PAYMENT') {
          res.status(400).json({ error: 'Minimal 1 tagihan / utang wajib dipilih untuk dibayar.' });
          return;
        }
        amount = Number(body.amount);
        if (!fallbackCategory) {
          res.status(400).json({ error: 'Kategori pengeluaran wajib diisi.' });
          return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
          res.status(400).json({ error: 'Nominal pengeluaran harus lebih besar dari 0.' });
          return;
        }
        normalizedItems = [
          {
            id: `expi-${crypto.randomUUID()}`,
            category: fallbackCategory,
            description: notes || fallbackCategory,
            quantity: 1,
            unit: 'Transaksi',
            unitPrice: amount,
            subtotal: amount,
          },
        ];
      }

      const uniqueCategories = Array.from(new Set(normalizedItems.map((it) => it.category)));
      const category =
        uniqueCategories.length === 1
          ? uniqueCategories[0]
          : fallbackCategory || `Multi-Kategori (${uniqueCategories.length} pos)`;

      if (!accountId) {
        res.status(400).json({ error: 'Akun Kas & Bank sumber dana wajib dipilih.' });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Total nominal pengeluaran harus lebih besar dari 0.' });
        return;
      }

      const store = readFinanceStore();
      const accIdx = store.accounts.findIndex(
        (a) =>
          a.id === accountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (accIdx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank sumber dana tidak ditemukan.' });
        return;
      }
      const targetAccount = store.accounts[accIdx];
      if (targetAccount.status !== 'ACTIVE') {
        res.status(400).json({
          error: 'Pengeluaran hanya dapat dicatat pada akun Kas & Bank berstatus Aktif.',
        });
        return;
      }
      if (amount > targetAccount.currentBalance) {
        res.status(400).json({
          error: `Saldo akun ${targetAccount.accountName} (Rp ${targetAccount.currentBalance.toLocaleString(
            'id-ID'
          )}) tidak mencukupi untuk pengeluaran ini.`,
        });
        return;
      }

      // Validasi & alokasi untuk pembayaran Tagihan / Utang (BILL_PAYMENT)
      let primaryPayableId: string | undefined;
      let primaryPayableCode: string | undefined;
      let payableCodes: string[] | undefined;
      let primaryBillCode: string | undefined;
      let billCodes: string[] | undefined;
      const payableUpdates: Array<{
        pIdx: number;
        payable: PayableRecord;
        allocAmount: number;
        nextPaidTotal: number;
      }> = [];

      if (sourceType === 'BILL_PAYMENT') {
        const allocationByPayableId = new Map<string, number>();
        const billCodeByPayableId = new Map<string, string>();
        for (let i = 0; i < normalizedItems.length; i++) {
          const row = normalizedItems[i];
          if (!row.payableId) {
            res.status(400).json({
              error: `Tagihan / Utang pada baris ke-${i + 1} wajib dipilih.`,
            });
            return;
          }
          allocationByPayableId.set(
            row.payableId,
            (allocationByPayableId.get(row.payableId) || 0) + row.subtotal
          );
          if (row.billCode) {
            billCodeByPayableId.set(row.payableId, row.billCode);
          }
        }

        const linkedPayableCodes: string[] = [];
        const linkedBillCodes: string[] = [];
        const vendorNames: string[] = [];

        for (const [targetPayableId, allocAmount] of allocationByPayableId.entries()) {
          const pIdx = (store.payables || []).findIndex(
            (p) =>
              p.id === targetPayableId &&
              p.tenantId === tenantId &&
              p.businessId === businessId
          );
          if (pIdx === -1) {
            res.status(404).json({
              error: `Data Tagihan / Utang (${targetPayableId}) tidak ditemukan.`,
            });
            return;
          }
          const linkedPayable = store.payables![pIdx];
          if (linkedPayable.status === 'VOID') {
            res.status(400).json({
              error: `Tagihan / Utang ${linkedPayable.code} sudah dibatalkan dan tidak dapat dibayar.`,
            });
            return;
          }

          const postedPaid = (store.payablePayments || [])
            .filter(
              (pm) =>
                pm.payableId === linkedPayable.id &&
                pm.tenantId === tenantId &&
                pm.businessId === businessId &&
                pm.status === 'POSTED'
            )
            .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);

          const remaining = Math.max(0, Number(linkedPayable.totalAmount || 0) - postedPaid);
          if (remaining <= 0) {
            res.status(400).json({
              error: `Tagihan / Utang ${linkedPayable.code} sudah lunas sepenuhnya.`,
            });
            return;
          }
          if (allocAmount > remaining) {
            res.status(400).json({
              error: `Nominal bayar melebihi sisa tagihan ${linkedPayable.code} (Rp ${remaining.toLocaleString(
                'id-ID'
              )}).`,
            });
            return;
          }

          if (!primaryPayableId) primaryPayableId = linkedPayable.id;
          linkedPayableCodes.push(linkedPayable.code);
          const bCode = billCodeByPayableId.get(linkedPayable.id) || linkedPayable.vendorInvoiceNumber;
          if (bCode) linkedBillCodes.push(bCode);
          if (linkedPayable.vendorName) vendorNames.push(linkedPayable.vendorName);

          payableUpdates.push({
            pIdx,
            payable: linkedPayable,
            allocAmount,
            nextPaidTotal: postedPaid + allocAmount,
          });
        }

        primaryPayableCode = linkedPayableCodes.join(', ');
        payableCodes = linkedPayableCodes;
        if (linkedBillCodes.length > 0) {
          primaryBillCode = linkedBillCodes.join(', ');
          billCodes = linkedBillCodes;
        }
        if (!payeeName) {
          payeeName = Array.from(new Set(vendorNames)).join(', ').slice(0, 140);
        }
      }

      if (!payeeName || payeeName.length < 2) {
        res.status(400).json({ error: 'Nama penerima dana / vendor wajib diisi (min. 2 karakter).' });
        return;
      }

      const timestamp = nowIso();
      const existingExpenseCodes = store.expenses
        .filter((e) => e.tenantId === tenantId && e.businessId === businessId)
        .map((e) => e.code);
      const code = generateNextPrefixedCode('EXP', existingExpenseCodes, expenseDate);

      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);
      const transactionCode = generateNextTransactionCode(existingTrxCodes, expenseDate);

      const nextBalance = targetAccount.currentBalance - amount;
      const transactionId = `trx-${crypto.randomUUID()}`;
      const expenseId = `exp-${crypto.randomUUID()}`;

      const itemCountSuffix =
        normalizedItems.length > 1 ? ` · ${normalizedItems.length} item` : '';
      const billRefDisplay = primaryBillCode || primaryPayableCode || '';
      const trxDescription =
        sourceType === 'BILL_PAYMENT'
          ? `Pengeluaran ${code} — Pelunasan Tagihan ${billRefDisplay} (${payeeName})`
          : sourceType === 'VENDOR_EVENT' && scheduleCode
          ? `Pengeluaran ${code} — ${category} (${payeeName} · Jadwal ${scheduleCode}${itemCountSuffix})`
          : `Pengeluaran ${code} — ${category} (${payeeName}${itemCountSuffix})`;

      const newMutation: CashBankTransactionRecord = {
        id: transactionId,
        tenantId,
        businessId,
        accountId: targetAccount.id,
        accountCode: targetAccount.code,
        accountName: targetAccount.accountName,
        transactionCode,
        transactionDate: expenseDate,
        direction: 'OUT',
        sourceType: 'EXPENSE',
        referenceCode: code,
        description: trxDescription,
        amount,
        balanceAfter: nextBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      };

      const created: ExpenseRecord = {
        id: expenseId,
        tenantId,
        businessId,
        businessUnitId: businessUnitId || businessId,
        businessUnitName: businessUnitName || 'Unit Bisnis Utama',
        code,
        expenseDate,
        sourceType,
        payableId: primaryPayableId,
        payableCode: primaryPayableCode,
        payableCodes,
        billCode: primaryBillCode,
        billCodes,
        scheduleId: sourceType === 'VENDOR_EVENT' ? scheduleId : '',
        scheduleCode: sourceType === 'VENDOR_EVENT' ? scheduleCode : '',
        eventTitle: sourceType === 'VENDOR_EVENT' ? eventTitle : '',
        payeeName,
        accountId: targetAccount.id,
        accountCode: targetAccount.code,
        accountName: targetAccount.accountName,
        paymentMethod: paymentMethod || 'Transfer Bank',
        referenceNumber,
        category,
        amount,
        items: normalizedItems,
        notes,
        transactionId,
        transactionCode,
        status: 'POSTED',
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const touchedPayableIds = new Set<string>();
      if (sourceType === 'BILL_PAYMENT' && payableUpdates.length > 0) {
        const existingPayCodes = (store.payablePayments || [])
          .filter((pm) => pm.tenantId === tenantId && pm.businessId === businessId)
          .map((pm) => pm.code);

        for (const upd of payableUpdates) {
          const payCode = generateNextPrefixedCode('BYR', existingPayCodes, expenseDate);
          existingPayCodes.push(payCode);
          const createdPay: PayablePaymentRecord = {
            id: `byr-${crypto.randomUUID()}`,
            tenantId,
            businessId,
            payableId: upd.payable.id,
            payableCode: upd.payable.code,
            code: payCode,
            paymentDate: expenseDate,
            accountId: targetAccount.id,
            accountCode: targetAccount.code,
            accountName: targetAccount.accountName,
            paymentMethod: paymentMethod || 'Transfer Bank',
            referenceNumber: referenceNumber || code,
            amount: upd.allocAmount,
            notes: notes || `Pembayaran via Pengeluaran ${code}`,
            transactionId,
            transactionCode,
            expenseId,
            expenseCode: code,
            status: 'POSTED',
            createdBy: actor.name,
            createdAt: timestamp,
          };
          store.payablePayments = [createdPay, ...(store.payablePayments || [])];
          store.payables![upd.pIdx] = {
            ...upd.payable,
            status: upd.nextPaidTotal >= upd.payable.totalAmount ? 'PAID' : 'PARTIAL',
            updatedAt: timestamp,
          };
          touchedPayableIds.add(upd.payable.id);
        }
      }

      store.accounts[accIdx] = {
        ...targetAccount,
        currentBalance: nextBalance,
        updatedAt: timestamp,
      };
      store.transactions.unshift(newMutation);
      store.expenses.unshift(created);
      writeFinanceStore(store);

      if (touchedPayableIds.size > 0) {
        syncPurchasingBillsForPayables(
          tenantId,
          businessId,
          touchedPayableIds,
          store.payablePayments || [],
          timestamp
        );
      }

      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.status(201).json({
        expense: created,
        account: store.accounts[accIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran keuangan.',
      });
    }
  });

  router.post('/expenses/:id/void', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin membatalkan pengeluaran keuangan.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const idx = store.expenses.findIndex(
        (e) =>
          e.id === req.params.id &&
          e.tenantId === tenantId &&
          e.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Data pengeluaran tidak ditemukan.' });
        return;
      }

      const current = store.expenses[idx];
      if (current.status === 'VOID') {
        res.status(400).json({ error: 'Pengeluaran ini sudah berstatus Dibatalkan.' });
        return;
      }

      const accIdx = store.accounts.findIndex(
        (a) =>
          a.id === current.accountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );
      if (accIdx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank terkait tidak ditemukan.' });
        return;
      }

      const targetAccount = store.accounts[accIdx];
      const timestamp = nowIso();
      const voidDate = timestamp.slice(0, 10);
      const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);
      const nextBalance = targetAccount.currentBalance + current.amount;

      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);
      const reversalTrxCode = generateNextTransactionCode(existingTrxCodes, voidDate);

      store.transactions.unshift({
        id: `trx-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        accountId: targetAccount.id,
        accountCode: targetAccount.code,
        accountName: targetAccount.accountName,
        transactionCode: reversalTrxCode,
        transactionDate: voidDate,
        direction: 'IN',
        sourceType: 'ADJUSTMENT',
        referenceCode: current.code,
        description: `Pembatalan pengeluaran ${current.code}${
          voidReason ? ` (${voidReason})` : ''
        }`,
        amount: current.amount,
        balanceAfter: nextBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      });

      store.accounts[accIdx] = {
        ...targetAccount,
        currentBalance: nextBalance,
        updatedAt: timestamp,
      };

      const updatedExpense: ExpenseRecord = {
        ...current,
        status: 'VOID',
        voidReason,
        voidedAt: timestamp,
        voidedBy: actor.name,
        updatedAt: timestamp,
      };
      store.expenses[idx] = updatedExpense;

      const affectedPayableIds = new Set<string>();
      if (Array.isArray(store.payablePayments)) {
        store.payablePayments = store.payablePayments.map((pm) => {
          if (
            pm.expenseId === current.id &&
            pm.tenantId === tenantId &&
            pm.businessId === businessId &&
            pm.status === 'POSTED'
          ) {
            affectedPayableIds.add(pm.payableId);
            return {
              ...pm,
              status: 'VOID' as const,
              voidReason: voidReason || `Pengeluaran ${current.code} dibatalkan`,
              voidedAt: timestamp,
              voidedBy: actor.name,
            };
          }
          return pm;
        });
      }

      if (affectedPayableIds.size > 0 && Array.isArray(store.payables)) {
        store.payables = store.payables.map((p) => {
          if (
            !affectedPayableIds.has(p.id) ||
            p.tenantId !== tenantId ||
            p.businessId !== businessId ||
            p.status === 'VOID'
          ) {
            return p;
          }
          const remainingPosted = (store.payablePayments || [])
            .filter(
              (pm) =>
                pm.payableId === p.id &&
                pm.tenantId === tenantId &&
                pm.businessId === businessId &&
                pm.status === 'POSTED'
            )
            .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
          return {
            ...p,
            status:
              remainingPosted >= p.totalAmount
                ? 'PAID'
                : remainingPosted > 0
                ? 'PARTIAL'
                : 'UNPAID',
            updatedAt: timestamp,
          };
        });
      }

      writeFinanceStore(store);

      if (affectedPayableIds.size > 0) {
        syncPurchasingBillsForPayables(
          tenantId,
          businessId,
          affectedPayableIds,
          store.payablePayments || [],
          timestamp
        );
      }

      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.json({
        expense: updatedExpense,
        account: store.accounts[accIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan pengeluaran.',
      });
    }
  });

  // ==========================================
  // MASTER KAS & POS INDUK PENGELUARAN ROUTES
  // ==========================================

  router.get('/categories', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const store = readFinanceStore();

      let list = (store.categories || []).filter(
        (c) => c.tenantId === tenantId && c.businessId === businessId
      );

      // If tenant has no categories yet, initialize with default categories
      if (list.length === 0) {
        const seeded = DEFAULT_CASH_CATEGORIES.map((c) => ({
          ...c,
          id: `cat-${crypto.randomUUID()}`,
          tenantId,
          businessId,
        }));
        store.categories = [...(store.categories || []), ...seeded];
        writeFinanceStore(store);
        list = seeded;
      }

      const statusQuery = String(req.query.status || '').toUpperCase();
      if (statusQuery === 'ACTIVE' || statusQuery === 'INACTIVE') {
        list = list.filter((c) => c.status === statusQuery);
      }

      const sourceTypeQuery = String(req.query.sourceType || '').toUpperCase();
      if (sourceTypeQuery === 'OPERATIONAL' || sourceTypeQuery === 'VENDOR_EVENT') {
        list = list.filter(
          (c) => c.sourceType === sourceTypeQuery || c.sourceType === 'GENERAL'
        );
      }

      const groupQuery = String(req.query.group || '').trim().toLowerCase();
      if (groupQuery) {
        list = list.filter((c) => c.groupName.toLowerCase() === groupQuery);
      }

      const searchQuery = String(req.query.search || '').trim().toLowerCase();
      if (searchQuery) {
        list = list.filter(
          (c) =>
            c.code.toLowerCase().includes(searchQuery) ||
            c.name.toLowerCase().includes(searchQuery) ||
            c.groupName.toLowerCase().includes(searchQuery) ||
            (c.description || '').toLowerCase().includes(searchQuery)
        );
      }

      const allTenantCategories = (store.categories || []).filter(
        (c) => c.tenantId === tenantId && c.businessId === businessId
      );
      const groups = Array.from(new Set(allTenantCategories.map((c) => c.groupName))).filter(
        Boolean
      );

      res.json({
        categories: list,
        groups,
        total: list.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat master kas.',
      });
    }
  });

  router.get('/categories/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const store = readFinanceStore();
      const existingCodes = (store.categories || [])
        .filter((c) => c.tenantId === tenantId && c.businessId === businessId)
        .map((c) => c.code);
      const groupName = String(req.query.groupName || '').trim();
      const code = generateNextCashCategoryCode(existingCodes, groupName);
      res.json({ code });
    } catch (err) {
      res.status(500).json({ error: 'Gagal membuat nomor kode kategori kas.' });
    }
  });

  router.post('/categories', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const body = req.body || {};

      const name = String(body.name || '').trim();
      const groupName = String(body.groupName || '').trim();
      const sourceType = (['OPERATIONAL', 'VENDOR_EVENT', 'GENERAL'].includes(body.sourceType)
        ? body.sourceType
        : 'OPERATIONAL') as CashCategoryType;
      const description = String(body.description || '').trim();
      const status = body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Nama kategori kas wajib diisi (min. 2 karakter).' });
        return;
      }
      if (!groupName || groupName.length < 2) {
        res.status(400).json({
          error: 'Pos Induk / Kelompok wajib diisi (contoh: Operasional, Kendaraan).',
        });
        return;
      }

      const store = readFinanceStore();
      const tenantCategories = (store.categories || []).filter(
        (c) => c.tenantId === tenantId && c.businessId === businessId
      );

      const duplicate = tenantCategories.find(
        (c) => c.name.toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        res.status(400).json({ error: `Kategori dengan nama "${name}" sudah terdaftar.` });
        return;
      }

      const existingCodes = tenantCategories.map((c) => c.code);
      const code =
        String(body.code || '').trim() ||
        generateNextCashCategoryCode(existingCodes, groupName);

      const timestamp = nowIso();
      const newCategory: CashCategoryRecord = {
        id: `cat-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code,
        name,
        groupName,
        sourceType,
        description,
        status,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.categories = [...(store.categories || []), newCategory];
      writeFinanceStore(store);

      res.status(201).json({ category: newCategory });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menambah kategori kas.',
      });
    }
  });

  router.put('/categories/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const catId = req.params.id;
      const body = req.body || {};

      const store = readFinanceStore();
      const idx = (store.categories || []).findIndex(
        (c) => c.id === catId && c.tenantId === tenantId && c.businessId === businessId
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Kategori kas tidak ditemukan.' });
        return;
      }

      const current = store.categories![idx];
      const name = String(body.name || current.name).trim();
      const groupName = String(body.groupName || current.groupName).trim();
      const sourceType = (['OPERATIONAL', 'VENDOR_EVENT', 'GENERAL'].includes(body.sourceType)
        ? body.sourceType
        : current.sourceType) as CashCategoryType;
      const description =
        body.description !== undefined ? String(body.description).trim() : current.description;
      const status =
        body.status === 'INACTIVE' || body.status === 'ACTIVE' ? body.status : current.status;
      const code = String(body.code || current.code).trim();

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Nama kategori kas wajib diisi (min. 2 karakter).' });
        return;
      }
      if (!groupName || groupName.length < 2) {
        res.status(400).json({ error: 'Pos Induk / Kelompok wajib diisi.' });
        return;
      }

      const duplicate = (store.categories || []).find(
        (c) =>
          c.id !== catId &&
          c.tenantId === tenantId &&
          c.businessId === businessId &&
          c.name.toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        res.status(400).json({ error: `Kategori dengan nama "${name}" sudah terdaftar.` });
        return;
      }

      const updatedCategory: CashCategoryRecord = {
        ...current,
        code,
        name,
        groupName,
        sourceType,
        description,
        status,
        updatedAt: nowIso(),
      };

      store.categories![idx] = updatedCategory;
      writeFinanceStore(store);

      res.json({ category: updatedCategory });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui kategori kas.',
      });
    }
  });

  router.delete('/categories/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const catId = req.params.id;

      const store = readFinanceStore();
      const target = (store.categories || []).find(
        (c) => c.id === catId && c.tenantId === tenantId && c.businessId === businessId
      );
      if (!target) {
        res.status(404).json({ error: 'Kategori kas tidak ditemukan.' });
        return;
      }

      const usedInExpenses = (store.expenses || []).some(
        (e) =>
          e.tenantId === tenantId &&
          e.businessId === businessId &&
          (e.category === target.name || (e.items || []).some((it) => it.category === target.name))
      );

      if (usedInExpenses) {
        target.status = 'INACTIVE';
        target.updatedAt = nowIso();
        writeFinanceStore(store);
        res.json({
          success: true,
          action: 'deactivated',
          message: `Kategori "${target.name}" sudah dipakai dalam riwayat pengeluaran. Status otomatis diubah menjadi Nonaktif.`,
          category: target,
        });
        return;
      }

      store.categories = (store.categories || []).filter((c) => c.id !== catId);
      writeFinanceStore(store);

      res.json({
        success: true,
        action: 'deleted',
        message: `Kategori "${target.name}" berhasil dihapus.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus kategori kas.',
      });
    }
  });

  router.post('/categories/reset-defaults', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const store = readFinanceStore();

      const nonTenantCats = (store.categories || []).filter(
        (c) => !(c.tenantId === tenantId && c.businessId === businessId)
      );

      const seeded = DEFAULT_CASH_CATEGORIES.map((c) => ({
        ...c,
        id: `cat-${crypto.randomUUID()}`,
        tenantId,
        businessId,
      }));

      store.categories = [...nonTenantCats, ...seeded];
      writeFinanceStore(store);

      res.json({
        success: true,
        message: 'Master kas berhasil diatur ulang ke kategori standar.',
        categories: seeded,
      });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengatur ulang master kas.' });
    }
  });

  router.get('/vehicles', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const store = readFinanceStore();

      let list = (store.vehicles || []).filter(
        (v) => v.tenantId === tenantId && v.businessId === businessId
      );

      if (list.length === 0) {
        const seeded = DEFAULT_VEHICLES.map((v) => ({
          ...v,
          id: `veh-${crypto.randomUUID()}`,
          tenantId,
          businessId,
        }));
        store.vehicles = [...(store.vehicles || []), ...seeded];
        writeFinanceStore(store);
        list = seeded;
      }

      res.json({ vehicles: list });
    } catch (err) {
      res.status(500).json({ error: 'Gagal memuat daftar kendaraan (No Polisi).' });
    }
  });

  router.get('/suppliers', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const store = readFinanceStore();

      let list = (store.suppliers || []).filter(
        (s) => s.tenantId === tenantId && s.businessId === businessId
      );

      if (list.length === 0) {
        const seeded = DEFAULT_SUPPLIERS.map((s) => ({
          ...s,
          id: `sup-${crypto.randomUUID()}`,
          tenantId,
          businessId,
        }));
        store.suppliers = [...(store.suppliers || []), ...seeded];
        writeFinanceStore(store);
        list = seeded;
      }

      const searchQuery = String(req.query.search || '').trim().toLowerCase();
      if (searchQuery) {
        list = list.filter(
          (s) =>
            s.name.toLowerCase().includes(searchQuery) ||
            s.code.toLowerCase().includes(searchQuery) ||
            s.category.toLowerCase().includes(searchQuery) ||
            (s.contactPerson || '').toLowerCase().includes(searchQuery)
        );
      }

      res.json({ suppliers: list });
    } catch (err) {
      res.status(500).json({ error: 'Gagal memuat daftar supplier.' });
    }
  });

  // =========================================================================
  // UTANG USAHA (PAYABLES)
  // =========================================================================

  router.get('/payables', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const today = nowIso().slice(0, 10);

      const scopedPayables = (store.payables || []).filter(
        (p) => p.tenantId === tenantId && p.businessId === businessId
      );
      const scopedPayments = (store.payablePayments || []).filter(
        (pm) => pm.tenantId === tenantId && pm.businessId === businessId
      );

      const paymentsByPayableId = new Map<string, PayablePaymentRecord[]>();
      for (const pm of scopedPayments) {
        const arr = paymentsByPayableId.get(pm.payableId) || [];
        arr.push(pm);
        paymentsByPayableId.set(pm.payableId, arr);
      }

      const enriched = scopedPayables
        .map((p) => {
          const totalAmount = Number(p.totalAmount || 0);
          const linkedPayments = (paymentsByPayableId.get(p.id) || []).slice().sort((a, b) => {
            const cmp = a.paymentDate.localeCompare(b.paymentDate);
            return cmp !== 0 ? cmp : a.createdAt.localeCompare(b.createdAt);
          });

          const postedPayments = linkedPayments.filter((pm) => pm.status === 'POSTED');
          const paidAmount = postedPayments.reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
          const remainingAmount =
            p.status === 'VOID' ? 0 : Math.max(0, totalAmount - paidAmount);
          const paymentProgress =
            totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;

          let runningPaid = 0;
          let postedSeq = 0;
          const payments = linkedPayments.map((pm) => {
            const isPosted = pm.status === 'POSTED';
            if (isPosted) {
              postedSeq += 1;
              runningPaid += Number(pm.amount || 0);
            }
            return {
              ...pm,
              installmentNumber: isPosted ? postedSeq : null,
              cumulativePaid: runningPaid,
              balanceAfterPayment: isPosted ? Math.max(0, totalAmount - runningPaid) : null,
            };
          });

          const computedStatus: PayableStatus =
            p.status === 'VOID'
              ? 'VOID'
              : remainingAmount <= 0
              ? 'PAID'
              : paidAmount > 0
              ? 'PARTIAL'
              : 'UNPAID';

          const isOverdue = Boolean(
            computedStatus !== 'VOID' &&
              computedStatus !== 'PAID' &&
              p.dueDate &&
              p.dueDate < today &&
              remainingAmount > 0
          );
          let daysOverdue = 0;
          if (isOverdue && p.dueDate) {
            const dueMs = new Date(`${p.dueDate}T00:00:00Z`).getTime();
            const todayMs = new Date(`${today}T00:00:00Z`).getTime();
            if (Number.isFinite(dueMs) && Number.isFinite(todayMs) && todayMs > dueMs) {
              daysOverdue = Math.floor((todayMs - dueMs) / (24 * 3600 * 1000));
            }
          }

          return {
            ...p,
            status: computedStatus,
            paidAmount,
            remainingAmount,
            paymentProgress,
            isOverdue,
            daysOverdue,
            installmentCount: postedPayments.length,
            payments,
          };
        })
        .sort((a, b) => {
          const rank = (s: PayableStatus) =>
            s === 'UNPAID' || s === 'PARTIAL' ? 0 : s === 'PAID' ? 1 : 2;
          const rCmp = rank(a.status) - rank(b.status);
          if (rCmp !== 0) return rCmp;
          if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
          const dueCmp = (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
          return dueCmp !== 0 ? dueCmp : b.billDate.localeCompare(a.billDate);
        });

      const includeAll = String(req.query.includeAll || '').toLowerCase() === 'true';
      const visiblePayables = includeAll
        ? enriched
        : enriched.filter((item) => item.status !== 'VOID' && item.remainingAmount > 0);

      const openItems = enriched.filter((p) => p.status !== 'VOID' && p.remainingAmount > 0);
      const unpaid = openItems.filter((p) => p.status === 'UNPAID');
      const partial = openItems.filter((p) => p.status === 'PARTIAL');
      const paid = enriched.filter((p) => p.status === 'PAID');
      const overdue = openItems.filter((p) => p.isOverdue);

      const summary = {
        totalRemaining: openItems.reduce((sum, p) => sum + p.remainingAmount, 0),
        totalBilled: openItems.reduce((sum, p) => sum + p.totalAmount, 0),
        totalPaid: openItems.reduce((sum, p) => sum + p.paidAmount, 0),
        totalCount: openItems.length,
        unpaidCount: unpaid.length,
        unpaidRemaining: unpaid.reduce((sum, p) => sum + p.remainingAmount, 0),
        partialCount: partial.length,
        partialRemaining: partial.reduce((sum, p) => sum + p.remainingAmount, 0),
        paidCount: paid.length,
        overdueCount: overdue.length,
        overdueAmount: overdue.reduce((sum, p) => sum + p.remainingAmount, 0),
      };

      res.json({ payables: visiblePayables, summary });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar utang usaha.',
      });
    }
  });

  router.get('/payables/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const existingCodes = (store.payables || [])
        .filter((p) => p.tenantId === tenantId && p.businessId === businessId)
        .map((p) => p.code);

      const billDate = String(req.query.billDate || '');
      res.json({ code: generateNextPrefixedCode('UTG', existingCodes, billDate) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor utang.',
      });
    }
  });

  router.post('/payables', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mencatat utang usaha.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawBillDate = String(body.billDate ?? '').trim();
      const billDate = /^\d{4}-\d{2}-\d{2}$/.test(rawBillDate)
        ? rawBillDate
        : nowIso().slice(0, 10);
      const rawDueDate = String(body.dueDate ?? '').trim();
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDueDate) ? rawDueDate : billDate;

      const vendorTypeRaw = String(body.vendorType ?? 'SUPPLIER').trim().toUpperCase();
      const vendorType: PayableRecord['vendorType'] =
        vendorTypeRaw === 'KARYAWAN'
          ? 'KARYAWAN'
          : vendorTypeRaw === 'LAINNYA'
          ? 'LAINNYA'
          : 'SUPPLIER';
      const vendorName = String(body.vendorName ?? '').trim().slice(0, 140);
      const vendorInvoiceNumber = String(body.vendorInvoiceNumber ?? '').trim().slice(0, 80);
      const category = String(body.category ?? 'Utang Vendor & Supplier').trim().slice(0, 80);
      const description = String(body.description ?? '').trim().slice(0, 240);
      const notes = String(body.notes ?? '').trim().slice(0, 400);
      const totalAmount = Math.round(Number(body.totalAmount));
      const businessUnitId = String(body.businessUnitId ?? '').trim() || undefined;
      const businessUnitName = String(body.businessUnitName ?? '').trim() || undefined;
      const scheduleId = String(body.scheduleId ?? '').trim() || undefined;
      const scheduleCode = String(body.scheduleCode ?? '').trim() || undefined;
      const eventTitle = String(body.eventTitle ?? '').trim() || undefined;

      if (!vendorName || vendorName.length < 2) {
        res.status(400).json({ error: 'Nama Kreditur / Supplier / Vendor wajib diisi.' });
        return;
      }
      if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        res.status(400).json({ error: 'Nominal tagihan utang harus lebih besar dari 0.' });
        return;
      }

      const store = readFinanceStore();
      const existingCodes = (store.payables || [])
        .filter((p) => p.tenantId === tenantId && p.businessId === businessId)
        .map((p) => p.code);
      const code = generateNextPrefixedCode('UTG', existingCodes, billDate);
      const timestamp = nowIso();

      const created: PayableRecord = {
        id: `utg-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        businessUnitId,
        businessUnitName,
        code,
        billDate,
        dueDate,
        vendorType,
        vendorName,
        vendorInvoiceNumber,
        category: category || 'Utang Vendor & Supplier',
        scheduleId,
        scheduleCode,
        eventTitle,
        description: description || category || `Tagihan ${vendorName}`,
        totalAmount,
        notes,
        status: 'UNPAID',
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.payables = [created, ...(store.payables || [])];
      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.status(201).json({ payable: created });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan catatan utang usaha.',
      });
    }
  });

  router.post('/payables/:id/pay', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mencatat pembayaran utang.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const payableIdx = (store.payables || []).findIndex(
        (p) =>
          p.id === req.params.id &&
          p.tenantId === tenantId &&
          p.businessId === businessId
      );

      if (payableIdx === -1) {
        res.status(404).json({ error: 'Data tagihan utang tidak ditemukan.' });
        return;
      }

      const payable = store.payables![payableIdx];
      if (payable.status === 'VOID') {
        res.status(400).json({ error: 'Tagihan utang yang sudah dibatalkan tidak dapat dibayar.' });
        return;
      }

      const postedPaid = (store.payablePayments || [])
        .filter(
          (pm) =>
            pm.payableId === payable.id &&
            pm.tenantId === tenantId &&
            pm.businessId === businessId &&
            pm.status === 'POSTED'
        )
        .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);

      const remaining = Math.max(0, Number(payable.totalAmount || 0) - postedPaid);
      if (remaining <= 0) {
        res.status(400).json({ error: `Utang ${payable.code} sudah lunas sepenuhnya.` });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const accountId = String(body.accountId ?? '').trim();
      const paymentMethod = String(body.paymentMethod ?? 'Transfer Bank').trim().slice(0, 60);
      const referenceNumber = String(body.referenceNumber ?? '').trim().slice(0, 80);
      const notes = String(body.notes ?? '').trim().slice(0, 400);
      const rawDate = String(body.paymentDate ?? '').trim();
      const paymentDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : nowIso().slice(0, 10);
      const amount = Math.round(Number(body.amount));

      if (!accountId) {
        res.status(400).json({ error: 'Akun Kas & Bank sumber pembayaran wajib dipilih.' });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Nominal pembayaran harus lebih besar dari 0.' });
        return;
      }
      if (amount > remaining) {
        res.status(400).json({
          error: `Nominal melebihi sisa utang ${payable.code} (Rp ${remaining.toLocaleString(
            'id-ID'
          )}).`,
        });
        return;
      }

      const accIdx = store.accounts.findIndex(
        (a) =>
          a.id === accountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );
      if (accIdx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank sumber dana tidak ditemukan.' });
        return;
      }

      const sourceAccount = store.accounts[accIdx];
      if (sourceAccount.status !== 'ACTIVE') {
        res.status(400).json({
          error: 'Pembayaran utang hanya dapat dilakukan dari akun Kas & Bank berstatus Aktif.',
        });
        return;
      }
      if (sourceAccount.currentBalance < amount) {
        res.status(400).json({
          error: `Saldo akun ${sourceAccount.accountName} tidak mencukupi (Saldo: Rp ${sourceAccount.currentBalance.toLocaleString(
            'id-ID'
          )}).`,
        });
        return;
      }

      const timestamp = nowIso();
      const existingPayCodes = (store.payablePayments || [])
        .filter((pm) => pm.tenantId === tenantId && pm.businessId === businessId)
        .map((pm) => pm.code);
      const payCode = generateNextPrefixedCode('BYR', existingPayCodes, paymentDate);

      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);
      const transactionCode = generateNextTransactionCode(existingTrxCodes, paymentDate);

      const nextBalance = sourceAccount.currentBalance - amount;
      const transactionId = `trx-${crypto.randomUUID()}`;

      const newMutation: CashBankTransactionRecord = {
        id: transactionId,
        tenantId,
        businessId,
        accountId: sourceAccount.id,
        accountCode: sourceAccount.code,
        accountName: sourceAccount.accountName,
        transactionCode,
        transactionDate: paymentDate,
        direction: 'OUT',
        sourceType: 'PAYABLE_PAYMENT',
        referenceCode: payCode,
        description: `Pembayaran Utang ${payable.code} — ${payable.vendorName} (${payCode})`,
        amount,
        balanceAfter: nextBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      };

      const createdPayment: PayablePaymentRecord = {
        id: `byr-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        payableId: payable.id,
        payableCode: payable.code,
        code: payCode,
        paymentDate,
        accountId: sourceAccount.id,
        accountCode: sourceAccount.code,
        accountName: sourceAccount.accountName,
        paymentMethod: paymentMethod || 'Transfer Bank',
        referenceNumber,
        amount,
        notes,
        transactionId,
        transactionCode,
        status: 'POSTED',
        createdBy: actor.name,
        createdAt: timestamp,
      };

      const nextPaidTotal = postedPaid + amount;
      const nextStatus: PayableStatus =
        nextPaidTotal >= payable.totalAmount ? 'PAID' : 'PARTIAL';

      store.accounts[accIdx] = {
        ...sourceAccount,
        currentBalance: nextBalance,
        updatedAt: timestamp,
      };
      store.transactions.unshift(newMutation);
      store.payablePayments = [createdPayment, ...(store.payablePayments || [])];
      store.payables![payableIdx] = {
        ...payable,
        status: nextStatus,
        updatedAt: timestamp,
      };
      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.status(201).json({
        payment: createdPayment,
        payable: store.payables![payableIdx],
        account: store.accounts[accIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan pembayaran utang.',
      });
    }
  });

  router.post('/payables/:id/void', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin membatalkan utang usaha.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const idx = (store.payables || []).findIndex(
        (p) => p.id === req.params.id && p.tenantId === tenantId && p.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Data tagihan utang tidak ditemukan.' });
        return;
      }

      const current = store.payables![idx];
      if (current.status === 'VOID') {
        res.status(400).json({ error: 'Tagihan utang ini sudah berstatus Dibatalkan.' });
        return;
      }

      const activePayments = (store.payablePayments || []).filter(
        (pm) =>
          pm.payableId === current.id &&
          pm.tenantId === tenantId &&
          pm.businessId === businessId &&
          pm.status === 'POSTED'
      );
      if (activePayments.length > 0) {
        res.status(400).json({
          error:
            'Utang yang sudah memiliki riwayat pembayaran aktif tidak dapat dibatalkan sebelum pembayarannya dibatalkan.',
        });
        return;
      }

      const timestamp = nowIso();
      const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);
      const updated: PayableRecord = {
        ...current,
        status: 'VOID',
        voidReason,
        voidedAt: timestamp,
        voidedBy: actor.name,
        updatedAt: timestamp,
      };
      store.payables![idx] = updated;
      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.json({ payable: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan catatan utang.',
      });
    }
  });

  router.post('/payables/payments/:paymentId/void', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin membatalkan pembayaran utang.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const pmIdx = (store.payablePayments || []).findIndex(
        (pm) =>
          pm.id === req.params.paymentId &&
          pm.tenantId === tenantId &&
          pm.businessId === businessId
      );

      if (pmIdx === -1) {
        res.status(404).json({ error: 'Riwayat pembayaran utang tidak ditemukan.' });
        return;
      }

      const currentPm = store.payablePayments![pmIdx];
      if (currentPm.status === 'VOID') {
        res.status(400).json({ error: 'Pembayaran utang ini sudah dibatalkan.' });
        return;
      }
      if (currentPm.expenseId) {
        res.status(400).json({
          error: `Pembayaran ini dicatat melalui bukti kas keluar ${
            currentPm.expenseCode || ''
          }. Silakan batalkan melalui menu Keuangan -> Pengeluaran agar mutasi kas & tagihan tetap sinkron.`,
        });
        return;
      }

      const accIdx = store.accounts.findIndex(
        (a) =>
          a.id === currentPm.accountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );
      if (accIdx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank terkait tidak ditemukan.' });
        return;
      }

      const targetAccount = store.accounts[accIdx];
      const timestamp = nowIso();
      const voidDate = timestamp.slice(0, 10);
      const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);
      const nextBalance = targetAccount.currentBalance + currentPm.amount;

      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);
      const reversalTrxCode = generateNextTransactionCode(existingTrxCodes, voidDate);

      store.transactions.unshift({
        id: `trx-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        accountId: targetAccount.id,
        accountCode: targetAccount.code,
        accountName: targetAccount.accountName,
        transactionCode: reversalTrxCode,
        transactionDate: voidDate,
        direction: 'IN',
        sourceType: 'ADJUSTMENT',
        referenceCode: currentPm.code,
        description: `Pembatalan pembayaran utang ${currentPm.code} (${currentPm.payableCode})${
          voidReason ? ` (${voidReason})` : ''
        }`,
        amount: currentPm.amount,
        balanceAfter: nextBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      });

      store.accounts[accIdx] = {
        ...targetAccount,
        currentBalance: nextBalance,
        updatedAt: timestamp,
      };

      const updatedPm: PayablePaymentRecord = {
        ...currentPm,
        status: 'VOID',
        voidReason,
        voidedAt: timestamp,
        voidedBy: actor.name,
      };
      store.payablePayments![pmIdx] = updatedPm;

      const pIdx = (store.payables || []).findIndex(
        (p) =>
          p.id === currentPm.payableId &&
          p.tenantId === tenantId &&
          p.businessId === businessId
      );
      if (pIdx !== -1 && store.payables![pIdx].status !== 'VOID') {
        const remainingPosted = (store.payablePayments || [])
          .filter(
            (pm) =>
              pm.payableId === currentPm.payableId &&
              pm.tenantId === tenantId &&
              pm.businessId === businessId &&
              pm.status === 'POSTED'
          )
          .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
        const payable = store.payables![pIdx];
        store.payables![pIdx] = {
          ...payable,
          status:
            remainingPosted >= payable.totalAmount
              ? 'PAID'
              : remainingPosted > 0
              ? 'PARTIAL'
              : 'UNPAID',
          updatedAt: timestamp,
        };
      }

      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.json({
        payment: updatedPm,
        account: store.accounts[accIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan pembayaran utang.',
      });
    }
  });

  // =========================================================================
  // TRANSFER DANA (INTERNAL FUND TRANSFERS)
  // =========================================================================

  router.get('/transfers', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const transfers = (store.transfers || [])
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .sort((a, b) => {
          const cmp = b.transferDate.localeCompare(a.transferDate);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        });

      const posted = transfers.filter((t) => t.status === 'POSTED');
      const thisMonthPrefix = nowIso().slice(0, 7);
      const summary = {
        totalTransferred: posted.reduce((sum, t) => sum + Number(t.amount || 0), 0),
        totalAdminFee: posted.reduce((sum, t) => sum + Number(t.adminFee || 0), 0),
        thisMonthTotal: posted
          .filter((t) => t.transferDate.startsWith(thisMonthPrefix))
          .reduce((sum, t) => sum + Number(t.amount || 0), 0),
        postedCount: posted.length,
      };

      res.json({ transfers, summary });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar transfer dana.',
      });
    }
  });

  router.get('/transfers/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const rawDate = String(req.query.transferDate ?? '').trim();
      const store = readFinanceStore();
      const existingCodes = (store.transfers || [])
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.code);

      res.json({
        code: generateNextPrefixedCode('TRF', existingCodes, rawDate || undefined),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor transfer dana.',
      });
    }
  });

  router.post('/transfers', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mencatat transfer dana.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawDate = String(body.transferDate ?? '').trim();
      const transferDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);

      const businessUnitId = String(body.businessUnitId ?? businessId).trim();
      const businessUnitName = String(body.businessUnitName ?? '').trim().slice(0, 140);
      const fromAccountId = String(body.fromAccountId ?? '').trim();
      const toAccountId = String(body.toAccountId ?? '').trim();
      const amount = Number(body.amount);
      const adminFeeRaw = body.adminFee === undefined || body.adminFee === '' ? 0 : Number(body.adminFee);
      const transferMethod = String(body.transferMethod ?? 'Transfer Bank').trim().slice(0, 60);
      const referenceNumber = String(body.referenceNumber ?? '').trim().slice(0, 80);
      const notes = String(body.notes ?? '').trim().slice(0, 400);

      if (!fromAccountId || !toAccountId) {
        res.status(400).json({ error: 'Akun Sumber dan Akun Tujuan wajib dipilih.' });
        return;
      }
      if (fromAccountId === toAccountId) {
        res.status(400).json({ error: 'Akun Sumber dan Akun Tujuan tidak boleh sama.' });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Nominal transfer harus lebih besar dari 0.' });
        return;
      }
      if (!Number.isFinite(adminFeeRaw) || adminFeeRaw < 0) {
        res.status(400).json({ error: 'Biaya admin bank harus berupa angka >= 0.' });
        return;
      }
      const adminFee = Math.round(adminFeeRaw);
      const transferAmount = Math.round(amount);
      const totalOutAmount = transferAmount + adminFee;

      const store = readFinanceStore();
      const fromIdx = store.accounts.findIndex(
        (a) =>
          a.id === fromAccountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );
      const toIdx = store.accounts.findIndex(
        (a) =>
          a.id === toAccountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (fromIdx === -1) {
        res.status(404).json({ error: 'Akun Sumber tidak ditemukan.' });
        return;
      }
      if (toIdx === -1) {
        res.status(404).json({ error: 'Akun Tujuan tidak ditemukan.' });
        return;
      }

      const fromAccount = store.accounts[fromIdx];
      const toAccount = store.accounts[toIdx];

      if (fromAccount.status !== 'ACTIVE' || toAccount.status !== 'ACTIVE') {
        res.status(400).json({
          error: 'Akun Sumber dan Akun Tujuan harus berstatus Aktif untuk melakukan transfer.',
        });
        return;
      }

      if (totalOutAmount > fromAccount.currentBalance) {
        res.status(400).json({
          error: `Saldo akun sumber (${fromAccount.accountName}) tidak mencukupi. Saldo tersedia: Rp ${fromAccount.currentBalance.toLocaleString(
            'id-ID'
          )}, total dibutuhkan: Rp ${totalOutAmount.toLocaleString('id-ID')}.`,
        });
        return;
      }

      const existingTransferCodes = (store.transfers || [])
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.code);
      const requestedCode = String(body.code ?? '').trim().toUpperCase().slice(0, 32);
      const code =
        requestedCode && !existingTransferCodes.includes(requestedCode)
          ? requestedCode
          : generateNextPrefixedCode('TRF', existingTransferCodes, transferDate);

      const timestamp = nowIso();
      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);

      const outTrxCode = generateNextTransactionCode(existingTrxCodes, transferDate);
      const workingTrxCodes = [...existingTrxCodes, outTrxCode];

      let feeTrxCode: string | undefined;
      if (adminFee > 0) {
        feeTrxCode = generateNextTransactionCode(workingTrxCodes, transferDate);
        workingTrxCodes.push(feeTrxCode);
      }

      const inTrxCode = generateNextTransactionCode(workingTrxCodes, transferDate);

      const balanceAfterTransferOut = fromAccount.currentBalance - transferAmount;
      const balanceAfterFromFinal = balanceAfterTransferOut - adminFee;
      const balanceAfterToFinal = toAccount.currentBalance + transferAmount;

      const outTransactionId = `trx-${crypto.randomUUID()}`;
      const inTransactionId = `trx-${crypto.randomUUID()}`;
      const feeTransactionId = adminFee > 0 ? `trx-${crypto.randomUUID()}` : undefined;

      // 1. Mutasi TRANSFER_OUT di akun sumber
      store.transactions.unshift({
        id: outTransactionId,
        tenantId,
        businessId,
        accountId: fromAccount.id,
        accountCode: fromAccount.code,
        accountName: fromAccount.accountName,
        transactionCode: outTrxCode,
        transactionDate: transferDate,
        direction: 'OUT',
        sourceType: 'TRANSFER_OUT',
        referenceCode: code,
        description: `Transfer dana ke ${toAccount.code} (${toAccount.accountName})${
          referenceNumber ? ` · Ref: ${referenceNumber}` : ''
        }`,
        amount: transferAmount,
        balanceAfter: balanceAfterTransferOut,
        createdBy: actor.name,
        createdAt: timestamp,
      });

      // 2. Mutasi Biaya Admin Bank (opsional) di akun sumber
      if (adminFee > 0 && feeTransactionId && feeTrxCode) {
        store.transactions.unshift({
          id: feeTransactionId,
          tenantId,
          businessId,
          accountId: fromAccount.id,
          accountCode: fromAccount.code,
          accountName: fromAccount.accountName,
          transactionCode: feeTrxCode,
          transactionDate: transferDate,
          direction: 'OUT',
          sourceType: 'EXPENSE',
          referenceCode: `${code}-ADM`,
          description: `Biaya admin bank transfer ${code} ke ${toAccount.accountName}`,
          amount: adminFee,
          balanceAfter: balanceAfterFromFinal,
          createdBy: actor.name,
          createdAt: timestamp,
        });
      }

      // 3. Mutasi TRANSFER_IN di akun tujuan
      store.transactions.unshift({
        id: inTransactionId,
        tenantId,
        businessId,
        accountId: toAccount.id,
        accountCode: toAccount.code,
        accountName: toAccount.accountName,
        transactionCode: inTrxCode,
        transactionDate: transferDate,
        direction: 'IN',
        sourceType: 'TRANSFER_IN',
        referenceCode: code,
        description: `Transfer dana dari ${fromAccount.code} (${fromAccount.accountName})${
          referenceNumber ? ` · Ref: ${referenceNumber}` : ''
        }`,
        amount: transferAmount,
        balanceAfter: balanceAfterToFinal,
        createdBy: actor.name,
        createdAt: timestamp,
      });

      store.accounts[fromIdx] = {
        ...fromAccount,
        currentBalance: balanceAfterFromFinal,
        updatedAt: timestamp,
      };
      store.accounts[toIdx] = {
        ...toAccount,
        currentBalance: balanceAfterToFinal,
        updatedAt: timestamp,
      };

      const createdTransfer: FundTransferRecord = {
        id: `trf-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        businessUnitId: businessUnitId || businessId,
        businessUnitName: businessUnitName || 'Unit Bisnis Utama',
        code,
        transferDate,
        fromAccountId: fromAccount.id,
        fromAccountCode: fromAccount.code,
        fromAccountName: fromAccount.accountName,
        fromAccountType: fromAccount.accountType,
        toAccountId: toAccount.id,
        toAccountCode: toAccount.code,
        toAccountName: toAccount.accountName,
        toAccountType: toAccount.accountType,
        amount: transferAmount,
        adminFee,
        totalOutAmount,
        transferMethod: transferMethod || 'Transfer Bank',
        referenceNumber,
        notes,
        outTransactionId,
        outTransactionCode: outTrxCode,
        inTransactionId,
        inTransactionCode: inTrxCode,
        feeTransactionId,
        feeTransactionCode: feeTrxCode,
        status: 'POSTED',
        voidedAt: null,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      if (!Array.isArray(store.transfers)) store.transfers = [];
      store.transfers.unshift(createdTransfer);
      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.status(201).json({
        transfer: createdTransfer,
        fromAccount: store.accounts[fromIdx],
        toAccount: store.accounts[toIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan transaksi transfer dana.',
      });
    }
  });

  router.post('/transfers/:id/void', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin membatalkan transfer dana.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const idx = (store.transfers || []).findIndex(
        (t) =>
          t.id === req.params.id &&
          t.tenantId === tenantId &&
          t.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Transaksi transfer dana tidak ditemukan.' });
        return;
      }

      const current = store.transfers![idx];
      if (current.status === 'VOID') {
        res.status(400).json({ error: 'Transfer dana ini sudah dibatalkan sebelumnya.' });
        return;
      }

      const fromIdx = store.accounts.findIndex(
        (a) =>
          a.id === current.fromAccountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );
      const toIdx = store.accounts.findIndex(
        (a) =>
          a.id === current.toAccountId &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (fromIdx === -1 || toIdx === -1) {
        res.status(404).json({ error: 'Akun Kas & Bank terkait transfer ini tidak ditemukan.' });
        return;
      }

      const fromAccount = store.accounts[fromIdx];
      const toAccount = store.accounts[toIdx];

      if (toAccount.currentBalance < current.amount) {
        res.status(400).json({
          error: `Saldo akun tujuan (${toAccount.accountName}) tidak mencukupi untuk menarik balik dana transfer ini.`,
        });
        return;
      }

      const timestamp = nowIso();
      const voidDate = timestamp.slice(0, 10);
      const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);

      const existingTrxCodes = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => t.transactionCode);

      const revInCode = generateNextTransactionCode(existingTrxCodes, voidDate);
      const revOutCode = generateNextTransactionCode([...existingTrxCodes, revInCode], voidDate);

      const nextFromBalance = fromAccount.currentBalance + current.totalOutAmount;
      const nextToBalance = toAccount.currentBalance - current.amount;

      store.transactions.unshift({
        id: `trx-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        accountId: fromAccount.id,
        accountCode: fromAccount.code,
        accountName: fromAccount.accountName,
        transactionCode: revInCode,
        transactionDate: voidDate,
        direction: 'IN',
        sourceType: 'ADJUSTMENT',
        referenceCode: current.code,
        description: `Pembatalan transfer keluar ${current.code}${
          current.adminFee > 0 ? ` (termasuk biaya admin Rp ${current.adminFee.toLocaleString('id-ID')})` : ''
        }${voidReason ? ` (${voidReason})` : ''}`,
        amount: current.totalOutAmount,
        balanceAfter: nextFromBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      });

      store.transactions.unshift({
        id: `trx-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        accountId: toAccount.id,
        accountCode: toAccount.code,
        accountName: toAccount.accountName,
        transactionCode: revOutCode,
        transactionDate: voidDate,
        direction: 'OUT',
        sourceType: 'ADJUSTMENT',
        referenceCode: current.code,
        description: `Pembatalan transfer masuk ${current.code}${voidReason ? ` (${voidReason})` : ''}`,
        amount: current.amount,
        balanceAfter: nextToBalance,
        createdBy: actor.name,
        createdAt: timestamp,
      });

      store.accounts[fromIdx] = {
        ...fromAccount,
        currentBalance: nextFromBalance,
        updatedAt: timestamp,
      };
      store.accounts[toIdx] = {
        ...toAccount,
        currentBalance: nextToBalance,
        updatedAt: timestamp,
      };

      const updatedTransfer: FundTransferRecord = {
        ...current,
        status: 'VOID',
        voidReason,
        voidedAt: timestamp,
        voidedBy: actor.name,
        updatedAt: timestamp,
      };
      store.transfers![idx] = updatedTransfer;
      writeFinanceStore(store);
      triggerRealtimeAccountingSync(tenantId, businessId, actor.name);

      res.json({
        transfer: updatedTransfer,
        fromAccount: store.accounts[fromIdx],
        toAccount: store.accounts[toIdx],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan transfer dana.',
      });
    }
  });

  // =========================================================================
  // REPORT TRANSAKSI (ALL LEDGER TRANSACTIONS PER ACCOUNT)
  // =========================================================================

  router.get('/report-transactions', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readFinanceStore();
      const accounts = store.accounts
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .sort((a, b) => a.code.localeCompare(b.code));
      const accountMap = new Map(accounts.map((a) => [a.id, a]));

      const receipts = (store.receipts || []).filter(
        (r) => r.tenantId === tenantId && r.businessId === businessId
      );
      const expenses = (store.expenses || []).filter(
        (e) => e.tenantId === tenantId && e.businessId === businessId
      );
      const payables = (store.payables || []).filter(
        (p) => p.tenantId === tenantId && p.businessId === businessId
      );
      const payablePayments = (store.payablePayments || []).filter(
        (pm) => pm.tenantId === tenantId && pm.businessId === businessId
      );
      const transfers = (store.transfers || []).filter(
        (t) => t.tenantId === tenantId && t.businessId === businessId
      );

      const receiptByTrxId = new Map<string, ReceiptRecord>();
      const receiptByCode = new Map<string, ReceiptRecord>();
      for (const r of receipts) {
        if (r.transactionId) receiptByTrxId.set(r.transactionId, r);
        receiptByCode.set(r.code, r);
      }

      const expenseByTrxId = new Map<string, ExpenseRecord>();
      const expenseByCode = new Map<string, ExpenseRecord>();
      for (const e of expenses) {
        if (e.transactionId) expenseByTrxId.set(e.transactionId, e);
        expenseByCode.set(e.code, e);
      }

      const payableMap = new Map(payables.map((p) => [p.id, p]));
      const paymentByTrxId = new Map<string, PayablePaymentRecord>();
      const paymentByCode = new Map<string, PayablePaymentRecord>();
      for (const pm of payablePayments) {
        if (pm.transactionId) paymentByTrxId.set(pm.transactionId, pm);
        paymentByCode.set(pm.code, pm);
      }

      const transferByTrxId = new Map<string, FundTransferRecord>();
      const transferByCode = new Map<string, FundTransferRecord>();
      for (const t of transfers) {
        if (t.outTransactionId) transferByTrxId.set(t.outTransactionId, t);
        if (t.inTransactionId) transferByTrxId.set(t.inTransactionId, t);
        if (t.feeTransactionId) transferByTrxId.set(t.feeTransactionId, t);
        transferByCode.set(t.code, t);
      }

      const SOURCE_LABELS: Record<CashBankSourceType, string> = {
        OPENING_BALANCE: 'Saldo Awal',
        RECEIPT: 'Penerimaan',
        EXPENSE: 'Pengeluaran',
        PAYABLE_PAYMENT: 'Pembayaran Utang',
        TRANSFER_IN: 'Mutasi Akun (Masuk)',
        TRANSFER_OUT: 'Mutasi Akun (Keluar)',
        ADJUSTMENT: 'Penyesuaian / Void',
      };

      const transactions = store.transactions
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .map((t) => {
          const acc = accountMap.get(t.accountId);
          const isInternalMutation =
            t.sourceType === 'TRANSFER_IN' || t.sourceType === 'TRANSFER_OUT';

          let businessUnitId = businessId;
          let businessUnitName = 'Unit Bisnis Utama';
          let category = '-';
          let counterparty = '-';
          let paymentMethod = '-';
          let documentStatus: 'POSTED' | 'VOID' | 'ACTIVE' = 'POSTED';

          const rcp = receiptByTrxId.get(t.id) || receiptByCode.get(t.referenceCode);
          const exp = expenseByTrxId.get(t.id) || expenseByCode.get(t.referenceCode);
          const pm = paymentByTrxId.get(t.id) || paymentByCode.get(t.referenceCode);
          const trf =
            transferByTrxId.get(t.id) ||
            transferByCode.get(t.referenceCode.replace(/-ADM$/, ''));

          if (t.sourceType === 'RECEIPT' && rcp) {
            businessUnitId = rcp.businessUnitId || rcp.businessId;
            businessUnitName = rcp.businessUnitName || 'Unit Bisnis Utama';
            category = rcp.category || (rcp.sourceType === 'INVOICE_PAYMENT' ? 'Pembayaran Faktur' : 'Penerimaan Lainnya');
            counterparty = rcp.payerName || rcp.customerName || '-';
            paymentMethod = rcp.paymentMethod || '-';
            documentStatus = rcp.status;
          } else if (t.sourceType === 'EXPENSE') {
            if (exp) {
              businessUnitId = exp.businessUnitId || exp.businessId;
              businessUnitName = exp.businessUnitName || 'Unit Bisnis Utama';
              category = exp.category || 'Pengeluaran';
              counterparty = exp.payeeName || '-';
              paymentMethod = exp.paymentMethod || '-';
              documentStatus = exp.status;
            } else if (trf && (t.id === trf.feeTransactionId || t.referenceCode.endsWith('-ADM'))) {
              businessUnitId = trf.businessUnitId || trf.businessId;
              businessUnitName = trf.businessUnitName || 'Unit Bisnis Utama';
              category = 'Biaya Admin Bank (Transfer)';
              counterparty = `Mutasi Akun → ${trf.toAccountName}`;
              paymentMethod = trf.transferMethod || 'Transfer Bank';
              documentStatus = trf.status;
            }
          } else if (t.sourceType === 'PAYABLE_PAYMENT' && pm) {
            const parentPayable = payableMap.get(pm.payableId);
            businessUnitId = parentPayable?.businessUnitId || pm.businessId;
            businessUnitName = parentPayable?.businessUnitName || 'Unit Bisnis Utama';
            category = parentPayable?.category || 'Pembayaran Utang';
            counterparty = parentPayable?.vendorName || '-';
            paymentMethod = pm.paymentMethod || '-';
            documentStatus = pm.status;
          } else if (isInternalMutation) {
            category = 'Mutasi Akun';
            if (trf) {
              businessUnitId = trf.businessUnitId || trf.businessId;
              businessUnitName = trf.businessUnitName || 'Unit Bisnis Utama';
              counterparty =
                t.sourceType === 'TRANSFER_OUT'
                  ? `Mutasi ke ${trf.toAccountCode} — ${trf.toAccountName}`
                  : `Mutasi dari ${trf.fromAccountCode} — ${trf.fromAccountName}`;
              paymentMethod = trf.transferMethod || 'Transfer Bank';
              documentStatus = trf.status;
            } else {
              counterparty = 'Mutasi Akun Internal';
            }
          } else if (t.sourceType === 'OPENING_BALANCE') {
            category = 'Saldo Awal';
            counterparty = acc?.accountName || t.accountName;
          } else if (t.sourceType === 'ADJUSTMENT') {
            category = 'Penyesuaian / Pembatalan';
            if (rcp) {
              businessUnitId = rcp.businessUnitId || rcp.businessId;
              businessUnitName = rcp.businessUnitName || 'Unit Bisnis Utama';
              counterparty = rcp.payerName || '-';
            } else if (exp) {
              businessUnitId = exp.businessUnitId || exp.businessId;
              businessUnitName = exp.businessUnitName || 'Unit Bisnis Utama';
              counterparty = exp.payeeName || '-';
            } else if (trf) {
              businessUnitId = trf.businessUnitId || trf.businessId;
              businessUnitName = trf.businessUnitName || 'Unit Bisnis Utama';
              counterparty = `Pembatalan Mutasi Akun (${trf.code})`;
            }
          }

          return {
            ...t,
            accountType: acc?.accountType || 'BANK',
            sourceLabel: SOURCE_LABELS[t.sourceType] || t.sourceType,
            isInternalMutation,
            businessUnitId,
            businessUnitName,
            category,
            counterparty,
            paymentMethod,
            documentStatus,
          };
        })
        .sort((a, b) => {
          const cmp = b.transactionDate.localeCompare(a.transactionDate);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        });

      res.json({
        transactions,
        accounts,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat report transaksi keuangan.',
      });
    }
  });

  return router;
}
