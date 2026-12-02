import { Router, Request, Response } from 'express';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../utils/supabaseClient';

export interface PositionRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  department: string;
  level: 'MANAGER' | 'SUPERVISOR' | 'SENIOR' | 'STAFF' | 'INTERN';
  description: string;
  employeeCount: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

const MEMORY_POSITIONS: PositionRecord[] = [
  {
    id: 'pos-01',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'POS-FIN-01',
    name: 'Finance Manager',
    department: 'Keuangan & Akuntansi',
    level: 'MANAGER',
    description: 'Memimpin divisi keuangan, persetujuan anggaran, dan audit laporan laba rugi.',
    employeeCount: 1,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pos-02',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'POS-FIN-02',
    name: 'Senior Accountant',
    department: 'Keuangan & Akuntansi',
    level: 'SENIOR',
    description: 'Penyusunan jurnal transaksi harian, rekonsiliasi bank, dan laporan pajak.',
    employeeCount: 2,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pos-03',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'POS-OPS-01',
    name: 'Operations Supervisor',
    department: 'Operasional & Dekorasi',
    level: 'SUPERVISOR',
    description: 'Mengawasi instalasi dekorasi wedding di venue dan manajemen gudang properti.',
    employeeCount: 2,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pos-04',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'POS-PLN-01',
    name: 'Senior Event Consultant',
    department: 'Wedding Planner & Event',
    level: 'SENIOR',
    description: 'Konsultasi konsep pernikahan eksklusif dengan klien VIP dan rundown hari-H.',
    employeeCount: 3,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pos-05',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'POS-HRD-01',
    name: 'HR Manager',
    department: 'Human Resources (HR)',
    level: 'MANAGER',
    description: 'Kebijakan SDM, rekrutmen strategis, payroll, dan penilaian kinerja.',
    employeeCount: 1,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pos-06',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'POS-MKT-01',
    name: 'Marketing Director',
    department: 'Marketing & Sales',
    level: 'MANAGER',
    description: 'Strategi kampanye pemasaran digital, kerja sama vendor partner, dan target sales.',
    employeeCount: 1,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pos-07',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'POS-IT-01',
    name: 'Fullstack Developer',
    department: 'IT & Teknologi',
    level: 'STAFF',
    description: 'Pengembangan sistem ERP internal, integrasi API, dan pemeliharaan server.',
    employeeCount: 2,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export function createPositionRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    const tenantId = String(req.query.tenantId || '11111111-1111-4111-8111-111111111111');
    const businessId = String(req.query.businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f');

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        const { data, error } = await supabase
          .from('positions')
          .select('*')
          .eq('tenant_id', tenantId)
          .eq('business_id', businessId);
        if (!error && data) {
          const mapped: PositionRecord[] = data.map((row: any) => ({
            id: row.id,
            tenantId: row.tenant_id,
            businessId: row.business_id,
            code: row.code,
            name: row.name,
            department: row.department,
            level: row.level,
            description: row.description,
            employeeCount: row.employee_count,
            status: row.status,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          }));
          res.json({ positions: mapped });
          return;
        }
      }
    }

    const items = MEMORY_POSITIONS.filter(
      (p) => p.tenantId === tenantId && p.businessId === businessId
    );
    res.json({ positions: items });
  });

  router.post('/', async (req: Request, res: Response) => {
    const { tenantId, businessId, code, name, department, level, description, employeeCount, status } = req.body;
    if (!name || !code || !department) {
      res.status(400).json({ error: 'Kode, Nama Jabatan, dan Departemen wajib diisi.' });
      return;
    }

    const newRecord: PositionRecord = {
      id: `pos-${Date.now()}`,
      tenantId: tenantId || '11111111-1111-4111-8111-111111111111',
      businessId: businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
      code: String(code).toUpperCase(),
      name,
      department,
      level: level || 'STAFF',
      description: description || '',
      employeeCount: Number(employeeCount) || 0,
      status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        await supabase.from('positions').insert({
          id: newRecord.id,
          tenant_id: newRecord.tenantId,
          business_id: newRecord.businessId,
          code: newRecord.code,
          name: newRecord.name,
          department: newRecord.department,
          level: newRecord.level,
          description: newRecord.description,
          employee_count: newRecord.employeeCount,
          status: newRecord.status,
          created_at: newRecord.createdAt,
          updated_at: newRecord.updatedAt,
        });
      }
    }

    MEMORY_POSITIONS.unshift(newRecord);
    res.status(201).json({ position: newRecord });
  });

  router.put('/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const idx = MEMORY_POSITIONS.findIndex((p) => p.id === id);

    const { code, name, department, level, description, employeeCount, status } = req.body;
    const existing = idx !== -1 ? MEMORY_POSITIONS[idx] : {
      id,
      tenantId: req.body.tenantId || '11111111-1111-4111-8111-111111111111',
      businessId: req.body.businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
      code: String(code || 'POS-X').toUpperCase(),
      name: name || 'Position',
      department: department || 'General',
      level: level || 'STAFF',
      description: '',
      employeeCount: 0,
      status: 'ACTIVE' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated: PositionRecord = {
      ...existing,
      code: code ? String(code).toUpperCase() : existing.code,
      name: name !== undefined ? name : existing.name,
      department: department !== undefined ? department : existing.department,
      level: level !== undefined ? level : existing.level,
      description: description !== undefined ? description : existing.description,
      employeeCount: employeeCount !== undefined ? Number(employeeCount) : existing.employeeCount,
      status: status !== undefined ? status : existing.status,
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        await supabase
          .from('positions')
          .update({
            code: updated.code,
            name: updated.name,
            department: updated.department,
            level: updated.level,
            description: updated.description,
            employee_count: updated.employeeCount,
            status: updated.status,
            updated_at: updated.updatedAt,
          })
          .eq('id', id);
      }
    }

    if (idx !== -1) {
      MEMORY_POSITIONS[idx] = updated;
    } else {
      MEMORY_POSITIONS.unshift(updated);
    }

    res.json({ position: updated });
  });

  router.delete('/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const idx = MEMORY_POSITIONS.findIndex((p) => p.id === id);
    if (idx !== -1) {
      MEMORY_POSITIONS.splice(idx, 1);
    }

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        await supabase.from('positions').delete().eq('id', id);
      }
    }

    res.json({ ok: true });
  });

  return router;
}
