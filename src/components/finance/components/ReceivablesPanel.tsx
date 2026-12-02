import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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

export interface ReceivableInstallmentItem {
  id: string;
  installmentNumber: number | null;
  code: string;
  receiptDate: string;
  amount: number;
  cumulativePaid: number;
  balanceAfterPayment: number | null;
  accountId: string;
  accountCode: string;
  accountName: string;
  paymentMethod: string;
  referenceNumber: string;
  category: string;
  notes: string;
  status: 'POSTED' | 'VOID';
  voidReason?: string;
  voidedAt?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface ReceivableInvoiceItem {
  id: string;
  productCode: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

export interface ReceivableRecord {
  id: string;
  code: string;
  orderId: string;
  orderCode: string;
  quotationCode: string;
  customerId: string;
  customerCode: string;
  customerType: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  clientName: string;
  companyName: string;
  customerPhone: string;
  customerEmail: string;
  eventTitle: string;
  invoiceDate: string;
  dueDate: string;
  paymentTermLabel: string;
  items: ReceivableInvoiceItem[];
  notes: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentProgress: number;
  receivableStatus: 'UNPAID' | 'PARTIAL';
  isOverdue: boolean;
  daysOverdue: number;
  installmentCount: number;
  payments: ReceivableInstallmentItem[];
}

interface ReceivableSummary {
  totalRemaining: number;
  totalBilled: number;
  totalPaidOnInstallments: number;
  totalCount: number;
  partialCount: number;
  partialRemaining: number;
  unpaidCount: number;
  unpaidRemaining: number;
  overdueCount: number;
  overdueAmount: number;
}

interface ReceivablesPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function ReceivablesPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: ReceivablesPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const { canCreate, canUpdate } = getMenuCrudPermissions(permissions, userRole, 'fin-piutang');
  const canRecordPayment = canCreate || canUpdate;

  const [receivables, setReceivables] = useState<ReceivableRecord[]>([]);
  const [summary, setSummary] = useState<ReceivableSummary>({
    totalRemaining: 0,
    totalBilled: 0,
    totalPaidOnInstallments: 0,
    totalCount: 0,
    partialCount: 0,
    partialRemaining: 0,
    unpaidCount: 0,
    unpaidRemaining: 0,
    overdueCount: 0,
    overdueAmount: 0,
  });
  const [accounts, setAccounts] = useState<CashBankAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PARTIAL' | 'UNPAID' | 'OVERDUE'>('ALL');
  const [pageSize, setPageSize] = useState(10);

  // Modals
  const [detailTarget, setDetailTarget] = useState<ReceivableRecord | null>(null);
  const [payTarget, setPayTarget] = useState<ReceivableRecord | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);

  // Payment form state
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Transfer Bank');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [category, setCategory] = useState('Pembayaran Angsuran Faktur');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [recRes, accRes] = await Promise.all([
        fetch(
          `/api/finance/receivables?tenantId=${encodeURIComponent(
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
      ]);

      if (recRes.ok) {
        const rj = await recRes.json();
        const nextList: ReceivableRecord[] = Array.isArray(rj.receivables) ? rj.receivables : [];
        setReceivables(nextList);
        if (rj.summary) setSummary(rj.summary);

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
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredReceivables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receivables.filter((rec) => {
      if (statusFilter === 'PARTIAL' && rec.receivableStatus !== 'PARTIAL') return false;
      if (statusFilter === 'UNPAID' && rec.receivableStatus !== 'UNPAID') return false;
      if (statusFilter === 'OVERDUE' && !rec.isOverdue) return false;
      if (dateFrom && rec.invoiceDate < dateFrom) return false;
      if (dateTo && rec.invoiceDate > dateTo) return false;
      if (!q) return true;
      return (
        rec.code.toLowerCase().includes(q) ||
        rec.orderCode.toLowerCase().includes(q) ||
        rec.clientName.toLowerCase().includes(q) ||
        rec.companyName.toLowerCase().includes(q) ||
        rec.eventTitle.toLowerCase().includes(q)
      );
    });
  }, [receivables, statusFilter, dateFrom, dateTo, searchQuery]);

  function openPaymentModal(rec: ReceivableRecord) {
    if (!canRecordPayment) {
      onToast('Peran Anda hanya memiliki izin lihat pada modul Piutang.', 'error');
      return;
    }
    const defaultAcc = accounts.find((a) => a.isDefault) || accounts[0];
    setPayTarget(rec);
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setAccountId(defaultAcc?.id || '');
    setPaymentMethod(defaultAcc?.accountType === 'KAS' ? 'Tunai' : 'Transfer Bank');
    setReferenceNumber('');
    setCategory(
      rec.paidAmount > 0 ? `Angsuran / Pelunasan Faktur ${rec.code}` : `Pembayaran Faktur ${rec.code}`
    );
    setAmount(String(rec.remainingAmount));
    setNotes('');
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget || savingPayment) return;

    if (!accountId) {
      onToast('Akun Kas & Bank tujuan wajib dipilih.', 'error');
      return;
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      onToast('Nominal pembayaran harus lebih besar dari 0.', 'error');
      return;
    }
    if (numAmount > payTarget.remainingAmount) {
      onToast(
        `Nominal melebihi sisa piutang faktur ${payTarget.code} (${formatIdr(
          payTarget.remainingAmount
        )}).`,
        'error'
      );
      return;
    }

    setSavingPayment(true);
    try {
      const res = await fetch('/api/finance/receipts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          receiptDate,
          sourceType: 'INVOICE_PAYMENT',
          invoiceId: payTarget.id,
          payerName: payTarget.companyName || payTarget.clientName,
          accountId,
          paymentMethod,
          referenceNumber: referenceNumber.trim(),
          category: category.trim() || 'Pembayaran Angsuran Faktur',
          amount: numAmount,
          notes: notes.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal mencatat pembayaran piutang.', 'error');
        return;
      }

      const isFullSettlement = numAmount >= payTarget.remainingAmount;
      onToast(
        isFullSettlement
          ? `Faktur ${payTarget.code} lunas sepenuhnya melalui bukti penerimaan ${
              data.receipt?.code || ''
            }.`
          : `Angsuran sebesar ${formatIdr(numAmount)} untuk faktur ${payTarget.code} tercatat.`
      );
      setPayTarget(null);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan pembayaran piutang.', 'error');
    } finally {
      setSavingPayment(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span>Tanggal Faktur</span>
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
              placeholder="Cari no faktur (INV...), no pesanan (RSV...), pelanggan, atau judul event..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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

      {/* Tabel Daftar Faktur Belum Lunas & Rincian Angsuran */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3 whitespace-nowrap">No Faktur</th>
                <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                <th className="px-4 py-3 whitespace-nowrap">Jatuh Tempo</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Nominal</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Sisa Piutang</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar piutang faktur penjualan...
                  </td>
                </tr>
              ) : filteredReceivables.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    {receivables.length === 0
                      ? 'Seluruh faktur penjualan sudah lunas atau belum ada faktur piutang yang diterbitkan.'
                      : 'Tidak ada faktur piutang yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredReceivables.slice(0, pageSize).map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(rec)}
                        className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline"
                      >
                        {rec.code}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                      {rec.invoiceDate}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular whitespace-nowrap">
                      <span className={rec.isOverdue ? 'font-semibold text-rose-600' : 'text-slate-600'}>
                        {rec.dueDate || '-'}
                      </span>
                      {rec.isOverdue && (
                        <span className="block text-[11px] font-medium text-rose-600">
                          Lewat {rec.daysOverdue} hari
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900 block">
                        {rec.companyName || rec.clientName}
                      </span>
                      {(rec.eventTitle || rec.orderCode) && (
                        <span className="text-[11px] text-slate-500">
                          {rec.eventTitle || `Ref: ${rec.orderCode}`}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-medium text-slate-800 whitespace-nowrap">
                      {formatIdr(rec.totalAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular whitespace-nowrap">
                      <span className="font-bold text-amber-700 block">
                        {formatIdr(rec.remainingAmount)}
                      </span>
                      {rec.paidAmount > 0 && (
                        <span className="text-[11px] text-emerald-700">
                          Terbayar: {formatIdr(rec.paidAmount)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={
                          rec.receivableStatus === 'PARTIAL'
                            ? `Angsur (${rec.paymentProgress}%)`
                            : 'Belum Dibayar'
                        }
                        tone={rec.receivableStatus === 'PARTIAL' ? 'info' : 'warning'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(rec)}
                          className="p-1.5 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md inline-flex items-center justify-center transition-colors"
                          title="Lihat Rincian Piutang & Angsuran"
                          aria-label="Lihat Rincian Piutang & Angsuran"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canRecordPayment && (
                          <button
                            type="button"
                            onClick={() => openPaymentModal(rec)}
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
            {filteredReceivables.length === 0 ? 0 : 1} –{' '}
            {Math.min(pageSize, filteredReceivables.length)}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredReceivables.length}</strong> faktur
          piutang belum lunas
        </div>
      </div>

      {/* Modal Rincian Piutang & Riwayat Angsuran */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Rincian Piutang — ${detailTarget.code}` : 'Rincian Piutang'}
        subtitle={
          detailTarget
            ? `${detailTarget.companyName || detailTarget.clientName} · Jatuh Tempo ${
                detailTarget.dueDate || '-'
              }`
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
                <span className="text-[11px] text-slate-500 block">Total Tagihan Faktur</span>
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
                <span className="text-[11px] text-slate-500 block">Sisa Piutang Belum Lunas</span>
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

            {/* Metadata Faktur */}
            <DetailGrid cols={3} className="p-4 bg-white border border-slate-200 rounded-xl">
              <DetailItem label="No. Faktur" value={detailTarget.code} mono />
              <DetailItem label="Ref Pesanan" value={detailTarget.orderCode || '-'} mono />
              <DetailItem label="Pelanggan" value={detailTarget.companyName || detailTarget.clientName} />
              <DetailItem label="Tanggal Faktur" value={detailTarget.invoiceDate} mono />
              <DetailItem
                label="Jatuh Tempo"
                value={
                  detailTarget.isOverdue
                    ? `${detailTarget.dueDate} (Lewat ${detailTarget.daysOverdue} hari)`
                    : detailTarget.dueDate || '-'
                }
                mono
              />
              <DetailItem label="Termin" value={detailTarget.paymentTermLabel || 'Tagihan Penuh'} />
              {detailTarget.eventTitle && (
                <DetailItem
                  label="Judul Event / Kegiatan"
                  value={detailTarget.eventTitle}
                  className="sm:col-span-3"
                />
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
                  {detailTarget.paidAmount > 0 ? (
                    <p>
                      Terdapat pembayaran awal tercatat sebesar{' '}
                      <strong className="font-mono-tabular text-slate-800">
                        {formatIdr(detailTarget.paidAmount)}
                      </strong>{' '}
                      dengan sisa tagihan{' '}
                      <strong className="font-mono-tabular text-amber-700">
                        {formatIdr(detailTarget.remainingAmount)}
                      </strong>
                      .
                    </p>
                  ) : (
                    <p>
                      Belum ada pembayaran atau angsuran masuk untuk faktur ini. Gunakan tombol{' '}
                      <strong>Catat Angsuran / Pelunasan</strong> untuk menerima DP atau pelunasan.
                    </p>
                  )}
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2.5">Tahap</th>
                          <th className="px-3.5 py-2.5">No. Penerimaan &amp; Tgl</th>
                          <th className="px-3.5 py-2.5">Akun &amp; Metode</th>
                          <th className="px-3.5 py-2.5 text-right">Nominal Bayar</th>
                          <th className="px-3.5 py-2.5 text-right">Akumulasi</th>
                          <th className="px-3.5 py-2.5 text-right">Sisa Setelah Bayar</th>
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
                                  {pay.receiptDate}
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
                                  isVoid ? 'line-through text-rose-500' : 'text-emerald-700'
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
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Rincian Item Faktur */}
            {detailTarget.items.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-900">Item pada Faktur</h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2">Item / Layanan</th>
                        <th className="px-3.5 py-2 text-right">Qty</th>
                        <th className="px-3.5 py-2 text-right">Harga Satuan</th>
                        <th className="px-3.5 py-2 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailTarget.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3.5 py-2">
                            <span className="font-medium text-slate-900 block">{item.itemName}</span>
                            {item.productCode && (
                              <span className="font-mono-tabular text-[11px] text-slate-400">
                                {item.productCode}
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono-tabular whitespace-nowrap">
                            {item.quantity} {item.unit}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono-tabular whitespace-nowrap">
                            {formatIdr(item.unitPrice)}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono-tabular font-semibold whitespace-nowrap">
                            {formatIdr(item.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Catat Angsuran / Pelunasan */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => !savingPayment && setPayTarget(null)}
        title={
          payTarget
            ? `Catat Pembayaran Piutang — ${payTarget.code}`
            : 'Catat Pembayaran Piutang'
        }
        subtitle="Pembayaran akan otomatis tercatat di menu Penerimaan dan menambah saldo akun Kas & Bank."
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
              form="receivable-payment-form"
              variant="primary"
              loading={savingPayment}
            >
              Simpan Pembayaran
            </Button>
          </div>
        }
      >
        {payTarget && (
          <form id="receivable-payment-form" onSubmit={handleSubmitPayment} className="space-y-4">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-[11px] text-slate-500 block">Pelanggan</span>
                <p className="font-bold text-slate-900">
                  {payTarget.companyName || payTarget.clientName}
                </p>
                <span className="text-[11px] font-mono-tabular text-slate-500">
                  Total: {formatIdr(payTarget.totalAmount)} · Terbayar:{' '}
                  {formatIdr(payTarget.paidAmount)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-500 block">Sisa Tagihan</span>
                <p className="text-sm font-bold font-mono-tabular text-amber-700">
                  {formatIdr(payTarget.remainingAmount)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Tanggal Pembayaran" required>
                <TextInput
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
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

              <FormField label="Masuk ke Akun Kas & Bank" required className="sm:col-span-2">
                <SelectInput value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">-- Pilih Akun Kas / Bank Tujuan --</option>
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

              <FormField label="Kategori Penerimaan">
                <TextInput
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </FormField>

              <FormField label="No. Referensi / Bukti Transfer">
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
                  placeholder="Keterangan angsuran atau pelunasan..."
                />
              </FormField>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
