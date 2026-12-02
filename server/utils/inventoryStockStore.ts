import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_BUSINESS_ID, DEFAULT_TENANT_ID } from './authContext';
import { getCachedPgStore, hydratePgStore, persistPgStore } from './pgStoreSync';

export type StockAdjustmentType = 'INCREASE' | 'DECREASE' | 'SET';
export type StockAdjustmentReason =
  | 'SELISIH_OPNAME'
  | 'RUSAK_EXPIRED'
  | 'HILANG_SUSUT'
  | 'PEMAKAIAN_INTERNAL'
  | 'TEMUAN_LEBIH'
  | 'SALDO_AWAL'
  | 'LAINNYA';
export type StockAdjustmentStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';

export interface StockBalanceRecord {
  id: string;
  tenantId: string;
  businessId: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  sku: string;
  qty: number;
  updatedAt: string;
}

export interface StockAdjustmentItemRecord {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  productType: 'PHYSICAL' | 'SERVICE' | 'INVENTORY_INTERNAL';
  unit: string;
  systemQty: number;
  actualQty: number;
  deltaQty: number;
  unitCost: number;
  valueImpact: number;
  itemNotes: string;
}

export interface StockAdjustmentRecord {
  id: string;
  tenantId: string;
  businessId: string;
  adjustmentNo: string;
  adjustmentDate: string;
  warehouseId: string;
  warehouseName: string;
  adjustmentType: StockAdjustmentType;
  reasonCategory: StockAdjustmentReason;
  notes: string;
  status: StockAdjustmentStatus;
  items: StockAdjustmentItemRecord[];
  totalDeltaQty: number;
  totalValueImpact: number;
  createdBy: string;
  postedBy?: string;
  postedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovementRecord {
  id: string;
  tenantId: string;
  businessId: string;
  date: string;
  refNo: string;
  sourceType: 'RECEIPT' | 'ISSUE' | 'TRANSFER' | 'ADJUSTMENT' | 'OPNAME';
  type: 'IN' | 'OUT';
  warehouseId: string;
  warehouse: string;
  productId: string;
  sku: string;
  productName: string;
  qty: number;
  balanceAfter: number;
  notes: string;
  createdBy: string;
}

export type StockReceiptSourceCategory =
  | 'PEMBELIAN_SUPPLIER'
  | 'RETUR_PELANGGAN'
  | 'PRODUKSI_INTERNAL'
  | 'HIBAH_MASUK'
  | 'LAINNYA';

export type StockIssueCategory =
  | 'PENGIRIMAN_PENJUALAN'
  | 'PEMAKAIAN_PROYEK_EVENT'
  | 'PEMAKAIAN_INTERNAL'
  | 'RETUR_SUPPLIER'
  | 'SAMPEL_PROMOSI'
  | 'LAINNYA';

export type StockDocStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';
export type StockTransferStatus = 'DRAFT' | 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED';

export interface StockReceiptItemRecord {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  productType: 'PHYSICAL' | 'SERVICE' | 'INVENTORY_INTERNAL';
  unit: string;
  qty: number;
  unitCost: number;
  subtotal: number;
  itemNotes: string;
}

export interface StockReceiptRecord {
  id: string;
  tenantId: string;
  businessId: string;
  receiptNo: string;
  receiptDate: string;
  warehouseId: string;
  warehouseName: string;
  sourceCategory: StockReceiptSourceCategory;
  supplierName: string;
  referenceDoc: string;
  notes: string;
  status: StockDocStatus;
  items: StockReceiptItemRecord[];
  totalQty: number;
  totalValue: number;
  createdBy: string;
  postedBy?: string;
  postedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockIssueItemRecord {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  productType: 'PHYSICAL' | 'SERVICE' | 'INVENTORY_INTERNAL';
  unit: string;
  availableBefore: number;
  qty: number;
  unitCost: number;
  subtotal: number;
  itemNotes: string;
}

export interface StockIssueRecord {
  id: string;
  tenantId: string;
  businessId: string;
  issueNo: string;
  issueDate: string;
  warehouseId: string;
  warehouseName: string;
  issueCategory: StockIssueCategory;
  recipientName: string;
  referenceDoc: string;
  notes: string;
  status: StockDocStatus;
  items: StockIssueItemRecord[];
  totalQty: number;
  totalValue: number;
  createdBy: string;
  postedBy?: string;
  postedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockTransferItemRecord {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  productType: 'PHYSICAL' | 'SERVICE' | 'INVENTORY_INTERNAL';
  unit: string;
  sourceAvailableBefore: number;
  qty: number;
  unitCost: number;
  subtotal: number;
  itemNotes: string;
}

export interface StockTransferRecord {
  id: string;
  tenantId: string;
  businessId: string;
  transferNo: string;
  transferDate: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  picName: string;
  notes: string;
  status: StockTransferStatus;
  items: StockTransferItemRecord[];
  totalQty: number;
  totalValue: number;
  createdBy: string;
  dispatchedBy?: string;
  dispatchedAt?: string;
  completedBy?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryStoreData {
  balances: StockBalanceRecord[];
  adjustments: StockAdjustmentRecord[];
  movements: InventoryMovementRecord[];
  receipts: StockReceiptRecord[];
  issues: StockIssueRecord[];
  transfers: StockTransferRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const INVENTORY_STORAGE_FILE = path.join(STORAGE_DIR, 'inventory.json');

const DEFAULT_WAREHOUSE_ID = 'w1000001-1111-4111-8111-111111111001';
const DEFAULT_WAREHOUSE_NAME = 'Gudang Utama Logistik & Dekorasi Jakarta';

const DEFAULT_MOVEMENTS: InventoryMovementRecord[] = [
  {
    id: 'mov-seed-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    date: '2026-11-27 10:30',
    refNo: 'REC-2026-001',
    sourceType: 'RECEIPT',
    type: 'IN',
    warehouseId: DEFAULT_WAREHOUSE_ID,
    warehouse: DEFAULT_WAREHOUSE_NAME,
    productId: 'prd-01',
    sku: 'PRD-ELC-001',
    productName: 'Sound System Wireless Portable 15"',
    qty: 25,
    balanceAfter: 25,
    notes: 'Saldo awal persediaan & penerimaan dari supplier utama',
    createdBy: 'Sistem ERP',
  },
];

const DEFAULT_BALANCES: StockBalanceRecord[] = [
  {
    id: 'bal-seed-01',
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
    warehouseId: DEFAULT_WAREHOUSE_ID,
    warehouseName: DEFAULT_WAREHOUSE_NAME,
    productId: 'prd-01',
    sku: 'PRD-ELC-001',
    qty: 25,
    updatedAt: '2026-11-27T10:30:00.000Z',
  },
];

let memoryInventoryStore: InventoryStoreData | null = null;

function normalizeInventoryStoreData(parsed?: Partial<InventoryStoreData> | null): InventoryStoreData {
  return {
    balances: Array.isArray(parsed?.balances) ? parsed.balances : [],
    adjustments: Array.isArray(parsed?.adjustments) ? parsed.adjustments : [],
    movements: Array.isArray(parsed?.movements) ? parsed.movements : [],
    receipts: Array.isArray(parsed?.receipts) ? parsed.receipts : [],
    issues: Array.isArray(parsed?.issues) ? parsed.issues : [],
    transfers: Array.isArray(parsed?.transfers) ? parsed.transfers : [],
  };
}

function readInventoryLocalOrSeed(): InventoryStoreData {
  try {
    if (fs.existsSync(INVENTORY_STORAGE_FILE)) {
      const raw = fs.readFileSync(INVENTORY_STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<InventoryStoreData>;
      return normalizeInventoryStoreData(parsed);
    }
  } catch {
    // fallback to default seed
  }

  const seeded: InventoryStoreData = {
    balances: DEFAULT_BALANCES.map((b) => ({ ...b })),
    adjustments: [],
    movements: DEFAULT_MOVEMENTS.map((m) => ({ ...m })),
    receipts: [],
    issues: [],
    transfers: [],
  };
  try {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(INVENTORY_STORAGE_FILE, JSON.stringify(seeded, null, 2), 'utf-8');
  } catch {
    // ignore
  }
  return seeded;
}

export async function hydrateInventoryStore(): Promise<void> {
  const data = await hydratePgStore<InventoryStoreData>(
    'inventory',
    readInventoryLocalOrSeed,
    (next) => {
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(INVENTORY_STORAGE_FILE, JSON.stringify(next, null, 2), 'utf-8');
    }
  );
  memoryInventoryStore = normalizeInventoryStoreData(data);
}

export function readInventoryStore(): InventoryStoreData {
  const cached = getCachedPgStore<Partial<InventoryStoreData>>('inventory');
  if (cached && (Array.isArray(cached.balances) || Array.isArray(cached.movements))) {
    memoryInventoryStore = normalizeInventoryStoreData(cached);
    return memoryInventoryStore;
  }
  if (memoryInventoryStore) return memoryInventoryStore;
  memoryInventoryStore = readInventoryLocalOrSeed();
  return memoryInventoryStore;
}

export function writeInventoryStore(next: InventoryStoreData): void {
  memoryInventoryStore = next;
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(INVENTORY_STORAGE_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore fs error
  }
  void persistPgStore('inventory', next);
}

export function getBaselineDefaultStock(sku: string, productType?: string): number {
  if (productType === 'SERVICE') return 0;
  return sku.toUpperCase().includes('ELC') ? 25 : 8;
}

export function getProductTotalStockMap(
  tenantId: string,
  businessId: string
): Map<string, number> {
  const store = readInventoryStore();
  const bySku = new Map<string, number>();

  for (const bal of store.balances) {
    if (tenantId && bal.tenantId !== tenantId) continue;
    if (businessId && bal.businessId !== businessId) continue;
    const skuKey = bal.sku.trim().toUpperCase();
    bySku.set(skuKey, (bySku.get(skuKey) || 0) + (Number(bal.qty) || 0));
  }

  return bySku;
}

export function getWarehouseSkuStock(
  tenantId: string,
  businessId: string,
  warehouseId: string,
  sku: string,
  productType?: string
): number {
  if (productType === 'SERVICE') return 0;
  const store = readInventoryStore();
  const skuKey = sku.trim().toUpperCase();
  const match = store.balances.find(
    (b) =>
      b.tenantId === tenantId &&
      b.businessId === businessId &&
      b.warehouseId === warehouseId &&
      b.sku.trim().toUpperCase() === skuKey
  );
  if (match) return Number(match.qty) || 0;

  // If this SKU has balances in other warehouses, default this warehouse to 0;
  // otherwise use baseline default only for the primary warehouse so total stock matches baseline.
  const anyWarehouseMatch = store.balances.some(
    (b) => b.tenantId === tenantId && b.businessId === businessId && b.sku.trim().toUpperCase() === skuKey
  );
  if (anyWarehouseMatch) return 0;

  const tenantBalancesForWh = store.balances.some(
    (b) => b.tenantId === tenantId && b.businessId === businessId && b.warehouseId === warehouseId
  );
  if (warehouseId === DEFAULT_WAREHOUSE_ID || !tenantBalancesForWh) {
    return getBaselineDefaultStock(sku, productType);
  }
  return 0;
}

export function setWarehouseSkuStock(params: {
  tenantId: string;
  businessId: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  sku: string;
  newQty: number;
}): StockBalanceRecord {
  const store = readInventoryStore();
  const skuKey = params.sku.trim().toUpperCase();
  const now = new Date().toISOString();
  const idx = store.balances.findIndex(
    (b) =>
      b.tenantId === params.tenantId &&
      b.businessId === params.businessId &&
      b.warehouseId === params.warehouseId &&
      b.sku.trim().toUpperCase() === skuKey
  );

  if (idx >= 0) {
    store.balances[idx] = {
      ...store.balances[idx],
      warehouseName: params.warehouseName,
      productId: params.productId,
      qty: params.newQty,
      updatedAt: now,
    };
    writeInventoryStore(store);
    return store.balances[idx];
  }

  const created: StockBalanceRecord = {
    id: crypto.randomUUID(),
    tenantId: params.tenantId,
    businessId: params.businessId,
    warehouseId: params.warehouseId,
    warehouseName: params.warehouseName,
    productId: params.productId,
    sku: params.sku.trim(),
    qty: params.newQty,
    updatedAt: now,
  };
  store.balances.push(created);
  writeInventoryStore(store);
  return created;
}
