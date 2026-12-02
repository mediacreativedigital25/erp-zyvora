import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  History,
  Image as ImageIcon,
  Lock,
  MapPin,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  BlockGrid,
  Breadcrumb,
  Button,
  CodeBadge,
  DataTable,
  FormField,
  SectionDivider,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { FileUploadField } from './legal/FileUploadField';
import { INDONESIA_REGIONS, NEGARA_OPTIONS } from './legal/legalOptions';
import {
  BUSINESS_CATEGORY_OPTIONS,
  BUSINESS_STATUS_LABELS,
  BUSINESS_TYPE_OPTIONS,
} from './businessOptions';
import { createApiClient } from '../../lib/api';
import { hasMenuCrudPermission } from '../../lib/permissions';
import type {
  AuditLogEntry,
  BusinessIdentity,
  BusinessPermission,
  BusinessStatus,
  BusinessType,
  FileAttachment,
  HeadquartersAddress,
  UserRole,
} from '../../types/erp';

type InfoTabId = 'identity' | 'address' | 'audit';

interface FormState {
  businessName: string;
  commercialName: string;
  businessCode: string;
  businessType: BusinessType;
  businessCategory: string;
  description: string;
  establishedDate: string;
  businessStatus: BusinessStatus;
  logo: FileAttachment | null;
  headquartersAddress: HeadquartersAddress;
  primaryContact: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
}

const EMPTY_ADDRESS: HeadquartersAddress = {
  negara: 'ID',
  provinsi: '',
  kabupatenKota: '',
  kecamatan: '',
  kelurahanDesa: '',
  kodePos: '',
  alamatLengkap: '',
  koordinatPeta: '',
};

function toFormState(data: BusinessIdentity): FormState {
  const addr = data.headquartersAddress || EMPTY_ADDRESS;
  return {
    businessName: data.businessName || '',
    commercialName: data.commercialName || data.displayName || '',
    businessCode: data.businessCode || '',
    businessType: data.businessType || 'COMPANY',
    businessCategory: data.businessCategory || 'EVENT_WEDDING',
    description: data.description || '',
    establishedDate: data.establishedDate || '',
    businessStatus: data.businessStatus || 'ACTIVE',
    logo: data.logo || null,
    headquartersAddress: {
      negara: addr.negara || 'ID',
      provinsi: addr.provinsi || '',
      kabupatenKota: addr.kabupatenKota || '',
      kecamatan: addr.kecamatan || '',
      kelurahanDesa: addr.kelurahanDesa || '',
      kodePos: addr.kodePos || '',
      alamatLengkap: addr.alamatLengkap || '',
      koordinatPeta: addr.koordinatPeta || '',
    },
    primaryContact: data.primaryContact || '',
    contactEmail: data.contactEmail || '',
    contactPhone: data.contactPhone || '',
    website: data.website || '',
  };
}

export function BusinessIdentityPage({
  tenantId,
  businessId,
  userRole,
  permissions,
  onBusinessUpdated,
}: {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: BusinessPermission[];
  onBusinessUpdated: (updated: { id: string; tenantId: string; code: string; name: string }) => void;
}) {
  const api = useMemo(() => createApiClient(tenantId, businessId), [tenantId, businessId]);

  const canUpdate = hasMenuCrudPermission(permissions, userRole, 'bm-pb-profile', 'update');
  const canManageCode = canUpdate && permissions.includes('business_profile:manage_code');
  const canManageStatus = canUpdate && permissions.includes('business_profile:manage_status');
  const canReadAudit = permissions.includes('audit_log:read');

  const [activeTab, setActiveTab] = useState<InfoTabId>('identity');
  const [record, setRecord] = useState<BusinessIdentity | null>(null);
  const [form, setForm] = useState<FormState>({
    businessName: '',
    commercialName: '',
    businessCode: '',
    businessType: 'COMPANY',
    businessCategory: 'EVENT_WEDDING',
    description: '',
    establishedDate: '',
    businessStatus: 'ACTIVE',
    logo: null,
    headquartersAddress: { ...EMPTY_ADDRESS },
    primaryContact: '',
    contactEmail: '',
    contactPhone: '',
    website: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'tenant' | 'business' | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditPage, setAuditPage] = useState(1);

  useEffect(() => {
    if (!canReadAudit && activeTab === 'audit') {
      setActiveTab('identity');
    }
  }, [canReadAudit, activeTab]);

  const loadAuditLogs = useCallback(async () => {
    if (!canReadAudit) {
      setAuditLogs([]);
      return;
    }
    setAuditLoading(true);
    try {
      const res = await api.get<{ data: AuditLogEntry[] }>(
        '/api/business-identity/audit-logs?entityType=BUSINESS_GENERAL_INFO'
      );
      setAuditLogs(res.data || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  }, [api, canReadAudit]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get<{ data: BusinessIdentity }>('/api/business-identity')
      .then((res) => {
        if (!active) return;
        setRecord(res.data);
        setForm(toFormState(res.data));
      })
      .catch((err: Error) => {
        if (!active) return;
        setToast({ type: 'error', message: err.message || 'Gagal memuat Informasi Umum.' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const isDirty = useMemo(() => {
    if (!record) return false;
    const initial = toFormState(record);
    return JSON.stringify(form) !== JSON.stringify(initial);
  }, [form, record]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function updateAddressField<K extends keyof HeadquartersAddress>(
    key: K,
    value: HeadquartersAddress[K]
  ) {
    setForm((prev) => ({
      ...prev,
      headquartersAddress: {
        ...prev.headquartersAddress,
        [key]: value,
      },
    }));
    const errKey = `hq.${key}`;
    if (fieldErrors[errKey]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[errKey];
        return next;
      });
    }
  }

  function handleReset() {
    if (!record) return;
    setForm(toFormState(record));
    setFieldErrors({});
  }

  async function handleCopyId(kind: 'tenant' | 'business', value?: string) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  function validateClient(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!form.businessName.trim()) {
      errors.businessName = 'Nama Business wajib diisi.';
    } else if (form.businessName.trim().length < 2) {
      errors.businessName = 'Nama Business minimal 2 karakter.';
    }

    if (!form.commercialName.trim()) {
      errors.commercialName = 'Nama Komersial wajib diisi.';
    } else if (form.commercialName.trim().length < 2) {
      errors.commercialName = 'Nama Komersial minimal 2 karakter.';
    }

    const code = form.businessCode.trim().toUpperCase();
    if (!code) {
      errors.businessCode = 'Kode Business wajib diisi.';
    } else if (!/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)) {
      errors.businessCode =
        'Kode Business harus 2–20 karakter huruf besar, angka, atau tanda hubung (-).';
    }

    if (!form.businessCategory.trim()) {
      errors.businessCategory = 'Kategori Usaha wajib dipilih.';
    }

    if (form.description.length > 1000) {
      errors.description = 'Deskripsi Business maksimal 1000 karakter.';
    }

    if (form.establishedDate) {
      const todayStr = new Date().toISOString().slice(0, 10);
      if (form.establishedDate > todayStr) {
        errors.establishedDate = 'Tanggal Berdiri tidak boleh melebihi tanggal hari ini.';
      }
    }

    if (!form.primaryContact.trim()) errors.primaryContact = 'Primary Contact wajib diisi.';
    if (!form.contactEmail.trim()) {
      errors.contactEmail = 'Contact Email wajib diisi.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())) {
      errors.contactEmail = 'Format email tidak valid.';
    }
    if (!form.contactPhone.trim()) errors.contactPhone = 'Contact Phone wajib diisi.';
    if (form.website.trim()) {
      const candidate = /^https?:\/\//i.test(form.website.trim())
        ? form.website.trim()
        : `https://${form.website.trim()}`;
      try {
        new URL(candidate);
      } catch {
        errors.website = 'Format URL website tidak valid.';
      }
    }

    // Tab 2: Alamat Kantor Pusat
    const hq = form.headquartersAddress;
    if (!hq.negara.trim()) errors['hq.negara'] = 'Negara kantor pusat wajib dipilih.';
    if (!hq.provinsi.trim()) errors['hq.provinsi'] = 'Provinsi kantor pusat wajib diisi.';
    if (!hq.kabupatenKota.trim()) {
      errors['hq.kabupatenKota'] = 'Kabupaten / Kota kantor pusat wajib diisi.';
    }
    if (!hq.alamatLengkap.trim()) {
      errors['hq.alamatLengkap'] = 'Alamat lengkap kantor pusat wajib diisi.';
    } else if (hq.alamatLengkap.trim().length > 500) {
      errors['hq.alamatLengkap'] = 'Alamat lengkap maksimal 500 karakter.';
    }
    if (hq.kodePos.trim()) {
      if (hq.negara === 'ID' && !/^\d{5}$/.test(hq.kodePos.trim())) {
        errors['hq.kodePos'] = 'Kode pos Indonesia harus 5 digit angka.';
      } else if (hq.kodePos.trim().length > 12) {
        errors['hq.kodePos'] = 'Kode pos maksimal 12 karakter.';
      }
    }

    return errors;
  }

  function focusErrorTab(errors: Record<string, string>) {
    const keys = Object.keys(errors);
    if (keys.length === 0) return;
    const hasIdentityError = keys.some((k) => !k.startsWith('hq.'));
    const hasAddressError = keys.some((k) => k.startsWith('hq.'));
    if (activeTab === 'identity' && !hasIdentityError && hasAddressError) {
      setActiveTab('address');
    } else if (activeTab === 'address' && !hasAddressError && hasIdentityError) {
      setActiveTab('identity');
    } else if (activeTab === 'audit') {
      setActiveTab(hasIdentityError ? 'identity' : 'address');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canUpdate) {
      setToast({
        type: 'error',
        message: `Role ${userRole} tidak memiliki izin mengubah Informasi Umum.`,
      });
      return;
    }

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      focusErrorTab(clientErrors);
      setToast({
        type: 'error',
        message: 'Periksa kembali field yang wajib diisi atau formatnya sebelum menyimpan.',
      });
      return;
    }

    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/business-identity', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify({
          ...form,
          businessCode: form.businessCode.trim().toUpperCase(),
          displayName: form.commercialName.trim(),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
          focusErrorTab(payload.fieldErrors);
        }
        throw new Error(payload.error || 'Gagal menyimpan Informasi Umum.');
      }

      const saved = payload.data as BusinessIdentity;
      setRecord(saved);
      setForm(toFormState(saved));
      setFieldErrors({});
      onBusinessUpdated({
        id: saved.businessId,
        tenantId: saved.tenantId,
        code: saved.businessCode,
        name: saved.commercialName || saved.displayName || saved.businessName,
      });
      setToast({
        type: 'success',
        message: payload.message || 'Informasi Umum berhasil diperbarui.',
      });
      await loadAuditLogs();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.',
      });
    } finally {
      setSaving(false);
    }
  }

  const formattedUpdatedAt = record?.updatedAt
    ? new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(record.updatedAt))
    : '-';

  const hq = form.headquartersAddress;
  const isIndonesia = hq.negara === 'ID';
  const provinceList = useMemo(() => Object.keys(INDONESIA_REGIONS), []);
  const cityMap = isIndonesia ? INDONESIA_REGIONS[hq.provinsi] : undefined;
  const cityList = useMemo(() => (cityMap ? Object.keys(cityMap) : []), [cityMap]);
  const districtMap = cityMap ? cityMap[hq.kabupatenKota] : undefined;
  const districtList = useMemo(() => (districtMap ? Object.keys(districtMap) : []), [districtMap]);
  const villageList = useMemo(
    () => (districtMap && hq.kecamatan ? districtMap[hq.kecamatan] || [] : []),
    [districtMap, hq.kecamatan]
  );

  const logoPreviewUrl =
    form.logo?.viewUrl ||
    (form.logo?.objectKey ? `/api/files/view?key=${encodeURIComponent(form.logo.objectKey)}` : '');

  const auditColumns: DataColumn<AuditLogEntry>[] = [
    {
      key: 'createdAt',
      header: 'Waktu',
      mono: true,
      widthClass: 'w-44',
      render: (row) => (
        <span className="text-slate-600 whitespace-nowrap">
          {new Intl.DateTimeFormat('id-ID', {
            dateStyle: 'short',
            timeStyle: 'short',
          }).format(new Date(row.createdAt))}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Pengguna & Role',
      widthClass: 'w-52',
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
      widthClass: 'w-32',
      render: (row) => (
        <StatusBadge
          label={row.action}
          tone={row.action === 'STATUS_CHANGE' ? 'warning' : 'info'}
        />
      ),
    },
    {
      key: 'changedFields',
      header: 'Perubahan Data',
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
    { id: 'identity', label: 'Scope Tenant & Identitas Sistem' },
    { id: 'address', label: 'Alamat Kantor Pusat' },
    ...(canReadAudit ? [{ id: 'audit', label: 'Riwayat Log', count: auditLogs.length }] : []),
  ];

  return (
    <div className="space-y-5">
      <Breadcrumb items={['Profil Bisnis', 'Informasi Umum']} />

      <ToastBanner
        tone={toast?.type}
        message={toast?.message ?? null}
        onClose={() => setToast(null)}
      />

      {!canUpdate && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Anda masuk dengan role <strong className="font-semibold">{userRole}</strong> (akses hanya-baca). Hubungi <strong className="font-semibold">Admin</strong> atau <strong className="font-semibold">Owner</strong> untuk memperbarui Informasi Umum.
          </p>
        </div>
      )}

      {/* Standalone UI Foundation Tabs Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as InfoTabId)}
          tabs={tabItems}
        />

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular text-slate-500">
          {record?.businessCode && <CodeBadge code={record.businessCode} />}
          <span>Diperbarui: {formattedUpdatedAt}</span>
        </div>
      </div>

      {activeTab === 'audit' && (
        <div className="flex flex-wrap items-center justify-start gap-2">
          <Button
            type="button"
            variant="outline"
            leftIcon={<History className="w-3.5 h-3.5" />}
            onClick={loadAuditLogs}
          >
            Muat Ulang
          </Button>
        </div>
      )}

      {activeTab !== 'audit' ? (
        <div className="bg-white border border-slate-200 rounded-xl">
          {loading ? (
            <div className="p-5 space-y-4 animate-pulse">
              <div className="h-4 w-48 bg-slate-100 rounded" />
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-6 h-[38px] bg-slate-100 rounded-lg" />
                <div className="md:col-span-6 h-[38px] bg-slate-100 rounded-lg" />
                <div className="md:col-span-4 h-[38px] bg-slate-100 rounded-lg" />
                <div className="md:col-span-4 h-[38px] bg-slate-100 rounded-lg" />
                <div className="md:col-span-4 h-[38px] bg-slate-100 rounded-lg" />
              </div>
            </div>
          ) : (
            <form id="business-identity-form" onSubmit={handleSubmit} noValidate>
              {activeTab === 'identity' && (
                <div className="p-5 space-y-5">
                  <SectionDivider label="Scope Tenant & Identitas Sistem" />

                  <BlockGrid cols={12}>
                    <FormField
                      label="Tenant ID"
                      htmlFor="tenant-id"
                      hint="Isolasi organisasi multi-tenant"
                      className="md:col-span-4"
                    >
                      <div className="flex items-center gap-2">
                        <TextInput
                          id="tenant-id"
                          value={record?.tenantId || tenantId}
                          readOnly
                          mono
                          className="bg-slate-50 text-slate-500 cursor-default select-all"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleCopyId('tenant', record?.tenantId || tenantId)}
                          title="Salin Tenant ID"
                          aria-label="Salin Tenant ID"
                        >
                          {copiedKey === 'tenant' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </Button>
                      </div>
                    </FormField>

                    <FormField
                      label="Business ID"
                      htmlFor="business-id"
                      hint="UUID entitas bisnis"
                      className="md:col-span-4"
                    >
                      <div className="flex items-center gap-2">
                        <TextInput
                          id="business-id"
                          value={record?.businessId || businessId}
                          readOnly
                          mono
                          className="bg-slate-50 text-slate-500 cursor-default select-all"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleCopyId('business', record?.businessId || businessId)}
                          title="Salin Business ID"
                          aria-label="Salin Business ID"
                        >
                          {copiedKey === 'business' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </Button>
                      </div>
                    </FormField>

                    <FormField
                      label="Status Business"
                      htmlFor="business-status"
                      required
                      hint={
                        canManageStatus
                          ? 'Status operasional perusahaan'
                          : 'Dikelola khusus oleh Owner / Super Admin'
                      }
                      error={fieldErrors.businessStatus}
                      className="md:col-span-4"
                    >
                      {canManageStatus ? (
                        <SelectInput
                          id="business-status"
                          value={form.businessStatus}
                          onChange={(e) =>
                            updateField('businessStatus', e.target.value as BusinessStatus)
                          }
                          hasError={Boolean(fieldErrors.businessStatus)}
                        >
                          <option value="ACTIVE">Active (Aktif)</option>
                          <option value="INACTIVE">Inactive (Nonaktif)</option>
                          <option value="SUSPENDED">Suspended (Ditangguhkan)</option>
                        </SelectInput>
                      ) : (
                        <div className="h-[38px] px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                          <StatusBadge
                            label={BUSINESS_STATUS_LABELS[form.businessStatus] || form.businessStatus}
                            tone={
                              form.businessStatus === 'ACTIVE'
                                ? 'success'
                                : form.businessStatus === 'INACTIVE'
                                ? 'warning'
                                : 'danger'
                            }
                          />
                          <span className="text-[11px] font-mono-tabular text-slate-400">
                            LOCKED
                          </span>
                        </div>
                      )}
                    </FormField>
                  </BlockGrid>

                  <SectionDivider label="Logo Perusahaan" />

                  <BlockGrid cols={12}>
                    <div className="md:col-span-3 flex items-center gap-3">
                      <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                        {logoPreviewUrl ? (
                          <img
                            src={logoPreviewUrl}
                            alt={`Logo ${form.commercialName || form.businessName}`}
                            className="w-full h-full object-contain p-1.5"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {form.logo ? 'Logo Terpasang' : 'Belum Ada Logo'}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-snug">
                          PNG, JPG, atau WebP (otomatis dikonversi ke WebP, maks. 10 MB)
                        </p>
                      </div>
                    </div>

                    <FormField
                      label="Upload Logo Perusahaan"
                      htmlFor="business-logo"
                      hint="Disimpan terstruktur per kode business dan dicatat ke Audit Log saat disimpan"
                      className="md:col-span-9"
                    >
                      <FileUploadField
                        id="business-logo"
                        value={form.logo}
                        onChange={(file) => updateField('logo', file)}
                        accept=".png,.jpg,.jpeg,.webp"
                        helper="Pilih file logo perusahaan (PNG / JPG / WebP)"
                        businessId={tenantId}
                        moduleName="Profil Bisnis"
                        entityCode={form.businessCode || '001'}
                        category="logo"
                        disabled={!canUpdate}
                      />
                    </FormField>
                  </BlockGrid>

                  <SectionDivider label="Informasi Umum Perusahaan" />

                  <BlockGrid cols={12}>
                    <FormField
                      label="Nama Business"
                      htmlFor="business-name"
                      required
                      hint="Nama resmi perusahaan atau entitas bisnis"
                      error={fieldErrors.businessName}
                      className="md:col-span-4"
                    >
                      <TextInput
                        id="business-name"
                        value={form.businessName}
                        onChange={(e) => updateField('businessName', e.target.value)}
                        placeholder="Contoh: PT Hizaki Kreasi Nusantara"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.businessName)}
                      />
                    </FormField>

                    <FormField
                      label="Nama Komersial"
                      htmlFor="commercial-name"
                      required
                      hint="Nama merek/dagang yang tampil di aplikasi & dokumen"
                      error={fieldErrors.commercialName}
                      className="md:col-span-4"
                    >
                      <TextInput
                        id="commercial-name"
                        value={form.commercialName}
                        onChange={(e) => updateField('commercialName', e.target.value)}
                        placeholder="Contoh: Hizaki Wedding Planner"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.commercialName)}
                      />
                    </FormField>

                    <FormField
                      label="Kode Business (Permanen)"
                      htmlFor="business-code"
                      required
                      hint="Kode Business dibuat otomatis dan bersifat permanen (tidak dapat diedit manual)."
                      error={fieldErrors.businessCode}
                      className="md:col-span-4"
                    >
                      <TextInput
                        id="business-code"
                        value={form.businessCode}
                        placeholder="BUS001001"
                        mono
                        disabled
                        hasError={Boolean(fieldErrors.businessCode)}
                      />
                    </FormField>

                    <FormField
                      label="Jenis Usaha"
                      htmlFor="business-type"
                      required
                      hint="Bentuk atau klasifikasi usaha"
                      error={fieldErrors.businessType}
                      className="md:col-span-4"
                    >
                      <SelectInput
                        id="business-type"
                        value={form.businessType}
                        onChange={(e) => updateField('businessType', e.target.value as BusinessType)}
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.businessType)}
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
                      htmlFor="business-category"
                      required
                      hint="Sektor industri utama perusahaan"
                      error={fieldErrors.businessCategory}
                      className="md:col-span-4"
                    >
                      <SelectInput
                        id="business-category"
                        value={form.businessCategory}
                        onChange={(e) => updateField('businessCategory', e.target.value)}
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.businessCategory)}
                      >
                        {BUSINESS_CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>

                    <FormField
                      label="Tanggal Berdiri"
                      htmlFor="established-date"
                      hint="Tanggal pendirian perusahaan (YYYY-MM-DD)"
                      error={fieldErrors.establishedDate}
                      className="md:col-span-4"
                    >
                      <TextInput
                        id="established-date"
                        type="date"
                        value={form.establishedDate}
                        max={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => updateField('establishedDate', e.target.value)}
                        mono
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.establishedDate)}
                      />
                    </FormField>

                    <FormField
                      label="Deskripsi Business"
                      htmlFor="business-description"
                      hint={`${form.description.length}/1000 karakter — ringkasan profil, layanan, atau fokus bisnis`}
                      error={fieldErrors.description}
                      className="md:col-span-12"
                    >
                      <TextareaInput
                        id="business-description"
                        rows={3}
                        value={form.description}
                        onChange={(e) => updateField('description', e.target.value)}
                        placeholder="Jelaskan profil singkat, layanan inti, atau cakupan operasional perusahaan..."
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.description)}
                      />
                    </FormField>
                  </BlockGrid>

                  <SectionDivider label="Kontak Utama" />

                  <BlockGrid cols={12}>
                    <FormField
                      label="Primary Contact"
                      htmlFor="primary-contact"
                      required
                      hint="PIC utama pengelola business"
                      error={fieldErrors.primaryContact}
                      className="md:col-span-6"
                    >
                      <TextInput
                        id="primary-contact"
                        value={form.primaryContact}
                        onChange={(e) => updateField('primaryContact', e.target.value)}
                        placeholder="Nama lengkap PIC"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.primaryContact)}
                      />
                    </FormField>

                    <FormField
                      label="Contact Email"
                      htmlFor="contact-email"
                      required
                      hint="Email korespondensi utama"
                      error={fieldErrors.contactEmail}
                      className="md:col-span-6"
                    >
                      <TextInput
                        id="contact-email"
                        type="email"
                        value={form.contactEmail}
                        onChange={(e) => updateField('contactEmail', e.target.value)}
                        placeholder="email@perusahaan.id"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.contactEmail)}
                      />
                    </FormField>

                    <FormField
                      label="Contact Phone"
                      htmlFor="contact-phone"
                      required
                      hint="Nomor telepon / WhatsApp aktif"
                      error={fieldErrors.contactPhone}
                      className="md:col-span-6"
                    >
                      <TextInput
                        id="contact-phone"
                        value={form.contactPhone}
                        onChange={(e) => updateField('contactPhone', e.target.value)}
                        placeholder="+62 812-xxxx-xxxx"
                        mono
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.contactPhone)}
                      />
                    </FormField>

                    <FormField
                      label="Website"
                      htmlFor="business-website"
                      hint="Opsional — cantumkan URL lengkap dengan https://"
                      error={fieldErrors.website}
                      className="md:col-span-6"
                    >
                      <TextInput
                        id="business-website"
                        type="url"
                        value={form.website}
                        onChange={(e) => updateField('website', e.target.value)}
                        placeholder="https://perusahaan.id"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.website)}
                      />
                    </FormField>
                  </BlockGrid>
                </div>
              )}

              {activeTab === 'address' && (
                <div className="p-5 space-y-5">
                  <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                    <MapPin className="w-4 h-4 text-[#0D5C7A] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      Alamat ini berfungsi sebagai <strong className="font-semibold text-slate-900">Alamat Kantor Pusat (Headquarters)</strong> resmi untuk identitas korespondensi, profil perusahaan, dan referensi lokasi pusat operasional.
                    </p>
                  </div>

                  <SectionDivider label="Alamat Kantor Pusat" />

                  <BlockGrid cols={12}>
                    <FormField
                      label="Negara"
                      htmlFor="hq-negara"
                      required
                      error={fieldErrors['hq.negara']}
                      className="md:col-span-4"
                    >
                      <SelectInput
                        id="hq-negara"
                        value={hq.negara}
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors['hq.negara'])}
                        onChange={(e) => {
                          const nextCountry = e.target.value;
                          setForm((prev) => ({
                            ...prev,
                            headquartersAddress: {
                              ...prev.headquartersAddress,
                              negara: nextCountry,
                              provinsi: nextCountry === prev.headquartersAddress.negara ? prev.headquartersAddress.provinsi : '',
                              kabupatenKota: nextCountry === prev.headquartersAddress.negara ? prev.headquartersAddress.kabupatenKota : '',
                              kecamatan: nextCountry === prev.headquartersAddress.negara ? prev.headquartersAddress.kecamatan : '',
                              kelurahanDesa: nextCountry === prev.headquartersAddress.negara ? prev.headquartersAddress.kelurahanDesa : '',
                            },
                          }));
                        }}
                      >
                        {NEGARA_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>

                    <FormField
                      label="Provinsi"
                      htmlFor="hq-provinsi"
                      required
                      error={fieldErrors['hq.provinsi']}
                      className="md:col-span-4"
                    >
                      {isIndonesia && (provinceList.includes(hq.provinsi) || hq.provinsi === '') ? (
                        <SelectInput
                          id="hq-provinsi"
                          value={hq.provinsi}
                          disabled={!canUpdate}
                          hasError={Boolean(fieldErrors['hq.provinsi'])}
                          onChange={(e) => {
                            const prov = e.target.value;
                            setForm((prev) => ({
                              ...prev,
                              headquartersAddress: {
                                ...prev.headquartersAddress,
                                provinsi: prov,
                                kabupatenKota: '',
                                kecamatan: '',
                                kelurahanDesa: '',
                              },
                            }));
                            if (fieldErrors['hq.provinsi']) {
                              setFieldErrors((p) => {
                                const next = { ...p };
                                delete next['hq.provinsi'];
                                return next;
                              });
                            }
                          }}
                        >
                          <option value="">-- Pilih Provinsi --</option>
                          {provinceList.map((prov) => (
                            <option key={prov} value={prov}>
                              {prov}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        <TextInput
                          id="hq-provinsi"
                          value={hq.provinsi}
                          disabled={!canUpdate}
                          placeholder="Nama provinsi / state"
                          hasError={Boolean(fieldErrors['hq.provinsi'])}
                          onChange={(e) => updateAddressField('provinsi', e.target.value)}
                        />
                      )}
                    </FormField>

                    <FormField
                      label="Kabupaten / Kota"
                      htmlFor="hq-kota"
                      required
                      error={fieldErrors['hq.kabupatenKota']}
                      className="md:col-span-4"
                    >
                      {isIndonesia && cityList.length > 0 && (cityList.includes(hq.kabupatenKota) || hq.kabupatenKota === '') ? (
                        <SelectInput
                          id="hq-kota"
                          value={hq.kabupatenKota}
                          disabled={!canUpdate}
                          hasError={Boolean(fieldErrors['hq.kabupatenKota'])}
                          onChange={(e) => {
                            const city = e.target.value;
                            setForm((prev) => ({
                              ...prev,
                              headquartersAddress: {
                                ...prev.headquartersAddress,
                                kabupatenKota: city,
                                kecamatan: '',
                                kelurahanDesa: '',
                              },
                            }));
                            if (fieldErrors['hq.kabupatenKota']) {
                              setFieldErrors((p) => {
                                const next = { ...p };
                                delete next['hq.kabupatenKota'];
                                return next;
                              });
                            }
                          }}
                        >
                          <option value="">-- Pilih Kabupaten / Kota --</option>
                          {cityList.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        <TextInput
                          id="hq-kota"
                          value={hq.kabupatenKota}
                          disabled={!canUpdate}
                          placeholder="Nama kabupaten / kota"
                          hasError={Boolean(fieldErrors['hq.kabupatenKota'])}
                          onChange={(e) => updateAddressField('kabupatenKota', e.target.value)}
                        />
                      )}
                    </FormField>

                    <FormField
                      label="Kecamatan"
                      htmlFor="hq-kecamatan"
                      error={fieldErrors['hq.kecamatan']}
                      className="md:col-span-4"
                    >
                      {isIndonesia && districtList.length > 0 && (districtList.includes(hq.kecamatan) || hq.kecamatan === '') ? (
                        <SelectInput
                          id="hq-kecamatan"
                          value={hq.kecamatan}
                          disabled={!canUpdate}
                          onChange={(e) => {
                            const dist = e.target.value;
                            setForm((prev) => ({
                              ...prev,
                              headquartersAddress: {
                                ...prev.headquartersAddress,
                                kecamatan: dist,
                                kelurahanDesa: '',
                              },
                            }));
                          }}
                        >
                          <option value="">-- Pilih Kecamatan --</option>
                          {districtList.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        <TextInput
                          id="hq-kecamatan"
                          value={hq.kecamatan}
                          disabled={!canUpdate}
                          placeholder="Nama kecamatan"
                          onChange={(e) => updateAddressField('kecamatan', e.target.value)}
                        />
                      )}
                    </FormField>

                    <FormField
                      label="Kelurahan / Desa"
                      htmlFor="hq-kelurahan"
                      error={fieldErrors['hq.kelurahanDesa']}
                      className="md:col-span-4"
                    >
                      {isIndonesia && villageList.length > 0 && (villageList.includes(hq.kelurahanDesa) || hq.kelurahanDesa === '') ? (
                        <SelectInput
                          id="hq-kelurahan"
                          value={hq.kelurahanDesa}
                          disabled={!canUpdate}
                          onChange={(e) => updateAddressField('kelurahanDesa', e.target.value)}
                        >
                          <option value="">-- Pilih Kelurahan / Desa --</option>
                          {villageList.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        <TextInput
                          id="hq-kelurahan"
                          value={hq.kelurahanDesa}
                          disabled={!canUpdate}
                          placeholder="Nama kelurahan / desa"
                          onChange={(e) => updateAddressField('kelurahanDesa', e.target.value)}
                        />
                      )}
                    </FormField>

                    <FormField
                      label="Kode Pos"
                      htmlFor="hq-kode-pos"
                      hint={isIndonesia ? '5 digit angka kode pos' : 'Kode pos wilayah'}
                      error={fieldErrors['hq.kodePos']}
                      className="md:col-span-4"
                    >
                      <TextInput
                        id="hq-kode-pos"
                        value={hq.kodePos}
                        mono
                        disabled={!canUpdate}
                        placeholder="12190"
                        hasError={Boolean(fieldErrors['hq.kodePos'])}
                        onChange={(e) => updateAddressField('kodePos', e.target.value)}
                      />
                    </FormField>

                    <FormField
                      label="Alamat Lengkap Kantor Pusat"
                      htmlFor="hq-alamat-lengkap"
                      required
                      hint="Nama jalan, nomor gedung, lantai, suite, RT/RW"
                      error={fieldErrors['hq.alamatLengkap']}
                      className="md:col-span-12"
                    >
                      <TextareaInput
                        id="hq-alamat-lengkap"
                        rows={3}
                        value={hq.alamatLengkap}
                        disabled={!canUpdate}
                        placeholder="Contoh: Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A"
                        hasError={Boolean(fieldErrors['hq.alamatLengkap'])}
                        onChange={(e) => updateAddressField('alamatLengkap', e.target.value)}
                      />
                    </FormField>

                    <FormField
                      label="Titik Koordinat / Link Peta"
                      htmlFor="hq-koordinat"
                      hint="Opsional — latitude, longitude atau tautan Google Maps kantor pusat"
                      error={fieldErrors['hq.koordinatPeta']}
                      className="md:col-span-12"
                    >
                      <TextInput
                        id="hq-koordinat"
                        value={hq.koordinatPeta}
                        mono
                        disabled={!canUpdate}
                        placeholder="-6.2255, 106.8095"
                        hasError={Boolean(fieldErrors['hq.koordinatPeta'])}
                        onChange={(e) => updateAddressField('koordinatPeta', e.target.value)}
                      />
                    </FormField>
                  </BlockGrid>
                </div>
              )}

              {canUpdate && (
                <div className="px-5 pb-5">
                  <SectionDivider label="Konfirmasi Perubahan" />
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <span className="text-xs text-slate-500">
                      {isDirty
                        ? 'Terdapat perubahan yang belum disimpan.'
                        : 'Seluruh data Informasi Umum sudah tersimpan.'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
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
                        Simpan Perubahan
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      ) : (
        <DataTable
          data={paginatedAuditLogs}
          columns={auditColumns}
          rowKey={(row) => row.id}
          loading={auditLoading}
          page={auditPage}
          pageSize={5}
          totalItems={auditLogs.length}
          onPageChange={setAuditPage}
          emptyTitle="Belum ada riwayat perubahan"
          emptyDescription="Setiap perubahan pada Tab 1 (Identitas & Logo) maupun Tab 2 (Alamat Kantor Pusat) akan tercatat otomatis di sini."
        />
      )}
    </div>
  );
}
