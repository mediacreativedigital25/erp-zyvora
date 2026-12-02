import React, { useEffect, useState } from 'react';
import { Plus, Search, RefreshCw, Edit3, Trash2, Check, Upload } from 'lucide-react';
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
import type { ProductItemRecord, CategoryRecord, UnitRecord } from '../../../server/routes/products';

export interface BusinessSummaryItem {
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
}

export function ProductPage({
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
    'prod-produk'
  );
  const [products, setProducts] = useState<ProductItemRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [businesses, setBusinesses] = useState<BusinessSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [businessUnitFilter, setBusinessUnitFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductItemRecord | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    category: 'Elektronik & Perangkat',
    unit: 'PCS',
    price: 0,
    cost: 0,
    productType: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
    description: '',
    imageUrl: '',
    businessUnit: '',
    costCenterCode: 'CC-01',
    revenueStreamCode: 'REV-01',
    targetOmzet: 0,
  });

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ProductItemRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, unitRes, bizRes] = await Promise.all([
        fetch(`/api/products/items?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/products/categories?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/products/units?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/organization-structure/businesses`, {
          headers: {
            'x-tenant-id': tenantId,
            'x-business-id': businessId,
          },
        }),
      ]);

      if (prodRes.ok) {
        const pData = await prodRes.json();
        setProducts(pData.products || []);
      }
      if (catRes.ok) {
        const cData = await catRes.json();
        setCategories(cData.categories || []);
      }
      if (unitRes.ok) {
        const uData = await unitRes.json();
        setUnits(uData.units || []);
      }
      if (bizRes.ok) {
        const bData = await bizRes.json();
        if (bData?.data?.businesses) {
          setBusinesses(bData.data.businesses);
        }
      }
    } catch {
      // Ignore network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [tenantId, businessId]);

  const openCreateModal = () => {
    setIsEditing(false);
    setSelectedProduct(null);
    const random6 = Math.random().toString(36).substring(2, 8).toUpperCase();
    setFormData({
      code: random6,
      name: '',
      category: categories[0]?.name || 'Elektronik & Perangkat',
      unit: units[0]?.symbol || 'PCS',
      price: 0,
      cost: 0,
      productType: '',
      status: 'ACTIVE',
      description: '',
      imageUrl: '',
      businessUnit: '',
      costCenterCode: 'CC-01',
      revenueStreamCode: 'REV-01',
      targetOmzet: 0,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (prod: ProductItemRecord) => {
    setIsEditing(true);
    setSelectedProduct(prod);
    setFormData({
      code: prod.code,
      name: prod.name,
      category: prod.category,
      unit: prod.unit,
      price: prod.price,
      cost: prod.cost,
      productType: prod.productType,
      status: prod.status,
      description: prod.description,
      imageUrl: prod.imageUrl || '',
      businessUnit: prod.businessUnit || '',
      costCenterCode: prod.costCenterCode || 'CC-01',
      revenueStreamCode: prod.revenueStreamCode || 'REV-01',
      targetOmzet: prod.targetOmzet || 0,
    });
    setFormError('');
    setModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/items/${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        setToast({
          message: `Produk "${deleteTarget.code} - ${deleteTarget.name}" berhasil dihapus.`,
          tone: 'success',
        });
        setDeleteTarget(null);
        fetchData();
      } else {
        const err = await res.json();
        setToast({ message: err.error || 'Gagal menghapus produk.', tone: 'error' });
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
      setFormError('SKU/Kode dan Nama Produk wajib diisi.');
      return;
    }
    if (!formData.productType) {
      setFormError('Tipe Produk wajib dipilih.');
      return;
    }

    const isInternalInventory = formData.productType === 'INVENTORY_INTERNAL';
    const payloadToSave = {
      ...formData,
      price: isInternalInventory ? 0 : formData.price,
      targetOmzet: isInternalInventory ? 0 : formData.targetOmzet,
    };

    try {
      const url = isEditing && selectedProduct ? `/api/products/items/${selectedProduct.id}` : '/api/products/items';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          businessId,
          ...payloadToSave,
        }),
      });

      if (res.ok) {
        setToast({
          message: isEditing ? 'Produk berhasil diperbarui.' : 'Produk baru berhasil ditambahkan.',
          tone: 'success',
        });
        setModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        setFormError(err.error || 'Gagal menyimpan produk.');
      }
    } catch {
      setFormError('Gagal terhubung ke server.');
    }
  };

  const uniqueBusinessUnits = Array.from(new Set(products.map((p) => p.businessUnit).filter(Boolean)));

  const filtered = products.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (typeFilter !== 'ALL' && p.productType !== typeFilter) return false;
    if (businessUnitFilter !== 'ALL' && p.businessUnit !== businessUnitFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.businessUnit && p.businessUnit.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // Table columns: Foto | SKU | Nama Produk / Layanan | Tipe Produk | Mapping Bisnis | Status | Aksi
  const columns: DataColumn<ProductItemRecord>[] = [
    {
      key: 'image',
      header: 'Foto',
      widthClass: 'w-16',
      render: (row) =>
        row.imageUrl ? (
          <img
            src={row.imageUrl}
            alt={row.name}
            className="w-10 h-10 object-cover rounded-lg border border-slate-200"
          />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 text-[10px]">
            No Img
          </div>
        ),
    },
    {
      key: 'code',
      header: 'SKU',
      render: (row) => <CodeBadge code={row.code} />,
    },
    {
      key: 'name',
      header: 'Nama Produk / Layanan',
      render: (row) => <span className="font-semibold text-slate-900">{row.name}</span>,
    },
    {
      key: 'type',
      header: 'Tipe Produk',
      render: (row) => (
        <span
          className={`uppercase text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
            row.productType === 'INVENTORY_INTERNAL'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : row.productType === 'SERVICE'
              ? 'bg-sky-50 text-[#0D5C7A] border-sky-200'
              : 'bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          {row.productType === 'PHYSICAL'
            ? 'Fisik'
            : row.productType === 'SERVICE'
            ? 'Jasa'
            : row.productType === 'INVENTORY_INTERNAL'
            ? 'Inventaris Internal'
            : '-'}
        </span>
      ),
    },
    {
      key: 'mapping',
      header: 'Mapping Bisnis',
      render: (row) => (
        <span className="text-xs font-semibold text-[#0D5C7A]">
          {row.businessUnit || 'Belum dipetakan'}
        </span>
      ),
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
              title="Edit Produk"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(row)}
              title="Hapus Produk"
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
      <PageHeader breadcrumbs={['Produk & Layanan', 'Produk']} />

      <ToastBanner
        message={toast?.message || null}
        tone={toast?.tone || 'success'}
        onClose={() => setToast(null)}
      />

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative min-w-[260px] flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <TextInput
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari SKU, nama produk, unit bisnis..."
                className="pl-9 w-full"
              />
            </div>
            <SelectInput
              value={businessUnitFilter}
              onChange={(e) => setBusinessUnitFilter(e.target.value)}
              className="w-48"
            >
              <option value="ALL">Semua Unit Bisnis</option>
              {uniqueBusinessUnits.map((bu) => (
                <option key={bu} value={bu}>
                  {bu}
                </option>
              ))}
            </SelectInput>
            <SelectInput
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-44"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="PHYSICAL">Fisik</option>
              <option value="SERVICE">Jasa</option>
              <option value="INVENTORY_INTERNAL">Inventaris Internal</option>
            </SelectInput>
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
          <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
            Total: {filtered.length} produk
          </span>
        </div>
      </div>

      {/* Action Button Row */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Tambah Produk
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={fetchData}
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
          emptyTitle="Belum ada produk"
          emptyDescription="Tambahkan produk atau layanan pertama Anda beserta mapping unit bisnis dari Struktur Organisasi."
          emptyActionLabel={canCreate ? 'Tambah Produk' : undefined}
          onEmptyAction={canCreate ? openCreateModal : undefined}
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEditing ? 'Edit Produk' : 'Tambah Produk Baru'}
        subtitle="Isi form sesuai urutan standar katalog dan mapping unit bisnis."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={handleSubmit}>
              {isEditing ? 'Simpan Perubahan' : 'Simpan Produk'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <ToastBanner
              message={formError}
              tone="error"
              onClose={() => setFormError('')}
            />
          )}

          {/* 1. Foto (Upload & URL) */}
          <FormField label="1. Foto (Upload & URL)" hint="Masukkan URL gambar atau gunakan file preview">
            <div className="flex items-center gap-3">
              <TextInput
                value={formData.imageUrl}
                onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                placeholder="https://images.unsplash.com/photo-..."
                className="flex-1"
              />
              <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer flex items-center gap-1.5 shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const fakeUrl = URL.createObjectURL(file);
                      setFormData({ ...formData, imageUrl: fakeUrl });
                    }
                  }}
                />
              </label>
              {formData.imageUrl ? (
                <img
                  src={formData.imageUrl}
                  alt="Preview"
                  className="w-10 h-10 object-cover rounded-lg border border-slate-200 shrink-0"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 text-[10px] shrink-0">
                  Preview
                </div>
              )}
            </div>
          </FormField>

          {/* 2. Nama Produk / Layanan */}
          <FormField label="2. Nama Produk / Layanan" required>
            <TextInput
              hasError={Boolean(formError && !formData.name.trim())}
              value={formData.name}
              onChange={(e) => {
                setFormData({ ...formData, name: e.target.value });
                if (formError) setFormError('');
              }}
              placeholder="Contoh: Kulkas 2 Pintu Inverter / Sound System Portable..."
            />
          </FormField>

          <BlockGrid cols={2}>
            {/* 3. SKU / Kode Produk (Standard 6 Kode Acak) */}
            <FormField label="3. SKU / Kode Produk (6 Karakter Acak)" required className="md:col-span-1">
              <div className="flex items-center gap-2">
                <TextInput
                  mono
                  hasError={Boolean(formError && !formData.code.trim())}
                  value={formData.code}
                  onChange={(e) => {
                    setFormData({ ...formData, code: e.target.value.toUpperCase() });
                    if (formError) setFormError('');
                  }}
                  placeholder="A7B9K2"
                  maxLength={10}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const random6 = Math.random().toString(36).substring(2, 8).toUpperCase();
                    setFormData({ ...formData, code: random6 });
                  }}
                  title="Acak SKU Baru"
                >
                  Acak
                </Button>
              </div>
            </FormField>

            {/* 4. Tipe Produk */}
            <FormField label="4. Tipe Produk" required className="md:col-span-1">
              <SelectInput
                hasError={Boolean(formError && !formData.productType)}
                value={formData.productType}
                onChange={(e) => {
                  const nextType = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    productType: nextType as any,
                    price: nextType === 'INVENTORY_INTERNAL' ? 0 : prev.price,
                    targetOmzet: nextType === 'INVENTORY_INTERNAL' ? 0 : prev.targetOmzet,
                  }));
                  if (formError) setFormError('');
                }}
              >
                <option value="">-- Pilih Tipe Produk --</option>
                <option value="PHYSICAL">Fisik (Barang)</option>
                <option value="SERVICE">Jasa (Layanan)</option>
                <option value="INVENTORY_INTERNAL">Inventaris Internal (Non-Jual)</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          {formData.productType === 'INVENTORY_INTERNAL' && (
            <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
              <strong>Mode Inventaris Internal (Non-Jual):</strong> SKU ini hanya dicatat sebagai inventaris/aset internal perusahaan &amp; operasional. Item otomatis tidak muncul di modul Penjualan maupun Daftar Harga Jual.
            </div>
          )}

          {/* 5. Mapping Unit Bisnis (Cukup List Business Mapping saja) */}
          <FormField label="5. Mapping Unit Bisnis (Business Mapping)" required>
            <SelectInput
              value={formData.businessUnit}
              onChange={(e) => setFormData({ ...formData, businessUnit: e.target.value })}
            >
              <option value="">-- Pilih Unit Bisnis --</option>
              {businesses.length > 0 ? (
                businesses.map((b) => (
                  <option key={b.businessId} value={b.commercialName || b.businessName}>
                    {b.businessCode} — {b.commercialName || b.businessName}
                  </option>
                ))
              ) : (
                <>
                  <option value="Hizaki Wedding Planner">Hizaki Wedding Planner (Bisnis Utama)</option>
                  <option value="Divisi Dekorasi">Divisi Dekorasi & Tema</option>
                </>
              )}
            </SelectInput>
          </FormField>

          <BlockGrid cols={2}>
            {/* 6. HPP / Nilai Perolehan */}
            <FormField
              label={
                formData.productType === 'INVENTORY_INTERNAL'
                  ? '6. Nilai Perolehan / Modal Aset (Rp)'
                  : '6. Harga Modal / HPP (Rp)'
              }
              required
              className="md:col-span-1"
            >
              <TextInput
                mono
                type="number"
                value={formData.cost === 0 ? '' : formData.cost}
                onChange={(e) => setFormData({ ...formData, cost: Number(e.target.value) || 0 })}
                placeholder="0"
              />
            </FormField>

            {/* 7. Harga Jual */}
            <FormField
              label={
                formData.productType === 'INVENTORY_INTERNAL'
                  ? '7. Harga Jual (Non-Jual)'
                  : '7. Harga Jual (Rp)'
              }
              required={formData.productType !== 'INVENTORY_INTERNAL'}
              className="md:col-span-1"
            >
              <TextInput
                mono
                type="number"
                disabled={formData.productType === 'INVENTORY_INTERNAL'}
                value={
                  formData.productType === 'INVENTORY_INTERNAL'
                    ? ''
                    : formData.price === 0
                    ? ''
                    : formData.price
                }
                onChange={(e) => {
                  const val = Number(e.target.value) || 0;
                  setFormData({ ...formData, price: val, targetOmzet: val * 10 });
                }}
                placeholder={
                  formData.productType === 'INVENTORY_INTERNAL'
                    ? 'Non-Jual (Rp 0)'
                    : '0'
                }
              />
            </FormField>
          </BlockGrid>

          {/* 8. Deskripsi */}
          <FormField label="8. Deskripsi">
            <TextareaInput
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Spesifikasi teknis produk kulkas, unit, atau catatan..."
            />
          </FormField>
        </form>
      </Modal>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Konfirmasi Hapus Produk"
        subtitle="Produk akan dihapus dari katalog master dan riwayat SKU."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus produk SKU "${deleteTarget.code}" (${deleteTarget.name})? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus Produk"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
