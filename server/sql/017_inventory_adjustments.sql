-- ====================================================================
-- ZYVORA ENTERPRISE ERP — PERSEDIAAN & PENYESUAIAN STOK (ADJUSTMENT)
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.inventory_stock_balances (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    warehouse_id TEXT NOT NULL,
    warehouse_name VARCHAR(200) NOT NULL,
    product_id TEXT NOT NULL,
    sku VARCHAR(64) NOT NULL,
    qty NUMERIC NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_adjustments (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    adjustment_no VARCHAR(64) NOT NULL,
    adjustment_date DATE NOT NULL,
    warehouse_id TEXT NOT NULL,
    warehouse_name VARCHAR(200) NOT NULL,
    adjustment_type VARCHAR(24) NOT NULL, -- INCREASE | DECREASE | SET
    reason_category VARCHAR(48) NOT NULL,
    notes TEXT DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT', -- DRAFT | POSTED | CANCELLED
    total_delta_qty NUMERIC NOT NULL DEFAULT 0,
    total_value_impact NUMERIC NOT NULL DEFAULT 0,
    created_by VARCHAR(150),
    posted_by VARCHAR(150),
    posted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_adjustment_items (
    id TEXT PRIMARY KEY,
    adjustment_id TEXT NOT NULL REFERENCES public.inventory_adjustments(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    sku VARCHAR(64) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    product_type VARCHAR(32) NOT NULL DEFAULT 'PHYSICAL',
    unit VARCHAR(30) DEFAULT 'PCS',
    system_qty NUMERIC NOT NULL DEFAULT 0,
    actual_qty NUMERIC NOT NULL DEFAULT 0,
    delta_qty NUMERIC NOT NULL DEFAULT 0,
    unit_cost NUMERIC NOT NULL DEFAULT 0,
    value_impact NUMERIC NOT NULL DEFAULT 0,
    item_notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    movement_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ref_no VARCHAR(64) NOT NULL,
    source_type VARCHAR(32) NOT NULL DEFAULT 'ADJUSTMENT', -- RECEIPT | ISSUE | TRANSFER | ADJUSTMENT | OPNAME
    direction VARCHAR(8) NOT NULL, -- IN | OUT
    warehouse_id TEXT NOT NULL,
    warehouse_name VARCHAR(200) NOT NULL,
    product_id TEXT NOT NULL,
    sku VARCHAR(64) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    qty NUMERIC NOT NULL DEFAULT 0,
    balance_after NUMERIC NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    created_by VARCHAR(150),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inv_bal_scope ON public.inventory_stock_balances(tenant_id, business_id, sku);
CREATE INDEX IF NOT EXISTS idx_inv_adj_scope ON public.inventory_adjustments(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_inv_mov_scope ON public.inventory_movements(tenant_id, business_id, movement_date DESC);
