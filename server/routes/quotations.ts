import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  resolveActorContext,
  type ActorContext,
} from '../utils/authContext';
import { getStorageMode, getSupabaseAdminClient } from '../utils/supabaseClient';
import { getCachedPgStore, hydratePgStore, persistPgStore } from '../utils/pgStoreSync';
import {
  fetchBusinessByScope,
  getBusinessIdentity,
  resolveBusinessBrandingProfile,
  resolveTenantScope,
} from './businessIdentity';
import { upsertSalesOrderFromQuotation } from './salesOrders';
import {
  calculateQuotationTotals,
  QUOTATION_STATUS_TRANSITIONS,
  validateQuotationForm,
} from '../../src/utils/quotationCalculator';
import type {
  QuotationBusinessConfig,
  QuotationFormData,
  QuotationRecord,
  QuotationStatus,
  QuotationVoucherProgram,
} from '../../src/components/sales/types/quotation.types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const QUOTATION_STORAGE_FILE = path.join(STORAGE_DIR, 'quotations.json');

interface QuotationStoreData {
  quotations: QuotationRecord[];
}

const nowIso = () => new Date().toISOString();

const ACTIVE_VOUCHER_PROGRAMS: QuotationVoucherProgram[] = [
  {
    id: 'vch-01',
    code: 'NOVCORP10',
    name: 'Program Corporate November 2026',
    description: 'Diskon 10% untuk penawaran korporat dan paket event perusahaan (maks. Rp 15.000.000).',
    discountType: 'PERCENT',
    discountValue: 10,
    maxDiscount: 15000000,
    minSubtotal: 25000000,
    validFrom: '2026-11-01',
    validUntil: '2026-12-31',
    isActive: true,
  },
  {
    id: 'vch-02',
    code: 'WEDDING5JT',
    name: 'Promo Spesial Paket Wedding Ballroom',
    description: 'Potongan langsung Rp 5.000.000 untuk pemesanan paket wedding & dekorasi ballroom.',
    discountType: 'AMOUNT',
    discountValue: 5000000,
    minSubtotal: 50000000,
    validFrom: '2026-11-01',
    validUntil: '2026-12-31',
    isActive: true,
  },
  {
    id: 'vch-03',
    code: 'EARLYBIRD5',
    name: 'Early Bird Q4 2026',
    description: 'Diskon 5% untuk pemesanan lebih awal di kuartal akhir 2026 (maks. Rp 5.000.000).',
    discountType: 'PERCENT',
    discountValue: 5,
    maxDiscount: 5000000,
    minSubtotal: 10000000,
    validFrom: '2026-11-01',
    validUntil: '2026-12-31',
    isActive: true,
  },
  {
    id: 'vch-04',
    code: 'LOYALTY2JT',
    name: 'Program Apresiasi Pelanggan Tetap',
    description: 'Voucher potongan harga Rp 2.000.000 untuk transaksi minimal Rp 15.000.000.',
    discountType: 'AMOUNT',
    discountValue: 2000000,
    minSubtotal: 15000000,
    validFrom: '2026-11-01',
    validUntil: '2026-12-31',
    isActive: true,
  },
];

async function resolveAuthoritativePricingRules(params: {
  tenantId: string;
  businessId: string;
  voucherCode?: string;
  items: QuotationFormData['items'];
}) {
  const business =
    (await fetchBusinessByScope(params.tenantId, params.businessId)) ||
    getBusinessIdentity(params.tenantId, params.businessId);
  const taxEnabled = Boolean(business.taxInfo?.isPkp);

  const prelimTotals = calculateQuotationTotals({
    items: params.items,
    globalDiscountType: 'AMOUNT',
    globalDiscountValue: 0,
    additionalCosts: [],
    taxEnabled,
  });

  const cleanCode = String(params.voucherCode || '').trim().toUpperCase();
  if (!cleanCode) {
    return {
      ok: true as const,
      taxEnabled,
      voucherCode: '',
      voucherName: '',
      globalDiscountType: 'AMOUNT' as const,
      globalDiscountValue: 0,
      globalDiscountMaxAmount: 0,
    };
  }

  const program = ACTIVE_VOUCHER_PROGRAMS.find(
    (v) => v.isActive && v.code.toUpperCase() === cleanCode
  );
  if (!program) {
    return {
      ok: false as const,
      error: `Kupon / Voucher "${cleanCode}" tidak ditemukan atau program sudah tidak aktif.`,
    };
  }

  if (prelimTotals.subtotal < program.minSubtotal) {
    return {
      ok: false as const,
      error: `Kupon ${program.code} memerlukan minimal subtotal Rp ${program.minSubtotal.toLocaleString('id-ID')}.`,
    };
  }

  return {
    ok: true as const,
    taxEnabled,
    voucherCode: program.code,
    voucherName: program.name,
    globalDiscountType: program.discountType,
    globalDiscountValue: program.discountValue,
    globalDiscountMaxAmount: program.maxDiscount || 0,
  };
}

function buildSeedQuotations(): QuotationRecord[] {
  const q1Items = [
    {
      id: 'qitem-01',
      productId: 'prd-02',
      productCode: 'PRD-SRV-001',
      itemName: 'Paket Dekorasi & Catering VIP Grand Ballroom',
      description: 'Dekorasi pelaminan tematik modern, tata cahaya panggung, dan catering 500 pax',
      itemType: 'SERVICE' as const,
      quantity: 1,
      unit: 'PKG',
      unitPrice: 112612613,
      discountType: 'AMOUNT' as const,
      discountValue: 0,
      discountAmount: 0,
      taxRate: 11,
      subtotal: 112612613,
      sortOrder: 1,
    },
  ];
  const q1Totals = calculateQuotationTotals({
    items: q1Items,
    globalDiscountType: 'AMOUNT',
    globalDiscountValue: 0,
    additionalCosts: [],
    taxEnabled: true,
  });

  const q2Items = [
    {
      id: 'qitem-02',
      productId: 'prd-01',
      productCode: 'PRD-ELC-001',
      itemName: 'Sound System Wireless Portable 15"',
      description: 'Speaker aktif portable dengan 2 mic wireless untuk acara indoor/outdoor',
      itemType: 'PRODUCT' as const,
      quantity: 4,
      unit: 'UNIT',
      unitPrice: 3500000,
      discountType: 'AMOUNT' as const,
      discountValue: 500000,
      discountAmount: 500000,
      taxRate: 11,
      subtotal: 13500000,
      sortOrder: 1,
    },
    {
      id: 'qitem-03',
      productId: 'prd-02',
      productCode: 'PRD-SRV-001',
      itemName: 'Layanan Tata Cahaya & Produksi Gala Dinner',
      description: 'Setup lighting panggung, LED backdrop, dan tim teknis selama acara berlangsung',
      itemType: 'SERVICE' as const,
      quantity: 1,
      unit: 'PKG',
      unitPrice: 60000000,
      discountType: 'PERCENT' as const,
      discountValue: 5,
      discountAmount: 3000000,
      taxRate: 11,
      subtotal: 57000000,
      sortOrder: 2,
    },
  ];
  const q2Costs = [{ id: 'cost-01', name: 'Transportasi & Loading Kru Jakarta', amount: 2500000 }];
  const q2Totals = calculateQuotationTotals({
    items: q2Items,
    globalDiscountType: 'AMOUNT',
    globalDiscountValue: 0,
    additionalCosts: q2Costs,
    taxEnabled: true,
  });

  return [
    {
      id: 'q-seed-01',
      tenantId: DEFAULT_TENANT_ID,
      businessId: DEFAULT_BUSINESS_ID,
      quotationNumber: 'SO20261100001',
      quotationDate: '2026-11-20',
      validUntil: '2026-12-20',
      salesPersonId: 'emp10001-1111-4111-8111-111111111001',
      salesPersonName: 'Siti Rahmawati, S.E.',
      status: 'ACCEPTED',
      referenceNumber: 'REQ-MEDICA-2026/11',
      customerId: 'cust-01',
      customerCode: '1A007',
      customerName: 'Dr. Aris Nugraha',
      companyName: 'RS Sentosa Medica',
      customerContactId: 'pic-01-a',
      customerContactName: 'Dr. Aris Nugraha',
      customerEmail: 'aris@sentosa.med',
      customerPhone: '081234567890',
      customerAddress: 'Jl. HR Rasuna Said Kav. C-22, Kuningan, Jakarta Selatan, DKI Jakarta 12940',
      customerNpwp: '01.234.567.8-011.000',
      projectTitle: 'Wedding Reception Grand Ballroom',
      eventStartDate: '2026-12-14',
      eventEndDate: '2026-12-15',
      projectLocation: 'Grand Ballroom Hotel Mulia Jakarta',
      items: q1Totals.itemsWithTotals,
      globalDiscountType: 'AMOUNT',
      globalDiscountValue: 0,
      additionalCosts: [],
      taxEnabled: true,
      ...q1Totals,
      paymentTerms: [
        { id: 'pt-1', label: 'DP 50% Konfirmasi Tanggal', type: 'PERCENT', value: 50, dueCondition: 'Saat penawaran disetujui' },
        { id: 'pt-2', label: 'Pelunasan 50%', type: 'PERCENT', value: 50, dueCondition: 'H-7 sebelum acara' },
      ],
      paymentMethod: 'Transfer Bank',
      scheduleNotes: 'Loading perlengkapan dimulai H-1 pukul 21:00 WIB.',
      customerNotes: 'Harga sudah termasuk tim standby teknis selama acara berlangsung.',
      internalNotes: 'Klien VIP RS Sentosa, pastikan koordinator lapangan senior ditugaskan.',
      attachments: [],
      convertedToSoCode: 'RSV20261100001',
      statusHistory: [
        {
          id: 'hist-01',
          fromStatus: null,
          toStatus: 'DRAFT',
          changedBy: 'Siti Rahmawati, S.E.',
          changedByRole: 'ADMIN',
          notes: 'Penawaran dibuat',
          changedAt: '2026-11-20T09:00:00.000Z',
        },
        {
          id: 'hist-02',
          fromStatus: 'DRAFT',
          toStatus: 'ACCEPTED',
          changedBy: 'System',
          changedByRole: 'OWNER',
          notes: 'Disetujui pelanggan & dikonversi ke SO',
          changedAt: '2026-11-21T10:15:00.000Z',
        },
      ],
      createdBy: 'Siti Rahmawati, S.E.',
      createdAt: '2026-11-20T09:00:00.000Z',
      updatedAt: '2026-11-21T10:15:00.000Z',
    },
    {
      id: 'q-seed-02',
      tenantId: DEFAULT_TENANT_ID,
      businessId: DEFAULT_BUSINESS_ID,
      quotationNumber: 'SO20261100002',
      quotationDate: '2026-11-22',
      validUntil: '2026-12-22',
      salesPersonId: 'emp10002-1111-4111-8111-111111111002',
      salesPersonName: 'Budi Santoso, S.Kom.',
      status: 'APPROVED',
      referenceNumber: 'RFQ-GKM-089',
      customerId: 'cust-02',
      customerCode: '2B015',
      customerName: 'PT Global Kreasi Mandiri',
      companyName: 'PT Global Kreasi Mandiri',
      customerContactId: 'pic-02-a',
      customerContactName: 'Siti Rahmawati, S.E.',
      customerEmail: 'siti@globalkreasi.co.id',
      customerPhone: '081898765432',
      customerAddress: 'Jl. Jend. Sudirman Kav. 45-46, Karet Semanggi, Jakarta Selatan, DKI Jakarta 12930',
      customerNpwp: '02.456.789.1-012.000',
      projectTitle: 'Corporate Gala Dinner PT Global',
      eventStartDate: '2026-12-18',
      eventEndDate: '2026-12-18',
      projectLocation: 'Ritz-Carlton Pacific Place Ballroom',
      items: q2Totals.itemsWithTotals,
      globalDiscountType: 'AMOUNT',
      globalDiscountValue: 0,
      additionalCosts: q2Costs,
      taxEnabled: true,
      ...q2Totals,
      paymentTerms: [
        { id: 'pt-3', label: 'DP 40% PO Diterima', type: 'PERCENT', value: 40, dueCondition: 'Maksimal 3 hari setelah PO' },
        { id: 'pt-4', label: 'Pelunasan 60%', type: 'PERCENT', value: 60, dueCondition: 'NET 14 setelah event selesai' },
      ],
      paymentMethod: 'Transfer Bank',
      scheduleNotes: 'Technical meeting & cek sound dijadwalkan H-2.',
      customerNotes: 'Penawaran berlaku selama 30 hari kalender sejak diterbitkan.',
      internalNotes: 'Margin sudah dihitung termasuk kru lembur.',
      attachments: [],
      convertedToSoCode: null,
      statusHistory: [
        {
          id: 'hist-03',
          fromStatus: null,
          toStatus: 'DRAFT',
          changedBy: 'Budi Santoso, S.Kom.',
          changedByRole: 'ADMIN',
          notes: 'Penawaran dibuat',
          changedAt: '2026-11-22T11:00:00.000Z',
        },
        {
          id: 'hist-04',
          fromStatus: 'DRAFT',
          toStatus: 'APPROVED',
          changedBy: 'Admin Zyvora',
          changedByRole: 'SUPER_ADMIN',
          notes: 'Disetujui manajemen untuk pengiriman ke klien',
          changedAt: '2026-11-23T09:30:00.000Z',
        },
      ],
      createdBy: 'Budi Santoso, S.Kom.',
      createdAt: '2026-11-22T11:00:00.000Z',
      updatedAt: '2026-11-23T09:30:00.000Z',
    },
  ];
}

function readQuotationLocalOrSeed(): QuotationStoreData {
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    if (!fs.existsSync(QUOTATION_STORAGE_FILE)) {
      const initial: QuotationStoreData = { quotations: buildSeedQuotations() };
      fs.writeFileSync(QUOTATION_STORAGE_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(QUOTATION_STORAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as QuotationStoreData;
    if (!Array.isArray(parsed?.quotations)) {
      return { quotations: buildSeedQuotations() };
    }
    return parsed;
  } catch {
    return { quotations: buildSeedQuotations() };
  }
}

export async function hydrateQuotationStore(): Promise<void> {
  await hydratePgStore<QuotationStoreData>('quotations', readQuotationLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(QUOTATION_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf8');
  });
}

export function readQuotationStore(): QuotationStoreData {
  const cached = getCachedPgStore<QuotationStoreData>('quotations');
  if (cached && Array.isArray(cached.quotations)) {
    return cached;
  }
  return readQuotationLocalOrSeed();
}

function writeQuotationStore(store: QuotationStoreData): void {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  fs.writeFileSync(QUOTATION_STORAGE_FILE, JSON.stringify(store, null, 2), 'utf8');
  void persistPgStore('quotations', store);
}

function generateNextQuotationNumber(
  existingNumbers: string[],
  referenceDateStr?: string
): string {
  let dateObj = new Date();
  if (referenceDateStr && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateStr)) {
    const parsedDate = new Date(`${referenceDateStr}T00:00:00`);
    if (!Number.isNaN(parsedDate.getTime())) {
      dateObj = parsedDate;
    }
  }
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const prefix = `SO${yyyy}${mm}`;

  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num && num.startsWith(prefix)) {
      const tail = num.slice(prefix.length);
      if (/^\d+$/.test(tail)) {
        const parsed = parseInt(tail, 10);
        if (!Number.isNaN(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(5, '0');
  return `${prefix}${nextSeq}`;
}

function getActorQuotationPermissions(actor: ActorContext) {
  const isManager =
    actor.role === 'SUPER_ADMIN' || actor.role === 'OWNER' || actor.role === 'ADMIN';
  return {
    canEditDate: isManager,
    canEditPrice: isManager,
    canApprove: isManager,
    canViewInternalNotes: actor.role !== 'VIEWER',
    canSubmit: actor.role !== 'VIEWER',
  };
}

function sanitizeQuotationForActor(
  record: QuotationRecord,
  canViewInternalNotes: boolean
): QuotationRecord {
  if (canViewInternalNotes) return record;
  return {
    ...record,
    internalNotes: '',
  };
}

// Simple in-memory lock queue to prevent concurrent number collision on create
let numberSequenceMutex: Promise<void> = Promise.resolve();
function withSequenceLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = numberSequenceMutex.then(fn, fn);
  numberSequenceMutex = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function createQuotationsRouter(): Router {
  const router = Router();

  router.get('/config', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const business =
        (await fetchBusinessByScope(tenantId, businessId)) ||
        getBusinessIdentity(tenantId, businessId);

      const isPkp = Boolean(business.taxInfo?.isPkp);
      const availableTaxRates = isPkp
        ? [
            { rate: 11, label: 'PPN 11% (Standar PKP)' },
            { rate: 12, label: 'PPN 12%' },
            { rate: 0, label: 'Bebas Pajak / 0%' },
          ]
        : [{ rate: 0, label: 'Non-PKP (0%)' }];
      const defaultTaxRate = isPkp ? 11 : 0;

      const resolvedBranding = resolveBusinessBrandingProfile(business, 'QUOTATION');
      const config: QuotationBusinessConfig = {
        taxInfo: business.taxInfo,
        isPkp,
        defaultTaxRate,
        availableTaxRates,
        currency: 'IDR',
        approvalWorkflowEnabled: true,
        paymentMethods: [
          'Transfer Bank',
          'Virtual Account',
          'Tunai',
          'Kartu Kredit / Debit',
          'Cek / Giro',
        ],
        activeVouchers: ACTIVE_VOUCHER_PROGRAMS.filter((v) => v.isActive),
        permissions: getActorQuotationPermissions(actor),
        documentHeader: {
          logo: resolvedBranding.effective.documentLogo,
          usingZyvoraDefaultLogo: resolvedBranding.defaultsApplied.documentLogo,
          businessName: business.businessName,
          commercialName: business.commercialName,
          tagline: resolvedBranding.effective.tagline,
          primaryColor: resolvedBranding.effective.primaryColor,
          secondaryColor: resolvedBranding.effective.secondaryColor,
          address: business.headquartersAddress,
          contactEmail: business.contactEmail,
          contactPhone: business.contactPhone,
          website: business.website,
          taxInfo: business.taxInfo,
        },
      };

      res.json({ data: config, storageMode: getStorageMode() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat konfigurasi penawaran.',
      });
    }
  });

  router.get('/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readQuotationStore();
      const existingNumbers = store.quotations
        .filter((q) => q.tenantId === tenantId && q.businessId === businessId)
        .map((q) => q.quotationNumber);

      const supabase = getSupabaseAdminClient();
      if (supabase) {
        const { data, error } = await supabase
          .from('quotations')
          .select('quotation_number')
          .eq('tenant_id', tenantId)
          .eq('business_id', businessId);
        if (!error && data) {
          for (const row of data) {
            if (row.quotation_number) existingNumbers.push(String(row.quotation_number));
          }
        }
      }

      const quotationDateParam = String(req.query.quotationDate || '');
      const quotationNumber = generateNextQuotationNumber(
        existingNumbers,
        quotationDateParam
      );
      res.json({ quotationNumber });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor penawaran.',
      });
    }
  });

  router.get('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const search = String(req.query.search || '').trim().toLowerCase();
      const statusFilter = String(req.query.status || '').trim().toUpperCase();
      const perms = getActorQuotationPermissions(actor);

      const store = readQuotationStore();
      let list = store.quotations.filter(
        (q) => q.tenantId === tenantId && q.businessId === businessId
      );

      if (statusFilter && statusFilter !== 'ALL') {
        list = list.filter((q) => q.status === statusFilter);
      }

      if (search) {
        list = list.filter(
          (q) =>
            q.quotationNumber.toLowerCase().includes(search) ||
            q.customerName.toLowerCase().includes(search) ||
            (q.companyName || '').toLowerCase().includes(search) ||
            q.projectTitle.toLowerCase().includes(search) ||
            (q.salesPersonName || '').toLowerCase().includes(search)
        );
      }

      list = list
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((q) => sanitizeQuotationForActor(q, perms.canViewInternalNotes));

      res.json({ quotations: list, storage: getStorageMode() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar penawaran.',
      });
    }
  });

  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const perms = getActorQuotationPermissions(actor);
      const store = readQuotationStore();
      const found = store.quotations.find((q) => q.id === req.params.id);
      if (!found) {
        res.status(404).json({ error: 'Penawaran tidak ditemukan.' });
        return;
      }
      res.json({ quotation: sanitizeQuotationForActor(found, perms.canViewInternalNotes) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat detail penawaran.',
      });
    }
  });

  router.post('/', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const perms = getActorQuotationPermissions(actor);
      if (!perms.canSubmit) {
        res.status(403).json({ error: 'Anda tidak memiliki izin membuat penawaran.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;
      const body = (req.body || {}) as Partial<QuotationFormData> & {
        submitForApproval?: boolean;
      };

      const todayStr = new Date().toISOString().slice(0, 10);
      const quotationDate = perms.canEditDate
        ? String(body.quotationDate || todayStr)
        : todayStr;

      const desiredStatus: QuotationStatus = body.submitForApproval
        ? 'WAITING_APPROVAL'
        : 'DRAFT';

      const formPayload: QuotationFormData = {
        quotationNumber: String(body.quotationNumber || ''),
        quotationDate,
        validUntil: String(body.validUntil || ''),
        salesPersonId: String(body.salesPersonId || ''),
        salesPersonName: String(body.salesPersonName || ''),
        status: desiredStatus,
        referenceNumber: String(body.referenceNumber || '').trim(),
        customerId: String(body.customerId || ''),
        customerCode: String(body.customerCode || ''),
        customerType:
          body.customerType === 'EVENT'
            ? 'EVENT'
            : body.customerType === 'PERUSAHAAN'
            ? 'PERUSAHAAN'
            : 'INDIVIDU',
        customerName: String(body.customerName || ''),
        companyName: String(body.companyName || ''),
        customerContactId: String(body.customerContactId || ''),
        customerContactName: String(body.customerContactName || ''),
        customerEmail: String(body.customerEmail || ''),
        customerPhone: String(body.customerPhone || ''),
        customerAddress: String(body.customerAddress || ''),
        customerNpwp: String(body.customerNpwp || ''),
        projectTitle: String(body.projectTitle || '').trim(),
        eventStartDate: String(body.eventStartDate || ''),
        eventEndDate: String(body.eventEndDate || ''),
        eventStartTime: String(body.eventStartTime || '').trim(),
        eventEndTime: String(body.eventEndTime || '').trim(),
        eventDuration: String(body.eventDuration || '').trim(),
        projectLocation: String(body.projectLocation || '').trim(),
        eventProvince: String(body.eventProvince || '').trim(),
        eventRegency: String(body.eventRegency || '').trim(),
        eventDistrict: String(body.eventDistrict || '').trim(),
        eventVillage: String(body.eventVillage || '').trim(),
        eventPostalCode: String(body.eventPostalCode || '').trim(),
        eventAddressDetail: String(body.eventAddressDetail || '').trim(),
        eventParticipantCount:
          body.eventParticipantCount === '' ||
          body.eventParticipantCount === undefined ||
          body.eventParticipantCount === null
            ? ''
            : Math.max(0, Number(body.eventParticipantCount) || 0),
        eventLocationNotes: String(body.eventLocationNotes || '').trim(),
        items: Array.isArray(body.items) ? body.items : [],
        globalDiscountType: 'AMOUNT',
        globalDiscountValue: 0,
        globalDiscountMaxAmount: 0,
        voucherCode: String(body.voucherCode || '').trim(),
        voucherName: '',
        additionalCosts: Array.isArray(body.additionalCosts) ? body.additionalCosts : [],
        taxEnabled: true,
        paymentTerms: Array.isArray(body.paymentTerms) ? body.paymentTerms : [],
        paymentMethod: String(body.paymentMethod || 'Transfer Bank'),
        scheduleNotes: String(body.scheduleNotes || '').trim(),
        customerNotes: String(body.customerNotes || '').trim(),
        internalNotes: String(body.internalNotes || '').trim(),
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
      };

      const pricingRules = await resolveAuthoritativePricingRules({
        tenantId,
        businessId,
        voucherCode: formPayload.voucherCode,
        items: formPayload.items,
      });
      if (!pricingRules.ok) {
        res.status(400).json({ error: pricingRules.error });
        return;
      }

      formPayload.taxEnabled = pricingRules.taxEnabled;
      formPayload.voucherCode = pricingRules.voucherCode;
      formPayload.voucherName = pricingRules.voucherName;
      formPayload.globalDiscountType = pricingRules.globalDiscountType;
      formPayload.globalDiscountValue = pricingRules.globalDiscountValue;
      formPayload.globalDiscountMaxAmount = pricingRules.globalDiscountMaxAmount;

      const validation = validateQuotationForm(formPayload, { isCreate: true });
      if (!validation.isValid) {
        res.status(400).json({
          error: 'Validasi penawaran gagal. Periksa kembali field yang wajib diisi.',
          errors: validation.errors,
        });
        return;
      }

      const totals = calculateQuotationTotals({
        items: formPayload.items,
        globalDiscountType: formPayload.globalDiscountType,
        globalDiscountValue: formPayload.globalDiscountValue,
        globalDiscountMaxAmount: formPayload.globalDiscountMaxAmount,
        additionalCosts: formPayload.additionalCosts,
        taxEnabled: formPayload.taxEnabled,
      });

      const createdRecord = await withSequenceLock(async () => {
        const store = readQuotationStore();
        const existingNumbers = store.quotations
          .filter((q) => q.tenantId === tenantId && q.businessId === businessId)
          .map((q) => q.quotationNumber);

        const supabase = getSupabaseAdminClient();
        if (supabase) {
          const { data } = await supabase
            .from('quotations')
            .select('quotation_number')
            .eq('tenant_id', tenantId)
            .eq('business_id', businessId);
          if (data) {
            for (const r of data) {
              if (r.quotation_number) existingNumbers.push(String(r.quotation_number));
            }
          }
        }

        const quotationNumber = generateNextQuotationNumber(
          existingNumbers,
          formPayload.quotationDate
        );
        const timestamp = nowIso();
        const newId = `qtn-${crypto.randomUUID()}`;

        const record: QuotationRecord = {
          ...formPayload,
          id: newId,
          tenantId,
          businessId,
          quotationNumber,
          items: totals.itemsWithTotals,
          subtotal: totals.subtotal,
          totalItemDiscount: totals.totalItemDiscount,
          globalDiscountAmount: totals.globalDiscountAmount,
          totalDiscount: totals.totalDiscount,
          additionalCostTotal: totals.additionalCostTotal,
          dpp: totals.dpp,
          taxAmount: totals.taxAmount,
          grandTotal: totals.grandTotal,
          convertedToSoCode: null,
          statusHistory: [
            {
              id: `hist-${crypto.randomUUID()}`,
              fromStatus: null,
              toStatus: desiredStatus,
              changedBy: actor.name,
              changedByRole: actor.role,
              notes:
                desiredStatus === 'WAITING_APPROVAL'
                  ? 'Penawaran dibuat dan diajukan untuk persetujuan'
                  : 'Penawaran disimpan sebagai Draft',
              changedAt: timestamp,
            },
          ],
          createdBy: actor.name,
          createdAt: timestamp,
          updatedAt: timestamp,
        };

        store.quotations.unshift(record);
        writeQuotationStore(store);

        // Best-effort Supabase persistence if tables exist
        if (supabase) {
          const { error: insertErr } = await supabase.from('quotations').insert({
            id: record.id,
            tenant_id: record.tenantId,
            business_id: record.businessId,
            quotation_number: record.quotationNumber,
            quotation_date: record.quotationDate,
            valid_until: record.validUntil,
            sales_person_id: record.salesPersonId,
            sales_person_name: record.salesPersonName,
            status: record.status,
            reference_number: record.referenceNumber,
            customer_id: record.customerId,
            customer_code: record.customerCode,
            customer_name: record.customerName,
            company_name: record.companyName,
            customer_contact_id: record.customerContactId,
            customer_contact_name: record.customerContactName,
            customer_email: record.customerEmail,
            customer_phone: record.customerPhone,
            customer_address: record.customerAddress,
            customer_npwp: record.customerNpwp,
            project_title: record.projectTitle,
            event_start_date: record.eventStartDate || null,
            event_end_date: record.eventEndDate || null,
            project_location: record.projectLocation,
            subtotal: record.subtotal,
            total_item_discount: record.totalItemDiscount,
            global_discount_type: record.globalDiscountType,
            global_discount_value: record.globalDiscountValue,
            global_discount_amount: record.globalDiscountAmount,
            total_discount: record.totalDiscount,
            additional_costs: record.additionalCosts,
            additional_cost_total: record.additionalCostTotal,
            tax_enabled: record.taxEnabled,
            dpp: record.dpp,
            tax_amount: record.taxAmount,
            grand_total: record.grandTotal,
            payment_terms: record.paymentTerms,
            payment_method: record.paymentMethod,
            schedule_notes: record.scheduleNotes,
            customer_notes: record.customerNotes,
            internal_notes: record.internalNotes,
            created_by: record.createdBy,
            created_at: record.createdAt,
            updated_at: record.updatedAt,
          });
          if (!insertErr && record.items.length > 0) {
            await supabase.from('quotation_items').insert(
              record.items.map((it) => ({
                quotation_id: record.id,
                product_id: it.productId,
                product_code: it.productCode,
                item_name: it.itemName,
                description: it.description,
                item_type: it.itemType,
                quantity: it.quantity,
                unit: it.unit,
                unit_price: it.unitPrice,
                discount_type: it.discountType,
                discount_value: it.discountValue,
                discount_amount: it.discountAmount,
                tax_rate: it.taxRate,
                subtotal: it.subtotal,
                sort_order: it.sortOrder,
              }))
            );
          }
        }

        return record;
      });

      res.status(201).json({
        quotation: sanitizeQuotationForActor(createdRecord, perms.canViewInternalNotes),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan penawaran.',
      });
    }
  });

  router.put('/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const perms = getActorQuotationPermissions(actor);
      if (!perms.canSubmit) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah penawaran.' });
        return;
      }

      const store = readQuotationStore();
      const idx = store.quotations.findIndex((q) => q.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Penawaran tidak ditemukan.' });
        return;
      }

      const existing = store.quotations[idx];
      const body = (req.body || {}) as Partial<QuotationFormData> & {
        submitForApproval?: boolean;
      };

      const nextStatus: QuotationStatus = body.submitForApproval
        ? 'WAITING_APPROVAL'
        : ((body.status as QuotationStatus) || existing.status);

      const allowedNext = QUOTATION_STATUS_TRANSITIONS[existing.status] || [existing.status];
      if (!allowedNext.includes(nextStatus)) {
        res.status(400).json({
          error: `Perubahan status dari ${existing.status} ke ${nextStatus} tidak diizinkan oleh alur kerja.`,
        });
        return;
      }

      if (
        (nextStatus === 'APPROVED' || nextStatus === 'REJECTED') &&
        nextStatus !== existing.status &&
        !perms.canApprove
      ) {
        res.status(403).json({
          error: 'Anda tidak memiliki izin untuk menyetujui atau menolak penawaran.',
        });
        return;
      }

      const updatedPayload: QuotationFormData = {
        ...existing,
        ...body,
        // Nomor penawaran tidak boleh berubah saat diedit
        quotationNumber: existing.quotationNumber,
        quotationDate: perms.canEditDate
          ? String(body.quotationDate || existing.quotationDate)
          : existing.quotationDate,
        status: nextStatus,
        eventStartTime:
          body.eventStartTime !== undefined
            ? String(body.eventStartTime || '').trim()
            : existing.eventStartTime || '',
        eventEndTime:
          body.eventEndTime !== undefined
            ? String(body.eventEndTime || '').trim()
            : existing.eventEndTime || '',
        eventDuration:
          body.eventDuration !== undefined
            ? String(body.eventDuration || '').trim()
            : existing.eventDuration || '',
        projectLocation:
          body.projectLocation !== undefined
            ? String(body.projectLocation || '').trim()
            : existing.projectLocation || '',
        eventProvince:
          body.eventProvince !== undefined
            ? String(body.eventProvince || '').trim()
            : existing.eventProvince || '',
        eventRegency:
          body.eventRegency !== undefined
            ? String(body.eventRegency || '').trim()
            : existing.eventRegency || '',
        eventDistrict:
          body.eventDistrict !== undefined
            ? String(body.eventDistrict || '').trim()
            : existing.eventDistrict || '',
        eventVillage:
          body.eventVillage !== undefined
            ? String(body.eventVillage || '').trim()
            : existing.eventVillage || '',
        eventPostalCode:
          body.eventPostalCode !== undefined
            ? String(body.eventPostalCode || '').trim()
            : existing.eventPostalCode || '',
        eventAddressDetail:
          body.eventAddressDetail !== undefined
            ? String(body.eventAddressDetail || '').trim()
            : existing.eventAddressDetail || '',
        eventParticipantCount:
          body.eventParticipantCount === '' || body.eventParticipantCount === null
            ? ''
            : body.eventParticipantCount !== undefined
            ? Math.max(0, Number(body.eventParticipantCount) || 0)
            : existing.eventParticipantCount ?? '',
        eventLocationNotes:
          body.eventLocationNotes !== undefined
            ? String(body.eventLocationNotes || '').trim()
            : existing.eventLocationNotes || '',
        items: Array.isArray(body.items) ? body.items : existing.items,
        additionalCosts: Array.isArray(body.additionalCosts)
          ? body.additionalCosts
          : existing.additionalCosts,
        paymentTerms: Array.isArray(body.paymentTerms)
          ? body.paymentTerms
          : existing.paymentTerms,
        attachments: Array.isArray(body.attachments) ? body.attachments : existing.attachments,
        internalNotes: perms.canViewInternalNotes
          ? String(body.internalNotes ?? existing.internalNotes)
          : existing.internalNotes,
      };

      const pricingRules = await resolveAuthoritativePricingRules({
        tenantId: existing.tenantId,
        businessId: existing.businessId,
        voucherCode:
          body.voucherCode !== undefined ? String(body.voucherCode || '') : existing.voucherCode,
        items: updatedPayload.items,
      });
      if (!pricingRules.ok) {
        res.status(400).json({ error: pricingRules.error });
        return;
      }

      updatedPayload.taxEnabled = pricingRules.taxEnabled;
      updatedPayload.voucherCode = pricingRules.voucherCode;
      updatedPayload.voucherName = pricingRules.voucherName;
      updatedPayload.globalDiscountType = pricingRules.globalDiscountType;
      updatedPayload.globalDiscountValue = pricingRules.globalDiscountValue;
      updatedPayload.globalDiscountMaxAmount = pricingRules.globalDiscountMaxAmount;

      const validation = validateQuotationForm(updatedPayload, { isCreate: false });
      if (!validation.isValid) {
        res.status(400).json({
          error: 'Validasi penawaran gagal.',
          errors: validation.errors,
        });
        return;
      }

      const totals = calculateQuotationTotals({
        items: updatedPayload.items,
        globalDiscountType: updatedPayload.globalDiscountType,
        globalDiscountValue: updatedPayload.globalDiscountValue,
        globalDiscountMaxAmount: updatedPayload.globalDiscountMaxAmount,
        additionalCosts: updatedPayload.additionalCosts,
        taxEnabled: updatedPayload.taxEnabled,
      });

      const timestamp = nowIso();
      const history = [...existing.statusHistory];
      if (nextStatus !== existing.status) {
        history.push({
          id: `hist-${crypto.randomUUID()}`,
          fromStatus: existing.status,
          toStatus: nextStatus,
          changedBy: actor.name,
          changedByRole: actor.role,
          notes:
            nextStatus === 'WAITING_APPROVAL'
              ? 'Diajukan untuk persetujuan'
              : `Status diubah menjadi ${nextStatus}`,
          changedAt: timestamp,
        });
      }

      const updatedRecord: QuotationRecord = {
        ...existing,
        ...updatedPayload,
        quotationNumber: existing.quotationNumber,
        items: totals.itemsWithTotals,
        subtotal: totals.subtotal,
        totalItemDiscount: totals.totalItemDiscount,
        globalDiscountAmount: totals.globalDiscountAmount,
        totalDiscount: totals.totalDiscount,
        additionalCostTotal: totals.additionalCostTotal,
        dpp: totals.dpp,
        taxAmount: totals.taxAmount,
        grandTotal: totals.grandTotal,
        statusHistory: history,
        updatedAt: timestamp,
      };

      store.quotations[idx] = updatedRecord;
      writeQuotationStore(store);

      res.json({
        quotation: sanitizeQuotationForActor(updatedRecord, perms.canViewInternalNotes),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui penawaran.',
      });
    }
  });

  router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const perms = getActorQuotationPermissions(actor);
      if (!perms.canSubmit) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah status penawaran.' });
        return;
      }

      const store = readQuotationStore();
      const idx = store.quotations.findIndex((q) => q.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Penawaran tidak ditemukan.' });
        return;
      }

      const existing = store.quotations[idx];
      const nextStatus = String(req.body?.status || '').trim().toUpperCase() as QuotationStatus;
      const notes = String(req.body?.notes || '').trim();

      const allowedNext = QUOTATION_STATUS_TRANSITIONS[existing.status] || [];
      if (!allowedNext.includes(nextStatus)) {
        res.status(400).json({
          error: `Transisi status dari ${existing.status} ke ${nextStatus} tidak diizinkan.`,
        });
        return;
      }

      if ((nextStatus === 'APPROVED' || nextStatus === 'REJECTED') && !perms.canApprove) {
        res.status(403).json({
          error: 'Hanya Admin / Owner / Super Admin yang dapat menyetujui atau menolak penawaran.',
        });
        return;
      }

      const timestamp = nowIso();
      const updatedRecord: QuotationRecord = {
        ...existing,
        status: nextStatus,
        statusHistory: [
          ...existing.statusHistory,
          {
            id: `hist-${crypto.randomUUID()}`,
            fromStatus: existing.status,
            toStatus: nextStatus,
            changedBy: actor.name,
            changedByRole: actor.role,
            notes: notes || `Status diubah menjadi ${nextStatus}`,
            changedAt: timestamp,
          },
        ],
        updatedAt: timestamp,
      };

      store.quotations[idx] = updatedRecord;
      writeQuotationStore(store);

      res.json({
        quotation: sanitizeQuotationForActor(updatedRecord, perms.canViewInternalNotes),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengubah status penawaran.',
      });
    }
  });

  router.post('/:id/convert-to-so', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const perms = getActorQuotationPermissions(actor);
      if (!perms.canSubmit) {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengonversi penawaran ke SO.' });
        return;
      }

      const store = readQuotationStore();
      const idx = store.quotations.findIndex((q) => q.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Penawaran tidak ditemukan.' });
        return;
      }

      const existing = store.quotations[idx];
      if (existing.status === 'REJECTED' || existing.status === 'CANCELLED' || existing.status === 'EXPIRED') {
        res.status(400).json({
          error: `Penawaran berstatus ${existing.status} tidak dapat dikonversi ke Pesanan Penjualan.`,
        });
        return;
      }

      const requestedCode = String(req.body?.soCode || '').trim();
      const createdSo = upsertSalesOrderFromQuotation(existing, actor.name, {
        explicitCode: requestedCode || undefined,
      });
      const soCode = createdSo.code;
      const timestamp = nowIso();

      const updatedRecord: QuotationRecord = {
        ...existing,
        status: 'ACCEPTED',
        convertedToSoCode: soCode,
        statusHistory: [
          ...existing.statusHistory,
          {
            id: `hist-${crypto.randomUUID()}`,
            fromStatus: existing.status,
            toStatus: 'ACCEPTED',
            changedBy: actor.name,
            changedByRole: actor.role,
            notes: `Dikonversi menjadi Pesanan Penjualan (${soCode})`,
            changedAt: timestamp,
          },
        ],
        updatedAt: timestamp,
      };

      store.quotations[idx] = updatedRecord;
      writeQuotationStore(store);

      res.json({
        quotation: sanitizeQuotationForActor(updatedRecord, perms.canViewInternalNotes),
        salesOrder: createdSo,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengonversi penawaran ke Sales Order.',
      });
    }
  });

  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const perms = getActorQuotationPermissions(actor);
      if (!perms.canSubmit) {
        res.status(403).json({ error: 'Anda tidak memiliki izin menghapus penawaran.' });
        return;
      }

      const store = readQuotationStore();
      const idx = store.quotations.findIndex((q) => q.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Penawaran tidak ditemukan.' });
        return;
      }

      store.quotations.splice(idx, 1);
      writeQuotationStore(store);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus penawaran.',
      });
    }
  });

  return router;
}
