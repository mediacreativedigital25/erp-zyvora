-- Zyvora Enterprise ERP — Blueprint Skema Supabase PostgreSQL
-- Modul: Profil Bisnis > Fitur: Informasi Umum
-- Catatan: JANGAN dijalankan ke database production sebelum mendapat persetujuan.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabel Tenant (Scope Multi-Tenant)
CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_code VARCHAR(32) NOT NULL UNIQUE,
  tenant_name VARCHAR(150) NOT NULL,
  tier VARCHAR(32) NOT NULL DEFAULT 'ENTERPRISE',
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Businesses (Profil Bisnis / Informasi Umum)
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  business_code VARCHAR(20) NOT NULL,
  business_name VARCHAR(150) NOT NULL,
  commercial_name VARCHAR(150) NOT NULL,
  business_type VARCHAR(40) NOT NULL DEFAULT 'COMPANY',
  business_category VARCHAR(100) NOT NULL DEFAULT 'EVENT_WEDDING',
  description TEXT NOT NULL DEFAULT '',
  established_date DATE NULL,
  business_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  logo JSONB NULL,
  headquarters_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  tax_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  tax_version INTEGER NOT NULL DEFAULT 1,
  tax_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  branding JSONB NOT NULL DEFAULT '{}'::jsonb,
  branding_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  primary_contact VARCHAR(150) NOT NULL DEFAULT '',
  contact_email VARCHAR(150) NOT NULL DEFAULT '',
  contact_phone VARCHAR(50) NOT NULL DEFAULT '',
  website VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_businesses_tenant_code UNIQUE (tenant_id, business_code),
  CONSTRAINT chk_businesses_status CHECK (business_status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED'))
);

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS logo JSONB NULL,
  ADD COLUMN IF NOT EXISTS headquarters_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tax_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tax_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS tax_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS branding JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS branding_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Index unik case-insensitive untuk Kode Business per Tenant
CREATE UNIQUE INDEX IF NOT EXISTS idx_businesses_tenant_code_ci
  ON public.businesses (tenant_id, LOWER(business_code));

CREATE INDEX IF NOT EXISTS idx_businesses_tenant_id
  ON public.businesses (tenant_id);

-- 3. Tabel Keanggotaan & Role Pengguna per Tenant
CREATE TABLE IF NOT EXISTS public.tenant_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  email VARCHAR(150) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'VIEWER',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tenant_membership UNIQUE (tenant_id, user_id),
  CONSTRAINT chk_membership_role CHECK (role IN ('SUPER_ADMIN', 'OWNER', 'ADMIN', 'STAFF', 'VIEWER'))
);

-- 4. Tabel Audit Log
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  module VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  action VARCHAR(32) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  actor_name VARCHAR(150) NOT NULL,
  actor_email VARCHAR(150) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  before_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  after_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  changed_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_scope_time
  ON public.audit_logs (tenant_id, business_id, created_at DESC);

-- 5. Row Level Security (RLS)
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Kebijakan isolasi tenant untuk pengguna terautentikasi (idempotent)
DROP POLICY IF EXISTS "tenant_isolation_businesses_select" ON public.businesses;
CREATE POLICY "tenant_isolation_businesses_select" ON public.businesses
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships tm
      WHERE tm.tenant_id = businesses.tenant_id
        AND tm.user_id = auth.uid()
        AND tm.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS "tenant_isolation_businesses_update" ON public.businesses;
CREATE POLICY "tenant_isolation_businesses_update" ON public.businesses
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships tm
      WHERE tm.tenant_id = businesses.tenant_id
        AND tm.user_id = auth.uid()
        AND tm.is_active = TRUE
        AND tm.role IN ('SUPER_ADMIN', 'OWNER', 'ADMIN')
    )
  );

DROP POLICY IF EXISTS "tenant_isolation_audit_logs_select" ON public.audit_logs;
CREATE POLICY "tenant_isolation_audit_logs_select" ON public.audit_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships tm
      WHERE tm.tenant_id = audit_logs.tenant_id
        AND tm.user_id = auth.uid()
        AND tm.is_active = TRUE
        AND tm.role IN ('SUPER_ADMIN', 'OWNER', 'ADMIN')
    )
  );

-- 6. Seed Awal Idempotent (agar modul langsung siap dipakai setelah migrasi)
INSERT INTO public.tenants (id, tenant_code, tenant_name, tier, status)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'TNT-001',
  'Hizaki Enterprise Group',
  'ENTERPRISE',
  'ACTIVE'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.businesses (
  id,
  tenant_id,
  business_code,
  business_name,
  commercial_name,
  business_type,
  business_category,
  description,
  established_date,
  business_status,
  logo,
  headquarters_address,
  tax_info,
  tax_version,
  tax_updated_at,
  branding,
  branding_updated_at,
  primary_contact,
  contact_email,
  contact_phone,
  website
)
VALUES
  (
    '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    '11111111-1111-4111-8111-111111111111',
    '001',
    'PT Hizaki Kreasi Nusantara',
    'Hizaki Wedding Planner',
    'COMPANY',
    'EVENT_WEDDING',
    'Perusahaan penyelenggara pernikahan, event korporat, dekorasi, dan penyewaan perlengkapan acara terpadu.',
    '2021-03-15',
    'ACTIVE',
    NULL,
    '{"negara":"ID","provinsi":"DKI Jakarta","kabupatenKota":"Kota Jakarta Selatan","kecamatan":"Kebayoran Baru","kelurahanDesa":"Senayan","kodePos":"12190","alamatLengkap":"Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A","koordinatPeta":"-6.2255, 106.8095"}'::jsonb,
    '{"taxpayerName":"PT HIZAKI KREASI NUSANTARA","npwp":"0941285540012000","isPkp":true,"pkpNumber":"S-120PKP/WPJ.04/KP.0203/2022","taxAddress":"Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A, Senayan, Kebayoran Baru, Jakarta Selatan 12190","taxEmail":"tax@hizakiwedding.id"}'::jsonb,
    1,
    '2026-11-21T17:41:28.724Z',
    '{}'::jsonb,
    '2026-11-21T17:41:28.724Z',
    'Iklas Padli',
    'iklaspadli85@gmail.com',
    '+62 812-3456-7890',
    'https://hizakiwedding.id'
  ),
  (
    '8a1b2c3d-4e5f-4a6b-9c7d-0e1f2a3b4c5d',
    '11111111-1111-4111-8111-111111111111',
    '002',
    'CV Hizaki Dekorasi Utama',
    'Hizaki Dekor',
    'CV',
    'EVENT_WEDDING',
    'Unit usaha dekorasi dan produksi properti acara di bawah grup Hizaki.',
    '2023-08-20',
    'ACTIVE',
    NULL,
    '{"negara":"ID","provinsi":"Jawa Barat","kabupatenKota":"Kota Depok","kecamatan":"Beji","kelurahanDesa":"Kemiri Muka","kodePos":"16423","alamatLengkap":"Jl. Margonda Raya No. 210","koordinatPeta":""}'::jsonb,
    '{"taxpayerName":"CV HIZAKI DEKORASI UTAMA","npwp":"842901125014000","isPkp":false,"pkpNumber":"","taxAddress":"Jl. Margonda Raya No. 210, Kemiri Muka, Beji, Kota Depok 16423","taxEmail":"finance.dekor@hizakiwedding.id"}'::jsonb,
    1,
    '2026-11-21T17:41:28.724Z',
    '{}'::jsonb,
    '2026-11-21T17:41:28.724Z',
    'Iklas Padli',
    'dekor@hizakiwedding.id',
    '+62 812-9001-3344',
    ''
  )
ON CONFLICT (id) DO NOTHING;

