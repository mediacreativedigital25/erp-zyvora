-- ====================================================================
-- ZYVORA ENTERPRISE ERP — MASTER SUPABASE DATABASE SCHEMA
-- Salin dan jalankan seluruh skrip ini di SQL Editor pada dashboard Supabase Anda.
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabel Tenants (Scope Multi-Tenant)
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

CREATE UNIQUE INDEX IF NOT EXISTS idx_businesses_tenant_code_ci
  ON public.businesses (tenant_id, LOWER(business_code));

CREATE INDEX IF NOT EXISTS idx_businesses_tenant_id
  ON public.businesses (tenant_id);

-- 3. Tabel Tenant Memberships
CREATE TABLE IF NOT EXISTS public.tenant_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  email VARCHAR(150) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'VIEWER',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tenant_membership UNIQUE (tenant_id, user_id)
);

-- 4. Tabel Audit Logs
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

-- 5. Tabel Departments (Departemen HR)
CREATE TABLE IF NOT EXISTS public.departments (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    business_id TEXT NOT NULL,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    head_name TEXT,
    employee_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Tabel Positions (Jabatan HR)
CREATE TABLE IF NOT EXISTS public.positions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    business_id TEXT NOT NULL,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    level TEXT DEFAULT 'STAFF',
    description TEXT,
    employee_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Tabel Employees (Karyawan HR)
CREATE TABLE IF NOT EXISTS public.employees (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    business_id TEXT NOT NULL,
    branch_id TEXT,
    nik TEXT NOT NULL,
    sales_code TEXT,
    full_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    department TEXT,
    position TEXT,
    employment_status TEXT DEFAULT 'TETAP',
    status TEXT DEFAULT 'ACTIVE',
    join_date DATE,
    employee_address JSONB,
    salary_base NUMERIC DEFAULT 0,
    photo JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index untuk performa
CREATE INDEX IF NOT EXISTS idx_departments_tenant_business ON public.departments(tenant_id, business_id);
CREATE INDEX IF NOT EXISTS idx_positions_tenant_business ON public.positions(tenant_id, business_id);
CREATE INDEX IF NOT EXISTS idx_employees_tenant_business ON public.employees(tenant_id, business_id);

-- 8. Seed Data Awal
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
  headquarters_address,
  tax_info,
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
    '{"negara":"ID","provinsi":"DKI Jakarta","kabupatenKota":"Kota Jakarta Selatan","kecamatan":"Kebayoran Baru","kelurahanDesa":"Senayan","kodePos":"12190","alamatLengkap":"Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A","koordinatPeta":"-6.2255, 106.8095"}'::jsonb,
    '{"taxpayerName":"PT HIZAKI KREASI NUSANTARA","npwp":"0941285540012000","isPkp":true,"pkpNumber":"S-120PKP/WPJ.04/KP.0203/2022","taxAddress":"Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A, Senayan, Kebayoran Baru, Jakarta Selatan 12190","taxEmail":"tax@hizakiwedding.id"}'::jsonb,
    'Iklas Padli',
    'iklaspadli85@gmail.com',
    '+62 812-3456-7890',
    'https://hizakiwedding.id'
  )
ON CONFLICT (id) DO NOTHING;
