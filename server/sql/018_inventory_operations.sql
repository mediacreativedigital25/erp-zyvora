-- ====================================================================
-- ZYVORA ENTERPRISE ERP — PENERIMAAN, PENGELUARAN & TRANSFER STOK
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.inventory_receipts (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    receipt_no VARCHAR(64) NOT NULL,
    receipt_date DATE NOT NULL,
    warehouse_id TEXT NOT NULL,
    warehouse_name VARCHAR(200) NOT NULL,
    source_category VARCHAR(48) NOT NULL,
    supplier_name VARCHAR(200) DEFAULT '',
    reference_doc VARCHAR(100) DEFAULT '',
    notes TEXT DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    total_qty NUMERIC NOT NULL DEFAULT 0,
    total_value NUMERIC NOT NULL DEFAULT 0,
    created_by VARCHAR(150),
    posted_by VARCHAR(150),
    posted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_receipt_items (
    id TEXT PRIMARY KEY,
    receipt_id TEXT NOT NULL REFERENCES public.inventory_receipts(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    sku VARCHAR(64) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    product_type VARCHAR(32) NOT NULL DEFAULT 'PHYSICAL',
    unit VARCHAR(30) DEFAULT 'PCS',
    qty NUMERIC NOT NULL DEFAULT 0,
    unit_cost NUMERIC NOT NULL DEFAULT 0,
    subtotal NUMERIC NOT NULL DEFAULT 0,
    item_notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.inventory_issues (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    issue_no VARCHAR(64) NOT NULL,
    issue_date DATE NOT NULL,
    warehouse_id TEXT NOT NULL,
    warehouse_name VARCHAR(200) NOT NULL,
    issue_category VARCHAR(48) NOT NULL,
    recipient_name VARCHAR(200) DEFAULT '',
    reference_doc VARCHAR(100) DEFAULT '',
    notes TEXT DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    total_qty NUMERIC NOT NULL DEFAULT 0,
    total_value NUMERIC NOT NULL DEFAULT 0,
    created_by VARCHAR(150),
    posted_by VARCHAR(150),
    posted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_issue_items (
    id TEXT PRIMARY KEY,
    issue_id TEXT NOT NULL REFERENCES public.inventory_issues(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    sku VARCHAR(64) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    product_type VARCHAR(32) NOT NULL DEFAULT 'PHYSICAL',
    unit VARCHAR(30) DEFAULT 'PCS',
    available_before NUMERIC NOT NULL DEFAULT 0,
    qty NUMERIC NOT NULL DEFAULT 0,
    unit_cost NUMERIC NOT NULL DEFAULT 0,
    subtotal NUMERIC NOT NULL DEFAULT 0,
    item_notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.inventory_transfers (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL,
    business_id UUID NOT NULL,
    transfer_no VARCHAR(64) NOT NULL,
    transfer_date DATE NOT NULL,
    from_warehouse_id TEXT NOT NULL,
    from_warehouse_name VARCHAR(200) NOT NULL,
    to_warehouse_id TEXT NOT NULL,
    to_warehouse_name VARCHAR(200) NOT NULL,
    pic_name VARCHAR(150) DEFAULT '',
    notes TEXT DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT', -- DRAFT | IN_TRANSIT | COMPLETED | CANCELLED
    total_qty NUMERIC NOT NULL DEFAULT 0,
    total_value NUMERIC NOT NULL DEFAULT 0,
    created_by VARCHAR(150),
    dispatched_by VARCHAR(150),
    dispatched_at TIMESTAMPTZ,
    completed_by VARCHAR(150),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_transfer_items (
    id TEXT PRIMARY KEY,
    transfer_id TEXT NOT NULL REFERENCES public.inventory_transfers(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    sku VARCHAR(64) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    product_type VARCHAR(32) NOT NULL DEFAULT 'PHYSICAL',
    unit VARCHAR(30) DEFAULT 'PCS',
    source_available_before NUMERIC NOT NULL DEFAULT 0,
    qty NUMERIC NOT NULL DEFAULT 0,
    unit_cost NUMERIC NOT NULL DEFAULT 0,
    subtotal NUMERIC NOT NULL DEFAULT 0,
    item_notes TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_inv_rcp_scope ON public.inventory_receipts(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_inv_iss_scope ON public.inventory_issues(tenant_id, business_id, status);
CREATE INDEX IF NOT EXISTS idx_inv_trf_scope ON public.inventory_transfers(tenant_id, business_id, status);
