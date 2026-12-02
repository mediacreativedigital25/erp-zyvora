-- Zyvora Enterprise ERP — Purchasing Vendor Bills (Tagihan) & Supplier Payments
-- Migration 012

CREATE TABLE IF NOT EXISTS vendor_bills (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  goods_receipt_id UUID REFERENCES goods_receipts(id) ON DELETE RESTRICT,
  goods_receipt_code VARCHAR(40),
  purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE RESTRICT,
  purchase_order_code VARCHAR(40),
  bill_date DATE NOT NULL,
  due_date DATE NOT NULL,
  supplier_id VARCHAR(80) NOT NULL,
  supplier_code VARCHAR(40),
  supplier_name VARCHAR(200) NOT NULL,
  vendor_invoice_number VARCHAR(100),
  category VARCHAR(120) DEFAULT 'Utang Vendor & Supplier',
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(6, 2) NOT NULL DEFAULT 11,
  tax_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  shipping_cost NUMERIC(18, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'UNPAID',
  payable_id VARCHAR(80),
  payable_code VARCHAR(40),
  notes TEXT,
  void_reason TEXT,
  created_by VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, business_id, code)
);

CREATE TABLE IF NOT EXISTS vendor_bill_items (
  id UUID PRIMARY KEY,
  vendor_bill_id UUID NOT NULL REFERENCES vendor_bills(id) ON DELETE CASCADE,
  product_id VARCHAR(80),
  product_code VARCHAR(60),
  item_name VARCHAR(255) NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'PCS',
  quantity NUMERIC(14, 3) NOT NULL DEFAULT 1,
  unit_price NUMERIC(18, 2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 1
);
