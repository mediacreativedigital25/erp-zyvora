import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Building2,
  Download,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  CodeBadge,
  DataTable,
  DetailGrid,
  DetailItem,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextInput,
  TextareaInput,
  type DataColumn,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';
import type { ChartAccountRecord } from './DaftarAkunPanel';

export type FixedAssetCategory =
  | 'PERALATAN'
  | 'KENDARAAN'
  | 'FURNITUR'
  | 'ELEKTRONIK'
  | 'BANGUNAN'
  | 'LAINNYA';

export type DepreciationMethod = 'STRAIGHT_LINE' | 'DECLINING_BALANCE';
export type FixedAssetStatus = 'ACTIVE' | 'FULLY_DEPRECIATED' | 'DISPOSED';

export interface FixedAssetRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  category: FixedAssetCategory;
  acquisitionDate: string;
  acquisitionCost: number;
  salvageValue: number;
  usefulLifeMonths: number;
  depreciationMethod: DepreciationMethod;
  assetAccountId: string;
  assetAccountCode: string;
  assetAccountName: string;
  accumDeprAccountId: string;
  accumDeprAccountCode: string;
  accumDeprAccountName: string;
  deprExpenseAccountId: string;
  deprExpenseAccountCode: string;
  deprExpenseAccountName: string;
  accumulatedDepreciation: number;
  lastDepreciatedPeriod?: string | null;
  location: string;
  serialNumber: string;
  status: FixedAssetStatus;
  disposedAt?: string | null;
  disposalNotes?: string;
  disposalProceeds?: number;
  acquisitionJournalId?: string | null;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface AsetTetapPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const CATEGORY_LABELS: Record<FixedAssetCategory, string> = {
  PERALATAN: 'Peralatan Produksi & Event',
  KENDARAAN: 'Kendaraan Operasional',
  FURNITUR: 'Furnitur & Properti Dekorasi',
  ELEKTRONIK: 'Perangkat Elektronik & IT',
  BANGUNAN: 'Bangunan & Renovasi',
  LAINNYA: 'Aset Tetap Lainnya',
};

const METHOD_LABELS: Record<DepreciationMethod, string> = {
  STRAIGHT_LINE: 'Garis Lurus (Straight Line)',
  DECLINING_BALANCE: 'Saldo Menurun (Declining Balance)',
};

const STATUS_META: Record<
  FixedAssetStatus,
  { label: string; tone: 'success' | 'info' | 'neutral' }
> = {
  ACTIVE: { label: 'Aktif Disusutkan', tone: 'success' },
  FULLY_DEPRECIATED: { label: 'Susut Penuh', tone: 'info' },
  DISPOSED: { label: 'Dilepas / Dihapus', tone: 'neutral' },
};

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function AsetTetapPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: AsetTetapPanelProps) {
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
    'acc-aset-tetap'
  );

  const [assets, setAssets] = useState<FixedAssetRecord[]>([]);
  const [accounts, setAccounts] = useState<ChartAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | FixedAssetCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FixedAssetStatus>('ALL');
  const [page, setPage] = useState(1);

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<FixedAssetRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FixedAssetCategory>('PERALATAN');
  const [acquisitionDate, setAcquisitionDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [acquisitionCost, setAcquisitionCost] = useState('');
  const [salvageValue, setSalvageValue] = useState('0');
  const [usefulLifeMonths, setUsefulLifeMonths] = useState('48');
  const [depreciationMethod, setDepreciationMethod] =
    useState<DepreciationMethod>('STRAIGHT_LINE');
  const [assetAccountId, setAssetAccountId] = useState('');
  const [accumDeprAccountId, setAccumDeprAccountId] = useState('');
  const [deprExpenseAccountId, setDeprExpenseAccountId] = useState('');
  const [location, setLocation] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [postAcquisitionJournal, setPostAcquisitionJournal] = useState(false);
  const [fundingAccountId, setFundingAccountId] = useState('');

  // Detail & Dispose & Delete Modals
  const [detailTarget, setDetailTarget] = useState<FixedAssetRecord | null>(null);
  const [disposeTarget, setDisposeTarget] = useState<FixedAssetRecord | null>(null);
  const [disposalDate, setDisposalDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [disposalProceeds, setDisposalProceeds] = useState('0');
  const [disposalNotes, setDisposalNotes] = useState('');
  const [disposing, setDisposing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FixedAssetRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/accounting/fixed-assets?tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const data = await res.json();
        setAssets(Array.isArray(data.assets) ? data.assets : []);
        setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      }
    } catch {
      onToast('Gagal memuat daftar aset tetap.', 'error');
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const assetCoaOptions = useMemo(
    () => accounts.filter((a) => a.category === 'ASSET' && a.code.startsWith('1-21')),
    [accounts]
  );
  const accumCoaOptions = useMemo(
    () => accounts.filter((a) => a.category === 'ASSET' && a.code.startsWith('1-22')),
    [accounts]
  );
  const expenseCoaOptions = useMemo(
    () => accounts.filter((a) => a.category === 'EXPENSE'),
    [accounts]
  );
  const fundingCoaOptions = useMemo(
    () =>
      accounts.filter(
        (a) =>
          (a.category === 'ASSET' && a.subCategory === 'Kas & Bank') ||
          a.category === 'EQUITY' ||
          a.category === 'LIABILITY'
      ),
    [accounts]
  );

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((a) => {
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q) ||
        a.serialNumber.toLowerCase().includes(q)
      );
    });
  }, [assets, categoryFilter, statusFilter, searchQuery]);

  const pagedAssets = useMemo(() => {
    const start = (page - 1) * 10;
    return filteredAssets.slice(start, start + 10);
  }, [filteredAssets, page]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, categoryFilter, statusFilter]);


  async function openCreateModal() {
    setEditingAsset(null);
    const today = new Date().toISOString().slice(0, 10);
    setAcquisitionDate(today);
    setName('');
    setCategory('PERALATAN');
    setAcquisitionCost('');
    setSalvageValue('0');
    setUsefulLifeMonths('48');
    setDepreciationMethod('STRAIGHT_LINE');
    setLocation('');
    setSerialNumber('');
    setNotes('');
    setPostAcquisitionJournal(false);

    const defAsset =
      assetCoaOptions[0]?.id || accounts.find((a) => a.category === 'ASSET')?.id || '';
    const defAccum = accumCoaOptions[0]?.id || defAsset;
    const defExp =
      expenseCoaOptions.find((a) => a.code === '6-1701')?.id ||
      expenseCoaOptions[0]?.id ||
      '';
    const defFunding =
      fundingCoaOptions.find((a) => a.code === '1-1102')?.id ||
      fundingCoaOptions[0]?.id ||
      '';

    setAssetAccountId(defAsset);
    setAccumDeprAccountId(defAccum);
    setDeprExpenseAccountId(defExp);
    setFundingAccountId(defFunding);

    try {
      const res = await fetch(
        `/api/accounting/fixed-assets/number/generate?acquisitionDate=${encodeURIComponent(
          today
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const data = await res.json();
        setCode(data.code || '');
      }
    } catch {
      setCode('');
    }
    setFormOpen(true);
  }

  function openEditModal(asset: FixedAssetRecord) {
    setEditingAsset(asset);
    setCode(asset.code);
    setName(asset.name);
    setCategory(asset.category);
    setAcquisitionDate(asset.acquisitionDate);
    setAcquisitionCost(String(asset.acquisitionCost));
    setSalvageValue(String(asset.salvageValue));
    setUsefulLifeMonths(String(asset.usefulLifeMonths));
    setDepreciationMethod(asset.depreciationMethod);
    setAssetAccountId(asset.assetAccountId);
    setAccumDeprAccountId(asset.accumDeprAccountId);
    setDeprExpenseAccountId(asset.deprExpenseAccountId);
    setLocation(asset.location);
    setSerialNumber(asset.serialNumber);
    setNotes(asset.notes);
    setPostAcquisitionJournal(false);
    setFormOpen(true);
  }

  async function handleSaveAsset(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const url = editingAsset
        ? `/api/accounting/fixed-assets/${editingAsset.id}`
        : '/api/accounting/fixed-assets';
      const method = editingAsset ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          category,
          acquisitionDate,
          acquisitionCost: Number(acquisitionCost || 0),
          salvageValue: Number(salvageValue || 0),
          usefulLifeMonths: Number(usefulLifeMonths || 12),
          depreciationMethod,
          assetAccountId,
          accumDeprAccountId,
          deprExpenseAccountId,
          location: location.trim(),
          serialNumber: serialNumber.trim(),
          notes: notes.trim(),
          postAcquisitionJournal: !editingAsset && postAcquisitionJournal,
          fundingAccountId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menyimpan aset tetap.', 'error');
        return;
      }
      onToast(
        editingAsset
          ? `Aset ${data.asset?.code} berhasil diperbarui.`
          : `Aset tetap ${data.asset?.code} — ${data.asset?.name} berhasil ditambahkan.`
      );
      setFormOpen(false);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan aset tetap.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDispose() {
    if (!disposeTarget || disposing) return;
    setDisposing(true);
    try {
      const res = await fetch(`/api/accounting/fixed-assets/${disposeTarget.id}/dispose`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          disposedAt: disposalDate,
          disposalProceeds: Number(disposalProceeds || 0),
          disposalNotes: disposalNotes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal melepas aset tetap.', 'error');
        return;
      }
      onToast(`Aset ${disposeTarget.code} berhasil dilepas / dihapusbukukan.`);
      setDisposeTarget(null);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat melepas aset.', 'error');
    } finally {
      setDisposing(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/fixed-assets/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menghapus aset tetap.', 'error');
        return;
      }
      onToast(`Aset ${deleteTarget.code} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menghapus aset.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  function handleExportPdf() {
    if (filteredAssets.length === 0) {
      onToast('Tidak ada data aset tetap untuk diekspor.', 'error');
      return;
    }
    const totalAcquisition = filteredAssets.reduce((sum, a) => sum + (a.acquisitionCost || 0), 0);
    const totalBookValue = filteredAssets.reduce(
      (sum, a) => sum + Math.max(0, (a.acquisitionCost || 0) - (a.accumulatedDepreciation || 0)),
      0
    );

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(15);
    doc.text('DAFTAR ASET TETAP PERUSAHAAN (FIXED ASSETS)', 14, 15);
    doc.setFontSize(9);
    doc.text(
      `Total Aset: ${filteredAssets.length} | Nilai Perolehan: ${formatIdr(
        totalAcquisition
      )} | Nilai Buku Bersih: ${formatIdr(totalBookValue)}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 27,
      head: [
        [
          'Kode Aset',
          'Nama Aset',
          'Kategori',
          'Tgl Perolehan',
          'Umur (Bln)',
          'Harga Perolehan',
          'Akum. Penyusutan',
          'Nilai Buku',
          'Status',
        ],
      ],
      body: filteredAssets.map((a) => [
        a.code,
        a.name,
        CATEGORY_LABELS[a.category],
        a.acquisitionDate,
        `${a.usefulLifeMonths} bln`,
        formatIdr(a.acquisitionCost),
        formatIdr(a.accumulatedDepreciation),
        formatIdr(Math.max(0, a.acquisitionCost - a.accumulatedDepreciation)),
        STATUS_META[a.status].label,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [13, 92, 122] },
    });

    doc.save(`daftar-aset-tetap-${new Date().toISOString().slice(0, 10)}.pdf`);
    onToast('Laporan Daftar Aset Tetap (PDF) berhasil diunduh.');
  }

  const columns: DataColumn<FixedAssetRecord>[] = [
    {
      key: 'code',
      header: 'Kode Aset',
      mono: true,
      render: (r) => <CodeBadge code={r.code} />,
    },
    {
      key: 'name',
      header: 'Nama & Lokasi Aset',
      render: (r) => (
        <div className="min-w-[180px]">
          <p className="font-semibold text-slate-900">{r.name}</p>
          <p className="text-[11px] text-slate-500">
            {CATEGORY_LABELS[r.category]}
            {r.location ? ` · ${r.location}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'acquisitionDate',
      header: 'Tgl Perolehan',
      mono: true,
      render: (r) => <span className="text-slate-600">{r.acquisitionDate}</span>,
    },
    {
      key: 'acquisitionCost',
      header: 'Nilai Perolehan',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="font-semibold text-slate-800">{formatIdr(r.acquisitionCost)}</span>
      ),
    },
    {
      key: 'accumulatedDepreciation',
      header: 'Akum. Susut',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="text-amber-700">{formatIdr(r.accumulatedDepreciation)}</span>
      ),
    },
    {
      key: 'bookValue',
      header: 'Nilai Buku',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="font-bold text-[#0D5C7A]">
          {formatIdr(Math.max(0, r.acquisitionCost - r.accumulatedDepreciation))}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge label={STATUS_META[r.status].label} tone={STATUS_META[r.status].tone} />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <div
          className="inline-flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setDetailTarget(r)}
            className="p-1.5 rounded-md text-slate-500 hover:text-[#0D5C7A] hover:bg-sky-50 transition-colors"
            title="Lihat Detail Aset"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canUpdate && r.status !== 'DISPOSED' && (
            <button
              type="button"
              onClick={() => openEditModal(r)}
              className="p-1.5 rounded-md text-slate-500 hover:text-[#0D5C7A] hover:bg-sky-50 transition-colors"
              title="Ubah Aset"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {canUpdate && r.status !== 'DISPOSED' && (
            <button
              type="button"
              onClick={() => {
                setDisposeTarget(r);
                setDisposalDate(new Date().toISOString().slice(0, 10));
                setDisposalProceeds('0');
                setDisposalNotes('');
              }}
              className="p-1.5 rounded-md text-slate-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
              title="Pelepasan / Hapus Buku Aset"
            >
              <Archive className="w-3.5 h-3.5" />
            </button>
          )}
          {canDelete && r.accumulatedDepreciation === 0 && (
            <button
              type="button"
              onClick={() => setDeleteTarget(r)}
              className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              title="Hapus Permanen"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const monthlyEstimate = useMemo(() => {
    const cost = Number(acquisitionCost || 0);
    const salvage = Number(salvageValue || 0);
    const life = Math.max(1, Number(usefulLifeMonths || 1));
    if (cost <= 0 || salvage >= cost) return 0;
    if (depreciationMethod === 'DECLINING_BALANCE') {
      return Math.round((cost * (2 / (life / 12))) / 12);
    }
    return Math.round((cost - salvage) / life);
  }, [acquisitionCost, salvageValue, usefulLifeMonths, depreciationMethod]);

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <TextInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode, nama, lokasi..."
              className="pl-9"
            />
          </div>

          <SelectInput
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | FixedAssetCategory)}
          >
            <option value="ALL">Semua Kategori</option>
            {(Object.keys(CATEGORY_LABELS) as FixedAssetCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </SelectInput>

          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | FixedAssetStatus)}
          >
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">Aktif Disusutkan</option>
            <option value="FULLY_DEPRECIATED">Susut Penuh</option>
            <option value="DISPOSED">Dilepas / Dihapus</option>
          </SelectInput>
        </div>
        <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
          Total: {filteredAssets.length} aset
        </span>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            onClick={openCreateModal}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Tambah Aset Tetap
          </Button>
        )}
        <Button
          variant="outline"
          onClick={handleExportPdf}
          disabled={filteredAssets.length === 0}
          leftIcon={<Download className="w-3.5 h-3.5" />}
        >
          Ekspor PDF
        </Button>
        <Button
          variant="outline"
          onClick={loadData}
          disabled={loading}
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Segarkan
        </Button>
      </div>

      {/* Table */}
      <DataTable
        data={pagedAssets}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        onRowClick={(r) => setDetailTarget(r)}
        emptyTitle="Belum ada aset tetap terdaftar"
        emptyDescription="Tambahkan aset tetap perusahaan seperti peralatan event, kendaraan, atau perangkat kantor untuk mulai memantau nilai buku dan penyusutannya."
        emptyActionLabel={canCreate ? 'Tambah Aset Tetap' : undefined}
        onEmptyAction={canCreate ? openCreateModal : undefined}
        page={page}
        pageSize={10}
        totalItems={filteredAssets.length}
        onPageChange={setPage}
      />

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingAsset ? `Ubah Aset Tetap (${editingAsset.code})` : 'Tambah Aset Tetap Baru'}
        subtitle="Lengkapi identitas aset, nilai perolehan, umur manfaat, dan akun buku besar"
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button variant="primary" onClick={handleSaveAsset} loading={saving}>
              {editingAsset ? 'Simpan Perubahan' : 'Simpan Aset Tetap'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveAsset} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Kode Aset" required>
              <TextInput
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="AST20261100001"
                disabled={Boolean(editingAsset)}
              />
            </FormField>
            <FormField label="Kategori Aset" required>
              <SelectInput
                value={category}
                onChange={(e) => setCategory(e.target.value as FixedAssetCategory)}
              >
                {(Object.keys(CATEGORY_LABELS) as FixedAssetCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Tanggal Perolehan" required>
              <TextInput
                type="date"
                value={acquisitionDate}
                onChange={(e) => setAcquisitionDate(e.target.value)}
                disabled={Boolean(editingAsset)}
              />
            </FormField>
          </div>

          <FormField label="Nama Aset Tetap" required>
            <TextInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Kamera Cinema Sony FX6 & Lensa Master"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <FormField label="Nilai Perolehan (Rp)" required>
              <TextInput
                type="number"
                value={acquisitionCost}
                onChange={(e) => setAcquisitionCost(e.target.value)}
                placeholder="50000000"
                disabled={Boolean(editingAsset && editingAsset.accumulatedDepreciation > 0)}
              />
            </FormField>
            <FormField label="Nilai Residu / Sisa (Rp)">
              <TextInput
                type="number"
                value={salvageValue}
                onChange={(e) => setSalvageValue(e.target.value)}
                placeholder="0"
                disabled={Boolean(editingAsset && editingAsset.accumulatedDepreciation > 0)}
              />
            </FormField>
            <FormField label="Umur Manfaat (Bulan)" required>
              <TextInput
                type="number"
                value={usefulLifeMonths}
                onChange={(e) => setUsefulLifeMonths(e.target.value)}
                placeholder="48"
                disabled={Boolean(editingAsset && editingAsset.accumulatedDepreciation > 0)}
              />
            </FormField>
            <FormField label="Metode Penyusutan" required>
              <SelectInput
                value={depreciationMethod}
                onChange={(e) => setDepreciationMethod(e.target.value as DepreciationMethod)}
                disabled={Boolean(editingAsset && editingAsset.accumulatedDepreciation > 0)}
              >
                <option value="STRAIGHT_LINE">Garis Lurus</option>
                <option value="DECLINING_BALANCE">Saldo Menurun</option>
              </SelectInput>
            </FormField>
          </div>

          {monthlyEstimate > 0 && (
            <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-xs text-[#0D5C7A] flex items-center justify-between">
              <span>Estimasi Penyusutan Bulanan:</span>
              <span className="font-bold font-mono-tabular">{formatIdr(monthlyEstimate)} / bulan</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Akun Aset (COA)" required>
              <SelectInput
                value={assetAccountId}
                onChange={(e) => setAssetAccountId(e.target.value)}
                disabled={Boolean(editingAsset)}
              >
                {(assetCoaOptions.length > 0 ? assetCoaOptions : accounts).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Akun Akumulasi Penyusutan" required>
              <SelectInput
                value={accumDeprAccountId}
                onChange={(e) => setAccumDeprAccountId(e.target.value)}
                disabled={Boolean(editingAsset)}
              >
                {(accumCoaOptions.length > 0 ? accumCoaOptions : accounts).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Akun Beban Penyusutan" required>
              <SelectInput
                value={deprExpenseAccountId}
                onChange={(e) => setDeprExpenseAccountId(e.target.value)}
                disabled={Boolean(editingAsset)}
              >
                {(expenseCoaOptions.length > 0 ? expenseCoaOptions : accounts).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Lokasi Penyimpanan / Penempatan">
              <TextInput
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Contoh: Gudang Produksi Utama"
              />
            </FormField>
            <FormField label="Nomor Seri / Plat Kendaraan">
              <TextInput
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Contoh: SN-2026-001"
              />
            </FormField>
          </div>

          {!editingAsset && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postAcquisitionJournal}
                  onChange={(e) => setPostAcquisitionJournal(e.target.checked)}
                  className="rounded border-slate-300 text-[#0D5C7A] focus:ring-[#0D5C7A]"
                />
                Buat Jurnal Perolehan Aset Tetap secara otomatis di Jurnal Umum
              </label>
              {postAcquisitionJournal && (
                <FormField label="Akun Sumber Dana / Kredit">
                  <SelectInput
                    value={fundingAccountId}
                    onChange={(e) => setFundingAccountId(e.target.value)}
                  >
                    {fundingCoaOptions.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
              )}
            </div>
          )}

          <FormField label="Catatan Tambahan">
            <TextareaInput
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Spesifikasi, kondisi, atau detail garansi aset..."
            />
          </FormField>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Detail Aset — ${detailTarget.code}` : 'Detail Aset'}
        subtitle={detailTarget?.name}
        maxWidth="max-w-2xl"
        footer={
          <Button variant="outline" onClick={() => setDetailTarget(null)}>
            Tutup
          </Button>
        }
      >
        {detailTarget && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <CodeBadge code={detailTarget.code} />
              <StatusBadge
                label={STATUS_META[detailTarget.status].label}
                tone={STATUS_META[detailTarget.status].tone}
              />
            </div>

            <DetailGrid cols={3}>
              <DetailItem label="Kategori" value={CATEGORY_LABELS[detailTarget.category]} />
              <DetailItem label="Tanggal Perolehan" value={detailTarget.acquisitionDate} mono />
              <DetailItem
                label="Umur Manfaat"
                value={`${detailTarget.usefulLifeMonths} Bulan`}
                mono
              />
              <DetailItem
                label="Nilai Perolehan"
                value={formatIdr(detailTarget.acquisitionCost)}
                mono
              />
              <DetailItem
                label="Nilai Residu"
                value={formatIdr(detailTarget.salvageValue)}
                mono
              />
              <DetailItem
                label="Metode Penyusutan"
                value={METHOD_LABELS[detailTarget.depreciationMethod]}
              />
              <DetailItem
                label="Akumulasi Penyusutan"
                value={formatIdr(detailTarget.accumulatedDepreciation)}
                mono
              />
              <DetailItem
                label="Nilai Buku Saat Ini"
                value={formatIdr(
                  Math.max(
                    0,
                    detailTarget.acquisitionCost - detailTarget.accumulatedDepreciation
                  )
                )}
                mono
              />
              <DetailItem
                label="Periode Susut Terakhir"
                value={detailTarget.lastDepreciatedPeriod || 'Belum Pernah'}
                mono
              />
              <DetailItem label="Lokasi" value={detailTarget.location} />
              <DetailItem label="No. Seri / Plat" value={detailTarget.serialNumber} mono />
              <DetailItem
                label="Akun Aset COA"
                value={`${detailTarget.assetAccountCode} — ${detailTarget.assetAccountName}`}
              />
              <DetailItem
                label="Akun Akumulasi COA"
                value={`${detailTarget.accumDeprAccountCode} — ${detailTarget.accumDeprAccountName}`}
              />
              <DetailItem
                label="Akun Beban Penyusutan"
                value={`${detailTarget.deprExpenseAccountCode} — ${detailTarget.deprExpenseAccountName}`}
              />
            </DetailGrid>

            {detailTarget.status === 'DISPOSED' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs space-y-1 text-amber-900">
                <p className="font-bold">Informasi Pelepasan Aset</p>
                <p>Tanggal Pelepasan: {detailTarget.disposedAt}</p>
                <p>Nilai Pelepasan/Penjualan: {formatIdr(detailTarget.disposalProceeds || 0)}</p>
                {detailTarget.disposalNotes && <p>Catatan: {detailTarget.disposalNotes}</p>}
              </div>
            )}

            {detailTarget.notes && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                <p className="font-semibold text-slate-800 mb-0.5">Catatan:</p>
                <p>{detailTarget.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Dispose Modal */}
      <Modal
        open={Boolean(disposeTarget)}
        onClose={() => setDisposeTarget(null)}
        title="Pelepasan / Penghapusan Buku Aset"
        subtitle={disposeTarget ? `${disposeTarget.code} — ${disposeTarget.name}` : undefined}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setDisposeTarget(null)} disabled={disposing}>
              Batal
            </Button>
            <Button variant="danger" onClick={handleConfirmDispose} loading={disposing}>
              Konfirmasi Pelepasan Aset
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Aset yang dilepas akan ditandai berstatus <strong>Dilepas / Dihapus</strong> dan tidak
            akan diikutsertakan pada perhitungan penyusutan periode berikutnya.
          </p>
          <FormField label="Tanggal Pelepasan" required>
            <TextInput
              type="date"
              value={disposalDate}
              onChange={(e) => setDisposalDate(e.target.value)}
            />
          </FormField>
          <FormField label="Nilai Penjualan / Pelepasan (Rp)">
            <TextInput
              type="number"
              value={disposalProceeds}
              onChange={(e) => setDisposalProceeds(e.target.value)}
              placeholder="0"
            />
          </FormField>
          <FormField label="Alasan / Catatan Pelepasan">
            <TextareaInput
              rows={2}
              value={disposalNotes}
              onChange={(e) => setDisposalNotes(e.target.value)}
              placeholder="Contoh: Aset dijual atau rusak total"
            />
          </FormField>
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Aset Tetap"
        subtitle="Konfirmasi penghapusan data master aset"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Batal
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete} loading={deleting}>
              Ya, Hapus Aset
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <p className="text-xs text-slate-600">
            Apakah Anda yakin ingin menghapus aset{' '}
            <strong className="text-slate-900">
              {deleteTarget.code} — {deleteTarget.name}
            </strong>
            ? Tindakan ini tidak dapat dibatalkan.
          </p>
        )}
      </Modal>
    </div>
  );
}
