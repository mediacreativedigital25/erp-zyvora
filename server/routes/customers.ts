import { Router, type Request, type Response } from 'express';
import { getSupabaseAdminClient } from '../utils/supabaseClient';

export interface CustomerContact {
  id: string;
  name: string;
  position?: string;
  email?: string;
  phone?: string;
  isPrimary?: boolean;
}

export interface CustomerRecord {
  id: string;
  tenantId: string;
  businessId: string;
  customerCode: string; // Exactly 5 chars: 1 digit + 1 uppercase letter + 3 digits (e.g. 1A007)
  customerType: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  customerName: string;
  displayName: string;
  customerGroup: string;
  customerSource: string;
  customerStatus: 'ACTIVE' | 'INACTIVE';
  tags: string[];
  phoneNumber: string;
  whatsappNumber: string;
  email: string;
  alternativePhone: string;
  website: string;
  socialMedia: string;
  gender?: string;
  dateOfBirth?: string;
  identityType?: string;
  identityNumber?: string;
  occupation?: string;
  companyWorkplace?: string;
  companyName?: string;
  businessType?: string;
  industry?: string;
  npwp?: string;
  companyWebsite?: string;
  companySize?: string;
  contactPerson?: string;
  position?: string;
  contacts?: CustomerContact[];
  assignedEmployeeId?: string; // PIC Penanggung Jawab
  addresses: any[];
  paymentTerm: string;
  creditLimit: number;
  taxStatus: string;
  taxNumber: string;
  defaultCurrency: string;
  priceCategory: string;
  preferredPaymentMethod: string;
  preferredContactMethod: string;
  preferredLanguage: string;
  preferredCommunicationTime: string;
  marketingConsent: boolean;
  specialInstructions: string;
  internalNotes: string;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_CUSTOMERS: CustomerRecord[] = [
  {
    id: 'cust-01',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    customerCode: '1A007',
    customerType: 'INDIVIDU',
    customerName: 'Dr. Aris Nugraha',
    displayName: 'Dr. Aris (Sentosa)',
    customerGroup: 'VIP Enterprise',
    customerSource: 'Referral',
    customerStatus: 'ACTIVE',
    tags: ['vip', 'medis'],
    phoneNumber: '081234567890',
    whatsappNumber: '081234567890',
    email: 'aris@sentosa.med',
    alternativePhone: '',
    website: '',
    socialMedia: '',
    gender: 'LAKI_LAKI',
    dateOfBirth: '1980-05-12',
    identityType: 'KTP',
    identityNumber: '3171234567890001',
    occupation: 'Dokter Spesialis',
    companyWorkplace: 'RS Sentosa Medica',
    companyName: 'RS Sentosa Medica',
    npwp: '01.234.567.8-011.000',
    contactPerson: 'Dr. Aris Nugraha',
    contacts: [
      {
        id: 'pic-01-a',
        name: 'Dr. Aris Nugraha',
        position: 'Direktur Medis',
        email: 'aris@sentosa.med',
        phone: '081234567890',
        isPrimary: true,
      },
    ],
    assignedEmployeeId: 'emp10001-1111-4111-8111-111111111001',
    addresses: [
      {
        id: 'addr-01',
        addressLabel: 'Kantor Utama',
        addressType: 'UTAMA',
        address: 'Jl. HR Rasuna Said Kav. C-22, Kuningan',
        city: 'Jakarta Selatan',
        province: 'DKI Jakarta',
        postalCode: '12940',
        country: 'Indonesia',
        isPrimary: true,
      },
    ],
    paymentTerm: 'NET 30',
    creditLimit: 50000000,
    taxStatus: 'PKP',
    taxNumber: '01.234.567.8-011.000',
    defaultCurrency: 'IDR',
    priceCategory: 'Harga VIP',
    preferredPaymentMethod: 'Transfer Bank',
    preferredContactMethod: 'WhatsApp',
    preferredLanguage: 'Bahasa Indonesia',
    preferredCommunicationTime: 'Jam Kerja (09:00 - 17:00)',
    marketingConsent: true,
    specialInstructions: '',
    internalNotes: 'Klien VIP.',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'cust-02',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    customerCode: '2B015',
    customerType: 'PERUSAHAAN',
    customerName: 'PT Global Kreasi Mandiri',
    displayName: 'Global Kreasi Mandiri',
    customerGroup: 'Corporate',
    customerSource: 'Direct Sales',
    customerStatus: 'ACTIVE',
    tags: ['corporate', 'gala'],
    phoneNumber: '0215550188',
    whatsappNumber: '081898765432',
    email: 'procurement@globalkreasi.co.id',
    alternativePhone: '081122334455',
    website: 'https://globalkreasi.co.id',
    socialMedia: '',
    companyName: 'PT Global Kreasi Mandiri',
    businessType: 'PT',
    industry: 'Kreatif & Event Management',
    npwp: '02.456.789.1-012.000',
    contactPerson: 'Siti Rahmawati, S.E.',
    position: 'Head of Procurement',
    contacts: [
      {
        id: 'pic-02-a',
        name: 'Siti Rahmawati, S.E.',
        position: 'Head of Procurement',
        email: 'siti@globalkreasi.co.id',
        phone: '081898765432',
        isPrimary: true,
      },
      {
        id: 'pic-02-b',
        name: 'Dimas Pratama',
        position: 'Event Producer',
        email: 'dimas@globalkreasi.co.id',
        phone: '081377889900',
        isPrimary: false,
      },
    ],
    assignedEmployeeId: 'emp10002-1111-4111-8111-111111111002',
    addresses: [
      {
        id: 'addr-02',
        addressLabel: 'Gedung Operasional',
        addressType: 'UTAMA',
        address: 'Jl. Jend. Sudirman Kav. 45-46, Karet Semanggi',
        city: 'Jakarta Selatan',
        province: 'DKI Jakarta',
        postalCode: '12930',
        country: 'Indonesia',
        isPrimary: true,
      },
    ],
    paymentTerm: 'NET 14',
    creditLimit: 150000000,
    taxStatus: 'PKP',
    taxNumber: '02.456.789.1-012.000',
    defaultCurrency: 'IDR',
    priceCategory: 'Harga Corporate',
    preferredPaymentMethod: 'Transfer Bank',
    preferredContactMethod: 'Email',
    preferredLanguage: 'Bahasa Indonesia',
    preferredCommunicationTime: 'Jam Kerja (09:00 - 17:00)',
    marketingConsent: true,
    specialInstructions: 'Sertakan faktur pajak standar.',
    internalNotes: 'Corporate client tetap.',
    createdAt: '2026-11-01T08:05:00.000Z',
    updatedAt: '2026-11-01T08:05:00.000Z',
  },
  {
    id: 'cust-03',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    customerCode: '3C042',
    customerType: 'EVENT',
    customerName: 'Budi Santoso & Nadia',
    displayName: 'Budi & Nadia Wedding',
    customerGroup: 'Event & Wedding',
    customerSource: 'Instagram',
    customerStatus: 'ACTIVE',
    tags: ['wedding', 'ballroom'],
    phoneNumber: '081299887766',
    whatsappNumber: '081299887766',
    email: 'budi.nadia@eventmail.id',
    alternativePhone: '',
    website: '',
    socialMedia: '@budinadia',
    companyName: '',
    npwp: '',
    contactPerson: 'Budi Santoso',
    position: 'Klien Event',
    contacts: [
      {
        id: 'pic-03-a',
        name: 'Budi Santoso',
        position: 'Mempelai / PIC Utama',
        email: 'budi.nadia@eventmail.id',
        phone: '081299887766',
        isPrimary: true,
      },
      {
        id: 'pic-03-b',
        name: 'Nadia Putri',
        position: 'Co-PIC Event',
        email: 'nadia.putri@eventmail.id',
        phone: '081299887700',
        isPrimary: false,
      },
    ],
    assignedEmployeeId: 'emp10001-1111-4111-8111-111111111001',
    addresses: [
      {
        id: 'addr-03',
        addressLabel: 'Alamat Domisili',
        addressType: 'UTAMA',
        address: 'Jl. Kemang Raya No. 88B',
        city: 'Jakarta Selatan',
        province: 'DKI Jakarta',
        postalCode: '12730',
        country: 'Indonesia',
        isPrimary: true,
      },
    ],
    paymentTerm: 'DP 50%',
    creditLimit: 100000000,
    taxStatus: 'NON_PKP',
    taxNumber: '',
    defaultCurrency: 'IDR',
    priceCategory: 'Harga Umum',
    preferredPaymentMethod: 'Transfer Bank',
    preferredContactMethod: 'WhatsApp',
    preferredLanguage: 'Bahasa Indonesia',
    preferredCommunicationTime: 'Fleksibel',
    marketingConsent: true,
    specialInstructions: 'Loading dekorasi H-1 malam.',
    internalNotes: 'Event wedding 500 pax.',
    createdAt: '2026-11-01T08:10:00.000Z',
    updatedAt: '2026-11-01T08:10:00.000Z',
  },
];

let memoryCustomers: CustomerRecord[] = DEFAULT_CUSTOMERS.map((c) => ({ ...c }));

function mapSupabaseCustomerRow(row: any): CustomerRecord {
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    businessId: String(row.business_id),
    customerCode: String(row.customer_code),
    customerType:
      row.customer_type === 'PERUSAHAAN'
        ? 'PERUSAHAAN'
        : row.customer_type === 'EVENT'
        ? 'EVENT'
        : 'INDIVIDU',
    customerName: String(row.customer_name || ''),
    displayName: String(row.display_name || ''),
    customerGroup: String(row.customer_group || 'Corporate'),
    customerSource: String(row.customer_source || 'Referral'),
    customerStatus: row.customer_status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    tags: Array.isArray(row.tags) ? row.tags : [],
    phoneNumber: String(row.phone_number || ''),
    whatsappNumber: String(row.whatsapp_number || ''),
    email: String(row.email || ''),
    alternativePhone: String(row.alternative_phone || ''),
    website: String(row.website || ''),
    socialMedia: String(row.social_media || ''),
    gender: row.gender || undefined,
    dateOfBirth: row.date_of_birth || undefined,
    identityType: row.identity_type || undefined,
    identityNumber: row.identity_number || undefined,
    occupation: row.occupation || undefined,
    companyWorkplace: row.company_workplace || undefined,
    companyName: row.company_name || undefined,
    businessType: row.business_type || undefined,
    industry: row.industry || undefined,
    npwp: row.npwp || undefined,
    companyWebsite: row.company_website || undefined,
    companySize: row.company_size || undefined,
    contactPerson: row.contact_person || undefined,
    position: row.position || undefined,
    contacts: Array.isArray(row.contacts) ? row.contacts : [],
    assignedEmployeeId: row.assigned_employee_id || undefined,
    addresses: Array.isArray(row.addresses) ? row.addresses : [],
    paymentTerm: String(row.payment_term || 'NET 30'),
    creditLimit: Number(row.credit_limit || 0),
    taxStatus: String(row.tax_status || 'PKP'),
    taxNumber: String(row.tax_number || ''),
    defaultCurrency: String(row.default_currency || 'IDR'),
    priceCategory: String(row.price_category || 'Harga Umum'),
    preferredPaymentMethod: String(row.preferred_payment_method || 'Transfer Bank'),
    preferredContactMethod: String(row.preferred_contact_method || 'WhatsApp'),
    preferredLanguage: String(row.preferred_language || 'Bahasa Indonesia'),
    preferredCommunicationTime: String(row.preferred_communication_time || 'Jam Kerja'),
    marketingConsent: Boolean(row.marketing_consent),
    specialInstructions: String(row.special_instructions || ''),
    internalNotes: String(row.internal_notes || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function toSupabaseCustomerRow(record: CustomerRecord): Record<string, unknown> {
  return {
    id: record.id,
    tenant_id: record.tenantId,
    business_id: record.businessId,
    customer_code: record.customerCode,
    customer_type: record.customerType,
    customer_name: record.customerName,
    display_name: record.displayName,
    customer_group: record.customerGroup,
    customer_source: record.customerSource,
    customer_status: record.customerStatus,
    tags: record.tags || [],
    phone_number: record.phoneNumber,
    whatsapp_number: record.whatsappNumber,
    email: record.email,
    alternative_phone: record.alternativePhone,
    website: record.website,
    social_media: record.socialMedia,
    gender: record.gender || null,
    date_of_birth: record.dateOfBirth || null,
    identity_type: record.identityType || null,
    identity_number: record.identityNumber || null,
    occupation: record.occupation || null,
    company_workplace: record.companyWorkplace || null,
    company_name: record.companyName || null,
    business_type: record.businessType || null,
    industry: record.industry || null,
    npwp: record.npwp || null,
    company_website: record.companyWebsite || null,
    company_size: record.companySize || null,
    contact_person: record.contactPerson || null,
    position: record.position || null,
    contacts: record.contacts || [],
    assigned_employee_id: record.assignedEmployeeId || null,
    addresses: record.addresses || [],
    payment_term: record.paymentTerm,
    credit_limit: record.creditLimit,
    tax_status: record.taxStatus,
    tax_number: record.taxNumber,
    default_currency: record.defaultCurrency,
    price_category: record.priceCategory,
    preferred_payment_method: record.preferredPaymentMethod,
    preferred_contact_method: record.preferredContactMethod,
    preferred_language: record.preferredLanguage,
    preferred_communication_time: record.preferredCommunicationTime,
    marketing_consent: record.marketingConsent,
    special_instructions: record.specialInstructions,
    internal_notes: record.internalNotes,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  };
}

function upsertMemoryCustomer(record: CustomerRecord): void {
  const idx = memoryCustomers.findIndex((c) => c.id === record.id);
  if (idx >= 0) {
    memoryCustomers[idx] = record;
  } else {
    memoryCustomers.unshift(record);
  }
}

export async function hydrateCustomersCache(): Promise<void> {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return;

  try {
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[customers] Gagal memuat cache pelanggan dari Supabase:', error.message);
      return;
    }

    if (!data || data.length === 0) {
      const seedRows = DEFAULT_CUSTOMERS.map((c) => toSupabaseCustomerRow(c));
      const { error: seedError } = await supabase
        .from('customers')
        .upsert(seedRows, { onConflict: 'id' });
      if (seedError) {
        console.warn('[customers] Gagal melakukan seed awal pelanggan:', seedError.message);
        return;
      }
      memoryCustomers = DEFAULT_CUSTOMERS.map((c) => ({ ...c }));
      return;
    }

    memoryCustomers = data.map(mapSupabaseCustomerRow);
  } catch (err) {
    console.warn(
      '[customers] Exception saat hidrasi cache pelanggan:',
      err instanceof Error ? err.message : err
    );
  }
}

// Generator for 5-char code: 1 digit + 1 uppercase letter + 3 digits (e.g. 1A007)
function generateCustomerCode(existingCodes: string[]): string {
  const digits = '0123456789';
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  for (let attempt = 0; attempt < 1000; attempt++) {
    const d1 = digits.charAt(Math.floor(Math.random() * digits.length));
    const l1 = letters.charAt(Math.floor(Math.random() * letters.length));
    const d2 = digits.charAt(Math.floor(Math.random() * digits.length));
    const d3 = digits.charAt(Math.floor(Math.random() * digits.length));
    const d4 = digits.charAt(Math.floor(Math.random() * digits.length));
    const code = `${d1}${l1}${d2}${d3}${d4}`;

    if (!existingCodes.includes(code)) {
      return code;
    }
  }
  return '9Z999';
}

export function createCustomersRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    const tenantId = String(req.query.tenantId || '').trim();
    const businessId = String(req.query.businessId || '').trim();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      let query = supabase.from('customers').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      if (businessId) query = query.eq('business_id', businessId);
      const { data, error } = await query.order('created_at', { ascending: false });
      if (error) {
        res.status(500).json({
          error: 'Gagal mengambil daftar pelanggan dari database live.',
          detail: error.message,
        });
        return;
      }

      const list: CustomerRecord[] = (data || []).map(mapSupabaseCustomerRow);
      for (const rec of list) {
        upsertMemoryCustomer(rec);
      }
      res.json({ customers: list, storage: 'SUPABASE' });
      return;
    }

    let list = memoryCustomers;
    if (tenantId) list = list.filter((c) => c.tenantId === tenantId);
    if (businessId) list = list.filter((c) => c.businessId === businessId);
    res.json({ customers: list, storage: 'LOCAL_FALLBACK' });
  });

  router.get('/code/generate', async (req: Request, res: Response) => {
    const tenantId = String(req.query.tenantId || '').trim();
    const businessId = String(req.query.businessId || '').trim();

    const supabase = getSupabaseAdminClient();
    let existingCodes: string[] = [];

    if (supabase) {
      let query = supabase.from('customers').select('customer_code');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      if (businessId) query = query.eq('business_id', businessId);
      const { data, error } = await query;
      if (error) {
        res.status(500).json({ error: 'Gagal memeriksa kode pelanggan di database live.' });
        return;
      }
      if (data) {
        existingCodes = data.map((r: any) => String(r.customer_code));
      }
    } else {
      existingCodes = memoryCustomers
        .filter((c) => (!tenantId || c.tenantId === tenantId) && (!businessId || c.businessId === businessId))
        .map((c) => c.customerCode);
    }

    const newCode = generateCustomerCode(existingCodes);
    res.json({ customerCode: newCode });
  });

  router.post('/', async (req: Request, res: Response) => {
    const body = req.body || {};
    const tenantId = String(body.tenantId || '11111111-1111-4111-8111-111111111111').trim();
    const businessId = String(body.businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f').trim();

    const customerName = String(body.customerName || '').trim();
    if (!customerName) {
      res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
      return;
    }

    const supabase = getSupabaseAdminClient();
    let existingCodes: string[] = [];
    if (supabase) {
      const { data, error } = await supabase
        .from('customers')
        .select('customer_code')
        .eq('tenant_id', tenantId)
        .eq('business_id', businessId);
      if (error) {
        res.status(500).json({ error: 'Gagal memvalidasi kode pelanggan di database live.' });
        return;
      }
      if (data) existingCodes = data.map((r: any) => String(r.customer_code));
    } else {
      existingCodes = memoryCustomers.map((c) => c.customerCode);
    }

    let customerCode = String(body.customerCode || '').trim().toUpperCase();
    if (!customerCode || customerCode.length !== 5 || !/^[0-9][A-Z][0-9]{3}$/.test(customerCode)) {
      customerCode = generateCustomerCode(existingCodes);
    } else if (existingCodes.includes(customerCode)) {
      customerCode = generateCustomerCode(existingCodes);
    }

    const now = new Date().toISOString();
    const newRecord: CustomerRecord = {
      id: `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId,
      businessId,
      customerCode,
      customerType:
        body.customerType === 'PERUSAHAAN'
          ? 'PERUSAHAAN'
          : body.customerType === 'EVENT'
          ? 'EVENT'
          : 'INDIVIDU',
      customerName,
      displayName: String(body.displayName || '').trim(),
      customerGroup: String(body.customerGroup || 'Corporate').trim(),
      customerSource: String(body.customerSource || 'Referral').trim(),
      customerStatus: body.customerStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      tags: Array.isArray(body.tags) ? body.tags : [],
      phoneNumber: String(body.phoneNumber || '').trim(),
      whatsappNumber: String(body.whatsappNumber || '').trim(),
      email: String(body.email || '').trim(),
      alternativePhone: String(body.alternativePhone || '').trim(),
      website: String(body.website || '').trim(),
      socialMedia: String(body.socialMedia || '').trim(),
      gender: body.gender,
      dateOfBirth: body.dateOfBirth,
      identityType: body.identityType,
      identityNumber: body.identityNumber,
      occupation: body.occupation,
      companyWorkplace: body.companyWorkplace,
      companyName: body.companyName,
      businessType: body.businessType,
      industry: body.industry,
      npwp: body.npwp,
      companyWebsite: body.companyWebsite,
      companySize: body.companySize,
      contactPerson: body.contactPerson,
      position: body.position,
      contacts: Array.isArray(body.contacts) ? body.contacts : [],
      assignedEmployeeId: body.assignedEmployeeId || undefined,
      addresses: Array.isArray(body.addresses) ? body.addresses : [],
      paymentTerm: body.paymentTerm || 'NET 30',
      creditLimit: Number(body.creditLimit || 50000000),
      taxStatus: body.taxStatus || 'PKP',
      taxNumber: body.taxNumber || '',
      defaultCurrency: body.defaultCurrency || 'IDR',
      priceCategory: body.priceCategory || 'Harga Umum',
      preferredPaymentMethod: body.preferredPaymentMethod || 'Transfer Bank',
      preferredContactMethod: body.preferredContactMethod || 'WhatsApp',
      preferredLanguage: body.preferredLanguage || 'Bahasa Indonesia',
      preferredCommunicationTime: body.preferredCommunicationTime || 'Jam Kerja',
      marketingConsent: body.marketingConsent !== undefined ? Boolean(body.marketingConsent) : true,
      specialInstructions: String(body.specialInstructions || ''),
      internalNotes: String(body.internalNotes || ''),
      createdAt: now,
      updatedAt: now,
    };

    if (supabase) {
      const { error } = await supabase.from('customers').insert(toSupabaseCustomerRow(newRecord));
      if (error) {
        res.status(500).json({
          error: 'Gagal menyimpan pelanggan ke database live.',
          detail: error.message,
        });
        return;
      }
      upsertMemoryCustomer(newRecord);
      res.status(201).json({ customer: newRecord, storage: 'SUPABASE' });
      return;
    }

    upsertMemoryCustomer(newRecord);
    res.status(201).json({ customer: newRecord, storage: 'LOCAL_FALLBACK' });
  });

  router.put('/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const body = req.body || {};
    if (!id) {
      res.status(400).json({ error: 'ID pelanggan wajib diisi.' });
      return;
    }

    const customerName = String(body.customerName || '').trim();
    if (!customerName) {
      res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
      return;
    }

    const supabase = getSupabaseAdminClient();
    const now = new Date().toISOString();

    if (supabase) {
      const { data: existingRow, error: findErr } = await supabase
        .from('customers')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (findErr) {
        res.status(500).json({ error: 'Gagal memeriksa data pelanggan.', detail: findErr.message });
        return;
      }
      if (!existingRow) {
        res.status(404).json({ error: 'Data pelanggan tidak ditemukan.' });
        return;
      }

      const existing = mapSupabaseCustomerRow(existingRow);
      const updatedRecord: CustomerRecord = {
        ...existing,
        customerType:
          body.customerType === 'PERUSAHAAN'
            ? 'PERUSAHAAN'
            : body.customerType === 'EVENT'
            ? 'EVENT'
            : 'INDIVIDU',
        customerName,
        displayName: String(body.displayName ?? existing.displayName).trim(),
        customerGroup: String(body.customerGroup ?? existing.customerGroup).trim(),
        customerSource: String(body.customerSource ?? existing.customerSource).trim(),
        customerStatus: body.customerStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        tags: Array.isArray(body.tags) ? body.tags : existing.tags,
        phoneNumber: String(body.phoneNumber ?? existing.phoneNumber).trim(),
        whatsappNumber: String(body.whatsappNumber ?? existing.whatsappNumber).trim(),
        email: String(body.email ?? existing.email).trim(),
        alternativePhone: String(body.alternativePhone ?? existing.alternativePhone).trim(),
        website: String(body.website ?? existing.website).trim(),
        socialMedia: String(body.socialMedia ?? existing.socialMedia).trim(),
        gender: body.gender ?? existing.gender,
        dateOfBirth: body.dateOfBirth ?? existing.dateOfBirth,
        identityType: body.identityType ?? existing.identityType,
        identityNumber: body.identityNumber ?? existing.identityNumber,
        occupation: body.occupation ?? existing.occupation,
        companyWorkplace: body.companyWorkplace ?? existing.companyWorkplace,
        companyName: body.companyName ?? existing.companyName,
        businessType: body.businessType ?? existing.businessType,
        industry: body.industry ?? existing.industry,
        npwp: body.npwp ?? existing.npwp,
        companyWebsite: body.companyWebsite ?? existing.companyWebsite,
        companySize: body.companySize ?? existing.companySize,
        contactPerson: body.contactPerson ?? existing.contactPerson,
        position: body.position ?? existing.position,
        contacts: Array.isArray(body.contacts) ? body.contacts : existing.contacts,
        assignedEmployeeId:
          body.assignedEmployeeId !== undefined ? body.assignedEmployeeId || undefined : existing.assignedEmployeeId,
        addresses: Array.isArray(body.addresses) ? body.addresses : existing.addresses,
        paymentTerm: body.paymentTerm ?? existing.paymentTerm,
        creditLimit: Number(body.creditLimit ?? existing.creditLimit),
        taxStatus: body.taxStatus ?? existing.taxStatus,
        taxNumber: body.taxNumber ?? existing.taxNumber,
        defaultCurrency: body.defaultCurrency ?? existing.defaultCurrency,
        priceCategory: body.priceCategory ?? existing.priceCategory,
        preferredPaymentMethod: body.preferredPaymentMethod ?? existing.preferredPaymentMethod,
        preferredContactMethod: body.preferredContactMethod ?? existing.preferredContactMethod,
        preferredLanguage: body.preferredLanguage ?? existing.preferredLanguage,
        preferredCommunicationTime: body.preferredCommunicationTime ?? existing.preferredCommunicationTime,
        marketingConsent:
          body.marketingConsent !== undefined ? Boolean(body.marketingConsent) : existing.marketingConsent,
        specialInstructions: String(body.specialInstructions ?? existing.specialInstructions),
        internalNotes: String(body.internalNotes ?? existing.internalNotes),
        updatedAt: now,
      };

      const { error: updErr } = await supabase
        .from('customers')
        .update(toSupabaseCustomerRow(updatedRecord))
        .eq('id', id);

      if (updErr) {
        res.status(500).json({ error: 'Gagal memperbarui pelanggan di database live.', detail: updErr.message });
        return;
      }

      upsertMemoryCustomer(updatedRecord);
      res.json({ customer: updatedRecord, storage: 'SUPABASE' });
      return;
    }

    const idx = memoryCustomers.findIndex((c) => c.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Data pelanggan tidak ditemukan.' });
      return;
    }
    const updatedRecord: CustomerRecord = {
      ...memoryCustomers[idx],
      ...body,
      id,
      customerName,
      updatedAt: now,
    };
    memoryCustomers[idx] = updatedRecord;
    res.json({ customer: updatedRecord, storage: 'LOCAL_FALLBACK' });
  });

  router.delete('/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'ID pelanggan wajib diisi.' });
      return;
    }

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      const { error } = await supabase.from('customers').delete().eq('id', id);
      if (error) {
        res.status(500).json({ error: 'Gagal menghapus pelanggan dari database live.', detail: error.message });
        return;
      }
      memoryCustomers = memoryCustomers.filter((c) => c.id !== id);
      res.json({ ok: true, id, storage: 'SUPABASE' });
      return;
    }

    memoryCustomers = memoryCustomers.filter((c) => c.id !== id);
    res.json({ ok: true, id, storage: 'LOCAL_FALLBACK' });
  });

  return router;
}

export function resolveCustomerTypeSync(
  customerId?: string,
  customerCode?: string
): 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT' | null {
  const id = String(customerId || '').trim();
  const code = String(customerCode || '').trim();
  const found = memoryCustomers.find(
    (c) => (id && c.id === id) || (code && c.customerCode === code)
  );
  return found ? found.customerType : null;
}
