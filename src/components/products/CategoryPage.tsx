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
  TextareaInput,
  SelectInput,
  ToastBanner,
  ConfirmDialog,
  BlockGrid,
  type DataColumn,
} from '../ui';
import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';

export interface CategoryRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  description: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export function CategoryPage({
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
    'prod-kategori'
  );
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CategoryRecord | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CategoryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/products/categories?tenantId=${tenantId}&businessId=${businessId}`);
      if (res.ok) {
        const data = await res.json();
        setCategories(data.categories || []);
      }
    } catch {
      // Ignore network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [tenantId, businessId]);

  const openCreateModal = () => {
    setIsEditing(false);
    setSelectedCategory(null);
    const randomNum = Math.floor(100 + Math.random() * 900);
    setFormData({
      code: `CAT-${randomNum}`,
      name: '',
      description: '',
      status: 'ACTIVE',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (cat: CategoryRecord) => {
    setIsEditing(true);
    setSelectedCategory(cat);
    setFormData({
      code: cat.code,
      name: cat.name,
      description: cat.description,
      status: cat.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/categories/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        setToast({ message: `Kategori "${deleteTarget.name}" berhasil dihapus.`, tone: 'success' });
        setDeleteTarget(null);
        fetchCategories();
      } else {
        const err = await res.json();
        setToast({ message: err.error || 'Gagal menghapus kategori.', tone: 'error' });
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server.', tone: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.code.trim()) {
      setFormError('Kode dan Nama Kategori wajib diisi.');
      return;
    }

    try {
      const url = isEditing && selectedCategory ? `/api/products/categories/${selectedCategory.id}` : '/api/products/categories';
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
          message: isEditing ? 'Kategori berhasil diperbarui.' : 'Kategori baru berhasil ditambahkan.',
          tone: 'success',
        });
        setModalOpen(false);
        fetchCategories();
      } else {
        const err = await res.json();
        setFormError(err.error || 'Gagal menyimpan kategori.');
      }
    } catch {
      setFormError('Gagal terhubung ke server.');
    }
  };

  const filtered = categories.filter((c) => {
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    }
    return true;
  });

  const columns: DataColumn<CategoryRecord>[] = [
    {
      key: 'code',
      header: 'Kode',
      mono: true,
      render: (row) => <CodeBadge code={row.code} />,
    },
    {
      key: 'name',
      header: 'Nama Kategori',
      render: (row) => <span className="font-semibold text-slate-900">{row.name}</span>,
    },
    {
      key: 'description',
      header: 'Keterangan',
      render: (row) => <span className="text-slate-600 truncate max-w-xs block">{row.description || '-'}</span>,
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
              title="Edit Kategori"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(row)}
              title="Hapus Kategori"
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
      <PageHeader breadcrumbs={['Produk & Layanan', 'Kategori']} />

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
              placeholder="Cari kode atau nama kategori..."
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
          Total: {filtered.length} kategori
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
            Tambah Kategori Baru
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={fetchCategories}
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
          emptyTitle="Belum ada kategori"
          emptyDescription="Tambahkan kategori produk dan layanan pertama Anda menggunakan tombol di atas."
          emptyActionLabel={canCreate ? 'Tambah Kategori Baru' : undefined}
          onEmptyAction={canCreate ? openCreateModal : undefined}
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEditing ? 'Edit Kategori Produk' : 'Tambah Kategori Produk Baru'}
        subtitle="Kelompokkan produk dan layanan untuk memudahkan pengelolaan inventaris dan penjualan."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={handleSubmit}>
              {isEditing ? 'Simpan Perubahan' : 'Tambah Kategori'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <BlockGrid cols={2}>
            <FormField label="Kode Kategori" required className="md:col-span-1">
              <TextInput
                mono
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                placeholder="CAT-001"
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

          <FormField label="Nama Kategori" required error={formError}>
            <TextInput
              hasError={Boolean(formError)}
              value={formData.name}
              onChange={(e) => {
                setFormData({ ...formData, name: e.target.value });
                if (formError) setFormError('');
              }}
              placeholder="Contoh: Elektronik, Dekorasi, Konsumsi..."
            />
          </FormField>

          <FormField label="Keterangan / Deskripsi">
            <TextareaInput
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Keterangan atau catatan tambahan mengenai kelompok kategori..."
            />
          </FormField>
        </form>
      </Modal>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Konfirmasi Hapus Kategori"
        subtitle="Pastikan kategori tidak sedang terpakai pada produk aktif."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus kategori "${deleteTarget.code} - ${deleteTarget.name}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus Kategori"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
