import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  CreditCard,
  Eye,
  ReceiptText,
  Search,
} from 'lucide-react';
import {
  Button,
  DetailGrid,
  DetailItem,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';
import type { CashBankAccountRecord } from './CashBankPanel';

export type PayableStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'VOID';

export interface PayablePaymentItem {
  id: string;
  installmentNumber: number | null;
  code: string;
  paymentDate: string;
  amount: number;
  cumulativePaid: number;
  balanceAfterPayment: number | null;
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  notes: string;
  status: 'POSTED' | 'VOID';
  voidReason?: string;
  voidedAt?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface PayableRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string;
  billDate: string;
  dueDate: string;
  vendorType: 'SUPPLIER' | 'KARYAWAN' | 'LAINNYA';
  vendorName: string;
  vendorInvoiceNumber: string;
  category: string;
  scheduleId?: string;
  scheduleCode?: string;
  eventTitle?: string;
  description: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentProgress: number;
  isOverdue: boolean;
  daysOverdue: number;
  installmentCount: number;
  payments: PayablePaymentItem[];
  notes: string;
  status: PayableStatus;
  createdBy: string;
  createdAt: string;
}

interface PayableSummary {
  totalRemaining: number;
  totalBilled: number;
  totalPaid: number;
  totalCount: number;
  unpaidCount: number;
  unpaidRemaining: number;
  partialCount: number;
  partialRemaining: number;
  paidCount: number;
  overdueCount: number;
  overdueAmount: number;
}

interface PayablesPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function PayablesPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: PayablesPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const payablePerms = getMenuCrudPermissions(permissions, userRole, 'fin-utang');
  const paymentPerms = getMenuCrudPermissions(permissions, userRole, 'fin-pembayaran-hutang');
  const canRecordPayment = payablePerms.canUpdate || paymentPerms.canUpdate;
  const canVoidPayment = payablePerms.canDelete || paymentPerms.canDelete;

  const [payables, setPayables] = useState<PayableRecord[]>([]);
  const [, setSummary] = useState<PayableSummary>({
    totalRemaining: 0,
    totalBilled: 0,
    totalPaid: 0,
    totalCount: 0,
    unpaidCount: 0,
    unpaidRemaining: 0,
    partialCount: 0,
    partialRemaining: 0,
    paidCount: 0,
    overdueCount: 0,
    overdueAmount: 0,
  });
  const [accounts, setAccounts] = useState<CashBankAccountRecord[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters (sama seperti Piutang)
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PARTIAL' | 'UNPAID' | 'OVERDUE'>('ALL');
  const [pageSize, setPageSize] = useState(10);

  // Modals
  const [detailTarget, setDetailTarget] = useState<PayableRecord | null>(null);
  const [payTarget, setPayTarget] = useState<PayableRecord | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);

  // Payment form state
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Transfer Bank');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');

  // Void installment confirmation
  const [voidPaymentTarget, setVoidPaymentTarget] = useState<{
    payable: PayableRecord;
    payment: PayablePaymentItem;
  } | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, accRes, bizRes] = await Promise.all([
        fetch(
          `/api/finance/payables?tenantId=${encodeURIComponent(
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
        fetch('/api/organization-structure/businesses', { headers: scopeHeaders }),
      ]);

      if (payRes.ok) {
        const pj = await payRes.json();
        const nextList: PayableRecord[] = Array.isArray(pj.payables)
          ? pj.payables.filter((item: PayableRecord) => item.remainingAmount > 0 && item.status !== 'VOID')
          : [];
        setPayables(nextList);
        if (pj.summary) setSummary(pj.summary);

        setDetailTarget((prev) =>
          prev ? nextList.find((item) => item.id === prev.id) || null : null
        );
      }

      if (accRes.ok) {
        const aj = await accRes.json();
        const activeAccs = Array.isArray(aj.accounts)
          ? (aj.accounts as CashBankAccountRecord[]).filter((a) => a.status === 'ACTIVE')
          : [];
        setAccounts(activeAccs);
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

  const filteredPayables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payables.filter((p) => {
      if (statusFilter === 'PARTIAL' && p.status !== 'PARTIAL') return false;
      if (statusFilter === 'UNPAID' && p.status !== 'UNPAID') return false;
      if (statusFilter === 'OVERDUE' && !p.isOverdue) return false;
      if (
        businessFilter !== 'ALL' &&
        p.businessUnitId !== businessFilter &&
        p.businessId !== businessFilter
      ) {
        return false;
      }
      if (dateFrom && p.billDate < dateFrom) return false;
      if (dateTo && p.billDate > dateTo) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.vendorName.toLowerCase().includes(q) ||
        p.vendorInvoiceNumber.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.scheduleCode && p.scheduleCode.toLowerCase().includes(q)) ||
        (p.eventTitle && p.eventTitle.toLowerCase().includes(q))
      );
    });
  }, [payables, statusFilter, businessFilter, dateFrom, dateTo, searchQuery]);

  const selectedPayAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  function openPaymentModal(p: PayableRecord) {
    if (!canRecordPayment) {
      onToast('Peran Anda hanya memiliki izin lihat pada modul Utang.', 'error');
      return;
    }
    const defaultAcc = accounts.find((a) => a.isDefault) || accounts[0];
    setPayTarget(p);
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setAccountId(defaultAcc?.id || '');
    setPaymentMethod(
      defaultAcc?.accountType === 'KAS'
        ? 'Tunai'
        : defaultAcc?.accountType === 'E_WALLET'
        ? 'QRIS / E-Wallet'
        : 'Transfer Bank'
    );
    setReferenceNumber('');
    setAmount(String(p.remainingAmount));
    setNotes('');
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget || savingPayment) return;

    if (!accountId) {
      onToast('Akun Kas & Bank sumber dana wajib dipilih.', 'error');
      return;
    }

    const numAmount = Math.round(Number(amount));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      onToast('Nominal pembayaran harus lebih besar dari 0.', 'error');
      return;
    }
    if (numAmount > payTarget.remainingAmount) {
      onToast(
        `Nominal melebihi sisa utang ${payTarget.code} (${formatIdr(payTarget.remainingAmount)}).`,
        'error'
      );
      return;
    }
    if (selectedPayAccount && numAmount > selectedPayAccount.currentBalance) {
      onToast(
        `Saldo akun ${selectedPayAccount.accountName} (${formatIdr(
          selectedPayAccount.currentBalance
        )}) tidak mencukupi.`,
        'error'
      );
      return;
    }

    setSavingPayment(true);
    try {
      const res = await fetch(`/api/finance/payables/${payTarget.id}/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          paymentDate,
          accountId,
          paymentMethod,
          referenceNumber: referenceNumber.trim(),
          amount: numAmount,
          notes: notes.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal mencatat pembayaran utang.', 'error');
        return;
      }

      const isFullSettlement = numAmount >= payTarget.remainingAmount;
      onToast(
        isFullSettlement
          ? `Utang ${payTarget.code} lunas sepenuhnya melalui bukti pembayaran ${
              data.payment?.code || ''
            }.`
          : `Angsuran sebesar ${formatIdr(numAmount)} untuk utang ${payTarget.code} tercatat.`
      );
      setPayTarget(null);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan pembayaran utang.', 'error');
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleConfirmVoidPayment() {
    if (!voidPaymentTarget || voiding) return;
    setVoiding(true);
    try {
      const res = await fetch(
        `/api/finance/payables/payments/${voidPaymentTarget.payment.id}/void`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...scopeHeaders,
          },
          body: JSON.stringify({ voidReason: voidReason.trim() }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal membatalkan pembayaran utang.', 'error');
        return;
      }
      onToast(
        `Pembayaran ${voidPaymentTarget.payment.code} dibatalkan dan saldo akun ${voidPaymentTarget.payment.accountName} dikembalikan.`
      );
      setVoidPaymentTarget(null);
      setVoidReason('');
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat membatalkan pembayaran.', 'error');
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter Card (serupa dengan Piutang) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span>Tanggal Tagihan</span>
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
              placeholder="Cari no utang (UTG...), no inv vendor, kreditur/supplier, atau keterangan..."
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
              className="w-full sm:w-48"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'PARTIAL' | 'UNPAID' | 'OVERDUE')
              }
            >
              <option value="ALL">Semua Belum Lunas</option>
              <option value="PARTIAL">Sedang Angsur / Sebagian</option>
              <option value="UNPAID">Belum Dibayar</option>
              <option value="OVERDUE">Melewati Jatuh Tempo</option>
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

      {/* Tabel Daftar Utang Belum Lunas & Rincian Angsuran */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3 whitespace-nowrap">No Utang</th>
                <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                <th className="px-4 py-3 whitespace-nowrap">Jatuh Tempo</th>
                <th className="px-4 py-3">Unit Bisnis (Order By)</th>
                <th className="px-4 py-3">Kreditur / Supplier</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Nominal</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Sisa Utang</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar utang usaha belum lunas...
                  </td>
                </tr>
              ) : filteredPayables.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    {payables.length === 0
                      ? 'Seluruh tagihan utang sudah lunas atau belum ada tagihan utang yang tercatat.'
                      : 'Tidak ada tagihan utang yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredPayables.slice(0, pageSize).map((p, idx) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(p)}
                        className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline"
                      >
                        {p.code}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                      {p.billDate}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular whitespace-nowrap">
                      <span className={p.isOverdue ? 'font-semibold text-rose-600' : 'text-slate-600'}>
                        {p.dueDate || '-'}
                      </span>
                      {p.isOverdue && (
                        <span className="block text-[11px] font-medium text-rose-600">
                          Lewat {p.daysOverdue} hari
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 block">
                        {p.businessUnitName ||
                          businesses.find((b) => b.businessId === (p.businessUnitId || p.businessId))
                            ?.businessName ||
                          'Hizaki Wedding Planner'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900 block">{p.vendorName}</span>
                      <span className="text-[11px] text-slate-500">
                        {p.vendorInvoiceNumber
                          ? `Inv: ${p.vendorInvoiceNumber}`
                          : p.eventTitle || p.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-medium text-slate-800 whitespace-nowrap">
                      {formatIdr(p.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular whitespace-nowrap">
                      <span className="font-bold text-amber-700 block">
                        {formatIdr(p.remainingAmount)}
                      </span>
                      {p.paidAmount > 0 && (
                        <span className="text-[11px] text-emerald-700">
                          Terbayar: {formatIdr(p.paidAmount)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={
                          p.status === 'PARTIAL'
                            ? `Angsur (${p.paymentProgress}%)`
                            : 'Belum Dibayar'
                        }
                        tone={p.status === 'PARTIAL' ? 'info' : 'warning'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(p)}
                          className="p-1.5 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md inline-flex items-center justify-center transition-colors"
                          title="Lihat Rincian Utang & Angsuran"
                          aria-label="Lihat Rincian Utang & Angsuran"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canRecordPayment && (
                          <button
                            type="button"
                            onClick={() => openPaymentModal(p)}
                            className="p-1.5 bg-[#0D5C7A] hover:bg-[#09475F] text-white rounded-md inline-flex items-center justify-center transition-colors"
                            title="Catat Angsuran / Pelunasan"
                            aria-label="Catat Angsuran / Pelunasan"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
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
            {filteredPayables.length === 0 ? 0 : 1} –{' '}
            {Math.min(pageSize, filteredPayables.length)}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredPayables.length}</strong> tagihan utang
          belum lunas
        </div>
      </div>

      {/* Modal Rincian Utang & Riwayat Angsuran */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Rincian Utang — ${detailTarget.code}` : 'Rincian Utang'}
        subtitle={
          detailTarget
            ? `${detailTarget.vendorName} · Jatuh Tempo ${detailTarget.dueDate || '-'}`
            : undefined
        }
        maxWidth="max-w-3xl"
        footer={
          detailTarget && (
            <div className="flex items-center justify-between gap-2 w-full">
              <div>
                {canRecordPayment && (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    leftIcon={<CreditCard className="w-3.5 h-3.5" />}
                    onClick={() => openPaymentModal(detailTarget)}
                  >
                    Catat Angsuran / Pelunasan
                  </Button>
                )}
              </div>
              <Button type="button" variant="outline" onClick={() => setDetailTarget(null)}>
                Tutup
              </Button>
            </div>
          )
        }
      >
        {detailTarget && (
          <div className="space-y-5 text-xs text-slate-800">
            {/* Ringkasan Nominal Tagihan vs Angsuran */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <span className="text-[11px] text-slate-500 block">Total Tagihan Utang</span>
                <p className="text-sm font-bold font-mono-tabular text-slate-900 mt-0.5">
                  {formatIdr(detailTarget.totalAmount)}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">
                  Sudah Dibayar ({detailTarget.paymentProgress}%)
                </span>
                <p className="text-sm font-bold font-mono-tabular text-emerald-700 mt-0.5">
                  {formatIdr(detailTarget.paidAmount)}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Sisa Utang Belum Lunas</span>
                <p className="text-sm font-bold font-mono-tabular text-amber-700 mt-0.5">
                  {formatIdr(detailTarget.remainingAmount)}
                </p>
              </div>

              <div className="sm:col-span-3 pt-1">
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0D5C7A] rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(0, detailTarget.paymentProgress))}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Metadata Utang */}
            <DetailGrid cols={3} className="p-4 bg-white border border-slate-200 rounded-xl">
              <DetailItem label="No. Utang" value={detailTarget.code} mono />
              <DetailItem
                label="No. Inv Vendor"
                value={detailTarget.vendorInvoiceNumber || '-'}
                mono
              />
              <DetailItem label="Kreditur / Supplier" value={detailTarget.vendorName} />
              <DetailItem label="Tanggal Tagihan" value={detailTarget.billDate} mono />
              <DetailItem
                label="Jatuh Tempo"
                value={
                  detailTarget.isOverdue
                    ? `${detailTarget.dueDate} (Lewat ${detailTarget.daysOverdue} hari)`
                    : detailTarget.dueDate || '-'
                }
                mono
              />
              <DetailItem
                label="Unit Bisnis (Order By)"
                value={detailTarget.businessUnitName || 'Hizaki Wedding Planner'}
              />
              <DetailItem label="Kategori" value={detailTarget.category} />
              <DetailItem
                label="Keterangan"
                value={detailTarget.description}
                className="sm:col-span-2"
              />
              {detailTarget.eventTitle && (
                <DetailItem
                  label="Judul Event / Kegiatan"
                  value={`${detailTarget.scheduleCode ? `${detailTarget.scheduleCode} · ` : ''}${
                    detailTarget.eventTitle
                  }`}
                  className="sm:col-span-3"
                />
              )}
              {detailTarget.notes && (
                <DetailItem label="Catatan" value={detailTarget.notes} className="sm:col-span-3" />
              )}
            </DetailGrid>

            {/* Rincian Riwayat Angsuran */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <ReceiptText className="w-4 h-4 text-[#0D5C7A]" />
                  <span>Rincian Pembayaran &amp; Angsuran</span>
                </h3>
                <span className="text-[11px] font-mono-tabular text-slate-500">
                  {detailTarget.installmentCount} Pembayaran Aktif
                </span>
              </div>

              {detailTarget.payments.length === 0 ? (
                <div className="p-5 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 text-slate-500">
                  <p>
                    Belum ada pembayaran atau angsuran keluar untuk tagihan ini. Gunakan tombol{' '}
                    <strong>Catat Angsuran / Pelunasan</strong> untuk membayar sebagian atau lunas.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2.5">Tahap</th>
                          <th className="px-3.5 py-2.5">No. Pembayaran &amp; Tgl</th>
                          <th className="px-3.5 py-2.5">Akun &amp; Metode</th>
                          <th className="px-3.5 py-2.5 text-right">Nominal Bayar</th>
                          <th className="px-3.5 py-2.5 text-right">Akumulasi</th>
                          <th className="px-3.5 py-2.5 text-right">Sisa Setelah Bayar</th>
                          {canVoidPayment && <th className="px-3.5 py-2.5 text-right">Aksi</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailTarget.payments.map((pay) => {
                          const isVoid = pay.status === 'VOID';
                          return (
                            <tr
                              key={pay.id}
                              className={isVoid ? 'bg-rose-50/40 text-slate-400' : 'bg-white'}
                            >
                              <td className="px-3.5 py-2.5 whitespace-nowrap font-medium">
                                {isVoid ? (
                                  <StatusBadge label="Dibatalkan" tone="danger" />
                                ) : (
                                  <span className="font-semibold text-slate-800">
                                    Angsuran #{pay.installmentNumber}
                                  </span>
                                )}
                              </td>
                              <td className="px-3.5 py-2.5 whitespace-nowrap">
                                <span
                                  className={`font-mono-tabular font-semibold block ${
                                    isVoid ? 'line-through text-rose-500' : 'text-[#0D5C7A]'
                                  }`}
                                >
                                  {pay.code}
                                </span>
                                <span className="font-mono-tabular text-[11px] text-slate-400">
                                  {pay.paymentDate}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span className="font-medium text-slate-800 block">
                                  <span className="font-mono-tabular">{pay.accountCode}</span> —{' '}
                                  {pay.accountName}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {pay.paymentMethod}
                                  {pay.referenceNumber ? ` · Ref: ${pay.referenceNumber}` : ''}
                                  {isVoid && pay.voidReason ? ` · Batal: ${pay.voidReason}` : ''}
                                </span>
                              </td>
                              <td
                                className={`px-3.5 py-2.5 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                                  isVoid ? 'line-through text-rose-500' : 'text-rose-700'
                                }`}
                              >
                                {formatIdr(pay.amount)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono-tabular text-slate-700 whitespace-nowrap">
                                {isVoid ? '-' : formatIdr(pay.cumulativePaid)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono-tabular font-semibold text-amber-700 whitespace-nowrap">
                                {isVoid || pay.balanceAfterPayment === null
                                  ? '-'
                                  : formatIdr(pay.balanceAfterPayment)}
                              </td>
                              {canVoidPayment && (
                                <td className="px-3.5 py-2.5 text-right">
                                  {!isVoid && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setVoidReason('');
                                        setVoidPaymentTarget({
                                          payable: detailTarget,
                                          payment: pay,
                                        });
                                      }}
                                      className="p-1 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded transition-colors"
                                      title="Batalkan Pembayaran"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Catat Angsuran / Pelunasan Utang */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => !savingPayment && setPayTarget(null)}
        title={
          payTarget
            ? `Catat Pembayaran Utang — ${payTarget.code}`
            : 'Catat Pembayaran Utang'
        }
        subtitle="Pembayaran akan otomatis memotong saldo akun Kas & Bank yang dipilih."
        maxWidth="max-w-xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={savingPayment}
              onClick={() => setPayTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="payable-payment-form"
              variant="primary"
              loading={savingPayment}
            >
              Simpan Pembayaran
            </Button>
          </div>
        }
      >
        {payTarget && (
          <form id="payable-payment-form" onSubmit={handleSubmitPayment} className="space-y-4">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-[11px] text-slate-500 block">Kreditur / Supplier</span>
                <p className="font-bold text-slate-900">{payTarget.vendorName}</p>
                <span className="text-[11px] font-mono-tabular text-slate-500">
                  Total: {formatIdr(payTarget.totalAmount)} · Terbayar:{' '}
                  {formatIdr(payTarget.paidAmount)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-500 block">Sisa Utang</span>
                <p className="text-sm font-bold font-mono-tabular text-amber-700">
                  {formatIdr(payTarget.remainingAmount)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Tanggal Pembayaran" required>
                <TextInput
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  mono
                />
              </FormField>

              <FormField label="Metode Pembayaran">
                <SelectInput
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="Tunai">Tunai</option>
                  <option value="QRIS / E-Wallet">QRIS / E-Wallet</option>
                  <option value="Cek / Giro">Cek / Giro</option>
                </SelectInput>
              </FormField>

              <FormField label="Bayar dari Akun Kas & Bank" required className="sm:col-span-2">
                <SelectInput
                  value={accountId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAccountId(nextId);
                    const acc = accounts.find((a) => a.id === nextId);
                    if (acc) {
                      setPaymentMethod(
                        acc.accountType === 'KAS'
                          ? 'Tunai'
                          : acc.accountType === 'E_WALLET'
                          ? 'QRIS / E-Wallet'
                          : 'Transfer Bank'
                      );
                    }
                  }}
                >
                  <option value="">-- Pilih Akun Kas / Bank Sumber --</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} — {acc.accountName} ({formatIdr(acc.currentBalance)})
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField
                label="Nominal Dibayar (IDR)"
                required
                className="sm:col-span-2"
                hint="Isi nominal sebagian untuk angsuran/cicilan, atau gunakan tombol Lunasi Penuh."
              >
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <TextInput
                      type="number"
                      min={1}
                      max={payTarget.remainingAmount}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      mono
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setAmount(String(payTarget.remainingAmount))}
                  >
                    Lunasi Penuh
                  </Button>
                </div>
              </FormField>

              <FormField label="No. Referensi / Bukti Transfer" className="sm:col-span-2">
                <TextInput
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Contoh: TRF-BCA-10293"
                  mono
                />
              </FormField>

              <FormField label="Catatan" className="sm:col-span-2">
                <TextareaInput
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Keterangan angsuran atau pelunasan utang..."
                />
              </FormField>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Batalkan Pembayaran Utang */}
      <Modal
        open={Boolean(voidPaymentTarget)}
        onClose={() => !voiding && setVoidPaymentTarget(null)}
        title="Batalkan Pembayaran Utang"
        subtitle={
          voidPaymentTarget
            ? `${voidPaymentTarget.payment.code} · ${formatIdr(voidPaymentTarget.payment.amount)}`
            : undefined
        }
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={voiding}
              onClick={() => setVoidPaymentTarget(null)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={voiding}
              onClick={handleConfirmVoidPayment}
            >
              Ya, Batalkan Pembayaran
            </Button>
          </div>
        }
      >
        {voidPaymentTarget && (
          <div className="space-y-3 text-xs text-slate-700">
            <p className="leading-relaxed">
              Pembatalan pembayaran{' '}
              <strong className="font-mono-tabular">{voidPaymentTarget.payment.code}</strong> akan
              mengembalikan saldo ke akun{' '}
              <strong>{voidPaymentTarget.payment.accountName}</strong> sebesar{' '}
              <strong className="font-mono-tabular">
                {formatIdr(voidPaymentTarget.payment.amount)}
              </strong>{' '}
              dan memperbarui sisa utang{' '}
              <strong className="font-mono-tabular">{voidPaymentTarget.payable.code}</strong>.
            </p>
            <FormField label="Alasan Pembatalan (Opsional)">
              <TextInput
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Salah akun sumber atau nominal transfer"
              />
            </FormField>
          </div>
        )}
      </Modal>
    </div>
  );
}
