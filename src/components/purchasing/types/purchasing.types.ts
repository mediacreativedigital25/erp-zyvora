export type PurchaseRequisitionStatus =
  | 'DRAFT'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'CONVERTED'
  | 'REJECTED'
  | 'CANCELLED';

export type PurchaseRequisitionPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface PurchaseRequisitionItem {
  id: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  itemType: 'PHYSICAL' | 'SERVICE';
  description?: string;
  quantity: number;
  unit: string;
  estimatedUnitPrice: number;
  estimatedSubtotal: number;
  notes?: string;
  sortOrder: number;
}

export interface PurchaseRequisitionRecord {
  id: string;
  tenantId: string;
  businessId: string;
  requisitionNumber: string;
  requestDate: string;
  neededDate: string;
  requesterId?: string;
  requesterName: string;
  departmentName?: string;
  warehouseId?: string;
  warehouseName?: string;
  suggestedSupplierId?: string;
  suggestedSupplierName?: string;
  purposeTitle: string;
  priority: PurchaseRequisitionPriority;
  status: PurchaseRequisitionStatus;
  items: PurchaseRequisitionItem[];
  estimatedTotal: number;
  notes?: string;
  convertedToPoId?: string;
  convertedToPoCode?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'ORDERED'
  | 'PARTIAL_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export interface PurchaseOrderItem {
  id: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  itemType: 'PHYSICAL' | 'SERVICE';
  description?: string;
  quantity: number;
  receivedQty: number;
  unit: string;
  unitPrice: number;
  discountAmount: number;
  subtotal: number;
  sortOrder: number;
}

export interface PurchaseOrderRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  requisitionId?: string;
  requisitionCode?: string;
  orderDate: string;
  expectedDeliveryDate: string;
  supplierId: string;
  supplierCode?: string;
  supplierName: string;
  supplierContactName?: string;
  supplierPhone?: string;
  warehouseId?: string;
  warehouseName?: string;
  buyerName: string;
  paymentTerms: string;
  items: PurchaseOrderItem[];
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  shippingCost: number;
  grandTotal: number;
  status: PurchaseOrderStatus;
  receiptCode?: string;
  receiptCodes?: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type GoodsReceiptStatus = 'INSPECTING' | 'RECEIVED' | 'CANCELLED';
export type GoodsCondition = 'BAIK' | 'RUSAK' | 'KURANG';

export interface GoodsReceiptItem {
  id: string;
  poItemId: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  unit: string;
  orderedQty: number;
  previouslyReceivedQty: number;
  receivedNowQty: number;
  condition: GoodsCondition;
  notes?: string;
}

export interface GoodsReceiptRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  purchaseOrderId: string;
  purchaseOrderCode: string;
  requisitionCode?: string;
  receiptDate: string;
  supplierId: string;
  supplierName: string;
  warehouseId: string;
  warehouseName: string;
  deliveryNoteNumber: string;
  courierName: string;
  receiverName: string;
  status: GoodsReceiptStatus;
  items: GoodsReceiptItem[];
  billedId?: string;
  billedCode?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type VendorBillStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'VOID';

export interface VendorBillItem {
  id: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  sortOrder: number;
}

export interface VendorBillRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  goodsReceiptId: string;
  goodsReceiptCode: string;
  purchaseOrderId: string;
  purchaseOrderCode: string;
  billDate: string;
  dueDate: string;
  supplierId: string;
  supplierCode?: string;
  supplierName: string;
  vendorInvoiceNumber: string;
  category: string;
  items: VendorBillItem[];
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  shippingCost: number;
  grandTotal: number;
  paidAmount: number;
  remainingAmount?: number;
  status: VendorBillStatus;
  payableId: string;
  payableCode: string;
  notes?: string;
  voidReason?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type SupplierPaymentStatus = 'POSTED' | 'VOID';

export interface SupplierPaymentRecord {
  id: string;
  tenantId: string;
  businessId: string;
  payableId: string;
  payableCode: string;
  code: string;
  paymentDate: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  amount: number;
  notes: string;
  transactionId: string;
  transactionCode: string;
  status: SupplierPaymentStatus;
  supplierName: string;
  vendorInvoiceNumber: string;
  billId?: string;
  billCode?: string;
  purchaseOrderCode?: string;
  goodsReceiptCode?: string;
  payableTotalAmount: number;
  voidReason?: string;
  createdBy: string;
  createdAt: string;
}

export interface CashBankAccountOption {
  id: string;
  code: string;
  accountName: string;
  accountType: 'KAS' | 'BANK' | 'E_WALLET';
  bankName?: string;
  currentBalance: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface SupplierOption {
  id: string;
  code: string;
  name: string;
  category?: string;
  contactPerson?: string;
  phone?: string;
  status?: string;
}

export interface EmployeeOption {
  id: string;
  fullName: string;
  department?: string;
  position?: string;
  status?: string;
}

export interface WarehouseOption {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: string;
  status: string;
}

export interface ProductOption {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  cost: number;
  productType: 'PHYSICAL' | 'SERVICE';
  status: 'ACTIVE' | 'INACTIVE';
  description?: string;
}

export interface UnitOption {
  id: string;
  code: string;
  symbol: string;
  name: string;
  status: string;
}

export interface PurchasingDocumentHeader {
  businessName: string;
  commercialName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: {
    alamatLengkap?: string;
    kabupatenKota?: string;
    provinsi?: string;
  };
  logo?: {
    objectKey?: string;
    viewUrl?: string;
  };
  taxInfo?: {
    npwp?: string;
  };
}

export interface PurchasingConfig {
  defaultTaxRate: number;
  availableTaxRates: Array<{ rate: number; label: string }>;
  permissions: {
    canEdit: boolean;
    canApprove: boolean;
  };
  documentHeader: PurchasingDocumentHeader | null;
}

export const PR_STATUS_META: Record<
  PurchaseRequisitionStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  WAITING_APPROVAL: { label: 'Menunggu Persetujuan', tone: 'warning' },
  APPROVED: { label: 'Disetujui', tone: 'info' },
  CONVERTED: { label: 'Dikonversi ke PO', tone: 'success' },
  REJECTED: { label: 'Ditolak', tone: 'danger' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
};

export const PR_PRIORITY_META: Record<
  PurchaseRequisitionPriority,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'danger' }
> = {
  LOW: { label: 'Rendah', tone: 'neutral' },
  NORMAL: { label: 'Normal', tone: 'info' },
  HIGH: { label: 'Tinggi', tone: 'warning' },
  URGENT: { label: 'Mendesak', tone: 'danger' },
};

export const PO_STATUS_META: Record<
  PurchaseOrderStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  DRAFT: { label: 'Draft PO', tone: 'neutral' },
  ORDERED: { label: 'Dipesan (Aktif)', tone: 'info' },
  PARTIAL_RECEIVED: { label: 'Diterima Sebagian', tone: 'warning' },
  RECEIVED: { label: 'Diterima Lengkap', tone: 'success' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
};

export const GR_STATUS_META: Record<
  GoodsReceiptStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  INSPECTING: { label: 'Inspeksi QC', tone: 'warning' },
  RECEIVED: { label: 'Diterima di Gudang', tone: 'success' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
};

export const BILL_STATUS_META: Record<
  VendorBillStatus,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  UNPAID: { label: 'Belum Lunas', tone: 'warning' },
  PARTIAL: { label: 'Dibayar Sebagian', tone: 'info' },
  PAID: { label: 'Lunas', tone: 'success' },
  VOID: { label: 'Dibatalkan', tone: 'danger' },
};

export const SUPPLIER_PAYMENT_STATUS_META: Record<
  SupplierPaymentStatus,
  { label: string; tone: 'success' | 'danger' }
> = {
  POSTED: { label: 'Tercatat', tone: 'success' },
  VOID: { label: 'Dibatalkan', tone: 'danger' },
};
