import type { BusinessTaxInfo, FileAttachment, HeadquartersAddress } from '../../../types/erp';

export type QuotationStatus =
  | 'DRAFT'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'SENT'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';

export type DiscountType = 'AMOUNT' | 'PERCENT';
export type ItemCategoryType = 'PRODUCT' | 'SERVICE';
export type PaymentTermType = 'PERCENT' | 'AMOUNT';

export interface QuotationItemInput {
  id: string;
  productId: string;
  productCode: string;
  itemName: string;
  description: string;
  itemType: ItemCategoryType;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  subtotal: number;
  sortOrder: number;
}

export interface QuotationAdditionalCost {
  id: string;
  name: string;
  amount: number;
}

export interface QuotationPaymentTerm {
  id: string;
  label: string;
  type: PaymentTermType;
  value: number;
  dueCondition: string;
}

export interface QuotationAttachment extends FileAttachment {
  id: string;
}

export interface QuotationStatusHistoryEntry {
  id: string;
  fromStatus: QuotationStatus | null;
  toStatus: QuotationStatus;
  changedBy: string;
  changedByRole: string;
  notes: string;
  changedAt: string;
}

export interface QuotationFormData {
  id?: string;
  quotationNumber: string;
  quotationDate: string;
  validUntil: string;
  salesPersonId: string;
  salesPersonName: string;
  status: QuotationStatus;
  referenceNumber: string;

  // Pelanggan & Proyek
  customerId: string;
  customerCode: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  customerName: string;
  companyName: string;
  customerContactId: string;
  customerContactName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  customerNpwp: string;
  projectTitle: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime?: string;
  eventEndTime?: string;
  eventDuration?: string;
  projectLocation: string;
  eventProvince?: string;
  eventRegency?: string;
  eventDistrict?: string;
  eventVillage?: string;
  eventPostalCode?: string;
  eventAddressDetail?: string;
  eventParticipantCount?: number | '';
  eventLocationNotes?: string;

  // Produk & Layanan
  items: QuotationItemInput[];

  // Ringkasan Harga
  globalDiscountType: DiscountType;
  globalDiscountValue: number;
  globalDiscountMaxAmount?: number;
  voucherCode?: string;
  voucherName?: string;
  additionalCosts: QuotationAdditionalCost[];
  taxEnabled: boolean;

  // Ketentuan Penawaran
  paymentTerms: QuotationPaymentTerm[];
  paymentMethod: string;
  scheduleNotes: string;
  customerNotes: string;
  internalNotes: string;
  attachments: QuotationAttachment[];
}

export interface QuotationTotals {
  subtotal: number;
  totalItemDiscount: number;
  globalDiscountAmount: number;
  totalDiscount: number;
  additionalCostTotal: number;
  dpp: number;
  taxAmount: number;
  grandTotal: number;
  itemsWithTotals: QuotationItemInput[];
}

export interface QuotationRecord extends QuotationFormData {
  id: string;
  tenantId: string;
  businessId: string;
  subtotal: number;
  totalItemDiscount: number;
  globalDiscountAmount: number;
  totalDiscount: number;
  additionalCostTotal: number;
  dpp: number;
  taxAmount: number;
  grandTotal: number;
  convertedToSoCode?: string | null;
  statusHistory: QuotationStatusHistoryEntry[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationDocumentHeader {
  logo: FileAttachment | null;
  usingZyvoraDefaultLogo: boolean;
  businessName: string;
  commercialName: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  address: HeadquartersAddress;
  contactEmail: string;
  contactPhone: string;
  website: string;
  taxInfo?: BusinessTaxInfo;
}

export interface QuotationVoucherProgram {
  id: string;
  code: string;
  name: string;
  description: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscount?: number;
  minSubtotal: number;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
}

export interface QuotationBusinessConfig {
  taxInfo: BusinessTaxInfo;
  isPkp: boolean;
  defaultTaxRate: number;
  availableTaxRates: { rate: number; label: string }[];
  currency: string;
  approvalWorkflowEnabled: boolean;
  paymentMethods: string[];
  activeVouchers?: QuotationVoucherProgram[];
  permissions: {
    canEditDate: boolean;
    canEditPrice: boolean;
    canApprove: boolean;
    canViewInternalNotes: boolean;
    canSubmit: boolean;
  };
  documentHeader: QuotationDocumentHeader | null;
}

export interface CustomerContactOption {
  id: string;
  name: string;
  position?: string;
  email?: string;
  phone?: string;
  isPrimary?: boolean;
}

export interface CustomerOption {
  id: string;
  customerCode: string;
  customerType: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  customerName: string;
  displayName: string;
  companyName?: string;
  contactPerson?: string;
  contacts?: CustomerContactOption[];
  email: string;
  phoneNumber: string;
  whatsappNumber?: string;
  npwp?: string;
  taxNumber?: string;
  customerStatus: 'ACTIVE' | 'INACTIVE';
  paymentTerm?: string;
  creditLimit?: number;
  taxStatus?: string;
  defaultCurrency?: string;
  priceCategory?: string;
  preferredPaymentMethod?: string;
  specialInstructions?: string;
  internalNotes?: string;
  addresses: Array<{
    id?: string;
    address?: string;
    city?: string;
    province?: string;
    postalCode?: string;
    isPrimary?: boolean;
  }>;
}

export interface EmployeeOption {
  id: string;
  nik: string;
  salesCode: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  status: 'ACTIVE' | 'INACTIVE' | 'TERMINATED';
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
  description: string;
}

export interface UnitOption {
  id: string;
  code: string;
  symbol: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export type QuotationTabId = 'info' | 'customer' | 'items' | 'summary' | 'terms';

export interface QuotationValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
  tabErrors: Record<QuotationTabId, string[]>;
  firstErrorTab: QuotationTabId | null;
}
