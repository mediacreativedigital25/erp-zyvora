import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  RadioGroup,
  SelectInput,
  StatusBadge,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';

export type CashCategoryType = 'OPERATIONAL' | 'VENDOR_EVENT' | 'GENERAL';

export interface CashCategoryRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  groupName: string; // Pos Induk (misal: "Operasional", "Kendaraan", "Vendor & Event", dsb.)
  sourceType: CashCategoryType;
  description: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

interface MasterKasPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const COMMON_GROUPS = [
  'Operasional',
  'Kendaraan',
  'Vendor & Event',
  'SDM & Tim',
  'Umum & Administrasi',
];

const SOURCE_TYPE_OPTIONS = [
  { value: 'ALL', label: 'Semua Tipe' },
  { value: 'OPERATIONAL', label: 'Operasional' },
  { value: 'VENDOR_EVENT', label: 'Vendor & Event' },
  { value: 'GENERAL', label: 'Umum / Semua' },
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Semua Status' },
  { value: 'ACTIVE', label: 'Aktif' },
  { value: 'INACTIVE', label: 'Nonaktif' },
];

export function MasterKasPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: MasterKasPanelProps) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'fin-master-kas'
  );
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [categories, setCategories] = useState<CashCategoryRecord[]>([]);
  const [availableGroups, setAvailableGroups] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [sourceTypeFilter, setSourceTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Form Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CashCategoryRecord | null>(null);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    groupName: 'Operasional',
    sourceType: 'OPERATIONAL' as CashCategoryType,
    description: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });
  const [saving, setSaving] = useState(false);

  // Delete Modal State
  const [deleteTarget, setDeleteTarget] = useState<CashCategoryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Reset defaults state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/finance/categories?tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}`,
        { headers: scopeHeaders }
      );
      if (!res.ok) throw new Error('Gagal memuat daftar master kas.');
      const data = await res.json();
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      if (Array.isArray(data.groups)) {
        setAvailableGroups(data.groups);
      }
    } catch {
      onToast('Gagal memuat master kas dari server.', 'error');
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filtered categories
  const filteredCategories = useMemo(() => {
    return categories.filter((cat) => {
      if (groupFilter !== 'ALL' && cat.groupName !== groupFilter) {
        return false;
      }
      if (sourceTypeFilter !== 'ALL') {
        if (sourceTypeFilter === 'GENERAL' && cat.sourceType !== 'GENERAL') return false;
        if (sourceTypeFilter !== 'GENERAL' && cat.sourceType !== sourceTypeFilter && cat.sourceType !== 'GENERAL') {
          return false;
        }
      }
      if (statusFilter !== 'ALL' && cat.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchCode = (cat.code || '').toLowerCase().includes(q);
        const matchName = (cat.name || '').toLowerCase().includes(q);
        const matchGroup = (cat.groupName || '').toLowerCase().includes(q);
        const matchDesc = (cat.description || '').toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchGroup && !matchDesc) return false;
      }
      return true;
    });
  }, [categories, groupFilter, sourceTypeFilter, statusFilter, searchQuery]);

  // Combined group options for filter
  const groupFilterOptions = useMemo(() => {
    const set = new Set([...COMMON_GROUPS, ...availableGroups]);
    categories.forEach((c) => {
      if (c.groupName) set.add(c.groupName);
    });
    return [
      { value: 'ALL', label: 'Semua Pos Induk' },
      ...Array.from(set).map((g) => ({ value: g, label: g })),
    ];
  }, [availableGroups, categories]);

  // Open Create Modal
  async function handleOpenCreate() {
    setEditingCategory(null);
    let nextCode = 'KAS-001';
    try {
      const res = await fetch(
        `/api/finance/categories/number/generate?groupName=Operasional`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.code) nextCode = json.code;
      }
    } catch {
      // ignore fallback
    }

    setFormData({
      code: nextCode,
      name: '',
      groupName: 'Operasional',
      sourceType: 'OPERATIONAL',
      description: '',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  }

  // Open Edit Modal
  function handleOpenEdit(cat: CashCategoryRecord) {
    setEditingCategory(cat);
    setFormData({
      code: cat.code,
      name: cat.name,
      groupName: cat.groupName,
      sourceType: cat.sourceType,
      description: cat.description || '',
      status: cat.status,
    });
    setModalOpen(true);
  }

  // Handle Save
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (!formData.name.trim() || formData.name.trim().length < 2) {
      onToast('Nama kategori kas wajib diisi (min. 2 karakter).', 'error');
      return;
    }
    if (!formData.groupName.trim() || formData.groupName.trim().length < 2) {
      onToast('Pos Induk / Kelompok wajib diisi (contoh: Operasional, Kendaraan).', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code: formData.code.trim(),
        name: formData.name.trim(),
        groupName: formData.groupName.trim(),
        sourceType: formData.sourceType,
        description: formData.description.trim(),
        status: formData.status,
      };

      const url = editingCategory
        ? `/api/finance/categories/${editingCategory.id}`
        : '/api/finance/categories';
      const method = editingCategory ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menyimpan kategori kas.', 'error');
        return;
      }

      onToast(
        editingCategory
          ? `Kategori kas "${formData.name}" berhasil diperbarui.`
          : `Kategori kas "${formData.name}" berhasil ditambahkan.`
      );
      setModalOpen(false);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan kategori kas.', 'error');
    } finally {
      setSaving(false);
    }
  }

  // Handle Delete
  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/finance/categories/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menghapus kategori kas.', 'error');
        return;
      }

      onToast(data.message || `Kategori kas "${deleteTarget.name}" berhasil dihapus.`);
      setDeleteTarget(null);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menghapus kategori kas.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  // Handle Reset Defaults
  async function handleConfirmReset() {
    if (resetting) return;
    setResetting(true);
    try {
      const res = await fetch('/api/finance/categories/reset-defaults', {
        method: 'POST',
        headers: scopeHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal mengatur ulang master kas.', 'error');
        return;
      }
      onToast('Master kas berhasil diatur ulang ke kategori standar bawaan.');
      setResetModalOpen(false);
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat reset master kas.', 'error');
    } finally {
      setResetting(false);
    }
  }

  // Badge helper for Group Name
  const getGroupBadge = (group: string) => {
    const g = (group || '').toLowerCase();
    if (g.includes('kendaraan')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          🚗 {group}
        </span>
      );
    }
    if (g.includes('operasional')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
          🏢 {group}
        </span>
      );
    }
    if (g.includes('vendor') || g.includes('event')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200">
          🎉 {group}
        </span>
      );
    }
    if (g.includes('sdm') || g.includes('tim')) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
          👥 {group}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
        📁 {group}
      </span>
    );
  };

  const getSourceTypeLabel = (st: CashCategoryType) => {
    switch (st) {
      case 'OPERATIONAL':
        return 'Operasional';
      case 'VENDOR_EVENT':
        return 'Vendor & Event';
      case 'GENERAL':
      default:
        return 'Umum / Semua';
    }
  };

  return (
    <div className="space-y-4">
      {/* Information Banner */}
      <div className="bg-gradient-to-r from-sky-50 to-indigo-50/50 border border-sky-100 rounded-xl p-4 flex items-start gap-3 text-slate-700 shadow-xs">
        <div className="w-8 h-8 rounded-lg bg-[#0D5C7A]/10 text-[#0D5C7A] flex items-center justify-center shrink-0 mt-0.5">
          <Layers className="w-4 h-4" />
        </div>
        <div className="space-y-1 text-xs leading-relaxed">
          <p className="font-semibold text-slate-900">
            Pengaturan Master Pos &amp; Kategori Pengeluaran Kas
          </p>
          <p className="text-slate-600">
            Kategori di bawah ini menentukan pemetaan pos biaya ke kelompok induknya (contoh:{' '}
            <span className="font-semibold text-slate-800">Claim Expense ATK</span> →{' '}
            <span className="font-semibold text-emerald-800 bg-emerald-100/70 px-1.5 py-0.5 rounded">
              Operasional
            </span>
            , <span className="font-semibold text-slate-800">BBM</span> →{' '}
            <span className="font-semibold text-amber-800 bg-amber-100/70 px-1.5 py-0.5 rounded">
              Kendaraan
            </span>
            ). Seluruh pos berstatus <span className="text-emerald-700 font-semibold">Aktif</span>{' '}
            akan langsung diterapkan sebagai opsi pilihan pada formulir{' '}
            <span className="font-semibold text-[#0D5C7A]">Catat Pengeluaran</span>.
          </p>
        </div>
      </div>

      {/* Filter Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari kategori, kode, pos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Filter Pos Induk */}
            <SelectInput
              className="w-full sm:w-44"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
            >
              {groupFilterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>

            {/* Filter Tipe Penerapan */}
            <SelectInput
              className="w-full sm:w-40"
              value={sourceTypeFilter}
              onChange={(e) => setSourceTypeFilter(e.target.value)}
            >
              {SOURCE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>

            {/* Filter Status */}
            <SelectInput
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>

            {(searchQuery ||
              groupFilter !== 'ALL' ||
              sourceTypeFilter !== 'ALL' ||
              statusFilter !== 'ALL') && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setGroupFilter('ALL');
                  setSourceTypeFilter('ALL');
                  setStatusFilter('ALL');
                }}
              >
                Reset Filter
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Standalone Tombol Aksi (Kiri, di antara Filter Card & Tabel sesuai UI Foundation) */}
      {(canCreate || canUpdate) && (
        <div className="flex flex-wrap items-center justify-start gap-2">
          {canCreate && (
            <Button
              type="button"
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={handleOpenCreate}
            >
              Tambah Kategori Kas
            </Button>
          )}
          {canUpdate && (
            <Button
              type="button"
              variant="outline"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={() => setResetModalOpen(true)}
              title="Atur ulang ke daftar kategori standar"
            >
              Reset Bawaan
            </Button>
          )}
        </div>
      )}

      {/* Categories Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4 w-28">Kode</th>
                <th className="py-3 px-4 min-w-[200px]">Nama Kategori Pengeluaran</th>
                <th className="py-3 px-4 min-w-[150px]">Pos Induk / Kelompok</th>
                <th className="py-3 px-4 w-36">Tipe Pengeluaran</th>
                <th className="py-3 px-4 min-w-[220px]">Keterangan</th>
                <th className="py-3 px-4 w-24 text-center">Status</th>
                <th className="py-3 px-4 w-28 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Memuat data master kas...
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <p className="font-medium">Tidak ada kategori kas yang cocok.</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Coba sesuaikan kata kunci pencarian atau filter yang dipilih.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat, idx) => (
                  <tr key={cat.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-center text-slate-400 font-mono-tabular">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#0D5C7A]">
                      {cat.code}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{cat.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">{getGroupBadge(cat.groupName)}</td>
                    <td className="py-3 px-4 text-slate-600">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                        {getSourceTypeLabel(cat.sourceType)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px] leading-relaxed">
                      {cat.description || '-'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <StatusBadge
                        tone={cat.status === 'ACTIVE' ? 'success' : 'neutral'}
                        label={cat.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                      />
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(cat)}
                            className="p-1.5 text-slate-500 hover:text-[#0D5C7A] hover:bg-slate-100 rounded-lg transition-colors"
                            title="Ubah Kategori"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cat)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Hapus Kategori"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!canUpdate && !canDelete && (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Info */}
        <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 flex items-center justify-between text-xs text-slate-500">
          <span>
            Menampilkan <strong className="text-slate-700">{filteredCategories.length}</strong>{' '}
            dari <strong className="text-slate-700">{categories.length}</strong> total kategori kas
          </span>
          <span className="text-[11px] text-slate-400">
            Terhubung langsung ke Formulir Transaksi Pengeluaran
          </span>
        </div>
      </div>

      {/* Modal Add / Edit Category */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCategory ? 'Ubah Kategori Kas' : 'Tambah Kategori Kas'}
        subtitle="Petakan nama pos pengeluaran ke kelompok induk kas untuk pencatatan di modul Pengeluaran."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleSubmit}
              disabled={saving}
            >
              {saving ? 'Menyimpan...' : 'Simpan Kategori'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Kode Kategori" required>
              <TextInput
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="Contoh: KAS-OPR-01"
                mono
              />
            </FormField>

            <FormField label="Nama Kategori Pengeluaran" required>
              <TextInput
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Contoh: Claim Expense ATK, BBM"
              />
            </FormField>
          </div>

          {/* Pos Induk / Kelompok */}
          <div className="space-y-2">
            <FormField
              label="Pos Induk / Kelompok (Klasifikasi)"
              required
              hint="Kelompok induk di mana kategori ini akan dimasukkan (misal: Operasional, Kendaraan, Vendor & Event)."
            >
              <TextInput
                value={formData.groupName}
                onChange={(e) => setFormData({ ...formData, groupName: e.target.value })}
                placeholder="Ketik atau pilih rekomendasi di bawah..."
              />
            </FormField>

            {/* Quick Suggestions Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-slate-400 mr-1">Rekomendasi Cepat:</span>
              {COMMON_GROUPS.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setFormData({ ...formData, groupName: grp })}
                  className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                    formData.groupName === grp
                      ? 'bg-[#0D5C7A] text-white border-[#0D5C7A] font-semibold'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Tipe Pengeluaran">
              <SelectInput
                value={formData.sourceType}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    sourceType: e.target.value as CashCategoryType,
                  })
                }
              >
                <option value="OPERATIONAL">Operasional Kantor &amp; Rutin</option>
                <option value="VENDOR_EVENT">Vendor &amp; Pendukung Event</option>
                <option value="GENERAL">Umum / Berlaku untuk Semua</option>
              </SelectInput>
            </FormField>

            <FormField label="Status Kategori">
              <RadioGroup
                name="category-status"
                value={formData.status}
                onChange={(val) =>
                  setFormData({ ...formData, status: val as 'ACTIVE' | 'INACTIVE' })
                }
                options={[
                  { value: 'ACTIVE', label: 'Aktif' },
                  { value: 'INACTIVE', label: 'Nonaktif' },
                ]}
              />
            </FormField>
          </div>

          <FormField label="Keterangan / Deskripsi Pos">
            <TextareaInput
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Contoh: Digunakan untuk klaim pembelian pulpen, kertas, map, dan perlengkapan meja kantor."
              rows={3}
            />
          </FormField>
        </form>
      </Modal>

      {/* Delete / Deactivate Confirm Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus / Nonaktifkan Kategori Kas"
        subtitle={`Kategori: ${deleteTarget?.name} (${deleteTarget?.code})`}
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
              onClick={handleConfirmDelete}
              disabled={deleting}
            >
              {deleting ? 'Memproses...' : 'Ya, Hapus Kategori'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600">
          <p>
            Apakah Anda yakin ingin menghapus kategori{' '}
            <strong className="text-slate-900">{deleteTarget?.name}</strong> dari Pos Induk{' '}
            <strong className="text-slate-900">{deleteTarget?.groupName}</strong>?
          </p>
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px] leading-relaxed flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Jika kategori ini telah memiliki riwayat transaksi di Menu Pengeluaran, sistem akan
              secara otomatis mengubah statusnya menjadi <strong>Nonaktif</strong> demi menjaga
              integritas laporan buku besar keuangan.
            </span>
          </div>
        </div>
      </Modal>

      {/* Reset Defaults Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Atur Ulang Master Kas ke Bawaan"
        subtitle="Memulihkan daftar pos pengeluaran standar (Claim ATK, BBM, Utilitas, Vendor, dsb.)"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setResetModalOpen(false)}
              disabled={resetting}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleConfirmReset}
              disabled={resetting}
            >
              {resetting ? 'Memulihkan...' : 'Atur Ulang Sekarang'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600">
          <p>
            Tindakan ini akan mengembalikan daftar master kas ke konfigurasi awal standar bawaan
            sistem, termasuk pemetaan:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-slate-700">
            <li>
              <strong>Claim Expense ATK</strong> → Operasional
            </li>
            <li>
              <strong>BBM</strong> → Kendaraan
            </li>
            <li>
              <strong>Tol &amp; Parkir Operasional</strong> → Kendaraan
            </li>
            <li>
              <strong>Listrik, Air &amp; Internet</strong> → Operasional
            </li>
            <li>
              <strong>Biaya Vendor &amp; Dekorasi Event</strong> → Vendor &amp; Event
            </li>
            <li>Dan pos pengeluaran standar lainnya.</li>
          </ul>
        </div>
      </Modal>
    </div>
  );
}
