import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveActorContext } from '../utils/authContext';
import { syncAccountingForTenant } from '../utils/accountingEngine';
import { getBusinessIdentity, resolveTenantScope } from './businessIdentity';
import { getCachedPgStore, hydratePgStore, persistPgStore } from '../utils/pgStoreSync';
import {
  generateNextPrefixedCode,
  generateNextTransactionCode,
  readFinanceStore,
  writeFinanceStore,
  type CashBankTransactionRecord,
  type PayablePaymentRecord,
  type PayableRecord,
  type PayableStatus,
} from './finance';

export type PurchaseRequisitionStatus =
  | 'DRAFT'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'CONVERTED'
  | 'REJECTED'
  | 'CANCELLED';

export type PurchaseRequisitionPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface PurchaseRequisitionItem {
  id: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  itemType: 'PHYSICAL' | 'SERVICE';
  description?: string;
  quantity: number;
  unit: string;
  estimatedUnitPrice: number;
  estimatedSubtotal: number;
  notes?: string;
  sortOrder: number;
}

export interface PurchaseRequisitionRecord {
  id: string;
  tenantId: string;
  businessId: string;
  requisitionNumber: string;
  requestDate: string;
  neededDate: string;
  requesterId?: string;
  requesterName: string;
  departmentName?: string;
  warehouseId?: string;
  warehouseName?: string;
  suggestedSupplierId?: string;
  suggestedSupplierName?: string;
  purposeTitle: string;
  priority: PurchaseRequisitionPriority;
  status: PurchaseRequisitionStatus;
  items: PurchaseRequisitionItem[];
  estimatedTotal: number;
  notes?: string;
  convertedToPoId?: string;
  convertedToPoCode?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'ORDERED'
  | 'PARTIAL_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export interface PurchaseOrderItem {
  id: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  itemType: 'PHYSICAL' | 'SERVICE';
  description?: string;
  quantity: number;
  receivedQty: number;
  unit: string;
  unitPrice: number;
  discountAmount: number;
  subtotal: number;
  sortOrder: number;
}

export interface PurchaseOrderRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  requisitionId?: string;
  requisitionCode?: string;
  orderDate: string;
  expectedDeliveryDate: string;
  supplierId: string;
  supplierCode?: string;
  supplierName: string;
  supplierContactName?: string;
  supplierPhone?: string;
  warehouseId?: string;
  warehouseName?: string;
  buyerName: string;
  paymentTerms: string;
  items: PurchaseOrderItem[];
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  shippingCost: number;
  grandTotal: number;
  status: PurchaseOrderStatus;
  receiptCode?: string;
  receiptCodes?: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type GoodsReceiptStatus = 'INSPECTING' | 'RECEIVED' | 'CANCELLED';
export type GoodsCondition = 'BAIK' | 'RUSAK' | 'KURANG';

export interface GoodsReceiptItem {
  id: string;
  poItemId: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  unit: string;
  orderedQty: number;
  previouslyReceivedQty: number;
  receivedNowQty: number;
  condition: GoodsCondition;
  notes?: string;
}

export interface GoodsReceiptRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  purchaseOrderId: string;
  purchaseOrderCode: string;
  requisitionCode?: string;
  receiptDate: string;
  supplierId: string;
  supplierName: string;
  warehouseId: string;
  warehouseName: string;
  deliveryNoteNumber: string;
  courierName: string;
  receiverName: string;
  status: GoodsReceiptStatus;
  items: GoodsReceiptItem[];
  billedId?: string;
  billedCode?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type VendorBillStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'VOID';

export interface VendorBillItem {
  id: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  sortOrder: number;
}

export interface VendorBillRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // BILLYYYYMM00001
  goodsReceiptId: string;
  goodsReceiptCode: string;
  purchaseOrderId: string;
  purchaseOrderCode: string;
  billDate: string;
  dueDate: string;
  supplierId: string;
  supplierCode?: string;
  supplierName: string;
  vendorInvoiceNumber: string;
  category: string;
  items: VendorBillItem[];
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  shippingCost: number;
  grandTotal: number;
  paidAmount: number;
  status: VendorBillStatus;
  payableId: string;
  payableCode: string; // UTGYYYYMM00001
  notes?: string;
  voidReason?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface PurchasingStoreData {
  requisitions: PurchaseRequisitionRecord[];
  orders: PurchaseOrderRecord[];
  receipts: GoodsReceiptRecord[];
  bills: VendorBillRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const PURCHASING_FILE = path.join(STORAGE_DIR, 'purchasing.json');

const nowIso = () => new Date().toISOString();

function buildDefaultPurchasingStore(): PurchasingStoreData {
  const DEFAULT_TENANT = '11111111-1111-4111-8111-111111111111';
  const DEFAULT_BUSINESS = '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f';

  const pr1Id = 'pr-seed-001';
  const pr2Id = 'pr-seed-002';
  const po1Id = 'po-seed-001';
  const gr1Id = 'gr-seed-001';

  const requisitions: PurchaseRequisitionRecord[] = [
    {
      id: pr1Id,
      tenantId: DEFAULT_TENANT,
      businessId: DEFAULT_BUSINESS,
      requisitionNumber: 'PR20261100001',
      requestDate: '2026-11-18',
      neededDate: '2026-11-24',
      requesterName: 'Raka Pratama',
      departmentName: 'Operasional & Event',
      warehouseId: 'w1000001-1111-4111-8111-111111111001',
      warehouseName: 'Gudang Utama Logistik & Dekorasi Jakarta',
      suggestedSupplierId: 'sup-01',
      suggestedSupplierName: 'CV Sound & Lighting Pro',
      purposeTitle: 'Pengadaan Paket Sound & Lighting Wedding Ballroom',
      priority: 'HIGH',
      status: 'CONVERTED',
      items: [
        {
          id: 'pri-seed-01',
          productCode: 'PRD-AUD-01',
          itemName: 'Paket Moving Head Beam 230W + Flightcase',
          itemType: 'PHYSICAL',
          quantity: 4,
          unit: 'SET',
          estimatedUnitPrice: 4500000,
          estimatedSubtotal: 18000000,
          notes: 'Include clamp rigging',
          sortOrder: 1,
        },
        {
          id: 'pri-seed-02',
          productCode: 'PRD-AUD-02',
          itemName: 'Wireless Microphone Handheld Dual Channel',
          itemType: 'PHYSICAL',
          quantity: 6,
          unit: 'UNIT',
          estimatedUnitPrice: 1750000,
          estimatedSubtotal: 10500000,
          sortOrder: 2,
        },
      ],
      estimatedTotal: 28500000,
      notes: 'Kebutuhan penambahan stok perlengkapan audio visual bulan November.',
      convertedToPoId: po1Id,
      convertedToPoCode: 'PO20261100001',
      createdBy: 'Iklas Padli',
      createdAt: '2026-11-18T09:00:00.000Z',
      updatedAt: '2026-11-19T10:30:00.000Z',
    },
    {
      id: pr2Id,
      tenantId: DEFAULT_TENANT,
      businessId: DEFAULT_BUSINESS,
      requisitionNumber: 'PR20261100002',
      requestDate: '2026-11-22',
      neededDate: '2026-11-28',
      requesterName: 'Nadia Kusuma',
      departmentName: 'Dekorasi & Florist',
      warehouseId: 'w1000001-1111-4111-8111-111111111001',
      warehouseName: 'Gudang Utama Logistik & Dekorasi Jakarta',
      suggestedSupplierId: 'sup-02',
      suggestedSupplierName: 'Floral Garden Florist',
      purposeTitle: 'Stok Bunga Artificial & Standing Flower Garden',
      priority: 'NORMAL',
      status: 'APPROVED',
      items: [
        {
          id: 'pri-seed-03',
          productCode: 'PRD-DEC-01',
          itemName: 'Standing Flower Besi Minimalis Gold (Tinggi 120cm)',
          itemType: 'PHYSICAL',
          quantity: 12,
          unit: 'PCS',
          estimatedUnitPrice: 420000,
          estimatedSubtotal: 5040000,
          sortOrder: 1,
        },
        {
          id: 'pri-seed-04',
          productCode: 'PRD-DEC-02',
          itemName: 'Rangkaian Bunga Mawar & Hydrangea Premium',
          itemType: 'PHYSICAL',
          quantity: 20,
          unit: 'SET',
          estimatedUnitPrice: 350000,
          estimatedSubtotal: 7000000,
          sortOrder: 2,
        },
      ],
      estimatedTotal: 12040000,
      notes: 'Siap dikonversi menjadi PO ke Floral Garden Florist.',
      createdBy: 'Iklas Padli',
      createdAt: '2026-11-22T08:15:00.000Z',
      updatedAt: '2026-11-22T14:20:00.000Z',
    },
    {
      id: 'pr-seed-003',
      tenantId: DEFAULT_TENANT,
      businessId: DEFAULT_BUSINESS,
      requisitionNumber: 'PR20261100003',
      requestDate: '2026-11-25',
      neededDate: '2026-12-02',
      requesterName: 'Budi Santoso',
      departmentName: 'Logistik & Produksi',
      warehouseId: 'w1000002-1111-4111-8111-111111111002',
      warehouseName: 'Gudang Transit & Display Bandung',
      suggestedSupplierId: 'sup-05',
      suggestedSupplierName: 'Prima Printing & Digital',
      purposeTitle: 'Cetak Backdrop Vinyl & Welcome Gate Event Desember',
      priority: 'URGENT',
      status: 'WAITING_APPROVAL',
      items: [
        {
          id: 'pri-seed-05',
          productCode: 'PRD-PRT-01',
          itemName: 'Backdrop Printing Flexy Korea Matte 6x4m',
          itemType: 'PHYSICAL',
          quantity: 5,
          unit: 'PCS',
          estimatedUnitPrice: 950000,
          estimatedSubtotal: 4750000,
          sortOrder: 1,
        },
      ],
      estimatedTotal: 4750000,
      notes: 'Menunggu persetujuan Finance/Procurement Manager.',
      createdBy: 'Iklas Padli',
      createdAt: '2026-11-25T11:00:00.000Z',
      updatedAt: '2026-11-25T11:00:00.000Z',
    },
  ];

  const orders: PurchaseOrderRecord[] = [
    {
      id: po1Id,
      tenantId: DEFAULT_TENANT,
      businessId: DEFAULT_BUSINESS,
      code: 'PO20261100001',
      requisitionId: pr1Id,
      requisitionCode: 'PR20261100001',
      orderDate: '2026-11-19',
      expectedDeliveryDate: '2026-11-24',
      supplierId: 'sup-01',
      supplierCode: 'SUP-001',
      supplierName: 'CV Sound & Lighting Pro',
      supplierContactName: 'Hendra Wijaya',
      supplierPhone: '0811223344',
      warehouseId: 'w1000001-1111-4111-8111-111111111001',
      warehouseName: 'Gudang Utama Logistik & Dekorasi Jakarta',
      buyerName: 'Iklas Padli',
      paymentTerms: 'NET 14',
      items: [
        {
          id: 'poi-seed-01',
          productCode: 'PRD-AUD-01',
          itemName: 'Paket Moving Head Beam 230W + Flightcase',
          itemType: 'PHYSICAL',
          quantity: 4,
          receivedQty: 4,
          unit: 'SET',
          unitPrice: 4400000,
          discountAmount: 0,
          subtotal: 17600000,
          sortOrder: 1,
        },
        {
          id: 'poi-seed-02',
          productCode: 'PRD-AUD-02',
          itemName: 'Wireless Microphone Handheld Dual Channel',
          itemType: 'PHYSICAL',
          quantity: 6,
          receivedQty: 6,
          unit: 'UNIT',
          unitPrice: 1750000,
          discountAmount: 0,
          subtotal: 10500000,
          sortOrder: 2,
        },
      ],
      subtotal: 28100000,
      discountAmount: 0,
      taxRate: 11,
      taxAmount: 3091000,
      shippingCost: 250000,
      grandTotal: 31441000,
      status: 'RECEIVED',
      receiptCode: 'GR20261100001',
      receiptCodes: ['GR20261100001'],
      notes: 'Pengiriman lengkap ke Gudang Utama Jakarta.',
      createdAt: '2026-11-19T10:30:00.000Z',
      updatedAt: '2026-11-23T15:10:00.000Z',
    },
    {
      id: 'po-seed-002',
      tenantId: DEFAULT_TENANT,
      businessId: DEFAULT_BUSINESS,
      code: 'PO20261100002',
      orderDate: '2026-11-24',
      expectedDeliveryDate: '2026-11-29',
      supplierId: 'sup-04',
      supplierCode: 'SUP-004',
      supplierName: 'PT Sumber Berkah Tenda',
      supplierContactName: 'H. Ridwan',
      supplierPhone: '081377889900',
      warehouseId: 'w1000001-1111-4111-8111-111111111001',
      warehouseName: 'Gudang Utama Logistik & Dekorasi Jakarta',
      buyerName: 'Iklas Padli',
      paymentTerms: 'DP 50% / Pelunasan setelah Terima',
      items: [
        {
          id: 'poi-seed-03',
          productCode: 'PRD-TND-01',
          itemName: 'Tenda Roder Transparan Bentang 10m (Modular)',
          itemType: 'PHYSICAL',
          quantity: 2,
          receivedQty: 0,
          unit: 'SET',
          unitPrice: 12500000,
          discountAmount: 0,
          subtotal: 25000000,
          sortOrder: 1,
        },
      ],
      subtotal: 25000000,
      discountAmount: 0,
      taxRate: 11,
      taxAmount: 2750000,
      shippingCost: 500000,
      grandTotal: 28250000,
      status: 'ORDERED',
      notes: 'Siap diproses penerimaannya saat barang tiba di gudang.',
      createdAt: '2026-11-24T09:40:00.000Z',
      updatedAt: '2026-11-24T09:40:00.000Z',
    },
  ];

  const receipts: GoodsReceiptRecord[] = [
    {
      id: gr1Id,
      tenantId: DEFAULT_TENANT,
      businessId: DEFAULT_BUSINESS,
      code: 'GR20261100001',
      purchaseOrderId: po1Id,
      purchaseOrderCode: 'PO20261100001',
      requisitionCode: 'PR20261100001',
      receiptDate: '2026-11-23',
      supplierId: 'sup-01',
      supplierName: 'CV Sound & Lighting Pro',
      warehouseId: 'w1000001-1111-4111-8111-111111111001',
      warehouseName: 'Gudang Utama Logistik & Dekorasi Jakarta',
      deliveryNoteNumber: 'SJ-SLP/2026/11/089',
      courierName: 'Armada CV Sound & Lighting Pro',
      receiverName: 'Ahmad Fauzi',
      status: 'RECEIVED',
      items: [
        {
          id: 'gri-seed-01',
          poItemId: 'poi-seed-01',
          productCode: 'PRD-AUD-01',
          itemName: 'Paket Moving Head Beam 230W + Flightcase',
          unit: 'SET',
          orderedQty: 4,
          previouslyReceivedQty: 0,
          receivedNowQty: 4,
          condition: 'BAIK',
          notes: 'Unit lengkap, test nyala aman',
        },
        {
          id: 'gri-seed-02',
          poItemId: 'poi-seed-02',
          productCode: 'PRD-AUD-02',
          itemName: 'Wireless Microphone Handheld Dual Channel',
          unit: 'UNIT',
          orderedQty: 6,
          previouslyReceivedQty: 0,
          receivedNowQty: 6,
          condition: 'BAIK',
          notes: 'Garansi resmi 1 tahun terlampir',
        },
      ],
      notes: 'Barang diterima lengkap dan lolos inspeksi QC gudang.',
      createdAt: '2026-11-23T15:10:00.000Z',
      updatedAt: '2026-11-23T15:10:00.000Z',
    },
  ];

  return { requisitions, orders, receipts, bills: [] };
}

let memoryStore: PurchasingStoreData | null = null;

function readPurchasingLocalOrSeed(): PurchasingStoreData {
  try {
    if (fs.existsSync(PURCHASING_FILE)) {
      const raw = fs.readFileSync(PURCHASING_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PurchasingStoreData>;
      if (
        parsed &&
        Array.isArray(parsed.requisitions) &&
        Array.isArray(parsed.orders) &&
        Array.isArray(parsed.receipts)
      ) {
        return {
          requisitions: parsed.requisitions,
          orders: parsed.orders,
          receipts: parsed.receipts,
          bills: Array.isArray(parsed.bills) ? parsed.bills : [],
        };
      }
    }
  } catch {
    // Fallback to default seed
  }
  const seeded = buildDefaultPurchasingStore();
  try {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(PURCHASING_FILE, JSON.stringify(seeded, null, 2), 'utf-8');
  } catch {
    // ignore
  }
  return seeded;
}

export async function hydratePurchasingStore(): Promise<void> {
  const data = await hydratePgStore<PurchasingStoreData>(
    'purchasing',
    readPurchasingLocalOrSeed,
    (next) => {
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(PURCHASING_FILE, JSON.stringify(next, null, 2), 'utf-8');
    }
  );
  memoryStore = {
    requisitions: Array.isArray(data?.requisitions) ? data.requisitions : [],
    orders: Array.isArray(data?.orders) ? data.orders : [],
    receipts: Array.isArray(data?.receipts) ? data.receipts : [],
    bills: Array.isArray(data?.bills) ? data.bills : [],
  };
}

function readPurchasingStore(): PurchasingStoreData {
  const cached = getCachedPgStore<PurchasingStoreData>('purchasing');
  if (cached && Array.isArray(cached.requisitions) && Array.isArray(cached.orders)) {
    memoryStore = {
      requisitions: cached.requisitions,
      orders: cached.orders,
      receipts: Array.isArray(cached.receipts) ? cached.receipts : [],
      bills: Array.isArray(cached.bills) ? cached.bills : [],
    };
    return memoryStore;
  }
  if (memoryStore) return memoryStore;
  memoryStore = readPurchasingLocalOrSeed();
  return memoryStore;
}

function writePurchasingStore(next: PurchasingStoreData): void {
  memoryStore = next;
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(PURCHASING_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // Ignore transient fs write error
  }
  void persistPgStore('purchasing', next);
}

function generateMonthlyCode(prefix: string, dateStr: string, existingCodes: string[]): string {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : new Date().toISOString().slice(0, 10);
  const ym = cleanDate.slice(0, 7).replace('-', '');
  const codePrefix = `${prefix}${ym}`;
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (code.startsWith(codePrefix)) {
      const seqPart = Number(code.slice(codePrefix.length));
      if (Number.isFinite(seqPart) && seqPart > maxSeq) {
        maxSeq = seqPart;
      }
    }
  }
  return `${codePrefix}${String(maxSeq + 1).padStart(5, '0')}`;
}

function recalculatePoFromReceipts(store: PurchasingStoreData, poId: string): void {
  const poIdx = store.orders.findIndex((o) => o.id === poId);
  if (poIdx < 0) return;
  const po = store.orders[poIdx];
  const activeReceipts = store.receipts.filter(
    (r) => r.purchaseOrderId === poId && r.status === 'RECEIVED'
  );

  const receivedMap = new Map<string, number>();
  for (const gr of activeReceipts) {
    for (const item of gr.items) {
      const prev = receivedMap.get(item.poItemId) || 0;
      receivedMap.set(item.poItemId, prev + (Number(item.receivedNowQty) || 0));
    }
  }

  const nextItems = po.items.map((it) => ({
    ...it,
    receivedQty: Math.min(it.quantity, receivedMap.get(it.id) || 0),
  }));

  const allCompleted =
    nextItems.length > 0 && nextItems.every((it) => it.receivedQty >= it.quantity);
  const anyReceived = nextItems.some((it) => it.receivedQty > 0);

  let nextStatus: PurchaseOrderStatus = po.status;
  if (po.status !== 'CANCELLED') {
    if (allCompleted) {
      nextStatus = 'RECEIVED';
    } else if (anyReceived) {
      nextStatus = 'PARTIAL_RECEIVED';
    } else if (po.status === 'PARTIAL_RECEIVED' || po.status === 'RECEIVED') {
      nextStatus = 'ORDERED';
    }
  }

  const receiptCodes = activeReceipts.map((r) => r.code);
  store.orders[poIdx] = {
    ...po,
    items: nextItems,
    status: nextStatus,
    receiptCode: receiptCodes[receiptCodes.length - 1] || undefined,
    receiptCodes,
    updatedAt: nowIso(),
  };
}

export function createPurchasingRouter(): Router {
  const router = Router();

  router.get('/config', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const biz = getBusinessIdentity(scope.tenantId, scope.businessId);
    const canEdit = actor.role !== 'VIEWER';
    const canApprove =
      actor.role === 'SUPER_ADMIN' || actor.role === 'OWNER' || actor.role === 'ADMIN';

    res.json({
      data: {
        defaultTaxRate: 11,
        availableTaxRates: [
          { rate: 0, label: 'Non-PPN (0%)' },
          { rate: 11, label: 'PPN 11%' },
        ],
        permissions: {
          canEdit,
          canApprove,
        },
        documentHeader: {
          businessName: biz.businessName,
          commercialName: biz.commercialName || biz.displayName || biz.businessName,
          contactEmail: biz.contactEmail,
          contactPhone: biz.contactPhone,
          address: biz.headquartersAddress,
          logo: biz.logo,
          taxInfo: biz.taxInfo,
        },
      },
    });
  });

  // =====================================================================
  // 1. PERMINTAAN PEMBELIAN (Purchase Requisitions - PR)
  // =====================================================================
  router.get('/requisitions', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const store = readPurchasingStore();
    const requisitions = store.requisitions
      .filter((r) => r.tenantId === scope.tenantId && r.businessId === scope.businessId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ requisitions });
  });

  router.get('/requisitions/number/generate', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const requestDate = String(req.query.requestDate ?? new Date().toISOString().slice(0, 10));
    const store = readPurchasingStore();
    const existing = store.requisitions
      .filter((r) => r.tenantId === scope.tenantId && r.businessId === scope.businessId)
      .map((r) => r.requisitionNumber);

    res.json({ code: generateMonthlyCode('PR', requestDate, existing) });
  });

  router.post('/requisitions', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const requestDate = String(body.requestDate ?? new Date().toISOString().slice(0, 10)).trim();
    const neededDate = String(body.neededDate ?? requestDate).trim();
    const requesterName = String(body.requesterName ?? '').trim();
    const purposeTitle = String(body.purposeTitle ?? '').trim();
    const submitForApproval = Boolean(body.submitForApproval);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    const errors: Record<string, string> = {};
    if (!requesterName) errors.requesterName = 'Nama pemohon wajib diisi.';
    if (!purposeTitle) errors.purposeTitle = 'Judul / keperluan pengadaan wajib diisi.';
    if (rawItems.length === 0) errors.items = 'Minimal 1 item barang/jasa wajib ditambahkan.';

    if (Object.keys(errors).length > 0) {
      res.status(400).json({ error: 'Periksa kembali form permintaan pembelian.', errors });
      return;
    }

    const normalizedItems: PurchaseRequisitionItem[] = rawItems.map((it: any, idx: number) => {
      const qty = Math.max(0.01, Number(it.quantity) || 1);
      const estPrice = Math.max(0, Number(it.estimatedUnitPrice) || 0);
      return {
        id: String(it.id || crypto.randomUUID()),
        productId: it.productId ? String(it.productId) : undefined,
        productCode: it.productCode ? String(it.productCode) : undefined,
        itemName: String(it.itemName ?? 'Item Pengadaan').trim(),
        itemType: it.itemType === 'SERVICE' ? 'SERVICE' : 'PHYSICAL',
        description: it.description ? String(it.description).trim() : '',
        quantity: qty,
        unit: String(it.unit ?? 'PCS').trim() || 'PCS',
        estimatedUnitPrice: estPrice,
        estimatedSubtotal: Math.round(qty * estPrice),
        notes: it.notes ? String(it.notes).trim() : '',
        sortOrder: idx + 1,
      };
    });

    const estimatedTotal = normalizedItems.reduce((acc, it) => acc + it.estimatedSubtotal, 0);
    const store = readPurchasingStore();
    const existingCodes = store.requisitions
      .filter((r) => r.tenantId === scope.tenantId && r.businessId === scope.businessId)
      .map((r) => r.requisitionNumber);
    const requisitionNumber = generateMonthlyCode('PR', requestDate, existingCodes);
    const ts = nowIso();

    const record: PurchaseRequisitionRecord = {
      id: crypto.randomUUID(),
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      requisitionNumber,
      requestDate,
      neededDate,
      requesterId: body.requesterId ? String(body.requesterId) : undefined,
      requesterName,
      departmentName: String(body.departmentName ?? '').trim(),
      warehouseId: body.warehouseId ? String(body.warehouseId) : undefined,
      warehouseName: String(body.warehouseName ?? '').trim(),
      suggestedSupplierId: body.suggestedSupplierId ? String(body.suggestedSupplierId) : undefined,
      suggestedSupplierName: String(body.suggestedSupplierName ?? '').trim(),
      purposeTitle,
      priority: (['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(String(body.priority))
        ? String(body.priority)
        : 'NORMAL') as PurchaseRequisitionPriority,
      status: submitForApproval ? 'WAITING_APPROVAL' : 'DRAFT',
      items: normalizedItems,
      estimatedTotal,
      notes: String(body.notes ?? '').trim(),
      createdBy: actor.name,
      createdAt: ts,
      updatedAt: ts,
    };

    store.requisitions.unshift(record);
    writePurchasingStore(store);

    res.status(201).json({
      requisition: record,
      message: `Permintaan Pembelian ${record.requisitionNumber} berhasil disimpan.`,
    });
  });

  router.put('/requisitions/:id', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const store = readPurchasingStore();
    const idx = store.requisitions.findIndex(
      (r) => r.id === id && r.tenantId === scope.tenantId && r.businessId === scope.businessId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Permintaan pembelian tidak ditemukan.' });
      return;
    }

    const current = store.requisitions[idx];
    if (current.convertedToPoCode) {
      res.status(400).json({ error: 'Permintaan yang sudah dikonversi ke PO tidak dapat diubah.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : current.items;
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Minimal 1 item wajib ada.' });
      return;
    }

    const normalizedItems: PurchaseRequisitionItem[] = rawItems.map((it: any, i: number) => {
      const qty = Math.max(0.01, Number(it.quantity) || 1);
      const estPrice = Math.max(0, Number(it.estimatedUnitPrice) || 0);
      return {
        id: String(it.id || crypto.randomUUID()),
        productId: it.productId ? String(it.productId) : undefined,
        productCode: it.productCode ? String(it.productCode) : undefined,
        itemName: String(it.itemName ?? 'Item Pengadaan').trim(),
        itemType: it.itemType === 'SERVICE' ? 'SERVICE' : 'PHYSICAL',
        description: it.description ? String(it.description).trim() : '',
        quantity: qty,
        unit: String(it.unit ?? 'PCS').trim() || 'PCS',
        estimatedUnitPrice: estPrice,
        estimatedSubtotal: Math.round(qty * estPrice),
        notes: it.notes ? String(it.notes).trim() : '',
        sortOrder: i + 1,
      };
    });

    const estimatedTotal = normalizedItems.reduce((acc, it) => acc + it.estimatedSubtotal, 0);
    const submitForApproval = Boolean(body.submitForApproval);

    const updated: PurchaseRequisitionRecord = {
      ...current,
      requestDate: String(body.requestDate ?? current.requestDate).trim(),
      neededDate: String(body.neededDate ?? current.neededDate).trim(),
      requesterId: body.requesterId !== undefined ? String(body.requesterId || '') : current.requesterId,
      requesterName: String(body.requesterName ?? current.requesterName).trim(),
      departmentName: String(body.departmentName ?? current.departmentName ?? '').trim(),
      warehouseId: body.warehouseId !== undefined ? String(body.warehouseId || '') : current.warehouseId,
      warehouseName: String(body.warehouseName ?? current.warehouseName ?? '').trim(),
      suggestedSupplierId:
        body.suggestedSupplierId !== undefined
          ? String(body.suggestedSupplierId || '')
          : current.suggestedSupplierId,
      suggestedSupplierName: String(
        body.suggestedSupplierName ?? current.suggestedSupplierName ?? ''
      ).trim(),
      purposeTitle: String(body.purposeTitle ?? current.purposeTitle).trim(),
      priority: (['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(String(body.priority))
        ? String(body.priority)
        : current.priority) as PurchaseRequisitionPriority,
      status: submitForApproval
        ? 'WAITING_APPROVAL'
        : current.status === 'REJECTED'
        ? 'DRAFT'
        : current.status,
      items: normalizedItems,
      estimatedTotal,
      notes: String(body.notes ?? current.notes ?? '').trim(),
      updatedAt: nowIso(),
    };

    store.requisitions[idx] = updated;
    writePurchasingStore(store);

    res.json({
      requisition: updated,
      message: `Permintaan Pembelian ${updated.requisitionNumber} berhasil diperbarui.`,
    });
  });

  router.patch('/requisitions/:id/status', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const nextStatus = String(req.body?.status ?? '').toUpperCase() as PurchaseRequisitionStatus;
    if (
      !['DRAFT', 'WAITING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(nextStatus)
    ) {
      res.status(400).json({ error: 'Status permintaan pembelian tidak valid.' });
      return;
    }

    if (
      (nextStatus === 'APPROVED' || nextStatus === 'REJECTED') &&
      !['SUPER_ADMIN', 'OWNER', 'ADMIN'].includes(actor.role)
    ) {
      res.status(403).json({ error: 'Role Anda tidak memiliki izin menyetujui/menolak permintaan.' });
      return;
    }

    const store = readPurchasingStore();
    const idx = store.requisitions.findIndex(
      (r) => r.id === id && r.tenantId === scope.tenantId && r.businessId === scope.businessId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Permintaan pembelian tidak ditemukan.' });
      return;
    }

    store.requisitions[idx] = {
      ...store.requisitions[idx],
      status: nextStatus,
      updatedAt: nowIso(),
    };
    writePurchasingStore(store);
    res.json({ requisition: store.requisitions[idx] });
  });

  router.post('/requisitions/:id/convert-to-po', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const store = readPurchasingStore();
    const prIdx = store.requisitions.findIndex(
      (r) => r.id === id && r.tenantId === scope.tenantId && r.businessId === scope.businessId
    );
    if (prIdx < 0) {
      res.status(404).json({ error: 'Permintaan pembelian tidak ditemukan.' });
      return;
    }

    const pr = store.requisitions[prIdx];
    if (pr.convertedToPoCode) {
      res.status(400).json({ error: `Permintaan sudah dikonversi menjadi ${pr.convertedToPoCode}.` });
      return;
    }
    if (pr.status === 'REJECTED' || pr.status === 'CANCELLED') {
      res.status(400).json({ error: 'Permintaan yang ditolak/dibatalkan tidak dapat dikonversi.' });
      return;
    }

    const orderDate = new Date().toISOString().slice(0, 10);
    const existingPoCodes = store.orders
      .filter((o) => o.tenantId === scope.tenantId && o.businessId === scope.businessId)
      .map((o) => o.code);
    const poCode = generateMonthlyCode('PO', orderDate, existingPoCodes);

    const items: PurchaseOrderItem[] = pr.items.map((it, idx) => ({
      id: crypto.randomUUID(),
      productId: it.productId,
      productCode: it.productCode,
      itemName: it.itemName,
      itemType: it.itemType,
      description: it.description,
      quantity: it.quantity,
      receivedQty: 0,
      unit: it.unit,
      unitPrice: it.estimatedUnitPrice,
      discountAmount: 0,
      subtotal: it.estimatedSubtotal,
      sortOrder: idx + 1,
    }));

    const subtotal = items.reduce((sum, it) => sum + it.subtotal, 0);
    const taxRate = 11;
    const taxAmount = Math.round((subtotal * taxRate) / 100);
    const ts = nowIso();

    const po: PurchaseOrderRecord = {
      id: crypto.randomUUID(),
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      code: poCode,
      requisitionId: pr.id,
      requisitionCode: pr.requisitionNumber,
      orderDate,
      expectedDeliveryDate: pr.neededDate || orderDate,
      supplierId: pr.suggestedSupplierId || 'sup-01',
      supplierName: pr.suggestedSupplierName || 'Supplier Umum (Lengkapi di PO)',
      warehouseId: pr.warehouseId,
      warehouseName: pr.warehouseName,
      buyerName: actor.name,
      paymentTerms: 'NET 14',
      items,
      subtotal,
      discountAmount: 0,
      taxRate,
      taxAmount,
      shippingCost: 0,
      grandTotal: subtotal + taxAmount,
      status: 'ORDERED',
      notes: `Konversi dari ${pr.requisitionNumber} — ${pr.purposeTitle}`,
      createdAt: ts,
      updatedAt: ts,
    };

    store.orders.unshift(po);
    store.requisitions[prIdx] = {
      ...pr,
      status: 'CONVERTED',
      convertedToPoId: po.id,
      convertedToPoCode: po.code,
      updatedAt: ts,
    };
    writePurchasingStore(store);

    res.status(201).json({
      purchaseOrder: po,
      requisition: store.requisitions[prIdx],
    });
  });

  router.delete('/requisitions/:id', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const store = readPurchasingStore();
    const idx = store.requisitions.findIndex(
      (r) => r.id === id && r.tenantId === scope.tenantId && r.businessId === scope.businessId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Permintaan pembelian tidak ditemukan.' });
      return;
    }
    if (store.requisitions[idx].status !== 'DRAFT') {
      res.status(400).json({ error: 'Hanya permintaan berstatus Draft yang dapat dihapus.' });
      return;
    }

    store.requisitions.splice(idx, 1);
    writePurchasingStore(store);
    res.json({ ok: true });
  });

  // =====================================================================
  // 2. PESANAN PEMBELIAN (Purchase Orders - PO)
  // =====================================================================
  router.get('/orders', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const store = readPurchasingStore();
    const orders = store.orders
      .filter((o) => o.tenantId === scope.tenantId && o.businessId === scope.businessId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ orders });
  });

  router.get('/orders/number/generate', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const orderDate = String(req.query.orderDate ?? new Date().toISOString().slice(0, 10));
    const store = readPurchasingStore();
    const existing = store.orders
      .filter((o) => o.tenantId === scope.tenantId && o.businessId === scope.businessId)
      .map((o) => o.code);

    res.json({ code: generateMonthlyCode('PO', orderDate, existing) });
  });

  router.post('/orders', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderDate = String(body.orderDate ?? new Date().toISOString().slice(0, 10)).trim();
    const expectedDeliveryDate = String(body.expectedDeliveryDate ?? orderDate).trim();
    const supplierId = String(body.supplierId ?? '').trim();
    const supplierName = String(body.supplierName ?? '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!supplierId || !supplierName) {
      res.status(400).json({ error: 'Supplier wajib dipilih untuk membuat Pesanan Pembelian.' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Minimal 1 item barang/jasa wajib diisi dalam PO.' });
      return;
    }

    const normalizedItems: PurchaseOrderItem[] = rawItems.map((it: any, idx: number) => {
      const qty = Math.max(0.01, Number(it.quantity) || 1);
      const price = Math.max(0, Number(it.unitPrice) || 0);
      const disc = Math.max(0, Number(it.discountAmount) || 0);
      const lineSub = Math.max(0, Math.round(qty * price - disc));
      return {
        id: String(it.id || crypto.randomUUID()),
        productId: it.productId ? String(it.productId) : undefined,
        productCode: it.productCode ? String(it.productCode) : undefined,
        itemName: String(it.itemName ?? 'Item Pembelian').trim(),
        itemType: it.itemType === 'SERVICE' ? 'SERVICE' : 'PHYSICAL',
        description: it.description ? String(it.description).trim() : '',
        quantity: qty,
        receivedQty: 0,
        unit: String(it.unit ?? 'PCS').trim() || 'PCS',
        unitPrice: price,
        discountAmount: disc,
        subtotal: lineSub,
        sortOrder: idx + 1,
      };
    });

    const subtotal = normalizedItems.reduce((acc, it) => acc + it.subtotal, 0);
    const discountAmount = Math.max(0, Number(body.discountAmount) || 0);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const taxRate = Math.max(0, Number(body.taxRate ?? 11));
    const taxAmount = Math.round((taxableBase * taxRate) / 100);
    const shippingCost = Math.max(0, Number(body.shippingCost) || 0);
    const grandTotal = taxableBase + taxAmount + shippingCost;

    const store = readPurchasingStore();
    const existingCodes = store.orders
      .filter((o) => o.tenantId === scope.tenantId && o.businessId === scope.businessId)
      .map((o) => o.code);
    const poCode = generateMonthlyCode('PO', orderDate, existingCodes);
    const ts = nowIso();

    const requisitionId = body.requisitionId ? String(body.requisitionId) : undefined;
    const requisitionCode = body.requisitionCode ? String(body.requisitionCode) : undefined;

    const poStatus: PurchaseOrderStatus =
      String(body.status ?? 'ORDERED') === 'DRAFT' ? 'DRAFT' : 'ORDERED';

    const record: PurchaseOrderRecord = {
      id: crypto.randomUUID(),
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      code: poCode,
      requisitionId,
      requisitionCode,
      orderDate,
      expectedDeliveryDate,
      supplierId,
      supplierCode: body.supplierCode ? String(body.supplierCode) : undefined,
      supplierName,
      supplierContactName: body.supplierContactName ? String(body.supplierContactName) : undefined,
      supplierPhone: body.supplierPhone ? String(body.supplierPhone) : undefined,
      warehouseId: body.warehouseId ? String(body.warehouseId) : undefined,
      warehouseName: body.warehouseName ? String(body.warehouseName) : undefined,
      buyerName: String(body.buyerName ?? actor.name).trim() || actor.name,
      paymentTerms: String(body.paymentTerms ?? 'NET 14').trim(),
      items: normalizedItems,
      subtotal,
      discountAmount,
      taxRate,
      taxAmount,
      shippingCost,
      grandTotal,
      status: poStatus,
      notes: String(body.notes ?? '').trim(),
      createdAt: ts,
      updatedAt: ts,
    };

    store.orders.unshift(record);

    if (requisitionId) {
      const prIdx = store.requisitions.findIndex(
        (r) => r.id === requisitionId && r.tenantId === scope.tenantId
      );
      if (prIdx >= 0) {
        store.requisitions[prIdx] = {
          ...store.requisitions[prIdx],
          status: 'CONVERTED',
          convertedToPoId: record.id,
          convertedToPoCode: record.code,
          updatedAt: ts,
        };
      }
    }

    writePurchasingStore(store);

    res.status(201).json({
      order: record,
      message: `Pesanan Pembelian ${record.code} berhasil dibuat.`,
    });
  });

  router.patch('/orders/:id/status', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const nextStatus = String(req.body?.status ?? '').toUpperCase() as PurchaseOrderStatus;
    if (!['DRAFT', 'ORDERED', 'PARTIAL_RECEIVED', 'RECEIVED', 'CANCELLED'].includes(nextStatus)) {
      res.status(400).json({ error: 'Status pesanan pembelian tidak valid.' });
      return;
    }

    const store = readPurchasingStore();
    const idx = store.orders.findIndex(
      (o) => o.id === id && o.tenantId === scope.tenantId && o.businessId === scope.businessId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Pesanan pembelian tidak ditemukan.' });
      return;
    }

    store.orders[idx] = {
      ...store.orders[idx],
      status: nextStatus,
      updatedAt: nowIso(),
    };
    writePurchasingStore(store);
    res.json({ order: store.orders[idx] });
  });

  router.delete('/orders/:id', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const store = readPurchasingStore();
    const idx = store.orders.findIndex(
      (o) => o.id === id && o.tenantId === scope.tenantId && o.businessId === scope.businessId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Pesanan pembelian tidak ditemukan.' });
      return;
    }
    if (store.orders[idx].status !== 'DRAFT') {
      res.status(400).json({ error: 'Hanya PO berstatus Draft yang dapat dihapus.' });
      return;
    }

    store.orders.splice(idx, 1);
    writePurchasingStore(store);
    res.json({ ok: true });
  });

  // =====================================================================
  // 3. PENERIMAAN BARANG (Goods Receipts - GR)
  // =====================================================================
  router.get('/receipts', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const store = readPurchasingStore();
    const receipts = store.receipts
      .filter((r) => r.tenantId === scope.tenantId && r.businessId === scope.businessId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ receipts });
  });

  router.get('/receipts/number/generate', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const receiptDate = String(req.query.receiptDate ?? new Date().toISOString().slice(0, 10));
    const store = readPurchasingStore();
    const existing = store.receipts
      .filter((r) => r.tenantId === scope.tenantId && r.businessId === scope.businessId)
      .map((r) => r.code);

    res.json({ code: generateMonthlyCode('GR', receiptDate, existing) });
  });

  router.post('/receipts', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const purchaseOrderId = String(body.purchaseOrderId ?? '').trim();
    const receiptDate = String(body.receiptDate ?? new Date().toISOString().slice(0, 10)).trim();
    const warehouseId = String(body.warehouseId ?? '').trim();
    const warehouseName = String(body.warehouseName ?? '').trim();
    const receiverName = String(body.receiverName ?? actor.name).trim() || actor.name;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!purchaseOrderId) {
      res.status(400).json({ error: 'Pesanan Pembelian (PO) wajib dipilih.' });
      return;
    }
    if (!warehouseId) {
      res.status(400).json({ error: 'Gudang penerima wajib dipilih.' });
      return;
    }

    const store = readPurchasingStore();
    const po = store.orders.find(
      (o) =>
        o.id === purchaseOrderId &&
        o.tenantId === scope.tenantId &&
        o.businessId === scope.businessId
    );
    if (!po) {
      res.status(404).json({ error: 'Pesanan Pembelian (PO) tidak ditemukan.' });
      return;
    }

    const normalizedItems: GoodsReceiptItem[] = rawItems
      .map((it: any) => {
        const poItem = po.items.find((p) => p.id === it.poItemId);
        const orderedQty = poItem ? poItem.quantity : Number(it.orderedQty) || 0;
        const prevRec = poItem ? poItem.receivedQty : Number(it.previouslyReceivedQty) || 0;
        const maxRemaining = Math.max(0, orderedQty - prevRec);
        const recNow = Math.max(0, Math.min(maxRemaining, Number(it.receivedNowQty) || 0));
        return {
          id: crypto.randomUUID(),
          poItemId: String(it.poItemId || poItem?.id || ''),
          productId: poItem?.productId || (it.productId ? String(it.productId) : undefined),
          productCode: poItem?.productCode || (it.productCode ? String(it.productCode) : undefined),
          itemName: String(it.itemName ?? poItem?.itemName ?? 'Item'),
          unit: String(it.unit ?? poItem?.unit ?? 'PCS'),
          orderedQty,
          previouslyReceivedQty: prevRec,
          receivedNowQty: recNow,
          condition: (['BAIK', 'RUSAK', 'KURANG'].includes(String(it.condition))
            ? String(it.condition)
            : 'BAIK') as GoodsCondition,
          notes: String(it.notes ?? '').trim(),
        };
      })
      .filter((it) => it.receivedNowQty > 0);

    if (normalizedItems.length === 0) {
      res.status(400).json({ error: 'Minimal 1 item harus memiliki Qty Diterima > 0.' });
      return;
    }

    const existingCodes = store.receipts
      .filter((r) => r.tenantId === scope.tenantId && r.businessId === scope.businessId)
      .map((r) => r.code);
    const grCode = generateMonthlyCode('GR', receiptDate, existingCodes);
    const ts = nowIso();

    const status: GoodsReceiptStatus =
      String(body.status ?? 'RECEIVED').toUpperCase() === 'INSPECTING'
        ? 'INSPECTING'
        : 'RECEIVED';

    const record: GoodsReceiptRecord = {
      id: crypto.randomUUID(),
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      code: grCode,
      purchaseOrderId: po.id,
      purchaseOrderCode: po.code,
      requisitionCode: po.requisitionCode,
      receiptDate,
      supplierId: po.supplierId,
      supplierName: po.supplierName,
      warehouseId,
      warehouseName: warehouseName || po.warehouseName || 'Gudang Utama',
      deliveryNoteNumber: String(body.deliveryNoteNumber ?? '').trim(),
      courierName: String(body.courierName ?? '').trim(),
      receiverName,
      status,
      items: normalizedItems,
      notes: String(body.notes ?? '').trim(),
      createdAt: ts,
      updatedAt: ts,
    };

    store.receipts.unshift(record);
    recalculatePoFromReceipts(store, po.id);
    writePurchasingStore(store);

    res.status(201).json({
      receipt: record,
      message: `Bukti Penerimaan ${record.code} berhasil disimpan.`,
    });
  });

  router.patch('/receipts/:id/status', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const nextStatus = String(req.body?.status ?? '').toUpperCase() as GoodsReceiptStatus;
    if (!['INSPECTING', 'RECEIVED', 'CANCELLED'].includes(nextStatus)) {
      res.status(400).json({ error: 'Status penerimaan tidak valid.' });
      return;
    }

    const store = readPurchasingStore();
    const idx = store.receipts.findIndex(
      (r) => r.id === id && r.tenantId === scope.tenantId && r.businessId === scope.businessId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Dokumen penerimaan tidak ditemukan.' });
      return;
    }

    store.receipts[idx] = {
      ...store.receipts[idx],
      status: nextStatus,
      updatedAt: nowIso(),
    };
    recalculatePoFromReceipts(store, store.receipts[idx].purchaseOrderId);
    writePurchasingStore(store);

    res.json({ receipt: store.receipts[idx] });
  });

  // =====================================================================
  // 4. TAGIHAN PEMBELIAN (Vendor Bills -> Otomatis Tersimpan di Utang)
  // =====================================================================
  router.get('/bills', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const store = readPurchasingStore();
    const finStore = readFinanceStore();
    const payableMap = new Map(
      (finStore.payables || [])
        .filter((p) => p.tenantId === scope.tenantId && p.businessId === scope.businessId)
        .map((p) => [p.id, p])
    );

    const bills = (store.bills || [])
      .filter((b) => b.tenantId === scope.tenantId && b.businessId === scope.businessId)
      .map((bill) => {
        const linkedPayable = bill.payableId ? payableMap.get(bill.payableId) : undefined;
        const paidAmount = (finStore.payablePayments || [])
          .filter(
            (pm) =>
              pm.payableId === bill.payableId &&
              pm.tenantId === scope.tenantId &&
              pm.businessId === scope.businessId &&
              pm.status === 'POSTED'
          )
          .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);

        let status: VendorBillStatus = bill.status;
        if (linkedPayable) {
          if (linkedPayable.status === 'VOID') status = 'VOID';
          else if (paidAmount >= bill.grandTotal) status = 'PAID';
          else if (paidAmount > 0) status = 'PARTIAL';
          else status = 'UNPAID';
        }

        const remainingAmount =
          status === 'VOID' ? 0 : Math.max(0, Number(bill.grandTotal || 0) - paidAmount);

        return {
          ...bill,
          paidAmount,
          remainingAmount,
          status,
          payableCode: linkedPayable?.code || bill.payableCode,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ bills });
  });

  router.get('/bills/number/generate', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const billDate = String(req.query.billDate ?? new Date().toISOString().slice(0, 10));
    const store = readPurchasingStore();
    const existing = (store.bills || [])
      .filter((b) => b.tenantId === scope.tenantId && b.businessId === scope.businessId)
      .map((b) => b.code);

    res.json({ code: generateMonthlyCode('BILL', billDate, existing) });
  });

  router.post('/bills', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const goodsReceiptId = String(body.goodsReceiptId ?? '').trim();
    const billDateRaw = String(body.billDate ?? '').trim();
    const billDate = /^\d{4}-\d{2}-\d{2}$/.test(billDateRaw)
      ? billDateRaw
      : nowIso().slice(0, 10);
    const dueDateRaw = String(body.dueDate ?? '').trim();
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDateRaw) ? dueDateRaw : billDate;
    const vendorInvoiceNumber = String(body.vendorInvoiceNumber ?? '').trim().slice(0, 80);
    const category = String(body.category ?? 'Utang Vendor & Supplier').trim().slice(0, 80);
    const notes = String(body.notes ?? '').trim().slice(0, 400);

    if (!goodsReceiptId) {
      res.status(400).json({ error: 'Dokumen Penerimaan Barang (GR) wajib dipilih.' });
      return;
    }

    const store = readPurchasingStore();
    const grIdx = store.receipts.findIndex(
      (r) =>
        r.id === goodsReceiptId &&
        r.tenantId === scope.tenantId &&
        r.businessId === scope.businessId
    );
    if (grIdx < 0) {
      res.status(404).json({ error: 'Dokumen Penerimaan Barang tidak ditemukan.' });
      return;
    }
    const gr = store.receipts[grIdx];
    if (gr.status !== 'RECEIVED') {
      res.status(400).json({
        error: 'Hanya Penerimaan berstatus Diterima di Gudang yang dapat dibuatkan Tagihan.',
      });
      return;
    }
    const existingActiveBill = (store.bills || []).find(
      (b) =>
        b.goodsReceiptId === gr.id &&
        b.tenantId === scope.tenantId &&
        b.businessId === scope.businessId &&
        b.status !== 'VOID'
    );
    if (existingActiveBill) {
      res.status(400).json({
        error: `Penerimaan ${gr.code} sudah memiliki tagihan aktif (${existingActiveBill.code}).`,
      });
      return;
    }

    const po = store.orders.find(
      (o) =>
        o.id === gr.purchaseOrderId &&
        o.tenantId === scope.tenantId &&
        o.businessId === scope.businessId
    );
    if (!po) {
      res.status(404).json({ error: 'Pesanan Pembelian (PO) terkait tidak ditemukan.' });
      return;
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const normalizedItems: VendorBillItem[] = rawItems
      .map((it: any, idx: number) => {
        const qty = Math.max(0, Number(it.quantity) || 0);
        const price = Math.max(0, Number(it.unitPrice) || 0);
        return {
          id: String(it.id || crypto.randomUUID()),
          productId: it.productId ? String(it.productId) : undefined,
          productCode: it.productCode ? String(it.productCode) : undefined,
          itemName: String(it.itemName ?? 'Item Tagihan').trim(),
          unit: String(it.unit ?? 'PCS').trim() || 'PCS',
          quantity: qty,
          unitPrice: price,
          subtotal: Math.round(qty * price),
          sortOrder: idx + 1,
        };
      })
      .filter((it) => it.quantity > 0);

    if (normalizedItems.length === 0) {
      res.status(400).json({ error: 'Minimal satu item dengan jumlah > 0 wajib ada di tagihan.' });
      return;
    }

    const subtotal = normalizedItems.reduce((sum, it) => sum + it.subtotal, 0);
    const discountAmount = Math.max(0, Number(body.discountAmount ?? 0) || 0);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const taxRate = Math.max(0, Number(body.taxRate ?? po.taxRate ?? 11));
    const taxAmount = Math.round((taxableBase * taxRate) / 100);
    const shippingCost = Math.max(0, Number(body.shippingCost ?? 0) || 0);
    const grandTotal = taxableBase + taxAmount + shippingCost;

    if (grandTotal <= 0) {
      res.status(400).json({ error: 'Total tagihan harus lebih besar dari 0.' });
      return;
    }

    const ts = nowIso();
    const existingBillCodes = (store.bills || [])
      .filter((b) => b.tenantId === scope.tenantId && b.businessId === scope.businessId)
      .map((b) => b.code);
    const billCode = generateMonthlyCode('BILL', billDate, existingBillCodes);

    // Otomatis simpan sebagai Utang (PayableRecord UTG...) di modul Keuangan
    const finStore = readFinanceStore();
    const existingUtgCodes = (finStore.payables || [])
      .filter((p) => p.tenantId === scope.tenantId && p.businessId === scope.businessId)
      .map((p) => p.code);
    const utgCode = generateNextPrefixedCode('UTG', existingUtgCodes, billDate);
    const payableId = `utg-${crypto.randomUUID()}`;

    const createdPayable: PayableRecord = {
      id: payableId,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      code: utgCode,
      billDate,
      dueDate,
      vendorType: 'SUPPLIER',
      vendorName: po.supplierName,
      vendorInvoiceNumber: vendorInvoiceNumber || billCode,
      category: category || 'Utang Vendor & Supplier',
      description: `Tagihan Pembelian ${billCode} (Ref: ${gr.code} / ${po.code})`,
      totalAmount: grandTotal,
      notes: notes || `Otomatis dari Pembelian -> Tagihan (${billCode})`,
      status: 'UNPAID',
      createdBy: actor.name,
      createdAt: ts,
      updatedAt: ts,
    };

    const createdBill: VendorBillRecord = {
      id: `bill-${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      code: billCode,
      goodsReceiptId: gr.id,
      goodsReceiptCode: gr.code,
      purchaseOrderId: po.id,
      purchaseOrderCode: po.code,
      billDate,
      dueDate,
      supplierId: po.supplierId,
      supplierCode: po.supplierCode,
      supplierName: po.supplierName,
      vendorInvoiceNumber: vendorInvoiceNumber || billCode,
      category: category || 'Utang Vendor & Supplier',
      items: normalizedItems,
      subtotal,
      discountAmount,
      taxRate,
      taxAmount,
      shippingCost,
      grandTotal,
      paidAmount: 0,
      status: 'UNPAID',
      payableId,
      payableCode: utgCode,
      notes,
      createdBy: actor.name,
      createdAt: ts,
      updatedAt: ts,
    };

    finStore.payables = [createdPayable, ...(finStore.payables || [])];
    writeFinanceStore(finStore);

    store.bills = [createdBill, ...(store.bills || [])];
    store.receipts[grIdx] = {
      ...gr,
      billedId: createdBill.id,
      billedCode: createdBill.code,
      updatedAt: ts,
    };
    writePurchasingStore(store);

    try {
      syncAccountingForTenant(scope.tenantId, scope.businessId, actor.name);
    } catch {
      // Non-blocking accounting sync
    }

    res.status(201).json({
      bill: { ...createdBill, remainingAmount: createdBill.grandTotal },
      payable: createdPayable,
      message: `Tagihan ${billCode} tersimpan & otomatis tercatat di Keuangan -> Utang (${utgCode}).`,
    });
  });

  router.post('/bills/:id/void', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const id = String(req.params.id || '');
    const store = readPurchasingStore();
    const bIdx = (store.bills || []).findIndex(
      (b) => b.id === id && b.tenantId === scope.tenantId && b.businessId === scope.businessId
    );
    if (bIdx < 0) {
      res.status(404).json({ error: 'Tagihan pembelian tidak ditemukan.' });
      return;
    }

    const bill = store.bills[bIdx];
    if (bill.status === 'VOID') {
      res.status(400).json({ error: 'Tagihan ini sudah dibatalkan.' });
      return;
    }

    const finStore = readFinanceStore();
    const paidAmount = (finStore.payablePayments || [])
      .filter(
        (pm) =>
          pm.payableId === bill.payableId &&
          pm.tenantId === scope.tenantId &&
          pm.businessId === scope.businessId &&
          pm.status === 'POSTED'
      )
      .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);

    if (paidAmount > 0) {
      res.status(400).json({
        error: 'Tagihan yang sudah memiliki pembayaran aktif tidak dapat dibatalkan. Batalkan pembayarannya terlebih dahulu.',
      });
      return;
    }

    const ts = nowIso();
    const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);

    const pIdx = (finStore.payables || []).findIndex(
      (p) =>
        p.id === bill.payableId &&
        p.tenantId === scope.tenantId &&
        p.businessId === scope.businessId
    );
    if (pIdx >= 0) {
      finStore.payables![pIdx] = {
        ...finStore.payables![pIdx],
        status: 'VOID',
        voidReason: voidReason || `Tagihan ${bill.code} dibatalkan`,
        voidedAt: ts,
        voidedBy: actor.name,
        updatedAt: ts,
      };
      writeFinanceStore(finStore);
    }

    store.bills[bIdx] = {
      ...bill,
      status: 'VOID',
      voidReason,
      updatedAt: ts,
    };

    const grIdx = store.receipts.findIndex(
      (r) => r.id === bill.goodsReceiptId && r.tenantId === scope.tenantId
    );
    if (grIdx >= 0 && store.receipts[grIdx].billedId === bill.id) {
      store.receipts[grIdx] = {
        ...store.receipts[grIdx],
        billedId: undefined,
        billedCode: undefined,
        updatedAt: ts,
      };
    }

    writePurchasingStore(store);

    try {
      syncAccountingForTenant(scope.tenantId, scope.businessId, actor.name);
    } catch {
      // Non-blocking accounting sync
    }

    res.json({ bill: store.bills[bIdx] });
  });

  // =====================================================================
  // 5. PEMBAYARAN SUPPLIER (Terhubung ke Utang & Kas/Bank Keuangan)
  // =====================================================================
  router.get('/supplier-payments', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const store = readPurchasingStore();
    const finStore = readFinanceStore();

    const payables = (finStore.payables || []).filter(
      (p) =>
        p.tenantId === scope.tenantId &&
        p.businessId === scope.businessId &&
        p.vendorType === 'SUPPLIER'
    );
    const payableMap = new Map(payables.map((p) => [p.id, p]));
    const billByPayableId = new Map(
      (store.bills || [])
        .filter((b) => b.tenantId === scope.tenantId && b.businessId === scope.businessId)
        .map((b) => [b.payableId, b])
    );

    const payments = (finStore.payablePayments || [])
      .filter((pm) => {
        if (pm.tenantId !== scope.tenantId || pm.businessId !== scope.businessId) return false;
        return payableMap.has(pm.payableId);
      })
      .map((pm) => {
        const payable = payableMap.get(pm.payableId);
        const bill = billByPayableId.get(pm.payableId);
        return {
          ...pm,
          supplierName: payable?.vendorName || '-',
          vendorInvoiceNumber: payable?.vendorInvoiceNumber || '-',
          billId: bill?.id,
          billCode: bill?.code,
          purchaseOrderCode: bill?.purchaseOrderCode,
          goodsReceiptCode: bill?.goodsReceiptCode,
          payableTotalAmount: payable?.totalAmount || 0,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ payments });
  });

  router.get('/supplier-payments/number/generate', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const paymentDate = String(req.query.paymentDate ?? new Date().toISOString().slice(0, 10));
    const finStore = readFinanceStore();
    const existing = (finStore.payablePayments || [])
      .filter((pm) => pm.tenantId === scope.tenantId && pm.businessId === scope.businessId)
      .map((pm) => pm.code);

    res.json({ code: generateNextPrefixedCode('BYR', existing, paymentDate) });
  });

  router.post('/supplier-payments', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const billId = String(body.billId ?? '').trim();
    let payableId = String(body.payableId ?? '').trim();
    const accountId = String(body.accountId ?? '').trim();
    const paymentMethod = String(body.paymentMethod ?? 'Transfer Bank').trim().slice(0, 60);
    const referenceNumber = String(body.referenceNumber ?? '').trim().slice(0, 80);
    const notes = String(body.notes ?? '').trim().slice(0, 400);
    const rawDate = String(body.paymentDate ?? '').trim();
    const paymentDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : nowIso().slice(0, 10);
    const amount = Math.round(Number(body.amount));

    const pStore = readPurchasingStore();
    if (!payableId && billId) {
      const foundBill = (pStore.bills || []).find(
        (b) =>
          b.id === billId &&
          b.tenantId === scope.tenantId &&
          b.businessId === scope.businessId
      );
      if (foundBill) payableId = foundBill.payableId;
    }

    if (!payableId) {
      res.status(400).json({ error: 'Tagihan / Utang Supplier wajib dipilih.' });
      return;
    }
    if (!accountId) {
      res.status(400).json({ error: 'Akun Kas & Bank sumber pembayaran wajib dipilih.' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Nominal pembayaran harus lebih besar dari 0.' });
      return;
    }

    const finStore = readFinanceStore();
    const payableIdx = (finStore.payables || []).findIndex(
      (p) =>
        p.id === payableId &&
        p.tenantId === scope.tenantId &&
        p.businessId === scope.businessId
    );
    if (payableIdx < 0) {
      res.status(404).json({ error: 'Data Utang Supplier di Keuangan tidak ditemukan.' });
      return;
    }
    const payable = finStore.payables![payableIdx];
    if (payable.status === 'VOID') {
      res.status(400).json({ error: 'Tagihan / Utang yang sudah dibatalkan tidak dapat dibayar.' });
      return;
    }

    const postedPaid = (finStore.payablePayments || [])
      .filter(
        (pm) =>
          pm.payableId === payable.id &&
          pm.tenantId === scope.tenantId &&
          pm.businessId === scope.businessId &&
          pm.status === 'POSTED'
      )
      .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);

    const remaining = Math.max(0, Number(payable.totalAmount || 0) - postedPaid);
    if (remaining <= 0) {
      res.status(400).json({ error: `Utang ${payable.code} sudah lunas sepenuhnya.` });
      return;
    }
    if (amount > remaining) {
      res.status(400).json({
        error: `Nominal melebihi sisa tagihan (Rp ${remaining.toLocaleString('id-ID')}).`,
      });
      return;
    }

    const accIdx = finStore.accounts.findIndex(
      (a) =>
        a.id === accountId &&
        a.tenantId === scope.tenantId &&
        a.businessId === scope.businessId
    );
    if (accIdx < 0) {
      res.status(404).json({ error: 'Akun Kas & Bank sumber dana tidak ditemukan.' });
      return;
    }
    const sourceAccount = finStore.accounts[accIdx];
    if (sourceAccount.status !== 'ACTIVE') {
      res.status(400).json({ error: 'Akun Kas & Bank harus berstatus Aktif.' });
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

    const ts = nowIso();
    const existingPayCodes = (finStore.payablePayments || [])
      .filter((pm) => pm.tenantId === scope.tenantId && pm.businessId === scope.businessId)
      .map((pm) => pm.code);
    const payCode = generateNextPrefixedCode('BYR', existingPayCodes, paymentDate);

    const existingTrxCodes = finStore.transactions
      .filter((t) => t.tenantId === scope.tenantId && t.businessId === scope.businessId)
      .map((t) => t.transactionCode);
    const transactionCode = generateNextTransactionCode(existingTrxCodes, paymentDate);

    const nextBalance = sourceAccount.currentBalance - amount;
    const transactionId = `trx-${crypto.randomUUID()}`;

    const newMutation: CashBankTransactionRecord = {
      id: transactionId,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      accountId: sourceAccount.id,
      accountCode: sourceAccount.code,
      accountName: sourceAccount.accountName,
      transactionCode,
      transactionDate: paymentDate,
      direction: 'OUT',
      sourceType: 'PAYABLE_PAYMENT',
      referenceCode: payCode,
      description: `Pembayaran Supplier ${payable.vendorName} — ${payable.code} (${payCode})`,
      amount,
      balanceAfter: nextBalance,
      createdBy: actor.name,
      createdAt: ts,
    };

    const createdPayment: PayablePaymentRecord = {
      id: `byr-${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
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
      createdAt: ts,
    };

    const nextPaidTotal = postedPaid + amount;
    const nextPayableStatus: PayableStatus =
      nextPaidTotal >= payable.totalAmount ? 'PAID' : 'PARTIAL';

    finStore.accounts[accIdx] = {
      ...sourceAccount,
      currentBalance: nextBalance,
      updatedAt: ts,
    };
    finStore.transactions.unshift(newMutation);
    finStore.payablePayments = [createdPayment, ...(finStore.payablePayments || [])];
    finStore.payables![payableIdx] = {
      ...payable,
      status: nextPayableStatus,
      updatedAt: ts,
    };
    writeFinanceStore(finStore);

    // Sinkronkan status Tagihan Pembelian jika ada
    const billIdx = (pStore.bills || []).findIndex(
      (b) => b.payableId === payable.id && b.tenantId === scope.tenantId
    );
    if (billIdx >= 0) {
      const targetBill = pStore.bills[billIdx];
      pStore.bills[billIdx] = {
        ...targetBill,
        paidAmount: nextPaidTotal,
        status: nextPaidTotal >= targetBill.grandTotal ? 'PAID' : 'PARTIAL',
        updatedAt: ts,
      };
      writePurchasingStore(pStore);
    }

    try {
      syncAccountingForTenant(scope.tenantId, scope.businessId, actor.name);
    } catch {
      // Non-blocking accounting sync
    }

    res.status(201).json({
      payment: createdPayment,
      payable: finStore.payables![payableIdx],
      message: `Pembayaran ${payCode} sebesar Rp ${amount.toLocaleString('id-ID')} berhasil dicatat.`,
    });
  });

  router.post('/supplier-payments/:paymentId/void', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    if (actor.role === 'VIEWER') {
      res.status(403).json({ error: 'Mode Viewer hanya dapat melihat data.' });
      return;
    }
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const paymentId = String(req.params.paymentId || '');
    const finStore = readFinanceStore();
    const pmIdx = (finStore.payablePayments || []).findIndex(
      (pm) =>
        pm.id === paymentId &&
        pm.tenantId === scope.tenantId &&
        pm.businessId === scope.businessId
    );
    if (pmIdx < 0) {
      res.status(404).json({ error: 'Riwayat pembayaran supplier tidak ditemukan.' });
      return;
    }

    const currentPm = finStore.payablePayments![pmIdx];
    if (currentPm.status === 'VOID') {
      res.status(400).json({ error: 'Pembayaran supplier ini sudah dibatalkan.' });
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

    const accIdx = finStore.accounts.findIndex(
      (a) =>
        a.id === currentPm.accountId &&
        a.tenantId === scope.tenantId &&
        a.businessId === scope.businessId
    );
    if (accIdx < 0) {
      res.status(404).json({ error: 'Akun Kas & Bank terkait tidak ditemukan.' });
      return;
    }

    const targetAccount = finStore.accounts[accIdx];
    const ts = nowIso();
    const voidDate = ts.slice(0, 10);
    const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);
    const nextBalance = targetAccount.currentBalance + currentPm.amount;

    const existingTrxCodes = finStore.transactions
      .filter((t) => t.tenantId === scope.tenantId && t.businessId === scope.businessId)
      .map((t) => t.transactionCode);
    const reversalTrxCode = generateNextTransactionCode(existingTrxCodes, voidDate);

    finStore.transactions.unshift({
      id: `trx-${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      accountId: targetAccount.id,
      accountCode: targetAccount.code,
      accountName: targetAccount.accountName,
      transactionCode: reversalTrxCode,
      transactionDate: voidDate,
      direction: 'IN',
      sourceType: 'ADJUSTMENT',
      referenceCode: currentPm.code,
      description: `Pembatalan pembayaran supplier ${currentPm.code} (${currentPm.payableCode})${
        voidReason ? ` (${voidReason})` : ''
      }`,
      amount: currentPm.amount,
      balanceAfter: nextBalance,
      createdBy: actor.name,
      createdAt: ts,
    });

    finStore.accounts[accIdx] = {
      ...targetAccount,
      currentBalance: nextBalance,
      updatedAt: ts,
    };

    const updatedPm: PayablePaymentRecord = {
      ...currentPm,
      status: 'VOID',
      voidReason,
      voidedAt: ts,
      voidedBy: actor.name,
    };
    finStore.payablePayments![pmIdx] = updatedPm;

    const pIdx = (finStore.payables || []).findIndex(
      (p) =>
        p.id === currentPm.payableId &&
        p.tenantId === scope.tenantId &&
        p.businessId === scope.businessId
    );
    let remainingPosted = 0;
    if (pIdx >= 0 && finStore.payables![pIdx].status !== 'VOID') {
      remainingPosted = (finStore.payablePayments || [])
        .filter(
          (pm) =>
            pm.payableId === currentPm.payableId &&
            pm.tenantId === scope.tenantId &&
            pm.businessId === scope.businessId &&
            pm.status === 'POSTED'
        )
        .reduce((sum, pm) => sum + Number(pm.amount || 0), 0);
      const payable = finStore.payables![pIdx];
      finStore.payables![pIdx] = {
        ...payable,
        status:
          remainingPosted >= payable.totalAmount
            ? 'PAID'
            : remainingPosted > 0
            ? 'PARTIAL'
            : 'UNPAID',
        updatedAt: ts,
      };
    }
    writeFinanceStore(finStore);

    const pStore = readPurchasingStore();
    const bIdx = (pStore.bills || []).findIndex(
      (b) => b.payableId === currentPm.payableId && b.tenantId === scope.tenantId
    );
    if (bIdx >= 0 && pStore.bills[bIdx].status !== 'VOID') {
      const targetBill = pStore.bills[bIdx];
      pStore.bills[bIdx] = {
        ...targetBill,
        paidAmount: remainingPosted,
        status:
          remainingPosted >= targetBill.grandTotal
            ? 'PAID'
            : remainingPosted > 0
            ? 'PARTIAL'
            : 'UNPAID',
        updatedAt: ts,
      };
      writePurchasingStore(pStore);
    }

    try {
      syncAccountingForTenant(scope.tenantId, scope.businessId, actor.name);
    } catch {
      // Non-blocking accounting sync
    }

    res.json({ payment: updatedPm });
  });

  return router;
}
