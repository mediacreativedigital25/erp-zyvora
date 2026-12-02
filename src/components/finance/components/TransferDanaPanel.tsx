import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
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
import type { CashBankAccountRecord, CashBankAccountType } from './CashBankPanel';
import { TransferDanaCreatePage } from './TransferDanaCreatePage';

export type FundTransferStatus = 'POSTED' | 'VOID';

export interface FundTransferRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string;
  transferDate: string;
  fromAccountId: string;
  fromAccountCode: string;
  fromAccountName: string;
  fromAccountType: CashBankAccountType;
  toAccountId: string;
  toAccountCode: string;
  toAccountName: string;
  toAccountType: CashBankAccountType;
  amount: number;
  adminFee: number;
  totalOutAmount: number;
  transferMethod: string;
  referenceNumber: string;
  notes: string;
  outTransactionId: string;
  outTransactionCode: string;
  inTransactionId: string;
  inTransactionCode: string;
  feeTransactionId?: string;
  feeTransactionCode?: string;
  status: FundTransferStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface TransferDanaPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  isCreating?: boolean;
  onCreateModeChange?: (creating: boolean) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const ACCOUNT_TYPE_LABELS: Record<CashBankAccountType, string> = {
  KAS: 'Kas Tunai',
  BANK: 'Rekening Bank',
  E_WALLET: 'Dompet Digital / QRIS',
};

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function TransferDanaPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  isCreating = false,
  onCreateModeChange,
  onToast,
}: TransferDanaPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const { canCreate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'fin-transfer-dana'
  );

  const [transfers, setTransfers] = useState<FundTransferRecord[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountRecord[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Filter state
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FundTransferStatus>('ALL');
  const [pageSize, setPageSize] = useState(10);

  // Detail & Void modals
  const [detailModal, setDetailModal] = useState<FundTransferRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<FundTransferRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [trfRes, accRes, bizRes] = await Promise.all([
        fetch(
          `/api/finance/transfers?tenantId=${encodeURIComponent(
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
        fetch('/api/organization-structure/businesses', {
          headers: scopeHeaders,
        }),
      ]);

      if (trfRes.ok) {
        const tj = await trfRes.json();
        setTransfers(Array.isArray(tj.transfers) ? tj.transfers : []);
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

  const filteredTransfers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transfers.filter((trf) => {
      if (statusFilter !== 'ALL' && trf.status !== statusFilter) return false;
      if (
        businessFilter !== 'ALL' &&
        trf.businessUnitId !== businessFilter &&
        trf.businessId !== businessFilter
      ) {
        return false;
      }
      if (
        accountFilter !== 'ALL' &&
        trf.fromAccountId !== accountFilter &&
        trf.toAccountId !== accountFilter
      ) {
        return false;
      }
      if (dateFrom && trf.transferDate < dateFrom) return false;
      if (dateTo && trf.transferDate > dateTo) return false;
      if (!q) return true;
      return (
        trf.code.toLowerCase().includes(q) ||
        trf.fromAccountName.toLowerCase().includes(q) ||
        trf.fromAccountCode.toLowerCase().includes(q) ||
        trf.toAccountName.toLowerCase().includes(q) ||
        trf.toAccountCode.toLowerCase().includes(q) ||
        trf.transferMethod.toLowerCase().includes(q) ||
        trf.referenceNumber.toLowerCase().includes(q) ||
        trf.notes.toLowerCase().includes(q)
      );
    });
  }, [
    transfers,
    statusFilter,
    businessFilter,
    accountFilter,
    dateFrom,
    dateTo,
    searchQuery,
  ]);

  async function handleOpenCreatePage() {
    await loadData();
    onCreateModeChange?.(true);
  }

  async function handleConfirmVoid() {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/finance/transfers/${voidTarget.id}/void`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ voidReason: voidReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal membatalkan transfer dana.', 'error');
        return;
      }

      onToast(
        `Transfer dana ${voidTarget.code} berhasil dibatalkan dan saldo kedua akun telah dikembalikan.`
      );
      setVoidTarget(null);
      setVoidReason('');
      if (detailModal && detailModal.id === voidTarget.id && data.transfer) {
        setDetailModal(data.transfer);
      }
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat membatalkan transfer dana.', 'error');
    } finally {
      setVoiding(false);
    }
  }

  if (isCreating) {
    return (
      <TransferDanaCreatePage
        tenantId={tenantId}
        businessId={businessId}
        accounts={accounts}
        businesses={businesses}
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
              placeholder="Cari no transfer (TRF...), akun asal/tujuan, metode, atau no. referensi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              className="w-full sm:w-44"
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
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
            >
              <option value="ALL">Semua Akun Kas &amp; Bank</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} — {acc.accountName}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | FundTransferStatus)}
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

      {/* Standalone Tombol Catat Transfer Dana */}
      {canCreate && (
        <div className="flex items-center justify-start">
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleOpenCreatePage}
          >
            Catat Transfer Dana
          </Button>
        </div>
      )}

      {/* Tabel Daftar Transfer Dana */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">No Transfer</th>
                <th className="px-4 py-3">Unit Bisnis (Order By)</th>
                <th className="px-4 py-3">Dari Akun (Sumber)</th>
                <th className="px-4 py-3">Ke Akun (Tujuan)</th>
                <th className="px-4 py-3">Metode &amp; Referensi</th>
                <th className="px-4 py-3 text-right">Nominal Transfer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar transfer dana...
                  </td>
                </tr>
              ) : filteredTransfers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    {transfers.length === 0
                      ? 'Belum ada transaksi transfer dana internal. Klik Catat Transfer Dana untuk memindahkan saldo antar akun Kas & Bank.'
                      : 'Tidak ada data transfer dana yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredTransfers.slice(0, pageSize).map((trf, idx) => (
                  <tr key={trf.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailModal(trf)}
                        className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline cursor-pointer"
                      >
                        {trf.code}
                      </button>
                      <span className="block text-[11px] font-mono-tabular text-slate-400">
                        {trf.transferDate}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 block">
                        {trf.businessUnitName ||
                          businesses.find(
                            (b) => b.businessId === (trf.businessUnitId || trf.businessId)
                          )?.businessName ||
                          'Hizaki Wedding Planner'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">
                        <span className="font-mono-tabular text-[#0D5C7A]">
                          {trf.fromAccountCode}
                        </span>{' '}
                        — {trf.fromAccountName}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {ACCOUNT_TYPE_LABELS[trf.fromAccountType] || trf.fromAccountType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">
                        <span className="font-mono-tabular text-emerald-700">
                          {trf.toAccountCode}
                        </span>{' '}
                        — {trf.toAccountName}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {ACCOUNT_TYPE_LABELS[trf.toAccountType] || trf.toAccountType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 block">{trf.transferMethod}</span>
                      <span className="text-[11px] text-slate-500 font-mono-tabular">
                        {trf.referenceNumber ? `Ref: ${trf.referenceNumber}` : 'Tanpa referensi'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span className="font-mono-tabular font-bold text-[#0D5C7A] block">
                        {formatIdr(trf.amount)}
                      </span>
                      {trf.adminFee > 0 && (
                        <span className="text-[11px] font-mono-tabular text-slate-500 block">
                          + Admin: {formatIdr(trf.adminFee)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={trf.status === 'VOID' ? 'Dibatalkan' : 'Tercatat'}
                        tone={trf.status === 'VOID' ? 'danger' : 'success'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailModal(trf)}
                          className="px-2 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="Lihat Detail Transfer Dana"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                        {canDelete && trf.status === 'POSTED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidReason('');
                              setVoidTarget(trf);
                            }}
                            className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md transition-colors cursor-pointer"
                            title="Batalkan Transfer Dana"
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
            {filteredTransfers.length === 0 ? 0 : 1} –{' '}
            {Math.min(pageSize, filteredTransfers.length)}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredTransfers.length}</strong> transaksi
          transfer dana
        </div>
      </div>

      {/* Modal Detail Transfer Dana */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Detail Transfer Dana — ${detailModal.code}` : 'Detail Transfer Dana'}
        subtitle={
          detailModal ? `Mutasi Internal Antar Akun · Tanggal ${detailModal.transferDate}` : undefined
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
                    Batalkan Transfer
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
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <p className="text-slate-500">Unit Bisnis (Order By)</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {detailModal.businessUnitName || 'Unit Bisnis Utama'}
                </p>
              </div>
              <StatusBadge
                label={detailModal.status === 'VOID' ? 'Dibatalkan' : 'Tercatat'}
                tone={detailModal.status === 'VOID' ? 'danger' : 'success'}
              />
            </div>

            {/* Flow Akun Asal -> Tujuan */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-center bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div>
                <p className="text-[11px] text-slate-500">Dari Akun (Sumber)</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  <span className="font-mono-tabular text-[#0D5C7A]">
                    {detailModal.fromAccountCode}
                  </span>{' '}
                  — {detailModal.fromAccountName}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {ACCOUNT_TYPE_LABELS[detailModal.fromAccountType] || detailModal.fromAccountType} ·
                  Mutasi <span className="font-mono-tabular">{detailModal.outTransactionCode}</span>
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 hidden sm:block" />
              <div>
                <p className="text-[11px] text-slate-500">Ke Akun (Tujuan)</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  <span className="font-mono-tabular text-emerald-700">
                    {detailModal.toAccountCode}
                  </span>{' '}
                  — {detailModal.toAccountName}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {ACCOUNT_TYPE_LABELS[detailModal.toAccountType] || detailModal.toAccountType} ·
                  Mutasi <span className="font-mono-tabular">{detailModal.inTransactionCode}</span>
                </p>
              </div>
            </div>

            {/* Rincian Nominal */}
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="flex items-center justify-between px-4 py-2.5">
                <span className="text-slate-500">Nominal Transfer Masuk Tujuan</span>
                <strong className="font-mono-tabular text-emerald-700">
                  {formatIdr(detailModal.amount)}
                </strong>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <span className="text-slate-500">
                  Biaya Admin Bank
                  {detailModal.feeTransactionCode ? (
                    <span className="ml-1.5 font-mono-tabular text-[11px] text-slate-400">
                      ({detailModal.feeTransactionCode})
                    </span>
                  ) : null}
                </span>
                <span className="font-mono-tabular font-medium text-slate-800">
                  {formatIdr(detailModal.adminFee)}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50">
                <span className="font-semibold text-slate-700">Total Keluar dari Akun Sumber</span>
                <strong className="font-mono-tabular text-sm text-[#0D5C7A]">
                  {formatIdr(detailModal.totalOutAmount)}
                </strong>
              </div>
            </div>

            {/* Metadata Tambahan */}
            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div>
                <span className="text-slate-500 block">Metode Transfer</span>
                <span className="font-medium text-slate-900">{detailModal.transferMethod}</span>
              </div>
              <div>
                <span className="text-slate-500 block">No. Referensi</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {detailModal.referenceNumber || '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Dicatat Oleh</span>
                <span className="font-medium text-slate-900">{detailModal.createdBy}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Catatan</span>
                <span className="text-slate-700">{detailModal.notes || '-'}</span>
              </div>
            </div>

            {detailModal.status === 'VOID' && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 space-y-1">
                <p className="font-semibold">Transaksi Dibatalkan</p>
                <p>
                  Alasan: {detailModal.voidReason || 'Tidak ada catatan alasan'} · Oleh:{' '}
                  {detailModal.voidedBy || '-'}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Void Transfer Dana */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => !voiding && setVoidTarget(null)}
        title="Batalkan Transfer Dana"
        subtitle={
          voidTarget
            ? `${voidTarget.code} · ${voidTarget.fromAccountName} → ${voidTarget.toAccountName}`
            : undefined
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setVoidTarget(null)}
              disabled={voiding}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={voiding}
              onClick={handleConfirmVoid}
            >
              Ya, Batalkan Transfer
            </Button>
          </>
        }
      >
        {voidTarget && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-1">
              <p className="font-semibold">Mutasi kedua akun akan dibalikkan</p>
              <p>
                Saldo <strong>{voidTarget.fromAccountName}</strong> akan dikembalikan sebesar{' '}
                <strong className="font-mono-tabular">{formatIdr(voidTarget.totalOutAmount)}</strong>{' '}
                dan saldo <strong>{voidTarget.toAccountName}</strong> akan dikurangi{' '}
                <strong className="font-mono-tabular">{formatIdr(voidTarget.amount)}</strong>.
              </p>
            </div>

            <FormField label="Alasan Pembatalan (Opsional)">
              <TextInput
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: Salah pilih rekening tujuan atau salah nominal"
              />
            </FormField>
          </div>
        )}
      </Modal>
    </div>
  );
}
