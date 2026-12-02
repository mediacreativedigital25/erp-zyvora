-- Migration 021: Full Multi-Domain, Custom Domain Branding & Cloudflare Integration

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS custom_domain TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS domain_status TEXT NOT NULL DEFAULT 'UNCONFIGURED',
  ADD COLUMN IF NOT EXISTS domain_verification_token TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS domain_verified_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS domain_branding_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS domain_branding_tagline TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS domain_logo_url TEXT NOT NULL DEFAULT '';

-- Normalize any existing custom_domain whitespace/case before enforcing uniqueness
UPDATE public.tenants
SET custom_domain = LOWER(TRIM(custom_domain))
WHERE custom_domain <> LOWER(TRIM(custom_domain));

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_custom_domain_unique
  ON public.tenants (LOWER(custom_domain))
  WHERE custom_domain <> '';

ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS primary_domain TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cloudflare_cname_target TEXT NOT NULL DEFAULT '';
