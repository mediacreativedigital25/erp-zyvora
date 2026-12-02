import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  MapPin,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  BlockGrid,
  Breadcrumb,
  Button,
  CodeBadge,
  DataTable,
  DetailGrid,
  DetailItem,
  FormField,
  Modal,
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
  BranchRecord,
  BusinessIdentity,
  HeadquartersAddress,
  OrgUnitStatus,
  UserRole,
} from '../../types/erp';

export function BranchLocationPage({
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
  const { canCreate, canUpdate } = getMenuCrudPermissions(permissions, userRole, 'bm-pb-branches');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [businesses, setBusinesses] = useState<BusinessIdentity[]>([]);
  const [tenantInfo, setTenantInfo] = useState<{ tenantCode: string; tenantName: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrgUnitStatus>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchRecord | null>(null);
  const [detailBranch, setDetailBranch] = useState<BranchRecord | null>(null);

  const [branchForm, setBranchForm] = useState<{
    businessId: string;
    branchCode: string;
    branchName: string;
    isHeadquarters: boolean;
    branchAddress: HeadquartersAddress;
    phone: string;
    email: string;
    managerName: string;
    status: OrgUnitStatus;
  }>({
    businessId,
    branchCode: '',
    branchName: '',
    isHeadquarters: false,
    branchAddress: { ...EMPTY_REGION_ADDRESS },
    phone: '',
    email: '',
    managerName: '',
    status: 'ACTIVE',
  });
  const [branchErrors, setBranchErrors] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const [treeRes, bizRes] = await Promise.all([
        api.get<{ data?: { branches?: BranchRecord[]; tenant?: { tenantCode: string; tenantName: string } } }>('/api/organization-structure/tree'),
        api.get<{ data?: { businesses?: BusinessIdentity[] } }>('/api/organization-structure/businesses'),
      ]);

      if (treeRes?.data) {
        setBranches(treeRes.data.branches || []);
        if (treeRes.data.tenant) {
          setTenantInfo(treeRes.data.tenant);
        }
      }
      if (bizRes?.data) {
        setBusinesses(bizRes.data.businesses || []);
      }
    } catch {
      setToast({ tone: 'error', message: 'Gagal memuat data cabang dan lokasi.' });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredBranches = useMemo(() => {
    return branches.filter((b) => {
      if (businessFilter !== 'ALL' && b.businessId !== businessFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          b.branchCode.toLowerCase().includes(q) ||
          b.branchName.toLowerCase().includes(q) ||
          b.city.toLowerCase().includes(q) ||
          b.province.toLowerCase().includes(q) ||
          b.address.toLowerCase().includes(q) ||
          b.managerName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [branches, businessFilter, statusFilter, searchQuery]);

  const pagedBranches = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredBranches.slice(start, start + pageSize);
  }, [filteredBranches, page, pageSize]);

  function openCreateModal() {
    setEditingBranch(null);
    setBranchForm({
      businessId: businessId || businesses[0]?.businessId || '',
      branchCode: '',
      branchName: '',
      isHeadquarters: false,
      branchAddress: { ...EMPTY_REGION_ADDRESS },
      phone: '',
      email: '',
      managerName: '',
      status: 'ACTIVE',
    });
    setBranchErrors({});
    setModalOpen(true);
  }

  function openEditModal(branch: BranchRecord) {
    setEditingBranch(branch);
    setBranchForm({
      businessId: branch.businessId,
      branchCode: branch.branchCode,
      branchName: branch.branchName,
      isHeadquarters: branch.isHeadquarters,
      branchAddress: branch.branchAddress
        ? { ...branch.branchAddress }
        : {
            negara: branch.negara || 'ID',
            provinsi: branch.province || '',
            kabupatenKota: branch.city || '',
            kecamatan: branch.district || '',
            kelurahanDesa: branch.village || '',
            kodePos: branch.postalCode || '',
            alamatLengkap: branch.address || '',
            koordinatPeta: branch.mapCoordinate || '',
          },
      phone: branch.phone || '',
      email: branch.email || '',
      managerName: branch.managerName || '',
      status: branch.status,
    });
    setBranchErrors({});
    setModalOpen(true);
  }

  function validateForm(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!branchForm.businessId) {
      errors.businessId = 'Business induk wajib dipilih.';
    }
    const code = branchForm.branchCode.trim().toUpperCase();
    if (!code) {
      errors.branchCode = 'Kode Branch wajib diisi.';
    } else if (!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)) {
      errors.branchCode = 'Kode Branch harus 2–20 karakter alfanumerik huruf besar atau tanda hubung (-).';
    }
    if (!branchForm.branchName.trim() || branchForm.branchName.trim().length < 2) {
      errors.branchName = 'Nama Branch minimal 2 karakter.';
    }
    const addr = branchForm.branchAddress;
    if (!addr.provinsi) errors['branchAddress.provinsi'] = 'Provinsi wajib dipilih.';
    if (!addr.kabupatenKota) errors['branchAddress.kabupatenKota'] = 'Kabupaten/Kota wajib dipilih.';
    if (!addr.kecamatan) errors['branchAddress.kecamatan'] = 'Kecamatan wajib dipilih.';
    if (!addr.kelurahanDesa) errors['branchAddress.kelurahanDesa'] = 'Desa/Kelurahan wajib dipilih.';
    if (!addr.kodePos.trim()) {
      errors['branchAddress.kodePos'] = 'Kode Pos wajib diisi.';
    } else if (addr.negara === 'ID' && !/^\d{5}$/.test(addr.kodePos.trim())) {
      errors['branchAddress.kodePos'] = 'Kode Pos Indonesia harus 5 digit angka.';
    }
    if (!addr.alamatLengkap.trim()) {
      errors['branchAddress.alamatLengkap'] = 'Alamat jalan, nomor, atau detail lokasi wajib diisi.';
    }
    return errors;
  }

  async function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateForm();
    if (Object.keys(errs).length > 0) {
      setBranchErrors(errs);
      setToast({ tone: 'error', message: 'Lengkapi seluruh data cabang dan alamat wilayah bertingkat.' });
      return;
    }

    setSaving(true);
    setBranchErrors({});
    try {
      const api = createApiClient(tenantId, businessId);
      const url = editingBranch
        ? `/api/organization-structure/branches/${editingBranch.id}`
        : '/api/organization-structure/branches';

      const payload = {
        businessId: branchForm.businessId,
        branchCode: branchForm.branchCode.trim().toUpperCase(),
        branchName: branchForm.branchName.trim(),
        isHeadquarters: branchForm.isHeadquarters,
        branchAddress: branchForm.branchAddress,
        phone: branchForm.phone.trim(),
        email: branchForm.email.trim(),
        managerName: branchForm.managerName.trim(),
        status: branchForm.status,
      };

      let res: { message?: string; fieldErrors?: Record<string, string> };
      if (editingBranch) {
        res = await api.put<{ message?: string; fieldErrors?: Record<string, string> }>(url, payload);
      } else {
        res = await api.post<{ message?: string; fieldErrors?: Record<string, string> }>(url, payload);
      }

      setModalOpen(false);
      await loadData();
      setToast({ tone: 'success', message: res?.message || 'Cabang berhasil disimpan.' });
    } catch (err) {
      setToast({ tone: 'error', message: err instanceof Error ? err.message : 'Gagal menyimpan Cabang.' });
    } finally {
      setSaving(false);
    }
  }

  const columns: DataColumn<BranchRecord>[] = [
    {
      key: 'branchCode',
      header: 'Kode & Nama Cabang',
      render: (row) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <CodeBadge code={row.branchCode} />
            <span className="font-semibold text-slate-900">{row.branchName}</span>
            {row.isHeadquarters && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#E6F4FA] text-[#0D5C7A] border border-sky-200">
                Pusat
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            {row.address}, {row.city}, {row.province} {row.postalCode}
          </p>
        </div>
      ),
    },
    {
      key: 'business',
      header: 'Business Induk',
      render: (row) => {
        const biz = businesses.find((b) => b.businessId === row.businessId);
        return (
          <div className="text-xs text-slate-700">
            <span className="font-medium text-slate-900 block">{biz?.businessName || row.businessId}</span>
            <span className="text-[11px] font-mono-tabular text-slate-500">{biz?.businessCode}</span>
          </div>
        );
      },
    },
    {
      key: 'contact',
      header: 'Kontak & Manager',
      render: (row) => (
        <div className="text-xs text-slate-700 space-y-0.5">
          <span className="font-medium text-slate-900 block">{row.managerName || '-'}</span>
          <span className="text-[11px] font-mono-tabular text-slate-500 block">{row.phone || row.email || '-'}</span>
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
            onClick={() => setDetailBranch(row)}
            title="Detail Cabang"
            aria-label="Detail Cabang"
          >
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(row)}
              title="Edit Cabang"
              aria-label="Edit Cabang"
            >
              <Edit3 className="w-3.5 h-3.5 text-slate-700" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Breadcrumb items={['Profil & Pengaturan Business', 'Cabang dan lokasi']} />

      {toast && (
        <ToastBanner tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />
      )}

      {/* Standalone UI Foundation Tabs Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Daftar Cabang &amp; Wilayah Operasional
          </span>
        </div>
        {tenantInfo && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Tenant:</span>
            <CodeBadge code={tenantInfo.tenantCode} />
            <span className="font-semibold text-slate-800">{tenantInfo.tenantName}</span>
          </div>
        )}
      </div>

      {/* Top Filter Box (UI Foundation BlockGrid + FormField) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <BlockGrid cols={12}>
          <FormField label="Pencarian Cabang" htmlFor="branch-search" className="md:col-span-5">
            <TextInput
              id="branch-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode, nama cabang, kota, provinsi, atau manager..."
            />
          </FormField>

          <FormField label="Filter Business" htmlFor="branch-biz-filter" className="md:col-span-4">
            <SelectInput
              id="branch-biz-filter"
              value={businessFilter}
              onChange={(e) => setBusinessFilter(e.target.value)}
            >
              <option value="ALL">Semua Business dalam Tenant</option>
              {businesses.map((b) => (
                <option key={b.businessId} value={b.businessId}>
                  [{b.businessCode}] {b.businessName}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Status" htmlFor="branch-status-filter" className="md:col-span-3">
            <SelectInput
              id="branch-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | OrgUnitStatus)}
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="INACTIVE">Nonaktif</option>
            </SelectInput>
          </FormField>
        </BlockGrid>

        {(searchQuery || businessFilter !== 'ALL' || statusFilter !== 'ALL') && (
          <div className="mt-3 flex justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setSearchQuery('');
                setBusinessFilter('ALL');
                setStatusFilter('ALL');
              }}
            >
              Reset Filter
            </Button>
          </div>
        )}
      </div>

      {/* Action Button Row (Left-Aligned) */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Tambah Cabang Baru
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={loadData}
          loading={loading}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Main DataTable */}
      <DataTable
        data={pagedBranches}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        page={page}
        pageSize={pageSize}
        totalItems={filteredBranches.length}
        onPageChange={setPage}
        onRowClick={(row) => setDetailBranch(row)}
        emptyTitle="Belum ada Cabang terdaftar"
        emptyDescription="Tambahkan cabang operasional baru dengan alamat lengkap dari provinsi hingga desa beserta titik koordinat."
        emptyActionLabel={canCreate ? 'Tambah Cabang Baru' : undefined}
        onEmptyAction={canCreate ? openCreateModal : undefined}
      />

      {/* POPUP MODAL FOR CREATE & EDIT BRANCH */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBranch ? `Edit Cabang — ${editingBranch.branchCode}` : 'Tambah Cabang Baru'}
        subtitle="Setiap Branch wajib memiliki alamat operasional lengkap dengan pilihan wilayah bertingkat."
        maxWidth="max-w-2xl"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              loading={saving}
              onClick={handleSaveBranch}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              {editingBranch ? 'Simpan Perubahan' : 'Simpan Cabang'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSaveBranch} className="space-y-5" noValidate>
          <SectionDivider label="Informasi Utama Cabang" />

          <BlockGrid cols={12}>
            <FormField label="Business Induk" htmlFor="b-biz" required className="md:col-span-6" error={branchErrors.businessId}>
              <SelectInput
                id="b-biz"
                value={branchForm.businessId}
                onChange={(e) => setBranchForm((p) => ({ ...p, businessId: e.target.value }))}
                hasError={Boolean(branchErrors.businessId)}
              >
                {businesses.map((b) => (
                  <option key={b.businessId} value={b.businessId}>
                    [{b.businessCode}] {b.businessName}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              label="Kode Branch"
              htmlFor="b-code"
              required
              hint="Misal: BR-JKT-02"
              className="md:col-span-6"
              error={branchErrors.branchCode}
            >
              <TextInput
                id="b-code"
                value={branchForm.branchCode}
                onChange={(e) => setBranchForm((p) => ({ ...p, branchCode: e.target.value }))}
                placeholder="BR-JKT-02"
                mono
                hasError={Boolean(branchErrors.branchCode)}
              />
            </FormField>

            <FormField
              label="Nama Cabang"
              htmlFor="b-name"
              required
              className="md:col-span-8"
              error={branchErrors.branchName}
            >
              <TextInput
                id="b-name"
                value={branchForm.branchName}
                onChange={(e) => setBranchForm((p) => ({ ...p, branchName: e.target.value }))}
                placeholder="Contoh: Cabang Operasional Kelapa Gading"
                hasError={Boolean(branchErrors.branchName)}
              />
            </FormField>

            <FormField label="Status" htmlFor="b-status" className="md:col-span-4">
              <SelectInput
                id="b-status"
                value={branchForm.status}
                onChange={(e) => setBranchForm((p) => ({ ...p, status: e.target.value as OrgUnitStatus }))}
              >
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          <SectionDivider label="Alamat Operasional Lengkap (Master Wilayah)" />

          <RegionAddressFields
            value={branchForm.branchAddress}
            onChange={(nextAddr) => setBranchForm((p) => ({ ...p, branchAddress: nextAddr }))}
            errors={branchErrors}
            errorPrefix="branchAddress."
            idPrefix="branch-reg"
          />

          <SectionDivider label="Kontak & Penanggung Jawab" />

          <BlockGrid cols={3}>
            <FormField label="Nama Manager / PIC" htmlFor="b-mgr">
              <TextInput
                id="b-mgr"
                value={branchForm.managerName}
                onChange={(e) => setBranchForm((p) => ({ ...p, managerName: e.target.value }))}
                placeholder="Nama penanggung jawab"
              />
            </FormField>
            <FormField label="Nomor Telepon" htmlFor="b-phone">
              <TextInput
                id="b-phone"
                value={branchForm.phone}
                onChange={(e) => setBranchForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+62 812-..."
                mono
              />
            </FormField>
            <FormField label="Email Cabang" htmlFor="b-email">
              <TextInput
                id="b-email"
                type="email"
                value={branchForm.email}
                onChange={(e) => setBranchForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="cabang@perusahaan.id"
              />
            </FormField>
          </BlockGrid>
        </form>
      </Modal>

      {/* DETAIL BRANCH MODAL */}
      <Modal
        open={Boolean(detailBranch)}
        onClose={() => setDetailBranch(null)}
        title={detailBranch ? `Detail Cabang — ${detailBranch.branchCode}` : 'Detail Cabang'}
        subtitle={detailBranch?.branchName}
        footer={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setDetailBranch(null)}>
              Tutup
            </Button>
            {detailBranch && canUpdate && (
              <Button
                variant="primary"
                leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                onClick={() => {
                  const target = detailBranch;
                  setDetailBranch(null);
                  openEditModal(target);
                }}
              >
                Edit Cabang
              </Button>
            )}
          </div>
        }
      >
        {detailBranch && (
          <div className="space-y-4 text-xs">
            <DetailGrid cols={2}>
              <DetailItem label="Kode Branch" value={detailBranch.branchCode} mono />
              <DetailItem label="Nama Branch" value={detailBranch.branchName} />
              <DetailItem
                label="Business Induk"
                value={businesses.find((b) => b.businessId === detailBranch.businessId)?.businessName || detailBranch.businessId}
              />
              <DetailItem
                label="Status"
                value={
                  <StatusBadge
                    label={detailBranch.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                    tone={detailBranch.status === 'ACTIVE' ? 'success' : 'neutral'}
                  />
                }
              />
            </DetailGrid>

            <SectionDivider label="Alamat Operasional Lengkap" />

            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">{detailBranch.branchAddress?.alamatLengkap || detailBranch.address}</p>
                  <p className="text-slate-600">
                    Kel. {detailBranch.branchAddress?.kelurahanDesa || detailBranch.village}, Kec. {detailBranch.branchAddress?.kecamatan || detailBranch.district}
                  </p>
                  <p className="text-slate-600">
                    {detailBranch.branchAddress?.kabupatenKota || detailBranch.city}, Prov. {detailBranch.branchAddress?.provinsi || detailBranch.province} {detailBranch.branchAddress?.kodePos || detailBranch.postalCode}
                  </p>
                  {detailBranch.branchAddress?.koordinatPeta && (
                    <p className="font-mono-tabular text-[#0D5C7A] pt-1">
                      Koordinat / Peta: {detailBranch.branchAddress.koordinatPeta}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <SectionDivider label="Kontak & Operasional" />

            <DetailGrid cols={3}>
              <DetailItem label="Manager / PIC" value={detailBranch.managerName || '-'} />
              <DetailItem label="Telepon" value={detailBranch.phone || '-'} mono />
              <DetailItem label="Email" value={detailBranch.email || '-'} />
            </DetailGrid>
          </div>
        )}
      </Modal>
    </div>
  );
}
