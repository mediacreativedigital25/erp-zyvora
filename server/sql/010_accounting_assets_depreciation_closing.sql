-- Zyvora Enterprise ERP — Accounting Fixed Assets, Depreciation & Period Closing Schema (Script 010)

CREATE TABLE IF NOT EXISTS fixed_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(32) NOT NULL DEFAULT 'PERALATAN'
    CHECK (category IN ('PERALATAN','KENDARAAN','FURNITUR','ELEKTRONIK','BANGUNAN','LAINNYA')),
  acquisition_date DATE NOT NULL,
  acquisition_cost NUMERIC(18, 2) NOT NULL CHECK (acquisition_cost > 0),
  salvage_value NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (salvage_value >= 0),
  useful_life_months INT NOT NULL CHECK (useful_life_months > 0),
  depreciation_method VARCHAR(32) NOT NULL DEFAULT 'STRAIGHT_LINE'
    CHECK (depreciation_method IN ('STRAIGHT_LINE','DECLINING_BALANCE')),
  asset_account_id VARCHAR(64) NOT NULL,
  accum_depr_account_id VARCHAR(64) NOT NULL,
  depr_expense_account_id VARCHAR(64) NOT NULL,
  accumulated_depreciation NUMERIC(18, 2) NOT NULL DEFAULT 0,
  last_depreciated_period VARCHAR(10) NULL,
  location VARCHAR(150) DEFAULT '',
  serial_number VARCHAR(100) DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE','FULLY_DEPRECIATED','DISPOSED')),
  disposed_at DATE NULL,
  disposal_proceeds NUMERIC(18, 2) DEFAULT 0,
  disposal_notes TEXT DEFAULT '',
  acquisition_journal_id VARCHAR(64) NULL,
  notes TEXT DEFAULT '',
  created_by VARCHAR(150) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fixed_assets_code UNIQUE (tenant_id, business_id, code)
);

CREATE TABLE IF NOT EXISTS depreciation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  code VARCHAR(32) NOT NULL,
  period VARCHAR(10) NOT NULL,
  posting_date DATE NOT NULL,
  asset_count INT NOT NULL DEFAULT 0,
  total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  journal_id VARCHAR(64) NOT NULL,
  journal_code VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED','VOID')),
  void_reason TEXT DEFAULT '',
  voided_at TIMESTAMPTZ NULL,
  voided_by VARCHAR(150) DEFAULT '',
  notes TEXT DEFAULT '',
  created_by VARCHAR(150) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_depreciation_runs_code UNIQUE (tenant_id, business_id, code)
);

CREATE TABLE IF NOT EXISTS closing_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  code VARCHAR(32) NOT NULL,
  period_type VARCHAR(16) NOT NULL DEFAULT 'MONTHLY' CHECK (period_type IN ('MONTHLY','YEARLY')),
  period_key VARCHAR(16) NOT NULL,
  period_label VARCHAR(100) NOT NULL,
  closing_date DATE NOT NULL,
  total_revenue NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_cogs NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_expense NUMERIC(18, 2) NOT NULL DEFAULT 0,
  net_income NUMERIC(18, 2) NOT NULL DEFAULT 0,
  retained_earnings_account_id VARCHAR(64) NOT NULL,
  closing_journal_id VARCHAR(64) NOT NULL,
  closing_journal_code VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'CLOSED' CHECK (status IN ('CLOSED','REOPENED')),
  reopen_reason TEXT DEFAULT '',
  reopened_at TIMESTAMPTZ NULL,
  reopened_by VARCHAR(150) DEFAULT '',
  notes TEXT DEFAULT '',
  created_by VARCHAR(150) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_closing_periods_code UNIQUE (tenant_id, business_id, code)
);

CREATE INDEX IF NOT EXISTS idx_fixed_assets_scope ON fixed_assets(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_depreciation_runs_scope ON depreciation_runs(tenant_id, business_id, period);
CREATE INDEX IF NOT EXISTS idx_closing_periods_scope ON closing_periods(tenant_id, business_id, period_key);
