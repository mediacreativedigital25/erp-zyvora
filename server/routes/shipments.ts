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
import { listInvoicesForScope, readInvoiceStore } from './invoices';
import { readSalesOrderStore, writeSalesOrderStore } from './salesOrders';

export type ShipmentStatus = 'PREPARING' | 'DISPATCHED' | 'DELIVERED';

export interface ShipmentInvoiceRef {
  invoiceId: string;
  invoiceCode: string;
  invoiceDate?: string;
  orderId?: string;
  orderCode?: string;
  quotationCode?: string;
  customerId?: string;
  customerCode?: string;
  clientName: string;
  companyName?: string;
  customerContactName?: string;
  customerAddress: string;
  customerPhone: string;
  salesPersonName?: string;
}

export interface ShipmentRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // Format: DOYYYYMMXXXXX (e.g. DO20261100001)
  invoices: ShipmentInvoiceRef[];
  invoiceIds: string[];
  invoiceCodes: string[];
  // Summary / backward-compatible fields
  invoiceId: string;
  invoiceCode: string;
  orderId: string;
  orderCode: string;
  clientName: string;
  companyName?: string;
  destination: string;
  shippingDate: string; // YYYY-MM-DD
  estimatedArrivalDate?: string; // YYYY-MM-DD
  courier: string;
  driverName?: string;
  driverPhone?: string;
  vehicleNumber?: string;
  warehouseId?: string;
  warehouseName?: string;
  notes?: string;
  status: ShipmentStatus;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface ShipmentStoreData {
  shipments: ShipmentRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const SHIPMENT_STORAGE_FILE = path.join(STORAGE_DIR, 'shipments.json');

const nowIso = () => new Date().toISOString();

function readShipmentLocalOrSeed(): ShipmentStoreData {
  try {
    if (!fs.existsSync(SHIPMENT_STORAGE_FILE)) {
      const initial: ShipmentStoreData = { shipments: [] };
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(SHIPMENT_STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(SHIPMENT_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as ShipmentStoreData;
    if (!Array.isArray(parsed?.shipments)) {
      return { shipments: [] };
    }
    return parsed;
  } catch {
    return { shipments: [] };
  }
}

export async function hydrateShipmentStore(): Promise<void> {
  await hydratePgStore<ShipmentStoreData>('shipments', readShipmentLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(SHIPMENT_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
  });
}

export function readShipmentStore(): ShipmentStoreData {
  const cached = getCachedPgStore<ShipmentStoreData>('shipments');
  if (cached && Array.isArray(cached.shipments)) {
    return cached;
  }
  return readShipmentLocalOrSeed();
}

export function writeShipmentStore(store: ShipmentStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(SHIPMENT_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
  void persistPgStore('shipments', store);
}

export function generateNextShipmentCode(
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
  const prefix = `DO${yyyy}${mm}`;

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

export function createShipmentsRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readShipmentStore();
      const list = store.shipments
        .filter((shp) => shp.tenantId === tenantId && shp.businessId === businessId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ shipments: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar pengiriman.',
      });
    }
  });

  router.get('/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readShipmentStore();
      const existingCodes = store.shipments
        .filter((shp) => shp.tenantId === tenantId && shp.businessId === businessId)
        .map((shp) => shp.code);

      const shippingDate = String(req.query.shippingDate || '');
      const code = generateNextShipmentCode(existingCodes, shippingDate);
      res.json({ code });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor surat jalan.',
      });
    }
  });

  router.post('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin membuat surat jalan pengiriman.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = req.body || {};
      const requestedInvoiceIds: string[] = Array.isArray(body.invoiceIds)
        ? body.invoiceIds.map((id: unknown) => String(id).trim()).filter(Boolean)
        : body.invoiceId
        ? [String(body.invoiceId).trim()]
        : [];

      const courier = String(body.courier || '').trim();

      if (requestedInvoiceIds.length === 0) {
        res.status(400).json({ error: 'Minimal satu faktur penjualan wajib dipilih.' });
        return;
      }

      if (!courier) {
        res.status(400).json({ error: 'Kurir / armada pengiriman wajib diisi.' });
        return;
      }

      await listInvoicesForScope(tenantId, businessId);
      const invoiceStore = readInvoiceStore();
      const soStore = readSalesOrderStore();

      const uniqueIds = Array.from(new Set(requestedInvoiceIds));
      const matchedInvoices = uniqueIds
        .map((id) =>
          invoiceStore.invoices.find(
            (inv) => inv.tenantId === tenantId && inv.businessId === businessId && inv.id === id
          )
        )
        .filter((inv): inv is NonNullable<typeof inv> => Boolean(inv));

      if (matchedInvoices.length === 0) {
        res.status(404).json({ error: 'Faktur penjualan sumber tidak ditemukan.' });
        return;
      }

      const hasEventInvoice = matchedInvoices.some((inv) => {
        const linkedSo = soStore.salesOrders.find(
          (so) => (inv.orderId && so.id === inv.orderId) || (inv.orderCode && so.code === inv.orderCode)
        );
        const custType =
          inv.customerType ||
          linkedSo?.customerType ||
          resolveCustomerTypeSync(inv.customerId, inv.customerCode);
        return custType === 'EVENT';
      });
      if (hasEventInvoice) {
        res.status(400).json({
          error:
            'Faktur pelanggan Event tidak melalui proses Pengiriman / Surat Jalan. Gunakan Konversi ke Jadwal pada menu Print Faktur.',
        });
        return;
      }

      const overridesById = new Map<string, { address?: string; phone?: string }>();
      if (Array.isArray(body.invoiceOverrides)) {
        for (const ov of body.invoiceOverrides) {
          if (ov?.invoiceId) {
            overridesById.set(String(ov.invoiceId), {
              address: typeof ov.address === 'string' ? ov.address.trim() : undefined,
              phone: typeof ov.phone === 'string' ? ov.phone.trim() : undefined,
            });
          }
        }
      }

      const shipmentInvoices: ShipmentInvoiceRef[] = matchedInvoices.map((inv) => {
        const linkedSo = soStore.salesOrders.find(
          (so) =>
            (inv.orderId && so.id === inv.orderId) ||
            (inv.orderCode && so.code === inv.orderCode)
        );
        const ov = overridesById.get(inv.id);
        const resolvedAddress =
          ov?.address ||
          inv.customerAddress ||
          linkedSo?.projectLocation ||
          linkedSo?.customerAddress ||
          '-';
        const resolvedPhone =
          ov?.phone || inv.customerPhone || linkedSo?.customerPhone || '-';

        return {
          invoiceId: inv.id,
          invoiceCode: inv.code,
          invoiceDate: inv.invoiceDate || (inv.createdAt ? inv.createdAt.slice(0, 10) : ''),
          orderId: inv.orderId,
          orderCode: inv.orderCode,
          quotationCode: inv.quotationCode,
          customerId: inv.customerId,
          customerCode: inv.customerCode,
          clientName: inv.clientName,
          companyName: inv.companyName || inv.clientName,
          customerContactName: inv.customerContactName,
          customerAddress: resolvedAddress,
          customerPhone: resolvedPhone,
          salesPersonName: inv.salesPersonName,
        };
      });

      const store = readShipmentStore();
      const existingCodes = store.shipments
        .filter((shp) => shp.tenantId === tenantId && shp.businessId === businessId)
        .map((shp) => shp.code);

      const timestamp = nowIso();
      const shippingDate =
        typeof body.shippingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.shippingDate)
          ? body.shippingDate
          : timestamp.slice(0, 10);

      const estimatedArrivalDate =
        typeof body.estimatedArrivalDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(body.estimatedArrivalDate)
          ? body.estimatedArrivalDate
          : shippingDate;

      const code = generateNextShipmentCode(existingCodes, shippingDate);
      const newId = `shp-${crypto.randomUUID()}`;

      const firstInv = shipmentInvoices[0];
      const summaryClientName =
        shipmentInvoices.length === 1
          ? firstInv.companyName || firstInv.clientName
          : `${firstInv.companyName || firstInv.clientName} (+${shipmentInvoices.length - 1} lainnya)`;
      const summaryDestination =
        shipmentInvoices.length === 1
          ? firstInv.customerAddress
          : `${shipmentInvoices.length} Alamat Pengiriman`;

      const created: ShipmentRecord = {
        id: newId,
        tenantId,
        businessId,
        code,
        invoices: shipmentInvoices,
        invoiceIds: shipmentInvoices.map((i) => i.invoiceId),
        invoiceCodes: shipmentInvoices.map((i) => i.invoiceCode),
        invoiceId: firstInv.invoiceId,
        invoiceCode: shipmentInvoices.map((i) => i.invoiceCode).join(', '),
        orderId: firstInv.orderId || '',
        orderCode: Array.from(
          new Set(shipmentInvoices.map((i) => i.orderCode).filter(Boolean))
        ).join(', '),
        clientName: summaryClientName,
        companyName: summaryClientName,
        destination: summaryDestination,
        shippingDate,
        estimatedArrivalDate,
        courier,
        driverName: body.driverName ? String(body.driverName).trim() : '',
        driverPhone: body.driverPhone ? String(body.driverPhone).trim() : '',
        vehicleNumber: body.vehicleNumber ? String(body.vehicleNumber).trim() : '',
        warehouseId: body.warehouseId ? String(body.warehouseId).trim() : '',
        warehouseName: body.warehouseName ? String(body.warehouseName).trim() : '',
        notes: body.notes ? String(body.notes).trim() : '',
        status: 'PREPARING',
        dispatchedAt: null,
        deliveredAt: null,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.shipments.unshift(created);
      writeShipmentStore(store);

      // Link shipmentCode back to all matching Sales Orders
      try {
        let soChanged = false;
        for (const invRef of shipmentInvoices) {
          const soIdx = soStore.salesOrders.findIndex(
            (so) =>
              (invRef.orderId && so.id === invRef.orderId) ||
              (invRef.orderCode && so.code === invRef.orderCode)
          );
          if (soIdx !== -1) {
            soStore.salesOrders[soIdx] = {
              ...soStore.salesOrders[soIdx],
              shipmentCode: created.code,
              updatedAt: timestamp,
            };
            soChanged = true;
          }
        }
        if (soChanged) {
          writeSalesOrderStore(soStore);
        }
      } catch {
        // Non-blocking link update
      }

      res.status(201).json({ shipment: created });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat surat jalan pengiriman.',
      });
    }
  });

  router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah status pengiriman.' });
        return;
      }

      const nextStatus = String(req.body?.status || '').trim().toUpperCase() as ShipmentStatus;
      if (!['PREPARING', 'DISPATCHED', 'DELIVERED'].includes(nextStatus)) {
        res.status(400).json({ error: 'Status pengiriman tidak valid.' });
        return;
      }

      const store = readShipmentStore();
      const idx = store.shipments.findIndex((shp) => shp.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Surat jalan pengiriman tidak ditemukan.' });
        return;
      }

      const timestamp = nowIso();
      const current = store.shipments[idx];
      store.shipments[idx] = {
        ...current,
        status: nextStatus,
        dispatchedAt:
          nextStatus === 'DISPATCHED' && !current.dispatchedAt ? timestamp : current.dispatchedAt,
        deliveredAt: nextStatus === 'DELIVERED' ? timestamp : current.deliveredAt,
        updatedAt: timestamp,
      };
      writeShipmentStore(store);

      res.json({ shipment: store.shipments[idx] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui status pengiriman.',
      });
    }
  });

  return router;
}
