-- ====================================================================
-- ZYVORA ENTERPRISE ERP — PRODUK & LAYANAN SUPABASE SCHEMA & SEED
-- Salin dan jalankan skrip ini di SQL Editor pada dashboard Supabase Anda.
-- ====================================================================

-- 1. Tabel Kategori Produk & Layanan
CREATE TABLE IF NOT EXISTS public.product_categories (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabel Satuan Unit
CREATE TABLE IF NOT EXISTS public.product_units (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    code VARCHAR(50) NOT NULL,
    symbol VARCHAR(30) NOT NULL,
    name VARCHAR(100) NOT NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabel Master Produk & Layanan (Item Katalog & Daftar Harga)
CREATE TABLE IF NOT EXISTS public.product_items (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    code VARCHAR(64) NOT NULL, -- SKU
    name VARCHAR(200) NOT NULL,
    category VARCHAR(150) DEFAULT 'Umum',
    unit VARCHAR(30) DEFAULT 'PCS',
    price NUMERIC DEFAULT 0,
    cost NUMERIC DEFAULT 0,
    product_type VARCHAR(32) DEFAULT 'PHYSICAL', -- PHYSICAL or SERVICE
    status VARCHAR(20) DEFAULT 'ACTIVE',
    description TEXT,
    image_url TEXT,
    business_unit VARCHAR(150),
    cost_center_code VARCHAR(64),
    revenue_stream_code VARCHAR(64),
    target_omzet NUMERIC DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index untuk performa query
CREATE INDEX IF NOT EXISTS idx_product_categories_tenant_business ON public.product_categories(tenant_id, business_id);
CREATE INDEX IF NOT EXISTS idx_product_units_tenant_business ON public.product_units(tenant_id, business_id);
CREATE INDEX IF NOT EXISTS idx_product_items_tenant_business ON public.product_items(tenant_id, business_id);

-- Seed Data Kategori Awal
INSERT INTO public.product_categories (id, tenant_id, business_id, code, name, description, status)
VALUES 
  ('cat-01', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'CAT-001', 'Elektronik & Perangkat', 'Peralatan elektronik, audio, dan lighting pesta', 'ACTIVE'),
  ('cat-02', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'CAT-002', 'Jasa Dekorasi & Tema', 'Layanan dekorasi venue, floral, dan tata panggung', 'ACTIVE'),
  ('cat-03', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'CAT-003', 'Konsumsi & Catering', 'Paket makanan prasmanan, kue, dan beverages', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- Seed Data Satuan Awal
INSERT INTO public.product_units (id, tenant_id, business_id, code, symbol, name, status)
VALUES 
  ('unt-01', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'UNT-001', 'PCS', 'Pieces (Buah)', 'ACTIVE'),
  ('unt-02', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'UNT-002', 'SET', 'Set / Paket', 'ACTIVE'),
  ('unt-03', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'UNT-003', 'PKG', 'Package (Paket Layanan)', 'ACTIVE'),
  ('unt-04', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'UNT-004', 'JAM', 'Jam Layanan (Hours)', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- Seed Data Produk & Layanan Awal
INSERT INTO public.product_items (id, tenant_id, business_id, code, name, category, unit, price, cost, product_type, status, description, image_url, business_unit, cost_center_code, revenue_stream_code, target_omzet)
VALUES 
  ('prd-01', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'PRD-ELC-001', 'Sound System Wireless Portable 15"', 'Elektronik & Perangkat', 'UNIT', 3500000, 2800000, 'PHYSICAL', 'ACTIVE', 'Speaker aktif portable dengan 2 mic wireless untuk acara indoor/outdoor', 'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=300&auto=format&fit=crop&q=60', 'Bisnis A (Divisi Event Utama)', 'CC-EVT-01', 'REV-EVT-01', 35000000),
  ('prd-02', '11111111-1111-4111-8111-111111111111', '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f', 'PRD-SRV-001', 'Jasa Dekorasi Pelaminan Eksklusif', 'Jasa Dekorasi & Tema', 'PKG', 15000000, 10000000, 'SERVICE', 'ACTIVE', 'Layanan dekorasi lengkap pelaminan modern minimalis dengan bunga segar', 'https://images.unsplash.com/photo-1519741497674-611481863552?w=300&auto=format&fit=crop&q=60', 'Bisnis B (Divisi Dekorasi & Tema)', 'CC-DEK-01', 'REV-DEK-01', 75000000)
ON CONFLICT (id) DO NOTHING;
