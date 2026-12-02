import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Button,
  CheckboxField,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';

export type CashBankAccountType = 'KAS' | 'BANK' | 'E_WALLET';
export type CashBankStatus = 'ACTIVE' | 'INACTIVE';

export interface CashBankAccountRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  accountName: string;
  accountType: CashBankAccountType;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  branchName: string;
  currency: string;
  openingBalance: number;
  openingBalanceDate: string;
  currentBalance: number;
  isDefault: boolean;
  status: CashBankStatus;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CashBankTransactionRecord {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  transactionCode: string;
  transactionDate: string;
  direction: 'IN' | 'OUT';
  sourceType: string;
  referenceCode: string;
  description: string;
  amount: number;
  balanceAfter: number;
  createdBy: string;
  createdAt: string;
}

interface CashBankSummary {
  totalBalance: number;
  totalKas: number;
  totalBank: number;
  totalEwallet: number;
  activeCount: number;
}

interface CashBankPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const TYPE_LABELS: Record<CashBankAccountType, string> = {
  KAS: 'Kas Tunai',
  BANK: 'Rekening Bank',
  E_WALLET: 'Dompet Digital / QRIS',
};

const SOURCE_LABELS: Record<string, string> = {
  OPENING_BALANCE: 'Saldo Awal',
  RECEIPT: 'Penerimaan',
  EXPENSE: 'Pengeluaran',
  PAYABLE_PAYMENT: 'Pembayaran Utang',
  TRANSFER_IN: 'Transfer Masuk',
  TRANSFER_OUT: 'Transfer Keluar',
  ADJUSTMENT: 'Penyesuaian',
};

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function CashBankPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: CashBankPanelProps) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'fin-kas-bank'
  );
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [accounts, setAccounts] = useState<CashBankAccountRecord[]>([]);
  const [summary, setSummary] = useState<CashBankSummary>({
    totalBalance: 0,
    totalKas: 0,
    totalBank: 0,
    totalEwallet: 0,
    activeCount: 0,
  });
  const [loading, setLoading] = useState(false);

  // Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState(10);

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<CashBankAccountRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [accountType, setAccountType] = useState<CashBankAccountType>('BANK');
  const [accountName, setAccountName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [branchName, setBranchName] = useState('');
  const [openingBalance, setOpeningBalance] = useState<string>('0');
  const [openingBalanceDate, setOpeningBalanceDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [isDefault, setIsDefault] = useState(false);
  const [status, setStatus] = useState<CashBankStatus>('ACTIVE');
  const [notes, setNotes] = useState('');

  // Mutation ledger modal state
  const [mutationAccount, setMutationAccount] = useState<CashBankAccountRecord | null>(null);
  const [mutations, setMutations] = useState<CashBankTransactionRecord[]>([]);
  const [loadingMutations, setLoadingMutations] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustDirection, setAdjustDirection] = useState<'IN' | 'OUT'>('IN');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustDate, setAdjustDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [adjustDesc, setAdjustDesc] = useState('');
  const [adjustRef, setAdjustRef] = useState('');
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<CashBankAccountRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/finance/accounts?tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setAccounts(Array.isArray(json.accounts) ? json.accounts : []);
        if (json.summary) {
          setSummary(json.summary);
        }
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (typeFilter !== 'ALL' && acc.accountType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && acc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        acc.code.toLowerCase().includes(q) ||
        acc.accountName.toLowerCase().includes(q) ||
        acc.bankName.toLowerCase().includes(q) ||
        acc.accountNumber.toLowerCase().includes(q) ||
        acc.accountHolderName.toLowerCase().includes(q)
      );
    });
  }, [accounts, searchQuery, typeFilter, statusFilter]);

  async function openCreateModal() {
    setEditingAccount(null);
    setAccountType('BANK');
    setAccountName('');
    setBankName('');
    setAccountNumber('');
    setAccountHolderName('');
    setBranchName('');
    setOpeningBalance('0');
    setOpeningBalanceDate(new Date().toISOString().slice(0, 10));
    setIsDefault(false);
    setStatus('ACTIVE');
    setNotes('');
    setCode('KB-001');
    setFormOpen(true);

    try {
      const res = await fetch(
        `/api/finance/accounts/number/generate?tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.code) setCode(String(json.code));
      }
    } catch {
      // fallback code already set
    }
  }

  function openEditModal(acc: CashBankAccountRecord) {
    setEditingAccount(acc);
    setCode(acc.code);
    setAccountType(acc.accountType);
    setAccountName(acc.accountName);
    setBankName(acc.bankName);
    setAccountNumber(acc.accountNumber);
    setAccountHolderName(acc.accountHolderName);
    setBranchName(acc.branchName);
    setOpeningBalance(String(acc.openingBalance ?? 0));
    setOpeningBalanceDate(acc.openingBalanceDate || new Date().toISOString().slice(0, 10));
    setIsDefault(acc.isDefault);
    setStatus(acc.status);
    setNotes(acc.notes || '');
    setFormOpen(true);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (!accountName.trim()) {
      onToast('Nama akun Kas & Bank wajib diisi.', 'error');
      return;
    }
    if (accountType === 'BANK' && (!bankName.trim() || !accountNumber.trim())) {
      onToast('Nama Bank dan Nomor Rekening wajib diisi untuk akun bertipe Bank.', 'error');
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingAccount
        ? `/api/finance/accounts/${editingAccount.id}`
        : '/api/finance/accounts';
      const method = editingAccount ? 'PUT' : 'POST';

      const payload: Record<string, unknown> = {
        code: code.trim().toUpperCase(),
        accountType,
        accountName: accountName.trim(),
        bankName:
          accountType === 'KAS'
            ? 'Kas Tunai'
            : bankName.trim() || (accountType === 'E_WALLET' ? 'Dompet Digital' : ''),
        accountNumber: accountType === 'KAS' ? '-' : accountNumber.trim(),
        accountHolderName: accountHolderName.trim(),
        branchName: branchName.trim(),
        isDefault,
        status,
        notes: notes.trim(),
      };

      if (!editingAccount) {
        payload.openingBalance = Number(openingBalance) || 0;
        payload.openingBalanceDate = openingBalanceDate;
      }

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menyimpan akun Kas & Bank.', 'error');
        return;
      }

      onToast(
        editingAccount
          ? `Akun ${data.account?.code || code} berhasil diperbarui.`
          : `Akun ${data.account?.code || code} — ${accountName.trim()} berhasil ditambahkan.`
      );
      setFormOpen(false);
      await loadAccounts();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan akun Kas & Bank.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function openMutationModal(acc: CashBankAccountRecord) {
    setMutationAccount(acc);
    setAdjustOpen(false);
    setAdjustDirection('IN');
    setAdjustAmount('');
    setAdjustDate(new Date().toISOString().slice(0, 10));
    setAdjustDesc('');
    setAdjustRef('');
    setLoadingMutations(true);

    try {
      const res = await fetch(`/api/finance/accounts/${acc.id}/mutations`, {
        headers: scopeHeaders,
      });
      if (res.ok) {
        const json = await res.json();
        if (json.account) setMutationAccount(json.account);
        setMutations(Array.isArray(json.mutations) ? json.mutations : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingMutations(false);
    }
  }

  async function handleSubmitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!mutationAccount || submittingAdjust) return;

    const amt = Number(adjustAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onToast('Nominal penyesuaian harus lebih besar dari 0.', 'error');
      return;
    }
    if (!adjustDesc.trim()) {
      onToast('Keterangan mutasi wajib diisi.', 'error');
      return;
    }

    setSubmittingAdjust(true);
    try {
      const res = await fetch(`/api/finance/accounts/${mutationAccount.id}/adjust`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          direction: adjustDirection,
          amount: amt,
          transactionDate: adjustDate,
          description: adjustDesc.trim(),
          referenceCode: adjustRef.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal mencatat penyesuaian saldo.', 'error');
        return;
      }

      onToast(
        `Mutasi ${data.mutation?.transactionCode || ''} berhasil dicatat pada ${
          mutationAccount.accountName
        }.`
      );
      setAdjustOpen(false);
      setAdjustAmount('');
      setAdjustDesc('');
      setAdjustRef('');
      await Promise.all([loadAccounts(), openMutationModal(data.account || mutationAccount)]);
    } catch {
      onToast('Terjadi kesalahan jaringan saat mencatat penyesuaian saldo.', 'error');
    } finally {
      setSubmittingAdjust(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/finance/accounts/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menghapus akun Kas & Bank.', 'error');
        return;
      }
      onToast(`Akun ${deleteTarget.code} — ${deleteTarget.accountName} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadAccounts();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menghapus akun.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">


      {/* Filter Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari kode akun (KB-...), nama akun, nama bank, no rekening, atau atas nama..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              className="w-full sm:w-44"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="ALL">Semua Tipe Akun</option>
              <option value="KAS">Kas Tunai</option>
              <option value="BANK">Rekening Bank</option>
              <option value="E_WALLET">Dompet Digital / QRIS</option>
            </SelectInput>

            <SelectInput
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="INACTIVE">Nonaktif</option>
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

      {/* Standalone Tombol Tambah Akun (kiri, di antara Filter Card & Tabel) */}
      {canCreate && (
        <div className="flex items-center justify-start">
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={openCreateModal}
          >
            Tambah Akun Kas &amp; Bank
          </Button>
        </div>
      )}

      {/* Tabel Daftar Akun Kas & Bank */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">Kode Akun</th>
                <th className="px-4 py-3">Nama Akun</th>
                <th className="px-4 py-3">Bank &amp; No. Rekening</th>
                <th className="px-4 py-3 text-right">Saldo Awal</th>
                <th className="px-4 py-3 text-right">Saldo Saat Ini</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar akun Kas &amp; Bank...
                  </td>
                </tr>
              ) : filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    {accounts.length === 0
                      ? 'Belum ada akun Kas & Bank. Klik Tambah Akun Kas & Bank untuk memulai.'
                      : 'Tidak ada akun yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredAccounts.slice(0, pageSize).map((acc, idx) => (
                  <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openMutationModal(acc)}
                        className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline"
                      >
                        {acc.code}
                      </button>
                      {acc.isDefault && (
                        <span className="block text-[10px] font-semibold text-emerald-700">
                          Akun Utama
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900 block">
                        {acc.accountName}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {TYPE_LABELS[acc.accountType]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {acc.accountType === 'KAS' ? (
                        <span className="text-slate-600">
                          Kas Tunai{acc.branchName ? ` · ${acc.branchName}` : ''}
                        </span>
                      ) : (
                        <>
                          <span className="font-medium text-slate-800 block">
                            {acc.bankName || '-'}{' '}
                            {acc.accountNumber && acc.accountNumber !== '-' && (
                              <span className="font-mono-tabular text-[#0D5C7A]">
                                ({acc.accountNumber})
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {[acc.accountHolderName, acc.branchName].filter(Boolean).join(' · ') ||
                              '-'}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-slate-600 whitespace-nowrap">
                      {formatIdr(acc.openingBalance)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-bold text-[#0D5C7A] whitespace-nowrap">
                      {formatIdr(acc.currentBalance)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={acc.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                        tone={acc.status === 'ACTIVE' ? 'success' : 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openMutationModal(acc)}
                          className="px-2 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors"
                          title="Lihat Mutasi & Buku Kas"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Mutasi
                        </button>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openEditModal(acc)}
                            className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-md transition-colors"
                            title="Edit Akun"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(acc)}
                            className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md transition-colors"
                            title="Hapus Akun"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
            {filteredAccounts.length === 0 ? 0 : 1} –{' '}
            {Math.min(pageSize, filteredAccounts.length)}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredAccounts.length}</strong> akun
        </div>
      </div>

      {/* Modal Tambah / Edit Akun Kas & Bank */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={
          editingAccount
            ? `Edit Akun Kas & Bank — ${editingAccount.code}`
            : 'Tambah Akun Kas & Bank Baru'
        }
        subtitle="Kelola rekening bank perusahaan, kas tunai, atau dompet digital untuk transaksi keuangan."
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setFormOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="cash-bank-form"
              variant="primary"
              loading={saving}
            >
              {editingAccount ? 'Simpan Perubahan' : 'Simpan Akun'}
            </Button>
          </div>
        }
      >
        <form id="cash-bank-form" onSubmit={handleSaveAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Kode Akun" required>
              <TextInput
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                readOnly={Boolean(editingAccount)}
                mono
                placeholder="KB-001"
                className={editingAccount ? 'bg-slate-50 font-semibold text-[#0D5C7A]' : ''}
              />
            </FormField>

            <FormField label="Tipe Akun" required>
              <SelectInput
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as CashBankAccountType)}
              >
                <option value="BANK">Rekening Bank</option>
                <option value="KAS">Kas Tunai</option>
                <option value="E_WALLET">Dompet Digital / QRIS</option>
              </SelectInput>
            </FormField>

            <FormField label="Nama Akun Kas / Bank" required className="sm:col-span-2">
              <TextInput
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Contoh: Bank BCA Operasional Utama atau Kas Kecil Jakarta"
              />
            </FormField>

            {accountType !== 'KAS' && (
              <>
                <FormField
                  label={accountType === 'BANK' ? 'Nama Bank' : 'Nama Penyedia / Platform'}
                  required={accountType === 'BANK'}
                >
                  <TextInput
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder={
                      accountType === 'BANK'
                        ? 'Contoh: Bank BCA, Bank Mandiri, BRI'
                        : 'Contoh: Midtrans QRIS, GoPay Merchant, OVO'
                    }
                  />
                </FormField>

                <FormField
                  label={accountType === 'BANK' ? 'Nomor Rekening' : 'Nomor Akun / Merchant ID'}
                  required={accountType === 'BANK'}
                >
                  <TextInput
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Contoh: 5220481920"
                    mono
                  />
                </FormField>
              </>
            )}

            <FormField label="Atas Nama Pemilik">
              <TextInput
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="Contoh: PT Hizaki Wedding Planner"
              />
            </FormField>

            <FormField label="Kantor Cabang / Lokasi">
              <TextInput
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Contoh: KCU Sudirman Jakarta"
              />
            </FormField>

            {!editingAccount && (
              <>
                <FormField label="Saldo Awal (IDR)" required>
                  <TextInput
                    type="number"
                    min={0}
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    mono
                  />
                </FormField>

                <FormField label="Tanggal Saldo Awal" required>
                  <TextInput
                    type="date"
                    value={openingBalanceDate}
                    onChange={(e) => setOpeningBalanceDate(e.target.value)}
                    mono
                  />
                </FormField>
              </>
            )}

            <FormField label="Status Akun">
              <SelectInput
                value={status}
                onChange={(e) => setStatus(e.target.value as CashBankStatus)}
              >
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
              </SelectInput>
            </FormField>

            <div className="flex items-end pb-2">
              <CheckboxField
                label="Jadikan Akun Utama Penerimaan"
                description="Otomatis diprioritaskan saat mencatat penerimaan pembayaran."
                checked={isDefault}
                onChange={setIsDefault}
              />
            </div>

            <FormField label="Catatan" className="sm:col-span-2">
              <TextareaInput
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Keterangan tambahan penggunaan akun kas/rekening..."
              />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Modal Detail & Mutasi Buku Kas/Bank */}
      <Modal
        open={Boolean(mutationAccount)}
        onClose={() => setMutationAccount(null)}
        title={
          mutationAccount
            ? `Buku Mutasi — ${mutationAccount.code} (${mutationAccount.accountName})`
            : 'Buku Mutasi Kas & Bank'
        }
        subtitle={
          mutationAccount
            ? `${TYPE_LABELS[mutationAccount.accountType]} · ${mutationAccount.bankName}${
                mutationAccount.accountNumber && mutationAccount.accountNumber !== '-'
                  ? ` (${mutationAccount.accountNumber})`
                  : ''
              }`
            : undefined
        }
        maxWidth="max-w-3xl"
        footer={
          <div className="flex items-center justify-end w-full">
            <Button type="button" variant="outline" onClick={() => setMutationAccount(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        {mutationAccount && (
          <div className="space-y-4 text-xs text-slate-800">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] text-slate-500 block">Saldo Saat Ini</span>
                <p className="text-lg font-bold font-mono-tabular text-[#0D5C7A]">
                  {formatIdr(mutationAccount.currentBalance)}
                </p>
                <p className="text-[11px] text-slate-500">
                  Saldo Awal: <span className="font-mono-tabular">{formatIdr(mutationAccount.openingBalance)}</span>
                  {' · '}
                  Atas Nama: {mutationAccount.accountHolderName || '-'}
                </p>
              </div>
              {canUpdate && mutationAccount.status === 'ACTIVE' && (
                <Button
                  type="button"
                  size="sm"
                  variant={adjustOpen ? 'outline' : 'secondary'}
                  onClick={() => setAdjustOpen((prev) => !prev)}
                >
                  {adjustOpen ? 'Tutup Form Mutasi' : 'Catat Penyesuaian / Setor-Tarik'}
                </Button>
              )}
            </div>

            {adjustOpen && (
              <form
                onSubmit={handleSubmitAdjustment}
                className="p-4 bg-white border border-slate-200 rounded-xl space-y-3"
              >
                <h4 className="text-xs font-bold text-slate-800">
                  Catat Penyesuaian / Mutasi Saldo Manual
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <FormField label="Jenis Mutasi" required>
                    <SelectInput
                      value={adjustDirection}
                      onChange={(e) => setAdjustDirection(e.target.value as 'IN' | 'OUT')}
                    >
                      <option value="IN">Dana Masuk (Tambah Saldo)</option>
                      <option value="OUT">Dana Keluar (Kurangi Saldo)</option>
                    </SelectInput>
                  </FormField>

                  <FormField label="Nominal (IDR)" required>
                    <TextInput
                      type="number"
                      min={1}
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      placeholder="0"
                      mono
                    />
                  </FormField>

                  <FormField label="Tanggal Mutasi" required>
                    <TextInput
                      type="date"
                      value={adjustDate}
                      onChange={(e) => setAdjustDate(e.target.value)}
                      mono
                    />
                  </FormField>

                  <FormField label="Keterangan Mutasi" required className="sm:col-span-2">
                    <TextInput
                      value={adjustDesc}
                      onChange={(e) => setAdjustDesc(e.target.value)}
                      placeholder="Contoh: Setoran modal kas kecil / Biaya administrasi bank"
                    />
                  </FormField>

                  <FormField label="No. Referensi (Opsional)">
                    <TextInput
                      value={adjustRef}
                      onChange={(e) => setAdjustRef(e.target.value)}
                      placeholder="Ref dokumen..."
                      mono
                    />
                  </FormField>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAdjustOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    loading={submittingAdjust}
                  >
                    Simpan Mutasi
                  </Button>
                </div>
              </form>
            )}

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-500">
                  <tr>
                    <th className="p-2.5">Tanggal</th>
                    <th className="p-2.5">No Transaksi</th>
                    <th className="p-2.5">Keterangan</th>
                    <th className="p-2.5 text-right">Masuk</th>
                    <th className="p-2.5 text-right">Keluar</th>
                    <th className="p-2.5 text-right">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingMutations ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        Memuat riwayat mutasi...
                      </td>
                    </tr>
                  ) : mutations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        Belum ada mutasi tercatat pada akun ini.
                      </td>
                    </tr>
                  ) : (
                    mutations.map((m) => (
                      <tr key={m.id}>
                        <td className="p-2.5 font-mono-tabular whitespace-nowrap text-slate-600">
                          {m.transactionDate}
                        </td>
                        <td className="p-2.5 font-mono-tabular whitespace-nowrap">
                          <span className="font-semibold text-slate-800 block">
                            {m.transactionCode}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {SOURCE_LABELS[m.sourceType] || m.sourceType}
                          </span>
                        </td>
                        <td className="p-2.5 text-slate-700">{m.description}</td>
                        <td className="p-2.5 text-right font-mono-tabular text-emerald-700 whitespace-nowrap">
                          {m.direction === 'IN' ? (
                            <span className="inline-flex items-center gap-1">
                              <ArrowDownLeft className="w-3 h-3" />
                              {formatIdr(m.amount)}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono-tabular text-rose-700 whitespace-nowrap">
                          {m.direction === 'OUT' ? (
                            <span className="inline-flex items-center gap-1">
                              <ArrowUpRight className="w-3 h-3" />
                              {formatIdr(m.amount)}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                          {formatIdr(m.balanceAfter)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Hapus Akun */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Akun Kas & Bank"
        subtitle="Akun yang sudah memiliki mutasi transaksi tidak dapat dihapus dan hanya dapat dinonaktifkan."
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deleting}
              onClick={handleConfirmDelete}
            >
              Ya, Hapus Akun
            </Button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-xs text-slate-700 leading-relaxed">
            Apakah Anda yakin ingin menghapus akun{' '}
            <strong className="font-mono-tabular text-slate-900">{deleteTarget.code}</strong> —{' '}
            <strong>{deleteTarget.accountName}</strong>?
          </p>
        )}
      </Modal>
    </div>
  );
}
