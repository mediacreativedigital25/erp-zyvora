-- Zyvora Enterprise ERP — Blueprint Skema Supabase PostgreSQL
-- Modul: Struktur Organisasi > Fitur: Business Mapping
-- Catatan: JANGAN dijalankan ke database production sebelum mendapat persetujuan.
-- Menggunakan kembali tabel existing: public.tenants, public.businesses, public.audit_logs (tanpa duplikasi).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabel Branches (Cabang wajib terhubung ke Tenant dan Business induk, serta memiliki alamat operasional lengkap)
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  branch_code VARCHAR(20) NOT NULL,
  branch_name VARCHAR(150) NOT NULL,
  is_headquarters BOOLEAN NOT NULL DEFAULT FALSE,
  country VARCHAR(10) NOT NULL DEFAULT 'ID',
  province VARCHAR(100) NOT NULL,
  city VARCHAR(100) NOT NULL,
  district VARCHAR(100) NOT NULL,
  village VARCHAR(100) NOT NULL,
  postal_code VARCHAR(12) NOT NULL,
  address TEXT NOT NULL,
  map_coordinate VARCHAR(255) NOT NULL DEFAULT '',
  branch_address JSONB NOT NULL DEFAULT '{}'::jsonb,
  phone VARCHAR(50) NOT NULL DEFAULT '',
  email VARCHAR(150) NOT NULL DEFAULT '',
  manager_name VARCHAR(150) NOT NULL DEFAULT '',
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  historical_transaction_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_branches_tenant_code UNIQUE (tenant_id, branch_code),
  CONSTRAINT chk_branches_status CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS country VARCHAR(10) NOT NULL DEFAULT 'ID',
  ADD COLUMN IF NOT EXISTS district VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS village VARCHAR(100) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS postal_code VARCHAR(12) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS map_coordinate VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS branch_address JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS idx_branches_tenant_code_ci
  ON public.branches (tenant_id, LOWER(branch_code));

CREATE INDEX IF NOT EXISTS idx_branches_business_id
  ON public.branches (tenant_id, business_id);

-- 2. Tabel Locations (Lokasi operasional wajib terhubung ke Tenant, Business, dan Branch induk)
--    PENTING: Location tidak boleh berisi Warehouse/Gudang karena Warehouse dikelola modul Inventory.
CREATE TABLE IF NOT EXISTS public.locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  location_code VARCHAR(20) NOT NULL,
  location_name VARCHAR(150) NOT NULL,
  location_type VARCHAR(32) NOT NULL DEFAULT 'OFFICE',
  floor_or_zone VARCHAR(100) NOT NULL DEFAULT '',
  address_detail TEXT NOT NULL DEFAULT '',
  pic_name VARCHAR(150) NOT NULL DEFAULT '',
  pic_phone VARCHAR(50) NOT NULL DEFAULT '',
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  historical_transaction_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_locations_tenant_code UNIQUE (tenant_id, location_code),
  CONSTRAINT chk_locations_status CHECK (status IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT chk_locations_non_warehouse CHECK (
    location_type IN ('OFFICE', 'OUTLET', 'STUDIO', 'VENUE', 'SERVICE_POINT')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_locations_tenant_code_ci
  ON public.locations (tenant_id, LOWER(location_code));

CREATE INDEX IF NOT EXISTS idx_locations_branch_id
  ON public.locations (tenant_id, branch_id);

-- 3. Row Level Security (RLS) untuk Tenant Isolation
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_branches_select" ON public.branches;
CREATE POLICY "tenant_isolation_branches_select" ON public.branches
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships tm
      WHERE tm.tenant_id = branches.tenant_id
        AND tm.user_id = auth.uid()
        AND tm.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS "tenant_isolation_branches_write" ON public.branches;
CREATE POLICY "tenant_isolation_branches_write" ON public.branches
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships tm
      WHERE tm.tenant_id = branches.tenant_id
        AND tm.user_id = auth.uid()
        AND tm.is_active = TRUE
        AND tm.role IN ('SUPER_ADMIN', 'OWNER', 'ADMIN')
    )
  );

DROP POLICY IF EXISTS "tenant_isolation_locations_select" ON public.locations;
CREATE POLICY "tenant_isolation_locations_select" ON public.locations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships tm
      WHERE tm.tenant_id = locations.tenant_id
        AND tm.user_id = auth.uid()
        AND tm.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS "tenant_isolation_locations_write" ON public.locations;
CREATE POLICY "tenant_isolation_locations_write" ON public.locations
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_memberships tm
      WHERE tm.tenant_id = locations.tenant_id
        AND tm.user_id = auth.uid()
        AND tm.is_active = TRUE
        AND tm.role IN ('SUPER_ADMIN', 'OWNER', 'ADMIN')
    )
  );
