import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  ExternalLink,
  Eye,
  GitBranch,
  Info,
  Layers,
  Lock,
  MapPin,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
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
  TextInput,
  TextareaInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { createApiClient } from '../../lib/api';
import { getMenuCrudPermissions } from '../../lib/permissions';
import {
  getLabelFromOptions,
  NEGARA_OPTIONS,
  validateRegionHierarchy,
} from './legal/legalOptions';
import { EMPTY_REGION_ADDRESS, RegionAddressFields } from './legal/RegionAddressFields';
import { BUSINESS_CATEGORY_OPTIONS, BUSINESS_TYPE_OPTIONS } from './businessOptions';
import type {
  AuditLogEntry,
  BranchRecord,
  BusinessIdentity,
  BusinessPermission,
  BusinessStatus,
  BusinessType,
  HeadquartersAddress,
  LocationCategory,
  LocationRecord,
  OrganizationTreePayload,
  OrgUnitStatus,
  UserRole,
} from '../../types/erp';

type MappingTabId = 'structure' | 'audit';

type SelectedEntity =
  | { kind: 'TENANT' }
  | { kind: 'BUSINESS'; id: string }
  | { kind: 'BRANCH'; id: string }
  | { kind: 'LOCATION'; id: string };

const LOCATION_CATEGORY_LABELS: Record<LocationCategory, string> = {
  OFFICE: 'Kantor Operasional',
  OUTLET: 'Outlet / Gallery',
  STUDIO: 'Studio / Workshop Acara',
  VENUE: 'Venue / Site Acara',
  SERVICE_POINT: 'Titik Layanan Pelanggan',
};

function getStatusTone(status: string): 'success' | 'neutral' | 'warning' | 'danger' {
  if (status === 'ACTIVE') return 'success';
  if (status === 'SUSPENDED') return 'danger';
  return 'neutral';
}

function getStatusLabel(status: string): string {
  if (status === 'ACTIVE') return 'Aktif';
  if (status === 'SUSPENDED') return 'Ditangguhkan';
  return 'Nonaktif';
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

function getAuditEntityLabel(entityType: string): string {
  switch (entityType) {
    case 'ORG_BUSINESS':
      return 'Business';
    case 'ORG_BRANCH':
      return 'Branch';
    case 'ORG_LOCATION':
      return 'Location';
    case 'ORG_MAPPING_RELATION':
      return 'Relasi Struktur';
    default:
      return entityType;
  }
}

const COORDINATE_REGEX = /^-?\d{1,2}(?:\.\d+)?\s*,\s*-?\d{1,3}(?:\.\d+)?$/;

function getSafeMapHref(raw?: string): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Not a URL — check coordinate pair below
  }
  if (COORDINATE_REGEX.test(val)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(val.replace(/\s+/g, ''))}`;
  }
  return null;
}

function resolveBranchAddress(branch: BranchRecord): HeadquartersAddress {
  if (branch.branchAddress) {
    return {
      negara: branch.branchAddress.negara || branch.negara || 'ID',
      provinsi: branch.branchAddress.provinsi || branch.province || '',
      kabupatenKota: branch.branchAddress.kabupatenKota || branch.city || '',
      kecamatan: branch.branchAddress.kecamatan || branch.district || '',
      kelurahanDesa: branch.branchAddress.kelurahanDesa || branch.village || '',
      kodePos: branch.branchAddress.kodePos || branch.postalCode || '',
      alamatLengkap: branch.branchAddress.alamatLengkap || branch.address || '',
      koordinatPeta: branch.branchAddress.koordinatPeta || branch.mapCoordinate || '',
    };
  }
  return {
    negara: branch.negara || 'ID',
    provinsi: branch.province || '',
    kabupatenKota: branch.city || '',
    kecamatan: branch.district || '',
    kelurahanDesa: branch.village || '',
    kodePos: branch.postalCode || '',
    alamatLengkap: branch.address || '',
    koordinatPeta: branch.mapCoordinate || '',
  };
}

export function OrganizationMappingPage({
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
  const api = useMemo(() => createApiClient(tenantId, businessId), [tenantId, businessId]);

  const { canCreate: canCreateMapping, canUpdate: canUpdateMapping } = getMenuCrudPermissions(
    permissions,
    userRole,
    'bm-pb-mapping'
  );
  const canCreateBusiness = canCreateMapping && permissions.includes('org_structure:create_business');
  const canManageBusinessStatus = canUpdateMapping && permissions.includes('business_profile:manage_status');
  const canManageRelations = canUpdateMapping;
  const canCreateRelations = canCreateMapping;
  const canReadAudit = permissions.includes('audit_log:read');

  const [activeTab, setActiveTab] = useState<MappingTabId>('structure');
  const [treeData, setTreeData] = useState<OrganizationTreePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  // Tree navigation & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'>('ALL');
  const [expandedBusinesses, setExpandedBusinesses] = useState<Record<string, boolean>>({});
  const [expandedBranches, setExpandedBranches] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<SelectedEntity>({ kind: 'TENANT' });

  // Audit Log tab state (read-only)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditEntityFilter, setAuditEntityFilter] = useState<string>('ALL');
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogEntry | null>(null);

  // Modals
  const [businessModalOpen, setBusinessModalOpen] = useState(false);
  const [businessForm, setBusinessForm] = useState({
    businessCode: '',
    businessName: '',
    commercialName: '',
    businessType: 'PT' as BusinessType,
    businessCategory: 'EVENT_WEDDING',
    businessStatus: 'ACTIVE' as BusinessStatus,
    primaryContact: '',
    contactEmail: '',
    contactPhone: '',
    provinsi: '',
    kabupatenKota: '',
    alamatLengkap: '',
    description: '',
    costCenterCode: '',
    costBudgetMonthly: 0,
    expenseCategory: 'OPERATIONAL',
    profitCenterCode: '',
    targetOmzetMonthly: 0,
    omzetReportCategory: 'GENERAL_REVENUE',
  });
  const [businessErrors, setBusinessErrors] = useState<Record<string, string>>({});

  const [costOmzetModalOpen, setCostOmzetModalOpen] = useState(false);
  const [editingBusinessForCostOmzet, setEditingBusinessForCostOmzet] = useState<BusinessIdentity | null>(null);
  const [costOmzetForm, setCostOmzetForm] = useState({
    costCenterCode: '',
    costBudgetMonthly: 0,
    expenseCategory: 'OPERATIONAL',
    profitCenterCode: '',
    targetOmzetMonthly: 0,
    omzetReportCategory: 'GENERAL_REVENUE',
  });

  const [statusModalTarget, setStatusModalTarget] = useState<BusinessIdentity | null>(null);
  const [targetBusinessStatus, setTargetBusinessStatus] = useState<BusinessStatus>('INACTIVE');

  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchRecord | null>(null);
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
    businessId: '',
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

  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationRecord | null>(null);
  const [locationForm, setLocationForm] = useState({
    branchId: '',
    locationCode: '',
    locationName: '',
    locationType: 'OFFICE' as LocationCategory,
    floorOrZone: '',
    addressDetail: '',
    picName: '',
    picPhone: '',
    status: 'ACTIVE' as OrgUnitStatus,
  });
  const [locationErrors, setLocationErrors] = useState<Record<string, string>>({});

  const loadTree = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: OrganizationTreePayload }>(
        '/api/organization-structure/tree'
      );
      setTreeData(res.data);

      setExpandedBusinesses((prev) => {
        const next = { ...prev };
        res.data.businesses.forEach((b) => {
          if (next[b.businessId] === undefined) next[b.businessId] = true;
        });
        return next;
      });
      setExpandedBranches((prev) => {
        const next = { ...prev };
        res.data.branches.forEach((br) => {
          if (next[br.id] === undefined) next[br.id] = true;
        });
        return next;
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal memuat Struktur Organisasi.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadAuditLogs = useCallback(async () => {
    if (!canReadAudit) {
      setAuditLogs([]);
      return;
    }
    setAuditLoading(true);
    try {
      const query =
        auditEntityFilter && auditEntityFilter !== 'ALL'
          ? `?entityType=${encodeURIComponent(auditEntityFilter)}`
          : '';
      const res = await api.get<{ data: AuditLogEntry[] }>(
        `/api/organization-structure/audit-logs${query}`
      );
      setAuditLogs(res.data || []);
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal memuat Riwayat Log.',
        tone: 'error',
      });
    } finally {
      setAuditLoading(false);
    }
  }, [api, auditEntityFilter, canReadAudit]);

  useEffect(() => {
    loadTree();
  }, [loadTree]);

  useEffect(() => {
    if (activeTab === 'audit') {
      loadAuditLogs();
    }
  }, [activeTab, loadAuditLogs]);

  // Derived filtered tree structures
  const filteredStructure = useMemo(() => {
    if (!treeData) return [];
    const q = searchQuery.trim().toLowerCase();

    return treeData.businesses
      .map((biz) => {
        const bizBranches = treeData.branches.filter((br) => br.businessId === biz.businessId);
        const mappedBranches = bizBranches
          .map((br) => {
            const brLocations = treeData.locations.filter((loc) => loc.branchId === br.id);
            const matchingLocations = brLocations.filter((loc) => {
              const statusOk = statusFilter === 'ALL' || loc.status === statusFilter;
              const textOk =
                !q ||
                loc.locationCode.toLowerCase().includes(q) ||
                loc.locationName.toLowerCase().includes(q) ||
                LOCATION_CATEGORY_LABELS[loc.locationType].toLowerCase().includes(q);
              return statusOk && textOk;
            });

            const brSelfMatch =
              (statusFilter === 'ALL' || br.status === statusFilter) &&
              (!q ||
                br.branchCode.toLowerCase().includes(q) ||
                br.branchName.toLowerCase().includes(q) ||
                br.city.toLowerCase().includes(q) ||
                br.province.toLowerCase().includes(q) ||
                br.district.toLowerCase().includes(q) ||
                br.village.toLowerCase().includes(q) ||
                br.postalCode.toLowerCase().includes(q));

            const visibleLocations = q || statusFilter !== 'ALL'
              ? brSelfMatch && !q
                ? brLocations
                : matchingLocations
              : brLocations;

            const includeBranch = brSelfMatch || matchingLocations.length > 0;
            return includeBranch ? { branch: br, locations: visibleLocations } : null;
          })
          .filter((x): x is { branch: BranchRecord; locations: LocationRecord[] } => Boolean(x));

        const bizSelfMatch =
          (statusFilter === 'ALL' || biz.businessStatus === statusFilter) &&
          (!q ||
            biz.businessCode.toLowerCase().includes(q) ||
            biz.businessName.toLowerCase().includes(q) ||
            biz.commercialName.toLowerCase().includes(q));

        const includeBusiness = bizSelfMatch || mappedBranches.length > 0;
        if (!includeBusiness) return null;

        return {
          business: biz,
          branches:
            bizSelfMatch && !q && statusFilter === 'ALL'
              ? bizBranches.map((br) => ({
                  branch: br,
                  locations: treeData.locations.filter((loc) => loc.branchId === br.id),
                }))
              : mappedBranches,
        };
      })
      .filter(Boolean) as {
      business: BusinessIdentity;
      branches: { branch: BranchRecord; locations: LocationRecord[] }[];
    }[];
  }, [treeData, searchQuery, statusFilter]);

  const activeBusinesses = useMemo(
    () => (treeData?.businesses || []).filter((b) => b.businessStatus === 'ACTIVE'),
    [treeData]
  );

  const activeBranches = useMemo(() => {
    if (!treeData) return [];
    const activeBizIds = new Set(activeBusinesses.map((b) => b.businessId));
    return treeData.branches.filter((br) => br.status === 'ACTIVE' && activeBizIds.has(br.businessId));
  }, [treeData, activeBusinesses]);

  const selectedDetail = useMemo(() => {
    if (!treeData) return null;
    if (selected.kind === 'TENANT') {
      return { kind: 'TENANT' as const, tenant: treeData.tenant };
    }
    if (selected.kind === 'BUSINESS') {
      const biz = treeData.businesses.find((b) => b.businessId === selected.id);
      if (biz) return { kind: 'BUSINESS' as const, business: biz };
    }
    if (selected.kind === 'BRANCH') {
      const branch = treeData.branches.find((br) => br.id === selected.id);
      if (branch) {
        const parentBusiness = treeData.businesses.find((b) => b.businessId === branch.businessId);
        return { kind: 'BRANCH' as const, branch, parentBusiness };
      }
    }
    if (selected.kind === 'LOCATION') {
      const location = treeData.locations.find((l) => l.id === selected.id);
      if (location) {
        const parentBranch = treeData.branches.find((br) => br.id === location.branchId);
        const parentBusiness = treeData.businesses.find((b) => b.businessId === location.businessId);
        return { kind: 'LOCATION' as const, location, parentBranch, parentBusiness };
      }
    }
    return { kind: 'TENANT' as const, tenant: treeData.tenant };
  }, [treeData, selected]);

  function expandAll() {
    if (!treeData) return;
    const bizMap: Record<string, boolean> = {};
    treeData.businesses.forEach((b) => {
      bizMap[b.businessId] = true;
    });
    const brMap: Record<string, boolean> = {};
    treeData.branches.forEach((br) => {
      brMap[br.id] = true;
    });
    setExpandedBusinesses(bizMap);
    setExpandedBranches(brMap);
  }

  function collapseAll() {
    setExpandedBusinesses({});
    setExpandedBranches({});
  }

  // Modal Openers
  function openCreateBusinessModal() {
    setBusinessErrors({});
    setBusinessForm({
      businessCode: '',
      businessName: '',
      commercialName: '',
      businessType: 'PT',
      businessCategory: 'EVENT_WEDDING',
      businessStatus: 'ACTIVE',
      primaryContact: '',
      contactEmail: '',
      contactPhone: '',
      provinsi: '',
      kabupatenKota: '',
      alamatLengkap: '',
      description: '',
      costCenterCode: '',
      costBudgetMonthly: 0,
      expenseCategory: 'OPERATIONAL',
      profitCenterCode: '',
      targetOmzetMonthly: 0,
      omzetReportCategory: 'GENERAL_REVENUE',
    });
    setBusinessModalOpen(true);
  }

  function openCreateBranchModal(defaultBusinessId?: string) {
    setEditingBranch(null);
    setBranchErrors({});
    const fallbackBizId = defaultBusinessId || activeBusinesses[0]?.businessId || '';
    // IMPORTANT: Never auto-copy parent Business headquarters address; Branch must have its own address
    setBranchForm({
      businessId: fallbackBizId,
      branchCode: '',
      branchName: '',
      isHeadquarters: false,
      branchAddress: { ...EMPTY_REGION_ADDRESS },
      phone: '',
      email: '',
      managerName: '',
      status: 'ACTIVE',
    });
    setBranchModalOpen(true);
  }

  function openEditBranchModal(branch: BranchRecord) {
    setEditingBranch(branch);
    setBranchErrors({});
    setBranchForm({
      businessId: branch.businessId,
      branchCode: branch.branchCode,
      branchName: branch.branchName,
      isHeadquarters: branch.isHeadquarters,
      branchAddress: resolveBranchAddress(branch),
      phone: branch.phone,
      email: branch.email,
      managerName: branch.managerName,
      status: branch.status,
    });
    setBranchModalOpen(true);
  }

  function openCreateLocationModal(defaultBranchId?: string) {
    setEditingLocation(null);
    setLocationErrors({});
    const fallbackBranchId = defaultBranchId || activeBranches[0]?.id || '';
    setLocationForm({
      branchId: fallbackBranchId,
      locationCode: '',
      locationName: '',
      locationType: 'OFFICE',
      floorOrZone: '',
      addressDetail: '',
      picName: '',
      picPhone: '',
      status: 'ACTIVE',
    });
    setLocationModalOpen(true);
  }

  function openEditLocationModal(loc: LocationRecord) {
    setEditingLocation(loc);
    setLocationErrors({});
    setLocationForm({
      branchId: loc.branchId,
      locationCode: loc.locationCode,
      locationName: loc.locationName,
      locationType: loc.locationType,
      floorOrZone: loc.floorOrZone,
      addressDetail: loc.addressDetail,
      picName: loc.picName,
      picPhone: loc.picPhone,
      status: loc.status,
    });
    setLocationModalOpen(true);
  }

  // Submissions
  async function handleCreateBusiness(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBusinessErrors({});
    try {
      const res = await fetch('/api/organization-structure/businesses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify({
          businessName: businessForm.businessName,
          commercialName: businessForm.commercialName || businessForm.businessName,
          businessType: businessForm.businessType,
          businessCategory: businessForm.businessCategory,
          businessStatus: businessForm.businessStatus,
          primaryContact: businessForm.primaryContact,
          contactEmail: businessForm.contactEmail,
          contactPhone: businessForm.contactPhone,
          description: businessForm.description,
          headquartersAddress: {
            negara: 'ID',
            provinsi: businessForm.provinsi,
            kabupatenKota: businessForm.kabupatenKota,
            alamatLengkap: businessForm.alamatLengkap,
          },
          costCenterCode: businessForm.costCenterCode,
          costBudgetMonthly: businessForm.costBudgetMonthly,
          expenseCategory: businessForm.expenseCategory,
          profitCenterCode: businessForm.profitCenterCode,
          targetOmzetMonthly: businessForm.targetOmzetMonthly,
          omzetReportCategory: businessForm.omzetReportCategory,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors) setBusinessErrors(payload.fieldErrors);
        throw new Error(payload.error || 'Gagal menambahkan Business.');
      }
      setBusinessModalOpen(false);
      await loadTree();
      if (payload.data?.businessId) {
        setExpandedBusinesses((p) => ({ ...p, [payload.data.businessId]: true }));
        setSelected({ kind: 'BUSINESS', id: payload.data.businessId });
      }
      setToast({ message: payload.message || 'Business berhasil ditambahkan.', tone: 'success' });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal menambahkan Business.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCostOmzet(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBusinessForCostOmzet) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/organization-structure/businesses/${editingBusinessForCostOmzet.businessId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify({
          businessName: editingBusinessForCostOmzet.businessName,
          commercialName: editingBusinessForCostOmzet.commercialName,
          businessType: editingBusinessForCostOmzet.businessType,
          businessCategory: editingBusinessForCostOmzet.businessCategory,
          businessStatus: editingBusinessForCostOmzet.businessStatus,
          primaryContact: editingBusinessForCostOmzet.primaryContact,
          contactEmail: editingBusinessForCostOmzet.contactEmail,
          contactPhone: editingBusinessForCostOmzet.contactPhone,
          description: editingBusinessForCostOmzet.description,
          headquartersAddress: editingBusinessForCostOmzet.headquartersAddress,
          ...costOmzetForm,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Gagal menyimpan pemetaan Cost & Omzet.');
      }
      setCostOmzetModalOpen(false);
      setEditingBusinessForCostOmzet(null);
      await loadTree();
      setToast({ message: 'Pemetaan Cost & Omzet Reporting berhasil diperbarui.', tone: 'success' });
    } catch (err) {
      setToast({ message: err instanceof Error ? err.message : 'Gagal menyimpan.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmBusinessStatus() {
    if (!statusModalTarget) return;
    setSaving(true);
    try {
      const res = await api.patch<{ data: BusinessIdentity; message: string }>(
        `/api/organization-structure/businesses/${statusModalTarget.businessId}/status`,
        { status: targetBusinessStatus }
      );
      setStatusModalTarget(null);
      await loadTree();
      setToast({ message: res.message, tone: 'success' });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal mengubah status Business.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  function validateBranchFormClient(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!branchForm.businessId.trim()) {
      errors.businessId = 'Setiap Branch wajib memiliki Business induk.';
    }
    const code = branchForm.branchCode.trim().toUpperCase();
    if (!code) {
      errors.branchCode = 'Kode Branch wajib diisi.';
    } else if (!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)) {
      errors.branchCode =
        'Kode Branch harus 2–20 karakter alfanumerik huruf besar atau tanda hubung (-).';
    }
    if (!branchForm.branchName.trim() || branchForm.branchName.trim().length < 2) {
      errors.branchName = 'Nama Branch minimal 2 karakter.';
    }
    if (
      branchForm.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(branchForm.email.trim())
    ) {
      errors.email = 'Format email Branch tidak valid.';
    }

    const addr = branchForm.branchAddress;
    const regionErrors = validateRegionHierarchy(addr);
    for (const [k, msg] of Object.entries(regionErrors)) {
      errors[`branchAddress.${k}`] = msg;
    }

    const kodePos = addr.kodePos.trim();
    if (!kodePos) {
      errors['branchAddress.kodePos'] = 'Kode Pos Branch wajib diisi.';
    } else if (addr.negara === 'ID' && !/^\d{5}$/.test(kodePos)) {
      errors['branchAddress.kodePos'] = 'Kode Pos Indonesia harus 5 digit angka.';
    } else if (kodePos.length < 3 || kodePos.length > 12) {
      errors['branchAddress.kodePos'] = 'Kode Pos harus 3–12 karakter.';
    }

    const alamat = addr.alamatLengkap.trim();
    if (!alamat) {
      errors['branchAddress.alamatLengkap'] =
        'Alamat jalan, nomor, atau detail lokasi Branch wajib diisi.';
    } else if (alamat.length < 5 || alamat.length > 500) {
      errors['branchAddress.alamatLengkap'] = 'Alamat detail Branch harus 5–500 karakter.';
    }

    const koord = addr.koordinatPeta.trim();
    if (koord) {
      if (/^(javascript|data|vbscript):/i.test(koord)) {
        errors['branchAddress.koordinatPeta'] = 'Skema tautan peta tidak diizinkan.';
      } else if (!COORDINATE_REGEX.test(koord)) {
        try {
          const parsed = new URL(koord);
          if (!['http:', 'https:'].includes(parsed.protocol)) {
            errors['branchAddress.koordinatPeta'] =
              'Link Google Maps harus menggunakan protokol http atau https.';
          }
        } catch {
          errors['branchAddress.koordinatPeta'] =
            'Masukkan koordinat (mis. -7.2675, 112.7580) atau URL Google Maps yang valid.';
        }
      }
    }

    return errors;
  }

  async function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault();
    const clientErrors = validateBranchFormClient();
    if (Object.keys(clientErrors).length > 0) {
      setBranchErrors(clientErrors);
      setToast({
        message: 'Lengkapi seluruh data Branch dan alamat wilayah bertingkat sebelum menyimpan.',
        tone: 'error',
      });
      return;
    }

    setSaving(true);
    setBranchErrors({});
    try {
      const url = editingBranch
        ? `/api/organization-structure/branches/${editingBranch.id}`
        : '/api/organization-structure/branches';
      const method = editingBranch ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify({
          businessId: branchForm.businessId,
          branchCode: branchForm.branchCode.trim().toUpperCase(),
          branchName: branchForm.branchName.trim(),
          isHeadquarters: branchForm.isHeadquarters,
          branchAddress: branchForm.branchAddress,
          phone: branchForm.phone.trim(),
          email: branchForm.email.trim(),
          managerName: branchForm.managerName.trim(),
          status: branchForm.status,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors) setBranchErrors(payload.fieldErrors);
        throw new Error(payload.error || 'Gagal menyimpan Branch.');
      }
      setBranchModalOpen(false);
      await loadTree();
      if (payload.data?.id) {
        setExpandedBusinesses((p) => ({ ...p, [payload.data.businessId]: true }));
        setExpandedBranches((p) => ({ ...p, [payload.data.id]: true }));
        setSelected({ kind: 'BRANCH', id: payload.data.id });
      }
      setToast({ message: payload.message || 'Branch berhasil disimpan.', tone: 'success' });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal menyimpan Branch.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveLocation(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setLocationErrors({});
    try {
      const url = editingLocation
        ? `/api/organization-structure/locations/${editingLocation.id}`
        : '/api/organization-structure/locations';
      const method = editingLocation ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify(locationForm),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors) setLocationErrors(payload.fieldErrors);
        throw new Error(payload.error || 'Gagal menyimpan Location.');
      }
      setLocationModalOpen(false);
      await loadTree();
      if (payload.data?.id) {
        setExpandedBusinesses((p) => ({ ...p, [payload.data.businessId]: true }));
        setExpandedBranches((p) => ({ ...p, [payload.data.branchId]: true }));
        setSelected({ kind: 'LOCATION', id: payload.data.id });
      }
      setToast({ message: payload.message || 'Location berhasil disimpan.', tone: 'success' });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Gagal menyimpan Location.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  const auditColumns: DataColumn<AuditLogEntry>[] = [
    {
      key: 'createdAt',
      header: 'Waktu',
      mono: true,
      render: (row) => (
        <span className="text-slate-700 whitespace-nowrap">{formatDateTime(row.createdAt)}</span>
      ),
    },
    {
      key: 'entityType',
      header: 'Entitas',
      render: (row) => (
        <StatusBadge
          label={getAuditEntityLabel(row.entityType)}
          tone={row.entityType === 'ORG_MAPPING_RELATION' ? 'warning' : 'info'}
        />
      ),
    },
    {
      key: 'action',
      header: 'Aksi',
      render: (row) => (
        <StatusBadge
          label={
            row.action === 'CREATE'
              ? 'Penambahan'
              : row.action === 'STATUS_CHANGE'
              ? 'Ubah Status'
              : 'Pembaruan'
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
      header: 'Pelaku & Role',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-semibold text-slate-800">{row.actorName}</p>
          <p className="text-[11px] text-slate-500 font-mono-tabular">{row.actorRole}</p>
        </div>
      ),
    },
    {
      key: 'changes',
      header: 'Ringkasan Perubahan',
      render: (row) => (
        <div className="space-y-1 max-w-md">
          {row.changedFields.slice(0, 2).map((ch, idx) => (
            <p key={ch.field + idx} className="text-[11px] text-slate-700 truncate">
              <span className="font-semibold">{ch.label}:</span>{' '}
              <span className="text-slate-400">{ch.from || '-'}</span> →{' '}
              <span className="text-slate-900 font-medium">{ch.to || '-'}</span>
            </p>
          ))}
          {row.changedFields.length > 2 && (
            <p className="text-[11px] text-[#0D5C7A] font-semibold">
              +{row.changedFields.length - 2} perubahan lainnya
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'detail',
      header: 'Detail',
      align: 'right',
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedAuditLog(row);
          }}
          title="Lihat Detail Log"
          aria-label="Lihat Detail Log"
        >
          <Eye className="w-3.5 h-3.5" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Breadcrumb items={['Struktur Organisasi', 'Business Mapping']} />

      {toast && (
        <ToastBanner
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}

      {/* Summary Cost & Omzet KPI Banner */}
      {activeTab === 'structure' && treeData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Business</span>
            <p className="text-xl font-bold text-slate-900 mt-1">{treeData.businesses.length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Budget Biaya (Cost)</span>
            <p className="text-xl font-bold text-red-600 mt-1 font-mono-tabular">
              Rp {new Intl.NumberFormat('id-ID').format(treeData.businesses.reduce((acc, b) => acc + (b.costBudgetMonthly || 0), 0))}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Target Omzet</span>
            <p className="text-xl font-bold text-[#0D5C7A] mt-1 font-mono-tabular">
              Rp {new Intl.NumberFormat('id-ID').format(treeData.businesses.reduce((acc, b) => acc + (b.targetOmzetMonthly || 0), 0))}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Proyeksi Net Margin</span>
            <p className="text-xl font-bold text-emerald-600 mt-1 font-mono-tabular">
              {(() => {
                const totalOmzet = treeData.businesses.reduce((acc, b) => acc + (b.targetOmzetMonthly || 0), 0);
                const totalCost = treeData.businesses.reduce((acc, b) => acc + (b.costBudgetMonthly || 0), 0);
                if (totalOmzet === 0) return '0%';
                const margin = ((totalOmzet - totalCost) / totalOmzet) * 100;
                return `${margin.toFixed(1)}%`;
              })()}
            </p>
          </div>
        </div>
      )}

      {/* Standalone UI Foundation Tabs Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as MappingTabId)}
          tabs={[
            { id: 'structure', label: 'Struktur Organisasi' },
            {
              id: 'audit',
              label: 'Riwayat Log',
              count: canReadAudit ? auditLogs.length || undefined : undefined,
            },
          ]}
        />

        {treeData && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Tenant Aktif:</span>
            <CodeBadge code={treeData.tenant.tenantCode} />
            <span className="font-semibold text-slate-800">{treeData.tenant.tenantName}</span>
          </div>
        )}
      </div>

      {/* Adaptive Top Filter Box (UI Foundation BlockGrid + FormField) */}
      {activeTab === 'structure' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <BlockGrid cols={12}>
            <FormField label="Pencarian Entitas" htmlFor="map-search" className="md:col-span-6">
              <TextInput
                id="map-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode, nama Business, Branch, atau Location..."
              />
            </FormField>
            <FormField label="Status Entitas" htmlFor="map-status" className="md:col-span-3">
              <SelectInput
                id="map-status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED')
                }
              >
                <option value="ALL">Semua Status</option>
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
                <option value="SUSPENDED">Ditangguhkan</option>
              </SelectInput>
            </FormField>
            <div className="md:col-span-3 flex items-end gap-2">
              <Button variant="outline" onClick={expandAll}>
                Buka Semua
              </Button>
              <Button variant="outline" onClick={collapseAll}>
                Tutup Semua
              </Button>
            </div>
          </BlockGrid>
        </div>
      ) : (
        canReadAudit && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <BlockGrid cols={12}>
              <FormField label="Filter Entitas Log" htmlFor="map-audit-filter" className="md:col-span-4">
                <SelectInput
                  id="map-audit-filter"
                  value={auditEntityFilter}
                  onChange={(e) => setAuditEntityFilter(e.target.value)}
                >
                  <option value="ALL">Semua Aktivitas</option>
                  <option value="ORG_BUSINESS">Business</option>
                  <option value="ORG_BRANCH">Branch</option>
                  <option value="ORG_LOCATION">Location</option>
                  <option value="ORG_MAPPING_RELATION">Perubahan Relasi</option>
                </SelectInput>
              </FormField>
              <div className="md:col-span-8 flex items-end pb-2">
                <span className="text-xs text-slate-500">
                  Pemisahan struktur: Location hanya untuk lokasi operasional (Warehouse dikelola modul Inventory).
                </span>
              </div>
            </BlockGrid>
          </div>
        )
      )}

      {/* UI Foundation Action Button Row (Left-Aligned) */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {activeTab === 'structure' && canCreateBusiness && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateBusinessModal}
          >
            Tambah Business
          </Button>
        )}
        {activeTab === 'structure' && canCreateRelations && (
          <>
            <Button
              variant="outline"
              leftIcon={<GitBranch className="w-3.5 h-3.5" />}
              onClick={() => openCreateBranchModal()}
              disabled={activeBusinesses.length === 0}
            >
              Tambah Branch
            </Button>
            <Button
              variant="outline"
              leftIcon={<MapPin className="w-3.5 h-3.5" />}
              onClick={() => openCreateLocationModal()}
              disabled={activeBranches.length === 0}
            >
              Tambah Location
            </Button>
          </>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={() => (activeTab === 'structure' ? loadTree() : loadAuditLogs())}
          loading={loading || auditLoading}
        >
          Muat Ulang
        </Button>
      </div>

      {activeTab === 'structure' && (
        <div className="space-y-4">
          {/* Main 12-Col Split: Tree View (7 cols) + Entity Detail Inspector (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                {loading && !treeData ? (
                  <div className="space-y-3 py-4">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                    ))}
                  </div>
                ) : !treeData ? (
                  <EmptyState
                    title="Struktur organisasi tidak dapat dimuat"
                    description="Periksa koneksi server lalu coba muat ulang halaman ini."
                    actionLabel="Muat Ulang"
                    onAction={loadTree}
                  />
                ) : (
                  <div className="space-y-3">
                    {/* Root Tenant Node */}
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: 'TENANT' })}
                      className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                        selected.kind === 'TENANT'
                          ? 'bg-[#E6F4FA]/70 border-[#0D5C7A] text-slate-900'
                          : 'bg-slate-50/70 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#0D5C7A] text-white flex items-center justify-center shrink-0">
                          <Layers className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C7A]">
                              Tenant Root
                            </span>
                            <CodeBadge code={treeData.tenant.tenantCode} />
                          </div>
                          <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                            {treeData.tenant.tenantName}
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        label={getStatusLabel(treeData.tenant.status)}
                        tone={getStatusTone(treeData.tenant.status)}
                      />
                    </button>

                    {/* Business Level */}
                    {filteredStructure.length === 0 ? (
                      <EmptyState
                        title="Tidak ada entitas sesuai filter"
                        description="Ubah kata kunci pencarian atau filter status untuk melihat Business, Branch, dan Location."
                      />
                    ) : (
                      <div className="ml-4 pl-4 border-l border-slate-200 space-y-3">
                        {filteredStructure.map(({ business, branches }) => {
                          const isBizExpanded = expandedBusinesses[business.businessId] ?? true;
                          const isBizSelected =
                            selected.kind === 'BUSINESS' && selected.id === business.businessId;
                          const totalLocs = branches.reduce(
                            (acc, item) => acc + item.locations.length,
                            0
                          );

                          return (
                            <div key={business.businessId} className="space-y-2">
                              <div
                                className={`rounded-xl border transition-colors ${
                                  isBizSelected
                                    ? 'bg-[#E6F4FA]/60 border-[#0D5C7A]'
                                    : 'bg-white border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedBusinesses((p) => ({
                                          ...p,
                                          [business.businessId]: !isBizExpanded,
                                        }))
                                      }
                                      className="p-1 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
                                      aria-label={`Toggle ${business.businessName}`}
                                    >
                                      {isBizExpanded ? (
                                        <ChevronDown className="w-4 h-4" />
                                      ) : (
                                        <ChevronRight className="w-4 h-4" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelected({ kind: 'BUSINESS', id: business.businessId })
                                      }
                                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                                    >
                                      <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 text-[#0D5C7A] flex items-center justify-center shrink-0">
                                        <Building2 className="w-3.5 h-3.5" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <CodeBadge code={business.businessCode} />
                                          <span className="text-xs font-bold text-slate-900 truncate">
                                            {business.businessName}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono-tabular">
                                          {business.businessType} · {branches.length} Branch ·{' '}
                                          {totalLocs} Location
                                        </p>
                                      </div>
                                    </button>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <StatusBadge
                                      label={getStatusLabel(business.businessStatus)}
                                      tone={getStatusTone(business.businessStatus)}
                                    />
                                    {canCreateRelations && business.businessStatus === 'ACTIVE' && (
                                      <button
                                        type="button"
                                        onClick={() => openCreateBranchModal(business.businessId)}
                                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#0D5C7A] hover:border-sky-200 hover:bg-sky-50 transition-colors"
                                        title={`Tambah Branch di bawah ${business.businessName}`}
                                        aria-label={`Tambah Branch di bawah ${business.businessName}`}
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Branch Level */}
                              {isBizExpanded && (
                                <div className="ml-5 pl-4 border-l border-slate-200 space-y-2">
                                  {branches.length === 0 ? (
                                    <div className="px-3 py-2 text-[11px] text-slate-400 italic">
                                      Belum ada Branch di bawah Business ini.
                                    </div>
                                  ) : (
                                    branches.map(({ branch, locations }) => {
                                      const isBrExpanded = expandedBranches[branch.id] ?? true;
                                      const isBrSelected =
                                        selected.kind === 'BRANCH' && selected.id === branch.id;

                                      return (
                                        <div key={branch.id} className="space-y-1.5">
                                          <div
                                            className={`rounded-lg border transition-colors ${
                                              isBrSelected
                                                ? 'bg-[#E6F4FA]/50 border-[#0D5C7A]'
                                                : 'bg-slate-50/40 border-slate-200 hover:bg-white'
                                            }`}
                                          >
                                            <div className="px-3 py-2 flex items-center justify-between gap-2">
                                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setExpandedBranches((p) => ({
                                                      ...p,
                                                      [branch.id]: !isBrExpanded,
                                                    }))
                                                  }
                                                  className="p-1 rounded-md text-slate-500 hover:bg-slate-100 shrink-0"
                                                  aria-label={`Toggle ${branch.branchName}`}
                                                >
                                                  {isBrExpanded ? (
                                                    <ChevronDown className="w-3.5 h-3.5" />
                                                  ) : (
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                  )}
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setSelected({ kind: 'BRANCH', id: branch.id })
                                                  }
                                                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                                                >
                                                  <GitBranch className="w-3.5 h-3.5 text-[#0D5C7A] shrink-0" />
                                                  <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                      <span className="text-[11px] font-mono-tabular font-semibold text-[#0D5C7A]">
                                                        {branch.branchCode}
                                                      </span>
                                                      <span className="text-xs font-semibold text-slate-800 truncate">
                                                        {branch.branchName}
                                                      </span>
                                                    </div>
                                                    <p className="text-[11px] text-slate-500 truncate">
                                                      {[branch.city, branch.district].filter(Boolean).join(', ')} ·{' '}
                                                      <span className="font-mono-tabular">
                                                        {locations.length} Location
                                                      </span>
                                                    </p>
                                                  </div>
                                                </button>
                                              </div>

                                              <div className="flex items-center gap-1.5 shrink-0">
                                                <StatusBadge
                                                  label={getStatusLabel(branch.status)}
                                                  tone={getStatusTone(branch.status)}
                                                />
                                                {canCreateRelations &&
                                                  branch.status === 'ACTIVE' &&
                                                  business.businessStatus === 'ACTIVE' && (
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        openCreateLocationModal(branch.id)
                                                      }
                                                      className="p-1 rounded-md border border-slate-200 text-slate-600 hover:text-[#0D5C7A] hover:bg-sky-50 transition-colors"
                                                      title={`Tambah Location di bawah ${branch.branchName}`}
                                                      aria-label={`Tambah Location di bawah ${branch.branchName}`}
                                                    >
                                                      <Plus className="w-3 h-3" />
                                                    </button>
                                                  )}
                                              </div>
                                            </div>
                                          </div>

                                          {/* Location Level */}
                                          {isBrExpanded && (
                                            <div className="ml-5 pl-4 border-l border-slate-200 space-y-1.5">
                                              {locations.length === 0 ? (
                                                <div className="px-3 py-1.5 text-[11px] text-slate-400 italic">
                                                  Belum ada Location di bawah Branch ini.
                                                </div>
                                              ) : (
                                                locations.map((loc) => {
                                                  const isLocSelected =
                                                    selected.kind === 'LOCATION' &&
                                                    selected.id === loc.id;
                                                  return (
                                                    <button
                                                      key={loc.id}
                                                      type="button"
                                                      onClick={() =>
                                                        setSelected({
                                                          kind: 'LOCATION',
                                                          id: loc.id,
                                                        })
                                                      }
                                                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                                                        isLocSelected
                                                          ? 'bg-[#E6F4FA]/50 border-[#0D5C7A]'
                                                          : 'bg-white border-slate-200 hover:border-slate-300'
                                                      }`}
                                                    >
                                                      <div className="flex items-center gap-2 min-w-0">
                                                        <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                        <div className="min-w-0">
                                                          <div className="flex items-center gap-1.5 flex-wrap">
                                                            <span className="text-[11px] font-mono-tabular font-semibold text-slate-600">
                                                              {loc.locationCode}
                                                            </span>
                                                            <span className="text-xs font-medium text-slate-800 truncate">
                                                              {loc.locationName}
                                                            </span>
                                                          </div>
                                                          <p className="text-[11px] text-slate-500 truncate">
                                                            {LOCATION_CATEGORY_LABELS[loc.locationType]}
                                                            {loc.floorOrZone
                                                              ? ` · ${loc.floorOrZone}`
                                                              : ''}
                                                          </p>
                                                        </div>
                                                      </div>
                                                      <StatusBadge
                                                        label={getStatusLabel(loc.status)}
                                                        tone={getStatusTone(loc.status)}
                                                      />
                                                    </button>
                                                  );
                                                })
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Inspector: Detail Entitas & Aksi */}
            <div className="lg:col-span-5 lg:sticky lg:top-20">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                {!selectedDetail ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Pilih Tenant, Business, Branch, atau Location pada pohon struktur di samping.
                  </p>
                ) : selectedDetail.kind === 'TENANT' ? (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C7A]">
                            TENANT
                          </span>
                          <CodeBadge code={selectedDetail.tenant.tenantCode} />
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {selectedDetail.tenant.tenantName}
                        </h3>
                      </div>
                      <StatusBadge
                        label={getStatusLabel(selectedDetail.tenant.status)}
                        tone={getStatusTone(selectedDetail.tenant.status)}
                      />
                    </div>

                    <SectionDivider />

                    <DetailGrid cols={2}>
                      <DetailItem label="Tenant ID" value={selectedDetail.tenant.tenantId} mono />
                      <DetailItem label="Tier" value={selectedDetail.tenant.tier} />
                      <DetailItem
                        label="Jumlah Business"
                        value={`${treeData?.stats.businessCount ?? 0} (${treeData?.stats.activeBusinessCount ?? 0} aktif)`}
                        mono
                      />
                      <DetailItem
                        label="Total Branch / Location"
                        value={`${treeData?.stats.branchCount ?? 0} Branch / ${treeData?.stats.locationCount ?? 0} Location`}
                        mono
                      />
                    </DetailGrid>

                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
                      <span>
                        Tenant Isolation aktif. Seluruh Business, Branch, dan Location pada halaman ini
                        terbatas pada scope Tenant <strong>{selectedDetail.tenant.tenantCode}</strong>.
                      </span>
                    </div>

                    {canCreateBusiness ? (
                      <div className="pt-2 flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          leftIcon={<Plus className="w-3.5 h-3.5" />}
                          onClick={openCreateBusinessModal}
                        >
                          Tambah Business Baru
                        </Button>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Role Anda (<strong>{userRole}</strong>) hanya memiliki akses lihat untuk
                          penambahan Business.
                        </span>
                      </div>
                    )}
                  </div>
                ) : selectedDetail.kind === 'BUSINESS' ? (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C7A]">
                            BUSINESS
                          </span>
                          <CodeBadge code={selectedDetail.business.businessCode} />
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {selectedDetail.business.businessName}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {selectedDetail.business.commercialName}
                        </p>
                      </div>
                      <StatusBadge
                        label={getStatusLabel(selectedDetail.business.businessStatus)}
                        tone={getStatusTone(selectedDetail.business.businessStatus)}
                      />
                    </div>

                    <SectionDivider />

                    <DetailGrid cols={2}>
                      <DetailItem label="Business ID" value={selectedDetail.business.businessId} mono />
                      <DetailItem label="Jenis Usaha" value={selectedDetail.business.businessType} />
                      <DetailItem
                        label="Kategori"
                        value={selectedDetail.business.businessCategory}
                      />
                      <DetailItem
                        label="Primary Contact"
                        value={selectedDetail.business.primaryContact || '-'}
                      />
                      <DetailItem
                        label="Email"
                        value={selectedDetail.business.contactEmail || '-'}
                      />
                      <DetailItem
                        label="Telepon"
                        value={selectedDetail.business.contactPhone || '-'}
                        mono
                      />
                    </DetailGrid>

                    <SectionDivider label="Cost Center &amp; Reporting Omzet" />

                    <DetailGrid cols={2}>
                      <DetailItem
                        label="Kode Cost Center"
                        value={selectedDetail.business.costCenterCode || 'Belum diatur'}
                        mono
                      />
                      <DetailItem
                        label="Budget Biaya Bulanan"
                        value={
                          selectedDetail.business.costBudgetMonthly
                            ? `Rp ${new Intl.NumberFormat('id-ID').format(selectedDetail.business.costBudgetMonthly)}`
                            : 'Rp 0'
                        }
                        mono
                      />
                      <DetailItem
                        label="Kategori Biaya"
                        value={selectedDetail.business.expenseCategory || 'OPERATIONAL'}
                      />
                      <DetailItem
                        label="Kode Profit Center"
                        value={selectedDetail.business.profitCenterCode || 'Belum diatur'}
                        mono
                      />
                      <DetailItem
                        label="Target Omzet Bulanan"
                        value={
                          selectedDetail.business.targetOmzetMonthly
                            ? `Rp ${new Intl.NumberFormat('id-ID').format(selectedDetail.business.targetOmzetMonthly)}`
                            : 'Rp 0'
                        }
                        mono
                      />
                      <DetailItem
                        label="Kategori Omzet Report"
                        value={selectedDetail.business.omzetReportCategory || 'GENERAL_REVENUE'}
                      />
                    </DetailGrid>

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingBusinessForCostOmzet(selectedDetail.business);
                          setCostOmzetForm({
                            costCenterCode: selectedDetail.business.costCenterCode || '',
                            costBudgetMonthly: selectedDetail.business.costBudgetMonthly || 0,
                            expenseCategory: selectedDetail.business.expenseCategory || 'OPERATIONAL',
                            profitCenterCode: selectedDetail.business.profitCenterCode || '',
                            targetOmzetMonthly: selectedDetail.business.targetOmzetMonthly || 0,
                            omzetReportCategory: selectedDetail.business.omzetReportCategory || 'GENERAL_REVENUE',
                          });
                          setCostOmzetModalOpen(true);
                        }}
                      >
                        Edit Cost &amp; Omzet Mapping
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {canCreateRelations && selectedDetail.business.businessStatus === 'ACTIVE' && (
                        <Button
                          variant="primary"
                          leftIcon={<Plus className="w-3.5 h-3.5" />}
                          onClick={() => openCreateBranchModal(selectedDetail.business.businessId)}
                        >
                          Tambah Branch
                        </Button>
                      )}
                      {canManageBusinessStatus && (
                        <Button
                          variant={
                            selectedDetail.business.businessStatus === 'ACTIVE'
                              ? 'outline'
                              : 'secondary'
                          }
                          leftIcon={<Power className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setStatusModalTarget(selectedDetail.business);
                            setTargetBusinessStatus(
                              selectedDetail.business.businessStatus === 'ACTIVE'
                                ? 'INACTIVE'
                                : 'ACTIVE'
                            );
                          }}
                        >
                          {selectedDetail.business.businessStatus === 'ACTIVE'
                            ? 'Nonaktifkan Business'
                            : 'Aktifkan Business'}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        onClick={() =>
                          onSelectBusiness({
                            id: selectedDetail.business.businessId,
                            tenantId: selectedDetail.business.tenantId,
                            code: selectedDetail.business.businessCode,
                            name:
                              selectedDetail.business.commercialName ||
                              selectedDetail.business.businessName,
                          })
                        }
                      >
                        Jadikan Konteks Aktif
                      </Button>
                    </div>
                  </div>
                ) : selectedDetail.kind === 'BRANCH' ? (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C7A]">
                            BRANCH
                          </span>
                          <CodeBadge code={selectedDetail.branch.branchCode} />
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {selectedDetail.branch.branchName}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Business Induk:{' '}
                          <span className="font-semibold text-slate-700">
                            {selectedDetail.parentBusiness?.businessCode} —{' '}
                            {selectedDetail.parentBusiness?.businessName}
                          </span>
                        </p>
                      </div>
                      <StatusBadge
                        label={getStatusLabel(selectedDetail.branch.status)}
                        tone={getStatusTone(selectedDetail.branch.status)}
                      />
                    </div>

                    <SectionDivider />

                    <DetailGrid cols={2}>
                      <DetailItem label="Branch ID" value={selectedDetail.branch.id} mono />
                      <DetailItem
                        label="Penanggung Jawab"
                        value={selectedDetail.branch.managerName || '-'}
                      />
                      <DetailItem label="Telepon" value={selectedDetail.branch.phone || '-'} mono />
                      <DetailItem label="Email" value={selectedDetail.branch.email || '-'} />
                      <DetailItem
                        label="Transaksi Historis"
                        value={`${selectedDetail.branch.historicalTransactionCount} dokumen`}
                        mono
                      />
                      <DetailItem
                        label="Diperbarui"
                        value={formatDateTime(selectedDetail.branch.updatedAt)}
                      />
                    </DetailGrid>

                    <SectionDivider label="Alamat Operasional Cabang" />

                    {(() => {
                      const addr = resolveBranchAddress(selectedDetail.branch);
                      const safeHref = getSafeMapHref(addr.koordinatPeta);
                      return (
                        <DetailGrid cols={2}>
                          <DetailItem
                            label="Negara"
                            value={getLabelFromOptions(NEGARA_OPTIONS, addr.negara)}
                          />
                          <DetailItem label="Provinsi" value={addr.provinsi || '-'} />
                          <DetailItem label="Kabupaten / Kota" value={addr.kabupatenKota || '-'} />
                          <DetailItem label="Kecamatan" value={addr.kecamatan || '-'} />
                          <DetailItem label="Desa / Kelurahan" value={addr.kelurahanDesa || '-'} />
                          <DetailItem label="Kode Pos" value={addr.kodePos || '-'} mono />
                          <DetailItem
                            label="Alamat Jalan / Detail Lokasi"
                            value={addr.alamatLengkap || '-'}
                            className="sm:col-span-2"
                          />
                          <DetailItem
                            label="Titik Koordinat / Google Maps"
                            value={
                              addr.koordinatPeta ? (
                                safeHref ? (
                                  <a
                                    href={safeHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-[#0D5C7A] hover:underline font-mono-tabular break-all"
                                  >
                                    <span>{addr.koordinatPeta}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="font-mono-tabular">{addr.koordinatPeta}</span>
                                )
                              ) : (
                                '-'
                              )
                            }
                            className="sm:col-span-2"
                          />
                        </DetailGrid>
                      );
                    })()}

                    <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 text-[11px] text-slate-600 flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
                      <span>
                        Disimpan per Branch ID (<strong className="font-mono-tabular">{selectedDetail.branch.branchCode}</strong>) sebagai referensi resmi modul <strong>Dokumen</strong>, <strong>Operasional</strong>, <strong>Pengiriman</strong>, dan <strong>Layanan</strong>.
                      </span>
                    </div>

                    {selectedDetail.branch.historicalTransactionCount > 0 && (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
                        <span>
                          Branch ini memiliki{' '}
                          <strong className="font-mono-tabular">
                            {selectedDetail.branch.historicalTransactionCount}
                          </strong>{' '}
                          transaksi historis. Memindahkan relasi ke Business lain atau menonaktifkan
                          status tidak akan mengubah transaksi yang sudah terbit.
                        </span>
                      </div>
                    )}

                    {(canCreateRelations || canManageRelations) && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        {canCreateRelations &&
                          selectedDetail.branch.status === 'ACTIVE' &&
                          selectedDetail.parentBusiness?.businessStatus === 'ACTIVE' && (
                            <Button
                              variant="primary"
                              leftIcon={<Plus className="w-3.5 h-3.5" />}
                              onClick={() => openCreateLocationModal(selectedDetail.branch.id)}
                            >
                              Tambah Location
                            </Button>
                          )}
                        {canManageRelations && (
                          <Button
                            variant="outline"
                            leftIcon={<ArrowRightLeft className="w-3.5 h-3.5" />}
                            onClick={() => openEditBranchModal(selectedDetail.branch)}
                          >
                            Edit & Ubah Relasi
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C7A]">
                            LOCATION
                          </span>
                          <CodeBadge code={selectedDetail.location.locationCode} />
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {selectedDetail.location.locationName}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {selectedDetail.parentBusiness?.businessCode} ›{' '}
                          <span className="font-semibold text-slate-700">
                            {selectedDetail.parentBranch?.branchCode} —{' '}
                            {selectedDetail.parentBranch?.branchName}
                          </span>
                        </p>
                      </div>
                      <StatusBadge
                        label={getStatusLabel(selectedDetail.location.status)}
                        tone={getStatusTone(selectedDetail.location.status)}
                      />
                    </div>

                    <SectionDivider />

                    <DetailGrid cols={2}>
                      <DetailItem
                        label="Tipe Location"
                        value={LOCATION_CATEGORY_LABELS[selectedDetail.location.locationType]}
                      />
                      <DetailItem
                        label="Lantai / Zona"
                        value={selectedDetail.location.floorOrZone || '-'}
                      />
                      <DetailItem
                        label="PIC Lokasi"
                        value={selectedDetail.location.picName || '-'}
                      />
                      <DetailItem
                        label="Telepon PIC"
                        value={selectedDetail.location.picPhone || '-'}
                        mono
                      />
                      <DetailItem
                        label="Transaksi Historis"
                        value={`${selectedDetail.location.historicalTransactionCount} dokumen`}
                        mono
                      />
                      <DetailItem
                        label="Diperbarui"
                        value={formatDateTime(selectedDetail.location.updatedAt)}
                      />
                    </DetailGrid>

                    <DetailGrid cols={2}>
                      <DetailItem
                        label="Detail Alamat"
                        value={selectedDetail.location.addressDetail}
                        className="sm:col-span-2"
                      />
                    </DetailGrid>

                    {canManageRelations && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <Button
                          variant="outline"
                          leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                          onClick={() => openEditLocationModal(selectedDetail.location)}
                        >
                          Edit & Ubah Branch Induk
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RIWAYAT LOG (READ-ONLY) */}
      {activeTab === 'audit' && (
        !canReadAudit ? (
          <div className="bg-white border border-slate-200 rounded-xl py-10 text-center space-y-2">
            <Lock className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              Akses Riwayat Log Dibatasi
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Role <strong>{userRole}</strong> tidak memiliki izin melihat Audit Log. Hubungi
              Owner, Super Admin, atau Admin untuk peninjauan riwayat perubahan.
            </p>
          </div>
        ) : (
          <DataTable
            data={auditLogs}
            columns={auditColumns}
            rowKey={(r) => r.id}
            loading={auditLoading}
            emptyTitle="Belum ada riwayat perubahan struktur"
            emptyDescription="Setiap penambahan Business, Branch, Location, atau perubahan hubungan induk akan tampil otomatis di sini secara read-only."
            onRowClick={(row) => setSelectedAuditLog(row)}
          />
        )
      )}

      {/* MODAL 1: TAMBAH BUSINESS */}
      <Modal
        open={businessModalOpen}
        onClose={() => setBusinessModalOpen(false)}
        title="Tambah Business Baru"
        subtitle={`Menambahkan entitas Business di bawah Tenant ${treeData?.tenant.tenantName || ''}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setBusinessModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="add-business-form"
              loading={saving}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Simpan Business
            </Button>
          </>
        }
      >
        <form id="add-business-form" onSubmit={handleCreateBusiness} className="space-y-4">
          <BlockGrid cols={2}>
            <FormField
              label="Kode Business (Otomatis & Permanen)"
              hint="Dibuat otomatis oleh sistem (format BUS + Kode Tenant + 3 digit urutan) dan tidak dapat diedit manual."
            >
              <TextInput
                value={`Otomatis (BUS${(treeData?.tenant.tenantCode || 'TNT-001').replace(/\D+/g, '').slice(-3).padStart(3, '0')}${String((treeData?.businesses.length ?? 0) + 1).padStart(3, '0')})`}
                mono
                disabled
              />
            </FormField>

            <FormField label="Status Awal" required error={businessErrors.businessStatus}>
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
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField label="Nama Resmi Business" required error={businessErrors.businessName}>
              <TextInput
                value={businessForm.businessName}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, businessName: e.target.value }))
                }
                placeholder="PT Hizaki Catering Nusantara"
                hasError={Boolean(businessErrors.businessName)}
              />
            </FormField>

            <FormField label="Nama Komersial" required error={businessErrors.commercialName}>
              <TextInput
                value={businessForm.commercialName}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, commercialName: e.target.value }))
                }
                placeholder="Hizaki Catering"
                hasError={Boolean(businessErrors.commercialName)}
              />
            </FormField>
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField label="Jenis Usaha" required error={businessErrors.businessType}>
              <SelectInput
                value={businessForm.businessType}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, businessType: e.target.value as BusinessType }))
                }
              >
                {BUSINESS_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Kategori Usaha" required error={businessErrors.businessCategory}>
              <SelectInput
                value={businessForm.businessCategory}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, businessCategory: e.target.value }))
                }
                hasError={Boolean(businessErrors.businessCategory)}
              >
                {BUSINESS_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </BlockGrid>

          <BlockGrid cols={3}>
            <FormField label="Primary Contact">
              <TextInput
                value={businessForm.primaryContact}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, primaryContact: e.target.value }))
                }
                placeholder="Nama PIC"
              />
            </FormField>
            <FormField label="Email Bisnis" error={businessErrors.contactEmail}>
              <TextInput
                value={businessForm.contactEmail}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, contactEmail: e.target.value }))
                }
                placeholder="halo@perusahaan.id"
                hasError={Boolean(businessErrors.contactEmail)}
              />
            </FormField>
            <FormField label="Telepon">
              <TextInput
                value={businessForm.contactPhone}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, contactPhone: e.target.value }))
                }
                placeholder="+62 812-..."
                mono
              />
            </FormField>
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField label="Provinsi Kantor Pusat">
              <TextInput
                value={businessForm.provinsi}
                onChange={(e) => setBusinessForm((p) => ({ ...p, provinsi: e.target.value }))}
                placeholder="DKI Jakarta"
              />
            </FormField>
            <FormField label="Kota / Kabupaten">
              <TextInput
                value={businessForm.kabupatenKota}
                onChange={(e) =>
                  setBusinessForm((p) => ({ ...p, kabupatenKota: e.target.value }))
                }
                placeholder="Kota Jakarta Selatan"
              />
            </FormField>
          </BlockGrid>

          <FormField label="Alamat Kantor Pusat">
            <TextareaInput
              rows={2}
              value={businessForm.alamatLengkap}
              onChange={(e) =>
                setBusinessForm((p) => ({ ...p, alamatLengkap: e.target.value }))
              }
              placeholder="Jl. ..."
            />
          </FormField>

          <SectionDivider label="Cost Center &amp; Reporting Omzet" />

          <BlockGrid cols={3}>
            <FormField label="Kode Cost Center">
              <TextInput
                value={businessForm.costCenterCode}
                onChange={(e) => setBusinessForm((p) => ({ ...p, costCenterCode: e.target.value }))}
                placeholder="CC-JKT-01"
                mono
              />
            </FormField>
            <FormField label="Budget Biaya Bulanan (Rp)">
              <TextInput
                type="number"
                value={businessForm.costBudgetMonthly}
                onChange={(e) => setBusinessForm((p) => ({ ...p, costBudgetMonthly: Number(e.target.value) || 0 }))}
                placeholder="15000000"
                mono
              />
            </FormField>
            <FormField label="Kategori Biaya">
              <SelectInput
                value={businessForm.expenseCategory}
                onChange={(e) => setBusinessForm((p) => ({ ...p, expenseCategory: e.target.value }))}
              >
                <option value="OPERATIONAL">Operational</option>
                <option value="MARKETING">Marketing & Sales</option>
                <option value="OVERHEAD">Overhead & Admin</option>
                <option value="PERSONNEL">Personnel / Payroll</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          <BlockGrid cols={3}>
            <FormField label="Kode Profit Center">
              <TextInput
                value={businessForm.profitCenterCode}
                onChange={(e) => setBusinessForm((p) => ({ ...p, profitCenterCode: e.target.value }))}
                placeholder="PC-JKT-01"
                mono
              />
            </FormField>
            <FormField label="Target Omzet Bulanan (Rp)">
              <TextInput
                type="number"
                value={businessForm.targetOmzetMonthly}
                onChange={(e) => setBusinessForm((p) => ({ ...p, targetOmzetMonthly: Number(e.target.value) || 0 }))}
                placeholder="75000000"
                mono
              />
            </FormField>
            <FormField label="Kategori Omzet Report">
              <SelectInput
                value={businessForm.omzetReportCategory}
                onChange={(e) => setBusinessForm((p) => ({ ...p, omzetReportCategory: e.target.value }))}
              >
                <option value="GENERAL_REVENUE">General Revenue</option>
                <option value="EVENT_BOOKING">Event & Booking</option>
                <option value="SERVICE_FEE">Service Fee</option>
                <option value="GOODS_SALES">Goods / Merchandise Sales</option>
              </SelectInput>
            </FormField>
          </BlockGrid>
        </form>
      </Modal>

      {/* COST & OMZET EDIT MAPPING MODAL */}
      <Modal
        open={costOmzetModalOpen}
        onClose={() => setCostOmzetModalOpen(false)}
        title="Edit Pemetaan Cost &amp; Omzet Reporting"
        subtitle={editingBusinessForCostOmzet ? `${editingBusinessForCostOmzet.businessCode} — ${editingBusinessForCostOmzet.businessName}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setCostOmzetModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="cost-omzet-form"
              loading={saving}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              Simpan Pemetaan
            </Button>
          </>
        }
      >
        <form id="cost-omzet-form" onSubmit={handleSaveCostOmzet} className="space-y-4">
          <BlockGrid cols={2}>
            <FormField label="Kode Cost Center">
              <TextInput
                value={costOmzetForm.costCenterCode}
                onChange={(e) => setCostOmzetForm((p) => ({ ...p, costCenterCode: e.target.value }))}
                placeholder="CC-JKT-01"
                mono
              />
            </FormField>
            <FormField label="Budget Biaya Bulanan (Rp)">
              <TextInput
                type="number"
                value={costOmzetForm.costBudgetMonthly}
                onChange={(e) => setCostOmzetForm((p) => ({ ...p, costBudgetMonthly: Number(e.target.value) || 0 }))}
                placeholder="15000000"
                mono
              />
            </FormField>
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField label="Kategori Biaya (Expense)">
              <SelectInput
                value={costOmzetForm.expenseCategory}
                onChange={(e) => setCostOmzetForm((p) => ({ ...p, expenseCategory: e.target.value }))}
              >
                <option value="OPERATIONAL">Operational</option>
                <option value="MARKETING">Marketing & Sales</option>
                <option value="OVERHEAD">Overhead & Admin</option>
                <option value="PERSONNEL">Personnel / Payroll</option>
              </SelectInput>
            </FormField>
            <FormField label="Kode Profit Center">
              <TextInput
                value={costOmzetForm.profitCenterCode}
                onChange={(e) => setCostOmzetForm((p) => ({ ...p, profitCenterCode: e.target.value }))}
                placeholder="PC-JKT-01"
                mono
              />
            </FormField>
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField label="Target Omzet Bulanan (Rp)">
              <TextInput
                type="number"
                value={costOmzetForm.targetOmzetMonthly}
                onChange={(e) => setCostOmzetForm((p) => ({ ...p, targetOmzetMonthly: Number(e.target.value) || 0 }))}
                placeholder="75000000"
                mono
              />
            </FormField>
            <FormField label="Kategori Omzet Report">
              <SelectInput
                value={costOmzetForm.omzetReportCategory}
                onChange={(e) => setCostOmzetForm((p) => ({ ...p, omzetReportCategory: e.target.value }))}
              >
                <option value="GENERAL_REVENUE">General Revenue</option>
                <option value="EVENT_BOOKING">Event & Booking</option>
                <option value="SERVICE_FEE">Service Fee</option>
                <option value="GOODS_SALES">Goods / Merchandise Sales</option>
              </SelectInput>
            </FormField>
          </BlockGrid>
        </form>
      </Modal>

      {/* MODAL 2: AKTIFKAN / NONAKTIFKAN BUSINESS */}
      <Modal
        open={Boolean(statusModalTarget)}
        onClose={() => setStatusModalTarget(null)}
        title={
          targetBusinessStatus === 'ACTIVE'
            ? 'Aktifkan Kembali Business'
            : 'Nonaktifkan Business'
        }
        subtitle={
          statusModalTarget
            ? `${statusModalTarget.businessCode} — ${statusModalTarget.businessName}`
            : undefined
        }
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setStatusModalTarget(null)}>
              Batal
            </Button>
            <Button
              variant={targetBusinessStatus === 'ACTIVE' ? 'primary' : 'danger'}
              onClick={handleConfirmBusinessStatus}
              loading={saving}
            >
              {targetBusinessStatus === 'ACTIVE' ? 'Aktifkan Business' : 'Nonaktifkan Business'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            {targetBusinessStatus === 'ACTIVE'
              ? 'Mengaktifkan kembali Business memungkinkan pembuatan Branch & Location baru di bawah entitas ini.'
              : 'Menonaktifkan Business akan mencegah penambahan Branch atau Location aktif baru di bawah Business ini.'}
          </p>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2 text-[11px]">
            <ShieldCheck className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
            <span>
              Seluruh transaksi historis (Sales, Purchasing, Finance, Invoice) yang sudah terbit
              sebelumnya tetap aman dan tidak terhapus.
            </span>
          </div>
        </div>
      </Modal>

      {/* MODAL 3: TAMBAH / EDIT & UBAH RELASI BRANCH */}
      <Modal
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title={editingBranch ? 'Edit Branch, Relasi & Alamat Cabang' : 'Tambah Branch Baru'}
        subtitle="Setiap Branch wajib terhubung ke satu Business induk dan memiliki alamat operasional lengkap sesuai master wilayah."
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setBranchModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="branch-form"
              loading={saving}
            >
              {editingBranch ? 'Simpan Perubahan' : 'Buat Branch'}
            </Button>
          </>
        }
      >
        <form id="branch-form" onSubmit={handleSaveBranch} className="space-y-4">
          <FormField
            label="Business Induk"
            required
            error={branchErrors.businessId}
            hint={
              editingBranch
                ? 'Mengubah Business Induk akan memindahkan Branch beserta Location di bawahnya tanpa merusak transaksi historis.'
                : 'Pilih Business aktif yang menjadi induk Branch ini.'
            }
          >
            <SelectInput
              value={branchForm.businessId}
              onChange={(e) => setBranchForm((p) => ({ ...p, businessId: e.target.value }))}
              hasError={Boolean(branchErrors.businessId)}
            >
              <option value="">-- Pilih Business Induk --</option>
              {(treeData?.businesses || []).map((biz) => (
                <option
                  key={biz.businessId}
                  value={biz.businessId}
                  disabled={biz.businessStatus !== 'ACTIVE' && biz.businessId !== branchForm.businessId}
                >
                  {biz.businessCode} — {biz.businessName} (
                  {getStatusLabel(biz.businessStatus)})
                </option>
              ))}
            </SelectInput>
          </FormField>

          <BlockGrid cols={3}>
            <FormField label="Kode Branch" required error={branchErrors.branchCode}>
              <TextInput
                value={branchForm.branchCode}
                onChange={(e) =>
                  setBranchForm((p) => ({ ...p, branchCode: e.target.value.toUpperCase() }))
                }
                placeholder="BR-SBY-01"
                mono
                hasError={Boolean(branchErrors.branchCode)}
              />
            </FormField>
            <FormField label="Nama Branch" required error={branchErrors.branchName}>
              <TextInput
                value={branchForm.branchName}
                onChange={(e) => setBranchForm((p) => ({ ...p, branchName: e.target.value }))}
                placeholder="Cabang Operasional Surabaya"
                hasError={Boolean(branchErrors.branchName)}
              />
            </FormField>
            <FormField label="Status Branch" required error={branchErrors.status}>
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

          <SectionDivider label="Alamat Lengkap Cabang (Master Wilayah)" />

          {!editingBranch && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
              <Info className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
              <span>
                Isi alamat operasional cabang secara mandiri (tidak disalin otomatis dari alamat
                kantor pusat Business). Pilihan wilayah mengikuti master referensi bertingkat dan
                digunakan untuk dokumen, operasional, pengiriman, serta layanan.
              </span>
            </div>
          )}

          <RegionAddressFields
            value={branchForm.branchAddress}
            onChange={(nextAddr) => setBranchForm((p) => ({ ...p, branchAddress: nextAddr }))}
            errors={branchErrors}
            errorPrefix="branchAddress."
            idPrefix="branch-addr"
            onClearError={(keys) => {
              setBranchErrors((prev) => {
                const next = { ...prev };
                keys.forEach((k) => {
                  delete next[k];
                });
                return next;
              });
            }}
          />

          <SectionDivider label="Penanggung Jawab & Kontak Cabang" />

          <BlockGrid cols={3}>
            <FormField label="Kepala Cabang / Manager">
              <TextInput
                value={branchForm.managerName}
                onChange={(e) => setBranchForm((p) => ({ ...p, managerName: e.target.value }))}
                placeholder="Nama Manager"
              />
            </FormField>
            <FormField label="Telepon">
              <TextInput
                value={branchForm.phone}
                onChange={(e) => setBranchForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+62 ..."
                mono
              />
            </FormField>
            <FormField label="Email Branch" error={branchErrors.email}>
              <TextInput
                value={branchForm.email}
                onChange={(e) => setBranchForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="cabang@perusahaan.id"
                hasError={Boolean(branchErrors.email)}
              />
            </FormField>
          </BlockGrid>
        </form>
      </Modal>

      {/* MODAL 4: TAMBAH / EDIT & UBAH RELASI LOCATION */}
      <Modal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        title={editingLocation ? 'Edit Location & Relasi Branch' : 'Tambah Location Baru'}
        subtitle="Location wajib terhubung ke Branch induk dan tidak mencakup Warehouse Inventory."
        footer={
          <>
            <Button variant="outline" onClick={() => setLocationModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit" form="location-form" loading={saving}>
              {editingLocation ? 'Simpan Perubahan' : 'Buat Location'}
            </Button>
          </>
        }
      >
        <form id="location-form" onSubmit={handleSaveLocation} className="space-y-4">
          <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-slate-700 flex items-start gap-2">
            <Info className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
            <span>
              <strong>Catatan Modul Inventory:</strong> Gudang / Warehouse tidak dikelola di sini
              agar pemisahan struktur organisasi dan stok Inventory tetap konsisten.
            </span>
          </div>

          <FormField
            label="Branch Induk"
            required
            error={locationErrors.branchId}
            hint="Location mewarisi Business induk dari Branch yang dipilih."
          >
            <SelectInput
              value={locationForm.branchId}
              onChange={(e) => setLocationForm((p) => ({ ...p, branchId: e.target.value }))}
              hasError={Boolean(locationErrors.branchId)}
            >
              <option value="">-- Pilih Branch Induk --</option>
              {(treeData?.branches || []).map((br) => {
                const parentBiz = treeData?.businesses.find(
                  (b) => b.businessId === br.businessId
                );
                const disabled =
                  (br.status !== 'ACTIVE' || parentBiz?.businessStatus !== 'ACTIVE') &&
                  br.id !== locationForm.branchId;
                return (
                  <option key={br.id} value={br.id} disabled={disabled}>
                    {parentBiz?.businessCode} › {br.branchCode} — {br.branchName} (
                    {getStatusLabel(br.status)})
                  </option>
                );
              })}
            </SelectInput>
          </FormField>

          <BlockGrid cols={2}>
            <FormField label="Kode Location" required error={locationErrors.locationCode}>
              <TextInput
                value={locationForm.locationCode}
                onChange={(e) =>
                  setLocationForm((p) => ({ ...p, locationCode: e.target.value.toUpperCase() }))
                }
                placeholder="LOC-SBY-01"
                mono
                hasError={Boolean(locationErrors.locationCode)}
              />
            </FormField>

            <FormField label="Tipe Location" required error={locationErrors.locationType}>
              <SelectInput
                value={locationForm.locationType}
                onChange={(e) =>
                  setLocationForm((p) => ({
                    ...p,
                    locationType: e.target.value as LocationCategory,
                  }))
                }
                hasError={Boolean(locationErrors.locationType)}
              >
                {Object.entries(LOCATION_CATEGORY_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </BlockGrid>

          <BlockGrid cols={2}>
            <FormField label="Nama Location" required error={locationErrors.locationName}>
              <TextInput
                value={locationForm.locationName}
                onChange={(e) =>
                  setLocationForm((p) => ({ ...p, locationName: e.target.value }))
                }
                placeholder="Gallery & Ruang Konsultasi Tunjungan"
                hasError={Boolean(locationErrors.locationName)}
              />
            </FormField>

            <FormField label="Status Location" required error={locationErrors.status}>
              <SelectInput
                value={locationForm.status}
                onChange={(e) =>
                  setLocationForm((p) => ({ ...p, status: e.target.value as OrgUnitStatus }))
                }
              >
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Nonaktif</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          <BlockGrid cols={3}>
            <FormField label="Lantai / Zona">
              <TextInput
                value={locationForm.floorOrZone}
                onChange={(e) =>
                  setLocationForm((p) => ({ ...p, floorOrZone: e.target.value }))
                }
                placeholder="Lantai 2"
              />
            </FormField>
            <FormField label="PIC Lokasi">
              <TextInput
                value={locationForm.picName}
                onChange={(e) => setLocationForm((p) => ({ ...p, picName: e.target.value }))}
                placeholder="Nama PIC"
              />
            </FormField>
            <FormField label="Telepon PIC">
              <TextInput
                value={locationForm.picPhone}
                onChange={(e) => setLocationForm((p) => ({ ...p, picPhone: e.target.value }))}
                placeholder="+62 ..."
                mono
              />
            </FormField>
          </BlockGrid>

          <FormField label="Detail Alamat / Letak" required error={locationErrors.addressDetail}>
            <TextareaInput
              rows={2}
              value={locationForm.addressDetail}
              onChange={(e) =>
                setLocationForm((p) => ({ ...p, addressDetail: e.target.value }))
              }
              placeholder="Alamat spesifik unit lokasi operasional..."
              hasError={Boolean(locationErrors.addressDetail)}
            />
          </FormField>
        </form>
      </Modal>

      {/* DRAWER DETAIL RIWAYAT LOG (READ-ONLY) */}
      <Drawer
        open={Boolean(selectedAuditLog)}
        onClose={() => setSelectedAuditLog(null)}
        title="Detail Riwayat Log (Read-Only)"
        subtitle={
          selectedAuditLog
            ? `${getAuditEntityLabel(selectedAuditLog.entityType)} · ${formatDateTime(
                selectedAuditLog.createdAt
              )}`
            : undefined
        }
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
              <DetailItem label="Role" value={selectedAuditLog.actorRole} mono />
              <DetailItem label="Entitas" value={getAuditEntityLabel(selectedAuditLog.entityType)} />
              <DetailItem label="Aksi" value={selectedAuditLog.action} />
            </DetailGrid>

            <SectionDivider label="Perubahan Tercatat" />

            <div className="space-y-2">
              {selectedAuditLog.changedFields.map((ch, idx) => (
                <div
                  key={ch.field + idx}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1 text-xs"
                >
                  <p className="font-semibold text-slate-800">{ch.label}</p>
                  <p className="text-[11px] text-slate-500">
                    Sebelum: <span className="text-slate-700">{ch.from || '-'}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Sesudah: <span className="text-[#0D5C7A] font-semibold">{ch.to || '-'}</span>
                  </p>
                </div>
              ))}
            </div>

            <SectionDivider label="Snapshot Data" />
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1">Sebelum</p>
                <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono-tabular overflow-x-auto">
                  {JSON.stringify(selectedAuditLog.beforeData, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1">Sesudah</p>
                <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono-tabular overflow-x-auto">
                  {JSON.stringify(selectedAuditLog.afterData, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
