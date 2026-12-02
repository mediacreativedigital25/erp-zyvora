import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  Globe,
  Hexagon,
  History,
  Image as ImageIcon,
  Lock,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  BlockGrid,
  Breadcrumb,
  Button,
  DataTable,
  FormField,
  SectionDivider,
  SelectInput,
  StatusBadge,
  Tabs,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { FileUploadField } from './legal/FileUploadField';
import { createApiClient } from '../../lib/api';
import { hasMenuCrudPermission } from '../../lib/permissions';
import type {
  AuditLogEntry,
  BrandingDocumentType,
  BusinessBranding,
  BusinessPermission,
  BusinessStatus,
  BusinessTaxInfo,
  FileAttachment,
  HeadquartersAddress,
  ResolvedBrandingProfile,
  StorageMode,
  UserRole,
} from '../../types/erp';

type BrandingTabId = 'assets' | 'documents' | 'audit';

interface BusinessSummaryOption {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
  businessStatus: BusinessStatus;
  brandingUpdatedAt?: string;
  usingZyvoraDefaultBranding?: boolean;
}

interface BrandingApiResponse extends ResolvedBrandingProfile {
  headquartersAddress: HeadquartersAddress;
  contactEmail: string;
  contactPhone: string;
  website: string;
  taxInfo?: BusinessTaxInfo;
  storageMode?: StorageMode;
}

interface DocumentContextResponse extends ResolvedBrandingProfile {
  documentHeader: {
    logo: FileAttachment | null;
    usingZyvoraDefaultLogo: boolean;
    businessName: string;
    commercialName: string;
    tagline: string;
    primaryColor: string;
    secondaryColor: string;
    address: HeadquartersAddress;
    contactEmail: string;
    contactPhone: string;
    website: string;
    taxInfo?: BusinessTaxInfo;
  };
}

const ZYVORA_DEFAULTS = {
  primaryColor: '#0D5C7A',
  secondaryColor: '#09465E',
  tagline: 'Zyvora Enterprise ERP',
} as const;

const DOCUMENT_TYPES: {
  id: BrandingDocumentType;
  label: string;
  codePrefix: string;
  title: string;
  description: string;
}[] = [
  {
    id: 'INVOICE',
    label: 'Invoice',
    codePrefix: 'INV-2026-0042',
    title: 'FAKTUR KOMERSIAL / INVOICE',
    description: 'Header faktur tagihan pelanggan & referensi pajak',
  },
  {
    id: 'QUOTATION',
    label: 'Quotation',
    codePrefix: 'QTN-2026-0118',
    title: 'PENAWARAN HARGA / QUOTATION',
    description: 'Proposal penawaran resmi untuk calon klien',
  },
  {
    id: 'SALES_ORDER',
    label: 'Sales Order',
    codePrefix: 'SO-2026-0089',
    title: 'PESANAN PENJUALAN / SALES ORDER',
    description: 'Dokumen konfirmasi pesanan penjualan',
  },
  {
    id: 'COMPANY_DOCUMENT',
    label: 'Dokumen Perusahaan',
    codePrefix: 'DOC-2026-0015',
    title: 'SURAT KETERANGAN / DOKUMEN RESMI',
    description: 'Kop surat resmi & dokumen korespondensi perusahaan',
  },
];

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

function resolveImageUrl(file: FileAttachment | null | undefined): string {
  if (!file) return '';
  if (file.viewUrl) return file.viewUrl;
  if (file.objectKey) return `/api/files/view?key=${encodeURIComponent(file.objectKey)}`;
  return '';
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

function formatFullAddress(addr?: HeadquartersAddress): string {
  if (!addr) return '';
  return [
    addr.alamatLengkap,
    addr.kelurahanDesa,
    addr.kecamatan,
    addr.kabupatenKota,
    addr.provinsi,
    addr.kodePos,
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean)
    .join(', ');
}

function toFormState(data: BrandingApiResponse): BusinessBranding {
  return {
    primaryLogo: data.configured?.primaryLogo || null,
    documentLogo: data.configured?.documentLogo || null,
    favicon: data.configured?.favicon || null,
    primaryColor: data.configured?.primaryColor || '',
    secondaryColor: data.configured?.secondaryColor || '',
    tagline: data.configured?.tagline || '',
  };
}

export function BusinessBrandingPage({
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

  const canUpdate = hasMenuCrudPermission(permissions, userRole, 'bm-pb-profile', 'update');
  const canReadAudit = permissions.includes('audit_log:read');

  const [activeTab, setActiveTab] = useState<BrandingTabId>('assets');
  const [businesses, setBusinesses] = useState<BusinessSummaryOption[]>([]);
  const [record, setRecord] = useState<BrandingApiResponse | null>(null);
  const [form, setForm] = useState<BusinessBranding>({
    primaryLogo: null,
    documentLogo: null,
    favicon: null,
    primaryColor: '',
    secondaryColor: '',
    tagline: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [selectedDocType, setSelectedDocType] = useState<BrandingDocumentType>('INVOICE');
  const [docContext, setDocContext] = useState<DocumentContextResponse | null>(null);
  const [docLoading, setDocLoading] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditPage, setAuditPage] = useState(1);

  const loadBusinesses = useCallback(async () => {
    try {
      const res = await api.get<{ data: BusinessSummaryOption[] }>(
        '/api/business-identity/businesses'
      );
      setBusinesses(res.data || []);
    } catch {
      setBusinesses([]);
    }
  }, [api]);

  const loadAuditLogs = useCallback(async () => {
    if (!canReadAudit) {
      setAuditLogs([]);
      return;
    }
    setAuditLoading(true);
    try {
      const res = await api.get<{ data: AuditLogEntry[] }>(
        '/api/business-identity/audit-logs?entityType=BUSINESS_BRANDING'
      );
      setAuditLogs(res.data || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  }, [api, canReadAudit]);

  const loadDocumentContext = useCallback(
    async (docType: BrandingDocumentType) => {
      setDocLoading(true);
      try {
        const res = await api.get<{ data: DocumentContextResponse }>(
          `/api/business-identity/branding/document-context?docType=${encodeURIComponent(docType)}`
        );
        setDocContext(res.data || null);
      } catch {
        setDocContext(null);
      } finally {
        setDocLoading(false);
      }
    },
    [api]
  );

  const loadBranding = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: BrandingApiResponse }>('/api/business-identity/branding');
      setRecord(res.data);
      setForm(toFormState(res.data));
      setFieldErrors({});
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memuat data Branding.',
      });
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    loadBusinesses();
  }, [loadBusinesses]);

  useEffect(() => {
    if (!canReadAudit && activeTab === 'audit') {
      setActiveTab('assets');
    }
  }, [canReadAudit, activeTab]);

  useEffect(() => {
    loadBranding();
    loadAuditLogs();
    loadDocumentContext(selectedDocType);
    setAuditPage(1);
  }, [businessId, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  const initialComparable = useMemo(() => {
    if (!record) return null;
    const base = toFormState(record);
    return JSON.stringify({
      primaryLogo: base.primaryLogo?.objectKey || base.primaryLogo?.fileName || '',
      documentLogo: base.documentLogo?.objectKey || base.documentLogo?.fileName || '',
      favicon: base.favicon?.objectKey || base.favicon?.fileName || '',
      primaryColor: base.primaryColor.trim().toUpperCase(),
      secondaryColor: base.secondaryColor.trim().toUpperCase(),
      tagline: base.tagline.trim(),
    });
  }, [record]);

  const currentComparable = useMemo(
    () =>
      JSON.stringify({
        primaryLogo: form.primaryLogo?.objectKey || form.primaryLogo?.fileName || '',
        documentLogo: form.documentLogo?.objectKey || form.documentLogo?.fileName || '',
        favicon: form.favicon?.objectKey || form.favicon?.fileName || '',
        primaryColor: form.primaryColor.trim().toUpperCase(),
        secondaryColor: form.secondaryColor.trim().toUpperCase(),
        tagline: form.tagline.trim(),
      }),
    [form]
  );

  const isDirty = Boolean(record) && initialComparable !== currentComparable;

  // Live effective preview values (auto-fallback to Zyvora defaults when empty)
  const effectivePrimaryColor = HEX_COLOR_REGEX.test(form.primaryColor.trim())
    ? form.primaryColor.trim().toUpperCase()
    : ZYVORA_DEFAULTS.primaryColor;
  const effectiveSecondaryColor = HEX_COLOR_REGEX.test(form.secondaryColor.trim())
    ? form.secondaryColor.trim().toUpperCase()
    : ZYVORA_DEFAULTS.secondaryColor;
  const effectiveTagline = form.tagline.trim() || ZYVORA_DEFAULTS.tagline;
  const effectivePrimaryLogoUrl = resolveImageUrl(form.primaryLogo);
  const effectiveDocLogoUrl = resolveImageUrl(form.documentLogo || form.primaryLogo);
  const effectiveFaviconUrl = resolveImageUrl(form.favicon);
  const isUsingAllDefaults =
    !form.primaryLogo &&
    !form.documentLogo &&
    !form.favicon &&
    !form.primaryColor.trim() &&
    !form.secondaryColor.trim() &&
    !form.tagline.trim();

  function updateField<K extends keyof BusinessBranding>(key: K, value: BusinessBranding[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function handleReset() {
    if (!record) return;
    setForm(toFormState(record));
    setFieldErrors({});
  }

  function handleApplyZyvoraDefault() {
    setForm({
      primaryLogo: null,
      documentLogo: null,
      favicon: null,
      primaryColor: '',
      secondaryColor: '',
      tagline: '',
    });
    setFieldErrors({});
  }

  function validateClient(): Record<string, string> {
    const errors: Record<string, string> = {};
    const primary = form.primaryColor.trim();
    const secondary = form.secondaryColor.trim();
    const tagline = form.tagline.trim();

    if (primary && !HEX_COLOR_REGEX.test(primary)) {
      errors.primaryColor = 'Warna Utama Brand harus format hex valid (#RRGGBB).';
    }
    if (secondary && !HEX_COLOR_REGEX.test(secondary)) {
      errors.secondaryColor = 'Warna Sekunder Brand harus format hex valid (#RRGGBB).';
    }
    if (tagline.length > 160) {
      errors.tagline = 'Slogan atau Tagline maksimal 160 karakter.';
    }
    return errors;
  }

  async function savePayload(payloadBody: BusinessBranding) {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/business-identity/branding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify({
          primaryLogo: payloadBody.primaryLogo,
          documentLogo: payloadBody.documentLogo,
          favicon: payloadBody.favicon,
          primaryColor: payloadBody.primaryColor.trim().toUpperCase(),
          secondaryColor: payloadBody.secondaryColor.trim().toUpperCase(),
          tagline: payloadBody.tagline.trim(),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors) setFieldErrors(payload.fieldErrors);
        throw new Error(payload.error || 'Gagal menyimpan Branding.');
      }

      const saved = payload.data as BrandingApiResponse;
      setRecord(saved);
      setForm(toFormState(saved));
      setFieldErrors({});
      setToast({
        type: 'success',
        message: payload.message || 'Branding Business berhasil diperbarui.',
      });
      await Promise.all([
        loadBusinesses(),
        loadAuditLogs(),
        loadDocumentContext(selectedDocType),
      ]);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canUpdate) {
      setToast({
        type: 'error',
        message: `Role ${userRole} tidak memiliki izin mengubah Branding.`,
      });
      return;
    }

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setToast({
        type: 'error',
        message: 'Periksa kembali format warna atau panjang tagline sebelum menyimpan.',
      });
      return;
    }

    await savePayload(form);
  }

  function handleBusinessSelect(nextBusinessId: string) {
    const matched = businesses.find((b) => b.businessId === nextBusinessId);
    if (!matched) return;
    onSelectBusiness({
      id: matched.businessId,
      tenantId: matched.tenantId,
      code: matched.businessCode,
      name: matched.commercialName || matched.businessName,
    });
  }

  const auditColumns: DataColumn<AuditLogEntry>[] = [
    {
      key: 'createdAt',
      header: 'Waktu',
      mono: true,
      widthClass: 'w-44',
      render: (row) => (
        <span className="text-slate-600 whitespace-nowrap">{formatDateTime(row.createdAt)}</span>
      ),
    },
    {
      key: 'actor',
      header: 'Pengguna & Role',
      widthClass: 'w-48',
      render: (row) => (
        <div className="space-y-0.5">
          <span className="font-semibold text-slate-900 block">{row.actorName}</span>
          <span className="text-[11px] font-mono-tabular text-slate-500">{row.actorRole}</span>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Aksi',
      widthClass: 'w-28',
      render: (row) => <StatusBadge label={row.action} tone="info" />,
    },
    {
      key: 'changedFields',
      header: 'Perubahan Branding',
      render: (row) => (
        <div className="space-y-1">
          {row.changedFields.map((ch) => (
            <div key={ch.field} className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">{ch.label}:</span>{' '}
              <span className="text-slate-400 line-through">{ch.from || '(kosong)'}</span>{' '}
              <span className="text-slate-400">&rarr;</span>{' '}
              <span className="font-medium text-[#0D5C7A]">{ch.to || '(kosong)'}</span>
            </div>
          ))}
        </div>
      ),
    },
  ];

  const paginatedAuditLogs = auditLogs.slice((auditPage - 1) * 5, auditPage * 5);

  const tabItems = [
    { id: 'assets', label: 'Aset Visual & Identitas Brand' },
    { id: 'documents', label: 'Penerapan Dokumen & Preview' },
    ...(canReadAudit
      ? [{ id: 'audit', label: 'Riwayat Audit Log', count: auditLogs.length }]
      : []),
  ];

  const activeDocMeta =
    DOCUMENT_TYPES.find((d) => d.id === selectedDocType) || DOCUMENT_TYPES[0];
  const previewPrimaryColor = isDirty
    ? effectivePrimaryColor
    : docContext?.effective.primaryColor || effectivePrimaryColor;
  const previewSecondaryColor = isDirty
    ? effectiveSecondaryColor
    : docContext?.effective.secondaryColor || effectiveSecondaryColor;
  const previewTagline = isDirty
    ? effectiveTagline
    : docContext?.effective.tagline || effectiveTagline;
  const previewDocLogoUrl = isDirty
    ? effectiveDocLogoUrl
    : resolveImageUrl(docContext?.effective.documentLogo) || effectiveDocLogoUrl;

  return (
    <div className="space-y-5">
      <Breadcrumb items={['Profil Bisnis', 'Branding']} />

      <ToastBanner
        tone={toast?.type}
        message={toast?.message ?? null}
        onClose={() => setToast(null)}
      />

      {!canUpdate && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Anda masuk dengan role <strong className="font-semibold">{userRole}</strong> (akses hanya-baca). Hubungi <strong className="font-semibold">Admin</strong> atau <strong className="font-semibold">Owner</strong> untuk mengubah aset Branding.
          </p>
        </div>
      )}

      {/* Standalone UI Foundation Tabs Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as BrandingTabId)}
          tabs={tabItems}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <StatusBadge
            label={isUsingAllDefaults ? 'Default Zyvora' : 'Branding Kustom'}
            tone={isUsingAllDefaults ? 'neutral' : 'info'}
          />
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] font-mono-tabular">
            <span
              className="w-2.5 h-2.5 rounded-xs border border-slate-300"
              style={{ backgroundColor: effectivePrimaryColor }}
            />
            <span>{effectivePrimaryColor}</span>
          </span>
        </div>
      </div>

      {/* Adaptive Top Scope Box (UI Foundation BlockGrid + FormField) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <BlockGrid cols={12}>
          <FormField
            label="Business Scope"
            htmlFor="branding-business-selector"
            className="md:col-span-7"
          >
            <SelectInput
              id="branding-business-selector"
              value={businessId}
              onChange={(e) => handleBusinessSelect(e.target.value)}
            >
              {businesses.length > 0 ? (
                businesses.map((b) => (
                  <option key={b.businessId} value={b.businessId}>
                    [{b.businessCode}] {b.businessName} —{' '}
                    {b.usingZyvoraDefaultBranding ? 'Default Zyvora' : 'Custom Brand'}
                  </option>
                ))
              ) : (
                <option value={businessId}>
                  [{record?.businessCode || 'BUS001001'}] {record?.businessName || 'Business Aktif'}
                </option>
              )}
            </SelectInput>
          </FormField>
          <FormField
            label="Business ID"
            htmlFor="branding-scope-business-id"
            className="md:col-span-5"
          >
            <TextInput
              id="branding-scope-business-id"
              value={businessId}
              readOnly
              mono
              className="bg-slate-50 text-slate-500 cursor-default select-all"
            />
          </FormField>
        </BlockGrid>
      </div>

      {activeTab !== 'assets' && (
        <div className="flex flex-wrap items-center justify-start gap-2">
          {activeTab === 'documents' && (
            <Button
              type="button"
              variant="outline"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              loading={docLoading}
              onClick={() => loadDocumentContext(selectedDocType)}
            >
              Muat Ulang Konteks
            </Button>
          )}
          {activeTab === 'audit' && canReadAudit && (
            <Button
              type="button"
              variant="outline"
              leftIcon={<History className="w-3.5 h-3.5" />}
              onClick={loadAuditLogs}
            >
              Muat Ulang
            </Button>
          )}
        </div>
      )}

      {activeTab === 'assets' && (
        <div className="bg-white border border-slate-200 rounded-xl">
          {loading ? (
            <div className="p-5 space-y-4 animate-pulse">
              <div className="h-4 w-52 bg-slate-100 rounded" />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="h-36 bg-slate-100 rounded-xl" />
                <div className="h-36 bg-slate-100 rounded-xl" />
                <div className="h-36 bg-slate-100 rounded-xl" />
              </div>
            </div>
          ) : (
            <form id="business-branding-form" onSubmit={handleSubmit} noValidate>
              <div className="p-5 space-y-6">
                <SectionDivider label="Aset Logo & Favicon (Cloudflare R2)" />

                <BlockGrid cols={3}>
                  {/* 1. Logo Utama Business */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">Logo Utama Business</span>
                      <StatusBadge
                        label={form.primaryLogo ? 'Kustom' : 'Default Zyvora'}
                        tone={form.primaryLogo ? 'info' : 'neutral'}
                      />
                    </div>
                    <div className="h-24 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-2 overflow-hidden">
                      {effectivePrimaryLogoUrl ? (
                        <img
                          src={effectivePrimaryLogoUrl}
                          alt="Preview Logo Utama Business"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <div
                            className="w-9 h-9 rounded-lg text-white flex items-center justify-center"
                            style={{ backgroundColor: effectivePrimaryColor }}
                          >
                            <Hexagon className="w-4 h-4" />
                          </div>
                          <span className="text-[11px]">Logo Default Zyvora</span>
                        </div>
                      )}
                    </div>
                    <FormField
                      label="Upload Logo Utama"
                      htmlFor="branding-primary-logo"
                      hint="PNG, JPG, WebP (maks. 5 MB) — disinkronkan dengan Informasi Umum"
                      error={fieldErrors.primaryLogo}
                    >
                      <FileUploadField
                        id="branding-primary-logo"
                        value={form.primaryLogo}
                        onChange={(file) => updateField('primaryLogo', file)}
                        accept=".png,.jpg,.jpeg,.webp"
                        allowedExtensions={['.png', '.jpg', '.jpeg', '.webp']}
                        maxSizeMb={5}
                        helper="PNG / JPG / WebP maks. 5 MB"
                        businessId={tenantId}
                        businessScopeId={businessId}
                        moduleName="Profil Bisnis"
                        entityCode={record?.businessCode || '001'}
                        category="branding-primary-logo"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.primaryLogo)}
                      />
                    </FormField>
                  </div>

                  {/* 2. Logo untuk Dokumen */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">Logo untuk Dokumen</span>
                      <StatusBadge
                        label={
                          form.documentLogo
                            ? 'Khusus Dokumen'
                            : form.primaryLogo
                            ? 'Ikut Logo Utama'
                            : 'Default Zyvora'
                        }
                        tone={form.documentLogo ? 'info' : 'neutral'}
                      />
                    </div>
                    <div className="h-24 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-2 overflow-hidden">
                      {effectiveDocLogoUrl ? (
                        <img
                          src={effectiveDocLogoUrl}
                          alt="Preview Logo Dokumen"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <ImageIcon className="w-6 h-6 text-slate-300" />
                          <span className="text-[11px]">Menggunakan Logo Default Zyvora</span>
                        </div>
                      )}
                    </div>
                    <FormField
                      label="Upload Logo Dokumen"
                      htmlFor="branding-document-logo"
                      hint="Untuk Invoice, Quotation, Sales Order & Kop Surat (PNG/JPG/WebP, maks. 5 MB)"
                      error={fieldErrors.documentLogo}
                    >
                      <FileUploadField
                        id="branding-document-logo"
                        value={form.documentLogo}
                        onChange={(file) => updateField('documentLogo', file)}
                        accept=".png,.jpg,.jpeg,.webp"
                        allowedExtensions={['.png', '.jpg', '.jpeg', '.webp']}
                        maxSizeMb={5}
                        helper="Opsional — ikuti Logo Utama jika kosong"
                        businessId={tenantId}
                        businessScopeId={businessId}
                        moduleName="Profil Bisnis"
                        entityCode={record?.businessCode || '001'}
                        category="branding-document-logo"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.documentLogo)}
                      />
                    </FormField>
                  </div>

                  {/* 3. Favicon */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">Favicon</span>
                      <StatusBadge
                        label={form.favicon ? 'Kustom' : 'Default Zyvora'}
                        tone={form.favicon ? 'info' : 'neutral'}
                      />
                    </div>
                    <div className="h-24 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-2 overflow-hidden">
                      <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 shadow-xs">
                        {effectiveFaviconUrl ? (
                          <img
                            src={effectiveFaviconUrl}
                            alt="Preview Favicon"
                            className="w-5 h-5 object-contain rounded-xs"
                          />
                        ) : (
                          <div
                            className="w-5 h-5 rounded flex items-center justify-center text-white"
                            style={{ backgroundColor: effectivePrimaryColor }}
                          >
                            <Hexagon className="w-3 h-3" />
                          </div>
                        )}
                        <span className="text-[11px] font-medium text-slate-700 max-w-[130px] truncate">
                          {record?.commercialName || record?.businessName || 'Zyvora ERP'}
                        </span>
                      </div>
                    </div>
                    <FormField
                      label="Upload Favicon"
                      htmlFor="branding-favicon"
                      hint="ICO, PNG, JPG, atau WebP (maks. 1 MB)"
                      error={fieldErrors.favicon}
                    >
                      <FileUploadField
                        id="branding-favicon"
                        value={form.favicon}
                        onChange={(file) => updateField('favicon', file)}
                        accept=".ico,.png,.jpg,.jpeg,.webp"
                        allowedExtensions={['.ico', '.png', '.jpg', '.jpeg', '.webp']}
                        maxSizeMb={1}
                        helper="ICO / PNG / WebP maks. 1 MB"
                        businessId={tenantId}
                        businessScopeId={businessId}
                        moduleName="Profil Bisnis"
                        entityCode={record?.businessCode || '001'}
                        category="branding-favicon"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.favicon)}
                      />
                    </FormField>
                  </div>
                </BlockGrid>

                <SectionDivider label="Warna Identitas & Tagline" />

                <BlockGrid cols={12}>
                  <FormField
                    label="Warna Utama Brand"
                    htmlFor="branding-primary-color"
                    hint={`Kosongkan untuk default Zyvora (${ZYVORA_DEFAULTS.primaryColor})`}
                    error={fieldErrors.primaryColor}
                    className="md:col-span-4"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Pemilih Warna Utama Brand"
                        value={effectivePrimaryColor}
                        disabled={!canUpdate}
                        onChange={(e) => updateField('primaryColor', e.target.value.toUpperCase())}
                        className="w-10 h-[38px] p-1 rounded-lg border border-slate-200 bg-white cursor-pointer disabled:cursor-not-allowed shrink-0"
                      />
                      <TextInput
                        id="branding-primary-color"
                        value={form.primaryColor}
                        onChange={(e) =>
                          updateField('primaryColor', e.target.value.toUpperCase())
                        }
                        placeholder={ZYVORA_DEFAULTS.primaryColor}
                        mono
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.primaryColor)}
                      />
                    </div>
                  </FormField>

                  <FormField
                    label="Warna Sekunder Brand"
                    htmlFor="branding-secondary-color"
                    hint={`Kosongkan untuk default Zyvora (${ZYVORA_DEFAULTS.secondaryColor})`}
                    error={fieldErrors.secondaryColor}
                    className="md:col-span-4"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Pemilih Warna Sekunder Brand"
                        value={effectiveSecondaryColor}
                        disabled={!canUpdate}
                        onChange={(e) =>
                          updateField('secondaryColor', e.target.value.toUpperCase())
                        }
                        className="w-10 h-[38px] p-1 rounded-lg border border-slate-200 bg-white cursor-pointer disabled:cursor-not-allowed shrink-0"
                      />
                      <TextInput
                        id="branding-secondary-color"
                        value={form.secondaryColor}
                        onChange={(e) =>
                          updateField('secondaryColor', e.target.value.toUpperCase())
                        }
                        placeholder={ZYVORA_DEFAULTS.secondaryColor}
                        mono
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.secondaryColor)}
                      />
                    </div>
                  </FormField>

                  <FormField
                    label="Slogan atau Tagline"
                    htmlFor="branding-tagline"
                    hint={`${form.tagline.length}/160 karakter — default: ${ZYVORA_DEFAULTS.tagline}`}
                    error={fieldErrors.tagline}
                    className="md:col-span-4"
                  >
                    <TextInput
                      id="branding-tagline"
                      value={form.tagline}
                      onChange={(e) => updateField('tagline', e.target.value)}
                      placeholder={ZYVORA_DEFAULTS.tagline}
                      disabled={!canUpdate}
                      hasError={Boolean(fieldErrors.tagline)}
                    />
                  </FormField>
                </BlockGrid>

                <SectionDivider label="Pratinjau Identitas Brand Aktif" />

                <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <div
                    className="h-2 w-full"
                    style={{
                      background: `linear-gradient(90deg, ${effectivePrimaryColor} 0%, ${effectiveSecondaryColor} 100%)`,
                    }}
                  />
                  <div className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                        {effectivePrimaryLogoUrl ? (
                          <img
                            src={effectivePrimaryLogoUrl}
                            alt="Brand Preview"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <div
                            className="w-full h-full flex items-center justify-center text-white"
                            style={{ backgroundColor: effectivePrimaryColor }}
                          >
                            <Hexagon className="w-5 h-5" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {record?.commercialName || record?.businessName || 'Zyvora Business'}
                        </p>
                        <p
                          className="text-xs font-medium truncate"
                          style={{ color: effectivePrimaryColor }}
                        >
                          {effectiveTagline}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white"
                        style={{ backgroundColor: effectivePrimaryColor }}
                      >
                        <Palette className="w-3 h-3" />
                        Utama: {effectivePrimaryColor}
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white"
                        style={{ backgroundColor: effectiveSecondaryColor }}
                      >
                        Sekunder: {effectiveSecondaryColor}
                      </span>
                    </div>
                  </div>
                </div>

                {canUpdate && (
                  <>
                    <SectionDivider label="Konfirmasi Branding" />
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <span className="text-xs text-slate-500">
                        {isDirty
                          ? 'Perubahan branding akan langsung diterapkan ke dokumen saat disimpan.'
                          : 'Pengaturan branding aktif sudah tersimpan.'}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                          onClick={handleApplyZyvoraDefault}
                          disabled={isUsingAllDefaults || saving}
                        >
                          Default Zyvora
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                          onClick={handleReset}
                          disabled={!isDirty || saving}
                        >
                          Reset
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          leftIcon={<Save className="w-3.5 h-3.5" />}
                          loading={saving}
                          disabled={!isDirty}
                        >
                          Simpan Branding
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </form>
          )}
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {DOCUMENT_TYPES.map((doc) => {
                const selected = selectedDocType === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setSelectedDocType(doc.id);
                      loadDocumentContext(doc.id);
                    }}
                    className={`text-left p-3 rounded-xl border transition-colors ${
                      selected
                        ? 'bg-[#EFF8FC] border-[#0D5C7A] text-slate-900'
                        : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0D5C7A]">{doc.label}</span>
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          selected ? 'text-[#0D5C7A]' : 'text-emerald-600'
                        }`}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      {doc.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {isDirty && (
              <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Pratinjau di bawah menampilkan perubahan draf terbaru Anda. Klik <strong className="font-semibold">Simpan Branding</strong> pada tab pertama agar diterapkan permanen ke seluruh dokumen.
              </div>
            )}

            {/* Simulated Branded Business Document Sheet */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
              <div
                className="h-2.5 w-full"
                style={{
                  background: `linear-gradient(90deg, ${previewPrimaryColor} 0%, ${previewSecondaryColor} 100%)`,
                }}
              />

              <div className="p-6 space-y-6">
                {/* Document Header */}
                <div className="flex flex-wrap items-start justify-between gap-6 pb-5 border-b border-slate-200">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                      {previewDocLogoUrl ? (
                        <img
                          src={previewDocLogoUrl}
                          alt="Logo Dokumen"
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center text-white"
                          style={{ backgroundColor: previewPrimaryColor }}
                        >
                          <Hexagon className="w-7 h-7" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-base font-bold text-slate-900">
                        {record?.businessName || docContext?.businessName}
                      </h3>
                      <p
                        className="text-xs font-semibold"
                        style={{ color: previewPrimaryColor }}
                      >
                        {previewTagline}
                      </p>
                      <p className="text-[11px] text-slate-500 max-w-md leading-relaxed">
                        {formatFullAddress(record?.headquartersAddress || docContext?.documentHeader?.address) ||
                          'Alamat Kantor Pusat'}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        {(record?.contactEmail || docContext?.documentHeader?.contactEmail) && (
                          <span>
                            {record?.contactEmail || docContext?.documentHeader?.contactEmail}
                          </span>
                        )}
                        {(record?.contactPhone || docContext?.documentHeader?.contactPhone) && (
                          <span className="font-mono-tabular">
                            {record?.contactPhone || docContext?.documentHeader?.contactPhone}
                          </span>
                        )}
                        {(record?.website || docContext?.documentHeader?.website) && (
                          <span className="inline-flex items-center gap-1">
                            <Globe className="w-3 h-3" />
                            {record?.website || docContext?.documentHeader?.website}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right space-y-1.5">
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold text-white"
                      style={{ backgroundColor: previewPrimaryColor }}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      {activeDocMeta.title}
                    </span>
                    <p className="text-xs font-mono-tabular font-semibold text-slate-800">
                      No: {activeDocMeta.codePrefix}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tanggal: 25 November 2026
                    </p>
                    {record?.taxInfo?.npwp && (
                      <p className="text-[11px] font-mono-tabular text-slate-600">
                        NPWP: {record.taxInfo.npwp} {record.taxInfo.isPkp ? '• PKP' : ''}
                      </p>
                    )}
                  </div>
                </div>

                {/* Sample Document Body */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div
                    className="grid grid-cols-12 px-4 py-2 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: previewSecondaryColor }}
                  >
                    <span className="col-span-6">Deskripsi Item / Layanan</span>
                    <span className="col-span-2 text-right">Qty</span>
                    <span className="col-span-4 text-right">Subtotal</span>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="grid grid-cols-12 px-4 py-2.5 text-slate-700">
                      <span className="col-span-6 font-medium text-slate-900">
                        Paket Layanan Utama — {record?.commercialName || 'Zyvora Enterprise'}
                      </span>
                      <span className="col-span-2 text-right font-mono-tabular">1</span>
                      <span className="col-span-4 text-right font-mono-tabular font-semibold">
                        Rp 25.000.000
                      </span>
                    </div>
                    <div className="grid grid-cols-12 px-4 py-2.5 bg-slate-50/70">
                      <span className="col-span-8 text-right font-semibold text-slate-600">
                        Total Estimasi
                      </span>
                      <span
                        className="col-span-4 text-right font-mono-tabular font-bold"
                        style={{ color: previewPrimaryColor }}
                      >
                        Rp 25.000.000
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                  <span>
                    Sumber aset:{' '}
                    <strong className="text-slate-700">
                      {previewDocLogoUrl ? 'Logo Dokumen Terpasang (R2)' : 'Identitas Default Zyvora'}
                    </strong>
                  </span>
                  <span className="font-mono-tabular">
                    Endpoint: /api/business-identity/branding/document-context?docType=
                    {selectedDocType}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'audit' && canReadAudit && (
        <DataTable
          data={paginatedAuditLogs}
          columns={auditColumns}
          rowKey={(row) => row.id}
          loading={auditLoading}
          page={auditPage}
          pageSize={5}
          totalItems={auditLogs.length}
          onPageChange={setAuditPage}
          emptyTitle="Belum ada riwayat perubahan Branding"
          emptyDescription="Setiap pembaruan logo, favicon, warna brand, maupun tagline akan tercatat otomatis di sini."
        />
      )}
    </div>
  );
}
