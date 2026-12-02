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
import {
  listInvoicesForScope,
  readInvoiceStore,
  syncInvoiceScheduleLinkInDb,
  type InvoiceItem,
} from './invoices';
import { readQuotationStore } from './quotations';
import { readSalesOrderStore } from './salesOrders';
import type {
  QuotationItemInput,
  QuotationPaymentTerm,
} from '../../src/components/sales/types/quotation.types';

export type ScheduleStatus = 'SCHEDULED' | 'ONGOING' | 'COMPLETED';

export interface ScheduleRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // BKYYYYMM00001
  scheduleDate: string; // YYYY-MM-DD

  // Source transaction trail (Penawaran -> Pesanan -> Faktur)
  invoiceId: string;
  invoiceCode: string;
  invoiceDate: string;
  orderId: string;
  orderCode: string;
  orderDate: string;
  quotationId: string;
  quotationCode: string;
  quotationDate: string;

  // Customer & PIC info
  customerId: string;
  customerCode: string;
  customerType: 'EVENT';
  clientName: string;
  companyName: string;
  customerContactName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  salesPersonId: string;
  salesPersonName: string;

  // Event & Venue details from Penawaran / Pesanan Penjualan
  eventTitle: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime: string;
  eventEndTime: string;
  eventDuration: string;
  projectLocation: string;
  eventProvince: string;
  eventRegency: string;
  eventDistrict: string;
  eventVillage: string;
  eventPostalCode: string;
  eventAddressDetail: string;
  eventParticipantCount: number | '';
  eventLocationNotes: string;

  // Transaction items & financial summary (read-only reference)
  items: Array<QuotationItemInput | InvoiceItem>;
  subtotal: number;
  totalDiscount: number;
  additionalCostTotal: number;
  taxAmount: number;
  totalAmount: number;
  paymentMethod: string;
  paymentTerms: QuotationPaymentTerm[];
  scheduleNotes: string;
  customerNotes: string;

  status: ScheduleStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface ScheduleStoreData {
  schedules: ScheduleRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const SCHEDULE_STORAGE_FILE = path.join(STORAGE_DIR, 'schedules.json');

const nowIso = () => new Date().toISOString();

function readScheduleLocalOrSeed(): ScheduleStoreData {
  try {
    if (!fs.existsSync(SCHEDULE_STORAGE_FILE)) {
      const initial: ScheduleStoreData = { schedules: [] };
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(SCHEDULE_STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(SCHEDULE_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as ScheduleStoreData;
    if (!Array.isArray(parsed?.schedules)) {
      return { schedules: [] };
    }
    return parsed;
  } catch {
    return { schedules: [] };
  }
}

export async function hydrateScheduleStore(): Promise<void> {
  await hydratePgStore<ScheduleStoreData>('schedules', readScheduleLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(SCHEDULE_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
  });
}

export function readScheduleStore(): ScheduleStoreData {
  const cached = getCachedPgStore<ScheduleStoreData>('schedules');
  if (cached && Array.isArray(cached.schedules)) {
    return cached;
  }
  return readScheduleLocalOrSeed();
}

export function writeScheduleStore(store: ScheduleStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(SCHEDULE_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
  void persistPgStore('schedules', store);
}

export function generateNextScheduleCode(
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
  const prefix = `BK${yyyy}${mm}`;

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

export function createSchedulesRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readScheduleStore();
      const list = store.schedules
        .filter((s) => s.tenantId === tenantId && s.businessId === businessId)
        .sort((a, b) => {
          const dateA = a.eventStartDate || a.scheduleDate || a.createdAt;
          const dateB = b.eventStartDate || b.scheduleDate || b.createdAt;
          return dateA.localeCompare(dateB);
        });

      res.json({ schedules: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar jadwal acara.',
      });
    }
  });

  router.post('/from-invoice/:invoiceId', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mengonversi faktur ke jadwal.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      await listInvoicesForScope(tenantId, businessId);
      const invoiceStore = readInvoiceStore();
      const invIdx = invoiceStore.invoices.findIndex(
        (inv) =>
          inv.id === req.params.invoiceId &&
          inv.tenantId === tenantId &&
          inv.businessId === businessId
      );

      if (invIdx === -1) {
        res.status(404).json({ error: 'Faktur tidak ditemukan.' });
        return;
      }

      const invoice = invoiceStore.invoices[invIdx];
      const soStore = readSalesOrderStore();
      const qStore = readQuotationStore();

      const linkedSo = soStore.salesOrders.find(
        (so) =>
          so.tenantId === tenantId &&
          so.businessId === businessId &&
          ((invoice.orderId && so.id === invoice.orderId) ||
            (invoice.orderCode && so.code === invoice.orderCode))
      );

      const linkedQuotation = qStore.quotations.find(
        (q) =>
          q.tenantId === tenantId &&
          q.businessId === businessId &&
          ((linkedSo?.quotationId && q.id === linkedSo.quotationId) ||
            (invoice.quotationCode && q.quotationNumber === invoice.quotationCode) ||
            (linkedSo?.quotationCode && q.quotationNumber === linkedSo.quotationCode))
      );

      const resolvedCustomerType =
        invoice.customerType ||
        linkedSo?.customerType ||
        linkedQuotation?.customerType ||
        resolveCustomerTypeSync(
          invoice.customerId || linkedSo?.customerId || linkedQuotation?.customerId,
          invoice.customerCode || linkedSo?.customerCode || linkedQuotation?.customerCode
        );

      if (resolvedCustomerType !== 'EVENT') {
        res.status(400).json({
          error:
            'Hanya faktur pelanggan bertipe Event yang dapat dikonversi ke Jadwal. Transaksi Non-Event diproses melalui menu Pengiriman.',
        });
        return;
      }

      if (invoice.printStatus !== 'PRINTED') {
        res.status(400).json({
          error:
            'Faktur harus diproses Print Faktur (Sudah Dicetak) terlebih dahulu sebelum dikonversi ke Jadwal.',
        });
        return;
      }

      const scheduleStore = readScheduleStore();
      const existingSchedule = scheduleStore.schedules.find(
        (s) =>
          s.tenantId === tenantId &&
          s.businessId === businessId &&
          (s.invoiceId === invoice.id || s.invoiceCode === invoice.code)
      );

      if (existingSchedule) {
        if (!invoice.scheduleCode || !invoice.scheduleId) {
          await syncInvoiceScheduleLinkInDb({
            invoiceId: invoice.id,
            tenantId,
            businessId,
            scheduleId: existingSchedule.id,
            scheduleCode: existingSchedule.code,
            customerType: 'EVENT',
          });
          invoiceStore.invoices[invIdx] = {
            ...invoice,
            customerType: 'EVENT',
            scheduleId: existingSchedule.id,
            scheduleCode: existingSchedule.code,
            updatedAt: nowIso(),
          };
        }
        res.status(200).json({
          schedule: existingSchedule,
          invoice: invoiceStore.invoices[invIdx],
          alreadyExists: true,
        });
        return;
      }

      const timestamp = nowIso();
      const scheduleDate = timestamp.slice(0, 10);
      const existingCodes = scheduleStore.schedules
        .filter((s) => s.tenantId === tenantId && s.businessId === businessId)
        .map((s) => s.code);

      const code = generateNextScheduleCode(existingCodes, scheduleDate);
      const newId = `sch-${crypto.randomUUID()}`;

      const created: ScheduleRecord = {
        id: newId,
        tenantId,
        businessId,
        code,
        scheduleDate,

        invoiceId: invoice.id,
        invoiceCode: invoice.code,
        invoiceDate: invoice.invoiceDate,
        orderId: linkedSo?.id || invoice.orderId || '',
        orderCode: linkedSo?.code || invoice.orderCode || '',
        orderDate: linkedSo?.orderDate || '',
        quotationId: linkedQuotation?.id || linkedSo?.quotationId || '',
        quotationCode:
          linkedQuotation?.quotationNumber ||
          linkedSo?.quotationCode ||
          invoice.quotationCode ||
          '',
        quotationDate: linkedQuotation?.quotationDate || '',

        customerId:
          invoice.customerId || linkedSo?.customerId || linkedQuotation?.customerId || '',
        customerCode:
          invoice.customerCode ||
          linkedSo?.customerCode ||
          linkedQuotation?.customerCode ||
          '',
        customerType: 'EVENT',
        clientName:
          invoice.clientName ||
          linkedSo?.clientName ||
          linkedQuotation?.customerName ||
          '',
        companyName:
          invoice.companyName ||
          linkedSo?.companyName ||
          linkedQuotation?.companyName ||
          invoice.clientName ||
          '',
        customerContactName:
          invoice.customerContactName ||
          linkedSo?.customerContactName ||
          linkedQuotation?.customerContactName ||
          '',
        customerEmail:
          invoice.customerEmail ||
          linkedSo?.customerEmail ||
          linkedQuotation?.customerEmail ||
          '',
        customerPhone:
          invoice.customerPhone ||
          linkedSo?.customerPhone ||
          linkedQuotation?.customerPhone ||
          '',
        customerAddress:
          invoice.customerAddress ||
          linkedSo?.customerAddress ||
          linkedQuotation?.customerAddress ||
          '',
        salesPersonId:
          linkedSo?.salesPersonId || linkedQuotation?.salesPersonId || '',
        salesPersonName:
          invoice.salesPersonName ||
          linkedSo?.salesPersonName ||
          linkedQuotation?.salesPersonName ||
          '',

        eventTitle:
          linkedSo?.eventTitle ||
          linkedQuotation?.projectTitle ||
          invoice.eventTitle ||
          invoice.companyName ||
          invoice.clientName,
        eventStartDate:
          linkedSo?.eventStartDate || linkedQuotation?.eventStartDate || '',
        eventEndDate:
          linkedSo?.eventEndDate || linkedQuotation?.eventEndDate || '',
        eventStartTime:
          linkedSo?.eventStartTime || linkedQuotation?.eventStartTime || '',
        eventEndTime:
          linkedSo?.eventEndTime || linkedQuotation?.eventEndTime || '',
        eventDuration:
          linkedSo?.eventDuration || linkedQuotation?.eventDuration || '',
        projectLocation:
          linkedSo?.projectLocation || linkedQuotation?.projectLocation || '',
        eventProvince:
          linkedSo?.eventProvince || linkedQuotation?.eventProvince || '',
        eventRegency:
          linkedSo?.eventRegency || linkedQuotation?.eventRegency || '',
        eventDistrict:
          linkedSo?.eventDistrict || linkedQuotation?.eventDistrict || '',
        eventVillage:
          linkedSo?.eventVillage || linkedQuotation?.eventVillage || '',
        eventPostalCode:
          linkedSo?.eventPostalCode || linkedQuotation?.eventPostalCode || '',
        eventAddressDetail:
          linkedSo?.eventAddressDetail || linkedQuotation?.eventAddressDetail || '',
        eventParticipantCount:
          linkedSo?.eventParticipantCount !== undefined &&
          linkedSo?.eventParticipantCount !== ''
            ? linkedSo.eventParticipantCount
            : linkedQuotation?.eventParticipantCount ?? '',
        eventLocationNotes:
          linkedSo?.eventLocationNotes || linkedQuotation?.eventLocationNotes || '',

        items:
          Array.isArray(linkedSo?.items) && linkedSo.items.length > 0
            ? linkedSo.items
            : Array.isArray(linkedQuotation?.items) && linkedQuotation.items.length > 0
            ? linkedQuotation.items
            : Array.isArray(invoice.items)
            ? invoice.items
            : [],
        subtotal: linkedSo?.subtotal ?? linkedQuotation?.subtotal ?? invoice.subtotal,
        totalDiscount:
          linkedSo?.totalDiscount ?? linkedQuotation?.totalDiscount ?? 0,
        additionalCostTotal:
          linkedSo?.additionalCostTotal ??
          linkedQuotation?.additionalCostTotal ??
          0,
        taxAmount: linkedSo?.taxAmount ?? linkedQuotation?.taxAmount ?? invoice.taxAmount,
        totalAmount:
          linkedSo?.totalAmount ?? linkedQuotation?.grandTotal ?? invoice.amount,
        paymentMethod:
          linkedSo?.paymentMethod ||
          linkedQuotation?.paymentMethod ||
          invoice.paymentMethod ||
          'Transfer Bank',
        paymentTerms:
          Array.isArray(linkedSo?.paymentTerms) && linkedSo.paymentTerms.length > 0
            ? linkedSo.paymentTerms
            : Array.isArray(linkedQuotation?.paymentTerms)
            ? linkedQuotation.paymentTerms
            : [],
        scheduleNotes: linkedQuotation?.scheduleNotes || '',
        customerNotes: linkedQuotation?.customerNotes || invoice.notes || '',

        status: 'SCHEDULED',
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      scheduleStore.schedules.unshift(created);
      writeScheduleStore(scheduleStore);

      await syncInvoiceScheduleLinkInDb({
        invoiceId: invoice.id,
        tenantId,
        businessId,
        scheduleId: created.id,
        scheduleCode: created.code,
        customerType: 'EVENT',
      });
      const updatedInvoice = {
        ...invoice,
        customerType: 'EVENT' as const,
        scheduleId: created.id,
        scheduleCode: created.code,
        updatedAt: timestamp,
      };
      invoiceStore.invoices[invIdx] = updatedInvoice;

      res.status(201).json({
        schedule: created,
        invoice: updatedInvoice,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengonversi faktur ke jadwal.',
      });
    }
  });

  return router;
}
