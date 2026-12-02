-- Zyvora Enterprise ERP — Complete Supabase Database Migration (Script 009)
-- Schema migration for remaining ERP modules: Employees, Sales Orders, Invoices, Shipments, Schedules, Resources, Finance, Accounting, Legal Entities

-- 1. EMPLOYEES TABLE
CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  employee_number VARCHAR(32) NOT NULL,
  full_name VARCHAR(200) NOT NULL,
  email VARCHAR(200) NOT NULL,
  phone VARCHAR(60) DEFAULT '',
  department_id VARCHAR(64) DEFAULT '',
  department_name VARCHAR(150) DEFAULT '',
  position_id VARCHAR(64) DEFAULT '',
  position_title VARCHAR(150) DEFAULT '',
  employment_status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE','PROBATION','CONTRACT','RESIGNED','TERMINATED')),
  hire_date DATE NULL,
  salary NUMERIC(18, 2) NOT NULL DEFAULT 0,
  address TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_employees_number UNIQUE (tenant_id, business_id, employee_number)
);

-- 2. SALES ORDERS TABLES
CREATE TABLE IF NOT EXISTS sales_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  order_number VARCHAR(32) NOT NULL,
  quotation_id VARCHAR(64) DEFAULT '',
  quotation_number VARCHAR(32) DEFAULT '',
  order_date DATE NOT NULL,
  delivery_date DATE NULL,
  customer_id VARCHAR(64) NOT NULL,
  customer_code VARCHAR(32) NOT NULL DEFAULT '',
  customer_name VARCHAR(200) NOT NULL DEFAULT '',
  project_title VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('DRAFT','CONFIRMED','IN_PROGRESS','COMPLETED','CANCELLED')),
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  payment_status VARCHAR(32) NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID','PARTIAL','PAID')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_sales_orders_number UNIQUE (tenant_id, business_id, order_number)
);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id VARCHAR(64) NOT NULL,
  item_name VARCHAR(255) NOT NULL,
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit VARCHAR(32) NOT NULL DEFAULT 'Unit',
  unit_price NUMERIC(18, 2) NOT NULL CHECK (unit_price >= 0),
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 1
);

-- 3. INVOICES TABLES
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  invoice_number VARCHAR(32) NOT NULL,
  sales_order_id VARCHAR(64) DEFAULT '',
  order_number VARCHAR(32) DEFAULT '',
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(200) NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('DRAFT','ISSUED','PARTIAL','PAID','OVERDUE','CANCELLED')),
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_invoices_number UNIQUE (tenant_id, business_id, invoice_number)
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  item_name VARCHAR(255) NOT NULL,
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit VARCHAR(32) NOT NULL DEFAULT 'Unit',
  unit_price NUMERIC(18, 2) NOT NULL CHECK (unit_price >= 0),
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 1
);

-- 4. SHIPMENTS TABLES
CREATE TABLE IF NOT EXISTS shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  shipment_number VARCHAR(32) NOT NULL,
  sales_order_id VARCHAR(64) DEFAULT '',
  order_number VARCHAR(32) DEFAULT '',
  shipment_date DATE NOT NULL,
  recipient_name VARCHAR(200) NOT NULL DEFAULT '',
  destination_address TEXT NOT NULL DEFAULT '',
  courier_name VARCHAR(100) DEFAULT '',
  tracking_number VARCHAR(100) DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'PREPARING' CHECK (status IN ('PREPARING','DISPATCHED','IN_TRANSIT','DELIVERED','RETURNED')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_shipments_number UNIQUE (tenant_id, business_id, shipment_number)
);

-- 5. SCHEDULES & RESOURCES TABLES
CREATE TABLE IF NOT EXISTS resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'Staff',
  status VARCHAR(32) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','BOOKED','MAINTENANCE','INACTIVE')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'Event',
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  location VARCHAR(255) DEFAULT '',
  resource_id VARCHAR(64) DEFAULT '',
  resource_name VARCHAR(200) DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED','IN_PROGRESS','COMPLETED','CANCELLED')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. FINANCE TABLES
CREATE TABLE IF NOT EXISTS finance_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  account_code VARCHAR(32) NOT NULL,
  account_name VARCHAR(150) NOT NULL,
  account_type VARCHAR(50) NOT NULL DEFAULT 'BANK' CHECK (account_type IN ('CASH','BANK','E_WALLET','CREDIT')),
  balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_finance_account_code UNIQUE (tenant_id, business_id, account_code)
);

CREATE TABLE IF NOT EXISTS finance_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  transaction_number VARCHAR(32) NOT NULL,
  transaction_date DATE NOT NULL,
  transaction_type VARCHAR(32) NOT NULL CHECK (transaction_type IN ('INCOME','EXPENSE','TRANSFER')),
  account_id VARCHAR(64) NOT NULL,
  account_name VARCHAR(150) NOT NULL DEFAULT '',
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  counterparty VARCHAR(200) DEFAULT '',
  category VARCHAR(100) DEFAULT '',
  description TEXT DEFAULT '',
  reference_number VARCHAR(100) DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. ACCOUNTING TABLES
CREATE TABLE IF NOT EXISTS accounting_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(150) NOT NULL,
  type VARCHAR(50) NOT NULL CHECK (type IN ('ASSET','LIABILITY','EQUITY','REVENUE','EXPENSE')),
  balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_accounting_account_code UNIQUE (tenant_id, business_id, code)
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  entry_number VARCHAR(32) NOT NULL,
  entry_date DATE NOT NULL,
  description TEXT NOT NULL,
  reference VARCHAR(100) DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('DRAFT','POSTED','VOID')),
  total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_journal_entry_number UNIQUE (tenant_id, business_id, entry_number)
);

CREATE TABLE IF NOT EXISTS journal_entry_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id VARCHAR(64) NOT NULL,
  account_code VARCHAR(32) NOT NULL,
  account_name VARCHAR(150) NOT NULL,
  debit NUMERIC(18, 2) NOT NULL DEFAULT 0,
  credit NUMERIC(18, 2) NOT NULL DEFAULT 0,
  description TEXT DEFAULT ''
);

-- 8. LEGAL ENTITIES TABLES
CREATE TABLE IF NOT EXISTS legal_entities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  entity_code VARCHAR(32) NOT NULL,
  entity_name VARCHAR(200) NOT NULL,
  legal_form VARCHAR(100) NOT NULL DEFAULT 'PT',
  npwp VARCHAR(60) DEFAULT '',
  address TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_legal_entities_code UNIQUE (tenant_id, business_id, entity_code)
);

-- INDEXES FOR PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_employees_scope ON employees(tenant_id, business_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_scope ON sales_orders(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_scope ON invoices(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_shipments_scope ON shipments(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_schedules_scope ON schedules(tenant_id, business_id, start_time);
CREATE INDEX IF NOT EXISTS idx_finance_tx_scope ON finance_transactions(tenant_id, business_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_journal_entries_scope ON journal_entries(tenant_id, business_id, entry_date);
