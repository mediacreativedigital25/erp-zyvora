import { Router, Request, Response } from 'express';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../utils/supabaseClient';

export interface DepartmentRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  description: string;
  headName: string;
  employeeCount: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

const MEMORY_DEPARTMENTS: DepartmentRecord[] = [
  {
    id: 'dept-01',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'DEPT-FIN',
    name: 'Keuangan & Akuntansi',
    description: 'Mengelola pembukuan, arus kas, perpajakan, dan penagihan klien.',
    headName: 'Siti Rahmawati, S.E.',
    employeeCount: 5,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'dept-02',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'DEPT-OPS',
    name: 'Operasional & Dekorasi',
    description: 'Menangani eksekusi vendor dekorasi, logistik, dan venue pernikahan.',
    headName: 'Budi Santoso',
    employeeCount: 12,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'dept-03',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'DEPT-PLN',
    name: 'Wedding Planner & Event',
    description: 'Konsultasi klien, perancangan konsep acara, dan koordinasi hari-H.',
    headName: 'Dewi Lestari',
    employeeCount: 8,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'dept-04',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'DEPT-HRD',
    name: 'Human Resources (HR)',
    description: 'Rekrutmen, penggajian, absensi, dan pengembangan karyawan.',
    headName: 'Iklas Padli',
    employeeCount: 3,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'dept-05',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'DEPT-MKT',
    name: 'Marketing & Sales',
    description: 'Pemasaran digital, media sosial, pameran wedding, dan akuisisi lead.',
    headName: 'Rian Hidayat',
    employeeCount: 6,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'dept-06',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'DEPT-IT',
    name: 'IT & Teknologi',
    description: 'Pemeliharaan sistem ERP, infrastruktur cloud, dan aplikasi internal.',
    headName: 'Ahmad Fauzi',
    employeeCount: 4,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export function createDepartmentRouter(): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    const tenantId = String(req.query.tenantId || '11111111-1111-4111-8111-111111111111');
    const businessId = String(req.query.businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f');

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        const { data, error } = await supabase
          .from('departments')
          .select('*')
          .eq('tenant_id', tenantId)
          .eq('business_id', businessId);
        if (!error && data) {
          const mapped: DepartmentRecord[] = data.map((row: any) => ({
            id: row.id,
            tenantId: row.tenant_id,
            businessId: row.business_id,
            code: row.code,
            name: row.name,
            description: row.description,
            headName: row.head_name,
            employeeCount: row.employee_count,
            status: row.status,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          }));
          res.json({ departments: mapped });
          return;
        }
      }
    }

    const items = MEMORY_DEPARTMENTS.filter(
      (d) => d.tenantId === tenantId && d.businessId === businessId
    );
    res.json({ departments: items });
  });

  router.post('/', async (req: Request, res: Response) => {
    const { tenantId, businessId, code, name, description, headName, employeeCount, status } = req.body;
    if (!name || !code) {
      res.status(400).json({ error: 'Kode dan Nama Departemen wajib diisi.' });
      return;
    }

    const newRecord: DepartmentRecord = {
      id: `dept-${Date.now()}`,
      tenantId: tenantId || '11111111-1111-4111-8111-111111111111',
      businessId: businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
      code: String(code).toUpperCase(),
      name,
      description: description || '',
      headName: headName || '',
      employeeCount: Number(employeeCount) || 0,
      status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        await supabase.from('departments').insert({
          id: newRecord.id,
          tenant_id: newRecord.tenantId,
          business_id: newRecord.businessId,
          code: newRecord.code,
          name: newRecord.name,
          description: newRecord.description,
          head_name: newRecord.headName,
          employee_count: newRecord.employeeCount,
          status: newRecord.status,
          created_at: newRecord.createdAt,
          updated_at: newRecord.updatedAt,
        });
      }
    }

    MEMORY_DEPARTMENTS.unshift(newRecord);
    res.status(201).json({ department: newRecord });
  });

  router.put('/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const idx = MEMORY_DEPARTMENTS.findIndex((d) => d.id === id);

    const { code, name, description, headName, employeeCount, status } = req.body;
    const existing = idx !== -1 ? MEMORY_DEPARTMENTS[idx] : {
      id,
      tenantId: req.body.tenantId || '11111111-1111-4111-8111-111111111111',
      businessId: req.body.businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
      code: String(code || 'DEPT-X').toUpperCase(),
      name: name || 'Department',
      description: '',
      headName: '',
      employeeCount: 0,
      status: 'ACTIVE' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated: DepartmentRecord = {
      ...existing,
      code: code ? String(code).toUpperCase() : existing.code,
      name: name !== undefined ? name : existing.name,
      description: description !== undefined ? description : existing.description,
      headName: headName !== undefined ? headName : existing.headName,
      employeeCount: employeeCount !== undefined ? Number(employeeCount) : existing.employeeCount,
      status: status !== undefined ? status : existing.status,
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        await supabase
          .from('departments')
          .update({
            code: updated.code,
            name: updated.name,
            description: updated.description,
            head_name: updated.headName,
            employee_count: updated.employeeCount,
            status: updated.status,
            updated_at: updated.updatedAt,
          })
          .eq('id', id);
      }
    }

    if (idx !== -1) {
      MEMORY_DEPARTMENTS[idx] = updated;
    } else {
      MEMORY_DEPARTMENTS.unshift(updated);
    }

    res.json({ department: updated });
  });

  router.delete('/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const idx = MEMORY_DEPARTMENTS.findIndex((d) => d.id === id);
    if (idx !== -1) {
      MEMORY_DEPARTMENTS.splice(idx, 1);
    }

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        await supabase.from('departments').delete().eq('id', id);
      }
    }

    res.json({ ok: true });
  });

  return router;
}
