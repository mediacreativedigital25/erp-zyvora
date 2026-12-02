-- Migration 016: Custom Domain support for tenants
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS custom_domain TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_tenants_custom_domain ON public.tenants(custom_domain);
