import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  PackageCheck,
  Plus,
  Printer,
  Search,
  Trash2,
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
import { formatIDR } from '../../utils/quotationCalculator';
import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';
import {
  BILL_STATUS_META,
  GR_STATUS_META,
  PO_STATUS_META,
  PR_PRIORITY_META,
  PR_STATUS_META,
  SUPPLIER_PAYMENT_STATUS_META,
  type CashBankAccountOption,
  type EmployeeOption,
  type GoodsReceiptRecord,
  type GoodsReceiptStatus,
  type ProductOption,
  type PurchaseOrderRecord,
  type PurchaseOrderStatus,
  type PurchaseRequisitionRecord,
  type PurchaseRequisitionStatus,
  type PurchasingConfig,
  type SupplierOption,
  type SupplierPaymentRecord,
  type SupplierPaymentStatus,
  type UnitOption,
  type VendorBillRecord,
  type VendorBillStatus,
  type WarehouseOption,
} from './types/purchasing.types';
import { PurchaseRequisitionCreatePage } from './components/PurchaseRequisitionCreatePage';
import { PurchaseOrderCreatePage } from './components/PurchaseOrderCreatePage';
import { GoodsReceiptCreatePage } from './components/GoodsReceiptCreatePage';
import { VendorBillCreatePage } from './components/VendorBillCreatePage';
import { SupplierPaymentCreatePage } from './components/SupplierPaymentCreatePage';
import {
  PurchasingPrintModal,
  type PrintablePurchasingDoc,
} from './components/PurchasingPrintModal';

interface PurchasingPageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onNavigate?: (pageId: string) => void;
}

export function PurchasingPage({
  pageId,
  tenantId,
  businessId,
  userRole,
  permissions,
  onNavigate,
}: PurchasingPageProps) {
  const prCrud = getMenuCrudPermissions(permissions, userRole, 'purch-permintaan');
  const poCrud = getMenuCrudPermissions(permissions, userRole, 'purch-pesanan');
  const grCrud = getMenuCrudPermissions(permissions, userRole, 'purch-penerimaan');
  const billCrud = getMenuCrudPermissions(permissions, userRole, 'purch-tagihan');
  const paymentCrud = getMenuCrudPermissions(permissions, userRole, 'fin-pembayaran-hutang');
  const activeCreateAllowed =
    pageId === 'purch-permintaan'
      ? prCrud.canCreate
      : pageId === 'purch-pesanan'
      ? poCrud.canCreate
      : pageId === 'purch-penerimaan'
      ? grCrud.canCreate
      : billCrud.canCreate;

  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [config, setConfig] = useState<PurchasingConfig | null>(null);
  const [requisitions, setRequisitions] = useState<PurchaseRequisitionRecord[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([]);
  const [receipts, setReceipts] = useState<GoodsReceiptRecord[]>([]);
  const [bills, setBills] = useState<VendorBillRecord[]>([]);
  const [payments, setPayments] = useState<SupplierPaymentRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  // Master data
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [units, setUnits] = useState<UnitOption[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountOption[]>([]);

  // Full-page form states
  const [isPrFormOpen, setIsPrFormOpen] = useState(false);
  const [editingPr, setEditingPr] = useState<PurchaseRequisitionRecord | null>(null);

  const [isPoFormOpen, setIsPoFormOpen] = useState(false);
  const [poInitialPrId, setPoInitialPrId] = useState<string | undefined>(undefined);

  const [isGrFormOpen, setIsGrFormOpen] = useState(false);
  const [grInitialPoId, setGrInitialPoId] = useState<string | undefined>(undefined);

  const [isBillFormOpen, setIsBillFormOpen] = useState(false);
  const [billInitialGrId, setBillInitialGrId] = useState<string | undefined>(undefined);

  const [isPaymentFormOpen, setIsPaymentFormOpen] = useState(false);
  const [paymentInitialBillId, setPaymentInitialBillId] = useState<string | undefined>(undefined);

  // Modals
  const [detailPrModal, setDetailPrModal] = useState<PurchaseRequisitionRecord | null>(null);
  const [detailPoModal, setDetailPoModal] = useState<PurchaseOrderRecord | null>(null);
  const [detailGrModal, setDetailGrModal] = useState<GoodsReceiptRecord | null>(null);
  const [detailBillModal, setDetailBillModal] = useState<VendorBillRecord | null>(null);
  const [detailPaymentModal, setDetailPaymentModal] = useState<SupplierPaymentRecord | null>(null);
  const [printTarget, setPrintTarget] = useState<PrintablePurchasingDoc | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'APPROVE_PR'; pr: PurchaseRequisitionRecord }
    | { type: 'CONVERT_PR_TO_PO'; pr: PurchaseRequisitionRecord }
    | { type: 'DELETE_PR'; pr: PurchaseRequisitionRecord }
    | { type: 'PUBLISH_PO'; po: PurchaseOrderRecord }
    | { type: 'DELETE_PO'; po: PurchaseOrderRecord }
    | { type: 'RECEIVE_GR'; gr: GoodsReceiptRecord }
    | { type: 'VOID_BILL'; bill: VendorBillRecord }
    | { type: 'VOID_PAYMENT'; payment: SupplierPaymentRecord }
    | null
  >(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const scopeQuery = useMemo(
    () =>
      `tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
    [tenantId, businessId]
  );

  const loadPurchasingData = useCallback(async () => {
    setLoadingList(true);
    try {
      const [cfgRes, prRes, poRes, grRes, billRes, payRes] = await Promise.all([
        fetch(`/api/purchasing/config?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/purchasing/requisitions?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/purchasing/orders?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/purchasing/receipts?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/purchasing/bills?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/purchasing/supplier-payments?${scopeQuery}`, { headers: scopeHeaders }),
      ]);

      if (cfgRes.ok) {
        const cfgJson = await cfgRes.json();
        setConfig(cfgJson.data || null);
      }
      if (prRes.ok) {
        const prJson = await prRes.json();
        setRequisitions(Array.isArray(prJson.requisitions) ? prJson.requisitions : []);
      }
      if (poRes.ok) {
        const poJson = await poRes.json();
        setOrders(Array.isArray(poJson.orders) ? poJson.orders : []);
      }
      if (grRes.ok) {
        const grJson = await grRes.json();
        setReceipts(Array.isArray(grJson.receipts) ? grJson.receipts : []);
      }
      if (billRes.ok) {
        const billJson = await billRes.json();
        setBills(Array.isArray(billJson.bills) ? billJson.bills : []);
      }
      if (payRes.ok) {
        const payJson = await payRes.json();
        setPayments(Array.isArray(payJson.payments) ? payJson.payments : []);
      }
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoadingList(false);
    }
  }, [scopeQuery, scopeHeaders]);

  const loadMasterContext = useCallback(async () => {
    try {
      const [supRes, empRes, whRes, prodRes, unitRes, accRes] = await Promise.all([
        fetch(`/api/finance/suppliers?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/employees?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/warehouses?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/products/items?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/products/units?${scopeQuery}`, { headers: scopeHeaders }),
        fetch(`/api/finance/accounts?${scopeQuery}`, { headers: scopeHeaders }),
      ]);

      if (supRes.ok) {
        const j = await supRes.json();
        setSuppliers(Array.isArray(j.suppliers) ? j.suppliers : []);
      }
      if (empRes.ok) {
        const j = await empRes.json();
        setEmployees(Array.isArray(j.employees) ? j.employees : []);
      }
      if (whRes.ok) {
        const j = await whRes.json();
        const whList = Array.isArray(j.data?.warehouses) ? j.data.warehouses : [];
        setWarehouses(whList.filter((w: WarehouseOption) => w.status === 'ACTIVE'));
      }
      if (prodRes.ok) {
        const j = await prodRes.json();
        setProducts(Array.isArray(j.products) ? j.products : []);
      }
      if (unitRes.ok) {
        const j = await unitRes.json();
        setUnits(Array.isArray(j.units) ? j.units : []);
      }
      if (accRes.ok) {
        const j = await accRes.json();
        setAccounts(Array.isArray(j.accounts) ? j.accounts : []);
      }
    } catch {
      // Ignore transient master fetch errors
    }
  }, [scopeQuery, scopeHeaders]);

  useEffect(() => {
    loadPurchasingData();
    loadMasterContext();
  }, [loadPurchasingData, loadMasterContext]);

  // Reset filters and active sub-forms when switching sub-menu
  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setCurrentPage(1);
    setIsPrFormOpen(false);
    setEditingPr(null);
    if (pageId !== 'purch-pesanan') {
      setIsPoFormOpen(false);
      setPoInitialPrId(undefined);
    }
    if (pageId !== 'purch-penerimaan') {
      setIsGrFormOpen(false);
      setGrInitialPoId(undefined);
    }
    if (pageId !== 'purch-tagihan') {
      setIsBillFormOpen(false);
      setBillInitialGrId(undefined);
    }
  }, [pageId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, dateFrom, dateTo, pageSize]);

  // Actions
  async function handleUpdatePrStatus(pr: PurchaseRequisitionRecord, nextStatus: PurchaseRequisitionStatus) {
    try {
      const res = await fetch(`/api/purchasing/requisitions/${encodeURIComponent(pr.id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...scopeHeaders },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal memperbarui status permintaan.');
        return;
      }
      await loadPurchasingData();
      setToast(
        `Status ${pr.requisitionNumber} diperbarui menjadi ${PR_STATUS_META[nextStatus].label}.`
      );
    } catch {
      setToast('Terjadi kesalahan jaringan saat memperbarui status.');
    }
  }

  async function handleConvertPrToPo(pr: PurchaseRequisitionRecord) {
    try {
      const res = await fetch(
        `/api/purchasing/requisitions/${encodeURIComponent(pr.id)}/convert-to-po`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...scopeHeaders },
          body: JSON.stringify({}),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal mengonversi permintaan ke PO.');
        return;
      }
      await loadPurchasingData();
      setToast(
        `Permintaan ${pr.requisitionNumber} berhasil dikonversi menjadi Pesanan Pembelian (${
          json.purchaseOrder?.code || ''
        }).`
      );
    } catch {
      setToast('Terjadi kesalahan saat konversi ke PO.');
    }
  }

  async function handleDeletePr(pr: PurchaseRequisitionRecord) {
    try {
      const res = await fetch(`/api/purchasing/requisitions/${encodeURIComponent(pr.id)}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal menghapus draft permintaan.');
        return;
      }
      await loadPurchasingData();
      setToast(`Draft ${pr.requisitionNumber} berhasil dihapus.`);
    } catch {
      setToast('Terjadi kesalahan jaringan saat menghapus draft.');
    }
  }

  async function handleUpdatePoStatus(po: PurchaseOrderRecord, nextStatus: PurchaseOrderStatus) {
    try {
      const res = await fetch(`/api/purchasing/orders/${encodeURIComponent(po.id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...scopeHeaders },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal memperbarui status PO.');
        return;
      }
      await loadPurchasingData();
      setToast(`Status ${po.code} diperbarui menjadi ${PO_STATUS_META[nextStatus].label}.`);
    } catch {
      setToast('Terjadi kesalahan saat memperbarui status PO.');
    }
  }

  async function handleDeletePo(po: PurchaseOrderRecord) {
    try {
      const res = await fetch(`/api/purchasing/orders/${encodeURIComponent(po.id)}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal menghapus draft PO.');
        return;
      }
      await loadPurchasingData();
      setToast(`Draft PO ${po.code} berhasil dihapus.`);
    } catch {
      setToast('Terjadi kesalahan saat menghapus draft PO.');
    }
  }

  async function handleUpdateGrStatus(gr: GoodsReceiptRecord, nextStatus: GoodsReceiptStatus) {
    try {
      const res = await fetch(`/api/purchasing/receipts/${encodeURIComponent(gr.id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...scopeHeaders },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal memperbarui status penerimaan.');
        return;
      }
      await loadPurchasingData();
      setToast(`Status ${gr.code} diperbarui menjadi ${GR_STATUS_META[nextStatus].label}.`);
    } catch {
      setToast('Terjadi kesalahan saat memperbarui status penerimaan.');
    }
  }

  function handleStartReceiveFromPo(po: PurchaseOrderRecord) {
    setGrInitialPoId(po.id);
    setIsGrFormOpen(true);
    if (onNavigate) {
      onNavigate('purch-penerimaan');
    }
  }

  function handleStartBillFromGr(gr: GoodsReceiptRecord) {
    setBillInitialGrId(gr.id);
    setIsBillFormOpen(true);
    if (onNavigate) {
      onNavigate('purch-tagihan');
    }
  }

  function handleStartPaymentFromBill(bill: VendorBillRecord) {
    if (onNavigate) {
      onNavigate('fin-pembayaran-hutang');
    }
  }

  async function handleVoidBill(bill: VendorBillRecord) {
    try {
      const res = await fetch(`/api/purchasing/bills/${encodeURIComponent(bill.id)}/void`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...scopeHeaders },
        body: JSON.stringify({ voidReason: 'Dibatalkan dari modul Pembelian' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal membatalkan tagihan.');
        return;
      }
      await loadPurchasingData();
      setToast(`Tagihan ${bill.code} dan utang ${bill.payableCode} berhasil dibatalkan.`);
    } catch {
      setToast('Terjadi kesalahan jaringan saat membatalkan tagihan.');
    }
  }

  async function handleVoidPayment(payment: SupplierPaymentRecord) {
    try {
      const res = await fetch(
        `/api/purchasing/supplier-payments/${encodeURIComponent(payment.id)}/void`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...scopeHeaders },
          body: JSON.stringify({ voidReason: 'Dibatalkan dari modul Pembayaran Supplier' }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast(json.error || 'Gagal membatalkan pembayaran supplier.');
        return;
      }
      await Promise.all([loadPurchasingData(), loadMasterContext()]);
      setToast(
        `Pembayaran ${payment.code} dibatalkan dan saldo ${payment.accountName} dipulihkan.`
      );
    } catch {
      setToast('Terjadi kesalahan jaringan saat membatalkan pembayaran.');
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    setConfirmLoading(true);
    try {
      switch (confirmAction.type) {
        case 'APPROVE_PR':
          await handleUpdatePrStatus(confirmAction.pr, 'APPROVED');
          break;
        case 'CONVERT_PR_TO_PO':
          await handleConvertPrToPo(confirmAction.pr);
          break;
        case 'DELETE_PR':
          await handleDeletePr(confirmAction.pr);
          break;
        case 'PUBLISH_PO':
          await handleUpdatePoStatus(confirmAction.po, 'ORDERED');
          break;
        case 'DELETE_PO':
          await handleDeletePo(confirmAction.po);
          break;
        case 'RECEIVE_GR':
          await handleUpdateGrStatus(confirmAction.gr, 'RECEIVED');
          break;
        case 'VOID_BILL':
          await handleVoidBill(confirmAction.bill);
          break;
        case 'VOID_PAYMENT':
          await handleVoidPayment(confirmAction.payment);
          break;
      }
      setConfirmAction(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  // Filtering
  const filteredPrs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requisitions.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (dateFrom && item.requestDate < dateFrom) return false;
      if (dateTo && item.requestDate > dateTo) return false;
      if (!q) return true;
      return (
        item.requisitionNumber.toLowerCase().includes(q) ||
        item.purposeTitle.toLowerCase().includes(q) ||
        item.requesterName.toLowerCase().includes(q) ||
        (item.departmentName || '').toLowerCase().includes(q) ||
        (item.convertedToPoCode || '').toLowerCase().includes(q)
      );
    });
  }, [requisitions, searchQuery, statusFilter, dateFrom, dateTo]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (dateFrom && item.orderDate < dateFrom) return false;
      if (dateTo && item.orderDate > dateTo) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        (item.requisitionCode || '').toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        (item.buyerName || '').toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter, dateFrom, dateTo]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (dateFrom && item.receiptDate < dateFrom) return false;
      if (dateTo && item.receiptDate > dateTo) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.purchaseOrderCode.toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        item.warehouseName.toLowerCase().includes(q) ||
        (item.deliveryNoteNumber || '').toLowerCase().includes(q)
      );
    });
  }, [receipts, searchQuery, statusFilter, dateFrom, dateTo]);

  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bills.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (dateFrom && item.billDate < dateFrom) return false;
      if (dateTo && item.billDate > dateTo) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.payableCode.toLowerCase().includes(q) ||
        item.goodsReceiptCode.toLowerCase().includes(q) ||
        item.purchaseOrderCode.toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        (item.vendorInvoiceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [bills, searchQuery, statusFilter, dateFrom, dateTo]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (dateFrom && item.paymentDate < dateFrom) return false;
      if (dateTo && item.paymentDate > dateTo) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        (item.billCode || '').toLowerCase().includes(q) ||
        item.payableCode.toLowerCase().includes(q) ||
        (item.purchaseOrderCode || '').toLowerCase().includes(q) ||
        item.supplierName.toLowerCase().includes(q) ||
        item.accountName.toLowerCase().includes(q) ||
        (item.referenceNumber || '').toLowerCase().includes(q) ||
        (item.transactionCode || '').toLowerCase().includes(q)
      );
    });
  }, [payments, searchQuery, statusFilter, dateFrom, dateTo]);

  // Pagination helpers
  const activeFilteredCount =
    pageId === 'purch-permintaan'
      ? filteredPrs.length
      : pageId === 'purch-pesanan'
      ? filteredOrders.length
      : pageId === 'purch-penerimaan'
      ? filteredReceipts.length
      : pageId === 'purch-tagihan'
      ? filteredBills.length
      : filteredPayments.length;

  const totalPages = Math.max(1, Math.ceil(activeFilteredCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedPrs = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPrs.slice(start, start + pageSize);
  }, [filteredPrs, safePage, pageSize]);

  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, safePage, pageSize]);

  const paginatedReceipts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredReceipts.slice(start, start + pageSize);
  }, [filteredReceipts, safePage, pageSize]);

  const paginatedBills = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredBills.slice(start, start + pageSize);
  }, [filteredBills, safePage, pageSize]);

  const paginatedPayments = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPayments.slice(start, start + pageSize);
  }, [filteredPayments, safePage, pageSize]);

  // Full-page Create/Edit views
  if (pageId === 'purch-permintaan' && isPrFormOpen) {
    return (
      <>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}
        <PurchaseRequisitionCreatePage
          editingRecord={editingPr}
          employees={employees}
          suppliers={suppliers}
          warehouses={warehouses}
          products={products}
          units={units}
          tenantId={tenantId}
          businessId={businessId}
          onCancel={() => {
            setIsPrFormOpen(false);
            setEditingPr(null);
          }}
          onError={(msg) => setToast(msg)}
          onSaved={async (msg) => {
            await loadPurchasingData();
            setIsPrFormOpen(false);
            setEditingPr(null);
            setToast(msg);
          }}
        />
      </>
    );
  }

  if (pageId === 'purch-pesanan' && isPoFormOpen) {
    return (
      <>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}
        <PurchaseOrderCreatePage
          requisitions={requisitions}
          suppliers={suppliers}
          warehouses={warehouses}
          products={products}
          units={units}
          tenantId={tenantId}
          businessId={businessId}
          initialRequisitionId={poInitialPrId}
          onCancel={() => {
            setIsPoFormOpen(false);
            setPoInitialPrId(undefined);
          }}
          onError={(msg) => setToast(msg)}
          onCreated={async (msg) => {
            await loadPurchasingData();
            setIsPoFormOpen(false);
            setPoInitialPrId(undefined);
            setToast(msg);
          }}
        />
      </>
    );
  }

  if (pageId === 'purch-penerimaan' && isGrFormOpen) {
    return (
      <>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}
        <GoodsReceiptCreatePage
          orders={orders}
          warehouses={warehouses}
          tenantId={tenantId}
          businessId={businessId}
          initialOrderId={grInitialPoId}
          onCancel={() => {
            setIsGrFormOpen(false);
            setGrInitialPoId(undefined);
          }}
          onError={(msg) => setToast(msg)}
          onCreated={async (msg) => {
            await loadPurchasingData();
            setIsGrFormOpen(false);
            setGrInitialPoId(undefined);
            setToast(msg);
          }}
        />
      </>
    );
  }

  if (pageId === 'purch-tagihan' && isBillFormOpen) {
    return (
      <>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}
        <VendorBillCreatePage
          receipts={receipts}
          orders={orders}
          tenantId={tenantId}
          businessId={businessId}
          initialReceiptId={billInitialGrId}
          onCancel={() => {
            setIsBillFormOpen(false);
            setBillInitialGrId(undefined);
          }}
          onError={(msg) => setToast(msg)}
          onCreated={async (msg) => {
            await loadPurchasingData();
            setIsBillFormOpen(false);
            setBillInitialGrId(undefined);
            setToast(msg);
          }}
        />
      </>
    );
  }

  const breadcrumbLabel =
    pageId === 'purch-permintaan'
      ? 'Permintaan Pembelian'
      : pageId === 'purch-pesanan'
      ? 'Pesanan Pembelian'
      : pageId === 'purch-penerimaan'
      ? 'Penerimaan'
      : 'Tagihan';

  const dateLabel =
    pageId === 'purch-permintaan'
      ? 'Rentang Tgl Permintaan'
      : pageId === 'purch-pesanan'
      ? 'Rentang Tgl Pesanan'
      : pageId === 'purch-penerimaan'
      ? 'Rentang Tgl Terima'
      : 'Rentang Tgl Tagihan';

  const searchPlaceholder =
    pageId === 'purch-permintaan'
      ? 'Cari no permintaan (PR...), keperluan, nama pemohon, atau ref PO...'
      : pageId === 'purch-pesanan'
      ? 'Cari no PO, ref PR, nama supplier, atau PIC pembelian...'
      : pageId === 'purch-penerimaan'
      ? 'Cari no penerimaan (GR...), ref PO, supplier, gudang, atau surat jalan...'
      : 'Cari no tagihan (BILL...), no utang (UTG...), ref GR/PO, supplier, atau faktur supplier...';

  const createBtnLabel =
    pageId === 'purch-permintaan'
      ? 'Buat Permintaan Pembelian'
      : pageId === 'purch-pesanan'
      ? 'Buat Pesanan Pembelian'
      : pageId === 'purch-penerimaan'
      ? 'Buat Penerimaan Barang'
      : 'Buat Tagihan Pembelian';

  const canApprove = config?.permissions?.canApprove ?? false;
  const isPrintOpen = Boolean(printTarget);

  return (
    <div className="space-y-4">
      <div className={isPrintOpen ? 'no-print space-y-4' : 'space-y-4'}>
        {toast && <ToastBanner message={toast} onClose={() => setToast(null)} />}

        <PageHeader breadcrumbs={['Pembelian (Purchasing)', breadcrumbLabel]} />

        {/* Filter Card (konsep Penjualan) */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
          {/* Baris 1: Rentang Tanggal */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
              <Calendar className="w-4 h-4 text-slate-400" />
              <span>{dateLabel}</span>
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
                placeholder={searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <SelectInput
                className="w-full sm:w-48"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">Semua Status</option>
                {pageId === 'purch-permintaan' &&
                  (Object.keys(PR_STATUS_META) as PurchaseRequisitionStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {PR_STATUS_META[st].label}
                    </option>
                  ))}
                {pageId === 'purch-pesanan' &&
                  (Object.keys(PO_STATUS_META) as PurchaseOrderStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {PO_STATUS_META[st].label}
                    </option>
                  ))}
                {pageId === 'purch-penerimaan' &&
                  (Object.keys(GR_STATUS_META) as GoodsReceiptStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {GR_STATUS_META[st].label}
                    </option>
                  ))}
                {pageId === 'purch-tagihan' &&
                  (Object.keys(BILL_STATUS_META) as VendorBillStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {BILL_STATUS_META[st].label}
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

        {/* Standalone Tombol Buat (kiri, di antara Filter Card & Tabel) */}
        {activeCreateAllowed && (
          <div className="flex items-center justify-start">
            <Button
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => {
                if (pageId === 'purch-permintaan') {
                  setEditingPr(null);
                  setIsPrFormOpen(true);
                } else if (pageId === 'purch-pesanan') {
                  setPoInitialPrId(undefined);
                  setIsPoFormOpen(true);
                } else if (pageId === 'purch-penerimaan') {
                  setGrInitialPoId(undefined);
                  setIsGrFormOpen(true);
                } else {
                  setBillInitialGrId(undefined);
                  setIsBillFormOpen(true);
                }
              }}
            >
              {createBtnLabel}
            </Button>
          </div>
        )}

        {/* Table Card */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            {pageId === 'purch-permintaan' ? (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO PERMINTAAN</th>
                    <th className="px-4 py-3">TANGGAL</th>
                    <th className="px-4 py-3">PEMOHON</th>
                    <th className="px-4 py-3">NO PO</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar permintaan pembelian...
                      </td>
                    </tr>
                  ) : paginatedPrs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        Belum ada data permintaan pembelian yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedPrs.map((pr, idx) => {
                      const stMeta = PR_STATUS_META[pr.status] || PR_STATUS_META.DRAFT;
                      const rowNum = (safePage - 1) * pageSize + idx + 1;
                      const canConvert =
                        !pr.convertedToPoCode &&
                        pr.status !== 'REJECTED' &&
                        pr.status !== 'CANCELLED';

                      return (
                        <tr key={pr.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-slate-500">{rowNum}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {pr.requisitionNumber}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                            {pr.requestDate}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                            {pr.requesterName}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {pr.convertedToPoCode ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                                {pr.convertedToPoCode}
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
                              <button
                                type="button"
                                onClick={() => setDetailPrModal(pr)}
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                title="Lihat Detail Permintaan"
                                aria-label="Lihat Detail Permintaan"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {prCrud.canUpdate && !pr.convertedToPoCode && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPr(pr);
                                    setIsPrFormOpen(true);
                                  }}
                                  className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                  title="Edit Permintaan"
                                  aria-label="Edit Permintaan"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPrintTarget({ type: 'PR', doc: pr })}
                                className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A]"
                                title="Pratinjau / Cetak PR"
                                aria-label="Pratinjau / Cetak PR"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {prCrud.canUpdate && pr.status === 'WAITING_APPROVAL' && canApprove && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'APPROVE_PR', pr })}
                                  className="p-1.5 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100"
                                  title="Setujui Permintaan"
                                  aria-label="Setujui Permintaan"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {poCrud.canCreate && canConvert && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'CONVERT_PR_TO_PO', pr })}
                                  className="p-1.5 bg-sky-50 text-[#0D5C7A] rounded hover:bg-sky-100"
                                  title="Konversi menjadi Pesanan Pembelian (PO)"
                                  aria-label="Konversi menjadi Pesanan Pembelian (PO)"
                                >
                                  <FileCheck2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {prCrud.canDelete && pr.status === 'DRAFT' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'DELETE_PR', pr })}
                                  className="p-1.5 hover:bg-red-50 rounded text-red-600"
                                  title="Hapus Draft"
                                  aria-label="Hapus Draft"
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
            ) : pageId === 'purch-pesanan' ? (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO PO</th>
                    <th className="px-4 py-3">NO PERMINTAAN</th>
                    <th className="px-4 py-3">TANGGAL</th>
                    <th className="px-4 py-3">SUPLIER</th>
                    <th className="px-4 py-3">NO PENERIMAAN</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar pesanan pembelian...
                      </td>
                    </tr>
                  ) : paginatedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Belum ada pesanan pembelian yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedOrders.map((po, idx) => {
                      const stMeta = PO_STATUS_META[po.status] || PO_STATUS_META.ORDERED;
                      const rowNum = (safePage - 1) * pageSize + idx + 1;
                      const canReceive =
                        po.status === 'ORDERED' || po.status === 'PARTIAL_RECEIVED';
                      const receiptRef =
                        Array.isArray(po.receiptCodes) && po.receiptCodes.length > 0
                          ? po.receiptCodes.join(', ')
                          : po.receiptCode || '';

                      return (
                        <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-slate-500">{rowNum}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {po.code}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {po.requisitionCode || '-'}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                            {po.orderDate}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                            {po.supplierName}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {receiptRef ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                                {receiptRef}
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
                              <button
                                type="button"
                                onClick={() => setDetailPoModal(po)}
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                title="Lihat Detail PO"
                                aria-label="Lihat Detail PO"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintTarget({ type: 'PO', doc: po })}
                                className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A]"
                                title="Pratinjau / Cetak PO"
                                aria-label="Pratinjau / Cetak PO"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {po.status === 'DRAFT' && (
                                <>
                                  {poCrud.canUpdate && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAction({ type: 'PUBLISH_PO', po })}
                                      className="p-1.5 bg-sky-50 text-[#0D5C7A] rounded hover:bg-sky-100"
                                      title="Terbitkan PO ke Supplier"
                                      aria-label="Terbitkan PO ke Supplier"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {poCrud.canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAction({ type: 'DELETE_PO', po })}
                                      className="p-1.5 hover:bg-red-50 rounded text-red-600"
                                      title="Hapus Draft PO"
                                      aria-label="Hapus Draft PO"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                              {grCrud.canCreate && canReceive && (
                                <button
                                  type="button"
                                  onClick={() => handleStartReceiveFromPo(po)}
                                  className="p-1.5 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100"
                                  title="Proses Penerimaan Barang di Gudang"
                                  aria-label="Proses Penerimaan Barang di Gudang"
                                >
                                  <PackageCheck className="w-3.5 h-3.5" />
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
            ) : pageId === 'purch-penerimaan' ? (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO PENERIMAAN</th>
                    <th className="px-4 py-3">NO PO</th>
                    <th className="px-4 py-3">TANGGAL</th>
                    <th className="px-4 py-3">SUPLIER</th>
                    <th className="px-4 py-3">NO TAGIHAN</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar penerimaan barang...
                      </td>
                    </tr>
                  ) : paginatedReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Belum ada dokumen penerimaan barang yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedReceipts.map((gr, idx) => {
                      const stMeta = GR_STATUS_META[gr.status] || GR_STATUS_META.INSPECTING;
                      const rowNum = (safePage - 1) * pageSize + idx + 1;

                      return (
                        <tr key={gr.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-slate-500">{rowNum}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {gr.code}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                            {gr.purchaseOrderCode}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {gr.receiptDate}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                            {gr.supplierName}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {gr.billedCode ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                                {gr.billedCode}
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
                              <button
                                type="button"
                                onClick={() => setDetailGrModal(gr)}
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                title="Lihat Detail Penerimaan"
                                aria-label="Lihat Detail Penerimaan"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintTarget({ type: 'GR', doc: gr })}
                                className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A]"
                                title="Pratinjau / Cetak Bukti Penerimaan"
                                aria-label="Pratinjau / Cetak Bukti Penerimaan"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {grCrud.canUpdate && gr.status === 'INSPECTING' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'RECEIVE_GR', gr })}
                                  className="p-1.5 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100"
                                  title="Konfirmasi Barang Diterima di Gudang"
                                  aria-label="Konfirmasi Barang Diterima di Gudang"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {billCrud.canCreate && gr.status === 'RECEIVED' && !gr.billedCode && (
                                <button
                                  type="button"
                                  onClick={() => handleStartBillFromGr(gr)}
                                  className="p-1.5 bg-sky-50 text-[#0D5C7A] rounded hover:bg-sky-100"
                                  title="Buat Tagihan Supplier & Catat Otomatis ke Utang"
                                  aria-label="Buat Tagihan Supplier & Catat Otomatis ke Utang"
                                >
                                  <FileText className="w-3.5 h-3.5" />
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
            ) : pageId === 'purch-tagihan' ? (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO TAGIHAN</th>
                    <th className="px-4 py-3">NO PENERIMAAN</th>
                    <th className="px-4 py-3">NO UTANG</th>
                    <th className="px-4 py-3">TANGGAL</th>
                    <th className="px-4 py-3">SUPPLIER</th>
                    <th className="px-4 py-3 text-right">TOTAL</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar tagihan pembelian...
                      </td>
                    </tr>
                  ) : paginatedBills.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Belum ada dokumen tagihan pembelian yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedBills.map((bill, idx) => {
                      const stMeta = BILL_STATUS_META[bill.status] || BILL_STATUS_META.UNPAID;
                      const rowNum = (safePage - 1) * pageSize + idx + 1;
                      const remaining =
                        bill.remainingAmount !== undefined
                          ? bill.remainingAmount
                          : Math.max(0, bill.grandTotal - bill.paidAmount);
                      const canPay =
                        (bill.status === 'UNPAID' || bill.status === 'PARTIAL') && remaining > 0;
                      const canVoid = bill.status === 'UNPAID' && bill.paidAmount === 0;

                      return (
                        <tr key={bill.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-slate-500">{rowNum}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {bill.code}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                            {bill.goodsReceiptCode}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                              {bill.payableCode}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                            {bill.billDate}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                            {bill.supplierName}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {formatIDR(bill.grandTotal)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailBillModal(bill)}
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                title="Lihat Detail Tagihan"
                                aria-label="Lihat Detail Tagihan"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintTarget({ type: 'BILL', doc: bill })}
                                className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A]"
                                title="Pratinjau / Cetak Tagihan"
                                aria-label="Pratinjau / Cetak Tagihan"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {(paymentCrud.canCreate || billCrud.canCreate) && canPay && (
                                <button
                                  type="button"
                                  onClick={() => handleStartPaymentFromBill(bill)}
                                  className="p-1.5 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100"
                                  title="Bayar Tagihan Supplier"
                                  aria-label="Bayar Tagihan Supplier"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {billCrud.canDelete && canVoid && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'VOID_BILL', bill })}
                                  className="p-1.5 hover:bg-red-50 rounded text-red-600"
                                  title="Batalkan (Void) Tagihan & Utang"
                                  aria-label="Batalkan (Void) Tagihan & Utang"
                                >
                                  <Ban className="w-3.5 h-3.5" />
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
            ) : (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO PEMBAYARAN</th>
                    <th className="px-4 py-3">REF TAGIHAN / UTANG</th>
                    <th className="px-4 py-3">TGL BAYAR</th>
                    <th className="px-4 py-3">SUPPLIER</th>
                    <th className="px-4 py-3">AKUN KAS / BANK</th>
                    <th className="px-4 py-3 text-right">NOMINAL BAYAR</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingList ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar pembayaran supplier...
                      </td>
                    </tr>
                  ) : paginatedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Belum ada data pembayaran supplier yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedPayments.map((payment, idx) => {
                      const stMeta =
                        SUPPLIER_PAYMENT_STATUS_META[payment.status] ||
                        SUPPLIER_PAYMENT_STATUS_META.POSTED;
                      const rowNum = (safePage - 1) * pageSize + idx + 1;

                      return (
                        <tr key={payment.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-slate-500">{rowNum}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0D5C7A] whitespace-nowrap">
                            {payment.code}
                          </td>
                          <td className="px-4 py-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                            {payment.billCode || payment.payableCode}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {payment.paymentDate}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                            {payment.supplierName}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                            {payment.accountName}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {formatIDR(payment.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailPaymentModal(payment)}
                                className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                                title="Lihat Detail Pembayaran"
                                aria-label="Lihat Detail Pembayaran"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintTarget({ type: 'PAYMENT', doc: payment })}
                                className="p-1.5 rounded hover:bg-sky-50 text-[#0D5C7A]"
                                title="Pratinjau / Cetak Bukti Pembayaran"
                                aria-label="Pratinjau / Cetak Bukti Pembayaran"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {(paymentCrud.canDelete || billCrud.canDelete) && payment.status === 'POSTED' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: 'VOID_PAYMENT', payment })}
                                  className="p-1.5 hover:bg-red-50 rounded text-red-600"
                                  title="Batalkan (Void) Pembayaran & Pulihkan Saldo"
                                  aria-label="Batalkan (Void) Pembayaran & Pulihkan Saldo"
                                >
                                  <Ban className="w-3.5 h-3.5" />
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
            )}
          </div>

          {/* Footer Ringkasan & Pagination */}
          <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              {activeFilteredCount === 0 ? (
                'Menampilkan 0 data'
              ) : (
                <>
                  Menampilkan{' '}
                  <strong className="text-slate-800">
                    {(safePage - 1) * pageSize + 1} -{' '}
                    {Math.min(safePage * pageSize, activeFilteredCount)}
                  </strong>{' '}
                  dari <strong className="text-slate-800">{activeFilteredCount}</strong> data
                </>
              )}
            </span>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Halaman Sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-mono text-slate-700">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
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

      {/* Modal Detail Permintaan Pembelian */}
      <Modal
        open={Boolean(detailPrModal)}
        onClose={() => setDetailPrModal(null)}
        title={
          detailPrModal
            ? `Detail Permintaan Pembelian — ${detailPrModal.requisitionNumber}`
            : ''
        }
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button variant="outline" onClick={() => setDetailPrModal(null)}>
              Tutup
            </Button>
            {detailPrModal && (
              <Button
                variant="primary"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => {
                  const pr = detailPrModal;
                  setDetailPrModal(null);
                  setPrintTarget({ type: 'PR', doc: pr });
                }}
              >
                Cetak PR
              </Button>
            )}
          </div>
        }
      >
        {detailPrModal && (() => {
          const stMeta = PR_STATUS_META[detailPrModal.status] || PR_STATUS_META.DRAFT;
          const priMeta = PR_PRIORITY_META[detailPrModal.priority] || PR_PRIORITY_META.NORMAL;
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">
                    Pemohon &amp; Departemen
                  </p>
                  <p className="font-semibold text-slate-900">{detailPrModal.requesterName}</p>
                  <p className="text-slate-500">{detailPrModal.departmentName || '-'}</p>
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                    <StatusBadge label={`Prioritas: ${priMeta.label}`} tone={priMeta.tone} />
                  </div>
                </div>
                <div className="sm:text-right space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">
                    Jadwal, Gudang &amp; Referensi
                  </p>
                  <p className="font-mono text-slate-800">
                    Tgl PR: {detailPrModal.requestDate} • Perlu: {detailPrModal.neededDate}
                  </p>
                  <p className="text-slate-600">
                    Gudang: <span className="font-medium">{detailPrModal.warehouseName || '-'}</span>
                  </p>
                  {detailPrModal.suggestedSupplierName && (
                    <p className="text-slate-500">
                      Saran Supplier: {detailPrModal.suggestedSupplierName}
                    </p>
                  )}
                  {detailPrModal.convertedToPoCode && (
                    <p className="font-mono text-emerald-700 font-semibold">
                      No PO: {detailPrModal.convertedToPoCode}
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
                <p className="text-slate-400 text-[10px] uppercase font-bold">Keperluan</p>
                <p className="font-medium text-slate-900">{detailPrModal.purposeTitle || '-'}</p>
                {detailPrModal.notes && (
                  <p className="text-slate-500 pt-1">Catatan: {detailPrModal.notes}</p>
                )}
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Produk / Item</th>
                      <th className="px-3 py-2 text-center">Qty</th>
                      <th className="px-3 py-2 text-right">Est. Harga</th>
                      <th className="px-3 py-2 text-right">Est. Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailPrModal.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2">
                          <span className="font-medium text-slate-900 block">{it.itemName}</span>
                          {it.description && (
                            <span className="text-[11px] text-slate-500">{it.description}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {formatIDR(it.estimatedUnitPrice)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold">
                          {formatIDR(it.estimatedSubtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <div className="w-64 flex justify-between font-bold text-slate-900 text-sm pt-2 border-t border-slate-200">
                  <span>Estimasi Total:</span>
                  <span className="font-mono text-[#0D5C7A]">
                    {formatIDR(detailPrModal.estimatedTotal)}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Detail Pesanan Pembelian */}
      <Modal
        open={Boolean(detailPoModal)}
        onClose={() => setDetailPoModal(null)}
        title={detailPoModal ? `Detail Pesanan Pembelian — ${detailPoModal.code}` : ''}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button variant="outline" onClick={() => setDetailPoModal(null)}>
              Tutup
            </Button>
            {detailPoModal && (
              <Button
                variant="primary"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => {
                  const po = detailPoModal;
                  setDetailPoModal(null);
                  setPrintTarget({ type: 'PO', doc: po });
                }}
              >
                Cetak PO
              </Button>
            )}
          </div>
        }
      >
        {detailPoModal && (() => {
          const stMeta = PO_STATUS_META[detailPoModal.status] || PO_STATUS_META.ORDERED;
          const receiptRef =
            Array.isArray(detailPoModal.receiptCodes) && detailPoModal.receiptCodes.length > 0
              ? detailPoModal.receiptCodes.join(', ')
              : detailPoModal.receiptCode || '-';
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">Supplier &amp; PIC</p>
                  <p className="font-semibold text-slate-900">{detailPoModal.supplierName}</p>
                  <p className="text-slate-500">
                    Telp: {detailPoModal.supplierPhone || '-'} • PIC: {detailPoModal.buyerName || '-'}
                  </p>
                  <p className="text-slate-500">
                    Termin: {detailPoModal.paymentTerms || '-'}
                  </p>
                  <div className="pt-0.5">
                    <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                  </div>
                </div>
                <div className="sm:text-right space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">
                    Jadwal, Gudang &amp; Referensi
                  </p>
                  <p className="font-mono text-slate-800">
                    Order: {detailPoModal.orderDate} • ETA: {detailPoModal.expectedDeliveryDate}
                  </p>
                  <p className="text-slate-600">
                    Gudang: <span className="font-medium">{detailPoModal.warehouseName || '-'}</span>
                  </p>
                  <p className="font-mono text-slate-500">
                    Ref PR: {detailPoModal.requisitionCode || '-'} • GR: {receiptRef}
                  </p>
                </div>
              </div>

              {detailPoModal.notes && (
                <div className="bg-white border border-slate-200 rounded-lg p-3 text-slate-600">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                    Catatan
                  </span>
                  {detailPoModal.notes}
                </div>
              )}

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Produk / Item</th>
                      <th className="px-3 py-2 text-center">Qty PO</th>
                      <th className="px-3 py-2 text-center">Diterima</th>
                      <th className="px-3 py-2 text-right">Harga</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailPoModal.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">{it.itemName}</td>
                        <td className="px-3 py-2 text-center font-mono">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-emerald-700 font-semibold">
                          {it.receivedQty || 0} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{formatIDR(it.unitPrice)}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold">
                          {formatIDR(it.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <div className="w-64 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-mono">{formatIDR(detailPoModal.subtotal)}</span>
                  </div>
                  {detailPoModal.discountAmount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Diskon:</span>
                      <span className="font-mono">-{formatIDR(detailPoModal.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>PPN ({detailPoModal.taxRate}%):</span>
                    <span className="font-mono">{formatIDR(detailPoModal.taxAmount)}</span>
                  </div>
                  {detailPoModal.shippingCost > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Ongkos Kirim:</span>
                      <span className="font-mono">{formatIDR(detailPoModal.shippingCost)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-slate-900 text-sm pt-1 border-t border-slate-200">
                    <span>Grand Total:</span>
                    <span className="font-mono text-[#0D5C7A]">
                      {formatIDR(detailPoModal.grandTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Detail Penerimaan Barang */}
      <Modal
        open={Boolean(detailGrModal)}
        onClose={() => setDetailGrModal(null)}
        title={detailGrModal ? `Detail Penerimaan Barang — ${detailGrModal.code}` : ''}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button variant="outline" onClick={() => setDetailGrModal(null)}>
              Tutup
            </Button>
            {detailGrModal && (
              <Button
                variant="primary"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => {
                  const gr = detailGrModal;
                  setDetailGrModal(null);
                  setPrintTarget({ type: 'GR', doc: gr });
                }}
              >
                Cetak Bukti Penerimaan
              </Button>
            )}
          </div>
        }
      >
        {detailGrModal && (() => {
          const stMeta = GR_STATUS_META[detailGrModal.status] || GR_STATUS_META.INSPECTING;
          const totalReceivedQty = detailGrModal.items.reduce(
            (acc, it) => acc + (Number(it.receivedNowQty) || 0),
            0
          );
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">
                    Supplier &amp; Pengiriman
                  </p>
                  <p className="font-semibold text-slate-900">{detailGrModal.supplierName}</p>
                  <p className="text-slate-500">
                    Surat Jalan: <span className="font-mono">{detailGrModal.deliveryNoteNumber || '-'}</span>
                  </p>
                  <p className="text-slate-500">
                    Kurir: {detailGrModal.courierName || '-'} • Penerima: {detailGrModal.receiverName || '-'}
                  </p>
                  <div className="pt-0.5">
                    <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                  </div>
                </div>
                <div className="sm:text-right space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">
                    Gudang &amp; Referensi
                  </p>
                  <p className="font-mono text-slate-800">
                    Tgl Terima: {detailGrModal.receiptDate}
                  </p>
                  <p className="text-slate-600">
                    Gudang: <span className="font-medium">{detailGrModal.warehouseName || '-'}</span>
                  </p>
                  <p className="font-mono text-slate-500">
                    No PO: {detailGrModal.purchaseOrderCode}
                  </p>
                  <p className="font-mono text-emerald-700 font-semibold">
                    No Tagihan: {detailGrModal.billedCode || '-'}
                  </p>
                </div>
              </div>

              {detailGrModal.notes && (
                <div className="bg-white border border-slate-200 rounded-lg p-3 text-slate-600">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                    Catatan Penerimaan
                  </span>
                  {detailGrModal.notes}
                </div>
              )}

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Produk / Item</th>
                      <th className="px-3 py-2 text-center">Qty PO</th>
                      <th className="px-3 py-2 text-center">Sblmnya</th>
                      <th className="px-3 py-2 text-center">Diterima Skrg</th>
                      <th className="px-3 py-2 text-center">Kondisi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailGrModal.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2">
                          <span className="font-medium text-slate-900 block">{it.itemName}</span>
                          {it.notes && (
                            <span className="text-[11px] text-slate-500">{it.notes}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {it.orderedQty} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-slate-500">
                          {it.previouslyReceivedQty} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-center font-mono font-semibold text-emerald-700">
                          {it.receivedNowQty} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                              it.condition === 'BAIK'
                                ? 'bg-emerald-50 text-emerald-700'
                                : it.condition === 'KURANG'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {it.condition}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end text-xs text-slate-600">
                <span>
                  Total Diterima:{' '}
                  <strong className="font-mono text-slate-900">
                    {detailGrModal.items.length} baris ({totalReceivedQty} unit)
                  </strong>
                </span>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Detail Tagihan Pembelian */}
      <Modal
        open={Boolean(detailBillModal)}
        onClose={() => setDetailBillModal(null)}
        title={detailBillModal ? `Detail Tagihan — ${detailBillModal.code}` : ''}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button variant="outline" onClick={() => setDetailBillModal(null)}>
              Tutup
            </Button>
            {detailBillModal && (
              <div className="flex items-center gap-2">
                {(paymentCrud.canCreate || billCrud.canCreate) &&
                  (detailBillModal.status === 'UNPAID' ||
                    detailBillModal.status === 'PARTIAL') &&
                  Math.max(0, detailBillModal.grandTotal - detailBillModal.paidAmount) > 0 && (
                    <Button
                      variant="outline"
                      leftIcon={<CreditCard className="w-4 h-4" />}
                      onClick={() => {
                        const targetBill = detailBillModal;
                        setDetailBillModal(null);
                        handleStartPaymentFromBill(targetBill);
                      }}
                    >
                      Bayar Tagihan
                    </Button>
                  )}
                <Button
                  variant="primary"
                  leftIcon={<Printer className="w-4 h-4" />}
                  onClick={() => {
                    const targetBill = detailBillModal;
                    setDetailBillModal(null);
                    setPrintTarget({ type: 'BILL', doc: targetBill });
                  }}
                >
                  Cetak Tagihan
                </Button>
              </div>
            )}
          </div>
        }
      >
        {detailBillModal && (() => {
          const stMeta = BILL_STATUS_META[detailBillModal.status] || BILL_STATUS_META.UNPAID;
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">Supplier</p>
                  <p className="font-semibold text-slate-900">{detailBillModal.supplierName}</p>
                  <p className="font-mono text-slate-500">
                    Inv Supplier: {detailBillModal.vendorInvoiceNumber || '-'}
                  </p>
                  <p className="text-slate-500">
                    Kategori: {detailBillModal.category || 'Pembelian Supplier'}
                  </p>
                  <div className="pt-0.5">
                    <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                  </div>
                </div>
                <div className="sm:text-right space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">
                    Tanggal &amp; Referensi
                  </p>
                  <p className="font-mono text-slate-800">
                    Tgl: {detailBillModal.billDate} • JT: {detailBillModal.dueDate}
                  </p>
                  <p className="font-mono text-slate-600">
                    GR: {detailBillModal.goodsReceiptCode} • PO: {detailBillModal.purchaseOrderCode}
                  </p>
                  <p className="font-mono text-emerald-700 font-semibold">
                    Utang Otomatis: {detailBillModal.payableCode}
                  </p>
                </div>
              </div>

              {detailBillModal.notes && (
                <div className="bg-white border border-slate-200 rounded-lg p-3 text-slate-600">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                    Catatan
                  </span>
                  {detailBillModal.notes}
                </div>
              )}

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Produk / Item</th>
                      <th className="px-3 py-2 text-center">Qty</th>
                      <th className="px-3 py-2 text-right">Harga Satuan</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailBillModal.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">{it.itemName}</td>
                        <td className="px-3 py-2 text-center font-mono">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{formatIDR(it.unitPrice)}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold">
                          {formatIDR(it.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <div className="w-72 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-mono">{formatIDR(detailBillModal.subtotal)}</span>
                  </div>
                  {detailBillModal.discountAmount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Diskon:</span>
                      <span className="font-mono">-{formatIDR(detailBillModal.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>PPN ({detailBillModal.taxRate}%):</span>
                    <span className="font-mono">{formatIDR(detailBillModal.taxAmount)}</span>
                  </div>
                  {detailBillModal.shippingCost > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Ongkos Kirim:</span>
                      <span className="font-mono">{formatIDR(detailBillModal.shippingCost)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-slate-900 text-sm pt-1 border-t border-slate-200">
                    <span>Total Tagihan:</span>
                    <span className="font-mono text-[#0D5C7A]">
                      {formatIDR(detailBillModal.grandTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Sudah Dibayar:</span>
                    <span className="font-mono">{formatIDR(detailBillModal.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between text-amber-700 font-semibold">
                    <span>Sisa Utang:</span>
                    <span className="font-mono">
                      {formatIDR(
                        detailBillModal.remainingAmount !== undefined
                          ? detailBillModal.remainingAmount
                          : Math.max(0, detailBillModal.grandTotal - detailBillModal.paidAmount)
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Detail Pembayaran Supplier */}
      <Modal
        open={Boolean(detailPaymentModal)}
        onClose={() => setDetailPaymentModal(null)}
        title={
          detailPaymentModal ? `Detail Pembayaran Supplier — ${detailPaymentModal.code}` : ''
        }
        maxWidth="max-w-xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button variant="outline" onClick={() => setDetailPaymentModal(null)}>
              Tutup
            </Button>
            {detailPaymentModal && (
              <Button
                variant="primary"
                leftIcon={<Printer className="w-4 h-4" />}
                onClick={() => {
                  const payment = detailPaymentModal;
                  setDetailPaymentModal(null);
                  setPrintTarget({ type: 'PAYMENT', doc: payment });
                }}
              >
                Cetak Bukti Pembayaran
              </Button>
            )}
          </div>
        }
      >
        {detailPaymentModal && (() => {
          const stMeta =
            SUPPLIER_PAYMENT_STATUS_META[detailPaymentModal.status] ||
            SUPPLIER_PAYMENT_STATUS_META.POSTED;
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">Supplier</p>
                  <p className="font-semibold text-slate-900">{detailPaymentModal.supplierName}</p>
                  <p className="font-mono text-slate-500">
                    Inv Supplier: {detailPaymentModal.vendorInvoiceNumber || '-'}
                  </p>
                  <div className="pt-0.5">
                    <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                  </div>
                </div>
                <div className="sm:text-right space-y-1">
                  <p className="text-slate-400 text-[10px] uppercase font-bold">
                    Referensi &amp; Transaksi
                  </p>
                  <p className="font-mono text-slate-800">
                    Tgl Bayar: {detailPaymentModal.paymentDate}
                  </p>
                  <p className="font-mono text-slate-600">
                    Tagihan: {detailPaymentModal.billCode || '-'} • Utang: {detailPaymentModal.payableCode}
                  </p>
                  {detailPaymentModal.transactionCode && (
                    <p className="font-mono text-slate-500">
                      Transaksi Kas: {detailPaymentModal.transactionCode}
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Akun Kas / Bank:</span>
                  <span className="font-medium text-slate-900">{detailPaymentModal.accountName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Metode &amp; Referensi:</span>
                  <span className="font-mono text-slate-800">
                    {detailPaymentModal.paymentMethod}
                    {detailPaymentModal.referenceNumber
                      ? ` • ${detailPaymentModal.referenceNumber}`
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 text-sm font-bold">
                  <span className="text-slate-900">Nominal Pembayaran:</span>
                  <span className="font-mono text-[#0D5C7A]">
                    {formatIDR(detailPaymentModal.amount)}
                  </span>
                </div>
                {detailPaymentModal.notes && (
                  <p className="text-slate-500 pt-1 border-t border-slate-100">
                    Catatan: {detailPaymentModal.notes}
                  </p>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Print Preview Modal */}
      <PurchasingPrintModal
        target={printTarget}
        documentHeader={config?.documentHeader || null}
        onClose={() => setPrintTarget(null)}
      />

      {/* Confirm Action Dialog */}
      {(() => {
        if (!confirmAction) return null;
        const metaDialog =
          confirmAction.type === 'DELETE_PR'
            ? {
                title: 'Konfirmasi Hapus Draft Permintaan (PR)',
                subtitle: 'Draft permintaan pembelian yang dihapus tidak dapat dipulihkan.',
                message: `Apakah Anda yakin ingin menghapus draft permintaan "${confirmAction.pr.requisitionNumber}" (${confirmAction.pr.purposeTitle})?`,
                confirmLabel: 'Ya, Hapus Draft PR',
                tone: 'danger' as const,
              }
            : confirmAction.type === 'APPROVE_PR'
            ? {
                title: 'Konfirmasi Persetujuan Permintaan (PR)',
                subtitle: 'Permintaan akan disetujui dan siap dikonversi menjadi PO.',
                message: `Setujui permintaan pembelian "${confirmAction.pr.requisitionNumber}" oleh ${confirmAction.pr.requesterName}?`,
                confirmLabel: 'Ya, Setujui PR',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'CONVERT_PR_TO_PO'
            ? {
                title: 'Konversi Permintaan ke PO',
                subtitle: 'Pesanan Pembelian (PO) baru akan dibuat dari permintaan ini.',
                message: `Konversi permintaan "${confirmAction.pr.requisitionNumber}" menjadi Pesanan Pembelian (PO)?`,
                confirmLabel: 'Ya, Konversi ke PO',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'DELETE_PO'
            ? {
                title: 'Konfirmasi Hapus Draft PO',
                subtitle: 'Draft Pesanan Pembelian yang dihapus tidak dapat dipulihkan.',
                message: `Apakah Anda yakin ingin menghapus draft PO "${confirmAction.po.code}" (${confirmAction.po.supplierName})?`,
                confirmLabel: 'Ya, Hapus Draft PO',
                tone: 'danger' as const,
              }
            : confirmAction.type === 'PUBLISH_PO'
            ? {
                title: 'Terbitkan Pesanan Pembelian (PO)',
                subtitle: 'PO akan berstatus Dipesan ke Supplier dan siap diproses penerimaannya.',
                message: `Terbitkan Pesanan Pembelian "${confirmAction.po.code}" ke supplier ${confirmAction.po.supplierName}?`,
                confirmLabel: 'Ya, Terbitkan PO',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'RECEIVE_GR'
            ? {
                title: 'Konfirmasi Penerimaan Barang',
                subtitle: 'Stok gudang akan diperbarui sesuai jumlah barang yang diterima.',
                message: `Konfirmasi penerimaan barang "${confirmAction.gr.code}" di gudang ${confirmAction.gr.warehouseName}?`,
                confirmLabel: 'Ya, Konfirmasi Terima',
                tone: 'primary' as const,
              }
            : confirmAction.type === 'VOID_BILL'
            ? {
                title: 'Batalkan (Void) Tagihan & Utang Supplier',
                subtitle: 'Tagihan pembelian dan pencatatan utang otomatis di Keuangan akan dibatalkan.',
                message: `Apakah Anda yakin ingin membatalkan (Void) tagihan "${confirmAction.bill.code}" beserta utang "${confirmAction.bill.payableCode}" (${confirmAction.bill.supplierName})? Tindakan ini tidak dapat dibatalkan.`,
                confirmLabel: 'Ya, Void Tagihan',
                tone: 'danger' as const,
              }
            : {
                title: 'Batalkan (Void) Pembayaran Supplier',
                subtitle: 'Saldo kas/bank yang digunakan akan dipulihkan dan status utang akan diperbarui.',
                message: `Apakah Anda yakin ingin membatalkan (Void) pembayaran "${confirmAction.payment.code}" sebesar ${formatIDR(confirmAction.payment.amount)} dan memulihkan saldo "${confirmAction.payment.accountName}"?`,
                confirmLabel: 'Ya, Void Pembayaran',
                tone: 'danger' as const,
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
