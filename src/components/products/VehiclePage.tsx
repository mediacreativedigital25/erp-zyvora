/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Plus, Search, RefreshCw, Edit3, Trash2, Check, Truck } from 'lucide-react';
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
  BlockGrid,
  ConfirmDialog,
  type DataColumn,
} from '../ui';
import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';
import type { ProductItemRecord } from '../../../server/routes/products';

export interface BusinessSummaryItem {
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
}

export function VehiclePage({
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
    'prod-kendaraan'
  );
  const [vehicles, setVehicles] = useState<ProductItemRecord[]>([]);
  const [businesses, setBusinesses] = useState<BusinessSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<ProductItemRecord | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ProductItemRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    plateNumber: '',
    businessUnit: 'Bisnis A (Divisi Event Utama)',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
    description: '',
    imageUrl: '',
  });

  const [toast, setToast] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const fetchVehicles = async () => {
    setLoading(true);
    try {
      const [prodRes, bizRes] = await Promise.all([
        fetch(`/api/products/items?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/organization-structure/businesses`, {
          headers: {
            'x-tenant-id': tenantId,
            'x-business-id': businessId,
          },
        }),
      ]);

      if (prodRes.ok) {
        const pData = await prodRes.json();
        const allProds = Array.isArray(pData.products) ? pData.products : [];
        const vList = allProds.filter(
          (p: ProductItemRecord) =>
            p.category.toLowerCase().includes('kendaraan') || p.revenueStreamCode === 'REV-VHC'
        );
        setVehicles(vList);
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
    fetchVehicles();
  }, [tenantId, businessId]);

  const openCreateModal = () => {
    setIsEditing(false);
    setSelectedVehicle(null);
    const random6 = `VHC-${Math.floor(100 + Math.random() * 900)}`;
    setFormData({
      code: random6,
      name: '',
      plateNumber: '',
      businessUnit: businesses[0]?.commercialName || businesses[0]?.businessName || 'Bisnis A (Divisi Event Utama)',
      status: 'ACTIVE',
      description: '',
      imageUrl: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (veh: ProductItemRecord) => {
    setIsEditing(true);
    setSelectedVehicle(veh);
    setFormData({
      code: veh.code,
      name: veh.name,
      plateNumber: veh.costCenterCode || '',
      businessUnit: veh.businessUnit || 'Bisnis A',
      status: veh.status,
      description: veh.description,
      imageUrl: veh.imageUrl || '',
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
        setToast(`Kendaraan "${deleteTarget.name}" berhasil dihapus.`);
        setDeleteTarget(null);
        fetchVehicles();
      } else {
        const err = await res.json();
        setToast(err.error || 'Gagal menghapus kendaraan.');
      }
    } catch {
      setToast('Gagal terhubung ke server.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.code.trim()) {
      setFormError('Nama Kendaraan dan Kode SKU wajib diisi.');
      return;
    }

    try {
      const url =
        isEditing && selectedVehicle
          ? `/api/products/items/${selectedVehicle.id}`
          : '/api/products/items';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          businessId,
          code: formData.code,
          name: formData.name,
          category: 'Kendaraan & Armada',
          unit: 'Armada',
          price: 0,
          cost: 0,
          productType: 'INVENTORY_INTERNAL',
          status: formData.status,
          description: formData.description,
          imageUrl: formData.imageUrl,
          businessUnit: formData.businessUnit,
          costCenterCode: formData.plateNumber,
          revenueStreamCode: 'REV-VHC',
          targetOmzet: 0,
        }),
      });

      if (res.ok) {
        setToast(isEditing ? 'Data kendaraan berhasil diperbarui.' : 'Kendaraan baru berhasil ditambahkan.');
        setModalOpen(false);
        fetchVehicles();
      } else {
        const err = await res.json();
        setFormError(err.error || 'Gagal menyimpan data kendaraan.');
      }
    } catch {
      setFormError('Gagal terhubung ke server.');
    }
  };

  const filtered = vehicles.filter((v) => {
    if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        v.name.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q) ||
        (v.costCenterCode && v.costCenterCode.toLowerCase().includes(q)) ||
        v.businessUnit.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const columns: DataColumn<ProductItemRecord>[] = [
    {
      key: 'code',
      header: 'SKU / Kode',
      mono: true,
      render: (row) => <CodeBadge code={row.code} />,
    },
    {
      key: 'name',
      header: 'Nama Kendaraan / Armada',
      render: (row) => (
        <div>
          <span className="font-semibold text-slate-900 block">{row.name}</span>
          {row.costCenterCode && (
            <span className="font-mono text-[11px] text-[#0D5C7A]">Plat/Spesifikasi: {row.costCenterCode}</span>
          )}
        </div>
      ),
    },
    {
      key: 'businessUnit',
      header: 'Unit Bisnis',
      render: (row) => <span className="text-xs text-slate-700">{row.businessUnit}</span>,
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
              title="Edit Kendaraan"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(row)}
              title="Hapus Kendaraan"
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
      <PageHeader breadcrumbs={['Produk & Layanan', 'Kendaraan']} />

      <ToastBanner message={toast} onClose={() => setToast(null)} />

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <TextInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama kendaraan, plat nomor, atau SKU..."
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
          Total: {filtered.length} kendaraan (Non-Jual)
        </span>
      </div>

      {/* Action Button Row */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Truck className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Tambah Kendaraan Baru
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={fetchVehicles}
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
          emptyTitle="Belum ada data kendaraan"
          emptyDescription="Tambahkan kendaraan operasional atau armada pengangkut untuk dialokasikan ke event & penugasan."
          emptyActionLabel={canCreate ? 'Tambah Kendaraan Baru' : undefined}
          onEmptyAction={canCreate ? openCreateModal : undefined}
        />
      </div>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Konfirmasi Hapus Kendaraan"
        message={`Apakah Anda yakin ingin menghapus kendaraan "${deleteTarget?.name} (${deleteTarget?.code})" dari sistem? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus Kendaraan"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEditing ? 'Edit Data Kendaraan' : 'Tambah Kendaraan Operasional Baru'}
        subtitle="Kendaraan berstatus Inventaris Internal / Non-Jual yang terintegrasi ke alokasi resource operasional event."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={handleSubmit}>
              {isEditing ? 'Simpan Perubahan' : 'Simpan Kendaraan'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <BlockGrid cols={2}>
            <FormField label="Kode SKU Kendaraan" required className="md:col-span-1">
              <TextInput
                mono
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                placeholder="VHC-001"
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

          <FormField label="Nama Kendaraan / Tipe Armada" required error={formError}>
            <TextInput
              hasError={Boolean(formError)}
              value={formData.name}
              onChange={(e) => {
                setFormData({ ...formData, name: e.target.value });
                if (formError) setFormError('');
              }}
              placeholder="Contoh: Truck Box Isuzu Elf / Mobil Pickup Grand Max..."
            />
          </FormField>

          <BlockGrid cols={2}>
            <FormField label="Plat Nomor / Spesifikasi" className="md:col-span-6">
              <TextInput
                mono
                value={formData.plateNumber}
                onChange={(e) => setFormData({ ...formData, plateNumber: e.target.value })}
                placeholder="Contoh: B 1234 XYZ (Kapasitas 3 Ton)"
              />
            </FormField>
            <FormField label="Unit Bisnis Terkait" required className="md:col-span-6">
              <SelectInput
                value={formData.businessUnit}
                onChange={(e) => setFormData({ ...formData, businessUnit: e.target.value })}
              >
                {businesses.map((b) => {
                  const label = b.commercialName || b.businessName;
                  return (
                    <option key={b.businessId} value={label}>
                      {label}
                    </option>
                  );
                })}
              </SelectInput>
            </FormField>
          </BlockGrid>

          <FormField label="Keterangan / Catatan Operasional">
            <TextareaInput
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Catatan perawatan, pool asal, atau fasilitas tambahan kendaraan..."
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
