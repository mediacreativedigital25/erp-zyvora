-- Migration 013: Manajemen Pengguna, Role & Permission
CREATE TABLE IF NOT EXISTS public.erp_roles (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.erp_user_profiles (
  user_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  department TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_erp_user_profiles_status ON public.erp_user_profiles(status);

INSERT INTO public.erp_roles (code, name, description, is_system, permissions)
VALUES
  (
    'SUPER_ADMIN',
    'Super Administrator',
    'Akses penuh ke seluruh modul, manajemen pengguna, role, bisnis, dan audit sistem.',
    TRUE,
    '[
      "business_profile:read","business_profile:update","business_profile:manage_code","business_profile:manage_status",
      "audit_log:read","org_structure:read","org_structure:create_business","org_structure:manage_relations",
      "users:read","users:manage","roles:read","roles:manage",
      "hr:read","hr:manage","products:read","products:manage","inventory:read","inventory:manage",
      "crm:read","crm:manage","sales:read","sales:manage","purchasing:read","purchasing:manage",
      "ops:read","ops:manage","finance:read","finance:manage","accounting:read","accounting:manage"
    ]'::jsonb
  ),
  (
    'OWNER',
    'Owner / Pemilik Bisnis',
    'Akses penuh operasional, keuangan, manajemen pengguna, dan struktur entitas bisnis.',
    TRUE,
    '[
      "business_profile:read","business_profile:update","business_profile:manage_code","business_profile:manage_status",
      "audit_log:read","org_structure:read","org_structure:create_business","org_structure:manage_relations",
      "users:read","users:manage","roles:read","roles:manage",
      "hr:read","hr:manage","products:read","products:manage","inventory:read","inventory:manage",
      "crm:read","crm:manage","sales:read","sales:manage","purchasing:read","purchasing:manage",
      "ops:read","ops:manage","finance:read","finance:manage","accounting:read","accounting:manage"
    ]'::jsonb
  ),
  (
    'ADMIN',
    'Administrator Operasional',
    'Mengelola transaksi harian, struktur cabang, pengguna staf, dan operasional.',
    TRUE,
    '[
      "business_profile:read","business_profile:update","audit_log:read","org_structure:read","org_structure:manage_relations",
      "users:read","users:manage","roles:read",
      "hr:read","hr:manage","products:read","products:manage","inventory:read","inventory:manage",
      "crm:read","crm:manage","sales:read","sales:manage","purchasing:read","purchasing:manage",
      "ops:read","ops:manage","finance:read","finance:manage","accounting:read"
    ]'::jsonb
  ),
  (
    'STAFF',
    'Staf Operasional',
    'Akses pencatatan operasional harian pada penjualan, persediaan, pembelian, dan layanan.',
    TRUE,
    '[
      "business_profile:read","org_structure:read",
      "products:read","inventory:read","inventory:manage","crm:read","crm:manage",
      "sales:read","sales:manage","purchasing:read","ops:read","ops:manage","finance:read"
    ]'::jsonb
  ),
  (
    'VIEWER',
    'Viewer (Baca Saja)',
    'Akses lihat data dan laporan tanpa hak mengubah atau menghapus transaksi.',
    TRUE,
    '[
      "business_profile:read","org_structure:read",
      "hr:read","products:read","inventory:read","crm:read","sales:read","purchasing:read","ops:read","finance:read","accounting:read"
    ]'::jsonb
  )
ON CONFLICT (code) DO NOTHING;
