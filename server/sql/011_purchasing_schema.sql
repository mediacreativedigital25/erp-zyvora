-- Zyvora Enterprise ERP — Purchasing Module Schema (PR, PO, Goods Receipt)
-- Migration 011

CREATE TABLE IF NOT EXISTS purchase_requisitions (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  requisition_number VARCHAR(40) NOT NULL,
  request_date DATE NOT NULL,
  needed_date DATE NOT NULL,
  requester_id VARCHAR(80),
  requester_name VARCHAR(160) NOT NULL,
  department_name VARCHAR(160),
  warehouse_id VARCHAR(80),
  warehouse_name VARCHAR(160),
  suggested_supplier_id VARCHAR(80),
  suggested_supplier_name VARCHAR(160),
  purpose_title VARCHAR(255) NOT NULL,
  priority VARCHAR(30) NOT NULL DEFAULT 'NORMAL',
  status VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
  estimated_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  converted_to_po_id UUID,
  converted_to_po_code VARCHAR(40),
  created_by VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, business_id, requisition_number)
);

CREATE TABLE IF NOT EXISTS purchase_requisition_items (
  id UUID PRIMARY KEY,
  requisition_id UUID NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
  product_id VARCHAR(80),
  product_code VARCHAR(60),
  item_name VARCHAR(255) NOT NULL,
  item_type VARCHAR(30) NOT NULL DEFAULT 'PHYSICAL',
  description TEXT,
  quantity NUMERIC(14, 3) NOT NULL DEFAULT 1,
  unit VARCHAR(40) NOT NULL DEFAULT 'PCS',
  estimated_unit_price NUMERIC(18, 2) NOT NULL DEFAULT 0,
  estimated_subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  requisition_id UUID REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
  requisition_code VARCHAR(40),
  order_date DATE NOT NULL,
  expected_delivery_date DATE NOT NULL,
  supplier_id VARCHAR(80) NOT NULL,
  supplier_code VARCHAR(40),
  supplier_name VARCHAR(200) NOT NULL,
  supplier_contact_name VARCHAR(160),
  supplier_phone VARCHAR(60),
  warehouse_id VARCHAR(80),
  warehouse_name VARCHAR(160),
  buyer_name VARCHAR(160),
  payment_terms VARCHAR(120) DEFAULT 'NET 14',
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(6, 2) NOT NULL DEFAULT 11,
  tax_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  shipping_cost NUMERIC(18, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  status VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
  receipt_code VARCHAR(40),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, business_id, code)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id UUID PRIMARY KEY,
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id VARCHAR(80),
  product_code VARCHAR(60),
  item_name VARCHAR(255) NOT NULL,
  item_type VARCHAR(30) NOT NULL DEFAULT 'PHYSICAL',
  description TEXT,
  quantity NUMERIC(14, 3) NOT NULL DEFAULT 1,
  received_qty NUMERIC(14, 3) NOT NULL DEFAULT 0,
  unit VARCHAR(40) NOT NULL DEFAULT 'PCS',
  unit_price NUMERIC(18, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  business_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
  purchase_order_code VARCHAR(40) NOT NULL,
  requisition_code VARCHAR(40),
  receipt_date DATE NOT NULL,
  supplier_id VARCHAR(80) NOT NULL,
  supplier_name VARCHAR(200) NOT NULL,
  warehouse_id VARCHAR(80) NOT NULL,
  warehouse_name VARCHAR(160) NOT NULL,
  delivery_note_number VARCHAR(100),
  courier_name VARCHAR(160),
  receiver_name VARCHAR(160) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'INSPECTING',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, business_id, code)
);

CREATE TABLE IF NOT EXISTS goods_receipt_items (
  id UUID PRIMARY KEY,
  goods_receipt_id UUID NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  po_item_id UUID,
  product_id VARCHAR(80),
  product_code VARCHAR(60),
  item_name VARCHAR(255) NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'PCS',
  ordered_qty NUMERIC(14, 3) NOT NULL DEFAULT 0,
  previously_received_qty NUMERIC(14, 3) NOT NULL DEFAULT 0,
  received_now_qty NUMERIC(14, 3) NOT NULL DEFAULT 0,
  condition VARCHAR(30) NOT NULL DEFAULT 'BAIK',
  notes TEXT
);
