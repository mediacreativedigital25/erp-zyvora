import React, { useEffect, useState } from 'react';
import { Plus, Search, RefreshCw, Edit3, Trash2, Check } from 'lucide-react';
import {
  Modal,
  PageHeader,
  DataTable,
  Button,
  StatusBadge,
  CodeBadge,
  FormField,
  TextInput,
  SelectInput,
  ToastBanner,
  ConfirmDialog,
  BlockGrid,
  type DataColumn,
} from '../ui';
import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';

export interface UnitRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  symbol: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export function UnitPage({
  tenantId,
  businessId,
  userRole,
  permissions,
}: {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
}) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'prod-satuan'
  );
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<UnitRecord | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    symbol: '',
    name: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<UnitRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchUnits = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/products/units?tenantId=${tenantId}&businessId=${businessId}`);
      if (res.ok) {
        const data = await res.json();
        setUnits(data.units || []);
      }
    } catch {
      // Ignore network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnits();
  }, [tenantId, businessId]);

  const openCreateModal = () => {
    setIsEditing(false);
    setSelectedUnit(null);
    const randomNum = Math.floor(100 + Math.random() * 900);
    setFormData({
      code: `UNT-${randomNum}`,
      symbol: '',
      name: '',
      status: 'ACTIVE',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (unit: UnitRecord) => {
    setIsEditing(true);
    setSelectedUnit(unit);
    setFormData({
      code: unit.code,
      symbol: unit.symbol,
      name: unit.name,
      status: unit.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/units/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        setToast({
          message: `Satuan "${deleteTarget.symbol} - ${deleteTarget.name}" berhasil dihapus.`,
          tone: 'success',
        });
        setDeleteTarget(null);
        fetchUnits();
      } else {
        const err = await res.json();
        setToast({ message: err.error || 'Gagal menghapus satuan.', tone: 'error' });
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server.', tone: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.symbol.trim() || !formData.name.trim() || !formData.code.trim()) {
      setFormError('Kode, Simbol, dan Nama Satuan wajib diisi.');
      return;
    }

    try {
      const url = isEditing && selectedUnit ? `/api/products/units/${selectedUnit.id}` : '/api/products/units';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          businessId,
          ...formData,
        }),
      });

      if (res.ok) {
        setToast({
          message: isEditing ? 'Satuan berhasil diperbarui.' : 'Satuan baru berhasil ditambahkan.',
          tone: 'success',
        });
        setModalOpen(false);
        fetchUnits();
      } else {
        const err = await res.json();
        setFormError(err.error || 'Gagal menyimpan satuan.');
      }
    } catch {
      setFormError('Gagal terhubung ke server.');
    }
  };

  const filtered = units.filter((u) => {
    if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return u.name.toLowerCase().includes(q) || u.symbol.toLowerCase().includes(q) || u.code.toLowerCase().includes(q);
    }
    return true;
  });

  const columns: DataColumn<UnitRecord>[] = [
    {
      key: 'code',
      header: 'Kode',
      mono: true,
      render: (row) => <CodeBadge code={row.code} />,
    },
    {
      key: 'symbol',
      header: 'Simbol',
      mono: true,
      render: (row) => (
        <span className="px-2 py-0.5 bg-sky-50 text-[#0D5C7A] font-bold rounded border border-sky-200">
          {row.symbol}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Nama Satuan',
      render: (row) => <span className="font-semibold text-slate-900">{row.name}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge label={row.status} tone={row.status === 'ACTIVE' ? 'success' : 'neutral'} />
      ),
    },
    {
      key: 'action',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          {canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(row)}
              title="Edit Satuan"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(row)}
              title="Hapus Satuan"
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
          {!canUpdate && !canDelete && (
            <span className="text-[11px] text-slate-400">Hanya Baca</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader breadcrumbs={['Produk & Layanan', 'Satuan']} />

      <ToastBanner
        message={toast?.message || null}
        tone={toast?.tone || 'success'}
        onClose={() => setToast(null)}
      />

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <TextInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari simbol, kode, atau nama satuan..."
              className="pl-9 w-full"
            />
          </div>
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-36"
          >
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
          </SelectInput>
        </div>
        <span className="text-xs font-mono-tabular text-slate-500">
          Total: {filtered.length} satuan
        </span>
      </div>

      {/* Action Button Row */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Tambah Satuan Baru
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={fetchUnits}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <DataTable
          data={filtered}
          columns={columns}
          rowKey={(r) => r.id}
          emptyTitle="Belum ada satuan"
          emptyDescription="Tambahkan satuan pengukuran (misal: PCS, KG, SET, JAM) menggunakan tombol di atas."
          emptyActionLabel={canCreate ? 'Tambah Satuan Baru' : undefined}
          onEmptyAction={canCreate ? openCreateModal : undefined}
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEditing ? 'Edit Satuan Pengukuran' : 'Tambah Satuan Pengukuran Baru'}
        subtitle="Tentukan satuan pengukuran yang digunakan untuk produk fisik, jasa, dan paket."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={handleSubmit}>
              {isEditing ? 'Simpan Perubahan' : 'Tambah Satuan'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <BlockGrid cols={2}>
            <FormField label="Kode Satuan" required className="md:col-span-1">
              <TextInput
                mono
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="UNT-001"
              />
            </FormField>
            <FormField label="Status" required className="md:col-span-1">
              <SelectInput
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField label="Simbol Satuan" required className="md:col-span-6">
              <TextInput
                mono
                value={formData.symbol}
                onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
                placeholder="Contoh: PCS, KG, SET, JAM..."
              />
            </FormField>
            <FormField label="Nama Lengkap Satuan" required error={formError} className="md:col-span-6">
              <TextInput
                hasError={Boolean(formError)}
                value={formData.name}
                onChange={(e) => {
                  setFormData({ ...formData, name: e.target.value });
                  if (formError) setFormError('');
                }}
                placeholder="Contoh: Pieces (Buah), Kilogram, Paket..."
              />
            </FormField>
          </BlockGrid>
        </form>
      </Modal>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Konfirmasi Hapus Satuan"
        subtitle="Pastikan satuan tidak sedang digunakan pada katalog produk."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus satuan "${deleteTarget.symbol} - ${deleteTarget.name}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus Satuan"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
