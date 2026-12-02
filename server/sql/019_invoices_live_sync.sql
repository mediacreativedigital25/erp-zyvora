-- Zyvora Enterprise ERP — Live Sync Columns & Constraints for Invoices (Script 019)
-- Ensures Menu Print Faktur (invoices & invoice_items) persists full invoice metadata in live PostgreSQL/Supabase.

ALTER TABLE invoices
  DROP CONSTRAINT IF EXISTS invoices_status_check;

ALTER TABLE invoices
  ADD CONSTRAINT invoices_status_check
  CHECK (status IN ('DRAFT', 'ISSUED', 'UNPAID', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED'));

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS quotation_code VARCHAR(64) DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_code VARCHAR(32) DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_type VARCHAR(24) DEFAULT 'INDIVIDU',
  ADD COLUMN IF NOT EXISTS company_name VARCHAR(200) DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_contact_name VARCHAR(150) DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_email VARCHAR(200) DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(60) DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_npwp VARCHAR(60) DEFAULT '',
  ADD COLUMN IF NOT EXISTS event_title VARCHAR(255) DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_term_label VARCHAR(200) DEFAULT 'Tagihan Penuh',
  ADD COLUMN IF NOT EXISTS payment_percentage NUMERIC(6, 2) NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(80) DEFAULT 'Transfer Bank',
  ADD COLUMN IF NOT EXISTS bank_name VARCHAR(100) DEFAULT 'Bank BCA',
  ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(80) DEFAULT '',
  ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(200) DEFAULT '',
  ADD COLUMN IF NOT EXISTS sales_person_name VARCHAR(150) DEFAULT '',
  ADD COLUMN IF NOT EXISTS print_status VARCHAR(24) NOT NULL DEFAULT 'NOT_PRINTED',
  ADD COLUMN IF NOT EXISTS printed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS schedule_id VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS schedule_code VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS created_by VARCHAR(150) DEFAULT '';

ALTER TABLE invoice_items
  ADD COLUMN IF NOT EXISTS product_code VARCHAR(64) DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_invoices_scope_created
  ON invoices(tenant_id, business_id, created_at DESC);
