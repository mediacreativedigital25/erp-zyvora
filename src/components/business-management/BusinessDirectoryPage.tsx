import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  GitBranch,
  History,
  Lock,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  BlockGrid,
  Breadcrumb,
  Button,
  CodeBadge,
  DataTable,
  DetailGrid,
  DetailItem,
  Drawer,
  EmptyState,
  FormField,
  Modal,
  SectionDivider,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import {
  BUSINESS_CATEGORY_OPTIONS,
  BUSINESS_STATUS_LABELS,
  BUSINESS_TYPE_OPTIONS,
  getBusinessCategoryLabel,
  getBusinessStatusTone,
  getBusinessTypeLabel,
} from './businessOptions';
import { EMPTY_REGION_ADDRESS, RegionAddressFields } from './legal/RegionAddressFields';
import { validateRegionHierarchy } from './legal/legalOptions';
import { getMenuCrudPermissions } from '../../lib/permissions';
import type {
  AuditLogEntry,
  BranchRecord,
  BusinessDirectorySummary,
  BusinessPermission,
  BusinessStatus,
  BusinessType,
  HeadquartersAddress,
  OrgUnitStatus,
  TenantOrganizationSummary,
  UserRole,
} from '../../types/erp';

type DirectoryTabId = 'list' | 'audit';

interface BusinessesListPayload {
  tenant: TenantOrganizationSummary;
  businesses: BusinessDirectorySummary[];
  allBranches: BranchRecord[];
  nextAutoBusinessCode: string;
  storageMode?: 'SUPABASE' | 'LOCAL_FALLBACK';
}

function formatDateOnly(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
  }).format(d);
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

function getBusinessStatusLabel(status: BusinessStatus | string): string {
  if (status in BUSINESS_STATUS_LABELS) {
    return BUSINESS_STATUS_LABELS[status as BusinessStatus];
  }
  return status;
}

function getAuditEntityBadge(entityType: string): string {
  if (entityType === 'ORG_BUSINESS') return 'Business';
  if (entityType === 'ORG_MAPPING_RELATION') return 'Relasi Branch';
  if (entityType === 'ORG_BRANCH') return 'Branch';
  return entityType;
}

export function BusinessDirectoryPage({
  tenantId,
  businessId,
  userRole,
  permissions,
  onSelectBusiness,
}: {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: BusinessPermission[];
  onSelectBusiness: (selected: {
    id: string;
    tenantId: string;
    code: string;
    name: string;
  }) => void;
}) {
  const dirCrud = getMenuCrudPermissions(permissions, userRole, 'bm-pb-mapping');
  const canCreateBusiness = dirCrud.canCreate;
  const canEditBusiness = dirCrud.canUpdate;
  const canDeleteBusiness = dirCrud.canDelete;
  const canManageStatus = dirCrud.canUpdate || permissions.includes('business_profile:manage_status');
  const canManageRelations = dirCrud.canUpdate || permissions.includes('org_structure:manage_relations');
  const canReadAudit = permissions.includes('audit_log:read');

  const [activeTab, setActiveTab] = useState<DirectoryTabId>('list');
  const [directory, setDirectory] = useState<BusinessesListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  // Search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BusinessStatus>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | BusinessType>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Detail drawer state
  const [detailBusinessId, setDetailBusinessId] = useState<string | null>(null);
  const [branchToAttachId, setBranchToAttachId] = useState('');

  // Create / Edit Business Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingBusiness, setEditingBusiness] = useState<BusinessDirectorySummary | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [businessForm, setBusinessForm] = useState({
    businessName: '',
    commercialName: '',
    businessType: 'PT' as BusinessType,
    businessCategory: 'EVENT_WEDDING',
    description: '',
    businessStatus: 'ACTIVE' as BusinessStatus,
    primaryContact: '',
    contactEmail: '',
    contactPhone: '',
  });

  // Status Confirmation Modal
  const [statusTarget, setStatusTarget] = useState<BusinessDirectorySummary | null>(null);
  const [nextStatusValue, setNextStatusValue] = useState<BusinessStatus>('INACTIVE');

  // Delete Guard Modal
  const [deleteTarget, setDeleteTarget] = useState<BusinessDirectorySummary | null>(null);

  // Add Branch Modal inside Business relationship management (uses RegionAddressFields, never copies HQ)
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [branchErrors, setBranchErrors] = useState<Record<string, string>>({});
  const [branchForm, setBranchForm] = useState({
    businessId: '',
    branchCode: '',
    branchName: '',
    isHeadquarters: false,
    branchAddress: { ...EMPTY_REGION_ADDRESS } as HeadquartersAddress,
    phone: '',
    email: '',
    managerName: '',
    status: 'ACTIVE' as OrgUnitStatus,
  });

  // Audit Log tab (read-only)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditEntityFilter, setAuditEntityFilter] = useState<string>('BUSINESS_SCOPE');
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogEntry | null>(null);

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/organization-structure/businesses', {
        headers: {
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Gagal memuat Daftar Business.');
      }
      setDirectory(payload.data as BusinessesListPayload);
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal memuat Daftar Business.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId]);

  const loadAuditLogs = useCallback(async () => {
    if (!canReadAudit) {
      setAuditLogs([]);
      return;
    }
    setAuditLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (auditEntityFilter === 'ORG_BUSINESS' || auditEntityFilter === 'ORG_MAPPING_RELATION') {
        params.set('entityType', auditEntityFilter);
      }
      const res = await fetch(`/api/organization-structure/audit-logs?${params.toString()}`, {
        headers: {
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Gagal memuat Riwayat Log Business.');
      }
      const rows = (payload.data || []) as AuditLogEntry[];
      const filtered =
        auditEntityFilter === 'BUSINESS_SCOPE'
          ? rows.filter(
              (r) => r.entityType === 'ORG_BUSINESS' || r.entityType === 'ORG_MAPPING_RELATION'
            )
          : rows;
      setAuditLogs(filtered);
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal memuat Riwayat Log Business.',
        tone: 'error',
      });
    } finally {
      setAuditLoading(false);
    }
  }, [tenantId, businessId, canReadAudit, auditEntityFilter]);

  useEffect(() => {
    loadBusinesses();
  }, [loadBusinesses]);

  useEffect(() => {
    if (activeTab === 'audit') {
      loadAuditLogs();
    }
  }, [activeTab, loadAuditLogs]);

  const filteredBusinesses = useMemo(() => {
    const rows = directory?.businesses || [];
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((biz) => {
      if (statusFilter !== 'ALL' && biz.businessStatus !== statusFilter) return false;
      if (typeFilter !== 'ALL' && biz.businessType !== typeFilter) return false;
      if (!q) return true;
      const categoryLabel = getBusinessCategoryLabel(biz.businessCategory).toLowerCase();
      return (
        biz.businessCode.toLowerCase().includes(q) ||
        biz.businessName.toLowerCase().includes(q) ||
        biz.commercialName.toLowerCase().includes(q) ||
        biz.description.toLowerCase().includes(q) ||
        categoryLabel.includes(q)
      );
    });
  }, [directory, searchQuery, statusFilter, typeFilter]);

  const pagedBusinesses = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredBusinesses.slice(start, start + pageSize);
  }, [filteredBusinesses, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, typeFilter, pageSize]);

  const detailBusiness = useMemo(() => {
    if (!detailBusinessId || !directory) return null;
    return directory.businesses.find((b) => b.businessId === detailBusinessId) || null;
  }, [detailBusinessId, directory]);

  const attachableBranches = useMemo(() => {
    if (!detailBusiness || !directory) return [];
    return directory.allBranches.filter((br) => br.businessId !== detailBusiness.businessId);
  }, [detailBusiness, directory]);

  useEffect(() => {
    setBranchToAttachId(attachableBranches[0]?.id || '');
  }, [attachableBranches]);

  function openCreateModal() {
    setEditingBusiness(null);
    setFormErrors({});
    setBusinessForm({
      businessName: '',
      commercialName: '',
      businessType: 'PT',
      businessCategory: 'EVENT_WEDDING',
      description: '',
      businessStatus: 'ACTIVE',
      primaryContact: '',
      contactEmail: '',
      contactPhone: '',
    });
    setFormModalOpen(true);
  }

  function openEditModal(biz: BusinessDirectorySummary) {
    setEditingBusiness(biz);
    setFormErrors({});
    setBusinessForm({
      businessName: biz.businessName,
      commercialName: biz.commercialName || biz.businessName,
      businessType: biz.businessType,
      businessCategory: biz.businessCategory || 'EVENT_WEDDING',
      description: biz.description || '',
      businessStatus: biz.businessStatus,
      primaryContact: biz.primaryContact || '',
      contactEmail: biz.contactEmail || '',
      contactPhone: biz.contactPhone || '',
    });
    setFormModalOpen(true);
  }

  function openStatusModal(biz: BusinessDirectorySummary, nextStatus?: BusinessStatus) {
    setStatusTarget(biz);
    setNextStatusValue(nextStatus || (biz.businessStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'));
  }

  function openCreateBranchModal(targetBiz: BusinessDirectorySummary) {
    setBranchErrors({});
    // Always blank operational address (never copy Business HQ address)
    setBranchForm({
      businessId: targetBiz.businessId,
      branchCode: '',
      branchName: '',
      isHeadquarters: targetBiz.branchCount === 0,
      branchAddress: { ...EMPTY_REGION_ADDRESS },
      phone: '',
      email: '',
      managerName: '',
      status: 'ACTIVE',
    });
    setBranchModalOpen(true);
  }

  async function handleSaveBusiness(e: React.FormEvent) {
    e.preventDefault();
    const clientErrors: Record<string, string> = {};
    if (!businessForm.businessName.trim() || businessForm.businessName.trim().length < 2) {
      clientErrors.businessName = 'Nama Business wajib diisi (minimal 2 karakter).';
    }
    if (!businessForm.businessCategory.trim()) {
      clientErrors.businessCategory = 'Kategori Usaha wajib dipilih.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setFormErrors(clientErrors);
      return;
    }

    setSaving(true);
    setFormErrors({});
    try {
      if (editingBusiness) {
        const res = await fetch(
          `/api/organization-structure/businesses/${encodeURIComponent(editingBusiness.businessId)}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'x-tenant-id': tenantId,
              'x-business-id': businessId,
            },
            body: JSON.stringify({
              businessName: businessForm.businessName.trim(),
              commercialName:
                businessForm.commercialName.trim() || businessForm.businessName.trim(),
              businessType: businessForm.businessType,
              businessCategory: businessForm.businessCategory,
              description: businessForm.description.trim(),
              primaryContact: businessForm.primaryContact.trim(),
              contactEmail: businessForm.contactEmail.trim(),
              contactPhone: businessForm.contactPhone.trim(),
            }),
          }
        );
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (payload.fieldErrors) setFormErrors(payload.fieldErrors);
          throw new Error(payload.error || 'Gagal memperbarui informasi Business.');
        }
        setFormModalOpen(false);
        await loadBusinesses();
        setToast({
          message: payload.message || 'Informasi Business berhasil diperbarui.',
          tone: 'success',
        });
      } else {
        const res = await fetch('/api/organization-structure/businesses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenantId,
            'x-business-id': businessId,
          },
          body: JSON.stringify({
            businessName: businessForm.businessName.trim(),
            commercialName:
              businessForm.commercialName.trim() || businessForm.businessName.trim(),
            businessType: businessForm.businessType,
            businessCategory: businessForm.businessCategory,
            description: businessForm.description.trim(),
            businessStatus: businessForm.businessStatus,
            primaryContact: businessForm.primaryContact.trim(),
            contactEmail: businessForm.contactEmail.trim(),
            contactPhone: businessForm.contactPhone.trim(),
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (payload.fieldErrors) setFormErrors(payload.fieldErrors);
          throw new Error(payload.error || 'Gagal menambahkan Business baru.');
        }
        setFormModalOpen(false);
        await loadBusinesses();
        if (payload.data?.businessId) {
          setDetailBusinessId(payload.data.businessId);
        }
        setToast({
          message: payload.message || 'Business baru berhasil dibuat dengan kode permanen.',
          tone: 'success',
        });
      }
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal menyimpan data Business.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmStatus() {
    if (!statusTarget) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/organization-structure/businesses/${encodeURIComponent(statusTarget.businessId)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenantId,
            'x-business-id': businessId,
          },
          body: JSON.stringify({ status: nextStatusValue }),
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Gagal mengubah status Business.');
      }
      setStatusTarget(null);
      await loadBusinesses();
      setToast({
        message: payload.message || 'Status Business berhasil diperbarui.',
        tone: 'success',
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal mengubah status Business.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBusiness() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/organization-structure/businesses/${encodeURIComponent(deleteTarget.businessId)}`,
        {
          method: 'DELETE',
          headers: {
            'x-tenant-id': tenantId,
            'x-business-id': businessId,
          },
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Business tidak dapat dihapus.');
      }
      setDeleteTarget(null);
      setDetailBusinessId(null);
      await loadBusinesses();
      setToast({
        message: payload.message || 'Business berhasil dihapus.',
        tone: 'success',
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Business tidak dapat dihapus.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAttachExistingBranch() {
    if (!detailBusiness || !branchToAttachId || !directory) return;
    const sourceBranch = directory.allBranches.find((b) => b.id === branchToAttachId);
    if (!sourceBranch) return;

    setSaving(true);
    try {
      const res = await fetch(
        `/api/organization-structure/branches/${encodeURIComponent(sourceBranch.id)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenantId,
            'x-business-id': businessId,
          },
          body: JSON.stringify({
            businessId: detailBusiness.businessId,
            branchCode: sourceBranch.branchCode,
            branchName: sourceBranch.branchName,
            isHeadquarters: sourceBranch.isHeadquarters,
            branchAddress: sourceBranch.branchAddress,
            phone: sourceBranch.phone,
            email: sourceBranch.email,
            managerName: sourceBranch.managerName,
            status: sourceBranch.status,
          }),
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Gagal memindahkan Branch ke Business ini.');
      }
      await loadBusinesses();
      setToast({
        message:
          payload.message ||
          `Branch ${sourceBranch.branchCode} berhasil dihubungkan ke ${detailBusiness.businessCode}.`,
        tone: 'success',
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal mengelola hubungan Branch.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    const clientErrors: Record<string, string> = {};
    if (!branchForm.branchCode.trim()) {
      clientErrors.branchCode = 'Kode Branch wajib diisi.';
    }
    if (!branchForm.branchName.trim() || branchForm.branchName.trim().length < 2) {
      clientErrors.branchName = 'Nama Branch minimal 2 karakter.';
    }
    const regionErrs = validateRegionHierarchy(branchForm.branchAddress);
    for (const [k, msg] of Object.entries(regionErrs)) {
      clientErrors[`branchAddress.${k}`] = msg;
    }
    if (!branchForm.branchAddress.kodePos.trim()) {
      clientErrors['branchAddress.kodePos'] = 'Kode Pos Branch wajib diisi.';
    }
    if (!branchForm.branchAddress.alamatLengkap.trim()) {
      clientErrors['branchAddress.alamatLengkap'] = 'Alamat lengkap Branch wajib diisi.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setBranchErrors(clientErrors);
      return;
    }

    setSaving(true);
    setBranchErrors({});
    try {
      const res = await fetch('/api/organization-structure/branches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify(branchForm),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors) setBranchErrors(payload.fieldErrors);
        throw new Error(payload.error || 'Gagal menambahkan Branch baru.');
      }
      setBranchModalOpen(false);
      await loadBusinesses();
      setToast({
        message: payload.message || 'Branch baru berhasil dihubungkan ke Business.',
        tone: 'success',
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal menambahkan Branch baru.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  const businessColumns: DataColumn<BusinessDirectorySummary>[] = [
    {
      key: 'code',
      header: 'Kode Business',
      mono: true,
      widthClass: 'w-32',
      render: (row) => <CodeBadge code={row.businessCode} />,
    },
    {
      key: 'name',
      header: 'Nama Business',
      render: (row) => (
        <div className="min-w-0 max-w-xs py-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-900 truncate">{row.businessName}</span>
            {row.businessId === businessId && (
              <span className="text-[10px] font-semibold text-[#0D5C7A] shrink-0">
                (Aktif)
              </span>
            )}
          </div>
          {row.description ? (
            <p className="text-[11px] text-slate-500 truncate mt-0.5">{row.description}</p>
          ) : (
            <p className="text-[11px] text-slate-400 truncate mt-0.5">{row.commercialName}</p>
          )}
        </div>
      ),
    },
    {
      key: 'classification',
      header: 'Jenis & Kategori Usaha',
      render: (row) => (
        <div className="text-xs text-slate-700 leading-snug">
          <span className="font-medium text-slate-800">
            {getBusinessTypeLabel(row.businessType)}
          </span>
          <span className="block text-[11px] text-slate-500">
            {getBusinessCategoryLabel(row.businessCategory)}
          </span>
        </div>
      ),
    },
    {
      key: 'branches',
      header: 'Branch',
      align: 'center',
      mono: true,
      render: (row) => (
        <span className="text-xs font-mono-tabular text-slate-700">
          <strong className="text-slate-900">{row.activeBranchCount}</strong>
          <span className="text-slate-400"> / {row.branchCount}</span>
        </span>
      ),
    },
    {
      key: 'transactions',
      header: 'Transaksi Historis',
      align: 'right',
      mono: true,
      render: (row) => (
        <span className="text-xs font-mono-tabular text-slate-700">
          {row.historicalTransactionCount} dok
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status Business',
      render: (row) => (
        <StatusBadge
          label={getBusinessStatusLabel(row.businessStatus)}
          tone={getBusinessStatusTone(row.businessStatus)}
        />
      ),
    },
    {
      key: 'createdAt',
      header: 'Tanggal Dibuat',
      mono: true,
      render: (row) => (
        <span className="text-xs font-mono-tabular text-slate-600 whitespace-nowrap">
          {formatDateOnly(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div
          className="flex items-center justify-end gap-1 whitespace-nowrap"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDetailBusinessId(row.businessId)}
            title="Detail Business"
            aria-label="Detail Business"
          >
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {canEditBusiness && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(row)}
              title="Edit Business"
              aria-label="Edit Business"
            >
              <Edit3 className="w-3.5 h-3.5 text-slate-700" />
            </Button>
          )}
          {canManageStatus && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openStatusModal(row)}
              title={row.businessStatus === 'ACTIVE' ? 'Nonaktifkan Business' : 'Aktifkan Business'}
              aria-label={row.businessStatus === 'ACTIVE' ? 'Nonaktifkan Business' : 'Aktifkan Business'}
            >
              <Power
                className={`w-3.5 h-3.5 ${
                  row.businessStatus === 'ACTIVE' ? 'text-amber-600' : 'text-emerald-600'
                }`}
              />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const auditColumns: DataColumn<AuditLogEntry>[] = [
    {
      key: 'createdAt',
      header: 'Waktu Perubahan',
      mono: true,
      render: (row) => (
        <span className="font-mono-tabular text-slate-700 whitespace-nowrap">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'entityType',
      header: 'Entitas',
      render: (row) => (
        <span className="text-xs font-semibold text-slate-800">
          {getAuditEntityBadge(row.entityType)}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Aksi',
      render: (row) => (
        <StatusBadge
          label={
            row.action === 'CREATE'
              ? 'Tambah'
              : row.action === 'STATUS_CHANGE'
              ? 'Status'
              : 'Ubah'
          }
          tone={
            row.action === 'CREATE'
              ? 'success'
              : row.action === 'STATUS_CHANGE'
              ? 'warning'
              : 'info'
          }
        />
      ),
    },
    {
      key: 'actor',
      header: 'Pengguna',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.actorName}</p>
          <p className="text-[11px] text-slate-500">{row.actorRole}</p>
        </div>
      ),
    },
    {
      key: 'summary',
      header: 'Ringkasan Perubahan',
      render: (row) => (
        <div className="space-y-0.5 max-w-md">
          {row.changedFields.slice(0, 2).map((cf, idx) => (
            <p key={cf.field + idx} className="text-[11px] text-slate-700 truncate">
              <strong className="text-slate-900">{cf.label}:</strong>{' '}
              <span className="text-slate-400">{cf.from || '-'}</span> →{' '}
              <span className="text-[#0D5C7A] font-medium">{cf.to || '-'}</span>
            </p>
          ))}
        </div>
      ),
    },
    {
      key: 'view',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<Eye className="w-3.5 h-3.5" />}
          onClick={() => setSelectedAuditLog(row)}
        >
          Lihat
        </Button>
      ),
    },
  ];

  const hasActiveFilter =
    Boolean(searchQuery.trim()) || typeFilter !== 'ALL' || statusFilter !== 'ALL';

  return (
    <div className="space-y-5">
      <Breadcrumb items={['Struktur Organisasi', 'Daftar Business']} />

      {toast && (
        <ToastBanner
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}

      {/* Standalone UI Foundation Tabs Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as DirectoryTabId)}
          tabs={[
            { id: 'list', label: 'Daftar Business', count: directory?.businesses.length },
            { id: 'audit', label: 'Riwayat Log' },
          ]}
        />

        {directory && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Tenant:</span>
            <CodeBadge code={directory.tenant.tenantCode} />
            <span className="font-semibold text-slate-800">{directory.tenant.tenantName}</span>
          </div>
        )}
      </div>

      {/* Adaptive Top Filter Box (UI Foundation BlockGrid + FormField) */}
      {activeTab === 'list' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <BlockGrid cols={12}>
            <FormField label="Pencarian Business" htmlFor="dir-search" className="md:col-span-5">
              <TextInput
                id="dir-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode (BUS...), nama business, atau kategori..."
              />
            </FormField>

            <FormField label="Jenis Usaha" htmlFor="dir-filter-type" className="md:col-span-3">
              <SelectInput
                id="dir-filter-type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | BusinessType)}
              >
                <option value="ALL">Semua Jenis Usaha</option>
                {BUSINESS_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Status Business" htmlFor="dir-filter-status" className="md:col-span-2">
              <SelectInput
                id="dir-filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BusinessStatus)}
              >
                <option value="ALL">Semua Status</option>
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
                <option value="SUSPENDED">Ditangguhkan</option>
              </SelectInput>
            </FormField>

            <FormField label="Tampilkan" htmlFor="dir-page-size" className="md:col-span-2">
              <SelectInput
                id="dir-page-size"
                value={String(pageSize)}
                onChange={(e) => setPageSize(Number(e.target.value))}
              >
                <option value="10">10 data</option>
                <option value="25">25 data</option>
                <option value="50">50 data</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          {hasActiveFilter && (
            <div className="mt-3 flex justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('ALL');
                  setStatusFilter('ALL');
                }}
              >
                Reset Filter
              </Button>
            </div>
          )}
        </div>
      ) : (
        canReadAudit && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <BlockGrid cols={12}>
              <FormField label="Filter Aktivitas Log" htmlFor="dir-audit-filter" className="md:col-span-5">
                <SelectInput
                  id="dir-audit-filter"
                  value={auditEntityFilter}
                  onChange={(e) => setAuditEntityFilter(e.target.value)}
                >
                  <option value="BUSINESS_SCOPE">Business & Relasi Branch</option>
                  <option value="ORG_BUSINESS">Hanya Entitas Business</option>
                  <option value="ORG_MAPPING_RELATION">Hanya Relasi Branch</option>
                </SelectInput>
              </FormField>
              <div className="md:col-span-7 flex items-end pb-2">
                <span className="text-xs text-slate-500">
                  Riwayat Log bersifat read-only dan mencatat setiap pembuatan, perubahan informasi, status, dan relasi Branch.
                </span>
              </div>
            </BlockGrid>
          </div>
        )
      )}

      {/* UI Foundation Action Button Row (Left-Aligned) */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {activeTab === 'list' && canCreateBusiness && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Tambah Business
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={() => {
            loadBusinesses();
            if (activeTab === 'audit') loadAuditLogs();
          }}
          loading={loading || auditLoading}
        >
          Muat Ulang
        </Button>
      </div>

      {activeTab === 'list' && (
        <DataTable
          data={pagedBusinesses}
          columns={businessColumns}
          rowKey={(r) => r.businessId}
          loading={loading}
          page={page}
          pageSize={pageSize}
          totalItems={filteredBusinesses.length}
          onPageChange={setPage}
          onRowClick={(row) => setDetailBusinessId(row.businessId)}
          emptyTitle="Belum ada Business yang sesuai"
          emptyDescription="Sesuaikan pencarian atau filter, atau tambahkan Business baru di bawah Tenant aktif."
          emptyActionLabel={canCreateBusiness ? 'Tambah Business' : undefined}
          onEmptyAction={canCreateBusiness ? openCreateModal : undefined}
        />
      )}

      {activeTab === 'audit' && (
        !canReadAudit ? (
          <div className="bg-white border border-slate-200 rounded-xl py-10 text-center space-y-2">
            <Lock className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              Akses Riwayat Log Dibatasi
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Role <strong>{userRole}</strong> tidak memiliki permission{' '}
              <code className="font-mono-tabular">audit_log:read</code>.
            </p>
          </div>
        ) : (
          <DataTable
            data={auditLogs}
            columns={auditColumns}
            rowKey={(r) => r.id}
            loading={auditLoading}
            emptyTitle="Belum ada aktivitas perubahan Business"
            emptyDescription="Setiap pembuatan, pembaruan informasi, perubahan status, dan pemindahan Branch akan tercatat otomatis di sini."
            onRowClick={(row) => setSelectedAuditLog(row)}
          />
        )
      )}

      {/* DETAIL BUSINESS DRAWER */}
      <Drawer
        open={Boolean(detailBusiness)}
        onClose={() => setDetailBusinessId(null)}
        title={detailBusiness ? detailBusiness.businessName : 'Detail Business'}
        subtitle={
          detailBusiness
            ? `${detailBusiness.businessCode} · Tenant ${directory?.tenant.tenantCode || 'TNT-001'}`
            : undefined
        }
        widthClass="max-w-2xl"
        footer={
          detailBusiness ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {canDeleteBusiness && (
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    onClick={() => setDeleteTarget(detailBusiness)}
                  >
                    Hapus
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onSelectBusiness({
                      id: detailBusiness.businessId,
                      tenantId: detailBusiness.tenantId,
                      code: detailBusiness.businessCode,
                      name: detailBusiness.commercialName || detailBusiness.businessName,
                    });
                    setToast({
                      message: `Konteks aplikasi beralih ke ${detailBusiness.businessCode} — ${detailBusiness.businessName}.`,
                      tone: 'success',
                    });
                  }}
                >
                  Pilih Sebagai Konteks Aktif
                </Button>
                {canEditBusiness && (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                    onClick={() => openEditModal(detailBusiness)}
                  >
                    Edit Informasi
                  </Button>
                )}
                {canManageStatus && (
                  <Button
                    variant={detailBusiness.businessStatus === 'ACTIVE' ? 'danger' : 'primary'}
                    size="sm"
                    leftIcon={<Power className="w-3.5 h-3.5" />}
                    onClick={() => openStatusModal(detailBusiness)}
                  >
                    {detailBusiness.businessStatus === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                )}
              </div>
            </div>
          ) : undefined
        }
      >
        {detailBusiness && (
          <div className="space-y-5">
            {/* Status & Transaction Eligibility Notice */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0D5C7A]" />
                <CodeBadge code={detailBusiness.businessCode} />
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Kode Permanen
                </span>
              </div>
              <StatusBadge
                label={getBusinessStatusLabel(detailBusiness.businessStatus)}
                tone={getBusinessStatusTone(detailBusiness.businessStatus)}
              />
            </div>

            {detailBusiness.canAcceptNewTransactions ? (
              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Siap Menerima Transaksi Baru</p>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    Business berstatus Aktif sehingga diizinkan untuk pembuatan transaksi baru pada modul Sales, Purchasing, Finance, Accounting, dan Invoice.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Transaksi Baru Diblokir ({getBusinessStatusLabel(detailBusiness.businessStatus)})
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Business yang dinonaktifkan atau ditangguhkan tidak dapat menerima transaksi baru, namun seluruh histori transaksi ({detailBusiness.historicalTransactionCount} dokumen) tetap aman dan dapat diakses sesuai permission.
                  </p>
                </div>
              </div>
            )}

            <SectionDivider label="Informasi Identitas Business" />

            <DetailGrid cols={2}>
              <DetailItem label="Kode Business" value={detailBusiness.businessCode} mono />
              <DetailItem
                label="Tanggal Dibuat"
                value={formatDateTime(detailBusiness.createdAt)}
                mono
              />
              <DetailItem label="Nama Business" value={detailBusiness.businessName} />
              <DetailItem label="Nama Komersial" value={detailBusiness.commercialName} />
              <DetailItem
                label="Jenis Usaha"
                value={getBusinessTypeLabel(detailBusiness.businessType)}
              />
              <DetailItem
                label="Kategori Usaha"
                value={getBusinessCategoryLabel(detailBusiness.businessCategory)}
              />
              <DetailItem
                label="Primary Contact"
                value={detailBusiness.primaryContact || '-'}
              />
              <DetailItem
                label="Email / Telepon"
                value={
                  [detailBusiness.contactEmail, detailBusiness.contactPhone]
                    .filter(Boolean)
                    .join(' · ') || '-'
                }
              />
              <DetailItem
                label="Transaksi Historis"
                value={`${detailBusiness.historicalTransactionCount} dokumen tercatat`}
                mono
              />
              <DetailItem
                label="Diperbarui Terakhir"
                value={formatDateTime(detailBusiness.updatedAt)}
                mono
              />
              <DetailItem
                label="Deskripsi"
                value={detailBusiness.description || '-'}
                className="sm:col-span-2"
              />
            </DetailGrid>

            <SectionDivider label={`Hubungan Business & Branch (${detailBusiness.branchCount})`} />

            {canManageRelations && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Kelola Relasi Branch
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tambahkan Branch baru atau pindahkan Branch lain ke Business ini tanpa merusak histori transaksi.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={detailBusiness.businessStatus !== 'ACTIVE'}
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => openCreateBranchModal(detailBusiness)}
                  >
                    Tambah Branch
                  </Button>
                </div>

                {attachableBranches.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-200">
                    <SelectInput
                      aria-label="Pilih Branch untuk dipindahkan ke Business ini"
                      value={branchToAttachId}
                      disabled={detailBusiness.businessStatus !== 'ACTIVE' || saving}
                      onChange={(e) => setBranchToAttachId(e.target.value)}
                      className="flex-1"
                    >
                      {attachableBranches.map((br) => (
                        <option key={br.id} value={br.id}>
                          {br.branchCode} — {br.branchName} ({br.city})
                        </option>
                      ))}
                    </SelectInput>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={
                        detailBusiness.businessStatus !== 'ACTIVE' || !branchToAttachId || saving
                      }
                      loading={saving}
                      leftIcon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                      onClick={handleAttachExistingBranch}
                    >
                      Pindahkan ke Business Ini
                    </Button>
                  </div>
                )}

                {detailBusiness.businessStatus !== 'ACTIVE' && (
                  <p className="text-[11px] text-amber-700">
                    Aktifkan Business terlebih dahulu untuk menambahkan atau memindahkan Branch ke Business ini.
                  </p>
                )}
              </div>
            )}

            {detailBusiness.branches.length === 0 ? (
              <EmptyState
                title="Belum ada Branch terhubung"
                description="Business ini belum memiliki Branch. Tambahkan Branch baru atau hubungkan Branch eksisting di atas."
              />
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white overflow-hidden">
                {detailBusiness.branches.map((br) => (
                  <div
                    key={br.id}
                    className="p-3 flex items-start justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <GitBranch className="w-3.5 h-3.5 text-[#0D5C7A] shrink-0" />
                        <CodeBadge code={br.branchCode} />
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {br.branchName}
                        </span>
                        {br.isHeadquarters && (
                          <span className="text-[10px] font-semibold text-[#0D5C7A]">
                            (Cabang Utama)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {br.district}, {br.city}, {br.province} · {br.postalCode}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono-tabular text-slate-500">
                        {br.historicalTransactionCount} dok
                      </span>
                      <StatusBadge
                        label={br.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                        tone={br.status === 'ACTIVE' ? 'success' : 'neutral'}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* CREATE / EDIT BUSINESS MODAL */}
      <Modal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingBusiness ? 'Ubah Informasi Business' : 'Tambah Business Baru'}
        subtitle={
          editingBusiness
            ? `Mengubah profil ${editingBusiness.businessCode} (Kode Business permanen)`
            : `Menambahkan Business baru di bawah Tenant ${directory?.tenant.tenantName || 'Hizaki Enterprise Group'}`
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setFormModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="business-directory-form"
              loading={saving}
            >
              {editingBusiness ? 'Simpan Perubahan' : 'Buat Business'}
            </Button>
          </>
        }
      >
        <form id="business-directory-form" onSubmit={handleSaveBusiness} className="space-y-4">
          <BlockGrid cols={2}>
            <FormField
              label="Kode Business (Otomatis & Permanen)"
              htmlFor="dir-business-code"
              hint={
                editingBusiness
                  ? 'Kode Business bersifat permanen dan tidak dapat diedit manual.'
                  : 'Format otomatis: BUS + Kode Tenant + 3 digit urutan (sequence terpisah dari Branch).'
              }
            >
              <TextInput
                id="dir-business-code"
                value={
                  editingBusiness
                    ? editingBusiness.businessCode
                    : directory?.nextAutoBusinessCode || 'BUS001003'
                }
                disabled
                mono
              />
            </FormField>

            {editingBusiness ? (
              <FormField
                label="Status Business"
                hint="Gunakan tombol Aktifkan / Nonaktifkan pada tabel untuk mengubah status."
              >
                <div className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
                  <StatusBadge
                    label={getBusinessStatusLabel(editingBusiness.businessStatus)}
                    tone={getBusinessStatusTone(editingBusiness.businessStatus)}
                  />
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    {formatDateOnly(editingBusiness.createdAt)}
                  </span>
                </div>
              </FormField>
            ) : (
              <FormField label="Status Awal Business" required error={formErrors.businessStatus}>
                <SelectInput
                  value={businessForm.businessStatus}
                  onChange={(e) =>
                    setBusinessForm((p) => ({
                      ...p,
                      businessStatus: e.target.value as BusinessStatus,
                    }))
                  }
                >
                  <option value="ACTIVE">Aktif</option>
                  <option value="INACTIVE">Nonaktif</option>
                </SelectInput>
              </FormField>
            )}
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField
              label="Nama Business"
              htmlFor="dir-business-name"
              required
              error={formErrors.businessName}
            >
              <TextInput
                id="dir-business-name"
                value={businessForm.businessName}
                onChange={(e) => {
                  setBusinessForm((p) => ({ ...p, businessName: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, businessName: '' }));
                }}
                placeholder="Contoh: PT Hizaki Catering Nusantara"
                hasError={Boolean(formErrors.businessName)}
              />
            </FormField>

            <FormField
              label="Nama Komersial"
              htmlFor="dir-commercial-name"
              hint="Opsional — otomatis mengikuti Nama Business jika dikosongkan"
              error={formErrors.commercialName}
            >
              <TextInput
                id="dir-commercial-name"
                value={businessForm.commercialName}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, commercialName: e.target.value }))
                }
                placeholder="Contoh: Hizaki Catering"
                hasError={Boolean(formErrors.commercialName)}
              />
            </FormField>
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField
              label="Jenis Usaha"
              htmlFor="dir-business-type"
              required
              error={formErrors.businessType}
            >
              <SelectInput
                id="dir-business-type"
                value={businessForm.businessType}
                onChange={(e) =>
                  setBusinessForm((p) => ({
                    ...p,
                    businessType: e.target.value as BusinessType,
                  }))
                }
              >
                {BUSINESS_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              label="Kategori Usaha"
              htmlFor="dir-business-category"
              required
              error={formErrors.businessCategory}
            >
              <SelectInput
                id="dir-business-category"
                value={businessForm.businessCategory}
                onChange={(e) => {
                  setBusinessForm((p) => ({ ...p, businessCategory: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, businessCategory: '' }));
                }}
                hasError={Boolean(formErrors.businessCategory)}
              >
                {BUSINESS_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </BlockGrid>

          <FormField
            label="Deskripsi Business"
            htmlFor="dir-business-description"
            hint="Penjelasan singkat lini usaha dan cakupan operasional (maks. 1000 karakter)"
            error={formErrors.description}
          >
            <TextareaInput
              id="dir-business-description"
              rows={3}
              maxLength={1000}
              value={businessForm.description}
              onChange={(e) =>
                setBusinessForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Contoh: Unit usaha katering korporat dan jamuan resepsi di bawah Hizaki Group."
              hasError={Boolean(formErrors.description)}
            />
          </FormField>

          <BlockGrid cols={3}>
            <FormField label="Primary Contact" htmlFor="dir-primary-contact">
              <TextInput
                id="dir-primary-contact"
                value={businessForm.primaryContact}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, primaryContact: e.target.value }))
                }
                placeholder="Nama Penanggung Jawab"
              />
            </FormField>

            <FormField label="Email Bisnis" htmlFor="dir-contact-email" error={formErrors.contactEmail}>
              <TextInput
                id="dir-contact-email"
                value={businessForm.contactEmail}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, contactEmail: e.target.value }))
                }
                placeholder="halo@perusahaan.id"
                hasError={Boolean(formErrors.contactEmail)}
              />
            </FormField>

            <FormField label="Telepon" htmlFor="dir-contact-phone">
              <TextInput
                id="dir-contact-phone"
                value={businessForm.contactPhone}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, contactPhone: e.target.value }))
                }
                placeholder="+62 812-..."
                mono
              />
            </FormField>
          </BlockGrid>
        </form>
      </Modal>

      {/* STATUS MODAL */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={
          nextStatusValue === 'ACTIVE'
            ? 'Aktifkan Kembali Business'
            : nextStatusValue === 'SUSPENDED'
            ? 'Tangguhkan Business'
            : 'Nonaktifkan Business'
        }
        subtitle={
          statusTarget
            ? `${statusTarget.businessCode} — ${statusTarget.businessName}`
            : undefined
        }
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setStatusTarget(null)}>
              Batal
            </Button>
            <Button
              variant={nextStatusValue === 'ACTIVE' ? 'primary' : 'danger'}
              onClick={handleConfirmStatus}
              loading={saving}
            >
              {nextStatusValue === 'ACTIVE' ? 'Aktifkan Business' : 'Nonaktifkan Business'}
            </Button>
          </>
        }
      >
        {statusTarget && (
          <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <p>
              {nextStatusValue === 'ACTIVE'
                ? 'Business yang aktif dapat kembali menerima transaksi baru serta penambahan Branch di bawahnya.'
                : 'Business yang dinonaktifkan tidak boleh menerima transaksi baru di modul manapun.'}
            </p>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2 text-[11px]">
              <ShieldCheck className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
              <span>
                Histori transaksi ({statusTarget.historicalTransactionCount} dokumen) tetap aman
                dan tetap dapat diakses sesuai permission pengguna.
              </span>
            </div>
          </div>
        )}
      </Modal>

      {/* DELETE PROTECTION MODAL */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Business"
        subtitle={
          deleteTarget
            ? `${deleteTarget.businessCode} — ${deleteTarget.businessName}`
            : undefined
        }
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Tutup
            </Button>
            <Button variant="danger" onClick={handleDeleteBusiness} loading={saving}>
              Coba Hapus Business
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Proteksi Integritas Data Historis</p>
                <p className="text-[11px]">
                  Business dengan transaksi historis ({deleteTarget.historicalTransactionCount} dokumen)
                  atau Branch terhubung ({deleteTarget.branchCount} Branch) tidak boleh dihapus
                  sembarangan. Gunakan status <strong>Nonaktif</strong> untuk menghentikan transaksi baru.
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ADD BRANCH MODAL INSIDE BUSINESS RELATIONSHIP MANAGEMENT */}
      <Modal
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title="Tambah Branch Baru ke Business"
        subtitle={
          detailBusiness
            ? `Menambahkan Branch di bawah ${detailBusiness.businessCode} — ${detailBusiness.businessName}`
            : undefined
        }
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setBranchModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="dir-add-branch-form"
              loading={saving}
            >
              Simpan Branch
            </Button>
          </>
        }
      >
        <form id="dir-add-branch-form" onSubmit={handleCreateBranch} className="space-y-4">
          <BlockGrid cols={3}>
            <FormField
              label="Kode Branch"
              required
              error={branchErrors.branchCode}
              hint="Sequence terpisah dari kode Business"
            >
              <TextInput
                value={branchForm.branchCode}
                onChange={(e) => {
                  setBranchForm((p) => ({ ...p, branchCode: e.target.value.toUpperCase() }));
                  setBranchErrors((prev) => ({ ...prev, branchCode: '' }));
                }}
                placeholder="BR-SBY-01"
                mono
                hasError={Boolean(branchErrors.branchCode)}
              />
            </FormField>

            <FormField label="Nama Branch" required error={branchErrors.branchName}>
              <TextInput
                value={branchForm.branchName}
                onChange={(e) => {
                  setBranchForm((p) => ({ ...p, branchName: e.target.value }));
                  setBranchErrors((prev) => ({ ...prev, branchName: '' }));
                }}
                placeholder="Cabang Operasional Surabaya"
                hasError={Boolean(branchErrors.branchName)}
              />
            </FormField>

            <FormField label="Status Branch" required>
              <SelectInput
                value={branchForm.status}
                onChange={(e) =>
                  setBranchForm((p) => ({ ...p, status: e.target.value as OrgUnitStatus }))
                }
              >
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          <BlockGrid cols={3}>
            <FormField label="Kepala Cabang / PIC">
              <TextInput
                value={branchForm.managerName}
                onChange={(e) => setBranchForm((p) => ({ ...p, managerName: e.target.value }))}
                placeholder="Nama Manager"
              />
            </FormField>
            <FormField label="Telepon Cabang">
              <TextInput
                value={branchForm.phone}
                onChange={(e) => setBranchForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+62 31-..."
                mono
              />
            </FormField>
            <FormField label="Email Cabang" error={branchErrors.email}>
              <TextInput
                value={branchForm.email}
                onChange={(e) => setBranchForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="cabang@perusahaan.id"
                hasError={Boolean(branchErrors.email)}
              />
            </FormField>
          </BlockGrid>

          <SectionDivider label="Alamat Lengkap Operasional Cabang" />

          <RegionAddressFields
            value={branchForm.branchAddress}
            onChange={(nextAddr) => setBranchForm((p) => ({ ...p, branchAddress: nextAddr }))}
            errors={branchErrors}
            errorPrefix="branchAddress."
            onClearError={(keys) =>
              setBranchErrors((prev) => {
                const copy = { ...prev };
                keys.forEach((k) => {
                  delete copy[k];
                });
                return copy;
              })
            }
            idPrefix="dir-branch-addr"
          />
        </form>
      </Modal>

      {/* READ-ONLY AUDIT LOG DRAWER */}
      <Drawer
        open={Boolean(selectedAuditLog)}
        onClose={() => setSelectedAuditLog(null)}
        title="Detail Riwayat Log"
        subtitle={
          selectedAuditLog
            ? `${getAuditEntityBadge(selectedAuditLog.entityType)} · ${formatDateTime(selectedAuditLog.createdAt)}`
            : undefined
        }
        widthClass="max-w-lg"
        footer={
          <Button variant="outline" onClick={() => setSelectedAuditLog(null)}>
            Tutup
          </Button>
        }
      >
        {selectedAuditLog && (
          <div className="space-y-4">
            <DetailGrid cols={2}>
              <DetailItem label="Pelaku" value={selectedAuditLog.actorName} />
              <DetailItem label="Role" value={selectedAuditLog.actorRole} />
              <DetailItem label="Entity Type" value={selectedAuditLog.entityType} mono />
              <DetailItem label="Entity ID" value={selectedAuditLog.entityId} mono />
            </DetailGrid>

            <SectionDivider label="Daftar Perubahan" />

            <div className="space-y-2">
              {selectedAuditLog.changedFields.map((cf, idx) => (
                <div
                  key={cf.field + idx}
                  className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1"
                >
                  <p className="font-semibold text-slate-800">{cf.label}</p>
                  <p className="text-[11px] text-slate-500">
                    Sebelum: <span className="text-slate-700">{cf.from || '-'}</span>
                  </p>
                  <p className="text-[11px] text-[#0D5C7A]">
                    Sesudah: <span className="font-semibold">{cf.to || '-'}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
