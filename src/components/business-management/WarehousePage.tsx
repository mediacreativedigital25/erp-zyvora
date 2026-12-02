import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  BlockGrid,
  Button,
  CodeBadge,
  ConfirmDialog,
  DataTable,
  DetailGrid,
  DetailItem,
  FormField,
  Modal,
  PageHeader,
  SectionDivider,
  SelectInput,
  StatusBadge,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { RegionAddressFields, EMPTY_REGION_ADDRESS } from './legal/RegionAddressFields';
import { createApiClient } from '../../lib/api';
import { getMenuCrudPermissions } from '../../lib/permissions';
import type {
  HeadquartersAddress,
  UserRole,
} from '../../types/erp';

export type WarehouseType = 'UTAMA' | 'TRANSIT' | 'PRODUKSI' | 'RETUR' | 'SHOWROOM';
export type WarehouseStatus = 'ACTIVE' | 'INACTIVE';

export interface WarehouseRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchId: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: WarehouseType;
  warehouseAddress: HeadquartersAddress;
  picName: string;
  picPhone: string;
  status: WarehouseStatus;
  createdAt: string;
  updatedAt: string;
}

interface WarehouseBranchOption {
  id: string;
  businessId: string;
  branchCode: string;
  branchName: string;
  status?: string;
}

interface WarehouseBusinessOption {
  businessId: string;
  businessCode: string;
  businessName: string;
  businessStatus?: string;
}

const WAREHOUSE_TYPE_LABELS: Record<WarehouseType, string> = {
  UTAMA: 'Gudang Utama',
  TRANSIT: 'Gudang Transit',
  PRODUKSI: 'Gudang Produksi',
  RETUR: 'Gudang Retur',
  SHOWROOM: 'Gudang Showroom',
};

export function WarehousePage({
  tenantId,
  businessId,
  userRole,
  permissions,
}: {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onSelectBusiness: (selected: { id: string; tenantId: string; code: string; name: string }) => void;
}) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(permissions, userRole, 'inv-gudang');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseRecord[]>([]);
  const [branches, setBranches] = useState<WarehouseBranchOption[]>([]);
  const [businesses, setBusinesses] = useState<WarehouseBusinessOption[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseRecord | null>(null);
  const [detailWarehouse, setDetailWarehouse] = useState<WarehouseRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WarehouseRecord | null>(null);

  const [form, setForm] = useState<{
    businessId: string;
    branchId: string;
    warehouseCode: string;
    warehouseName: string;
    warehouseType: WarehouseType;
    warehouseAddress: HeadquartersAddress;
    picName: string;
    picPhone: string;
    status: WarehouseStatus;
  }>({
    businessId,
    branchId: '',
    warehouseCode: '',
    warehouseName: '',
    warehouseType: 'UTAMA',
    warehouseAddress: { ...EMPTY_REGION_ADDRESS },
    picName: '',
    picPhone: '',
    status: 'ACTIVE',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const whRes = await api.get<{
        data?: {
          warehouses?: WarehouseRecord[];
          branches?: WarehouseBranchOption[];
          businesses?: WarehouseBusinessOption[];
        };
      }>('/api/warehouses');

      setWarehouses(whRes?.data?.warehouses ?? []);
      if (Array.isArray(whRes?.data?.branches)) {
        setBranches(whRes.data.branches);
      }
      if (Array.isArray(whRes?.data?.businesses)) {
        setBusinesses(whRes.data.businesses);
      }
    } catch (err) {
      setToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal memuat data Gudang.',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reset pagination whenever filters or search change
  useEffect(() => {
    setPage(1);
  }, [searchQuery, typeFilter, statusFilter]);

  const filteredWarehouses = useMemo(() => {
    return warehouses.filter((w) => {
      if (typeFilter !== 'ALL' && w.warehouseType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const br = branches.find((b) => b.id === w.branchId);
        return (
          w.warehouseCode.toLowerCase().includes(q) ||
          w.warehouseName.toLowerCase().includes(q) ||
          w.warehouseAddress?.kabupatenKota?.toLowerCase().includes(q) ||
          w.warehouseAddress?.provinsi?.toLowerCase().includes(q) ||
          w.picName.toLowerCase().includes(q) ||
          (br?.branchName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [warehouses, branches, typeFilter, statusFilter, searchQuery]);

  // Clamp current page if filtered total shrinks
  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredWarehouses.length / pageSize));
    if (page > maxPage) {
      setPage(maxPage);
    }
  }, [filteredWarehouses.length, page, pageSize]);

  const pagedWarehouses = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredWarehouses.slice(start, start + pageSize);
  }, [filteredWarehouses, page, pageSize]);

  const availableBusinesses = useMemo<WarehouseBusinessOption[]>(() => {
    if (businesses.length > 0) return businesses;
    if (businessId) {
      return [
        {
          businessId,
          businessCode: 'BIZ',
          businessName: 'Business Aktif',
        },
      ];
    }
    return [];
  }, [businesses, businessId]);

  const branchesForFormBusiness = useMemo(() => {
    if (!form.businessId) return branches;
    const matched = branches.filter((b) => b.businessId === form.businessId);
    return matched.length > 0 ? matched : branches;
  }, [branches, form.businessId]);

  function openCreateModal() {
    const defaultBizId = businessId || availableBusinesses[0]?.businessId || '';
    const matchingBranches = branches.filter((b) => b.businessId === defaultBizId);
    const defaultBranchId = matchingBranches[0]?.id || branches[0]?.id || '';

    setEditingWarehouse(null);
    setForm({
      businessId: defaultBizId,
      branchId: defaultBranchId,
      warehouseCode: '',
      warehouseName: '',
      warehouseType: 'UTAMA',
      warehouseAddress: { ...EMPTY_REGION_ADDRESS },
      picName: '',
      picPhone: '',
      status: 'ACTIVE',
    });
    setFormErrors({});
    setModalOpen(true);
  }

  function openEditModal(w: WarehouseRecord) {
    setEditingWarehouse(w);
    setForm({
      businessId: w.businessId,
      branchId: w.branchId,
      warehouseCode: w.warehouseCode,
      warehouseName: w.warehouseName,
      warehouseType: w.warehouseType,
      warehouseAddress: w.warehouseAddress ? { ...w.warehouseAddress } : { ...EMPTY_REGION_ADDRESS },
      picName: w.picName || '',
      picPhone: w.picPhone || '',
      status: w.status,
    });
    setFormErrors({});
    setModalOpen(true);
  }

  function validateForm(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!form.businessId) errs.businessId = 'Business induk wajib dipilih.';
    if (!form.branchId) errs.branchId = 'Cabang terkait wajib dipilih.';
    if (!editingWarehouse) {
      const code = form.warehouseCode.trim().toUpperCase();
      if (!code) {
        errs.warehouseCode = 'Kode Gudang wajib diisi.';
      } else if (!/^[A-Z0-9-]{2,20}$/.test(code)) {
        errs.warehouseCode = 'Kode Gudang harus 2–20 karakter alfanumerik huruf besar atau tanda hubung (-).';
      }
    }
    if (!form.warehouseName.trim() || form.warehouseName.trim().length < 2) {
      errs.warehouseName = 'Nama Gudang minimal 2 karakter.';
    }
    const addr = form.warehouseAddress;
    if (!addr.provinsi) errs['warehouseAddress.provinsi'] = 'Provinsi wajib dipilih.';
    if (!addr.kabupatenKota) errs['warehouseAddress.kabupatenKota'] = 'Kabupaten/Kota wajib dipilih.';
    if (!addr.kecamatan) errs['warehouseAddress.kecamatan'] = 'Kecamatan wajib dipilih.';
    if (!addr.kelurahanDesa) errs['warehouseAddress.kelurahanDesa'] = 'Desa/Kelurahan wajib dipilih.';
    if (!addr.kodePos.trim()) {
      errs['warehouseAddress.kodePos'] = 'Kode Pos wajib diisi.';
    } else if (addr.negara === 'ID' && !/^\d{5}$/.test(addr.kodePos.trim())) {
      errs['warehouseAddress.kodePos'] = 'Kode Pos Indonesia harus 5 digit angka.';
    }
    if (!addr.alamatLengkap.trim()) {
      errs['warehouseAddress.alamatLengkap'] = 'Alamat jalan, nomor, atau detail lokasi gudang wajib diisi.';
    }
    return errs;
  }

  async function handleSaveWarehouse(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateForm();
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      setToast({ tone: 'error', message: 'Lengkapi seluruh data gudang dan alamat wilayah bertingkat.' });
      return;
    }

    setSaving(true);
    setFormErrors({});
    try {
      const api = createApiClient(tenantId, businessId);
      const url = editingWarehouse
        ? `/api/warehouses/${editingWarehouse.id}`
        : '/api/warehouses';
      const method = editingWarehouse ? 'PUT' : 'POST';

      const payload = {
        businessId: form.businessId,
        branchId: form.branchId,
        warehouseCode: form.warehouseCode.trim().toUpperCase(),
        warehouseName: form.warehouseName.trim(),
        warehouseType: form.warehouseType,
        warehouseAddress: form.warehouseAddress,
        picName: form.picName.trim(),
        picPhone: form.picPhone.trim(),
        status: form.status,
      };

      const res = await (method === 'POST'
        ? api.post<{ message?: string }>(url, payload)
        : api.put<{ message?: string }>(url, payload));

      setModalOpen(false);
      await loadData();
      setToast({ tone: 'success', message: res?.message || 'Gudang berhasil disimpan.' });
    } catch (err) {
      setToast({ tone: 'error', message: err instanceof Error ? err.message : 'Gagal menyimpan Gudang.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteWarehouse() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const res = await api.del<{ message?: string }>(`/api/warehouses/${deleteTarget.id}`);
      setDeleteTarget(null);
      await loadData();
      setToast({ tone: 'success', message: res?.message || 'Gudang berhasil dihapus.' });
    } catch (err) {
      setDeleteTarget(null);
      setToast({ tone: 'error', message: err instanceof Error ? err.message : 'Gagal menghapus Gudang.' });
    } finally {
      setDeleting(false);
    }
  }

  const columns: DataColumn<WarehouseRecord>[] = [
    {
      key: 'warehouseCode',
      header: 'Kode & Nama Gudang',
      render: (row) => (
        <div className="space-y-0.5 min-w-0 max-w-md">
          <div className="flex items-center gap-1.5 flex-wrap">
            <CodeBadge code={row.warehouseCode} />
            <span className="font-semibold text-slate-900">{row.warehouseName}</span>
            <StatusBadge
              label={WAREHOUSE_TYPE_LABELS[row.warehouseType] || row.warehouseType}
              tone="info"
            />
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            {row.warehouseAddress?.alamatLengkap}, {row.warehouseAddress?.kabupatenKota}, {row.warehouseAddress?.provinsi}
          </p>
        </div>
      ),
    },
    {
      key: 'branch',
      header: 'Cabang Terkait',
      render: (row) => {
        const br = branches.find((b) => b.id === row.branchId);
        return (
          <div className="text-xs text-slate-700">
            <span className="font-medium text-slate-900 block">{br?.branchName || '-'}</span>
            {br?.branchCode && (
              <span className="text-[11px] font-mono-tabular text-slate-500">{br.branchCode}</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'pic',
      header: 'Penanggung Jawab (PIC)',
      render: (row) => (
        <div className="text-xs text-slate-700 space-y-0.5">
          <span className="font-medium text-slate-900 block">{row.picName || '-'}</span>
          <span className="text-[11px] font-mono-tabular text-slate-500 block">{row.picPhone || '-'}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={row.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
          tone={row.status === 'ACTIVE' ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDetailWarehouse(row)}
            title="Detail Gudang"
            aria-label="Detail Gudang"
          >
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(row)}
              title="Edit Gudang"
              aria-label="Edit Gudang"
            >
              <Edit3 className="w-3.5 h-3.5 text-slate-700" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(row)}
              title="Hapus Gudang"
              aria-label="Hapus Gudang"
              className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const hasActiveFilter = Boolean(searchQuery || typeFilter !== 'ALL' || statusFilter !== 'ALL');

  return (
    <div className="space-y-5">
      <PageHeader breadcrumbs={['Persediaan', 'Gudang']} />

      <ToastBanner
        message={toast?.message || null}
        tone={toast?.tone || 'success'}
        onClose={() => setToast(null)}
      />

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <TextInput
              id="wh-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode, nama gudang, cabang, kota, atau PIC..."
              className="pl-9 w-full"
            />
          </div>

          <SelectInput
            id="wh-type-filter"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full sm:w-44"
          >
            <option value="ALL">Semua Jenis</option>
            {Object.entries(WAREHOUSE_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </SelectInput>

          <SelectInput
            id="wh-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-36"
          >
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">Aktif</option>
            <option value="INACTIVE">Nonaktif</option>
          </SelectInput>

          {hasActiveFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('ALL');
                setStatusFilter('ALL');
              }}
            >
              Reset
            </Button>
          )}
        </div>

        <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
          {loading ? 'Memuat data...' : `Total: ${filteredWarehouses.length} gudang`}
        </span>
      </div>

      {/* Standalone Action Button Row (Left-Aligned) */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Tambah Gudang Baru
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={loadData}
          loading={loading}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Main DataTable */}
      <DataTable
        data={pagedWarehouses}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        page={page}
        pageSize={pageSize}
        totalItems={filteredWarehouses.length}
        onPageChange={setPage}
        onRowClick={(row) => setDetailWarehouse(row)}
        emptyTitle={hasActiveFilter ? 'Gudang tidak ditemukan' : 'Belum ada Gudang terdaftar'}
        emptyDescription={
          hasActiveFilter
            ? 'Tidak ada gudang yang sesuai dengan pencarian atau filter yang dipilih.'
            : 'Gudang dikelola sebagai lokasi penyimpanan inventaris dan logistik terpisah dari unit outlet operasional.'
        }
        emptyActionLabel={!hasActiveFilter && canCreate ? 'Tambah Gudang Baru' : undefined}
        onEmptyAction={!hasActiveFilter && canCreate ? openCreateModal : undefined}
      />

      {/* POPUP MODAL FOR CREATE & EDIT WAREHOUSE */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingWarehouse ? `Edit Gudang — ${editingWarehouse.warehouseCode}` : 'Tambah Gudang Baru'}
        subtitle="Kelola fasilitas penyimpanan inventory dan logistik terpisah dari lokasi operasional."
        maxWidth="max-w-2xl"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              loading={saving}
              onClick={handleSaveWarehouse}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              {editingWarehouse ? 'Simpan Perubahan' : 'Simpan Gudang'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSaveWarehouse} className="space-y-5" noValidate>
          <SectionDivider label="Informasi Utama Gudang" />

          <BlockGrid cols={12}>
            <FormField label="Business Induk" htmlFor="wh-biz" required className="md:col-span-6" error={formErrors.businessId}>
              <SelectInput
                id="wh-biz"
                value={form.businessId}
                onChange={(e) => {
                  const nextBizId = e.target.value;
                  const matching = branches.filter((b) => b.businessId === nextBizId);
                  const currentBranchStillValid = matching.some((b) => b.id === form.branchId);
                  setForm((p) => ({
                    ...p,
                    businessId: nextBizId,
                    branchId: currentBranchStillValid
                      ? p.branchId
                      : (matching[0]?.id || branches[0]?.id || ''),
                  }));
                }}
                hasError={Boolean(formErrors.businessId)}
              >
                {availableBusinesses.map((b) => (
                  <option key={b.businessId} value={b.businessId}>
                    [{b.businessCode}] {b.businessName}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Cabang Terkait" htmlFor="wh-branch" required className="md:col-span-6" error={formErrors.branchId}>
              <SelectInput
                id="wh-branch"
                value={form.branchId}
                onChange={(e) => setForm((p) => ({ ...p, branchId: e.target.value }))}
                hasError={Boolean(formErrors.branchId)}
              >
                <option value="">-- Pilih Cabang Terkait --</option>
                {branchesForFormBusiness.map((b) => (
                  <option key={b.id} value={b.id}>
                    [{b.branchCode}] {b.branchName}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              label="Kode Gudang"
              htmlFor="wh-code"
              required={!editingWarehouse}
              hint={editingWarehouse ? 'Kode gudang permanen' : 'Misal: WH-JKT-02'}
              className="md:col-span-4"
              error={formErrors.warehouseCode}
            >
              <TextInput
                id="wh-code"
                value={form.warehouseCode}
                onChange={(e) => setForm((p) => ({ ...p, warehouseCode: e.target.value.toUpperCase() }))}
                placeholder="WH-JKT-02"
                mono
                disabled={Boolean(editingWarehouse)}
                hasError={Boolean(formErrors.warehouseCode)}
              />
            </FormField>

            <FormField
              label="Nama Gudang"
              htmlFor="wh-name"
              required
              className="md:col-span-5"
              error={formErrors.warehouseName}
            >
              <TextInput
                id="wh-name"
                value={form.warehouseName}
                onChange={(e) => setForm((p) => ({ ...p, warehouseName: e.target.value }))}
                placeholder="Contoh: Gudang Logistik Utama"
                hasError={Boolean(formErrors.warehouseName)}
              />
            </FormField>

            <FormField label="Jenis Gudang" htmlFor="wh-type" className="md:col-span-3">
              <SelectInput
                id="wh-type"
                value={form.warehouseType}
                onChange={(e) => setForm((p) => ({ ...p, warehouseType: e.target.value as WarehouseType }))}
              >
                {Object.entries(WAREHOUSE_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Status" htmlFor="wh-status" className="md:col-span-4">
              <SelectInput
                id="wh-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as WarehouseStatus }))}
              >
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          <SectionDivider label="Alamat Lengkap Gudang (Master Wilayah)" />

          <RegionAddressFields
            value={form.warehouseAddress}
            onChange={(nextAddr) => setForm((p) => ({ ...p, warehouseAddress: nextAddr }))}
            errors={formErrors}
            errorPrefix="warehouseAddress."
            idPrefix="wh-reg"
          />

          <SectionDivider label="Penanggung Jawab Gudang (PIC)" />

          <BlockGrid cols={2}>
            <FormField label="Nama PIC" htmlFor="wh-pic">
              <TextInput
                id="wh-pic"
                value={form.picName}
                onChange={(e) => setForm((p) => ({ ...p, picName: e.target.value }))}
                placeholder="Nama kepala gudang / logistik"
              />
            </FormField>
            <FormField label="No. Telepon / WhatsApp" htmlFor="wh-phone">
              <TextInput
                id="wh-phone"
                value={form.picPhone}
                onChange={(e) => setForm((p) => ({ ...p, picPhone: e.target.value }))}
                placeholder="+62 812-..."
                mono
              />
            </FormField>
          </BlockGrid>
        </form>
      </Modal>

      {/* DETAIL WAREHOUSE MODAL */}
      <Modal
        open={Boolean(detailWarehouse)}
        onClose={() => setDetailWarehouse(null)}
        title={detailWarehouse ? `Detail Gudang — ${detailWarehouse.warehouseCode}` : 'Detail Gudang'}
        subtitle={detailWarehouse?.warehouseName}
        footer={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setDetailWarehouse(null)}>
              Tutup
            </Button>
            {detailWarehouse && canUpdate && (
              <Button
                variant="primary"
                leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                onClick={() => {
                  const target = detailWarehouse;
                  setDetailWarehouse(null);
                  openEditModal(target);
                }}
              >
                Edit Gudang
              </Button>
            )}
          </div>
        }
      >
        {detailWarehouse && (
          <div className="space-y-4 text-xs">
            <DetailGrid cols={2}>
              <DetailItem label="Kode Gudang" value={detailWarehouse.warehouseCode} mono />
              <DetailItem label="Nama Gudang" value={detailWarehouse.warehouseName} />
              <DetailItem
                label="Jenis Gudang"
                value={WAREHOUSE_TYPE_LABELS[detailWarehouse.warehouseType] || detailWarehouse.warehouseType}
              />
              <DetailItem
                label="Status"
                value={
                  <StatusBadge
                    label={detailWarehouse.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                    tone={detailWarehouse.status === 'ACTIVE' ? 'success' : 'neutral'}
                  />
                }
              />
              <DetailItem
                label="Business Induk"
                value={
                  availableBusinesses.find((b) => b.businessId === detailWarehouse.businessId)?.businessName || '-'
                }
              />
              <DetailItem
                label="Cabang Terkait"
                value={branches.find((b) => b.id === detailWarehouse.branchId)?.branchName || '-'}
              />
            </DetailGrid>

            <SectionDivider label="Alamat Lengkap Gudang" />

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">{detailWarehouse.warehouseAddress?.alamatLengkap}</p>
                  <p className="text-slate-600">
                    Kel. {detailWarehouse.warehouseAddress?.kelurahanDesa}, Kec. {detailWarehouse.warehouseAddress?.kecamatan}
                  </p>
                  <p className="text-slate-600">
                    {detailWarehouse.warehouseAddress?.kabupatenKota}, Prov. {detailWarehouse.warehouseAddress?.provinsi} {detailWarehouse.warehouseAddress?.kodePos}
                  </p>
                  {detailWarehouse.warehouseAddress?.koordinatPeta && (
                    <p className="font-mono-tabular text-[#0D5C7A] pt-1">
                      Koordinat / Peta: {detailWarehouse.warehouseAddress.koordinatPeta}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <SectionDivider label="Kontak & PIC" />

            <DetailGrid cols={2}>
              <DetailItem label="Nama PIC" value={detailWarehouse.picName || '-'} />
              <DetailItem label="Telepon" value={detailWarehouse.picPhone || '-'} mono />
            </DetailGrid>
          </div>
        )}
      </Modal>

      {/* DELETE CONFIRMATION */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Gudang?"
        subtitle={deleteTarget ? `${deleteTarget.warehouseCode} — ${deleteTarget.warehouseName}` : undefined}
        message="Gudang yang belum memiliki saldo atau riwayat transaksi akan dihapus permanen. Lanjutkan?"
        confirmLabel="Ya, Hapus Gudang"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={handleDeleteWarehouse}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
