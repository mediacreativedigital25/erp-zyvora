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
import { getCachedPgStore, hydratePgStore, persistPgStore } from '../utils/pgStoreSync';
import { resolveCustomerTypeSync } from './customers';
import { listProductsForScope } from './products';
import type {
  QuotationItemInput,
  QuotationPaymentTerm,
  QuotationRecord,
} from '../../src/components/sales/types/quotation.types';

export type SalesOrderStatus =
  | 'PROCESSING'
  | 'READY_TO_SHIP'
  | 'COMPLETED'
  | 'CANCELLED';

export interface SalesOrderRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  quotationId: string;
  quotationCode: string;
  customerId: string;
  customerCode: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  clientName: string;
  companyName: string;
  customerContactName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  salesPersonId: string;
  salesPersonName: string;
  eventTitle: string;
  projectLocation: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime?: string;
  eventEndTime?: string;
  eventDuration?: string;
  eventProvince?: string;
  eventRegency?: string;
  eventDistrict?: string;
  eventVillage?: string;
  eventPostalCode?: string;
  eventAddressDetail?: string;
  eventParticipantCount?: number | '';
  eventLocationNotes?: string;
  items: QuotationItemInput[];
  paymentTerms: QuotationPaymentTerm[];
  paymentMethod: string;
  subtotal: number;
  totalDiscount: number;
  additionalCostTotal: number;
  taxAmount: number;
  totalAmount: number;
  orderDate: string;
  warehouseId?: string;
  warehouseName?: string;
  notes?: string;
  status: SalesOrderStatus;
  invoiceCode?: string | null;
  shipmentCode?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface SalesOrderStoreData {
  salesOrders: SalesOrderRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const SALES_ORDER_STORAGE_FILE = path.join(STORAGE_DIR, 'sales-orders.json');
const QUOTATION_STORAGE_FILE = path.join(STORAGE_DIR, 'quotations.json');

const nowIso = () => new Date().toISOString();

function buildSeedSalesOrders(): SalesOrderRecord[] {
  return [
    {
      id: 'so-01',
      tenantId: DEFAULT_TENANT_ID,
      businessId: DEFAULT_BUSINESS_ID,
      code: 'RSV20261100001',
      quotationId: 'q-seed-01',
      quotationCode: 'SO20261100001',
      customerId: 'cust-01',
      customerCode: '1A007',
      clientName: 'RS Sentosa Medica',
      companyName: 'RS Sentosa Medica',
      customerContactName: 'Dr. Aris Nugraha',
      customerEmail: 'aris@sentosa.med',
      customerPhone: '081234567890',
      customerAddress:
        'Jl. HR Rasuna Said Kav. C-22, Kuningan, Jakarta Selatan, DKI Jakarta 12940',
      salesPersonId: 'emp10001-1111-4111-8111-111111111001',
      salesPersonName: 'Siti Rahmawati, S.E.',
      eventTitle: 'Wedding Reception Grand Ballroom',
      projectLocation: 'Grand Ballroom Hotel Mulia Jakarta',
      eventStartDate: '2026-12-14',
      eventEndDate: '2026-12-15',
      items: [
        {
          id: 'qitem-01',
          productId: 'prd-02',
          productCode: 'PRD-SRV-001',
          itemName: 'Paket Dekorasi & Catering VIP Grand Ballroom',
          description: '',
          itemType: 'SERVICE',
          quantity: 1,
          unit: 'PKG',
          unitPrice: 112612613,
          discountType: 'AMOUNT',
          discountValue: 0,
          discountAmount: 0,
          taxRate: 11,
          subtotal: 112612613,
          sortOrder: 1,
        },
      ],
      paymentTerms: [
        {
          id: 'pt-1',
          label: 'DP 50% Konfirmasi Tanggal',
          type: 'PERCENT',
          value: 50,
          dueCondition: 'Saat penawaran disetujui',
        },
        {
          id: 'pt-2',
          label: 'Pelunasan 50%',
          type: 'PERCENT',
          value: 50,
          dueCondition: 'H-7 sebelum acara',
        },
      ],
      paymentMethod: 'Transfer Bank',
      subtotal: 112612613,
      totalDiscount: 0,
      additionalCostTotal: 0,
      taxAmount: 12387387,
      totalAmount: 125000000,
      orderDate: '2026-11-21',
      status: 'PROCESSING',
      invoiceCode: null,
      shipmentCode: 'DO/2026/11/001',
      createdBy: 'Siti Rahmawati, S.E.',
      createdAt: '2026-11-21T10:15:00.000Z',
      updatedAt: '2026-11-21T10:15:00.000Z',
    },
  ];
}

function readSalesOrderLocalOrSeed(): SalesOrderStoreData {
  try {
    if (!fs.existsSync(SALES_ORDER_STORAGE_FILE)) {
      const seed = { salesOrders: buildSeedSalesOrders() };
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(SALES_ORDER_STORAGE_FILE, JSON.stringify(seed, null, 2), 'utf8');
      return seed;
    }
    const raw = fs.readFileSync(SALES_ORDER_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as SalesOrderStoreData;
    if (!Array.isArray(parsed?.salesOrders)) {
      return { salesOrders: buildSeedSalesOrders() };
    }
    return parsed;
  } catch {
    return { salesOrders: buildSeedSalesOrders() };
  }
}

export async function hydrateSalesOrderStore(): Promise<void> {
  await hydratePgStore<SalesOrderStoreData>('sales-orders', readSalesOrderLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(SALES_ORDER_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
  });
}

export function readSalesOrderStore(): SalesOrderStoreData {
  const cached = getCachedPgStore<SalesOrderStoreData>('sales-orders');
  if (cached && Array.isArray(cached.salesOrders)) {
    return cached;
  }
  return readSalesOrderLocalOrSeed();
}

export function writeSalesOrderStore(store: SalesOrderStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(SALES_ORDER_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
  void persistPgStore('sales-orders', store);
}

export function generateNextSalesOrderCode(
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
  const prefix = `RSV${yyyy}${mm}`;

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

export function upsertSalesOrderFromQuotation(
  quotation: QuotationRecord,
  actorName: string,
  options?: {
    explicitCode?: string;
    orderDate?: string;
    warehouseId?: string;
    warehouseName?: string;
    notes?: string;
  }
): SalesOrderRecord {
  const store = readSalesOrderStore();
  const existing = store.salesOrders.find(
    (so) =>
      so.tenantId === quotation.tenantId &&
      so.businessId === quotation.businessId &&
      (so.quotationId === quotation.id || so.quotationCode === quotation.quotationNumber)
  );
  if (existing) {
    return existing;
  }

  const scopedCodes = store.salesOrders
    .filter(
      (so) => so.tenantId === quotation.tenantId && so.businessId === quotation.businessId
    )
    .map((so) => so.code);

  const timestamp = nowIso();
  const orderDate =
    options?.orderDate && /^\d{4}-\d{2}-\d{2}$/.test(options.orderDate)
      ? options.orderDate
      : timestamp.slice(0, 10);

  const code =
    (options?.explicitCode && options.explicitCode.trim()) ||
    generateNextSalesOrderCode(scopedCodes, orderDate);

  const created: SalesOrderRecord = {
    id: `so-${crypto.randomUUID()}`,
    tenantId: quotation.tenantId,
    businessId: quotation.businessId,
    code,
    quotationId: quotation.id,
    quotationCode: quotation.quotationNumber,
    customerId: quotation.customerId,
    customerCode: quotation.customerCode,
    customerType:
      quotation.customerType ||
      resolveCustomerTypeSync(quotation.customerId, quotation.customerCode) ||
      'INDIVIDU',
    clientName: quotation.companyName || quotation.customerName,
    companyName: quotation.companyName || quotation.customerName,
    customerContactName: quotation.customerContactName || '',
    customerEmail: quotation.customerEmail || '',
    customerPhone: quotation.customerPhone || '',
    customerAddress: quotation.customerAddress || '',
    salesPersonId: quotation.salesPersonId || '',
    salesPersonName: quotation.salesPersonName || '',
    eventTitle:
      quotation.projectTitle || quotation.companyName || quotation.customerName,
    projectLocation: quotation.projectLocation || '',
    eventStartDate: quotation.eventStartDate || '',
    eventEndDate: quotation.eventEndDate || '',
    eventStartTime: quotation.eventStartTime || '',
    eventEndTime: quotation.eventEndTime || '',
    eventDuration: quotation.eventDuration || '',
    eventProvince: quotation.eventProvince || '',
    eventRegency: quotation.eventRegency || '',
    eventDistrict: quotation.eventDistrict || '',
    eventVillage: quotation.eventVillage || '',
    eventPostalCode: quotation.eventPostalCode || '',
    eventAddressDetail: quotation.eventAddressDetail || '',
    eventParticipantCount:
      quotation.eventParticipantCount !== undefined ? quotation.eventParticipantCount : '',
    eventLocationNotes: quotation.eventLocationNotes || '',
    items: Array.isArray(quotation.items) ? quotation.items : [],
    paymentTerms: Array.isArray(quotation.paymentTerms) ? quotation.paymentTerms : [],
    paymentMethod: quotation.paymentMethod || 'Transfer Bank',
    subtotal: quotation.subtotal || 0,
    totalDiscount: quotation.totalDiscount || 0,
    additionalCostTotal: quotation.additionalCostTotal || 0,
    taxAmount: quotation.taxAmount || 0,
    totalAmount: quotation.grandTotal || 0,
    orderDate,
    warehouseId: options?.warehouseId || 'w1000001-1111-4111-8111-111111111001',
    warehouseName:
      options?.warehouseName || 'WH-JKT-01 — Gudang Utama Logistik & Dekorasi Jakarta',
    notes: options?.notes || '',
    status: 'PROCESSING',
    invoiceCode: null,
    shipmentCode: null,
    createdBy: actorName,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  store.salesOrders.unshift(created);
  writeSalesOrderStore(store);
  return created;
}

export function createSalesOrdersRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readSalesOrderStore();
      let quotationMap = new Map<string, 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT'>();
      try {
        if (fs.existsSync(QUOTATION_STORAGE_FILE)) {
          const rawQ = JSON.parse(fs.readFileSync(QUOTATION_STORAGE_FILE, 'utf8')) as {
            quotations?: QuotationRecord[];
          };
          for (const q of rawQ.quotations || []) {
            if (q.customerType) {
              if (q.id) quotationMap.set(q.id, q.customerType);
              if (q.quotationNumber) quotationMap.set(q.quotationNumber, q.customerType);
            }
          }
        }
      } catch {
        // ignore
      }

      const list = store.salesOrders
        .filter((so) => so.tenantId === tenantId && so.businessId === businessId)
        .map((so) => {
          const resolvedType =
            so.customerType ||
            quotationMap.get(so.quotationId) ||
            quotationMap.get(so.quotationCode) ||
            resolveCustomerTypeSync(so.customerId, so.customerCode) ||
            'INDIVIDU';
          return { ...so, customerType: resolvedType };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ salesOrders: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat pesanan penjualan.',
      });
    }
  });

  router.get('/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readSalesOrderStore();
      const scopedCodes = store.salesOrders
        .filter((so) => so.tenantId === tenantId && so.businessId === businessId)
        .map((so) => so.code);

      const orderDate = String(req.query.orderDate || '');
      const code = generateNextSalesOrderCode(scopedCodes, orderDate);
      res.json({ code });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor pesanan penjualan.',
      });
    }
  });

  router.post('/stock-check', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const items = Array.isArray(req.body?.items)
        ? (req.body.items as QuotationItemInput[])
        : [];
      const products = await listProductsForScope(tenantId, businessId);
      const store = readSalesOrderStore();

      // Calculate active reserved quantities from existing open orders
      const reservedBySku = new Map<string, number>();
      for (const so of store.salesOrders) {
        if (
          so.tenantId === tenantId &&
          so.businessId === businessId &&
          (so.status === 'PROCESSING' || so.status === 'READY_TO_SHIP')
        ) {
          for (const it of so.items || []) {
            const key = String(it.productCode || it.productId || '').trim().toUpperCase();
            if (!key) continue;
            reservedBySku.set(key, (reservedBySku.get(key) || 0) + (Number(it.quantity) || 0));
          }
        }
      }

      const availability = items.map((item) => {
        const sku = String(item.productCode || '').trim().toUpperCase();
        const product = products.find(
          (p) => p.id === item.productId || p.code.toUpperCase() === sku
        );
        const itemType = product?.productType || item.itemType || 'PHYSICAL';
        const requestedQty = Number(item.quantity) || 0;

        if (itemType === 'SERVICE') {
          return {
            itemId: item.id,
            productId: item.productId,
            productCode: item.productCode,
            itemName: item.itemName,
            itemType: 'SERVICE' as const,
            unit: item.unit,
            requestedQty,
            physicalStock: null,
            reservedQty: 0,
            availableStock: null,
            remainingAfterOrder: null,
            status: 'NON_STOCK' as const,
          };
        }

        const physicalStock =
          typeof product?.stockQty === 'number'
            ? product.stockQty
            : sku.includes('ELC')
            ? 25
            : 8;
        const reservedQty = reservedBySku.get(sku) || 0;
        const availableStock = Math.max(0, physicalStock - reservedQty);
        const remainingAfterOrder = availableStock - requestedQty;

        let status: 'AVAILABLE' | 'LOW' | 'INSUFFICIENT' | 'OUT_OF_STOCK' = 'AVAILABLE';
        if (availableStock <= 0) {
          status = 'OUT_OF_STOCK';
        } else if (availableStock < requestedQty) {
          status = 'INSUFFICIENT';
        } else if (remainingAfterOrder <= 2) {
          status = 'LOW';
        }

        return {
          itemId: item.id,
          productId: item.productId,
          productCode: item.productCode,
          itemName: item.itemName,
          itemType: 'PHYSICAL' as const,
          unit: item.unit,
          requestedQty,
          physicalStock,
          reservedQty,
          availableStock,
          remainingAfterOrder,
          status,
        };
      });

      res.json({ availability });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memeriksa ketersediaan stok.',
      });
    }
  });

  router.post('/from-quotation/:quotationId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin membuat pesanan penjualan.' });
        return;
      }

      const cachedQuotations = getCachedPgStore<{ quotations: QuotationRecord[] }>('quotations');
      let qStore: { quotations: QuotationRecord[] } | null = cachedQuotations;
      if (!qStore && fs.existsSync(QUOTATION_STORAGE_FILE)) {
        const raw = fs.readFileSync(QUOTATION_STORAGE_FILE, 'utf8');
        qStore = JSON.parse(raw) as { quotations: QuotationRecord[] };
      }
      if (!qStore || !Array.isArray(qStore.quotations)) {
        res.status(404).json({ error: 'Data penawaran tidak ditemukan.' });
        return;
      }

      const idx = qStore.quotations.findIndex((q) => q.id === req.params.quotationId);
      if (idx === -1) {
        res.status(404).json({ error: 'Penawaran tidak ditemukan.' });
        return;
      }

      const existingQ = qStore.quotations[idx];
      if (
        existingQ.status === 'REJECTED' ||
        existingQ.status === 'CANCELLED' ||
        existingQ.status === 'EXPIRED'
      ) {
        res.status(400).json({
          error: `Penawaran berstatus ${existingQ.status} tidak dapat dikonversi ke Pesanan Penjualan.`,
        });
        return;
      }

      const so = upsertSalesOrderFromQuotation(existingQ, actor.name, {
        orderDate: typeof req.body?.orderDate === 'string' ? req.body.orderDate : undefined,
        warehouseId:
          typeof req.body?.warehouseId === 'string' ? req.body.warehouseId : undefined,
        warehouseName:
          typeof req.body?.warehouseName === 'string' ? req.body.warehouseName : undefined,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      const timestamp = nowIso();
      if (!existingQ.convertedToSoCode) {
        qStore.quotations[idx] = {
          ...existingQ,
          status: 'ACCEPTED',
          convertedToSoCode: so.code,
          statusHistory: [
            ...(existingQ.statusHistory || []),
            {
              id: `hist-${crypto.randomUUID()}`,
              fromStatus: existingQ.status,
              toStatus: 'ACCEPTED',
              changedBy: actor.name,
              changedByRole: actor.role,
              notes: `Dikonversi menjadi Pesanan Penjualan (${so.code})`,
              changedAt: timestamp,
            },
          ],
          updatedAt: timestamp,
        };
        if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
        fs.writeFileSync(QUOTATION_STORAGE_FILE, JSON.stringify(qStore, null, 2), 'utf8');
        void persistPgStore('quotations', qStore);
      }

      res.status(201).json({ salesOrder: so, quotation: qStore.quotations[idx] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat pesanan penjualan.',
      });
    }
  });

  router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah status pesanan.' });
        return;
      }

      const nextStatus = String(req.body?.status || '').trim().toUpperCase() as SalesOrderStatus;
      if (!['PROCESSING', 'READY_TO_SHIP', 'COMPLETED', 'CANCELLED'].includes(nextStatus)) {
        res.status(400).json({ error: 'Status pesanan penjualan tidak valid.' });
        return;
      }

      const store = readSalesOrderStore();
      const idx = store.salesOrders.findIndex((so) => so.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pesanan penjualan tidak ditemukan.' });
        return;
      }

      store.salesOrders[idx] = {
        ...store.salesOrders[idx],
        status: nextStatus,
        updatedAt: nowIso(),
      };
      writeSalesOrderStore(store);
      res.json({ salesOrder: store.salesOrders[idx] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.',
      });
    }
  });

  router.patch('/:id/link-invoice', async (req: Request, res: Response) => {
    try {
      const store = readSalesOrderStore();
      const idx = store.salesOrders.findIndex((so) => so.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pesanan penjualan tidak ditemukan.' });
        return;
      }

      const invoiceCode = String(req.body?.invoiceCode || '').trim();
      store.salesOrders[idx] = {
        ...store.salesOrders[idx],
        invoiceCode: invoiceCode || store.salesOrders[idx].invoiceCode,
        updatedAt: nowIso(),
      };
      writeSalesOrderStore(store);
      res.json({ salesOrder: store.salesOrders[idx] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menautkan faktur.',
      });
    }
  });

  return router;
}
