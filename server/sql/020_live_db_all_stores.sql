-- Zyvora Enterprise ERP — Live PostgreSQL Persistence for All ERP Stores & CRM Customers (Script 020)

CREATE TABLE IF NOT EXISTS public.erp_kv_stores (
  store_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  business_id TEXT NOT NULL,
  customer_code VARCHAR(32) NOT NULL,
  customer_type VARCHAR(32) NOT NULL DEFAULT 'INDIVIDU',
  customer_name VARCHAR(200) NOT NULL,
  display_name VARCHAR(200) NOT NULL DEFAULT '',
  customer_group VARCHAR(100) NOT NULL DEFAULT 'Corporate',
  customer_source VARCHAR(100) NOT NULL DEFAULT 'Referral',
  customer_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  phone_number VARCHAR(60) NOT NULL DEFAULT '',
  whatsapp_number VARCHAR(60) NOT NULL DEFAULT '',
  email VARCHAR(200) NOT NULL DEFAULT '',
  alternative_phone VARCHAR(60) NOT NULL DEFAULT '',
  website VARCHAR(255) NOT NULL DEFAULT '',
  social_media VARCHAR(255) NOT NULL DEFAULT '',
  gender VARCHAR(32),
  date_of_birth VARCHAR(32),
  identity_type VARCHAR(60),
  identity_number VARCHAR(100),
  occupation VARCHAR(150),
  company_workplace VARCHAR(200),
  company_name VARCHAR(200),
  business_type VARCHAR(80),
  industry VARCHAR(150),
  npwp VARCHAR(80),
  company_website VARCHAR(255),
  company_size VARCHAR(80),
  contact_person VARCHAR(150),
  position VARCHAR(150),
  contacts JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_employee_id TEXT,
  addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  payment_term VARCHAR(80) NOT NULL DEFAULT 'NET 30',
  credit_limit NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_status VARCHAR(32) NOT NULL DEFAULT 'PKP',
  tax_number VARCHAR(80) NOT NULL DEFAULT '',
  default_currency VARCHAR(16) NOT NULL DEFAULT 'IDR',
  price_category VARCHAR(80) NOT NULL DEFAULT 'Harga Umum',
  preferred_payment_method VARCHAR(80) NOT NULL DEFAULT 'Transfer Bank',
  preferred_contact_method VARCHAR(80) NOT NULL DEFAULT 'WhatsApp',
  preferred_language VARCHAR(80) NOT NULL DEFAULT 'Bahasa Indonesia',
  preferred_communication_time VARCHAR(100) NOT NULL DEFAULT 'Jam Kerja',
  marketing_consent BOOLEAN NOT NULL DEFAULT TRUE,
  special_instructions TEXT NOT NULL DEFAULT '',
  internal_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_scope
  ON public.customers(tenant_id, business_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_scope_code
  ON public.customers(tenant_id, business_id, customer_code);
