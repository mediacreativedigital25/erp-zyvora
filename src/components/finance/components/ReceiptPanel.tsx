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
import { getMenuCrudPermissions } from '../../../lib/permissions';
import type { CashBankAccountRecord } from './CashBankPanel';
import { ReceiptCreatePage } from './ReceiptCreatePage';

export type ReceiptSourceType = 'INVOICE_PAYMENT' | 'OTHER_INCOME';
export type ReceiptStatus = 'POSTED' | 'VOID';

export interface ReceiptLineItem {
  id: string;
  invoiceId?: string;
  invoiceCode?: string;
  category: string;
  description: string;
  amount: number;
  attachmentName?: string;
}

export interface ReceiptRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string;
  receiptDate: string;
  sourceType: ReceiptSourceType;
  invoiceId: string;
  invoiceCode: string;
  invoiceCodes?: string[];
  orderCode: string;
  customerId: string;
  customerName: string;
  payerName: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  category: string;
  amount: number;
  items?: ReceiptLineItem[];
  notes: string;
  transactionId: string;
  transactionCode: string;
  status: ReceiptStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface InvoiceLookupOption {
  id: string;
  code: string;
  orderCode: string;
  invoiceDate: string;
  dueDate: string;
  clientName: string;
  companyName?: string;
  eventTitle?: string;
  amount: number;
  paidAmount?: number;
  status: 'UNPAID' | 'PAID' | 'OVERDUE';
}

interface ReceiptSummary {
  totalPosted: number;
  totalInvoicePayments: number;
  totalOtherIncome: number;
  postedCount: number;
}

interface ReceiptPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  isCreating?: boolean;
  onCreateModeChange?: (creating: boolean) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
  initialSourceFilter?: string;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function ReceiptPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  isCreating = false,
  onCreateModeChange,
  onToast,
  initialSourceFilter = 'ALL',
}: ReceiptPanelProps) {
  const { canCreate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'fin-penerimaan-pembayaran'
  );
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [, setSummary] = useState<ReceiptSummary>({
    totalPosted: 0,
    totalInvoicePayments: 0,
    totalOtherIncome: 0,
    postedCount: 0,
  });
  const [accounts, setAccounts] = useState<CashBankAccountRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceLookupOption[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState(initialSourceFilter);

  useEffect(() => {
    setSourceFilter(initialSourceFilter);
  }, [initialSourceFilter]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState(10);

  // Modals
  const [detailModal, setDetailModal] = useState<ReceiptRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<ReceiptRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rcpRes, accRes, invRes, bizRes] = await Promise.all([
        fetch(
          `/api/finance/receipts?tenantId=${encodeURIComponent(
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
          `/api/invoices?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
            businessId
          )}`,
          { headers: scopeHeaders }
        ),
        fetch(`/api/organization-structure/businesses`, {
          headers: scopeHeaders,
        }),
      ]);

      if (rcpRes.ok) {
        const rj = await rcpRes.json();
        setReceipts(Array.isArray(rj.receipts) ? rj.receipts : []);
        if (rj.summary) setSummary(rj.summary);
      }

      if (accRes.ok) {
        const aj = await accRes.json();
        const activeAccs = Array.isArray(aj.accounts)
          ? (aj.accounts as CashBankAccountRecord[]).filter((a) => a.status === 'ACTIVE')
          : [];
        setAccounts(activeAccs);
      }

      if (invRes.ok) {
        const ij = await invRes.json();
        setInvoices(Array.isArray(ij.invoices) ? ij.invoices : []);
      }

      if (bizRes.ok) {
        const bj = await bizRes.json();
        if (bj?.data?.businesses && Array.isArray(bj.data.businesses)) {
          setBusinesses(bj.data.businesses);
        }
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const paidByInvoiceMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of receipts) {
      if (r.status !== 'POSTED') continue;
      const itemInvoiceRows = Array.isArray(r.items)
        ? r.items.filter((it) => Boolean(it.invoiceId))
        : [];
      if (itemInvoiceRows.length > 0) {
        for (const it of itemInvoiceRows) {
          if (it.invoiceId) {
            map.set(it.invoiceId, (map.get(it.invoiceId) || 0) + Number(it.amount || 0));
          }
        }
      } else if (r.invoiceId) {
        map.set(r.invoiceId, (map.get(r.invoiceId) || 0) + Number(r.amount || 0));
      }
    }
    return map;
  }, [receipts]);

  const enrichedInvoices = useMemo(() => {
    return invoices.map((inv) => {
      const postedReceipts = paidByInvoiceMap.get(inv.id) || 0;
      const paidAmount =
        postedReceipts > 0
          ? postedReceipts
          : inv.paidAmount !== undefined
          ? Number(inv.paidAmount)
          : inv.status === 'PAID'
          ? inv.amount
          : 0;
      const remaining = Math.max(0, Number(inv.amount || 0) - paidAmount);
      return {
        ...inv,
        computedPaid: paidAmount,
        remaining,
      };
    });
  }, [invoices, paidByInvoiceMap]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      if (sourceFilter !== 'ALL' && r.sourceType !== sourceFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (
        businessFilter !== 'ALL' &&
        r.businessUnitId !== businessFilter &&
        r.businessId !== businessFilter
      ) {
        return false;
      }
      if (dateFrom && r.receiptDate < dateFrom) return false;
      if (dateTo && r.receiptDate > dateTo) return false;
      if (!q) return true;
      const itemMatch =
        Array.isArray(r.items) &&
        r.items.some(
          (it) =>
            it.description.toLowerCase().includes(q) ||
            it.category.toLowerCase().includes(q) ||
            (it.invoiceCode && it.invoiceCode.toLowerCase().includes(q))
        );
      const codesMatch =
        Array.isArray(r.invoiceCodes) &&
        r.invoiceCodes.some((c) => c.toLowerCase().includes(q));
      return (
        r.code.toLowerCase().includes(q) ||
        r.invoiceCode.toLowerCase().includes(q) ||
        r.payerName.toLowerCase().includes(q) ||
        r.accountName.toLowerCase().includes(q) ||
        r.accountCode.toLowerCase().includes(q) ||
        r.referenceNumber.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        codesMatch ||
        itemMatch
      );
    });
  }, [receipts, sourceFilter, statusFilter, businessFilter, dateFrom, dateTo, searchQuery]);

  async function handleOpenCreatePage() {
    await loadData();
    onCreateModeChange?.(true);
  }

  async function handleConfirmVoid() {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/finance/receipts/${voidTarget.id}/void`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ voidReason: voidReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal membatalkan penerimaan.', 'error');
        return;
      }

      onToast(`Penerimaan ${voidTarget.code} berhasil dibatalkan dan saldo akun disesuaikan.`);
      setVoidTarget(null);
      setVoidReason('');
      if (detailModal && detailModal.id === voidTarget.id && data.receipt) {
        setDetailModal(data.receipt);
      }
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat membatalkan penerimaan.', 'error');
    } finally {
      setVoiding(false);
    }
  }

  if (isCreating) {
    return (
      <ReceiptCreatePage
        tenantId={tenantId}
        businessId={businessId}
        accounts={accounts}
        invoices={enrichedInvoices}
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
              placeholder="Cari no penerimaan (RCP...), no faktur (INV...), pembayar, akun kas/bank, atau ref..."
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

            <SelectInput
              className="w-full sm:w-44"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="ALL">Semua Sumber</option>
              <option value="INVOICE_PAYMENT">Pembayaran Faktur</option>
              <option value="OTHER_INCOME">Penerimaan Lainnya</option>
            </SelectInput>

            <SelectInput
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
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

      {/* Standalone Tombol Catat Penerimaan (kiri, di antara Filter Card & Tabel) */}
      {canCreate && (
        <div className="flex items-center justify-start">
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleOpenCreatePage}
          >
            Catat Penerimaan
          </Button>
        </div>
      )}

      {/* Tabel Daftar Penerimaan */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">No Penerimaan</th>
                <th className="px-4 py-3">Unit Bisnis (Order By)</th>
                <th className="px-4 py-3">Sumber &amp; Kategori</th>
                <th className="px-4 py-3">Pembayar / Pelanggan</th>
                <th className="px-4 py-3">Akun Kas &amp; Bank</th>
                <th className="px-4 py-3 text-right">Nominal Masuk</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar penerimaan keuangan...
                  </td>
                </tr>
              ) : filteredReceipts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    {receipts.length === 0
                      ? 'Belum ada transaksi penerimaan. Klik Catat Penerimaan untuk mencatat kas masuk atau pembayaran faktur.'
                      : 'Tidak ada data penerimaan yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredReceipts.slice(0, pageSize).map((rcp, idx) => (
                  <tr key={rcp.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailModal(rcp)}
                        className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline"
                      >
                        {rcp.code}
                      </button>
                      <span className="block text-[11px] font-mono-tabular text-slate-400">
                        {rcp.receiptDate}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 block">
                        {rcp.businessUnitName ||
                          businesses.find((b) => b.businessId === (rcp.businessUnitId || rcp.businessId))
                            ?.businessName ||
                          'Hizaki Wedding Planner'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">{rcp.category}</span>
                      <span
                        className="text-[11px] text-slate-500 font-mono-tabular block max-w-[260px] truncate"
                        title={
                          rcp.sourceType === 'INVOICE_PAYMENT'
                            ? `Faktur: ${rcp.invoiceCode}`
                            : 'Non-Faktur'
                        }
                      >
                        {rcp.sourceType === 'INVOICE_PAYMENT'
                          ? rcp.invoiceCodes && rcp.invoiceCodes.length > 1
                            ? `${rcp.invoiceCodes.length} Faktur: ${rcp.invoiceCode}`
                            : `Faktur: ${rcp.invoiceCode}`
                          : 'Non-Faktur'}
                        {rcp.referenceNumber ? ` · Ref: ${rcp.referenceNumber}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{rcp.payerName}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 block">
                        <span className="font-mono-tabular text-[#0D5C7A]">{rcp.accountCode}</span>{' '}
                        — {rcp.accountName}
                      </span>
                      <span className="text-[11px] text-slate-500">{rcp.paymentMethod}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-bold text-emerald-700 whitespace-nowrap">
                      {formatIdr(rcp.amount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={rcp.status === 'VOID' ? 'Dibatalkan' : 'Tercatat'}
                        tone={rcp.status === 'VOID' ? 'danger' : 'success'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailModal(rcp)}
                          className="px-2 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors"
                          title="Lihat Detail Penerimaan"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                        {canDelete && rcp.status === 'POSTED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidReason('');
                              setVoidTarget(rcp);
                            }}
                            className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md transition-colors"
                            title="Batalkan Penerimaan"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-white text-xs text-slate-500">
          Menampilkan{' '}
          <strong className="text-slate-800">
            {filteredReceipts.length === 0 ? 0 : 1} –{' '}
            {Math.min(pageSize, filteredReceipts.length)}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredReceipts.length}</strong> transaksi
          penerimaan
        </div>
      </div>



      {/* Modal Detail Penerimaan */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Detail Penerimaan — ${detailModal.code}` : 'Detail Penerimaan'}
        subtitle={
          detailModal ? `Bukti Kas Masuk · Tanggal ${detailModal.receiptDate}` : undefined
        }
        maxWidth="max-w-xl"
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
                    Batalkan Penerimaan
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
                <span className="text-[11px] text-slate-500 block">Nominal Diterima</span>
                <p className="text-lg font-bold font-mono-tabular text-emerald-700">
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
                <span className="text-[11px] text-slate-500 block">Sumber &amp; Kategori</span>
                <p className="font-semibold text-slate-900">{detailModal.category}</p>
                <p className="font-mono-tabular text-[11px] text-slate-500">
                  {detailModal.invoiceCode ? `Faktur: ${detailModal.invoiceCode}` : 'Non-Faktur'}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Pembayar / Pelanggan</span>
                <p className="font-semibold text-slate-900">{detailModal.payerName}</p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Akun Kas &amp; Bank</span>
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
              {detailModal.businessUnitName && (
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-slate-500 block">Unit Bisnis (Order By)</span>
                  <p className="font-semibold text-slate-900">{detailModal.businessUnitName}</p>
                </div>
              )}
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
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700">
                  Rincian Item Penerimaan ({detailModal.items.length} baris)
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 border-b border-slate-200 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-3 py-2">No</th>
                      <th className="px-3 py-2">Kategori &amp; Keterangan</th>
                      <th className="px-3 py-2 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {detailModal.items.map((item, idx) => (
                      <tr key={item.id || idx}>
                        <td className="px-3 py-2 font-mono-tabular text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.invoiceCode && (
                              <span className="font-mono-tabular font-bold text-[#0D5C7A]">
                                {item.invoiceCode} ·
                              </span>
                            )}
                            <span className="font-semibold text-slate-900">
                              {item.category}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500 block">{item.description}</span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-semibold text-emerald-700 whitespace-nowrap">
                          {formatIdr(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Batalkan Penerimaan */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => !voiding && setVoidTarget(null)}
        title="Batalkan Penerimaan Keuangan"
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
              Ya, Batalkan Penerimaan
            </Button>
          </div>
        }
      >
        {voidTarget && (
          <div className="space-y-3 text-xs text-slate-700">
            <p className="leading-relaxed">
              Pembatalan penerimaan{' '}
              <strong className="font-mono-tabular text-slate-900">{voidTarget.code}</strong> akan
              otomatis mengurangi saldo akun <strong>{voidTarget.accountName}</strong> sebesar{' '}
              <strong className="font-mono-tabular">{formatIdr(voidTarget.amount)}</strong>
              {voidTarget.invoiceCode
                ? ` serta memperbarui sisa tagihan Faktur ${voidTarget.invoiceCode}`
                : ''}
              .
            </p>
            <FormField label="Alasan Pembatalan (Opsional)">
              <TextInput
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Salah nominal / duplikat input"
              />
            </FormField>
          </div>
        )}
      </Modal>
    </div>
  );
}
