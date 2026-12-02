import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  ToastBanner,
} from '../ui';
import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';
import {
  calculateQuotationTotals,
  formatIDR,
  QUOTATION_STATUS_META,
  validateQuotationForm,
} from '../../utils/quotationCalculator';
import { QuotationCustomerForm } from './components/QuotationCustomerForm';
import { QuotationInformationForm } from './components/QuotationInformationForm';
import { QuotationItemsForm } from './components/QuotationItemsForm';
import { QuotationPrintModal } from './components/QuotationPrintModal';
import { QuotationSummaryForm } from './components/QuotationSummaryForm';
import { SalesOrderCreatePage } from './components/SalesOrderCreatePage';
import { InvoiceCreatePage } from './components/InvoiceCreatePage';
import { ShipmentCreatePage } from './components/ShipmentCreatePage';
import type {
  CustomerOption,
  EmployeeOption,
  ProductOption,
  QuotationBusinessConfig,
  QuotationFormData,
  QuotationItemInput,
  QuotationPaymentTerm,
  QuotationRecord,
  QuotationStatus,
  QuotationTabId,
  UnitOption,
} from './types/quotation.types';

interface SalesPageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onNavigate?: (pageId: string) => void;
}

type SalesOrderStatus = 'PROCESSING' | 'READY_TO_SHIP' | 'COMPLETED' | 'CANCELLED';

interface SalesOrderRecord {
  id: string;
  code: string;
  quotationId?: string;
  quotationCode: string;
  customerCode?: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  clientName: string;
  companyName?: string;
  customerContactName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  salesPersonName?: string;
  eventTitle: string;
  projectLocation?: string;
  eventStartDate?: string;
  eventEndDate?: string;
  eventStartTime?: string;
  eventEndTime?: string;
  eventDuration?: string;
  eventProvince?: string;
  eventRegency?: string;
  eventDistrict?: string;
  eventVillage?: string;
  eventPostalCode?: string;
  eventAddressDetail?: string;
  eventParticipantCount?: number | '';
  eventLocationNotes?: string;
  items?: QuotationItemInput[];
  paymentTerms?: QuotationPaymentTerm[];
  paymentMethod?: string;
  subtotal?: number;
  totalDiscount?: number;
  additionalCostTotal?: number;
  taxAmount?: number;
  totalAmount: number;
  orderDate: string;
  warehouseId?: string;
  warehouseName?: string;
  notes?: string;
  status: SalesOrderStatus;
  invoiceCode?: string | null;
  shipmentCode?: string | null;
}

const SALES_ORDER_STATUS_META: Record<
  SalesOrderStatus,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  PROCESSING: { label: 'Diproses', tone: 'info' },
  READY_TO_SHIP: { label: 'Siap Kirim', tone: 'warning' },
  COMPLETED: { label: 'Selesai', tone: 'success' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
};

export interface InvoiceItemRecord {
  id: string;
  productCode: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

export interface InvoiceRecord {
  id: string;
  tenantId?: string;
  businessId?: string;
  code: string;
  orderId?: string;
  orderCode: string;
  quotationCode?: string;
  customerId?: string;
  customerCode?: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  clientName: string;
  companyName?: string;
  customerContactName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerNpwp?: string;
  eventTitle?: string;
  salesPersonName?: string;
  invoiceDate?: string;
  dueDate: string;
  paymentTermLabel?: string;
  paymentPercentage?: number;
  subtotal?: number;
  taxAmount?: number;
  amount: number;
  items?: InvoiceItemRecord[];
  paymentMethod?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  notes?: string;
  status: 'PAID' | 'UNPAID' | 'OVERDUE';
  printStatus?: 'NOT_PRINTED' | 'PRINTED';
  printedAt?: string | null;
  scheduleId?: string | null;
  scheduleCode?: string | null;
  createdAt?: string;
}

const INVOICE_PRINT_STATUS_META: Record<
  'NOT_PRINTED' | 'PRINTED',
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  NOT_PRINTED: { label: 'Belum Dicetak', tone: 'warning' },
  PRINTED: { label: 'Sudah Dicetak', tone: 'success' },
};

type ShipmentStatus = 'PREPARING' | 'DISPATCHED' | 'DELIVERED';

interface ShipmentInvoiceRef {
  invoiceId: string;
  invoiceCode: string;
  invoiceDate?: string;
  orderId?: string;
  orderCode?: string;
  quotationCode?: string;
  customerId?: string;
  customerCode?: string;
  clientName: string;
  companyName?: string;
  customerContactName?: string;
  customerAddress: string;
  customerPhone: string;
  salesPersonName?: string;
}

interface ShipmentRecord {
  id: string;
  code: string;
  invoices?: ShipmentInvoiceRef[];
  invoiceIds?: string[];
  invoiceCodes?: string[];
  invoiceId: string;
  invoiceCode: string;
  orderId?: string;
  orderCode: string;
  quotationCode?: string;
  customerCode?: string;
  clientName: string;
  companyName?: string;
  customerContactName?: string;
  customerPhone?: string;
  destination: string;
  eventTitle?: string;
  salesPersonName?: string;
  shippingDate: string;
  estimatedArrivalDate?: string;
  courier: string;
  driverName?: string;
  driverPhone?: string;
  vehicleNumber?: string;
  warehouseId?: string;
  warehouseName?: string;
  notes?: string;
  status: ShipmentStatus;
  createdAt?: string;
}

function getShipmentInvoices(
  shp: ShipmentRecord,
  invoiceSource?: InvoiceRecord[]
): ShipmentInvoiceRef[] {
  const resolveDate = (invId?: string, invCode?: string, explicitDate?: string) => {
    if (explicitDate) return explicitDate;
    if (invoiceSource && invoiceSource.length > 0) {
      const matched = invoiceSource.find(
        (m) => (invId && m.id === invId) || (invCode && m.code === invCode)
      );
      if (matched) {
        return matched.invoiceDate || (matched.createdAt ? matched.createdAt.slice(0, 10) : '-');
      }
    }
    return '-';
  };

  if (Array.isArray(shp.invoices) && shp.invoices.length > 0) {
    return shp.invoices.map((inv) => ({
      ...inv,
      invoiceDate: resolveDate(inv.invoiceId, inv.invoiceCode, inv.invoiceDate),
    }));
  }
  return [
    {
      invoiceId: shp.invoiceId || '',
      invoiceCode: shp.invoiceCode || '-',
      invoiceDate: resolveDate(shp.invoiceId, shp.invoiceCode),
      orderId: shp.orderId,
      orderCode: shp.orderCode,
      quotationCode: shp.quotationCode,
      customerCode: shp.customerCode,
      clientName: shp.clientName || '-',
      companyName: shp.companyName,
      customerContactName: shp.customerContactName,
      customerAddress: shp.destination || '-',
      customerPhone: shp.customerPhone || '-',
      salesPersonName: shp.salesPersonName,
    },
  ];
}

const SHIPMENT_STATUS_META: Record<
  ShipmentStatus,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  PREPARING: { label: 'Disiapkan', tone: 'warning' },
  DISPATCHED: { label: 'Dalam Pengiriman', tone: 'info' },
  DELIVERED: { label: 'Terkirim', tone: 'success' },
};

function createEmptyQuotationForm(defaultNumber = ''): QuotationFormData {
  const today = new Date().toISOString().slice(0, 10);
  const validUntil = new Date(Date.now() + 30 * 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    quotationNumber: defaultNumber,
    quotationDate: today,
    validUntil,
    salesPersonId: '',
    salesPersonName: '',
    status: 'DRAFT',
    referenceNumber: '',

    customerId: '',
    customerCode: '',
    customerName: '',
    companyName: '',
    customerContactId: '',
    customerContactName: '',
    customerEmail: '',
    customerPhone: '',
    customerAddress: '',
    customerNpwp: '',
    projectTitle: '',
    eventStartDate: '',
    eventEndDate: '',
    eventStartTime: '',
    eventEndTime: '',
    eventDuration: '',
    projectLocation: '',
    eventProvince: '',
    eventRegency: '',
    eventDistrict: '',
    eventVillage: '',
    eventPostalCode: '',
    eventAddressDetail: '',
    eventParticipantCount: '',
    eventLocationNotes: '',

    items: [],

    globalDiscountType: 'AMOUNT',
    globalDiscountValue: 0,
    globalDiscountMaxAmount: 0,
    voucherCode: '',
    voucherName: '',
    additionalCosts: [],
    taxEnabled: true,

    paymentTerms: [],
    paymentMethod: 'Transfer Bank',
    scheduleNotes: '',
    customerNotes: '',
    internalNotes: '',
    attachments: [],
  };
}

export function SalesPage({
  pageId,
  tenantId,
  businessId,
  userRole,
  permissions,
  onNavigate,
}: SalesPageProps) {
  const quotationCrud = getMenuCrudPermissions(permissions, userRole, 'sales-penawaran');
  const soCrud = getMenuCrudPermissions(permissions, userRole, 'sales-pesanan');
  const invoiceCrud = getMenuCrudPermissions(permissions, userRole, 'sales-faktur');
  const shipmentCrud = getMenuCrudPermissions(permissions, userRole, 'sales-pengiriman');
  const scheduleCrud = getMenuCrudPermissions(permissions, userRole, 'ops-jadwal');

  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [printInvoiceModal, setPrintInvoiceModal] = useState<InvoiceRecord | null>(null);
  const [printQuotationModal, setPrintQuotationModal] = useState<QuotationRecord | null>(null);

  // Quotations API state
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [loadingQuotations, setLoadingQuotations] = useState(false);

  // Master & config state for Quotation form
  const [quotationConfig, setQuotationConfig] = useState<QuotationBusinessConfig | null>(null);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [units, setUnits] = useState<UnitOption[]>([]);

  // Create/Edit Quotation full-page state
  const [isQuotationFormOpen, setIsQuotationFormOpen] = useState(false);
  const [editingQuotationId, setEditingQuotationId] = useState<string | null>(null);
  const [formData, setFormData] = useState<QuotationFormData>(() => createEmptyQuotationForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'DELETE_QUOTATION'; quotation: QuotationRecord }
    | { type: 'APPROVE_QUOTATION'; quotation: QuotationRecord }
    | { type: 'CONVERT_TO_SO'; quotation: QuotationRecord }
    | { type: 'SO_READY_TO_SHIP'; so: SalesOrderRecord }
    | { type: 'SO_COMPLETED'; so: SalesOrderRecord }
    | { type: 'SHIPMENT_DISPATCHED'; shipment: ShipmentRecord }
    | { type: 'SHIPMENT_DELIVERED'; shipment: ShipmentRecord }
    | { type: 'CONVERT_INVOICE_TO_SCHEDULE'; invoice: InvoiceRecord }
    | null
  >(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingMaster, setLoadingMaster] = useState(false);

  // Down-stream Sales state (Sales Orders, Invoices, Shipments)
  const [salesOrders, setSalesOrders] = useState<SalesOrderRecord[]>([]);
  const [loadingSalesOrders, setLoadingSalesOrders] = useState(false);
  const [isSalesOrderFormOpen, setIsSalesOrderFormOpen] = useState(false);
  const [detailSoModal, setDetailSoModal] = useState<SalesOrderRecord | null>(null);

  // Invoices state
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [isInvoiceFormOpen, setIsInvoiceFormOpen] = useState(false);
  const [invoiceInitialOrderId, setInvoiceInitialOrderId] = useState<string | undefined>(undefined);
  const pendingInvoiceOrderRef = useRef<string | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [batchPrintInvoices, setBatchPrintInvoices] = useState<InvoiceRecord[] | null>(null);
  const [printingBatch, setPrintingBatch] = useState(false);
  const [convertingScheduleInvoiceId, setConvertingScheduleInvoiceId] = useState<string | null>(null);

  // Shipments state
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [loadingShipments, setLoadingShipments] = useState(false);
  const [isShipmentFormOpen, setIsShipmentFormOpen] = useState(false);
  const [shipmentInitialInvoiceId, setShipmentInitialInvoiceId] = useState<string | undefined>(
    undefined
  );
  const [printShipmentModal, setPrintShipmentModal] = useState<ShipmentRecord | null>(null);
  const [shipmentModalSearch, setShipmentModalSearch] = useState('');

  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const loadQuotations = useCallback(async () => {
    setLoadingQuotations(true);
    try {
      const res = await fetch(
        `/api/quotations?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
          businessId
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setQuotations(Array.isArray(json.quotations) ? json.quotations : []);
      }
    } catch {
      // Keep current list on transient error
    } finally {
      setLoadingQuotations(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  const loadQuotationMasterContext = useCallback(async () => {
    setLoadingMaster(true);
    try {
      const scopeQuery = `tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
        businessId
      )}`;
      const [cfgRes, custRes, empRes, prodRes, unitRes] = await Promise.all([
        fetch(`/api/quotations/config?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/customers?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/employees?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/products/items?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/products/units?${scopeQuery}`, { headers: scopeHeaders }),
      ]);

      if (cfgRes.ok) {
        const cfgJson = await cfgRes.json();
        setQuotationConfig(cfgJson.data || null);
      }
      if (custRes.ok) {
        const custJson = await custRes.json();
        setCustomers(Array.isArray(custJson.customers) ? custJson.customers : []);
      }
      if (empRes.ok) {
        const empJson = await empRes.json();
        setEmployees(Array.isArray(empJson.employees) ? empJson.employees : []);
      }
      if (prodRes.ok) {
        const prodJson = await prodRes.json();
        const allProds = Array.isArray(prodJson.products) ? prodJson.products : [];
        setProducts(allProds.filter((p: any) => p.productType !== 'INVENTORY_INTERNAL'));
      }
      if (unitRes.ok) {
        const unitJson = await unitRes.json();
        setUnits(Array.isArray(unitJson.units) ? unitJson.units : []);
      }
    } finally {
      setLoadingMaster(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  const loadSalesOrders = useCallback(async () => {
    setLoadingSalesOrders(true);
    try {
      const res = await fetch(
        `/api/sales-orders?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
          businessId
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setSalesOrders(Array.isArray(json.salesOrders) ? json.salesOrders : []);
      }
    } catch {
      // Keep current list on transient error
    } finally {
      setLoadingSalesOrders(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  const loadInvoices = useCallback(async () => {
    setLoadingInvoices(true);
    try {
      const res = await fetch(
        `/api/invoices?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
          businessId
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setInvoices(Array.isArray(json.invoices) ? json.invoices : []);
      } else {
        const errPayload = await res.json().catch(() => ({}));
        setToast(errPayload.error || 'Gagal memuat daftar faktur penjualan.');
      }
    } catch {
      setToast('Terjadi kesalahan jaringan saat memuat daftar faktur.');
    } finally {
      setLoadingInvoices(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  const loadShipments = useCallback(async () => {
    setLoadingShipments(true);
    try {
      const res = await fetch(
        `/api/shipments?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
          businessId
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setShipments(Array.isArray(json.shipments) ? json.shipments : []);
      }
    } catch {
      // Keep current list on transient error
    } finally {
      setLoadingShipments(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setCurrentPage(1);
    setIsSalesOrderFormOpen(false);
    if (pageId === 'sales-faktur' && pendingInvoiceOrderRef.current) {
      setInvoiceInitialOrderId(pendingInvoiceOrderRef.current);
      setIsInvoiceFormOpen(true);
      pendingInvoiceOrderRef.current = null;
    } else {
      setIsInvoiceFormOpen(false);
      setInvoiceInitialOrderId(undefined);
    }
    setIsShipmentFormOpen(false);
    setShipmentInitialInvoiceId(undefined);
    setSelectedInvoiceIds([]);
    setBatchPrintInvoices(null);
    if (pageId === 'sales-penawaran') {
      loadQuotations();
      loadQuotationMasterContext();
    } else if (pageId === 'sales-pesanan') {
      loadSalesOrders();
      loadQuotations();
      loadInvoices();
    } else if (pageId === 'sales-faktur') {
      loadInvoices();
      loadSalesOrders();
    } else if (pageId === 'sales-pengiriman') {
      loadShipments();
      loadInvoices();
      loadSalesOrders();
    }
  }, [
    pageId,
    userRole,
    loadQuotations,
    loadQuotationMasterContext,
    loadSalesOrders,
    loadInvoices,
    loadShipments,
  ]);

  const totals = useMemo(
    () =>
      calculateQuotationTotals({
        items: formData.items,
        globalDiscountType: formData.globalDiscountType,
        globalDiscountValue: formData.globalDiscountValue,
        globalDiscountMaxAmount: formData.globalDiscountMaxAmount,
        additionalCosts: formData.additionalCosts,
        taxEnabled: quotationConfig ? quotationConfig.isPkp : formData.taxEnabled,
      }),
    [
      formData.items,
      formData.globalDiscountType,
      formData.globalDiscountValue,
      formData.globalDiscountMaxAmount,
      formData.additionalCosts,
      formData.taxEnabled,
      quotationConfig,
    ]
  );

  const updateFormData = useCallback(
    (patch: Partial<QuotationFormData>) => {
      setFormData((prev) => ({ ...prev, ...patch }));
      setIsDirty(true);
      setFormErrors((prev) => {
        if (Object.keys(prev).length === 0) return prev;
        const next = { ...prev };
        for (const key of Object.keys(patch)) {
          delete next[key];
        }
        if ('items' in patch) {
          for (const k of Object.keys(next)) {
            if (k === 'items' || k.startsWith('items.')) delete next[k];
          }
        }
        if ('additionalCosts' in patch) {
          for (const k of Object.keys(next)) {
            if (k.startsWith('additionalCosts.')) delete next[k];
          }
        }
        if ('paymentTerms' in patch) {
          for (const k of Object.keys(next)) {
            if (k === 'paymentTerms' || k.startsWith('paymentTerms.')) delete next[k];
          }
        }
        return next;
      });

      if (
        !editingQuotationId &&
        patch.quotationDate &&
        /^\d{4}-\d{2}-\d{2}$/.test(patch.quotationDate)
      ) {
        const nextDate = patch.quotationDate;
        fetch(
          `/api/quotations/number/generate?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}&quotationDate=${encodeURIComponent(
            nextDate
          )}`,
          { headers: scopeHeaders }
        )
          .then((res) => (res.ok ? res.json() : null))
          .then((json) => {
            if (json?.quotationNumber) {
              setFormData((prev) => ({
                ...prev,
                quotationNumber: json.quotationNumber,
              }));
            }
          })
          .catch(() => {});
      }
    },
    [editingQuotationId, tenantId, businessId, scopeHeaders]
  );

  async function openCreateQuotation() {
    setEditingQuotationId(null);
    setFormErrors({});
    setIsDirty(false);
    setIsQuotationFormOpen(true);

    const todayStr = new Date().toISOString().slice(0, 10);
    let generatedNum = '';
    try {
      const res = await fetch(
        `/api/quotations/number/generate?tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}&quotationDate=${encodeURIComponent(
          todayStr
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        generatedNum = json.quotationNumber || '';
      }
    } catch {
      // Fallback preview; backend still generates authoritative unique number
    }

    const baseForm = createEmptyQuotationForm(generatedNum || 'SO-AUTO');
    if (quotationConfig) {
      baseForm.taxEnabled = quotationConfig.isPkp;
    }
    const activeEmployees = employees.filter((e) => e.status === 'ACTIVE');
    if (activeEmployees.length > 0) {
      baseForm.salesPersonId = activeEmployees[0].id;
      baseForm.salesPersonName = activeEmployees[0].fullName;
    }
    setFormData(baseForm);
    await loadQuotationMasterContext();
  }

  async function openEditQuotation(record: QuotationRecord) {
    setEditingQuotationId(record.id);
    setFormErrors({});
    setIsDirty(false);
    const matchedCustomer = customers.find((c) => c.id === record.customerId);
    setFormData({
      ...createEmptyQuotationForm(record.quotationNumber),
      ...record,
      customerType: record.customerType || matchedCustomer?.customerType,
      eventStartTime: record.eventStartTime || '',
      eventEndTime: record.eventEndTime || '',
      eventDuration: record.eventDuration || '',
      eventProvince: record.eventProvince || '',
      eventRegency: record.eventRegency || '',
      eventDistrict: record.eventDistrict || '',
      eventVillage: record.eventVillage || '',
      eventPostalCode: record.eventPostalCode || '',
      eventAddressDetail: record.eventAddressDetail || '',
      eventParticipantCount:
        record.eventParticipantCount !== undefined ? record.eventParticipantCount : '',
      eventLocationNotes: record.eventLocationNotes || '',
      items: record.items.map((it) => ({ ...it })),
      additionalCosts: [...(record.additionalCosts || [])],
      paymentTerms: [...(record.paymentTerms || [])],
      attachments: [...(record.attachments || [])],
    });
    setIsQuotationFormOpen(true);
    await loadQuotationMasterContext();
  }

  function requestCloseQuotationForm() {
    if (isDirty) {
      setConfirmDiscardOpen(true);
    } else {
      setIsQuotationFormOpen(false);
    }
  }

  const scrollToSection = useCallback((sectionId: QuotationTabId) => {
    const el = document.getElementById(`quotation-section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  async function handleSaveQuotation(submitForApproval: boolean) {
    if (isSubmitting) return;

    const check = validateQuotationForm(formData, { isCreate: !editingQuotationId });
    if (!check.isValid) {
      setFormErrors(check.errors);
      if (check.firstErrorTab) {
        scrollToSection(check.firstErrorTab);
      }
      const firstMsg = Object.values(check.errors)[0];
      setToast(firstMsg || 'Mohon lengkapi data penawaran yang wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingQuotationId
        ? `/api/quotations/${encodeURIComponent(editingQuotationId)}`
        : '/api/quotations';
      const method = editingQuotationId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          ...formData,
          tenantId,
          businessId,
          submitForApproval,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.errors) {
          setFormErrors(payload.errors);
        }
        setToast(payload.error || 'Gagal menyimpan penawaran.');
        return;
      }

      await loadQuotations();
      setIsDirty(false);
      setIsQuotationFormOpen(false);
      setEditingQuotationId(null);
      setToast(
        submitForApproval
          ? `Penawaran ${payload.quotation?.quotationNumber || ''} berhasil disimpan & diajukan untuk persetujuan.`
          : `Penawaran ${payload.quotation?.quotationNumber || ''} berhasil disimpan sebagai Draft.`
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdateQuotationStatus(id: string, nextStatus: QuotationStatus) {
    try {
      const res = await fetch(`/api/quotations/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(payload.error || 'Gagal mengubah status penawaran.');
        return;
      }
      await loadQuotations();
      setToast(
        `Status penawaran ${payload.quotation?.quotationNumber || ''} diperbarui ke ${
          QUOTATION_STATUS_META[nextStatus]?.label || nextStatus
        }.`
      );
    } catch {
      setToast('Terjadi kesalahan saat memperbarui status.');
    }
  }

  async function handleConvertToSo(q: QuotationRecord) {
    try {
      const res = await fetch(`/api/quotations/${encodeURIComponent(q.id)}/convert-to-so`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({}),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(payload.error || 'Gagal mengonversi penawaran ke SO.');
        return;
      }
      await Promise.all([loadQuotations(), loadSalesOrders()]);
      setToast(
        `Penawaran ${q.quotationNumber} berhasil dikonversi menjadi Pesanan Penjualan (${
          payload.salesOrder?.code || ''
        }).`
      );
    } catch {
      setToast('Terjadi kesalahan saat konversi ke SO.');
    }
  }

  async function handleUpdateSalesOrderStatus(
    so: SalesOrderRecord,
    nextStatus: SalesOrderStatus
  ) {
    try {
      const res = await fetch(`/api/sales-orders/${encodeURIComponent(so.id)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(payload.error || 'Gagal memperbarui status pesanan.');
        return;
      }
      await loadSalesOrders();
      setToast(
        `Status pesanan ${so.code} diperbarui menjadi ${
          SALES_ORDER_STATUS_META[nextStatus].label
        }.`
      );
    } catch {
      setToast('Terjadi kesalahan saat memperbarui status pesanan.');
    }
  }

  function handleCreateInvoiceFromSo(so: SalesOrderRecord) {
    pendingInvoiceOrderRef.current = so.id;
    setInvoiceInitialOrderId(so.id);
    setIsInvoiceFormOpen(true);
    if (onNavigate) {
      onNavigate('sales-faktur');
    }
  }

  function toggleSelectInvoice(id: string) {
    setSelectedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAllPageInvoices() {
    const pageIds = paginatedInvoices.map((inv) => inv.id);
    if (pageIds.length === 0) return;
    const allSelected = pageIds.every((id) => selectedInvoiceIds.includes(id));
    if (allSelected) {
      setSelectedInvoiceIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedInvoiceIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }

  async function markInvoicesAsPrinted(ids: string[]) {
    if (ids.length === 0) return false;
    setPrintingBatch(true);
    try {
      const res = await fetch('/api/invoices/print-batch', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ ids }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(payload.error || 'Gagal memperbarui status cetak faktur.');
        return false;
      }
      await loadInvoices();
      setSelectedInvoiceIds((prev) => prev.filter((id) => !ids.includes(id)));
      return true;
    } catch {
      setToast('Terjadi kesalahan saat memperbarui status cetak faktur.');
      return false;
    } finally {
      setPrintingBatch(false);
    }
  }

  function handleOpenBatchPrint() {
    const selected = invoices.filter((inv) => selectedInvoiceIds.includes(inv.id));
    if (selected.length === 0) {
      setToast('Centang minimal satu faktur pada tabel untuk dicetak.');
      return;
    }
    const ids = selected.map((inv) => inv.id);
    markInvoicesAsPrinted(ids).then((ok) => {
      if (ok) {
        setToast(`${selected.length} faktur dinyatakan Sudah Dicetak.`);
        setBatchPrintInvoices(selected.map((inv) => ({ ...inv, printStatus: 'PRINTED' })));
        setTimeout(() => {
          window.print();
        }, 150);
      }
    });
  }

  async function handleConvertInvoiceToSchedule(inv: InvoiceRecord) {
    if (convertingScheduleInvoiceId) return;
    setConvertingScheduleInvoiceId(inv.id);
    try {
      const res = await fetch(
        `/api/schedules/from-invoice/${encodeURIComponent(inv.id)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...scopeHeaders,
          },
          body: JSON.stringify({}),
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(payload.error || 'Gagal mengonversi faktur ke Jadwal.');
        return;
      }
      await loadInvoices();
      const scheduleCode = payload.schedule?.code || '';
      setToast(
        payload.alreadyExists
          ? `Faktur ${inv.code} sudah memiliki jadwal ${scheduleCode} pada Kalender & Menu Jadwal.`
          : `Jadwal ${scheduleCode} berhasil dibuat dari Faktur ${inv.code} dan tampil di Kalender.`
      );
    } catch {
      setToast('Terjadi kesalahan saat mengonversi faktur ke Jadwal.');
    } finally {
      setConvertingScheduleInvoiceId(null);
    }
  }

  async function handleUpdateShipmentStatus(
    shp: ShipmentRecord,
    nextStatus: ShipmentStatus
  ) {
    try {
      const res = await fetch(`/api/shipments/${encodeURIComponent(shp.id)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(payload.error || 'Gagal memperbarui status pengiriman.');
        return;
      }
      await loadShipments();
      setToast(
        `Status surat jalan ${shp.code} diperbarui menjadi ${
          SHIPMENT_STATUS_META[nextStatus].label
        }.`
      );
    } catch {
      setToast('Terjadi kesalahan saat memperbarui status pengiriman.');
    }
  }

  async function handleDeleteQuotation(q: QuotationRecord) {
    try {
      const res = await fetch(`/api/quotations/${encodeURIComponent(q.id)}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        setToast(payload.error || 'Gagal menghapus penawaran.');
        return;
      }
      await loadQuotations();
      setToast(`Penawaran ${q.quotationNumber} berhasil dihapus.`);
    } catch {
      setToast('Gagal menghapus penawaran.');
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    setConfirmLoading(true);
    try {
      switch (confirmAction.type) {
        case 'DELETE_QUOTATION':
          await handleDeleteQuotation(confirmAction.quotation);
          break;
        case 'APPROVE_QUOTATION':
          await handleUpdateQuotationStatus(confirmAction.quotation.id, 'APPROVED');
          break;
        case 'CONVERT_TO_SO':
          await handleConvertToSo(confirmAction.quotation);
          break;
        case 'SO_READY_TO_SHIP':
          await handleUpdateSalesOrderStatus(confirmAction.so, 'READY_TO_SHIP');
          break;
        case 'SO_COMPLETED':
          await handleUpdateSalesOrderStatus(confirmAction.so, 'COMPLETED');
          break;
        case 'SHIPMENT_DISPATCHED':
          await handleUpdateShipmentStatus(confirmAction.shipment, 'DISPATCHED');
          break;
        case 'SHIPMENT_DELIVERED':
          await handleUpdateShipmentStatus(confirmAction.shipment, 'DELIVERED');
          break;
        case 'CONVERT_INVOICE_TO_SCHEDULE':
          await handleConvertInvoiceToSchedule(confirmAction.invoice);
          break;
      }
      setConfirmAction(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  const editingRecord = useMemo(
    () => quotations.find((q) => q.id === editingQuotationId) || null,
    [quotations, editingQuotationId]
  );

  const filteredQuotations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotations.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (dateFrom && item.quotationDate < dateFrom) return false;
      if (dateTo && item.quotationDate > dateTo) return false;
      if (!q) return true;
      return (
        item.quotationNumber.toLowerCase().includes(q) ||
        (item.convertedToSoCode || '').toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        (item.companyName || '').toLowerCase().includes(q) ||
        item.projectTitle.toLowerCase().includes(q) ||
        (item.salesPersonName || '').toLowerCase().includes(q)
      );
    });
  }, [quotations, searchQuery, statusFilter, dateFrom, dateTo]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, dateFrom, dateTo, pageSize]);

  const totalQuotationPages = Math.max(1, Math.ceil(filteredQuotations.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalQuotationPages);
  const paginatedQuotations = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredQuotations.slice(start, start + pageSize);
  }, [filteredQuotations, safeCurrentPage, pageSize]);

  const filteredSalesOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return salesOrders.filter((so) => {
      if (statusFilter !== 'ALL' && so.status !== statusFilter) return false;
      if (dateFrom && so.orderDate < dateFrom) return false;
      if (dateTo && so.orderDate > dateTo) return false;
      if (!q) return true;
      return (
        so.code.toLowerCase().includes(q) ||
        so.quotationCode.toLowerCase().includes(q) ||
        so.clientName.toLowerCase().includes(q) ||
        (so.companyName || '').toLowerCase().includes(q) ||
        (so.salesPersonName || '').toLowerCase().includes(q) ||
        so.eventTitle.toLowerCase().includes(q)
      );
    });
  }, [salesOrders, searchQuery, statusFilter, dateFrom, dateTo]);

  const totalSoPages = Math.max(1, Math.ceil(filteredSalesOrders.length / pageSize));
  const safeSoPage = Math.min(currentPage, totalSoPages);
  const paginatedSalesOrders = useMemo(() => {
    const start = (safeSoPage - 1) * pageSize;
    return filteredSalesOrders.slice(start, start + pageSize);
  }, [filteredSalesOrders, safeSoPage, pageSize]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      const currentPrintStatus = inv.printStatus || 'NOT_PRINTED';
      if (statusFilter !== 'ALL' && currentPrintStatus !== statusFilter) return false;
      if (dateFrom && inv.invoiceDate && inv.invoiceDate < dateFrom) return false;
      if (dateTo && inv.invoiceDate && inv.invoiceDate > dateTo) return false;
      if (!q) return true;
      return (
        inv.code.toLowerCase().includes(q) ||
        inv.orderCode.toLowerCase().includes(q) ||
        (inv.quotationCode || '').toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        (inv.companyName || '').toLowerCase().includes(q) ||
        (inv.salesPersonName || '').toLowerCase().includes(q) ||
        (inv.eventTitle || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, searchQuery, statusFilter, dateFrom, dateTo]);

  const totalInvoicePages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
  const safeInvoicePage = Math.min(currentPage, totalInvoicePages);
  const paginatedInvoices = useMemo(() => {
    const start = (safeInvoicePage - 1) * pageSize;
    return filteredInvoices.slice(start, start + pageSize);
  }, [filteredInvoices, safeInvoicePage, pageSize]);

  const filteredShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shipments.filter((shp) => {
      if (statusFilter !== 'ALL' && shp.status !== statusFilter) return false;
      if (dateFrom && shp.shippingDate < dateFrom) return false;
      if (dateTo && shp.shippingDate > dateTo) return false;
      if (!q) return true;
      const invoiceList = getShipmentInvoices(shp);
      const matchesNestedInvoice = invoiceList.some(
        (inv) =>
          inv.invoiceCode.toLowerCase().includes(q) ||
          (inv.orderCode || '').toLowerCase().includes(q) ||
          inv.customerAddress.toLowerCase().includes(q) ||
          inv.customerPhone.toLowerCase().includes(q) ||
          inv.clientName.toLowerCase().includes(q) ||
          (inv.companyName || '').toLowerCase().includes(q)
      );
      return (
        matchesNestedInvoice ||
        shp.code.toLowerCase().includes(q) ||
        shp.invoiceCode.toLowerCase().includes(q) ||
        shp.orderCode.toLowerCase().includes(q) ||
        (shp.quotationCode || '').toLowerCase().includes(q) ||
        shp.clientName.toLowerCase().includes(q) ||
        (shp.companyName || '').toLowerCase().includes(q) ||
        shp.destination.toLowerCase().includes(q) ||
        shp.courier.toLowerCase().includes(q) ||
        (shp.driverName || '').toLowerCase().includes(q) ||
        (shp.vehicleNumber || '').toLowerCase().includes(q) ||
        (shp.salesPersonName || '').toLowerCase().includes(q)
      );
    });
  }, [shipments, searchQuery, statusFilter, dateFrom, dateTo]);

  const totalShipmentPages = Math.max(1, Math.ceil(filteredShipments.length / pageSize));
  const safeShipmentPage = Math.min(currentPage, totalShipmentPages);
  const paginatedShipments = useMemo(() => {
    const start = (safeShipmentPage - 1) * pageSize;
    return filteredShipments.slice(start, start + pageSize);
  }, [filteredShipments, safeShipmentPage, pageSize]);

  const getPageMeta = () => {
    switch (pageId) {
      case 'sales-penawaran':
        return {
          title: 'Penawaran (Quotations)',
          subtitle: 'Daftar penawaran harga dan proposal proyek/event untuk pelanggan',
          btnLabel: 'Buat Penawaran',
        };
      case 'sales-pesanan':
        return {
          title: 'Pesanan Penjualan (Sales Orders)',
          subtitle: 'Pesanan terkonfirmasi dan kontrak event yang sedang berjalan',
          btnLabel: 'Buat Pesanan',
        };
      case 'sales-faktur':
        return {
          title: 'Print Faktur',
          subtitle: 'Daftar faktur penjualan dan pencetakan faktur resmi',
          btnLabel: 'Buat Faktur',
        };
      case 'sales-pengiriman':
        return {
          title: 'Pengiriman & Logistik (Shipments)',
          subtitle: 'Surat jalan dan penjadwalan pengiriman logistik event ke venue',
          btnLabel: 'Buat Surat Jalan',
        };
      default:
        return {
          title: 'Penjualan',
          subtitle: 'Modul Penjualan & Layanan',
          btnLabel: 'Tambah',
        };
    }
  };

  const meta = getPageMeta();

  // Full-page Create / Edit Quotation View inside existing Sales Module
  if (pageId === 'sales-penawaran' && isQuotationFormOpen) {
    return (
      <div className="space-y-5 pb-8">
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}

        <PageHeader
          breadcrumbs={[
            'Penjualan (Sales)',
            { label: 'Penawaran', onClick: requestCloseQuotationForm },
            editingQuotationId ? 'Edit Penawaran' : 'Buat Penawaran',
          ]}
          title="Buat Penawaran Baru (Quotation)"
          subtitle={
            editingQuotationId
              ? `Mengedit dokumen ${formData.quotationNumber} • Grand Total: ${formatIDR(
                  totals.grandTotal
                )}`
              : `Lengkapi detail penawaran harga dengan perhitungan otomatis • Estimasi Total: ${formatIDR(
                  totals.grandTotal
                )}`
          }
        />

        {loadingMaster && customers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            Memuat data master pelanggan, karyawan, dan produk/layanan...
          </div>
        ) : (
          <div className="space-y-8">
            {/* Informasi Penawaran */}
            <section id="quotation-section-info" className="scroll-mt-6 space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Informasi Penawaran
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <QuotationInformationForm
                data={formData}
                isEditMode={Boolean(editingQuotationId)}
                employees={employees}
                config={quotationConfig}
                errors={formErrors}
                statusHistory={editingRecord?.statusHistory || []}
                onChange={updateFormData}
              />
            </section>

            {/* Pelanggan & Proyek */}
            <section id="quotation-section-customer" className="scroll-mt-6 space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Pelanggan &amp; Proyek
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <QuotationCustomerForm
                data={formData}
                customers={customers}
                grandTotal={totals.grandTotal}
                errors={formErrors}
                onChange={updateFormData}
              />
            </section>

            {/* Produk & Layanan */}
            <section id="quotation-section-items" className="scroll-mt-6 space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Produk &amp; Layanan
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <QuotationItemsForm
                items={totals.itemsWithTotals}
                products={products}
                units={units}
                config={quotationConfig}
                errors={formErrors}
                onChange={(items) => updateFormData({ items })}
              />
            </section>

            {/* Ringkasan Harga */}
            <section id="quotation-section-summary" className="scroll-mt-6 space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Ringkasan Harga
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <QuotationSummaryForm
                data={formData}
                totals={totals}
                config={quotationConfig}
                errors={formErrors}
                onChange={updateFormData}
              />
            </section>
          </div>
        )}

        {/* Compact Bottom Action Buttons (Batal | Simpan SO, no full-width bar, no nominal) */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={requestCloseQuotationForm}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={isSubmitting}
            disabled={isSubmitting}
            onClick={() => handleSaveQuotation(false)}
          >
            Simpan SO
          </Button>
        </div>

        {/* Unsaved Changes Confirmation Modal */}
        <ConfirmDialog
          open={confirmDiscardOpen}
          onClose={() => setConfirmDiscardOpen(false)}
          title="Batalkan Perubahan Penawaran?"
          subtitle="Terdapat data pada form yang belum disimpan."
          message="Terdapat perubahan pada form penawaran yang belum disimpan. Jika keluar sekarang, perubahan tersebut akan hilang."
          confirmLabel="Ya, Kembali ke Daftar"
          cancelLabel="Lanjutkan Mengisi"
          tone="warning"
          onConfirm={() => {
            setConfirmDiscardOpen(false);
            setIsDirty(false);
            setIsQuotationFormOpen(false);
          }}
        />
      </div>
    );
  }

  // Full-page Create Sales Order View with Details & Stock Availability
  if (pageId === 'sales-pesanan' && isSalesOrderFormOpen) {
    return (
      <>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}
        <SalesOrderCreatePage
          quotations={quotations}
          tenantId={tenantId}
          businessId={businessId}
          onCancel={() => setIsSalesOrderFormOpen(false)}
          onError={(msg) => setToast(msg)}
          onCreated={async (msg) => {
            await Promise.all([loadSalesOrders(), loadQuotations()]);
            setIsSalesOrderFormOpen(false);
            setToast(msg);
          }}
        />
      </>
    );
  }

  // Full-page Create Invoice View with Source SO Selection & Breakdown
  if (pageId === 'sales-faktur' && isInvoiceFormOpen) {
    return (
      <>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}
        <InvoiceCreatePage
          salesOrders={salesOrders}
          tenantId={tenantId}
          businessId={businessId}
          initialOrderId={invoiceInitialOrderId}
          onCancel={() => {
            setIsInvoiceFormOpen(false);
            setInvoiceInitialOrderId(undefined);
          }}
          onError={(msg) => setToast(msg)}
          onCreated={async (msg) => {
            await Promise.all([loadInvoices(), loadSalesOrders()]);
            setIsInvoiceFormOpen(false);
            setInvoiceInitialOrderId(undefined);
            setToast(msg);
          }}
        />
      </>
    );
  }

  // Full-page Create Shipment View pulling from created Invoices
  if (pageId === 'sales-pengiriman' && isShipmentFormOpen) {
    return (
      <>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}
        <ShipmentCreatePage
          invoices={invoices}
          salesOrders={salesOrders}
          existingShipments={shipments}
          tenantId={tenantId}
          businessId={businessId}
          initialInvoiceId={shipmentInitialInvoiceId}
          onCancel={() => {
            setIsShipmentFormOpen(false);
            setShipmentInitialInvoiceId(undefined);
          }}
          onError={(msg) => setToast(msg)}
          onCreated={async (msg) => {
            await Promise.all([loadShipments(), loadSalesOrders()]);
            setIsShipmentFormOpen(false);
            setShipmentInitialInvoiceId(undefined);
            setToast(msg);
          }}
        />
      </>
    );
  }

  const isConsistentListPage =
    pageId === 'sales-penawaran' ||
    pageId === 'sales-pesanan' ||
    pageId === 'sales-faktur' ||
    pageId === 'sales-pengiriman';

  const isPrintPreviewOpen = Boolean(
    printInvoiceModal || batchPrintInvoices || printQuotationModal || printShipmentModal
  );

  const allPageInvoicesSelected =
    paginatedInvoices.length > 0 &&
    paginatedInvoices.every((inv) => selectedInvoiceIds.includes(inv.id));

  return (
    <div className={isConsistentListPage ? 'space-y-4' : 'space-y-6'}>
      <div className={isPrintPreviewOpen ? 'no-print space-y-4' : 'space-y-4'}>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}

        <PageHeader
          breadcrumbs={
            pageId === 'sales-penawaran'
              ? ['Penjualan (Sales)', 'Penawaran']
              : pageId === 'sales-pesanan'
              ? ['Penjualan (Sales)', 'Pesanan Penjualan']
              : pageId === 'sales-faktur'
              ? ['Penjualan (Sales)', 'Print Faktur']
              : pageId === 'sales-pengiriman'
              ? ['Penjualan (Sales)', 'Pengiriman']
              : ['Penjualan (Sales)', meta.title]
          }
          title={isConsistentListPage ? undefined : meta.title}
          subtitle={isConsistentListPage ? undefined : meta.subtitle}
          actions={
            isConsistentListPage ? undefined : (
              <Button
                variant="primary"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => {
                  setToast('Gunakan menu Penawaran untuk memulai alur SO baru.');
                }}
              >
                {meta.btnLabel}
              </Button>
            )
          }
        />

      {/* 1. PENAWARAN (Quotations): Filter Card -> Button -> Table Card */}
      {pageId === 'sales-penawaran' ? (
        <div className="space-y-4">
          {/* Card Filter */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
            {/* Baris 1: Rentang Tanggal */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Rentang Tgl Penawaran</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Dari</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>
                <span className="text-slate-400">-</span>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Sampai</span>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>

                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                    }}
                    className="px-2.5 h-[36px] text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Reset Tanggal
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100" />

            {/* Baris 2: Pencarian, Status, Tampilkan Jumlah */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari no sales order, no reserve, nama pelanggan, PIC sales, atau judul proyek..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <SelectInput
                  className="w-full sm:w-44"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">Semua Status</option>
                  {(Object.keys(QUOTATION_STATUS_META) as QuotationStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {QUOTATION_STATUS_META[st].label}
                    </option>
                  ))}
                </SelectInput>

                <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[38px]">
                  <span className="text-xs text-slate-500">Tampilkan</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) || 10)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Standalone Tombol Buat Penawaran (kiri, di antara Filter Card & Tabel) */}
          {quotationCrud.canCreate && (
            <div className="flex items-center justify-start">
              <Button
                variant="primary"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={openCreateQuotation}
              >
                {meta.btnLabel}
              </Button>
            </div>
          )}

          {/* Card Tabel */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO SALES ORDER</th>
                    <th className="px-4 py-3">TANGGAL</th>
                    <th className="px-4 py-3">PELANGGAN</th>
                    <th className="px-4 py-3">PIC SALES</th>
                    <th className="px-4 py-3">NO RESERVE</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingQuotations ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar penawaran...
                      </td>
                    </tr>
                  ) : paginatedQuotations.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Belum ada data penawaran yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedQuotations.map((q, idx) => {
                      const stMeta = QUOTATION_STATUS_META[q.status] || QUOTATION_STATUS_META.DRAFT;
                      const canApprove = quotationConfig?.permissions?.canApprove ?? false;
                      const canConvert =
                        !q.convertedToSoCode &&
                        q.status !== 'REJECTED' &&
                        q.status !== 'CANCELLED' &&
                        q.status !== 'EXPIRED';
                      const rowNumber = (safeCurrentPage - 1) * pageSize + idx + 1;

                      return (
                        <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-slate-500">
                            {rowNumber}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {q.quotationNumber}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {q.quotationDate}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-900 block">
                              {q.companyName || q.customerName}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {q.customerCode} • PIC: {q.customerContactName || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{q.salesPersonName || '-'}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {q.convertedToSoCode ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                                {q.convertedToSoCode}
                              </span>
                            ) : (
                              <span className="font-mono text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {quotationCrud.canUpdate && (
                                <button
                                  type="button"
                                  onClick={() => openEditQuotation(q)}
                                  className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                  title="Edit Penawaran"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPrintQuotationModal(q)}
                                className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A]"
                                title="Pratinjau / Cetak PDF Penawaran"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {quotationCrud.canUpdate && q.status === 'WAITING_APPROVAL' && canApprove && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'APPROVE_QUOTATION', quotation: q })}
                                  className="px-2 py-1 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100 font-medium inline-flex items-center gap-1"
                                  title="Setujui Penawaran"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  Setujui
                                </button>
                              )}
                              {soCrud.canCreate && canConvert && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'CONVERT_TO_SO', quotation: q })}
                                  className="px-2.5 py-1 bg-sky-50 text-[#0D5C7A] rounded hover:bg-sky-100 font-medium whitespace-nowrap inline-flex items-center gap-1"
                                  title="Konversi ke Reserve / Sales Order"
                                >
                                  <FileCheck2 className="w-3 h-3" />
                                  Konversi SO
                                </button>
                              )}
                              {quotationCrud.canDelete && q.status === 'DRAFT' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'DELETE_QUOTATION', quotation: q })}
                                  className="p-1.5 hover:bg-red-50 rounded text-red-600"
                                  title="Hapus Draft"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Ringkasan & Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <span>
                {filteredQuotations.length === 0 ? (
                  'Menampilkan 0 penawaran'
                ) : (
                  <>
                    Menampilkan{' '}
                    <strong className="text-slate-800">
                      {(safeCurrentPage - 1) * pageSize + 1} -{' '}
                      {Math.min(safeCurrentPage * pageSize, filteredQuotations.length)}
                    </strong>{' '}
                    dari <strong className="text-slate-800">{filteredQuotations.length}</strong>{' '}
                    penawaran
                  </>
                )}
              </span>

              {totalQuotationPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Sebelumnya"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 font-mono text-slate-700">
                    {safeCurrentPage} / {totalQuotationPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalQuotationPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalQuotationPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Berikutnya"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : pageId === 'sales-pesanan' ? (
        <div className="space-y-4">
          {/* Card Filter */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
            {/* Baris 1: Rentang Tanggal */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Rentang Tgl Pesanan</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Dari</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>
                <span className="text-slate-400">-</span>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Sampai</span>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>

                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                    }}
                    className="px-2.5 h-[36px] text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Reset Tanggal
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100" />

            {/* Baris 2: Pencarian, Status, Tampilkan Jumlah */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari kode SO, ref penawaran, nama pelanggan, atau PIC sales..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <SelectInput
                  className="w-full sm:w-44"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">Semua Status</option>
                  {(Object.keys(SALES_ORDER_STATUS_META) as SalesOrderStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {SALES_ORDER_STATUS_META[st].label}
                    </option>
                  ))}
                </SelectInput>

                <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[38px]">
                  <span className="text-xs text-slate-500">Tampilkan</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) || 10)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Standalone Tombol Buat Pesanan (kiri, di antara Filter Card & Tabel) */}
          {soCrud.canCreate && (
            <div className="flex items-center justify-start">
              <Button
                variant="primary"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => setIsSalesOrderFormOpen(true)}
              >
                {meta.btnLabel}
              </Button>
            </div>
          )}

          {/* Card Tabel Pesanan Penjualan */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO PESANAN</th>
                    <th className="px-4 py-3">NO SO</th>
                    <th className="px-4 py-3">TANGGAL</th>
                    <th className="px-4 py-3">PELANGGAN</th>
                    <th className="px-4 py-3">PIC SALES</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingSalesOrders ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar pesanan penjualan...
                      </td>
                    </tr>
                  ) : paginatedSalesOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Belum ada pesanan penjualan yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedSalesOrders.map((so, idx) => {
                      const stMeta =
                        SALES_ORDER_STATUS_META[so.status] || SALES_ORDER_STATUS_META.PROCESSING;
                      const rowNumber = (safeSoPage - 1) * pageSize + idx + 1;

                      return (
                        <tr key={so.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-slate-500">
                            {rowNumber}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {so.code}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {so.quotationCode}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {so.orderDate}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-900 block">
                              {so.companyName || so.clientName}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {[so.customerCode, so.customerContactName ? `PIC: ${so.customerContactName}` : '']
                                .filter(Boolean)
                                .join(' • ') || so.eventTitle}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {so.salesPersonName || '-'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailSoModal(so)}
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600 transition-colors"
                                title="Lihat Detail Pesanan Penjualan"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {soCrud.canUpdate && so.status === 'PROCESSING' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmAction({ type: 'SO_READY_TO_SHIP', so })
                                  }
                                  className="p-1.5 rounded hover:bg-amber-50 text-amber-600 transition-colors"
                                  title="Tandai Siap Kirim"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {soCrud.canUpdate && so.status === 'READY_TO_SHIP' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmAction({ type: 'SO_COMPLETED', so })
                                  }
                                  className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600 transition-colors"
                                  title="Selesaikan Pesanan"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {so.invoiceCode ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const inv = invoices.find((i) => i.orderCode === so.code);
                                    if (inv) {
                                      setPrintInvoiceModal(inv);
                                    } else {
                                      setToast(`Faktur ${so.invoiceCode} terdaftar.`);
                                    }
                                  }}
                                  className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600 transition-colors"
                                  title={`Cetak Faktur (${so.invoiceCode})`}
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                              ) : invoiceCrud.canCreate ? (
                                <button
                                  type="button"
                                  onClick={() => handleCreateInvoiceFromSo(so)}
                                  className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A] transition-colors"
                                  title="Buat Faktur Tagihan"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Ringkasan & Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <span>
                {filteredSalesOrders.length === 0 ? (
                  'Menampilkan 0 pesanan'
                ) : (
                  <>
                    Menampilkan{' '}
                    <strong className="text-slate-800">
                      {(safeSoPage - 1) * pageSize + 1} -{' '}
                      {Math.min(safeSoPage * pageSize, filteredSalesOrders.length)}
                    </strong>{' '}
                    dari <strong className="text-slate-800">{filteredSalesOrders.length}</strong>{' '}
                    pesanan
                  </>
                )}
              </span>

              {totalSoPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeSoPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Sebelumnya"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 font-mono text-slate-700">
                    {safeSoPage} / {totalSoPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeSoPage >= totalSoPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalSoPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Berikutnya"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : pageId === 'sales-faktur' ? (
        <div className="space-y-4">
          {/* Card Filter */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
            {/* Baris 1: Rentang Tanggal Faktur */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Rentang Tgl Faktur</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Dari</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>
                <span className="text-slate-400">-</span>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Sampai</span>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>

                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                    }}
                    className="px-2.5 h-[36px] text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Reset Tanggal
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100" />

            {/* Baris 2: Pencarian, Status, Tampilkan Jumlah */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari no faktur, ref pesanan, ref SO, pelanggan, PIC sales..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <SelectInput
                  className="w-full sm:w-44"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">Semua Status</option>
                  <option value="NOT_PRINTED">Belum Dicetak</option>
                  <option value="PRINTED">Sudah Dicetak</option>
                </SelectInput>

                <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[38px]">
                  <span className="text-xs text-slate-500">Tampilkan</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) || 10)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Standalone Tombol Buat Faktur & Print Faktur (kiri, di antara Filter Card & Tabel) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {invoiceCrud.canCreate && (
                <Button
                  variant="primary"
                  leftIcon={<Plus className="w-4 h-4" />}
                  onClick={() => {
                    setInvoiceInitialOrderId(undefined);
                    setIsInvoiceFormOpen(true);
                  }}
                >
                  {meta.btnLabel}
                </Button>
              )}

              {invoiceCrud.canUpdate && (
                <Button
                  variant="secondary"
                  loading={printingBatch}
                  leftIcon={<Printer className="w-4 h-4" />}
                  disabled={selectedInvoiceIds.length === 0 || printingBatch}
                  onClick={handleOpenBatchPrint}
                  title={
                    selectedInvoiceIds.length === 0
                      ? 'Centang minimal satu faktur pada tabel untuk mencetak'
                      : `Print ${selectedInvoiceIds.length} faktur terpilih`
                  }
                >
                  Print Faktur{selectedInvoiceIds.length > 0 ? ` (${selectedInvoiceIds.length})` : ''}
                </Button>
              )}
            </div>

            {selectedInvoiceIds.length > 0 && (
              <div className="flex items-center gap-2.5 text-xs text-slate-600">
                <span className="font-mono-tabular font-semibold text-[#0D5C7A]">
                  {selectedInvoiceIds.length} faktur dipilih
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceIds([])}
                  className="text-slate-500 hover:text-slate-800 underline transition-colors"
                >
                  Batal pilih
                </button>
              </div>
            )}
          </div>

          {/* Card Tabel Print Faktur */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-3 py-3 w-10 text-center">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua faktur di halaman ini"
                        checked={allPageInvoicesSelected}
                        disabled={paginatedInvoices.length === 0}
                        onChange={toggleSelectAllPageInvoices}
                        className="w-4 h-4 rounded border-slate-300 accent-[#0D5C7A] cursor-pointer align-middle disabled:opacity-40"
                      />
                    </th>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO FAKTUR</th>
                    <th className="px-4 py-3">REF PESANAN</th>
                    <th className="px-4 py-3">REF SO</th>
                    <th className="px-4 py-3">TANGGAL</th>
                    <th className="px-4 py-3">PELANGGAN</th>
                    <th className="px-4 py-3">PIC SALES</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingInvoices ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar faktur penjualan...
                      </td>
                    </tr>
                  ) : paginatedInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                        Belum ada faktur penjualan yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedInvoices.map((inv, idx) => {
                      const printStatus = inv.printStatus || 'NOT_PRINTED';
                      const printMeta =
                        INVOICE_PRINT_STATUS_META[printStatus] ||
                        INVOICE_PRINT_STATUS_META.NOT_PRINTED;
                      const rowNumber = (safeInvoicePage - 1) * pageSize + idx + 1;
                      const isChecked = selectedInvoiceIds.includes(inv.id);
                      const linkedSo = salesOrders.find(
                        (so) =>
                          (inv.orderId && so.id === inv.orderId) ||
                          (inv.orderCode && so.code === inv.orderCode)
                      );
                      const isEventCustomer =
                        (inv.customerType || linkedSo?.customerType) === 'EVENT';

                      return (
                        <tr
                          key={inv.id}
                          onClick={() => toggleSelectInvoice(inv.id)}
                          className={`cursor-pointer transition-colors ${
                            isChecked ? 'bg-[#E6F4FA]/45 hover:bg-[#E6F4FA]/70' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td
                            className="px-3 py-3 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Pilih faktur ${inv.code}`}
                              checked={isChecked}
                              onChange={() => toggleSelectInvoice(inv.id)}
                              className="w-4 h-4 rounded border-slate-300 accent-[#0D5C7A] cursor-pointer align-middle"
                            />
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-slate-500">
                            {rowNumber}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {inv.code}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                            {inv.orderCode}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                            {inv.quotationCode || '-'}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                            {inv.invoiceDate || '-'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-900 block">
                              {inv.companyName || inv.clientName}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {[inv.customerCode, inv.customerContactName ? `PIC: ${inv.customerContactName}` : '']
                                .filter(Boolean)
                                .join(' • ') || inv.eventTitle || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                            {inv.salesPersonName || '-'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={printMeta.label} tone={printMeta.tone} />
                          </td>
                          <td
                            className="px-4 py-3 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isEventCustomer ? (
                              inv.scheduleCode ? (
                                <button
                                  type="button"
                                  onClick={() => onNavigate?.('ops-jadwal')}
                                  className="px-2 py-1 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 rounded border border-emerald-200 hover:bg-emerald-100 transition-colors"
                                  title="Lihat jadwal acara di Menu Jadwal"
                                >
                                  {inv.scheduleCode}
                                </button>
                              ) : printStatus === 'PRINTED' && scheduleCrud.canCreate ? (
                                <button
                                  type="button"
                                  disabled={convertingScheduleInvoiceId === inv.id}
                                  onClick={() => setConfirmAction({ type: 'CONVERT_INVOICE_TO_SCHEDULE', invoice: inv })}
                                  className="px-2.5 py-1 bg-sky-50 text-[#0D5C7A] rounded hover:bg-sky-100 font-medium whitespace-nowrap inline-flex items-center gap-1 disabled:opacity-50"
                                  title="Konversi transaksi Event ke Jadwal & Kalender"
                                >
                                  <Calendar className="w-3 h-3" />
                                  {convertingScheduleInvoiceId === inv.id
                                    ? 'Memproses...'
                                    : 'Konversi ke Jadwal'}
                                </button>
                              ) : printStatus === 'PRINTED' ? (
                                <span className="text-[11px] text-slate-400">
                                  Sudah Dicetak
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  Menunggu Cetak
                                </span>
                              )
                            ) : (
                              <span className="text-[11px] text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Ringkasan & Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <span>
                {filteredInvoices.length === 0 ? (
                  'Menampilkan 0 faktur'
                ) : (
                  <>
                    Menampilkan{' '}
                    <strong className="text-slate-800">
                      {(safeInvoicePage - 1) * pageSize + 1} -{' '}
                      {Math.min(safeInvoicePage * pageSize, filteredInvoices.length)}
                    </strong>{' '}
                    dari <strong className="text-slate-800">{filteredInvoices.length}</strong>{' '}
                    faktur
                  </>
                )}
              </span>

              {totalInvoicePages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeInvoicePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Sebelumnya"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 font-mono text-slate-700">
                    {safeInvoicePage} / {totalInvoicePages}
                  </span>
                  <button
                    type="button"
                    disabled={safeInvoicePage >= totalInvoicePages}
                    onClick={() => setCurrentPage((p) => Math.min(totalInvoicePages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Berikutnya"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Card Filter Pengiriman */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
            {/* Baris 1: Rentang Tanggal Kirim */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Rentang Tgl Kirim</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Dari</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>
                <span className="text-slate-400">-</span>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Sampai</span>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                  />
                </div>

                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                    }}
                    className="px-2.5 h-[36px] text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Reset Tanggal
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100" />

            {/* Baris 2: Pencarian, Status, Tampilkan Jumlah */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari no surat jalan, no faktur, ref pesanan, pelanggan, destinasi, kurir..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <SelectInput
                  className="w-full sm:w-44"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">Semua Status</option>
                  {(Object.keys(SHIPMENT_STATUS_META) as ShipmentStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {SHIPMENT_STATUS_META[st].label}
                    </option>
                  ))}
                </SelectInput>

                <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[38px]">
                  <span className="text-xs text-slate-500">Tampilkan</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) || 10)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Standalone Tombol Buat Surat Jalan (kiri, di antara Filter Card & Tabel) */}
          {shipmentCrud.canCreate && (
            <div className="flex items-center justify-start">
              <Button
                variant="primary"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => {
                  setShipmentInitialInvoiceId(undefined);
                  setIsShipmentFormOpen(true);
                }}
              >
                {meta.btnLabel}
              </Button>
            </div>
          )}

          {/* Card Tabel Pengiriman */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO SURAT JALAN</th>
                    <th className="px-4 py-3">REF FAKTUR</th>
                    <th className="px-4 py-3">REF PESANAN</th>
                    <th className="px-4 py-3">TGL KIRIM</th>
                    <th className="px-4 py-3">PELANGGAN &amp; DESTINASI</th>
                    <th className="px-4 py-3">KURIR / ARMADA</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingShipments ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar pengiriman...
                      </td>
                    </tr>
                  ) : paginatedShipments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Belum ada surat jalan pengiriman. Klik Buat Surat Jalan untuk menarik data dari Faktur yang sudah terbentuk.
                      </td>
                    </tr>
                  ) : (
                    paginatedShipments.map((shp, idx) => {
                      const stMeta =
                        SHIPMENT_STATUS_META[shp.status] || SHIPMENT_STATUS_META.PREPARING;
                      const rowNumber = (safeShipmentPage - 1) * pageSize + idx + 1;
                      const invoiceList = getShipmentInvoices(shp);

                      return (
                        <tr key={shp.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono-tabular text-slate-500">
                            {rowNumber}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {shp.code}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-slate-600">
                            {invoiceList.length > 1 ? (
                              <div>
                                <span className="inline-block px-1.5 py-0.5 rounded bg-[#E6F4FA] text-[#0D5C7A] font-semibold text-[10px] mb-0.5">
                                  {invoiceList.length} Faktur
                                </span>
                                <span className="block text-[11px] text-slate-600 line-clamp-1 max-w-[180px]">
                                  {invoiceList.map((i) => i.invoiceCode).join(', ')}
                                </span>
                              </div>
                            ) : (
                              <span className="whitespace-nowrap">
                                {invoiceList[0]?.invoiceCode || shp.invoiceCode}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-slate-600">
                            <span className="block line-clamp-1 max-w-[160px]">
                              {shp.orderCode || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                            {shp.shippingDate}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-900 block">
                              {shp.companyName || shp.clientName}
                            </span>
                            <span className="text-[11px] text-slate-500 line-clamp-1">
                              {invoiceList.length > 1
                                ? `${invoiceList.length} Alamat Pengiriman`
                                : invoiceList[0]?.customerAddress || shp.destination}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-slate-800 font-medium block">
                              {shp.courier}
                            </span>
                            {(shp.driverName || shp.vehicleNumber) && (
                              <span className="text-[11px] text-slate-500 font-mono">
                                {[shp.driverName, shp.vehicleNumber].filter(Boolean).join(' • ')}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setShipmentModalSearch('');
                                  setPrintShipmentModal(shp);
                                }}
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600 transition-colors"
                                title="Lihat & Cetak Surat Jalan"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {shipmentCrud.canUpdate && shp.status === 'PREPARING' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'SHIPMENT_DISPATCHED', shipment: shp })}
                                  className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A] transition-colors"
                                  title="Berangkatkan / Dalam Pengiriman"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {shipmentCrud.canUpdate && shp.status !== 'DELIVERED' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'SHIPMENT_DELIVERED', shipment: shp })}
                                  className="p-1.5 rounded hover:bg-emerald-50 text-emerald-600 transition-colors"
                                  title="Tandai Terkirim (Selesai)"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Ringkasan & Pagination */}
            <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <span>
                {filteredShipments.length === 0 ? (
                  'Menampilkan 0 surat jalan'
                ) : (
                  <>
                    Menampilkan{' '}
                    <strong className="text-slate-800">
                      {(safeShipmentPage - 1) * pageSize + 1} -{' '}
                      {Math.min(safeShipmentPage * pageSize, filteredShipments.length)}
                    </strong>{' '}
                    dari <strong className="text-slate-800">{filteredShipments.length}</strong>{' '}
                    surat jalan
                  </>
                )}
              </span>

              {totalShipmentPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeShipmentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Sebelumnya"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 font-mono text-slate-700">
                    {safeShipmentPage} / {totalShipmentPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeShipmentPage >= totalShipmentPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalShipmentPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Halaman Berikutnya"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Print Quotation Modal (Customer-facing PDF preview) */}
      <QuotationPrintModal
        quotation={printQuotationModal}
        documentHeader={quotationConfig?.documentHeader || null}
        onClose={() => setPrintQuotationModal(null)}
      />

      {/* Print Faktur Modal (Single Invoice Preview) */}
      <Modal
        open={Boolean(printInvoiceModal)}
        onClose={() => setPrintInvoiceModal(null)}
        title="Pratinjau Cetak Faktur (Invoice Preview)"
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button variant="outline" onClick={() => setPrintInvoiceModal(null)}>
              Tutup
            </Button>
            <Button
              variant="primary"
              loading={printingBatch}
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={async () => {
                if (!printInvoiceModal) return;
                const ok = await markInvoicesAsPrinted([printInvoiceModal.id]);
                if (ok) {
                  setPrintInvoiceModal((prev) =>
                    prev ? { ...prev, printStatus: 'PRINTED' } : null
                  );
                  setToast(`Faktur ${printInvoiceModal.code} ditandai Sudah Dicetak.`);
                  window.print();
                }
              }}
            >
              Cetak Faktur Sekarang
            </Button>
          </div>
        }
      >
        {printInvoiceModal && (
          <div className="p-6 bg-white border border-slate-200 rounded-xl space-y-6 text-xs text-slate-800 font-sans print-container">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-bold text-[#0D5C7A]">
                  PT ZYVORA ENTERPRISE INDONESIA
                </h2>
                <p className="text-slate-500">
                  Jl. Jend. Sudirman Kav. 52-53, SCBD, Jakarta Selatan
                </p>
                <p className="text-slate-500">
                  Email: billing@zyvora.co.id • Telp: (021) 555-0192
                </p>
              </div>
              <div className="text-right">
                <span className="px-3 py-1 bg-sky-50 text-[#0D5C7A] font-bold rounded-lg text-sm border border-sky-200">
                  FAKTUR RESMI
                </span>
                <p className="font-mono font-bold text-slate-900 mt-2">
                  {printInvoiceModal.code}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-slate-400 font-semibold uppercase text-[10px]">
                  Ditujukan Kepada (Klien):
                </p>
                <p className="font-bold text-slate-900 text-sm mt-1">
                  {printInvoiceModal.companyName || printInvoiceModal.clientName}
                </p>
                {printInvoiceModal.customerContactName && (
                  <p className="text-slate-600">PIC: {printInvoiceModal.customerContactName}</p>
                )}
                <p className="text-slate-600">Ref Pesanan: {printInvoiceModal.orderCode}</p>
                {printInvoiceModal.quotationCode && (
                  <p className="text-slate-500 font-mono text-[11px]">
                    Ref SO: {printInvoiceModal.quotationCode}
                  </p>
                )}
                {printInvoiceModal.salesPersonName && (
                  <p className="text-slate-500 text-[11px]">
                    PIC Sales: {printInvoiceModal.salesPersonName}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-slate-400 font-semibold uppercase text-[10px]">
                  Tanggal &amp; Jatuh Tempo:
                </p>
                <p className="font-mono text-slate-800 mt-1">
                  Tanggal:{' '}
                  {printInvoiceModal.invoiceDate || new Date().toISOString().substring(0, 10)}
                </p>
                <p className="font-mono font-bold text-red-600">
                  Jatuh Tempo: {printInvoiceModal.dueDate}
                </p>
                {printInvoiceModal.paymentTermLabel && (
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    Termin: {printInvoiceModal.paymentTermLabel}
                  </p>
                )}
              </div>
            </div>

            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-[11px]">
                  <th className="p-2.5">Deskripsi Item / Layanan</th>
                  <th className="p-2.5 text-center">Qty</th>
                  <th className="p-2.5 text-right">Harga Satuan</th>
                  <th className="p-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Array.isArray(printInvoiceModal.items) && printInvoiceModal.items.length > 0 ? (
                  printInvoiceModal.items.map((it) => (
                    <tr key={it.id}>
                      <td className="p-2.5">
                        <span className="font-medium text-slate-900 block">{it.itemName}</span>
                        <span className="text-[11px] font-mono text-slate-500">{it.productCode}</span>
                      </td>
                      <td className="p-2.5 text-center font-mono">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="p-2.5 text-right font-mono">{formatIDR(it.unitPrice)}</td>
                      <td className="p-2.5 text-right font-semibold font-mono text-slate-900">
                        {formatIDR(it.subtotal)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="p-2.5">
                      Paket Perencanaan &amp; Eksekusi Event Utama (
                      {printInvoiceModal.paymentTermLabel || 'Termin Tagihan'})
                    </td>
                    <td className="p-2.5 text-center font-mono">1 PKG</td>
                    <td className="p-2.5 text-right font-mono">
                      {formatIDR(printInvoiceModal.amount)}
                    </td>
                    <td className="p-2.5 text-right font-semibold font-mono">
                      {formatIDR(printInvoiceModal.amount)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <div className="w-64 space-y-1.5 text-right">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-mono">
                    {formatIDR(
                      printInvoiceModal.subtotal !== undefined
                        ? printInvoiceModal.subtotal
                        : Math.round(printInvoiceModal.amount / 1.11)
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>PPN 11%:</span>
                  <span className="font-mono">
                    {formatIDR(
                      printInvoiceModal.taxAmount !== undefined
                        ? printInvoiceModal.taxAmount
                        : printInvoiceModal.amount - Math.round(printInvoiceModal.amount / 1.11)
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 border-t border-slate-200 pt-2">
                  <span>Total Tagihan:</span>
                  <span className="font-mono text-[#0D5C7A]">
                    {formatIDR(printInvoiceModal.amount)}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-200 flex justify-between items-start text-[11px] text-slate-700">
              <div className="space-y-1">
                <p className="font-semibold text-slate-800">
                  Instruksi Pembayaran Transfer Bank:
                </p>
                <p className="text-slate-500">
                  {printInvoiceModal.bankName || 'Bank BCA'} a.n.{' '}
                  {printInvoiceModal.bankAccountHolder || 'PT Zyvora Enterprise Indonesia'}
                </p>
                <p className="font-mono font-bold text-[#0D5C7A]">
                  No. Rekening: {printInvoiceModal.bankAccountNumber || '8830-1928-3910'}
                </p>
              </div>
              <div className="flex gap-12 text-center">
                <div>
                  <p className="text-slate-700">Terima kasih</p>
                  <div className="h-12" />
                  <p className="font-mono text-slate-800">(------------)</p>
                </div>
                <div>
                  <p className="text-slate-700">Pelanggan</p>
                  <div className="h-12" />
                  <p className="font-mono text-slate-800">(------------)</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Batch Print Faktur Modal (Faktur yang sudah di-checklist) */}
      <Modal
        open={Boolean(batchPrintInvoices && batchPrintInvoices.length > 0)}
        onClose={() => setBatchPrintInvoices(null)}
        title={`Pratinjau Cetak Faktur (${batchPrintInvoices?.length || 0} Faktur Terpilih)`}
        subtitle="Faktur terpilih telah dinyatakan Sudah Dicetak."
        maxWidth="max-w-3xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button variant="outline" onClick={() => setBatchPrintInvoices(null)}>
              Tutup
            </Button>
            <Button
              variant="primary"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={() => window.print()}
            >
              Cetak Ulang {batchPrintInvoices?.length || 0} Faktur
            </Button>
          </div>
        }
      >
        {batchPrintInvoices && (
          <div className="space-y-6">
            {batchPrintInvoices.map((inv, idx) => (
              <div
                key={inv.id}
                className={`p-6 bg-white border border-slate-200 rounded-xl space-y-6 text-xs text-slate-800 font-sans print-container ${
                  idx < batchPrintInvoices.length - 1 ? 'print:break-after-page' : ''
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="text-base font-bold text-[#0D5C7A]">
                      PT ZYVORA ENTERPRISE INDONESIA
                    </h2>
                    <p className="text-slate-500">
                      Jl. Jend. Sudirman Kav. 52-53, SCBD, Jakarta Selatan
                    </p>
                    <p className="text-slate-500">
                      Email: billing@zyvora.co.id • Telp: (021) 555-0192
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="px-3 py-1 bg-sky-50 text-[#0D5C7A] font-bold rounded-lg text-sm border border-sky-200">
                      FAKTUR RESMI
                    </span>
                    <p className="font-mono font-bold text-slate-900 mt-2">
                      {inv.code}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-slate-400 font-semibold uppercase text-[10px]">
                      Ditujukan Kepada (Klien):
                    </p>
                    <p className="font-bold text-slate-900 text-sm mt-1">
                      {inv.companyName || inv.clientName}
                    </p>
                    {inv.customerContactName && (
                      <p className="text-slate-600">PIC: {inv.customerContactName}</p>
                    )}
                    <p className="text-slate-600">Ref Pesanan: {inv.orderCode}</p>
                    {inv.quotationCode && (
                      <p className="text-slate-500 font-mono text-[11px]">
                        Ref SO: {inv.quotationCode}
                      </p>
                    )}
                    {inv.salesPersonName && (
                      <p className="text-slate-500 text-[11px]">
                        PIC Sales: {inv.salesPersonName}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-slate-400 font-semibold uppercase text-[10px]">
                      Tanggal &amp; Jatuh Tempo:
                    </p>
                    <p className="font-mono text-slate-800 mt-1">
                      Tanggal: {inv.invoiceDate || new Date().toISOString().substring(0, 10)}
                    </p>
                    <p className="font-mono font-bold text-red-600">
                      Jatuh Tempo: {inv.dueDate}
                    </p>
                    {inv.paymentTermLabel && (
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        Termin: {inv.paymentTermLabel}
                      </p>
                    )}
                  </div>
                </div>

                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-[11px]">
                      <th className="p-2.5">Deskripsi Item / Layanan</th>
                      <th className="p-2.5 text-center">Qty</th>
                      <th className="p-2.5 text-right">Harga Satuan</th>
                      <th className="p-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Array.isArray(inv.items) && inv.items.length > 0 ? (
                      inv.items.map((it) => (
                        <tr key={it.id}>
                          <td className="p-2.5">
                            <span className="font-medium text-slate-900 block">{it.itemName}</span>
                            <span className="text-[11px] font-mono text-slate-500">
                              {it.productCode}
                            </span>
                          </td>
                          <td className="p-2.5 text-center font-mono">
                            {it.quantity} {it.unit}
                          </td>
                          <td className="p-2.5 text-right font-mono">
                            {formatIDR(it.unitPrice)}
                          </td>
                          <td className="p-2.5 text-right font-semibold font-mono text-slate-900">
                            {formatIDR(it.subtotal)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="p-2.5">
                          Paket Perencanaan &amp; Eksekusi Event Utama (
                          {inv.paymentTermLabel || 'Termin Tagihan'})
                        </td>
                        <td className="p-2.5 text-center font-mono">1 PKG</td>
                        <td className="p-2.5 text-right font-mono">{formatIDR(inv.amount)}</td>
                        <td className="p-2.5 text-right font-semibold font-mono">
                          {formatIDR(inv.amount)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="flex justify-end pt-2 border-t border-slate-200">
                  <div className="w-64 space-y-1.5 text-right">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal:</span>
                      <span className="font-mono">
                        {formatIDR(
                          inv.subtotal !== undefined
                            ? inv.subtotal
                            : Math.round(inv.amount / 1.11)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>PPN 11%:</span>
                      <span className="font-mono">
                        {formatIDR(
                          inv.taxAmount !== undefined
                            ? inv.taxAmount
                            : inv.amount - Math.round(inv.amount / 1.11)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-slate-900 border-t border-slate-200 pt-2">
                      <span>Total Tagihan:</span>
                      <span className="font-mono text-[#0D5C7A]">{formatIDR(inv.amount)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-200 flex justify-between items-start text-[11px] text-slate-700">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-800">
                      Instruksi Pembayaran Transfer Bank:
                    </p>
                    <p className="text-slate-500">
                      {inv.bankName || 'Bank BCA'} a.n.{' '}
                      {inv.bankAccountHolder || 'PT Zyvora Enterprise Indonesia'}
                    </p>
                    <p className="font-mono font-bold text-[#0D5C7A]">
                      No. Rekening: {inv.bankAccountNumber || '8830-1928-3910'}
                    </p>
                  </div>
                  <div className="flex gap-12 text-center">
                    <div>
                      <p className="text-slate-700">Terima kasih</p>
                      <div className="h-12" />
                      <p className="font-mono text-slate-800">(------------)</p>
                    </div>
                    <div>
                      <p className="text-slate-700">Pelanggan</p>
                      <div className="h-12" />
                      <p className="font-mono text-slate-800">(------------)</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Modal: Detail Pesanan Penjualan */}
      <Modal
        open={Boolean(detailSoModal)}
        onClose={() => setDetailSoModal(null)}
        title={detailSoModal ? `Detail Pesanan Penjualan — ${detailSoModal.code}` : 'Detail Pesanan'}
        maxWidth="max-w-3xl"
        footer={
          <div className="flex items-center justify-end w-full">
            <Button type="button" variant="outline" onClick={() => setDetailSoModal(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        {detailSoModal && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div>
                <span className="text-[11px] text-slate-500 block">No Pesanan / Ref Penawaran</span>
                <span className="font-mono font-bold text-[#0D5C7A]">{detailSoModal.code}</span>
                <span className="block font-mono text-[11px] text-slate-500">
                  Ref: {detailSoModal.quotationCode}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Pelanggan</span>
                <span className="font-semibold text-slate-900">
                  {detailSoModal.companyName || detailSoModal.clientName}
                </span>
                {detailSoModal.customerContactName && (
                  <span className="block text-[11px] text-slate-500">
                    PIC: {detailSoModal.customerContactName}
                  </span>
                )}
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Tanggal &amp; PIC Sales</span>
                <span className="font-mono font-semibold text-slate-800">
                  {detailSoModal.orderDate}
                </span>
                <span className="block text-[11px] text-slate-500">
                  {detailSoModal.salesPersonName || '-'}
                </span>
              </div>
            </div>

            {(detailSoModal.eventStartDate ||
              detailSoModal.projectLocation ||
              detailSoModal.eventProvince ||
              detailSoModal.eventParticipantCount) && (
              <div className="rounded-xl border border-sky-200/80 bg-[#E6F4FA]/50 p-3.5 space-y-1.5 text-xs">
                <span className="text-[11px] font-bold uppercase text-[#0D5C7A] block">
                  Jadwal &amp; Lokasi Event / Proyek
                </span>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-700">
                  {detailSoModal.eventStartDate && (
                    <span>
                      Tanggal:{' '}
                      <strong className="font-mono">
                        {detailSoModal.eventStartDate}
                        {detailSoModal.eventEndDate &&
                        detailSoModal.eventEndDate !== detailSoModal.eventStartDate
                          ? ` s.d. ${detailSoModal.eventEndDate}`
                          : ''}
                      </strong>
                    </span>
                  )}
                  {(detailSoModal.eventStartTime || detailSoModal.eventEndTime) && (
                    <span>
                      Jam:{' '}
                      <strong className="font-mono">
                        {detailSoModal.eventStartTime || '--:--'} -{' '}
                        {detailSoModal.eventEndTime || '--:--'}
                      </strong>
                      {detailSoModal.eventDuration ? ` (${detailSoModal.eventDuration})` : ''}
                    </span>
                  )}
                  {detailSoModal.eventParticipantCount !== undefined &&
                    detailSoModal.eventParticipantCount !== '' && (
                      <span>
                        Peserta: <strong>{detailSoModal.eventParticipantCount} Orang</strong>
                      </span>
                    )}
                </div>
                {(detailSoModal.projectLocation ||
                  detailSoModal.eventAddressDetail ||
                  detailSoModal.eventProvince) && (
                  <p className="text-slate-700">
                    Lokasi:{' '}
                    <strong>
                      {[
                        detailSoModal.projectLocation,
                        detailSoModal.eventAddressDetail,
                        detailSoModal.eventVillage
                          ? `Desa/Kel. ${detailSoModal.eventVillage}`
                          : '',
                        detailSoModal.eventDistrict
                          ? `Kec. ${detailSoModal.eventDistrict}`
                          : '',
                        detailSoModal.eventRegency,
                        detailSoModal.eventProvince,
                        detailSoModal.eventPostalCode,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </strong>
                  </p>
                )}
                {detailSoModal.eventLocationNotes && (
                  <p className="text-[11px] text-slate-600">
                    Catatan Lokasi: {detailSoModal.eventLocationNotes}
                  </p>
                )}
              </div>
            )}

            {Array.isArray(detailSoModal.items) && detailSoModal.items.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">SKU</th>
                      <th className="px-3 py-2.5">Produk / Layanan</th>
                      <th className="px-3 py-2.5 text-center">Qty</th>
                      <th className="px-3 py-2.5">Satuan</th>
                      <th className="px-3 py-2.5 text-right">Harga</th>
                      <th className="px-3 py-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailSoModal.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 font-mono text-slate-500">{item.productCode}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{item.itemName}</td>
                        <td className="px-3 py-2 text-center font-mono">{item.quantity}</td>
                        <td className="px-3 py-2 text-slate-600">{item.unit}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatIDR(item.unitPrice)}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                          {formatIDR(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#E6F4FA] border border-sky-200 p-3.5">
              <div className="text-[11px] text-slate-600 space-y-0.5">
                <div>
                  Metode Pembayaran:{' '}
                  <strong className="text-slate-900">
                    {detailSoModal.paymentMethod || 'Transfer Bank'}
                  </strong>
                </div>
                {detailSoModal.warehouseName && (
                  <div>
                    Gudang Pengiriman:{' '}
                    <strong className="text-slate-900">{detailSoModal.warehouseName}</strong>
                  </div>
                )}
              </div>
              <div className="text-right">
                <span className="text-[11px] uppercase font-semibold text-[#0D5C7A] block">
                  Total Nilai Pesanan
                </span>
                <span className="text-base font-mono font-bold text-[#0D5C7A]">
                  {formatIDR(detailSoModal.totalAmount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Pratinjau & Cetak Surat Jalan (Delivery Order) */}
      <Modal
        open={Boolean(printShipmentModal)}
        onClose={() => {
          setPrintShipmentModal(null);
          setShipmentModalSearch('');
        }}
        title={
          printShipmentModal
            ? `Pratinjau Surat Jalan — ${printShipmentModal.code}`
            : 'Pratinjau Surat Jalan'
        }
        maxWidth="max-w-4xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              variant="outline"
              onClick={() => {
                setPrintShipmentModal(null);
                setShipmentModalSearch('');
              }}
            >
              Tutup
            </Button>
            <Button
              variant="primary"
              leftIcon={<Printer className="w-4 h-4" />}
              onClick={() => window.print()}
            >
              Cetak Surat Jalan
            </Button>
          </div>
        }
      >
        {printShipmentModal && (() => {
          const allInvoices = getShipmentInvoices(printShipmentModal, invoices);
          const qModal = shipmentModalSearch.trim().toLowerCase();
          const filteredModalInvoices = qModal
            ? allInvoices.filter(
                (inv) =>
                  inv.invoiceCode.toLowerCase().includes(qModal) ||
                  (inv.invoiceDate || '').toLowerCase().includes(qModal) ||
                  inv.customerAddress.toLowerCase().includes(qModal) ||
                  inv.customerPhone.toLowerCase().includes(qModal) ||
                  inv.clientName.toLowerCase().includes(qModal) ||
                  (inv.companyName || '').toLowerCase().includes(qModal)
              )
            : allInvoices;

          return (
            <div className="p-6 bg-white border border-slate-200 rounded-xl space-y-6 text-xs text-slate-800 font-sans print-container">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-bold text-[#0D5C7A]">
                    PT ZYVORA ENTERPRISE INDONESIA
                  </h2>
                  <p className="text-slate-500">
                    Jl. Jend. Sudirman Kav. 52-53, SCBD, Jakarta Selatan
                  </p>
                  <p className="text-slate-500">
                    Logistik &amp; Pengiriman • Telp: (021) 555-0192
                  </p>
                </div>
                <div className="text-right">
                  <span className="px-3 py-1 bg-sky-50 text-[#0D5C7A] font-bold rounded-lg text-sm border border-sky-200">
                    SURAT JALAN
                  </span>
                  <p className="font-mono font-bold text-slate-900 mt-2">
                    {printShipmentModal.code}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {allInvoices.length} Faktur
                  </p>
                </div>
              </div>

              {/* Informasi Kurir / Armada Pengiriman */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-[#0D5C7A]" />
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Informasi Kurir / Armada Pengiriman
                  </h3>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/80 border border-slate-200 rounded-lg p-3.5">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Kurir / Armada
                    </p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {printShipmentModal.courier}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      No. Polisi / Resi
                    </p>
                    <p className="font-mono text-slate-800 mt-0.5">
                      {printShipmentModal.vehicleNumber || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Supir / Kurir
                    </p>
                    <p className="font-medium text-slate-800 mt-0.5">
                      {printShipmentModal.driverName || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      No. HP Supir
                    </p>
                    <p className="font-mono text-slate-800 mt-0.5">
                      {printShipmentModal.driverPhone || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Tanggal Pengiriman
                    </p>
                    <p className="font-mono text-slate-800 mt-0.5">
                      {printShipmentModal.shippingDate}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Estimasi Tiba
                    </p>
                    <p className="font-mono text-slate-800 mt-0.5">
                      {printShipmentModal.estimatedArrivalDate || '-'}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Gudang Asal
                    </p>
                    <p className="text-slate-800 mt-0.5">
                      {printShipmentModal.warehouseName || '-'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Rincian Faktur (Tanpa rincian isi faktur) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Rincian Faktur
                    </h3>
                    <div className="flex-1 h-px bg-slate-200" />
                  </div>
                  <span className="text-[11px] font-mono-tabular font-semibold text-[#0D5C7A]">
                    {filteredModalInvoices.length} dari {allInvoices.length} Faktur
                  </span>
                </div>

                <div className="relative no-print">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={shipmentModalSearch}
                    onChange={(e) => setShipmentModalSearch(e.target.value)}
                    placeholder="Pencarian No Faktur, Tanggal, Nama Pelanggan, Alamat, No HP..."
                    className="w-full h-[36px] pl-8 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                  />
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-[11px] uppercase tracking-wider">
                        <th className="p-2.5 w-12">No</th>
                        <th className="p-2.5">No Faktur</th>
                        <th className="p-2.5">Tanggal</th>
                        <th className="p-2.5">Nama Pelanggan</th>
                        <th className="p-2.5">Alamat</th>
                        <th className="p-2.5">No Hp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredModalInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-4 text-center text-slate-400">
                            Tidak ada faktur yang sesuai pencarian.
                          </td>
                        </tr>
                      ) : (
                        filteredModalInvoices.map((inv, idx) => (
                          <tr key={`${inv.invoiceId || inv.invoiceCode}-${idx}`}>
                            <td className="p-2.5 font-mono-tabular text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="p-2.5 font-mono-tabular font-semibold text-[#0D5C7A] whitespace-nowrap">
                              {inv.invoiceCode}
                            </td>
                            <td className="p-2.5 font-mono-tabular text-slate-600 whitespace-nowrap">
                              {inv.invoiceDate || '-'}
                            </td>
                            <td className="p-2.5 font-medium text-slate-900">
                              {inv.companyName || inv.clientName || '-'}
                            </td>
                            <td className="p-2.5 text-slate-700">
                              {inv.customerAddress || '-'}
                            </td>
                            <td className="p-2.5 font-mono-tabular text-slate-700 whitespace-nowrap">
                              {inv.customerPhone || '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {printShipmentModal.notes && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                  <strong className="text-slate-800">Catatan Pengiriman:</strong>{' '}
                  {printShipmentModal.notes}
                </div>
              )}

              <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-4 text-center text-[11px] text-slate-500">
                <div>
                  <p>Gudang / Pengirim,</p>
                  <div className="h-12" />
                  <p className="font-bold text-slate-800">( Logistik / Gudang )</p>
                </div>
                <div>
                  <p>Kurir / Supir,</p>
                  <div className="h-12" />
                  <p className="font-bold text-slate-800">
                    ( {printShipmentModal.driverName || 'Petugas Pengantar'} )
                  </p>
                </div>
                <div>
                  <p>Diterima Oleh,</p>
                  <div className="h-12" />
                  <p className="font-bold text-slate-800">( Penerima / Klien )</p>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Confirm Action Dialog */}
      {(() => {
        if (!confirmAction) return null;
        const metaDialog =
          confirmAction.type === 'DELETE_QUOTATION'
            ? {
                title: 'Konfirmasi Hapus Draft Penawaran',
                subtitle: 'Draft penawaran yang dihapus tidak dapat dipulihkan.',
                message: `Apakah Anda yakin ingin menghapus draft penawaran "${confirmAction.quotation.quotationNumber}" (${confirmAction.quotation.companyName || confirmAction.quotation.customerName})?`,
                confirmLabel: 'Ya, Hapus Draft',
                tone: 'danger' as const,
              }
            : confirmAction.type === 'APPROVE_QUOTATION'
            ? {
                title: 'Konfirmasi Persetujuan Penawaran',
                subtitle: 'Penawaran akan berstatus Disetujui dan siap dikonversi ke SO.',
                message: `Setujui penawaran "${confirmAction.quotation.quotationNumber}" untuk pelanggan ${confirmAction.quotation.companyName || confirmAction.quotation.customerName}?`,
                confirmLabel: 'Ya, Setujui Penawaran',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'CONVERT_TO_SO'
            ? {
                title: 'Konversi Penawaran ke Pesanan Penjualan (SO)',
                subtitle: 'Pesanan Penjualan baru akan dibuat dari dokumen penawaran ini.',
                message: `Konversi penawaran "${confirmAction.quotation.quotationNumber}" menjadi Pesanan Penjualan (Reserve / SO)?`,
                confirmLabel: 'Ya, Konversi ke SO',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'SO_READY_TO_SHIP'
            ? {
                title: 'Tandai Pesanan Siap Kirim',
                subtitle: 'Status pesanan akan diperbarui pada alur pemenuhan.',
                message: `Tandai Pesanan Penjualan "${confirmAction.so.code}" sebagai Siap Kirim?`,
                confirmLabel: 'Ya, Tandai Siap Kirim',
                tone: 'warning' as const,
              }
            : confirmAction.type === 'SO_COMPLETED'
            ? {
                title: 'Selesaikan Pesanan Penjualan',
                subtitle: 'Pesanan akan ditandai telah selesai diproses.',
                message: `Konfirmasi selesaikan Pesanan Penjualan "${confirmAction.so.code}"?`,
                confirmLabel: 'Ya, Selesaikan Pesanan',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'SHIPMENT_DISPATCHED'
            ? {
                title: 'Berangkatkan Pengiriman',
                subtitle: 'Status surat jalan akan berubah menjadi Dalam Pengiriman.',
                message: `Konfirmasi keberangkatan armada untuk Surat Jalan "${confirmAction.shipment.code}"?`,
                confirmLabel: 'Ya, Berangkatkan',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'SHIPMENT_DELIVERED'
            ? {
                title: 'Konfirmasi Pengiriman Terkirim',
                subtitle: 'Surat jalan akan ditandai selesai diterima oleh klien.',
                message: `Tandai Surat Jalan "${confirmAction.shipment.code}" sudah terkirim & diterima?`,
                confirmLabel: 'Ya, Tandai Terkirim',
                tone: 'primary' as const,
              }
            : {
                title: 'Konversi Faktur ke Jadwal Operasional',
                subtitle: 'Jadwal acara akan dibuat otomatis di Kalender & Operasional.',
                message: `Buat jadwal operasional event otomatis dari Faktur "${confirmAction.invoice.code}" (${confirmAction.invoice.companyName || confirmAction.invoice.clientName})?`,
                confirmLabel: 'Ya, Buat Jadwal',
                tone: 'primary' as const,
              };

        return (
          <ConfirmDialog
            open={true}
            title={metaDialog.title}
            subtitle={metaDialog.subtitle}
            message={metaDialog.message}
            confirmLabel={metaDialog.confirmLabel}
            cancelLabel="Batal"
            tone={metaDialog.tone}
            loading={confirmLoading}
            onConfirm={executeConfirmedAction}
            onClose={() => setConfirmAction(null)}
          />
        );
      })()}
    </div>
  );
}
