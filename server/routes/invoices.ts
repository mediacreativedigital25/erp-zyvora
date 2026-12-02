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
import { getStorageMode, getSupabaseAdminClient } from '../utils/supabaseClient';
import { resolveTenantScope } from './businessIdentity';
import { resolveCustomerTypeSync } from './customers';
import { readSalesOrderStore, writeSalesOrderStore } from './salesOrders';

export type InvoicePaymentStatus = 'UNPAID' | 'PAID' | 'OVERDUE';

export interface InvoiceItem {
  id: string;
  productCode: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

export interface InvoiceRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // Format: INVYYYYMMXXXXX (e.g. INV20261100001)
  orderId: string;
  orderCode: string; // RSVYYYYMMXXXXX
  quotationCode?: string;
  customerId: string;
  customerCode?: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  clientName: string;
  companyName?: string;
  customerContactName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerNpwp?: string;
  eventTitle?: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paymentTermLabel: string;
  paymentPercentage: number;
  subtotal: number;
  taxAmount: number;
  amount: number; // Grand total tagihan
  paidAmount?: number; // Total pembayaran yang sudah diterima
  items: InvoiceItem[];
  paymentMethod: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  notes?: string;
  salesPersonName?: string;
  status: InvoicePaymentStatus;
  printStatus: 'NOT_PRINTED' | 'PRINTED';
  printedAt?: string | null;
  scheduleId?: string | null;
  scheduleCode?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface InvoiceStoreData {
  invoices: InvoiceRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const INVOICE_STORAGE_FILE = path.join(STORAGE_DIR, 'invoices.json');

const nowIso = () => new Date().toISOString();
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

function normalizeCustomerType(val: unknown): 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT' | undefined {
  const s = String(val || '').trim().toUpperCase();
  if (s === 'EVENT' || s === 'PERUSAHAAN' || s === 'INDIVIDU') {
    return s;
  }
  return undefined;
}

function normalizeInvoiceStatus(val: unknown): InvoicePaymentStatus {
  const s = String(val || '').trim().toUpperCase();
  if (s === 'PAID') return 'PAID';
  if (s === 'OVERDUE') return 'OVERDUE';
  return 'UNPAID';
}

export function readInvoiceStore(): InvoiceStoreData {
  try {
    if (!fs.existsSync(INVOICE_STORAGE_FILE)) {
      const initial = { invoices: [] };
      writeInvoiceStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(INVOICE_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as InvoiceStoreData;
    if (!Array.isArray(parsed?.invoices)) {
      return { invoices: [] };
    }
    return parsed;
  } catch {
    return { invoices: [] };
  }
}

export function writeInvoiceStore(store: InvoiceStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(INVOICE_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function mergeScopedInvoicesIntoCache(
  tenantId: string,
  businessId: string,
  scopedInvoices: InvoiceRecord[]
): void {
  const store = readInvoiceStore();
  const others = store.invoices.filter(
    (inv) => !(inv.tenantId === tenantId && inv.businessId === businessId)
  );
  writeInvoiceStore({
    invoices: [...scopedInvoices, ...others].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
  });
}

function mapSupabaseInvoiceRow(
  row: Record<string, any>,
  items: InvoiceItem[]
): InvoiceRecord {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    businessId: String(row.business_id),
    code: String(row.invoice_number || ''),
    orderId: String(row.sales_order_id || ''),
    orderCode: String(row.order_number || ''),
    quotationCode: row.quotation_code ? String(row.quotation_code) : undefined,
    customerId: String(row.customer_id || ''),
    customerCode: row.customer_code ? String(row.customer_code) : '',
    customerType: normalizeCustomerType(row.customer_type),
    clientName: String(row.customer_name || row.company_name || ''),
    companyName: String(row.company_name || row.customer_name || ''),
    customerContactName: String(row.customer_contact_name || ''),
    customerEmail: String(row.customer_email || ''),
    customerPhone: String(row.customer_phone || ''),
    customerAddress: String(row.customer_address || ''),
    customerNpwp: String(row.customer_npwp || ''),
    eventTitle: String(row.event_title || ''),
    invoiceDate: String(row.invoice_date || '').slice(0, 10),
    dueDate: String(row.due_date || '').slice(0, 10),
    paymentTermLabel: String(row.payment_term_label || 'Tagihan Penuh'),
    paymentPercentage: Number(row.payment_percentage ?? 100),
    subtotal: Number(row.subtotal ?? 0),
    taxAmount: Number(row.tax_amount ?? 0),
    amount: Number(row.grand_total ?? 0),
    paidAmount: Number(row.paid_amount ?? 0),
    items,
    paymentMethod: String(row.payment_method || 'Transfer Bank'),
    bankName: String(row.bank_name || 'Bank BCA'),
    bankAccountNumber: String(row.bank_account_number || '8830-1928-3910'),
    bankAccountHolder: String(row.bank_account_holder || 'PT Zyvora Enterprise Indonesia'),
    notes: String(row.notes || ''),
    salesPersonName: String(row.sales_person_name || ''),
    status: normalizeInvoiceStatus(row.status),
    printStatus:
      String(row.print_status || '').toUpperCase() === 'PRINTED'
        ? 'PRINTED'
        : 'NOT_PRINTED',
    printedAt: row.printed_at ? String(row.printed_at) : null,
    scheduleId: row.schedule_id ? String(row.schedule_id) : null,
    scheduleCode: row.schedule_code ? String(row.schedule_code) : null,
    createdBy: String(row.created_by || ''),
    createdAt: String(row.created_at || nowIso()),
    updatedAt: String(row.updated_at || row.created_at || nowIso()),
  };
}

async function persistInvoiceToSupabase(record: InvoiceRecord): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseAdminClient();
  if (!supabase || !isUuid(record.tenantId) || !isUuid(record.businessId)) {
    return { ok: true };
  }

  const dbId = isUuid(record.id) ? record.id : crypto.randomUUID();
  const { error: invError } = await supabase.from('invoices').upsert(
    {
      id: dbId,
      tenant_id: record.tenantId,
      business_id: record.businessId,
      invoice_number: record.code,
      sales_order_id: record.orderId || '',
      order_number: record.orderCode || '',
      quotation_code: record.quotationCode || '',
      invoice_date: record.invoiceDate,
      due_date: record.dueDate,
      customer_id: record.customerId || '',
      customer_code: record.customerCode || '',
      customer_type: record.customerType || 'INDIVIDU',
      customer_name: record.clientName,
      company_name: record.companyName || record.clientName,
      customer_contact_name: record.customerContactName || '',
      customer_email: record.customerEmail || '',
      customer_phone: record.customerPhone || '',
      customer_address: record.customerAddress || '',
      customer_npwp: record.customerNpwp || '',
      event_title: record.eventTitle || '',
      payment_term_label: record.paymentTermLabel || 'Tagihan Penuh',
      payment_percentage: Number(record.paymentPercentage || 100),
      status: record.status,
      subtotal: Number(record.subtotal || 0),
      tax_amount: Number(record.taxAmount || 0),
      grand_total: Number(record.amount || 0),
      paid_amount: Number(record.paidAmount || 0),
      payment_method: record.paymentMethod || 'Transfer Bank',
      bank_name: record.bankName || 'Bank BCA',
      bank_account_number: record.bankAccountNumber || '',
      bank_account_holder: record.bankAccountHolder || '',
      notes: record.notes || '',
      sales_person_name: record.salesPersonName || '',
      print_status: record.printStatus || 'NOT_PRINTED',
      printed_at: record.printedAt || null,
      schedule_id: record.scheduleId || null,
      schedule_code: record.scheduleCode || null,
      created_by: record.createdBy || '',
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    },
    { onConflict: 'id' }
  );

  if (invError) {
    return { ok: false, error: invError.message };
  }

  if (Array.isArray(record.items) && record.items.length > 0) {
    await supabase.from('invoice_items').delete().eq('invoice_id', dbId);
    const rows = record.items.map((it, idx) => ({
      id: isUuid(it.id) ? it.id : crypto.randomUUID(),
      invoice_id: dbId,
      product_code: String(it.productCode || ''),
      item_name: String(it.itemName || 'Item Layanan'),
      quantity: Math.max(0.001, Number(it.quantity) || 1),
      unit: String(it.unit || 'Unit'),
      unit_price: Math.max(0, Number(it.unitPrice) || 0),
      subtotal: Number(it.subtotal) || 0,
      sort_order: idx + 1,
    }));
    const { error: itemError } = await supabase.from('invoice_items').insert(rows);
    if (itemError) {
      return { ok: false, error: itemError.message };
    }
  }

  return { ok: true };
}

export async function listInvoicesForScope(
  tenantId: string,
  businessId: string
): Promise<InvoiceRecord[]> {
  const localStore = readInvoiceStore();
  const localScoped = localStore.invoices.filter(
    (inv) => inv.tenantId === tenantId && inv.businessId === businessId
  );

  const supabase = getSupabaseAdminClient();
  if (!supabase || !isUuid(tenantId) || !isUuid(businessId)) {
    return localScoped.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const { data: invRows, error: invErr } = await supabase
    .from('invoices')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (invErr || !invRows) {
    return localScoped.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const invIds = invRows.map((r: any) => String(r.id)).filter(Boolean);
  const itemsByInvoiceId = new Map<string, InvoiceItem[]>();

  if (invIds.length > 0) {
    const { data: itemRows } = await supabase
      .from('invoice_items')
      .select('*')
      .in('invoice_id', invIds)
      .order('sort_order', { ascending: true });

    if (itemRows) {
      for (const itemRow of itemRows as Record<string, any>[]) {
        const invoiceId = String(itemRow.invoice_id);
        const list = itemsByInvoiceId.get(invoiceId) || [];
        list.push({
          id: String(itemRow.id),
          productCode: String(itemRow.product_code || ''),
          itemName: String(itemRow.item_name || ''),
          quantity: Number(itemRow.quantity ?? 0),
          unit: String(itemRow.unit || 'Unit'),
          unitPrice: Number(itemRow.unit_price ?? 0),
          subtotal: Number(itemRow.subtotal ?? 0),
        });
        itemsByInvoiceId.set(invoiceId, list);
      }
    }
  }

  const dbInvoices = invRows.map((row: Record<string, any>) =>
    mapSupabaseInvoiceRow(row, itemsByInvoiceId.get(String(row.id)) || [])
  );

  const dbCodeSet = new Set(dbInvoices.map((inv) => inv.code));
  const merged = [...dbInvoices];

  // Backfill any local-only invoices into Supabase so no invoice is ever lost
  for (const localInv of localScoped) {
    if (!dbCodeSet.has(localInv.code)) {
      const normalizedLocal: InvoiceRecord = {
        ...localInv,
        id: isUuid(localInv.id) ? localInv.id : crypto.randomUUID(),
      };
      const synced = await persistInvoiceToSupabase(normalizedLocal);
      if (synced.ok) {
        merged.push(normalizedLocal);
        dbCodeSet.add(normalizedLocal.code);
      } else {
        merged.push(localInv);
      }
    }
  }

  merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  mergeScopedInvoicesIntoCache(tenantId, businessId, merged);
  return merged;
}

export async function syncInvoiceScheduleLinkInDb(params: {
  invoiceId: string;
  tenantId: string;
  businessId: string;
  scheduleId: string;
  scheduleCode: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
}): Promise<void> {
  const timestamp = nowIso();
  const store = readInvoiceStore();
  const idx = store.invoices.findIndex(
    (inv) =>
      inv.id === params.invoiceId &&
      inv.tenantId === params.tenantId &&
      inv.businessId === params.businessId
  );
  if (idx !== -1) {
    store.invoices[idx] = {
      ...store.invoices[idx],
      customerType: params.customerType || store.invoices[idx].customerType,
      scheduleId: params.scheduleId,
      scheduleCode: params.scheduleCode,
      updatedAt: timestamp,
    };
    writeInvoiceStore(store);
  }

  const supabase = getSupabaseAdminClient();
  if (supabase && isUuid(params.invoiceId)) {
    const patch: Record<string, any> = {
      schedule_id: params.scheduleId,
      schedule_code: params.scheduleCode,
      updated_at: timestamp,
    };
    if (params.customerType) {
      patch.customer_type = params.customerType;
    }
    await supabase.from('invoices').update(patch).eq('id', params.invoiceId);
  }
}

export async function syncInvoicePaymentInDb(params: {
  invoiceId: string;
  tenantId: string;
  businessId: string;
  paidAmount: number;
  status: InvoicePaymentStatus;
}): Promise<void> {
  const timestamp = nowIso();
  const store = readInvoiceStore();
  const idx = store.invoices.findIndex(
    (inv) =>
      inv.id === params.invoiceId &&
      inv.tenantId === params.tenantId &&
      inv.businessId === params.businessId
  );
  if (idx !== -1) {
    store.invoices[idx] = {
      ...store.invoices[idx],
      paidAmount: params.paidAmount,
      status: params.status,
      updatedAt: timestamp,
    };
    writeInvoiceStore(store);
  }

  const supabase = getSupabaseAdminClient();
  if (supabase && isUuid(params.invoiceId)) {
    await supabase
      .from('invoices')
      .update({
        paid_amount: params.paidAmount,
        status: params.status,
        updated_at: timestamp,
      })
      .eq('id', params.invoiceId);
  }
}

export function generateNextInvoiceCode(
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
  const prefix = `INV${yyyy}${mm}`;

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

export function createInvoicesRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const scopedInvoices = await listInvoicesForScope(tenantId, businessId);
      const soStore = readSalesOrderStore();
      const soById = new Map(soStore.salesOrders.map((s) => [s.id, s]));
      const soByCode = new Map(soStore.salesOrders.map((s) => [s.code, s]));

      const quotationTypeMap = new Map<string, 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT'>();
      try {
        const qPath = path.join(STORAGE_DIR, 'quotations.json');
        if (fs.existsSync(qPath)) {
          const parsedQ = JSON.parse(fs.readFileSync(qPath, 'utf8')) as {
            quotations?: Array<{ id?: string; quotationNumber?: string; customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT' }>;
          };
          for (const q of parsedQ.quotations || []) {
            if (q.customerType) {
              if (q.id) quotationTypeMap.set(q.id, q.customerType);
              if (q.quotationNumber) quotationTypeMap.set(q.quotationNumber, q.customerType);
            }
          }
        }
      } catch {
        // ignore
      }

      const scheduleByInvoiceId = new Map<string, { id: string; code: string }>();
      try {
        const schPath = path.join(STORAGE_DIR, 'schedules.json');
        if (fs.existsSync(schPath)) {
          const parsedSch = JSON.parse(fs.readFileSync(schPath, 'utf8')) as {
            schedules?: Array<{ id: string; code: string; invoiceId: string }>;
          };
          for (const s of parsedSch.schedules || []) {
            if (s.invoiceId) scheduleByInvoiceId.set(s.invoiceId, { id: s.id, code: s.code });
          }
        }
      } catch {
        // ignore
      }

      const list = scopedInvoices
        .map((inv) => {
          const linkedSo = soById.get(inv.orderId) || soByCode.get(inv.orderCode);
          const resolvedType =
            inv.customerType ||
            linkedSo?.customerType ||
            (inv.quotationCode ? quotationTypeMap.get(inv.quotationCode) : undefined) ||
            (linkedSo?.quotationCode ? quotationTypeMap.get(linkedSo.quotationCode) : undefined) ||
            resolveCustomerTypeSync(inv.customerId, inv.customerCode) ||
            'INDIVIDU';
          const linkedSchedule = scheduleByInvoiceId.get(inv.id);
          return {
            ...inv,
            customerType: resolvedType,
            scheduleId: inv.scheduleId || linkedSchedule?.id || null,
            scheduleCode: inv.scheduleCode || linkedSchedule?.code || null,
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ invoices: list, storage: getStorageMode() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar faktur penjualan.',
      });
    }
  });

  router.get('/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const scopedInvoices = await listInvoicesForScope(tenantId, businessId);
      const existingCodes = scopedInvoices.map((inv) => inv.code);

      const invoiceDate = String(req.query.invoiceDate || '');
      const code = generateNextInvoiceCode(existingCodes, invoiceDate);
      res.json({ code });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor faktur.',
      });
    }
  });

  router.post('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin membuat faktur penjualan.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = req.body || {};
      const orderId = String(body.orderId || '').trim();
      const orderCode = String(body.orderCode || '').trim();
      const clientName = String(body.clientName || '').trim();
      const amount = Number(body.amount) || 0;

      if (!orderCode || !clientName) {
        res.status(400).json({ error: 'Pesanan sumber dan klien wajib dipilih.' });
        return;
      }

      const existingScoped = await listInvoicesForScope(tenantId, businessId);
      const existingCodes = existingScoped.map((inv) => inv.code);

      const timestamp = nowIso();
      const invoiceDate =
        typeof body.invoiceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.invoiceDate)
          ? body.invoiceDate
          : timestamp.slice(0, 10);

      const dueDate =
        typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
          ? body.dueDate
          : new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().slice(0, 10);

      const code = generateNextInvoiceCode(existingCodes, invoiceDate);
      const newId = crypto.randomUUID();

      const soStore = readSalesOrderStore();
      const matchedSo = soStore.salesOrders.find(
        (so) => (orderId && so.id === orderId) || (orderCode && so.code === orderCode)
      );
      const bodyCustomerType = normalizeCustomerType(body.customerType);
      const resolvedCustomerType =
        bodyCustomerType ||
        matchedSo?.customerType ||
        resolveCustomerTypeSync(
          body.customerId ? String(body.customerId).trim() : matchedSo?.customerId,
          body.customerCode ? String(body.customerCode).trim() : matchedSo?.customerCode
        ) ||
        'INDIVIDU';

      const created: InvoiceRecord = {
        id: newId,
        tenantId,
        businessId,
        code,
        orderId: orderId || `so-ref-${Date.now()}`,
        orderCode,
        quotationCode: body.quotationCode ? String(body.quotationCode).trim() : undefined,
        customerId: body.customerId ? String(body.customerId).trim() : matchedSo?.customerId || '',
        customerCode: body.customerCode ? String(body.customerCode).trim() : matchedSo?.customerCode || '',
        customerType: resolvedCustomerType,
        clientName,
        companyName: body.companyName ? String(body.companyName).trim() : clientName,
        customerContactName: body.customerContactName ? String(body.customerContactName).trim() : '',
        customerEmail: body.customerEmail ? String(body.customerEmail).trim() : '',
        customerPhone: body.customerPhone ? String(body.customerPhone).trim() : '',
        customerAddress: body.customerAddress ? String(body.customerAddress).trim() : '',
        customerNpwp: body.customerNpwp ? String(body.customerNpwp).trim() : '',
        eventTitle: body.eventTitle ? String(body.eventTitle).trim() : '',
        invoiceDate,
        dueDate,
        paymentTermLabel: body.paymentTermLabel ? String(body.paymentTermLabel).trim() : 'Tagihan Penuh',
        paymentPercentage: Number(body.paymentPercentage) || 100,
        subtotal: Number(body.subtotal) || amount,
        taxAmount: Number(body.taxAmount) || 0,
        amount,
        paidAmount: 0,
        items: Array.isArray(body.items)
          ? body.items.map((it: any) => ({
              id: isUuid(it?.id) ? String(it.id) : crypto.randomUUID(),
              productCode: String(it?.productCode || ''),
              itemName: String(it?.itemName || 'Item Layanan'),
              quantity: Math.max(0.001, Number(it?.quantity) || 1),
              unit: String(it?.unit || 'Unit'),
              unitPrice: Math.max(0, Number(it?.unitPrice) || 0),
              subtotal: Number(it?.subtotal) || 0,
            }))
          : [],
        paymentMethod: body.paymentMethod ? String(body.paymentMethod).trim() : 'Transfer Bank',
        bankName: body.bankName ? String(body.bankName).trim() : 'Bank BCA',
        bankAccountNumber: body.bankAccountNumber ? String(body.bankAccountNumber).trim() : '8830-1928-3910',
        bankAccountHolder: body.bankAccountHolder ? String(body.bankAccountHolder).trim() : 'PT Zyvora Enterprise Indonesia',
        notes: body.notes ? String(body.notes).trim() : '',
        salesPersonName: body.salesPersonName ? String(body.salesPersonName).trim() : '',
        status: 'UNPAID',
        printStatus: 'NOT_PRINTED',
        printedAt: null,
        scheduleId: null,
        scheduleCode: null,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const persisted = await persistInvoiceToSupabase(created);
      if (!persisted.ok) {
        res.status(500).json({
          error: `Gagal menyimpan faktur ke database live: ${persisted.error || 'Unknown database error'}`,
        });
        return;
      }

      const store = readInvoiceStore();
      store.invoices.unshift(created);
      writeInvoiceStore(store);

      // Link to Sales Order store
      try {
        const currentSoStore = readSalesOrderStore();
        const soIdx = currentSoStore.salesOrders.findIndex(
          (so) => (orderId && so.id === orderId) || (orderCode && so.code === orderCode)
        );
        if (soIdx !== -1) {
          currentSoStore.salesOrders[soIdx] = {
            ...currentSoStore.salesOrders[soIdx],
            invoiceCode: created.code,
            updatedAt: timestamp,
          };
          writeSalesOrderStore(currentSoStore);
        }
      } catch {
        // Continue even if local link fails
      }

      try {
        syncAccountingForTenant(tenantId, businessId, actor.name);
      } catch {
        // Non-blocking accounting sync fallback
      }

      res.status(201).json({ invoice: created, storage: getStorageMode() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat faktur penjualan.',
      });
    }
  });

  router.patch('/print-batch', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = req.body || {};
      const ids: string[] = Array.isArray(body.ids) ? body.ids.map(String) : [];
      if (ids.length === 0) {
        res.status(400).json({ error: 'Daftar ID faktur tidak boleh kosong.' });
        return;
      }

      const timestamp = nowIso();
      const uuidIds = ids.filter((id) => isUuid(id));
      let dbUpdatedCount = 0;

      const supabase = getSupabaseAdminClient();
      if (supabase && uuidIds.length > 0 && isUuid(tenantId) && isUuid(businessId)) {
        const { data, error } = await supabase
          .from('invoices')
          .update({
            print_status: 'PRINTED',
            printed_at: timestamp,
            updated_at: timestamp,
          })
          .eq('tenant_id', tenantId)
          .eq('business_id', businessId)
          .in('id', uuidIds)
          .select('id');

        if (error) {
          res.status(500).json({
            error: `Gagal memperbarui status cetak faktur di database: ${error.message}`,
          });
          return;
        }
        dbUpdatedCount = Array.isArray(data) ? data.length : 0;
      }

      const store = readInvoiceStore();
      let localUpdatedCount = 0;
      for (const inv of store.invoices) {
        if (ids.includes(inv.id)) {
          inv.printStatus = 'PRINTED';
          inv.printedAt = timestamp;
          inv.updatedAt = timestamp;
          localUpdatedCount++;
        }
      }
      writeInvoiceStore(store);

      res.json({
        success: true,
        updatedCount: Math.max(dbUpdatedCount, localUpdatedCount),
        storage: getStorageMode(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui status cetak faktur.',
      });
    }
  });

  router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah status faktur.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const nextStatus = String(req.body?.status || '').trim().toUpperCase() as InvoicePaymentStatus;
      if (!['UNPAID', 'PAID', 'OVERDUE'].includes(nextStatus)) {
        res.status(400).json({ error: 'Status faktur tidak valid.' });
        return;
      }

      const timestamp = nowIso();
      const targetId = String(req.params.id || '').trim();
      const supabase = getSupabaseAdminClient();
      if (supabase && isUuid(targetId) && isUuid(tenantId) && isUuid(businessId)) {
        const { error } = await supabase
          .from('invoices')
          .update({ status: nextStatus, updated_at: timestamp })
          .eq('id', targetId)
          .eq('tenant_id', tenantId)
          .eq('business_id', businessId);

        if (error) {
          res.status(500).json({
            error: `Gagal memperbarui status faktur di database: ${error.message}`,
          });
          return;
        }
      }

      const scoped = await listInvoicesForScope(tenantId, businessId);
      const found = scoped.find((inv) => inv.id === targetId);
      if (!found) {
        res.status(404).json({ error: 'Faktur tidak ditemukan.' });
        return;
      }

      const updated: InvoiceRecord = {
        ...found,
        status: nextStatus,
        updatedAt: timestamp,
      };
      const store = readInvoiceStore();
      const idx = store.invoices.findIndex((inv) => inv.id === targetId);
      if (idx !== -1) {
        store.invoices[idx] = updated;
      } else {
        store.invoices.unshift(updated);
      }
      writeInvoiceStore(store);

      res.json({ invoice: updated, storage: getStorageMode() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui status faktur.',
      });
    }
  });

  router.delete('/:id', async (_req: Request, res: Response) => {
    res.status(403).json({
      error: 'Faktur penjualan tidak diperbolehkan untuk dihapus.',
    });
  });

  return router;
}
