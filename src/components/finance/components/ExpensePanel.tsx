import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  Eye,
  Plus,
  Search,
} from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import {
  combineMenuCrudPermissions,
  getMenuCrudPermissions,
} from '../../../lib/permissions';
import type { CashBankAccountRecord } from './CashBankPanel';
import type { CashCategoryRecord } from './MasterKasPanel';
import { ExpenseCreatePage } from './ExpenseCreatePage';

export type ExpenseSourceType = 'OPERATIONAL' | 'VENDOR_EVENT' | 'BILL_PAYMENT';
export type ExpenseStatus = 'POSTED' | 'VOID';

export interface ExpenseLineItem {
  id: string;
  payableId?: string;
  payableCode?: string;
  billId?: string;
  billCode?: string;
  category: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

export interface ExpenseRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string;
  expenseDate: string;
  sourceType: ExpenseSourceType;
  payableId?: string;
  payableCode?: string;
  payableCodes?: string[];
  billCode?: string;
  billCodes?: string[];
  scheduleId: string;
  scheduleCode: string;
  eventTitle: string;
  payeeName: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  category: string;
  amount: number;
  items?: ExpenseLineItem[];
  notes: string;
  transactionId: string;
  transactionCode: string;
  status: ExpenseStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayableBillOption {
  payableId: string;
  payableCode: string;
  billId?: string;
  billCode?: string;
  purchaseOrderCode?: string;
  goodsReceiptCode?: string;
  vendorName: string;
  vendorType: string;
  vendorInvoiceNumber: string;
  billDate: string;
  dueDate: string;
  category: string;
  description: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: string;
  isOverdue?: boolean;
}

interface ScheduleLookupOption {
  id: string;
  code: string;
  eventTitle: string;
  clientName: string;
  companyName?: string;
  eventStartDate: string;
  status: string;
}

interface ExpenseSummary {
  totalPosted: number;
  totalOperational: number;
  totalVendorEvent: number;
  totalBillPayment?: number;
  thisMonthTotal: number;
  postedCount: number;
}

interface ExpensePanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  isCreating?: boolean;
  onCreateModeChange?: (creating: boolean) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
  mode?: 'ALL' | 'BILL_PAYMENT' | 'OPERATIONAL';
  initialSourceFilter?: 'ALL' | ExpenseSourceType;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function ExpensePanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  isCreating = false,
  onCreateModeChange,
  onToast,
  mode = 'ALL',
  initialSourceFilter = 'ALL',
}: ExpensePanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const { canCreate, canDelete } =
    mode === 'ALL'
      ? combineMenuCrudPermissions(permissions, userRole, [
          'fin-pengeluaran-operasional',
          'fin-pembayaran-hutang',
        ])
      : getMenuCrudPermissions(
          permissions,
          userRole,
          mode === 'BILL_PAYMENT' ? 'fin-pembayaran-hutang' : 'fin-pengeluaran-operasional'
        );

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary>({
    totalPosted: 0,
    totalOperational: 0,
    totalVendorEvent: 0,
    thisMonthTotal: 0,
    postedCount: 0,
  });
  const [accounts, setAccounts] = useState<CashBankAccountRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleLookupOption[]>([]);
  const [categories, setCategories] = useState<CashCategoryRecord[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [payableBills, setPayableBills] = useState<PayableBillOption[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | ExpenseSourceType>(initialSourceFilter);

  useEffect(() => {
    setSourceFilter(initialSourceFilter);
  }, [initialSourceFilter]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | ExpenseStatus>('ALL');
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState(10);

  // Detail & Void modals
  const [detailModal, setDetailModal] = useState<ExpenseRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<ExpenseRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [expRes, accRes, schRes, catRes, bizRes, payRes, billRes] = await Promise.all([
        fetch(
          `/api/finance/expenses?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch(
          `/api/finance/accounts?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch(
          `/api/schedules?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
            businessId
          )}`,
          { headers: scopeHeaders }
        ),
        fetch(
          `/api/finance/categories?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch(`/api/organization-structure/businesses`, {
          headers: scopeHeaders,
        }),
        fetch(
          `/api/finance/payables?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch(
          `/api/purchasing/bills?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
      ]);

      if (expRes.ok) {
        const ej = await expRes.json();
        setExpenses(Array.isArray(ej.expenses) ? ej.expenses : []);
        if (ej.summary) setSummary(ej.summary);
      }

      if (accRes.ok) {
        const aj = await accRes.json();
        const activeAccs = Array.isArray(aj.accounts)
          ? (aj.accounts as CashBankAccountRecord[]).filter((a) => a.status === 'ACTIVE')
          : [];
        setAccounts(activeAccs);
      }

      if (schRes.ok) {
        const sj = await schRes.json();
        setSchedules(Array.isArray(sj.schedules) ? sj.schedules : []);
      }

      if (catRes.ok) {
        const cj = await catRes.json();
        if (Array.isArray(cj.categories)) {
          setCategories(cj.categories);
        }
      }

      if (bizRes.ok) {
        const bj = await bizRes.json();
        if (bj?.data?.businesses && Array.isArray(bj.data.businesses)) {
          setBusinesses(bj.data.businesses);
        }
      }

      const rawPayables: any[] = payRes.ok
        ? ((await payRes.json().catch(() => ({}))).payables ?? [])
        : [];
      const rawBills: any[] = billRes.ok
        ? ((await billRes.json().catch(() => ({}))).bills ?? [])
        : [];

      const billByPayableId = new Map<string, any>();
      for (const b of rawBills) {
        if (b && b.payableId && b.status !== 'VOID') {
          billByPayableId.set(b.payableId, b);
        }
      }

      const mergedPayableBills: PayableBillOption[] = rawPayables
        .filter((p) => p && p.status !== 'VOID' && Number(p.remainingAmount || 0) > 0)
        .map((p) => {
          const linkedBill = billByPayableId.get(p.id);
          return {
            payableId: p.id,
            payableCode: p.code,
            billId: linkedBill?.id,
            billCode: linkedBill?.code,
            purchaseOrderCode: linkedBill?.purchaseOrderCode,
            goodsReceiptCode: linkedBill?.goodsReceiptCode,
            vendorName: p.vendorName || linkedBill?.supplierName || '-',
            vendorType: p.vendorType || 'SUPPLIER',
            vendorInvoiceNumber: p.vendorInvoiceNumber || linkedBill?.vendorInvoiceNumber || '',
            billDate: p.billDate || '',
            dueDate: p.dueDate || '',
            category: p.category || 'Pelunasan Tagihan Supplier',
            description: p.description || '',
            totalAmount: Number(p.totalAmount || 0),
            paidAmount: Number(p.paidAmount || 0),
            remainingAmount: Number(p.remainingAmount || 0),
            status: p.status || 'UNPAID',
            isOverdue: Boolean(p.isOverdue),
          };
        });
      setPayableBills(mergedPayableBills);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categoryGroupMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => {
      map.set(c.name, c.groupName);
    });
    map.set('Claim Expense ATK', 'Operasional');
    map.set('BBM', 'Kendaraan');
    map.set('Tol & Parkir Operasional', 'Kendaraan');
    map.set('Perawatan & Servis Kendaraan', 'Kendaraan');
    map.set('Listrik, Air & Internet', 'Operasional');
    map.set('Konsumsi & Makan Tim', 'Operasional');
    map.set('Biaya Vendor & Dekorasi', 'Vendor & Event');
    map.set('Sewa Peralatan & Sound System', 'Vendor & Event');
    return map;
  }, [categories]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      if (mode === 'BILL_PAYMENT' && e.sourceType !== 'BILL_PAYMENT') return false;
      if (mode === 'OPERATIONAL' && e.sourceType === 'BILL_PAYMENT') return false;
      if (sourceFilter !== 'ALL' && e.sourceType !== sourceFilter) return false;
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (businessFilter !== 'ALL' && e.businessUnitId !== businessFilter && e.businessId !== businessFilter) return false;
      if (dateFrom && e.expenseDate < dateFrom) return false;
      if (dateTo && e.expenseDate > dateTo) return false;
      if (!q) return true;
      const itemMatch =
        Array.isArray(e.items) &&
        e.items.some(
          (it) =>
            it.description.toLowerCase().includes(q) ||
            it.category.toLowerCase().includes(q) ||
            (it.billCode && it.billCode.toLowerCase().includes(q)) ||
            (it.payableCode && it.payableCode.toLowerCase().includes(q))
        );
      return (
        e.code.toLowerCase().includes(q) ||
        e.payeeName.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.billCode || '').toLowerCase().includes(q) ||
        (e.payableCode || '').toLowerCase().includes(q) ||
        e.scheduleCode.toLowerCase().includes(q) ||
        e.eventTitle.toLowerCase().includes(q) ||
        e.accountName.toLowerCase().includes(q) ||
        e.accountCode.toLowerCase().includes(q) ||
        e.referenceNumber.toLowerCase().includes(q) ||
        itemMatch
      );
    });
  }, [expenses, mode, sourceFilter, statusFilter, businessFilter, dateFrom, dateTo, searchQuery]);

  async function handleOpenCreatePage() {
    if (!canCreate) {
      onToast('Peran Anda tidak memiliki izin tambah pada modul Pengeluaran.', 'error');
      return;
    }
    await loadData();
    onCreateModeChange?.(true);
  }

  async function handleConfirmVoid() {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/finance/expenses/${voidTarget.id}/void`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ voidReason: voidReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal membatalkan pengeluaran.', 'error');
        return;
      }

      onToast(`Pengeluaran ${voidTarget.code} dibatalkan dan dana dikembalikan ke Kas & Bank.`);
      setVoidTarget(null);
      setVoidReason('');
      if (detailModal && detailModal.id === voidTarget.id && data.expense) {
        setDetailModal(data.expense);
      }
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat membatalkan pengeluaran.', 'error');
    } finally {
      setVoiding(false);
    }
  }

  if (isCreating) {
    return (
      <ExpenseCreatePage
        tenantId={tenantId}
        businessId={businessId}
        accounts={accounts}
        schedules={schedules}
        payableBills={payableBills}
        mode={mode}
        onCancel={() => onCreateModeChange?.(false)}
        onCreated={async (message) => {
          onToast(message, 'success');
          onCreateModeChange?.(false);
          await loadData();
        }}
        onError={(message) => onToast(message, 'error')}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span>Rentang Tanggal</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
              <span className="text-[11px] text-slate-400">Dari</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono-tabular"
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
                className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono-tabular"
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

        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari no pengeluaran (EXP...), no tagihan (BILL.../UTG...), penerima/vendor, kategori, atau ref..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              className="w-full sm:w-48"
              value={businessFilter}
              onChange={(e) => setBusinessFilter(e.target.value)}
            >
              <option value="ALL">Semua Unit Bisnis (Order By)</option>
              {businesses.map((b) => (
                <option key={b.businessId} value={b.businessId}>
                  {b.businessCode} — {b.businessName}
                </option>
              ))}
            </SelectInput>

            {mode !== 'BILL_PAYMENT' && (
              <SelectInput
                className="w-full sm:w-44"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'ALL' | ExpenseSourceType)}
              >
                <option value="ALL">
                  {mode === 'OPERATIONAL' ? 'Semua Operasional' : 'Semua Jenis'}
                </option>
                {mode === 'ALL' && <option value="BILL_PAYMENT">Bayar Tagihan</option>}
                <option value="OPERATIONAL">Operasional &amp; Umum</option>
                <option value="VENDOR_EVENT">Vendor &amp; Event</option>
              </SelectInput>
            )}

            <SelectInput
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ExpenseStatus)}
            >
              <option value="ALL">Semua Status</option>
              <option value="POSTED">Tercatat</option>
              <option value="VOID">Dibatalkan</option>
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

      {/* Standalone Tombol Catat Pengeluaran (kiri, di antara Filter Card & Tabel) */}
      {canCreate && (
        <div className="flex items-center justify-start">
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleOpenCreatePage}
          >
            {mode === 'BILL_PAYMENT'
              ? 'Catat Pembayaran Hutang'
              : mode === 'OPERATIONAL'
              ? 'Catat Pengeluaran Operasional'
              : 'Catat Pengeluaran'}
          </Button>
        </div>
      )}

      {/* Tabel Daftar Pengeluaran */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3 whitespace-nowrap">No Pengeluaran</th>
                <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                <th className="px-4 py-3 whitespace-nowrap">Unit Bisnis (Order By)</th>
                <th className="px-4 py-3">Kategori &amp; Ref</th>
                <th className="px-4 py-3">Penerima / Vendor</th>
                <th className="px-4 py-3">Akun Kas &amp; Bank</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Nominal Keluar</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar pengeluaran keuangan...
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    {expenses.length === 0
                      ? 'Belum ada transaksi pengeluaran. Klik Catat Pengeluaran untuk mencatat biaya operasional atau pembayaran vendor.'
                      : 'Tidak ada data pengeluaran yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredExpenses.slice(0, pageSize).map((exp, idx) => {
                  const itemCount = Array.isArray(exp.items) ? exp.items.length : 0;
                  return (
                    <tr key={exp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailModal(exp)}
                          className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline"
                        >
                          {exp.code}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                        {exp.expenseDate}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-semibold text-[#0D5C7A]">
                          {exp.businessUnitName || 'Unit Bisnis Utama'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-slate-900">
                            {exp.category}
                          </span>
                          {categoryGroupMap.get(exp.category) && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-[#0D5C7A] border border-slate-200/80">
                              {categoryGroupMap.get(exp.category)}
                            </span>
                          )}
                          {itemCount > 1 && (
                            <span className="text-[11px] font-mono-tabular text-[#0D5C7A]">
                              ({itemCount} item)
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono-tabular block max-w-[260px] truncate">
                          {exp.sourceType === 'BILL_PAYMENT'
                            ? `Tagihan: ${exp.billCode || exp.payableCode || '-'}`
                            : exp.sourceType === 'VENDOR_EVENT'
                            ? exp.scheduleCode
                              ? `Jadwal: ${exp.scheduleCode}`
                              : 'Vendor / Event'
                            : 'Operasional'}
                          {exp.referenceNumber ? ` · Ref: ${exp.referenceNumber}` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{exp.payeeName}</td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-800 block">
                          <span className="font-mono-tabular text-[#0D5C7A]">{exp.accountCode}</span>{' '}
                          — {exp.accountName}
                        </span>
                        <span className="text-[11px] text-slate-500">{exp.paymentMethod}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-bold text-rose-700 whitespace-nowrap">
                        {formatIdr(exp.amount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          label={exp.status === 'VOID' ? 'Dibatalkan' : 'Tercatat'}
                          tone={exp.status === 'VOID' ? 'danger' : 'success'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailModal(exp)}
                            className="p-1.5 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md inline-flex items-center justify-center transition-colors"
                            title="Lihat Detail Pengeluaran"
                            aria-label="Lihat Detail Pengeluaran"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && exp.status === 'POSTED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidReason('');
                                setVoidTarget(exp);
                              }}
                              className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md inline-flex items-center justify-center transition-colors"
                              title="Batalkan Pengeluaran"
                              aria-label="Batalkan Pengeluaran"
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
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-white text-xs text-slate-500">
          Menampilkan{' '}
          <strong className="text-slate-800">
            {filteredExpenses.length === 0 ? 0 : 1} –{' '}
            {Math.min(pageSize, filteredExpenses.length)}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredExpenses.length}</strong> transaksi
          pengeluaran
        </div>
      </div>

      {/* Modal Detail Pengeluaran */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Detail Pengeluaran — ${detailModal.code}` : 'Detail Pengeluaran'}
        subtitle={
          detailModal ? `Bukti Kas Keluar · Tanggal ${detailModal.expenseDate}` : undefined
        }
        maxWidth="max-w-2xl"
        footer={
          detailModal && (
            <div className="flex items-center justify-between gap-2 w-full">
              <div>
                {canDelete && detailModal.status === 'POSTED' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    leftIcon={<Ban className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setVoidReason('');
                      setVoidTarget(detailModal);
                    }}
                  >
                    Batalkan Pengeluaran
                  </Button>
                )}
              </div>
              <Button type="button" variant="outline" onClick={() => setDetailModal(null)}>
                Tutup
              </Button>
            </div>
          )
        }
      >
        {detailModal && (
          <div className="space-y-4 text-xs text-slate-800">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-4">
              <div>
                <span className="text-[11px] text-slate-500 block">Total Nominal Keluar</span>
                <p className="text-lg font-bold font-mono-tabular text-rose-700">
                  {formatIdr(detailModal.amount)}
                </p>
              </div>
              <StatusBadge
                label={detailModal.status === 'VOID' ? 'Dibatalkan' : 'Tercatat'}
                tone={detailModal.status === 'VOID' ? 'danger' : 'success'}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-white border border-slate-200 rounded-xl">
              <div>
                <span className="text-[11px] text-slate-500 block">Jenis &amp; Kategori</span>
                <p className="font-semibold text-slate-900">{detailModal.category}</p>
                <p className="font-mono-tabular text-[11px] text-slate-500">
                  {detailModal.sourceType === 'BILL_PAYMENT'
                    ? `Pelunasan Tagihan: ${detailModal.billCode || detailModal.payableCode || '-'}`
                    : detailModal.scheduleCode
                    ? `Jadwal: ${detailModal.scheduleCode}`
                    : detailModal.sourceType === 'VENDOR_EVENT'
                    ? 'Vendor / Event'
                    : 'Operasional & Umum'}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Penerima Dana / Vendor</span>
                <p className="font-semibold text-slate-900">{detailModal.payeeName}</p>
                {detailModal.eventTitle && (
                  <p className="text-[11px] text-slate-500">{detailModal.eventTitle}</p>
                )}
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Sumber Akun Kas &amp; Bank</span>
                <p className="font-semibold text-slate-900">
                  <span className="font-mono-tabular text-[#0D5C7A]">
                    {detailModal.accountCode}
                  </span>{' '}
                  — {detailModal.accountName}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Metode &amp; Ref Mutasi</span>
                <p className="font-semibold text-slate-900">{detailModal.paymentMethod}</p>
                <p className="font-mono-tabular text-[11px] text-slate-500">
                  Mutasi: {detailModal.transactionCode}
                  {detailModal.referenceNumber ? ` · Ref: ${detailModal.referenceNumber}` : ''}
                </p>
              </div>
              {detailModal.notes && (
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-slate-500 block">Catatan</span>
                  <p className="text-slate-700">{detailModal.notes}</p>
                </div>
              )}
              {detailModal.status === 'VOID' && (
                <div className="sm:col-span-2 pt-2 border-t border-slate-100 text-rose-700">
                  <span className="font-semibold block">
                    Dibatalkan oleh {detailModal.voidedBy || '-'} (
                    {detailModal.voidedAt ? detailModal.voidedAt.slice(0, 10) : '-'})
                  </span>
                  {detailModal.voidReason && <p>Alasan: {detailModal.voidReason}</p>}
                </div>
              )}
            </div>

            {Array.isArray(detailModal.items) && detailModal.items.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-900">
                  Rincian Item Pengeluaran ({detailModal.items.length} item)
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2 w-10">No</th>
                          <th className="px-3.5 py-2">Kategori</th>
                          <th className="px-3.5 py-2">Uraian Item</th>
                          <th className="px-3.5 py-2 text-right">Qty</th>
                          <th className="px-3.5 py-2 text-right">Harga Satuan</th>
                          <th className="px-3.5 py-2 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailModal.items.map((item, idx) => (
                          <tr key={item.id}>
                            <td className="px-3.5 py-2 font-mono-tabular text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="px-3.5 py-2 text-slate-700">
                              <span className="font-medium text-slate-900 block">{item.category}</span>
                              {(item.billCode || item.payableCode) && (
                                <span className="inline-block mt-0.5 mr-1 px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {item.billCode || item.payableCode}
                                </span>
                              )}
                              {categoryGroupMap.get(item.category) && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-[#0D5C7A] border border-slate-200/70">
                                  Pos: {categoryGroupMap.get(item.category)}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2 font-medium text-slate-900">
                              {item.description}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono-tabular whitespace-nowrap">
                              {item.quantity} {item.unit}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono-tabular whitespace-nowrap">
                              {formatIdr(item.unitPrice)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono-tabular font-semibold text-rose-700 whitespace-nowrap">
                              {formatIdr(item.subtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Batalkan Pengeluaran */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => !voiding && setVoidTarget(null)}
        title="Batalkan Pengeluaran Keuangan"
        subtitle={
          voidTarget ? `${voidTarget.code} · ${formatIdr(voidTarget.amount)}` : undefined
        }
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={voiding}
              onClick={() => setVoidTarget(null)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={voiding}
              onClick={handleConfirmVoid}
            >
              Ya, Batalkan Pengeluaran
            </Button>
          </div>
        }
      >
        {voidTarget && (
          <div className="space-y-3 text-xs text-slate-700">
            <p className="leading-relaxed">
              Pembatalan pengeluaran{' '}
              <strong className="font-mono-tabular text-slate-900">{voidTarget.code}</strong> akan
              otomatis mengembalikan saldo ke akun{' '}
              <strong>{voidTarget.accountName}</strong> sebesar{' '}
              <strong className="font-mono-tabular">{formatIdr(voidTarget.amount)}</strong>.
            </p>
            <FormField label="Alasan Pembatalan (Opsional)">
              <TextInput
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Salah nominal / transaksi dibatalkan vendor"
              />
            </FormField>
          </div>
        )}
      </Modal>
    </div>
  );
}
