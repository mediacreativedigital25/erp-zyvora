import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Button,
  CodeBadge,
  DataTable,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { FileUploadField } from '../business-management/legal/FileUploadField';
import { createApiClient } from '../../lib/api';
import type {
  DomainDnsVerificationResult,
  FileAttachment,
  PlatformPackageRecord,
  PlatformSettingsRecord,
  PlatformTenantRecord,
  PlatformTenantStatus,
  UserRole,
} from '../../types/erp';

const DEFAULT_TENANT_ID = '11111111-1111-4111-8111-111111111111';

interface PlatformTenantsPageProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  onTenantUpdated?: () => void;
}

interface TenantFormState {
  tenantCode: string;
  tenantName: string;
  packageCode: string;
  status: PlatformTenantStatus;
  ownerEmail: string;
  customDomain: string;
  maxUsers: number;
  notes: string;
}

interface DomainConfigState {
  customDomain: string;
  domainBrandingName: string;
  domainBrandingTagline: string;
  domainLogoUrl: string;
  logoFile: FileAttachment | null;
}

const EMPTY_FORM: TenantFormState = {
  tenantCode: '',
  tenantName: '',
  packageCode: 'STARTER',
  status: 'ACTIVE',
  ownerEmail: '',
  customDomain: '',
  maxUsers: 10,
  notes: '',
};

const EMPTY_DOMAIN_FORM: DomainConfigState = {
  customDomain: '',
  domainBrandingName: '',
  domainBrandingTagline: '',
  domainLogoUrl: '',
  logoFile: null,
};

export function PlatformTenantsPage({
  tenantId,
  businessId,
  userRole,
  onTenantUpdated,
}: PlatformTenantsPageProps) {
  const isSuperAdmin = userRole === 'SUPER_ADMIN';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifyingDns, setVerifyingDns] = useState(false);
  const [tenants, setTenants] = useState<PlatformTenantRecord[]>([]);
  const [packages, setPackages] = useState<PlatformPackageRecord[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettingsRecord | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | PlatformTenantStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<PlatformTenantRecord | null>(null);
  const [form, setForm] = useState<TenantFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const [domainTarget, setDomainTarget] = useState<PlatformTenantRecord | null>(null);
  const [domainForm, setDomainForm] = useState<DomainConfigState>(EMPTY_DOMAIN_FORM);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [dnsResult, setDnsResult] = useState<DomainDnsVerificationResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PlatformTenantRecord | null>(null);
  const [resetTarget, setResetTarget] = useState<PlatformTenantRecord | null>(null);

  const loadData = useCallback(async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const [tRes, pRes, sRes] = await Promise.all([
        api.get<{ data: PlatformTenantRecord[] }>('/api/platform/tenants'),
        api.get<{ data: PlatformPackageRecord[] }>('/api/platform/packages'),
        api.get<{ data: PlatformSettingsRecord }>('/api/platform/settings'),
      ]);
      setTenants(Array.isArray(tRes?.data) ? tRes.data : []);
      setPackages(Array.isArray(pRes?.data) ? pRes.data : []);
      setPlatformSettings(sRes?.data ?? null);
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal memuat daftar tenant.',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, isSuperAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    return {
      total: tenants.length,
      active: tenants.filter((t) => t.status === 'ACTIVE').length,
      trial: tenants.filter((t) => t.status === 'TRIAL').length,
      suspended: tenants.filter((t) => t.status === 'SUSPENDED').length,
    };
  }, [tenants]);

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.tenantCode.toLowerCase().includes(q) ||
        t.tenantName.toLowerCase().includes(q) ||
        t.ownerEmail.toLowerCase().includes(q) ||
        t.customDomain.toLowerCase().includes(q) ||
        t.packageCode.toLowerCase().includes(q)
      );
    });
  }, [tenants, statusFilter, searchQuery]);

  const pagedTenants = useMemo(() => {
    const start = (page - 1) * 10;
    return filteredTenants.slice(start, start + 10);
  }, [filteredTenants, page]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, searchQuery]);

  const cnameTarget = useMemo(() => {
    if (platformSettings?.cloudflareCnameTarget) return platformSettings.cloudflareCnameTarget;
    if (platformSettings?.primaryDomain) return platformSettings.primaryDomain;
    if (typeof window !== 'undefined') return window.location.hostname;
    return 'app.zyvora.id';
  }, [platformSettings]);

  function openCreateModal() {
    setEditingTenant(null);
    const defaultPkg = packages[0]?.code || 'STARTER';
    const maxUsers = packages.find((p) => p.code === defaultPkg)?.maxUsers ?? 10;
    setForm({
      ...EMPTY_FORM,
      packageCode: defaultPkg,
      maxUsers,
    });
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(t: PlatformTenantRecord) {
    setEditingTenant(t);
    setForm({
      tenantCode: t.tenantCode,
      tenantName: t.tenantName,
      packageCode: t.packageCode || t.tier,
      status: t.status,
      ownerEmail: t.ownerEmail || '',
      customDomain: t.customDomain || '',
      maxUsers: t.maxUsers || 25,
      notes: t.notes || '',
    });
    setFormError(null);
    setModalOpen(true);
  }

  function openDomainModal(t: PlatformTenantRecord) {
    setDomainTarget(t);
    setDomainForm({
      customDomain: t.customDomain || '',
      domainBrandingName: t.domainBrandingName || '',
      domainBrandingTagline: t.domainBrandingTagline || '',
      domainLogoUrl: t.domainLogoUrl || '',
      logoFile: t.domainLogoUrl?.startsWith('/api/files/view?')
        ? {
            fileName: 'domain-logo',
            fileSize: 0,
            mimeType: 'image/webp',
            uploadedAt: t.updatedAt,
            storageProvider: 'LOCAL',
            viewUrl: t.domainLogoUrl,
          }
        : null,
    });
    setDomainError(null);
    setDnsResult(null);
    setCopiedKey(null);
  }

  async function handleCopyText(key: string, value: string) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!editingTenant && form.tenantCode.trim().length < 2) {
      setFormError('Kode tenant minimal 2 karakter.');
      return;
    }
    if (form.tenantName.trim().length < 2) {
      setFormError('Nama tenant minimal 2 karakter.');
      return;
    }

    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      if (editingTenant) {
        await api.put(`/api/platform/tenants/${editingTenant.id}`, {
          tenantName: form.tenantName.trim(),
          packageCode: form.packageCode,
          status: form.status,
          ownerEmail: form.ownerEmail.trim(),
          customDomain: form.customDomain.trim().toLowerCase(),
          maxUsers: Number(form.maxUsers) || 10,
          notes: form.notes.trim(),
        });
        setToast({
          tone: 'success',
          message: `Tenant ${form.tenantName} berhasil diperbarui.`,
        });
      } else {
        await api.post('/api/platform/tenants', {
          tenantCode: form.tenantCode.trim().toUpperCase(),
          tenantName: form.tenantName.trim(),
          packageCode: form.packageCode,
          status: form.status,
          ownerEmail: form.ownerEmail.trim(),
          customDomain: form.customDomain.trim().toLowerCase(),
          maxUsers: Number(form.maxUsers) || 10,
          notes: form.notes.trim(),
        });
        setToast({
          tone: 'success',
          message: `Tenant ${form.tenantName} berhasil dibuat.`,
        });
      }
      setModalOpen(false);
      await loadData();
      onTenantUpdated?.();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan tenant.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDomainConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!domainTarget) return;
    setDomainError(null);
    setSaving(true);

    try {
      const api = createApiClient(tenantId, businessId);
      const nextLogoUrl = domainForm.logoFile?.viewUrl || domainForm.domainLogoUrl.trim();
      const res = await api.put<{ data: PlatformTenantRecord }>(
        `/api/platform/tenants/${domainTarget.id}`,
        {
          customDomain: domainForm.customDomain.trim().toLowerCase(),
          domainBrandingName: domainForm.domainBrandingName.trim(),
          domainBrandingTagline: domainForm.domainBrandingTagline.trim(),
          domainLogoUrl: nextLogoUrl,
        }
      );
      if (res?.data) {
        setDomainTarget(res.data);
      }
      setToast({
        tone: 'success',
        message: `Konfigurasi domain untuk ${domainTarget.tenantName} berhasil disimpan.`,
      });
      await loadData();
      onTenantUpdated?.();
    } catch (err: any) {
      setDomainError(err?.message || 'Gagal menyimpan konfigurasi domain.');
    } finally {
      setSaving(false);
    }
  }

  async function handleVerifyDns() {
    if (!domainTarget) return;
    setDomainError(null);
    setVerifyingDns(true);

    try {
      const api = createApiClient(tenantId, businessId);
      const res = await api.post<{
        data: PlatformTenantRecord;
        verification: DomainDnsVerificationResult;
      }>(`/api/platform/tenants/${domainTarget.id}/verify-domain`, {});

      if (res?.data) {
        setDomainTarget(res.data);
      }
      if (res?.verification) {
        setDnsResult(res.verification);
        setToast({
          tone: res.verification.verified ? 'success' : 'error',
          message: res.verification.message,
        });
      }
      await loadData();
      onTenantUpdated?.();
    } catch (err: any) {
      setDomainError(err?.message || 'Gagal memverifikasi DNS custom domain.');
    } finally {
      setVerifyingDns(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.del(`/api/platform/tenants/${deleteTarget.id}`);
      setToast({
        tone: 'success',
        message: `Tenant ${deleteTarget.tenantName} berhasil dihapus.`,
      });
      setDeleteTarget(null);
      await loadData();
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal menghapus tenant.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetTransactions() {
    if (!resetTarget) return;
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.post(`/api/platform/tenants/${resetTarget.id}/reset-transactions`, {});
      setToast({
        tone: 'success',
        message: `Data transaksi untuk tenant ${resetTarget.tenantName} berhasil direset.`,
      });
      setResetTarget(null);
      await loadData();
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal mereset data transaksi tenant.',
      });
    } finally {
      setSaving(false);
    }
  }

  const columns: DataColumn<PlatformTenantRecord>[] = [
    {
      key: 'tenant',
      header: 'Tenant',
      render: (row) => (
        <div className="min-w-[190px]">
          <div className="flex items-center gap-2">
            <CodeBadge code={row.tenantCode} />
            <span className="font-semibold text-slate-900">{row.tenantName}</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">{row.ownerEmail || '-'}</p>
        </div>
      ),
    },
    {
      key: 'customDomain',
      header: 'Custom Domain',
      render: (row) =>
        row.customDomain ? (
          <div className="min-w-[170px] space-y-1">
            <span className="font-mono-tabular text-xs font-medium text-slate-800 block">
              {row.customDomain}
            </span>
            {row.domainStatus === 'VERIFIED' ? (
              <StatusBadge label="DNS Terverifikasi" tone="success" />
            ) : (
              <StatusBadge label="Menunggu DNS" tone="warning" />
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Belum diatur</span>
        ),
    },
    {
      key: 'package',
      header: 'Paket',
      render: (row) => <CodeBadge code={row.packageCode} />,
    },
    {
      key: 'businesses',
      header: 'Bisnis',
      align: 'center',
      mono: true,
      render: (row) => <span className="font-mono-tabular font-semibold">{row.businessCount}</span>,
    },
    {
      key: 'users',
      header: 'Pengguna',
      mono: true,
      render: (row) => (
        <span className="font-mono-tabular text-slate-700">
          {row.userCount} / {row.maxUsers}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) =>
        row.status === 'ACTIVE' ? (
          <StatusBadge label="Aktif" tone="success" />
        ) : row.status === 'TRIAL' ? (
          <StatusBadge label="Trial" tone="warning" />
        ) : (
          <StatusBadge label="Ditangguhkan" tone="danger" />
        ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => {
        const isPrimary = row.id === DEFAULT_TENANT_ID;
        const cannotDelete = isPrimary || row.businessCount > 0 || row.userCount > 0;
        return (
          <div className="inline-flex items-center justify-end gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openDomainModal(row)}
              leftIcon={<Globe className="w-3.5 h-3.5" />}
            >
              Domain
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openEditModal(row)}
              leftIcon={<Edit3 className="w-3.5 h-3.5" />}
            >
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setResetTarget(row)}
              title="Reset Data Transaksi Tenant"
              className="text-amber-600 hover:text-amber-700 hover:border-amber-200"
              aria-label={`Reset transaksi ${row.tenantName}`}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Reset
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={cannotDelete}
              title={
                isPrimary
                  ? 'Tenant utama platform tidak dapat dihapus'
                  : cannotDelete
                  ? 'Tenant dengan bisnis/pengguna aktif tidak dapat dihapus'
                  : 'Hapus Tenant'
              }
              onClick={() => setDeleteTarget(row)}
              className="text-rose-600 hover:text-rose-700 hover:border-rose-200"
              aria-label={`Hapus ${row.tenantName}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        );
      },
    },
  ];

  if (!isSuperAdmin) {
    return (
      <div className="space-y-5">
        <PageHeader
          breadcrumbs={['Platform', 'Manajemen Tenant']}
          title="Manajemen Tenant"
          subtitle="Kelola organisasi tenant, paket langganan, dan custom domain."
        />
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">Khusus Super Admin</p>
          <p className="text-xs text-slate-500 mt-1">
            Menu Manajemen Tenant hanya dapat diakses oleh role{' '}
            <span className="font-mono-tabular font-semibold">SUPER_ADMIN</span>.
          </p>
        </div>
      </div>
    );
  }

  if (domainTarget) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto pb-12">
        <PageHeader
          breadcrumbs={['Platform', 'Manajemen Tenant', `Domain & Cloudflare (${domainTarget.tenantName})`]}
          title={`Konfigurasi Domain & Cloudflare — ${domainTarget.tenantName}`}
          actions={
            <Button
              variant="outline"
              size="sm"
              disabled={saving || verifyingDns}
              onClick={() => setDomainTarget(null)}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Kembali ke Manajemen Tenant
            </Button>
          }
        />

        <ToastBanner
          message={toast?.message ?? null}
          tone={toast?.tone ?? 'success'}
          onClose={() => setToast(null)}
        />

        <form onSubmit={handleSaveDomainConfig} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 shadow-sm">
          {domainError && <ToastBanner message={domainError} tone="error" />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <FormField
              label="Custom Domain Tenant"
              hint="Gunakan domain/subdomain tanpa https:// (contoh: erp.perusahaan.com)"
            >
              <TextInput
                value={domainForm.customDomain}
                onChange={(e) =>
                  setDomainForm((f) => ({ ...f, customDomain: e.target.value }))
                }
                placeholder="erp.perusahaan.com"
                mono
              />
            </FormField>

            <FormField label="Status Verifikasi Domain">
              <div className="h-[38px] px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between">
                {domainTarget.customDomain ? (
                  domainTarget.domainStatus === 'VERIFIED' ? (
                    <StatusBadge label="DNS Terverifikasi" tone="success" />
                  ) : (
                    <StatusBadge label="Menunggu DNS" tone="warning" />
                  )
                ) : (
                  <StatusBadge label="Belum Diatur" tone="neutral" />
                )}
                {domainTarget.domainVerifiedAt && (
                  <span className="text-[11px] text-slate-500">
                    {new Date(domainTarget.domainVerifiedAt).toLocaleDateString('id-ID')}
                  </span>
                )}
              </div>
            </FormField>
          </div>

          {domainTarget.customDomain && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#0D5C7A]" />
                  <span className="text-xs font-bold text-slate-900">
                    Panduan Konfigurasi DNS Cloudflare
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 font-mono">SSL/TLS: Full (Strict)</span>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs">
                <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">
                      1. Record CNAME (Arahkan trafik domain ke server)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText('cname', cnameTarget)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D5C7A] hover:underline"
                    >
                      {copiedKey === 'cname' ? (
                        <>
                          <Check className="w-3 h-3" /> Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Salin Target
                        </>
                      )}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular text-slate-600 bg-slate-50 p-2.5 rounded-md">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Type</span>
                      <span className="font-semibold text-slate-800">CNAME</span>
                    </div>
                    <div className="truncate">
                      <span className="text-slate-400 block text-[10px]">Name</span>
                      <span className="font-semibold text-slate-800">{domainTarget.customDomain}</span>
                    </div>
                    <div className="truncate">
                      <span className="text-slate-400 block text-[10px]">Target</span>
                      <span className="font-semibold text-slate-800">{cnameTarget}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">
                      2. Record TXT (Verifikasi kepemilikan domain)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText('txt', domainTarget.domainVerificationToken)
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D5C7A] hover:underline"
                    >
                      {copiedKey === 'txt' ? (
                        <>
                          <Check className="w-3 h-3" /> Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Salin Token
                        </>
                      )}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular text-slate-600 bg-slate-50 p-2.5 rounded-md">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Type</span>
                      <span className="font-semibold text-slate-800">TXT</span>
                    </div>
                    <div className="truncate">
                      <span className="text-slate-400 block text-[10px]">Name</span>
                      <span className="font-semibold text-slate-800">
                        _zyvora-verify.{domainTarget.customDomain}
                      </span>
                    </div>
                      <div className="truncate">
                        <span className="text-slate-400 block text-[10px]">Content</span>
                        <span className="font-semibold text-slate-800">
                          {domainTarget.domainVerificationToken || '-'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-amber-900">
                        3. Jika Origin memakai Cloud Run / AI Studio (*.run.app) dan muncul Error 404 Google
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            'worker',
                            `export default {\n  async fetch(request) {\n    const url = new URL(request.url);\n    const originHost = "${cnameTarget}";\n    const targetUrl = new URL(url.pathname + url.search, "https://" + originHost);\n    const headers = new Headers(request.headers);\n    headers.set("Host", originHost);\n    headers.set("X-Zyvora-Host", url.host);\n    headers.set("X-Original-Host", url.host);\n    return fetch(new Request(targetUrl, {\n      method: request.method,\n      headers,\n      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,\n      redirect: "manual",\n    }));\n  },\n};`
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D5C7A] hover:underline"
                      >
                        {copiedKey === 'worker' ? (
                          <>
                            <Check className="w-3 h-3" /> Script Worker Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Salin Script Cloudflare Worker
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      Google Cloud Run menolak header <span className="font-mono font-semibold">Host: {domainTarget.customDomain}</span> kecuali sudah dipasang Domain Mapping atau diteruskan lewat <strong>Cloudflare Worker</strong> (seperti rute Worker pada domain lain Anda). Pastikan aplikasi sudah di-<strong>Deploy / Publish</strong> agar memiliki URL publik, lalu arahkan Worker Route <span className="font-mono font-semibold">{domainTarget.customDomain}/*</span> dengan script di atas.
                    </p>
                  </div>
                </div>

                {dnsResult && (
                  <div
                    className={`rounded-lg border p-3.5 text-xs space-y-1.5 ${
                      dnsResult.verified
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{dnsResult.message}</span>
                    </div>
                    <div className="text-[11px] font-mono-tabular opacity-90 space-y-0.5">
                      <p>CNAME: {dnsResult.records.cname.join(', ') || '-'}</p>
                      <p>IPv4: {dnsResult.records.ipv4.join(', ') || '-'}</p>
                      <p>TXT: {dnsResult.records.txt.join(', ') || '-'}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

          <div className="space-y-4 pt-2 border-t border-slate-200">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Branding Portal Khusus Domain (Opsional)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="Nama Portal / Aplikasi"
                hint="Ditampilkan pada header & halaman login domain ini."
              >
                <TextInput
                  value={domainForm.domainBrandingName}
                  onChange={(e) =>
                    setDomainForm((f) => ({ ...f, domainBrandingName: e.target.value }))
                  }
                  placeholder={domainTarget.tenantName}
                />
              </FormField>

              <FormField label="Tagline Portal" hint="Slogan singkat di halaman login.">
                <TextInput
                  value={domainForm.domainBrandingTagline}
                  onChange={(e) =>
                    setDomainForm((f) => ({ ...f, domainBrandingTagline: e.target.value }))
                  }
                  placeholder="Grow Smarter. Operate Better."
                />
              </FormField>

              <FormField
                label="Upload Logo Khusus Domain"
                htmlFor="tenant-domain-logo"
                className="sm:col-span-2"
              >
                <FileUploadField
                  id="tenant-domain-logo"
                  value={domainForm.logoFile}
                  onChange={(file) =>
                    setDomainForm((f) => ({
                      ...f,
                      logoFile: file,
                      domainLogoUrl: file ? file.viewUrl || '' : '',
                    }))
                  }
                  accept=".png,.jpg,.jpeg,.webp"
                  allowedExtensions={['.png', '.jpg', '.jpeg', '.webp']}
                  maxSizeMb={5}
                  helper="PNG / JPG / WebP maks. 5 MB (tampil di halaman login domain ini)"
                  businessId={domainTarget.id}
                  businessScopeId={businessId}
                  moduleName="Platform"
                  entityCode={domainTarget.tenantCode}
                  category="domain_logo"
                />
              </FormField>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-6 border-t border-slate-200">
            <Button
              type="button"
              variant="outline"
              disabled={saving || verifyingDns}
              onClick={() => setDomainTarget(null)}
            >
              Kembali
            </Button>
            {domainTarget.customDomain && (
              <Button
                type="button"
                variant="outline"
                loading={verifyingDns}
                disabled={saving}
                onClick={() => void handleVerifyDns()}
                leftIcon={<ShieldCheck className="w-4 h-4" />}
              >
                Verifikasi DNS
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={verifyingDns}
            >
              Simpan Pengaturan Domain
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Platform', 'Manajemen Tenant']}
        title="Manajemen Tenant"
        subtitle="Kelola tenant perusahaan, custom domain Cloudflare, paket langganan aktif, dan kuota pengguna."
      />

      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'success'}
        onClose={() => setToast(null)}
      />

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <Tabs
          activeTab={statusFilter}
          onChange={(val) => setStatusFilter(val as 'ALL' | PlatformTenantStatus)}
          tabs={[
            { id: 'ALL', label: 'Semua', count: metrics.total },
            { id: 'ACTIVE', label: 'Aktif', count: metrics.active },
            { id: 'TRIAL', label: 'Trial', count: metrics.trial },
            { id: 'SUSPENDED', label: 'Ditangguhkan', count: metrics.suspended },
          ]}
        />

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <TextInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode, nama, domain..."
            className="pl-8"
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <Button
          variant="primary"
          onClick={openCreateModal}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          Tambah Tenant
        </Button>
        <Button
          variant="outline"
          loading={loading}
          onClick={() => void loadData()}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Table */}
      <DataTable
        data={pagedTenants}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        page={page}
        pageSize={10}
        totalItems={filteredTenants.length}
        onPageChange={setPage}
        emptyTitle="Tidak ada tenant ditemukan"
        emptyDescription="Tambahkan tenant baru atau sesuaikan kata kunci pencarian."
        emptyActionLabel="Tambah Tenant"
        onEmptyAction={openCreateModal}
      />

      {/* Create / Edit Tenant Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingTenant ? `Edit Tenant — ${editingTenant.tenantCode}` : 'Tambah Tenant Baru'}
        subtitle="Tenant disimpan langsung ke tabel public.tenants pada database Supabase."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" form="tenant-form" variant="primary" size="sm" loading={saving}>
              {editingTenant ? 'Simpan Perubahan' : 'Buat Tenant'}
            </Button>
          </>
        }
      >
        <form id="tenant-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && <ToastBanner message={formError} tone="error" />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Kode Tenant" required hint="Contoh: TEN002, CORP_ABC">
              <TextInput
                value={form.tenantCode}
                disabled={Boolean(editingTenant)}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    tenantCode: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                  }))
                }
                placeholder="TEN002"
                mono
                required
              />
            </FormField>

            <FormField label="Nama Tenant / Grup Usaha" required>
              <TextInput
                value={form.tenantName}
                onChange={(e) => setForm((f) => ({ ...f, tenantName: e.target.value }))}
                placeholder="PT Nusantara Digital"
                required
              />
            </FormField>

            <FormField label="Paket Langganan" required>
              <SelectInput
                value={form.packageCode}
                onChange={(e) => {
                  const nextPkg = e.target.value;
                  const pkgObj = packages.find((p) => p.code === nextPkg);
                  setForm((f) => ({
                    ...f,
                    packageCode: nextPkg,
                    maxUsers: pkgObj ? pkgObj.maxUsers : f.maxUsers,
                  }));
                }}
              >
                {packages.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Status Tenant" required>
              <SelectInput
                value={form.status}
                disabled={editingTenant?.id === DEFAULT_TENANT_ID}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as PlatformTenantStatus }))
                }
              >
                <option value="ACTIVE">ACTIVE (Aktif)</option>
                <option value="TRIAL">TRIAL (Masa Uji Coba)</option>
                <option value="SUSPENDED">SUSPENDED (Ditangguhkan)</option>
              </SelectInput>
            </FormField>

            <FormField label="Email Penanggung Jawab">
              <TextInput
                type="email"
                value={form.ownerEmail}
                onChange={(e) => setForm((f) => ({ ...f, ownerEmail: e.target.value }))}
                placeholder="owner@perusahaan.co.id"
              />
            </FormField>

            <FormField
              label="Custom Domain"
              hint="Opsional, isi tanpa https:// (mis. erp.perusahaan.com)"
            >
              <TextInput
                value={form.customDomain}
                onChange={(e) => setForm((f) => ({ ...f, customDomain: e.target.value }))}
                placeholder="erp.perusahaan.com"
                mono
              />
            </FormField>

            <FormField label="Maksimal Pengguna" required>
              <TextInput
                type="number"
                min={1}
                value={form.maxUsers}
                onChange={(e) =>
                  setForm((f) => ({ ...f, maxUsers: Math.max(1, Number(e.target.value) || 1) }))
                }
                mono
                required
              />
            </FormField>

            <FormField label="Catatan" className="sm:col-span-2">
              <TextareaInput
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Catatan kontrak atau konfigurasi khusus tenant..."
              />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !saving && setDeleteTarget(null)}
        title="Hapus Tenant"
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button variant="danger" size="sm" loading={saving} onClick={handleDelete}>
              Hapus Tenant
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-3 text-xs text-slate-600">
          <Building2 className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Apakah Anda yakin ingin menghapus tenant{' '}
            <span className="font-semibold text-slate-900">{deleteTarget?.tenantName}</span> (
            <span className="font-mono-tabular">{deleteTarget?.tenantCode}</span>)?
          </p>
        </div>
      </Modal>

      {/* Reset Transactions Confirmation Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => !saving && setResetTarget(null)}
        title="Reset Data Transaksi Tenant"
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setResetTarget(null)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={saving}
              onClick={handleResetTransactions}
            >
              Ya, Reset Transaksi
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-3 text-xs text-slate-600">
          <RotateCcw className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1.5 leading-relaxed">
            <p>
              Apakah Anda yakin ingin mereset seluruh data transaksi untuk tenant{' '}
              <span className="font-semibold text-slate-900">{resetTarget?.tenantName}</span> (
              <span className="font-mono-tabular">{resetTarget?.tenantCode}</span>)?
            </p>
            <p className="text-amber-700 font-medium">
              Tindakan ini akan menghapus seluruh data penjualan, pembelian, keuangan, jurnal akuntansi, dan stok mutasi. Data master (produk, pelanggan, supplier, gudang, karyawan) akan tetap aman.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}

