-- Migration 014: Platform Management (Khusus SUPER_ADMIN)
-- Mencakup Manajemen Tenant, Manajemen Paket, Pengaturan Modul, dan Pengaturan Platform

-- 1. Pastikan kolom tambahan pada public.tenants tersedia
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS package_code TEXT NOT NULL DEFAULT 'ENTERPRISE',
  ADD COLUMN IF NOT EXISTS owner_email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS max_users INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

INSERT INTO public.tenants (id, tenant_code, tenant_name, tier, status, package_code)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'TEN001',
  'Hizaki Group',
  'ENTERPRISE',
  'ACTIVE',
  'ENTERPRISE'
)
ON CONFLICT (id) DO NOTHING;

-- 2. Tabel Paket Langganan (Manajemen Paket)
CREATE TABLE IF NOT EXISTS public.platform_packages (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  monthly_price BIGINT NOT NULL DEFAULT 0,
  yearly_price BIGINT NOT NULL DEFAULT 0,
  max_users INTEGER NOT NULL DEFAULT 5,
  max_businesses INTEGER NOT NULL DEFAULT 1,
  max_branches INTEGER NOT NULL DEFAULT 3,
  included_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_packages (
  code, name, description, monthly_price, yearly_price,
  max_users, max_businesses, max_branches, included_modules, is_active, is_system
)
VALUES
  (
    'STARTER',
    'Starter',
    'Paket dasar untuk usaha rintisan dengan fitur inti profil bisnis, produk, CRM, dan penjualan.',
    299000,
    2990000,
    5,
    1,
    2,
    '["business_management","products","crm","sales","finance"]'::jsonb,
    TRUE,
    TRUE
  ),
  (
    'PRO',
    'Professional',
    'Paket menengah untuk perusahaan berkembang dengan modul persediaan, pembelian, HR, dan operasional.',
    799000,
    7990000,
    25,
    3,
    10,
    '["business_management","hr","products","inventory","crm","sales","purchasing","ops","finance"]'::jsonb,
    TRUE,
    TRUE
  ),
  (
    'ENTERPRISE',
    'Enterprise',
    'Paket penuh multi-bisnis & multi-cabang dengan akuntansi lengkap, aset tetap, dan kapasitas tak terbatas.',
    1999000,
    19990000,
    250,
    25,
    100,
    '["business_management","hr","products","inventory","crm","sales","purchasing","ops","finance","accounting"]'::jsonb,
    TRUE,
    TRUE
  )
ON CONFLICT (code) DO NOTHING;

-- 3. Tabel Pengaturan Modul Global (Pengaturan Modul)
CREATE TABLE IF NOT EXISTS public.platform_module_configs (
  module_code TEXT PRIMARY KEY,
  module_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'CORE',
  description TEXT NOT NULL DEFAULT '',
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  min_package TEXT NOT NULL DEFAULT 'STARTER',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_module_configs (module_code, module_name, category, description, is_enabled, min_package)
VALUES
  ('business_management', 'Profil & Pengaturan Business', 'CORE', 'Identitas perusahaan, business mapping, cabang, dan konfigurasi pajak.', TRUE, 'STARTER'),
  ('hr', 'HR & Payroll', 'OPERATIONAL', 'Manajemen karyawan, departemen, jabatan, kehadiran, dan penggajian.', TRUE, 'PRO'),
  ('products', 'Produk & Layanan', 'CORE', 'Katalog produk, kategori, satuan unit, dan daftar harga.', TRUE, 'STARTER'),
  ('inventory', 'Persediaan (Inventory)', 'OPERATIONAL', 'Stok gudang, penerimaan, pengeluaran, transfer, opname, dan valuasi.', TRUE, 'PRO'),
  ('crm', 'CRM (Pelanggan & Supplier)', 'CORE', 'Database pelanggan, prospek, supplier, aktivitas, dan follow-up.', TRUE, 'STARTER'),
  ('sales', 'Penjualan (Sales)', 'CORE', 'Penawaran, pesanan penjualan, cetak faktur, dan pengiriman.', TRUE, 'STARTER'),
  ('purchasing', 'Pembelian (Purchasing)', 'OPERATIONAL', 'Permintaan pembelian, PO, penerimaan barang, tagihan, dan retur.', TRUE, 'PRO'),
  ('ops', 'Booking & Operasional', 'OPERATIONAL', 'Kalender, jadwal layanan, alokasi resource, check-in, dan penyelesaian.', TRUE, 'PRO'),
  ('finance', 'Keuangan (Finance)', 'FINANCE', 'Kas & bank, piutang, utang, transfer dana, dan rekonsiliasi bank.', TRUE, 'STARTER'),
  ('accounting', 'Akuntansi (Accounting)', 'FINANCE', 'Daftar akun (COA), jurnal umum, buku besar, aset tetap, penyusutan, dan tutup buku.', TRUE, 'ENTERPRISE')
ON CONFLICT (module_code) DO NOTHING;

-- 4. Tabel Pengaturan Platform Global (Pengaturan Platform)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id TEXT PRIMARY KEY,
  platform_name TEXT NOT NULL DEFAULT 'Zyvora Enterprise ERP',
  support_email TEXT NOT NULL DEFAULT 'support@zyvora.id',
  default_package_code TEXT NOT NULL DEFAULT 'STARTER',
  allow_self_signup BOOLEAN NOT NULL DEFAULT TRUE,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message TEXT NOT NULL DEFAULT 'Sistem sedang dalam pemeliharaan terjadwal.',
  enforce_strong_password BOOLEAN NOT NULL DEFAULT TRUE,
  session_timeout_hours INTEGER NOT NULL DEFAULT 24,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_settings (
  id, platform_name, support_email, default_package_code,
  allow_self_signup, maintenance_mode, maintenance_message,
  enforce_strong_password, session_timeout_hours
)
VALUES (
  'global',
  'Zyvora Enterprise ERP',
  'support@zyvora.id',
  'STARTER',
  TRUE,
  FALSE,
  'Sistem sedang dalam pemeliharaan terjadwal.',
  TRUE,
  24
)
ON CONFLICT (id) DO NOTHING;
