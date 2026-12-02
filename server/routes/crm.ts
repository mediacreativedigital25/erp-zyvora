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

export type ProspectStage = 'NEW' | 'CONTACTED' | 'PROPOSAL' | 'WON' | 'LOST';
export type CrmActivityType = 'MEETING' | 'CALL' | 'EMAIL' | 'SITE_VISIT';
export type CrmActivityStatus = 'PLANNED' | 'COMPLETED' | 'CANCELLED';
export type FollowUpPriority = 'HIGH' | 'MEDIUM' | 'LOW';
export type FollowUpStatus = 'PENDING' | 'DONE';

export interface CrmProspectRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  prospectName: string;
  company: string;
  potentialValue: number;
  stage: ProspectStage;
  probability: number;
  pic: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmSupplierRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  category: string;
  contactPerson: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface CrmActivityRecord {
  id: string;
  tenantId: string;
  businessId: string;
  date: string;
  title: string;
  type: CrmActivityType;
  targetName: string;
  status: CrmActivityStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmFollowUpRecord {
  id: string;
  tenantId: string;
  businessId: string;
  dueDate: string;
  clientName: string;
  topic: string;
  assignedTo: string;
  priority: FollowUpPriority;
  status: FollowUpStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CrmStoreData {
  prospects: CrmProspectRecord[];
  suppliers: CrmSupplierRecord[];
  activities: CrmActivityRecord[];
  followUps: CrmFollowUpRecord[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const CRM_STORAGE_FILE = path.join(STORAGE_DIR, 'crm.json');
const SEED_TS = '2026-11-01T08:00:00.000Z';

function buildDefaultCrmStore(): CrmStoreData {
  return {
    prospects: [
      {
        id: 'pros-01',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        code: 'PRS-001',
        prospectName: 'Gala Dinner & Annual Meeting',
        company: 'PT Telkom Sigma',
        potentialValue: 125000000,
        stage: 'PROPOSAL',
        probability: 75,
        pic: 'Iklas Padli',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
      {
        id: 'pros-02',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        code: 'PRS-002',
        prospectName: 'Wedding Reception Grand Ballroom',
        company: 'Keluarga Wirawan',
        potentialValue: 85000000,
        stage: 'CONTACTED',
        probability: 40,
        pic: 'Sarah Azzahra',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
      {
        id: 'pros-03',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        code: 'PRS-003',
        prospectName: 'Product Launching Exhibition',
        company: 'PT Astra Motor',
        potentialValue: 250000000,
        stage: 'NEW',
        probability: 20,
        pic: 'Iklas Padli',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
    ],
    suppliers: [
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
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
      {
        id: 'sup-02',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        code: 'SUP-002',
        name: 'Floral Garden Florist',
        category: 'Dekorasi & Bunga',
        contactPerson: 'Maya Indriana',
        phone: '0812998877',
        status: 'ACTIVE',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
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
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
    ],
    activities: [
      {
        id: 'act-01',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        date: '2026-11-28 10:00',
        title: 'Presentasi Penawaran Vendor Wedding',
        type: 'MEETING',
        targetName: 'Keluarga Wirawan',
        status: 'PLANNED',
        notes: 'Membawa sampel katalog dekorasi dan test food',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
      {
        id: 'act-02',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        date: '2026-11-26 14:30',
        title: 'Koordinasi Venue Layout',
        type: 'SITE_VISIT',
        targetName: 'PT Telkom Sigma',
        status: 'COMPLETED',
        notes: 'Pengecekan titik listrik dan tata letak stage',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
      {
        id: 'act-03',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        date: '2026-11-25 09:15',
        title: 'Konfirmasi Kontrak Kerjasama Catering',
        type: 'CALL',
        targetName: 'Catering Rasa Nusantara',
        status: 'COMPLETED',
        notes: 'Revisi menu prasmanan VIP',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
    ],
    followUps: [
      {
        id: 'fu-01',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        dueDate: '2026-11-29',
        clientName: 'PT Telkom Sigma',
        topic: 'Follow up proposal Gala Dinner 125jt',
        assignedTo: 'Iklas Padli',
        priority: 'HIGH',
        status: 'PENDING',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
      {
        id: 'fu-02',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        dueDate: '2026-11-30',
        clientName: 'Keluarga Wirawan',
        topic: 'Konfirmasi revisi layout pelaminan',
        assignedTo: 'Sarah Azzahra',
        priority: 'MEDIUM',
        status: 'PENDING',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
      {
        id: 'fu-03',
        tenantId: DEFAULT_TENANT_ID,
        businessId: DEFAULT_BUSINESS_ID,
        dueDate: '2026-11-27',
        clientName: 'CV Berkah Jaya',
        topic: 'Pengiriman invoice down payment event',
        assignedTo: 'Finance Admin',
        priority: 'HIGH',
        status: 'DONE',
        createdAt: SEED_TS,
        updatedAt: SEED_TS,
      },
    ],
  };
}

function normalizeCrmStore(parsed?: Partial<CrmStoreData> | null): CrmStoreData {
  return {
    prospects: Array.isArray(parsed?.prospects) ? parsed.prospects : [],
    suppliers: Array.isArray(parsed?.suppliers) ? parsed.suppliers : [],
    activities: Array.isArray(parsed?.activities) ? parsed.activities : [],
    followUps: Array.isArray(parsed?.followUps) ? parsed.followUps : [],
  };
}

function readCrmLocalOrSeed(): CrmStoreData {
  try {
    if (fs.existsSync(CRM_STORAGE_FILE)) {
      const raw = fs.readFileSync(CRM_STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<CrmStoreData>;
      return normalizeCrmStore(parsed);
    }
  } catch {
    // fallback to default seed
  }
  const seeded = buildDefaultCrmStore();
  try {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(CRM_STORAGE_FILE, JSON.stringify(seeded, null, 2), 'utf-8');
  } catch {
    // ignore
  }
  return seeded;
}

export async function hydrateCrmStore(): Promise<void> {
  await hydratePgStore<CrmStoreData>('crm', readCrmLocalOrSeed, (data) => {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(CRM_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  });
}

function readCrmStore(): CrmStoreData {
  const cached = getCachedPgStore<Partial<CrmStoreData>>('crm');
  if (cached && Array.isArray(cached.prospects)) {
    return normalizeCrmStore(cached);
  }
  return readCrmLocalOrSeed();
}

function writeCrmStore(data: CrmStoreData): void {
  try {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(CRM_STORAGE_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // ignore fs error
  }
  void persistPgStore('crm', data);
}

function nextPrefixedSeq(prefix: string, existingCodes: string[]): string {
  let maxSeq = 0;
  for (const c of existingCodes) {
    if (c.startsWith(prefix)) {
      const num = parseInt(c.slice(prefix.length), 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function createCrmRouter(): Router {
  const router = Router();

  router.get('/overview', async (req: Request, res: Response) => {
    const actor = await resolveActorContext(req);
    const scope = resolveTenantScope(req, actor);
    if (!scope.ok) {
      res.status(403).json({ error: scope.message });
      return;
    }

    const store = readCrmStore();
    res.json({
      prospects: store.prospects.filter(
        (x) => x.tenantId === scope.tenantId && x.businessId === scope.businessId
      ),
      suppliers: store.suppliers.filter(
        (x) => x.tenantId === scope.tenantId && x.businessId === scope.businessId
      ),
      activities: store.activities.filter(
        (x) => x.tenantId === scope.tenantId && x.businessId === scope.businessId
      ),
      followUps: store.followUps.filter(
        (x) => x.tenantId === scope.tenantId && x.businessId === scope.businessId
      ),
    });
  });

  // --- PROSPECTS ---
  router.post('/prospects', async (req: Request, res: Response) => {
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
    const prospectName = String(body.prospectName ?? '').trim();
    const company = String(body.company ?? '').trim();
    if (!prospectName) {
      res.status(400).json({ error: 'Nama prospek wajib diisi.' });
      return;
    }

    const store = readCrmStore();
    const existingCodes = store.prospects
      .filter((x) => x.tenantId === scope.tenantId && x.businessId === scope.businessId)
      .map((x) => x.code);
    const now = new Date().toISOString();
    const stageRaw = String(body.stage ?? 'NEW').trim().toUpperCase();
    const stage: ProspectStage =
      stageRaw === 'CONTACTED' || stageRaw === 'PROPOSAL' || stageRaw === 'WON' || stageRaw === 'LOST'
        ? stageRaw
        : 'NEW';

    const record: CrmProspectRecord = {
      id: `pros-${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      code: nextPrefixedSeq('PRS-', existingCodes),
      prospectName,
      company: company || 'Klien',
      potentialValue: Math.max(0, Number(body.potentialValue) || 0),
      stage,
      probability: Math.max(0, Math.min(100, Number(body.probability) || 0)),
      pic: String(body.pic || actor.name || 'Tim Sales').trim(),
      createdAt: now,
      updatedAt: now,
    };

    store.prospects.unshift(record);
    writeCrmStore(store);
    res.status(201).json({ prospect: record });
  });

  router.delete('/prospects/:id', async (req: Request, res: Response) => {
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

    const id = String(req.params.id || '').trim();
    const store = readCrmStore();
    store.prospects = store.prospects.filter(
      (x) => !(x.id === id && x.tenantId === scope.tenantId && x.businessId === scope.businessId)
    );
    writeCrmStore(store);
    res.json({ ok: true, id });
  });

  // --- SUPPLIERS ---
  router.post('/suppliers', async (req: Request, res: Response) => {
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
    const name = String(body.name ?? '').trim();
    if (!name) {
      res.status(400).json({ error: 'Nama supplier wajib diisi.' });
      return;
    }

    const store = readCrmStore();
    const existingCodes = store.suppliers
      .filter((x) => x.tenantId === scope.tenantId && x.businessId === scope.businessId)
      .map((x) => x.code);
    const now = new Date().toISOString();

    const record: CrmSupplierRecord = {
      id: `sup-${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      code: nextPrefixedSeq('SUP-', existingCodes),
      name,
      category: String(body.category || 'Umum').trim(),
      contactPerson: String(body.contactPerson || '-').trim(),
      phone: String(body.phone || '-').trim(),
      status: body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };

    store.suppliers.unshift(record);
    writeCrmStore(store);
    res.status(201).json({ supplier: record });
  });

  router.delete('/suppliers/:id', async (req: Request, res: Response) => {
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

    const id = String(req.params.id || '').trim();
    const store = readCrmStore();
    store.suppliers = store.suppliers.filter(
      (x) => !(x.id === id && x.tenantId === scope.tenantId && x.businessId === scope.businessId)
    );
    writeCrmStore(store);
    res.json({ ok: true, id });
  });

  // --- ACTIVITIES ---
  router.post('/activities', async (req: Request, res: Response) => {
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
    const title = String(body.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Judul aktivitas wajib diisi.' });
      return;
    }

    const store = readCrmStore();
    const now = new Date().toISOString();
    const typeRaw = String(body.type ?? 'MEETING').trim().toUpperCase();
    const type: CrmActivityType =
      typeRaw === 'CALL' || typeRaw === 'EMAIL' || typeRaw === 'SITE_VISIT' ? typeRaw : 'MEETING';

    const record: CrmActivityRecord = {
      id: `act-${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      date: String(body.date || now.replace('T', ' ').substring(0, 16)),
      title,
      type,
      targetName: String(body.targetName || 'Klien').trim(),
      status: 'PLANNED',
      notes: String(body.notes || '-').trim(),
      createdAt: now,
      updatedAt: now,
    };

    store.activities.unshift(record);
    writeCrmStore(store);
    res.status(201).json({ activity: record });
  });

  router.delete('/activities/:id', async (req: Request, res: Response) => {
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

    const id = String(req.params.id || '').trim();
    const store = readCrmStore();
    store.activities = store.activities.filter(
      (x) => !(x.id === id && x.tenantId === scope.tenantId && x.businessId === scope.businessId)
    );
    writeCrmStore(store);
    res.json({ ok: true, id });
  });

  // --- FOLLOW-UPS ---
  router.post('/followups', async (req: Request, res: Response) => {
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
    const clientName = String(body.clientName ?? '').trim();
    const topic = String(body.topic ?? '').trim();
    if (!clientName || !topic) {
      res.status(400).json({ error: 'Nama klien dan topik tindak lanjut wajib diisi.' });
      return;
    }

    const store = readCrmStore();
    const now = new Date().toISOString();
    const prioRaw = String(body.priority ?? 'MEDIUM').trim().toUpperCase();
    const priority: FollowUpPriority =
      prioRaw === 'HIGH' || prioRaw === 'LOW' ? prioRaw : 'MEDIUM';

    const record: CrmFollowUpRecord = {
      id: `fu-${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      businessId: scope.businessId,
      dueDate: String(body.dueDate || now.substring(0, 10)),
      clientName,
      topic,
      assignedTo: String(body.assignedTo || actor.name || 'Tim Sales').trim(),
      priority,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };

    store.followUps.unshift(record);
    writeCrmStore(store);
    res.status(201).json({ followUp: record });
  });

  router.patch('/followups/:id', async (req: Request, res: Response) => {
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

    const id = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const store = readCrmStore();
    const idx = store.followUps.findIndex(
      (x) => x.id === id && x.tenantId === scope.tenantId && x.businessId === scope.businessId
    );
    if (idx < 0) {
      res.status(404).json({ error: 'Data follow-up tidak ditemukan.' });
      return;
    }

    const nextStatus: FollowUpStatus = body.status === 'DONE' ? 'DONE' : 'PENDING';
    store.followUps[idx] = {
      ...store.followUps[idx],
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    writeCrmStore(store);
    res.json({ followUp: store.followUps[idx] });
  });

  router.delete('/followups/:id', async (req: Request, res: Response) => {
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

    const id = String(req.params.id || '').trim();
    const store = readCrmStore();
    store.followUps = store.followUps.filter(
      (x) => !(x.id === id && x.tenantId === scope.tenantId && x.businessId === scope.businessId)
    );
    writeCrmStore(store);
    res.json({ ok: true, id });
  });

  return router;
}
