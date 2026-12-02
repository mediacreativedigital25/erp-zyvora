-- Migration 015: Katalog Permission Otomatis Berbasis Menu (erp_permissions)
-- Menyimpan daftar permission fungsional dan permission per-menu yang disinkronkan otomatis saat server start

CREATE TABLE IF NOT EXISTS public.erp_permissions (
  code TEXT PRIMARY KEY,
  module_id TEXT NOT NULL,
  module_label TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'SYSTEM',
  menu_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_erp_permissions_module ON public.erp_permissions(module_id);
CREATE INDEX IF NOT EXISTS idx_erp_permissions_menu ON public.erp_permissions(menu_id);
