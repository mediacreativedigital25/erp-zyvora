-- Zyvora Enterprise ERP — Sales Quotations Schema
-- Relational schema for quotations, line items, attachments, and workflow status history

CREATE TABLE IF NOT EXISTS quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  quotation_number VARCHAR(32) NOT NULL,
  quotation_date DATE NOT NULL,
  valid_until DATE NOT NULL,
  sales_person_id VARCHAR(64) NOT NULL,
  sales_person_name VARCHAR(200) NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT','WAITING_APPROVAL','APPROVED','SENT','ACCEPTED','REJECTED','EXPIRED','CANCELLED')),
  reference_number VARCHAR(120) DEFAULT '',

  -- Customer & Project
  customer_id VARCHAR(64) NOT NULL,
  customer_code VARCHAR(32) NOT NULL DEFAULT '',
  customer_name VARCHAR(200) NOT NULL DEFAULT '',
  company_name VARCHAR(200) DEFAULT '',
  customer_contact_id VARCHAR(64) DEFAULT '',
  customer_contact_name VARCHAR(200) DEFAULT '',
  customer_email VARCHAR(200) DEFAULT '',
  customer_phone VARCHAR(60) DEFAULT '',
  customer_address TEXT DEFAULT '',
  customer_npwp VARCHAR(60) DEFAULT '',
  project_title VARCHAR(255) NOT NULL,
  event_start_date DATE NULL,
  event_end_date DATE NULL,
  project_location VARCHAR(255) DEFAULT '',

  -- Pricing Summary
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_item_discount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  global_discount_type VARCHAR(16) NOT NULL DEFAULT 'AMOUNT' CHECK (global_discount_type IN ('AMOUNT','PERCENT')),
  global_discount_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
  global_discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_discount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  additional_costs JSONB NOT NULL DEFAULT '[]'::jsonb,
  additional_cost_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  dpp NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(18, 2) NOT NULL DEFAULT 0,

  -- Terms & Notes
  payment_terms JSONB NOT NULL DEFAULT '[]'::jsonb,
  payment_method VARCHAR(100) NOT NULL DEFAULT 'Transfer Bank',
  schedule_notes TEXT DEFAULT '',
  customer_notes TEXT DEFAULT '',
  internal_notes TEXT DEFAULT '',
  converted_to_so_code VARCHAR(64) NULL,

  created_by VARCHAR(150) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_quotations_scope_number UNIQUE (tenant_id, business_id, quotation_number),
  CONSTRAINT chk_quotations_valid_until CHECK (valid_until >= quotation_date)
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id VARCHAR(64) NOT NULL,
  product_code VARCHAR(64) NOT NULL DEFAULT '',
  item_name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  item_type VARCHAR(16) NOT NULL DEFAULT 'SERVICE' CHECK (item_type IN ('PRODUCT','SERVICE')),
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit VARCHAR(32) NOT NULL DEFAULT 'Unit',
  unit_price NUMERIC(18, 2) NOT NULL CHECK (unit_price >= 0),
  discount_type VARCHAR(16) NOT NULL DEFAULT 'AMOUNT' CHECK (discount_type IN ('AMOUNT','PERCENT')),
  discount_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(6, 2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS quotation_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  file_name VARCHAR(255) NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  mime_type VARCHAR(150) NOT NULL DEFAULT '',
  storage_provider VARCHAR(32) NOT NULL DEFAULT 'LOCAL',
  object_key TEXT DEFAULT '',
  view_url TEXT DEFAULT '',
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quotation_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  from_status VARCHAR(32) NULL,
  to_status VARCHAR(32) NOT NULL,
  changed_by VARCHAR(150) NOT NULL,
  changed_by_role VARCHAR(50) NOT NULL,
  notes TEXT DEFAULT '',
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quotations_scope_status ON quotations(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_quotations_customer ON quotations(customer_id);
CREATE INDEX IF NOT EXISTS idx_quotations_sales_person ON quotations(sales_person_id);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation ON quotation_items(quotation_id);
CREATE INDEX IF NOT EXISTS idx_quotation_attachments_quotation ON quotation_attachments(quotation_id);
CREATE INDEX IF NOT EXISTS idx_quotation_history_quotation ON quotation_status_history(quotation_id);
