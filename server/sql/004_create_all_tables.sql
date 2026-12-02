-- ====================================================================
-- ZYVORA ENTERPRISE ERP - SUPABASE COMPLETE DATABASE SCHEMA
-- Jalankan skrip ini di SQL Editor pada dashboard Supabase Anda.
-- ====================================================================

-- 1. Tabel Business Identity (Profil Bisnis)
CREATE TABLE IF NOT EXISTS public.business_identity (
    business_id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    business_code TEXT NOT NULL,
    business_name TEXT NOT NULL,
    commercial_name TEXT,
    display_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabel Departments (Departemen)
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

-- 3. Tabel Positions (Jabatan)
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

-- 4. Tabel Employees (Karyawan)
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

-- Index untuk performa query pencarian
CREATE INDEX IF NOT EXISTS idx_departments_tenant_business ON public.departments(tenant_id, business_id);
CREATE INDEX IF NOT EXISTS idx_positions_tenant_business ON public.positions(tenant_id, business_id);
CREATE INDEX IF NOT EXISTS idx_employees_tenant_business ON public.employees(tenant_id, business_id);
