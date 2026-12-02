import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';

export type AccountCategory =
  | 'ASSET'
  | 'LIABILITY'
  | 'EQUITY'
  | 'REVENUE'
  | 'COGS'
  | 'EXPENSE';

export type NormalBalance = 'DEBIT' | 'CREDIT';
export type AccountStatus = 'ACTIVE' | 'INACTIVE';

export interface ChartAccountRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  category: AccountCategory;
  subCategory: string;
  normalBalance: NormalBalance;
  parentId: string | null;
  isHeader: boolean;
  openingBalance: number;
  currentBalance: number;
  linkedCashBankAccountId?: string | null;
  isSystem: boolean;
  status: AccountStatus;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface DaftarAkunPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const CATEGORY_META: Record<
  AccountCategory,
  { codePrefix: string; label: string; shortLabel: string; defaultNormal: NormalBalance }
> = {
  ASSET: { codePrefix: '1', label: 'Aset / Harta', shortLabel: '1 · Aset', defaultNormal: 'DEBIT' },
  LIABILITY: {
    codePrefix: '2',
    label: 'Liabilitas / Kewajiban',
    shortLabel: '2 · Liabilitas',
    defaultNormal: 'CREDIT',
  },
  EQUITY: {
    codePrefix: '3',
    label: 'Ekuitas / Modal',
    shortLabel: '3 · Ekuitas',
    defaultNormal: 'CREDIT',
  },
  REVENUE: {
    codePrefix: '4',
    label: 'Pendapatan',
    shortLabel: '4 · Pendapatan',
    defaultNormal: 'CREDIT',
  },
  COGS: {
    codePrefix: '5',
    label: 'Beban Pokok (HPP)',
    shortLabel: '5 · HPP',
    defaultNormal: 'DEBIT',
  },
  EXPENSE: {
    codePrefix: '6',
    label: 'Beban Operasional',
    shortLabel: '6 · Beban',
    defaultNormal: 'DEBIT',
  },
};

const SUB_CATEGORY_SUGGESTIONS: Record<AccountCategory, string[]> = {
  ASSET: ['Kas & Bank', 'Piutang', 'Persediaan', 'Uang Muka', 'Aset Tetap', 'Akumulasi Penyusutan'],
  LIABILITY: ['Utang Lancar', 'Pendapatan Diterima Dimuka', 'Utang Pajak', 'Beban Akrual', 'Utang Jangka Panjang'],
  EQUITY: ['Modal', 'Prive / Dividen', 'Laba Ditahan', 'Tutup Buku'],
  REVENUE: ['Pendapatan Usaha', 'Pendapatan Lainnya', 'Diskon & Retur Penjualan'],
  COGS: ['HPP Event', 'HPP Barang & Material', 'HPP Jasa'],
  EXPENSE: ['Beban SDM', 'Beban Operasional', 'Beban Kendaraan', 'Beban Administrasi', 'Beban Keuangan', 'Beban Penyusutan'],
};

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function DaftarAkunPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: DaftarAkunPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'acc-daftar-akun'
  );

  const [accounts, setAccounts] = useState<ChartAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AccountCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'HEADER' | 'DETAIL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AccountStatus>('ALL');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<ChartAccountRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [category, setCategory] = useState<AccountCategory>('ASSET');
  const [isHeader, setIsHeader] = useState(false);
  const [parentId, setParentId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [normalBalance, setNormalBalance] = useState<NormalBalance>('DEBIT');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [status, setStatus] = useState<AccountStatus>('ACTIVE');
  const [description, setDescription] = useState('');

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<ChartAccountRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/accounting/accounts?tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setAccounts(Array.isArray(json.accounts) ? json.accounts : []);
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

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  // Compute hierarchy depth & rolled-up balance for header accounts
  const depthMap = useMemo(() => {
    const map = new Map<string, number>();
    const getDepth = (acc: ChartAccountRecord, visited = new Set<string>()): number => {
      if (map.has(acc.id)) return map.get(acc.id)!;
      if (!acc.parentId || visited.has(acc.id)) {
        map.set(acc.id, 0);
        return 0;
      }
      const parent = accountMap.get(acc.parentId);
      if (!parent) {
        map.set(acc.id, 0);
        return 0;
      }
      visited.add(acc.id);
      const d = Math.min(3, getDepth(parent, visited) + 1);
      map.set(acc.id, d);
      return d;
    };
    for (const acc of accounts) getDepth(acc);
    return map;
  }, [accounts, accountMap]);

  const headerRollupMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const acc of accounts) {
      if (acc.isHeader) map.set(acc.id, 0);
    }
    for (const acc of accounts) {
      if (acc.isHeader) continue;
      let curParentId = acc.parentId;
      const seen = new Set<string>();
      while (curParentId && !seen.has(curParentId)) {
        seen.add(curParentId);
        const parent = accountMap.get(curParentId);
        if (!parent) break;
        const sign = parent.normalBalance === acc.normalBalance ? 1 : -1;
        map.set(
          curParentId,
          (map.get(curParentId) || 0) + Number(acc.currentBalance || 0) * sign
        );
        curParentId = parent.parentId;
      }
    }
    return map;
  }, [accounts, accountMap]);

  const countsByCategory = useMemo(() => {
    const counts: Record<'ALL' | AccountCategory, number> = {
      ALL: accounts.length,
      ASSET: 0,
      LIABILITY: 0,
      EQUITY: 0,
      REVENUE: 0,
      COGS: 0,
      EXPENSE: 0,
    };
    for (const acc of accounts) {
      counts[acc.category] = (counts[acc.category] || 0) + 1;
    }
    return counts;
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (categoryFilter !== 'ALL' && acc.category !== categoryFilter) return false;
      if (typeFilter === 'HEADER' && !acc.isHeader) return false;
      if (typeFilter === 'DETAIL' && acc.isHeader) return false;
      if (statusFilter !== 'ALL' && acc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        acc.code.toLowerCase().includes(q) ||
        acc.name.toLowerCase().includes(q) ||
        acc.subCategory.toLowerCase().includes(q) ||
        acc.description.toLowerCase().includes(q)
      );
    });
  }, [accounts, categoryFilter, typeFilter, statusFilter, searchQuery]);

  const headerOptionsForModal = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.isHeader &&
          a.category === category &&
          (!editingAccount || a.id !== editingAccount.id)
      ),
    [accounts, category, editingAccount]
  );

  async function fetchSuggestedCode(cat: AccountCategory, pId?: string) {
    try {
      const res = await fetch(
        `/api/accounting/accounts/number/generate?tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}&category=${encodeURIComponent(
          cat
        )}&parentId=${encodeURIComponent(pId || '')}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.code) setCode(String(json.code));
      }
    } catch {
      // ignore transient error
    }
  }

  async function openCreateModal(presetCategory?: AccountCategory, presetParent?: ChartAccountRecord) {
    const targetCategory = presetParent?.category || presetCategory || (categoryFilter !== 'ALL' ? categoryFilter : 'ASSET');
    const targetParentId = presetParent?.id || '';
    setEditingAccount(null);
    setCategory(targetCategory);
    setIsHeader(false);
    setParentId(targetParentId);
    setCode(`${CATEGORY_META[targetCategory].codePrefix}-1101`);
    setName('');
    setSubCategory(
      presetParent?.subCategory && presetParent.subCategory !== 'Induk Aset'
        ? presetParent.subCategory
        : SUB_CATEGORY_SUGGESTIONS[targetCategory][0] || ''
    );
    setNormalBalance(CATEGORY_META[targetCategory].defaultNormal);
    setOpeningBalance('0');
    setStatus('ACTIVE');
    setDescription('');
    setFormOpen(true);

    await fetchSuggestedCode(targetCategory, targetParentId);
  }

  function openEditModal(acc: ChartAccountRecord) {
    setEditingAccount(acc);
    setCategory(acc.category);
    setIsHeader(acc.isHeader);
    setParentId(acc.parentId || '');
    setCode(acc.code);
    setName(acc.name);
    setSubCategory(acc.subCategory);
    setNormalBalance(acc.normalBalance);
    setOpeningBalance(String(acc.openingBalance ?? 0));
    setStatus(acc.status);
    setDescription(acc.description || '');
    setFormOpen(true);
  }

  async function handleSubmitAccount(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (!code.trim() || !name.trim()) {
      onToast('Kode akun dan nama akun wajib diisi.', 'error');
      return;
    }

    const openingNum = isHeader ? 0 : Number(openingBalance || 0);
    if (!Number.isFinite(openingNum) || openingNum < 0) {
      onToast('Saldo awal harus berupa angka >= 0.', 'error');
      return;
    }

    setSaving(true);
    try {
      const url = editingAccount
        ? `/api/accounting/accounts/${editingAccount.id}`
        : '/api/accounting/accounts';
      const method = editingAccount ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          category,
          subCategory: subCategory.trim(),
          normalBalance,
          parentId: parentId || null,
          isHeader,
          openingBalance: openingNum,
          status,
          description: description.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menyimpan akun akuntansi.', 'error');
        return;
      }

      onToast(
        editingAccount
          ? `Akun ${data.account?.code || code} berhasil diperbarui.`
          : `Akun ${data.account?.code || code} — ${data.account?.name || name} berhasil ditambahkan.`
      );
      setFormOpen(false);
      await loadAccounts();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan akun.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/accounts/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menghapus akun akuntansi.', 'error');
        return;
      }
      onToast(`Akun ${deleteTarget.code} — ${deleteTarget.name} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadAccounts();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menghapus akun.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  function handleExportCsv() {
    if (filteredAccounts.length === 0) {
      onToast('Tidak ada data akun untuk diekspor ke CSV.', 'error');
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines: string[] = [
      [
        'Kode Akun',
        'Nama Akun',
        'Kategori',
        'Sub Kategori',
        'Tipe',
        'Saldo Normal',
        'Saldo Awal (Rp)',
        'Saldo Berjalan (Rp)',
        'Status',
        'Keterangan',
      ]
        .map(esc)
        .join(','),
    ];

    filteredAccounts.forEach((acc) => {
      const bal = acc.isHeader
        ? headerRollupMap.get(acc.id) || 0
        : Number(acc.currentBalance || 0);
      lines.push(
        [
          acc.code,
          acc.name,
          CATEGORY_META[acc.category].label,
          acc.subCategory,
          acc.isHeader ? 'Header' : 'Detail',
          acc.normalBalance === 'DEBIT' ? 'Debit' : 'Kredit',
          acc.openingBalance,
          bal,
          acc.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif',
          acc.description,
        ]
          .map(esc)
          .join(',')
      );
    });

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daftar-akun-coa-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast('Daftar Akun (CSV) berhasil diunduh.');
  }

  function handleExportPdf() {
    if (filteredAccounts.length === 0) {
      onToast('Tidak ada data akun untuk diekspor ke PDF.', 'error');
      return;
    }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const stamp = new Date().toISOString().slice(0, 10);

    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text('DAFTAR AKUN AKUNTANSI (CHART OF ACCOUNTS)', 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Kategori: ${
        categoryFilter === 'ALL' ? 'Semua Kategori' : CATEGORY_META[categoryFilter].label
      }   |   Total: ${filteredAccounts.length} Akun   |   Dicetak: ${stamp}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'Kode Akun',
          'Nama Akun',
          'Kategori',
          'Sub Kategori',
          'Tipe',
          'Saldo Normal',
          'Saldo Berjalan',
          'Status',
        ],
      ],
      body: filteredAccounts.map((acc) => {
        const depth = depthMap.get(acc.id) || 0;
        const indent = depth > 0 ? `${'  '.repeat(depth)}` : '';
        const bal = acc.isHeader
          ? headerRollupMap.get(acc.id) || 0
          : Number(acc.currentBalance || 0);
        return [
          acc.code,
          `${indent}${acc.name}`,
          CATEGORY_META[acc.category].label,
          acc.subCategory,
          acc.isHeader ? 'Induk (Header)' : 'Detail',
          acc.normalBalance === 'DEBIT' ? 'Debit' : 'Kredit',
          formatIdr(bal),
          acc.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif',
        ];
      }),
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
      headStyles: { fillColor: [13, 92, 122], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 24 },
        6: { halign: 'right' },
      },
    });

    doc.save(`daftar-akun-coa-${stamp}.pdf`);
    onToast('Daftar Akun (PDF) berhasil diunduh.');
  }

  return (
    <div className="space-y-4">
      {/* Category Segmented Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Semua Akun' },
              { id: 'ASSET', label: '1 · Aset' },
              { id: 'LIABILITY', label: '2 · Liabilitas' },
              { id: 'EQUITY', label: '3 · Ekuitas' },
              { id: 'REVENUE', label: '4 · Pendapatan' },
              { id: 'COGS', label: '5 · HPP' },
              { id: 'EXPENSE', label: '6 · Beban' },
            ] as const
          ).map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0D5C7A] text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono-tabular text-[11px] ${
                    active ? 'text-sky-100' : 'text-slate-400'
                  }`}
                >
                  ({countsByCategory[tab.id]})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari kode akun (1-1101...), nama akun, sub kategori, atau keterangan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              className="w-full sm:w-48"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'HEADER' | 'DETAIL')}
            >
              <option value="ALL">Semua Jenis Akun</option>
              <option value="HEADER">Akun Induk (Header)</option>
              <option value="DETAIL">Akun Detail (Posting)</option>
            </SelectInput>

            <SelectInput
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AccountStatus)}
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="INACTIVE">Nonaktif</option>
            </SelectInput>
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => openCreateModal()}
          >
            Tambah Akun
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<FileSpreadsheet className="w-3.5 h-3.5" />}
          onClick={handleExportCsv}
        >
          Export CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<Download className="w-3.5 h-3.5" />}
          onClick={handleExportPdf}
        >
          Export PDF
        </Button>
      </div>

      {/* Chart of Accounts Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-28">Kode Akun</th>
                <th className="px-4 py-3">Nama Akun</th>
                <th className="px-4 py-3">Kategori &amp; Pos</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Saldo Normal</th>
                <th className="px-4 py-3 text-right">Saldo Berjalan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar akun akuntansi...
                  </td>
                </tr>
              ) : filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Tidak ada akun akuntansi yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const depth = depthMap.get(acc.id) || 0;
                  const rolledBalance = acc.isHeader
                    ? headerRollupMap.get(acc.id) || 0
                    : Number(acc.currentBalance || 0);
                  const hasChildren = accounts.some((c) => c.parentId === acc.id);
                  const indentClass =
                    categoryFilter === 'ALL' && !searchQuery.trim() && typeFilter === 'ALL'
                      ? depth === 1
                        ? 'pl-7'
                        : depth >= 2
                        ? 'pl-11'
                        : ''
                      : '';

                  return (
                    <tr
                      key={acc.id}
                      className={`transition-colors ${
                        acc.isHeader
                          ? 'bg-slate-50/70 hover:bg-slate-100/70 font-semibold'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono-tabular font-bold text-[#0D5C7A] whitespace-nowrap">
                        {acc.code}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className={indentClass}>
                          <span
                            className={`block ${
                              acc.isHeader ? 'text-slate-900 font-bold' : 'text-slate-800 font-medium'
                            }`}
                          >
                            {acc.name}
                          </span>
                          {acc.description && (
                            <span
                              className="text-[11px] font-normal text-slate-500 block max-w-[340px] truncate"
                              title={acc.description}
                            >
                              {acc.description}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-medium text-slate-800 block">
                          {CATEGORY_META[acc.category].label}
                        </span>
                        <span className="text-[11px] font-normal text-slate-500">
                          {acc.subCategory}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold ${
                            acc.isHeader ? 'text-[#0D5C7A]' : 'text-slate-600'
                          }`}
                        >
                          {acc.isHeader ? 'Induk (Header)' : 'Detail (Posting)'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            acc.normalBalance === 'DEBIT'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {acc.normalBalance === 'DEBIT' ? 'Debit' : 'Kredit'}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono-tabular whitespace-nowrap ${
                          acc.isHeader ? 'font-bold text-slate-700' : 'font-semibold text-slate-900'
                        }`}
                      >
                        {formatIdr(rolledBalance)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusBadge
                          label={acc.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                          tone={acc.status === 'ACTIVE' ? 'success' : 'neutral'}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {canCreate || canUpdate || canDelete ? (
                          <div className="inline-flex items-center gap-1">
                            {canCreate && acc.isHeader && (
                              <button
                                type="button"
                                onClick={() => openCreateModal(acc.category, acc)}
                                className="p-1.5 bg-slate-50 hover:bg-sky-50 text-slate-600 hover:text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md transition-colors cursor-pointer"
                                title={`Tambah Sub-Akun di bawah ${acc.name}`}
                              >
                                <FolderPlus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canUpdate && (
                              <button
                                type="button"
                                onClick={() => openEditModal(acc)}
                                className="p-1.5 bg-slate-50 hover:bg-sky-50 text-slate-600 hover:text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md transition-colors cursor-pointer"
                                title="Edit Akun"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDelete && !acc.isSystem && !hasChildren && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(acc)}
                                className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md transition-colors cursor-pointer"
                                title="Hapus Akun"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Menampilkan <strong className="text-slate-800">{filteredAccounts.length}</strong> dari{' '}
            <strong className="text-slate-800">{accounts.length}</strong> akun akuntansi
          </span>
          <span>
            Akun bertipe <strong className="text-[#0D5C7A]">Detail (Posting)</strong> dapat
            digunakan langsung di Jurnal Umum, Buku Besar, dan Tutup Buku.
          </span>
        </div>
      </div>

      {/* Modal Tambah / Edit Akun */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingAccount ? `Edit Akun — ${editingAccount.code}` : 'Tambah Akun Akuntansi'}
        subtitle="Kelola struktur kode akun (Chart of Accounts) untuk pencatatan jurnal dan laporan keuangan."
        maxWidth="max-w-xl"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button type="button" variant="primary" loading={saving} onClick={handleSubmitAccount}>
              {editingAccount ? 'Simpan Perubahan' : 'Simpan Akun'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmitAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Kategori Akun" required>
              <SelectInput
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as AccountCategory;
                  setCategory(nextCat);
                  setParentId('');
                  setNormalBalance(CATEGORY_META[nextCat].defaultNormal);
                  setSubCategory(SUB_CATEGORY_SUGGESTIONS[nextCat][0] || '');
                  if (!editingAccount) {
                    fetchSuggestedCode(nextCat, '');
                  }
                }}
              >
                {Object.entries(CATEGORY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.codePrefix} — {meta.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Jenis Akun" required>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg h-[38px] items-center">
                <button
                  type="button"
                  onClick={() => setIsHeader(false)}
                  className={`h-full text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    !isHeader ? 'bg-[#0D5C7A] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Detail (Posting)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsHeader(true);
                    setOpeningBalance('0');
                  }}
                  className={`h-full text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    isHeader ? 'bg-white text-[#0D5C7A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Induk (Header)
                </button>
              </div>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Akun Induk (Opsional)">
              <SelectInput
                value={parentId}
                onChange={(e) => {
                  const nextParent = e.target.value;
                  setParentId(nextParent);
                  if (!editingAccount) {
                    fetchSuggestedCode(category, nextParent);
                  }
                }}
              >
                <option value="">-- Tanpa Induk (Level Utama) --</option>
                {headerOptionsForModal.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.code} — {h.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Kode Akun" required>
              <TextInput
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Contoh: 1-1103"
                mono
                className="font-bold text-[#0D5C7A]"
              />
            </FormField>
          </div>

          <FormField label="Nama Akun" required>
            <TextInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Bank Mandiri Operasional atau Beban Promosi"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Sub Kategori / Pos Klasifikasi">
              <TextInput
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                list="coa-subcat-list"
                placeholder="Contoh: Kas & Bank, Piutang, Beban SDM"
              />
              <datalist id="coa-subcat-list">
                {(SUB_CATEGORY_SUGGESTIONS[category] || []).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </FormField>

            <FormField label="Saldo Normal" required>
              <SelectInput
                value={normalBalance}
                onChange={(e) => setNormalBalance(e.target.value as NormalBalance)}
              >
                <option value="DEBIT">Debit</option>
                <option value="CREDIT">Kredit</option>
              </SelectInput>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Saldo Awal (Rp)">
              <TextInput
                type="number"
                min={0}
                step="1"
                value={isHeader ? '0' : openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                disabled={isHeader}
                mono
                className="text-right"
              />
            </FormField>

            <FormField label="Status Akun" required>
              <SelectInput
                value={status}
                onChange={(e) => setStatus(e.target.value as AccountStatus)}
              >
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
              </SelectInput>
            </FormField>
          </div>

          <FormField label="Keterangan / Fungsi Akun">
            <TextareaInput
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Penjelasan penggunaan akun ini pada jurnal transaksi..."
            />
          </FormField>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Akun Akuntansi"
        subtitle={
          deleteTarget ? `${deleteTarget.code} — ${deleteTarget.name}` : undefined
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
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
          </>
        }
      >
        <p className="text-xs text-slate-600">
          Akun yang sudah dihapus tidak dapat dikembalikan. Apakah Anda yakin ingin menghapus akun{' '}
          <strong className="text-slate-900">
            {deleteTarget?.code} — {deleteTarget?.name}
          </strong>
          ?
        </p>
      </Modal>
    </div>
  );
}
