import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileText,
  History,
  Lock,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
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
  FormField,
  RadioGroup,
  SectionDivider,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { createApiClient } from '../../lib/api';
import { hasMenuCrudPermission } from '../../lib/permissions';
import type {
  AuditLogEntry,
  BusinessPermission,
  BusinessStatus,
  BusinessTaxInfo,
  HeadquartersAddress,
  StorageMode,
  TaxConsumerModule,
  TaxSnapshotRecord,
  UserRole,
} from '../../types/erp';

type TaxTabId = 'form' | 'history' | 'audit';

interface BusinessSummaryOption {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
  businessStatus: BusinessStatus;
  taxVersion: number;
  taxInfo: BusinessTaxInfo;
}

interface TaxRecordResponse {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
  taxInfo: BusinessTaxInfo;
  taxVersion: number;
  taxUpdatedAt: string;
  headquartersAddress: HeadquartersAddress;
  storageMode?: StorageMode;
}

const CONSUMER_MODULE_LIST: {
  id: TaxConsumerModule;
  label: string;
  usage: string;
}[] = [
  { id: 'SALES', label: 'Sales', usage: 'Penawaran & Sales Order (PPN & Identitas Penjual)' },
  { id: 'PURCHASING', label: 'Purchasing', usage: 'Purchase Order & Tagihan Pemasok (Identitas Pembeli)' },
  { id: 'FINANCE', label: 'Finance', usage: 'Pembayaran, Rekonsiliasi & Potongan Pajak' },
  { id: 'ACCOUNTING', label: 'Accounting', usage: 'Jurnal PPN Masukan/Keluaran & Buku Besar Pajak' },
  { id: 'INVOICE', label: 'Invoice', usage: 'Header Faktur Komersial & Referensi Faktur Pajak' },
];

const EMPTY_TAX: BusinessTaxInfo = {
  taxpayerName: '',
  npwp: '',
  isPkp: false,
  pkpNumber: '',
  taxAddress: '',
  taxEmail: '',
};

function normalizeNpwpDigits(raw: string): string {
  return raw.replace(/[.\-\s]/g, '').trim();
}

function formatNpwpDisplay(raw: string): string {
  const clean = normalizeNpwpDigits(raw);
  if (clean.length === 15) {
    return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}.${clean.slice(8, 9)}-${clean.slice(9, 12)}.${clean.slice(12, 15)}`;
  }
  if (clean.length === 16) {
    return `${clean.slice(0, 4)}.${clean.slice(4, 8)}.${clean.slice(8, 12)}.${clean.slice(12, 16)}`;
  }
  return raw;
}

function formatFullHeadquartersAddress(addr?: HeadquartersAddress): string {
  if (!addr) return '';
  const parts = [
    addr.alamatLengkap,
    addr.kelurahanDesa,
    addr.kecamatan,
    addr.kabupatenKota,
    addr.provinsi,
    addr.kodePos,
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  return parts.join(', ');
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return 'Sekarang (Aktif)';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export function BusinessTaxPage({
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

  const canUpdate = hasMenuCrudPermission(permissions, userRole, 'bm-pb-tax-config', 'update');
  const canReadAudit = permissions.includes('audit_log:read');

  const [activeTab, setActiveTab] = useState<TaxTabId>('form');
  const [businesses, setBusinesses] = useState<BusinessSummaryOption[]>([]);
  const [record, setRecord] = useState<TaxRecordResponse | null>(null);
  const [form, setForm] = useState<BusinessTaxInfo>({ ...EMPTY_TAX });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [versions, setVersions] = useState<TaxSnapshotRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [auditPage, setAuditPage] = useState(1);

  // Simulator / Cross-Module Snapshot Resolution state
  const [simModule, setSimModule] = useState<TaxConsumerModule>('INVOICE');
  const [simIssuedAtLocal, setSimIssuedAtLocal] = useState<string>('');
  const [simSnapshot, setSimSnapshot] = useState<TaxSnapshotRecord | null>(null);
  const [simLoading, setSimLoading] = useState(false);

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

  const loadHistory = useCallback(async () => {
    if (!canReadAudit) {
      setVersions([]);
      setAuditLogs([]);
      return;
    }
    setHistoryLoading(true);
    try {
      const res = await api.get<{
        data: { versions: TaxSnapshotRecord[]; auditLogs: AuditLogEntry[] };
      }>('/api/business-identity/tax/history');
      setVersions(res.data?.versions || []);
      setAuditLogs(res.data?.auditLogs || []);
    } catch {
      setVersions([]);
      setAuditLogs([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [api, canReadAudit]);

  const resolveSnapshot = useCallback(
    async (mod: TaxConsumerModule, localDateTime?: string) => {
      setSimLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('module', mod);
        if (localDateTime) {
          const parsed = new Date(localDateTime);
          if (!Number.isNaN(parsed.getTime())) {
            params.set('at', parsed.toISOString());
          }
        }
        const res = await api.get<{ data: TaxSnapshotRecord }>(
          `/api/business-identity/tax/snapshot?${params.toString()}`
        );
        setSimSnapshot(res.data || null);
      } catch (err) {
        setToast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Gagal memuat snapshot pajak.',
        });
      } finally {
        setSimLoading(false);
      }
    },
    [api]
  );

  const loadTaxRecord = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ data: TaxRecordResponse }>('/api/business-identity/tax');
      const data = res.data;
      setRecord(data);
      setForm({
        taxpayerName: data.taxInfo?.taxpayerName || '',
        npwp: formatNpwpDisplay(data.taxInfo?.npwp || ''),
        isPkp: Boolean(data.taxInfo?.isPkp),
        pkpNumber: data.taxInfo?.pkpNumber || '',
        taxAddress: data.taxInfo?.taxAddress || '',
        taxEmail: data.taxInfo?.taxEmail || '',
      });
      setFieldErrors({});
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memuat Informasi Pajak.',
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
      setActiveTab('form');
    }
  }, [canReadAudit, activeTab]);

  useEffect(() => {
    loadTaxRecord();
    loadHistory();
    resolveSnapshot(simModule, '');
    setSimIssuedAtLocal('');
    setAuditPage(1);
  }, [businessId, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  const initialComparable = useMemo<BusinessTaxInfo>(() => {
    if (!record) return { ...EMPTY_TAX };
    return {
      taxpayerName: (record.taxInfo?.taxpayerName || '').trim(),
      npwp: normalizeNpwpDigits(record.taxInfo?.npwp || ''),
      isPkp: Boolean(record.taxInfo?.isPkp),
      pkpNumber: record.taxInfo?.isPkp ? (record.taxInfo?.pkpNumber || '').trim() : '',
      taxAddress: (record.taxInfo?.taxAddress || '').trim(),
      taxEmail: (record.taxInfo?.taxEmail || '').trim(),
    };
  }, [record]);

  const currentComparable = useMemo<BusinessTaxInfo>(
    () => ({
      taxpayerName: form.taxpayerName.trim(),
      npwp: normalizeNpwpDigits(form.npwp),
      isPkp: form.isPkp,
      pkpNumber: form.isPkp ? form.pkpNumber.trim() : '',
      taxAddress: form.taxAddress.trim(),
      taxEmail: form.taxEmail.trim(),
    }),
    [form]
  );

  const isDirty = useMemo(() => {
    if (!record) return false;
    return JSON.stringify(initialComparable) !== JSON.stringify(currentComparable);
  }, [initialComparable, currentComparable, record]);

  function updateField<K extends keyof BusinessTaxInfo>(key: K, value: BusinessTaxInfo[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'isPkp' && value === false) {
        next.pkpNumber = '';
      }
      return next;
    });
    if (fieldErrors[key] || (key === 'isPkp' && fieldErrors.pkpNumber)) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        if (key === 'isPkp') delete next.pkpNumber;
        return next;
      });
    }
  }

  function handleReset() {
    if (!record) return;
    setForm({
      taxpayerName: record.taxInfo?.taxpayerName || '',
      npwp: formatNpwpDisplay(record.taxInfo?.npwp || ''),
      isPkp: Boolean(record.taxInfo?.isPkp),
      pkpNumber: record.taxInfo?.pkpNumber || '',
      taxAddress: record.taxInfo?.taxAddress || '',
      taxEmail: record.taxInfo?.taxEmail || '',
    });
    setFieldErrors({});
  }

  function handleCopyHqAddress() {
    const formatted = formatFullHeadquartersAddress(record?.headquartersAddress);
    if (!formatted) {
      setToast({
        type: 'error',
        message: 'Alamat Kantor Pusat belum terisi pada tab Informasi Umum.',
      });
      return;
    }
    updateField('taxAddress', formatted);
  }

  function validateClient(): Record<string, string> {
    const errors: Record<string, string> = {};
    const taxpayerName = form.taxpayerName.trim();
    const rawNpwp = form.npwp.trim();
    const hasInvalidNpwpChars = rawNpwp !== '' && /[^\d.\-\s]/.test(rawNpwp);
    const digits = normalizeNpwpDigits(rawNpwp);

    if (!taxpayerName) {
      errors.taxpayerName = 'Nama Wajib Pajak wajib diisi.';
    } else if (taxpayerName.length < 2 || taxpayerName.length > 150) {
      errors.taxpayerName = 'Nama Wajib Pajak harus 2–150 karakter.';
    }

    if (!rawNpwp) {
      errors.npwp = 'NPWP wajib diisi.';
    } else if (hasInvalidNpwpChars) {
      errors.npwp = 'NPWP hanya boleh berisi angka, titik (.), atau tanda hubung (-).';
    } else if (digits.length !== 15 && digits.length !== 16) {
      errors.npwp = 'NPWP harus 15 digit (lama) atau 16 digit (baru / Coretax).';
    } else if (/^0+$/.test(digits)) {
      errors.npwp = 'NPWP tidak boleh seluruhnya angka nol.';
    }

    if (form.isPkp) {
      const pkp = form.pkpNumber.trim();
      if (!pkp) {
        errors.pkpNumber = 'Nomor Pengukuhan PKP wajib diisi jika Status PKP adalah Ya.';
      } else if (pkp.length < 5 || pkp.length > 100) {
        errors.pkpNumber = 'Nomor Pengukuhan PKP harus 5–100 karakter.';
      }
    }

    const address = form.taxAddress.trim();
    if (!address) {
      errors.taxAddress = 'Alamat Pajak wajib diisi.';
    } else if (address.length < 5 || address.length > 500) {
      errors.taxAddress = 'Alamat Pajak harus 5–500 karakter.';
    }

    const email = form.taxEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.taxEmail = 'Format Email Pajak tidak valid.';
    }

    return errors;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canUpdate) {
      setToast({
        type: 'error',
        message: `Role ${userRole} tidak memiliki izin mengubah Informasi Pajak.`,
      });
      return;
    }

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setToast({
        type: 'error',
        message: 'Periksa kembali kolom Informasi Pajak yang belum sesuai ketentuan.',
      });
      return;
    }

    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/business-identity/tax', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
          'x-business-id': businessId,
        },
        body: JSON.stringify({
          taxpayerName: form.taxpayerName.trim(),
          npwp: normalizeNpwpDigits(form.npwp),
          isPkp: form.isPkp,
          pkpNumber: form.isPkp ? form.pkpNumber.trim() : '',
          taxAddress: form.taxAddress.trim(),
          taxEmail: form.taxEmail.trim(),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors) setFieldErrors(payload.fieldErrors);
        throw new Error(payload.error || 'Gagal menyimpan Informasi Pajak.');
      }

      const saved = payload.data as TaxRecordResponse;
      setRecord(saved);
      setForm({
        taxpayerName: saved.taxInfo.taxpayerName,
        npwp: formatNpwpDisplay(saved.taxInfo.npwp),
        isPkp: saved.taxInfo.isPkp,
        pkpNumber: saved.taxInfo.pkpNumber,
        taxAddress: saved.taxInfo.taxAddress,
        taxEmail: saved.taxInfo.taxEmail,
      });
      setFieldErrors({});
      setToast({
        type: 'success',
        message: payload.message || 'Informasi Pajak berhasil diperbarui.',
      });
      await Promise.all([loadBusinesses(), loadHistory(), resolveSnapshot(simModule, simIssuedAtLocal)]);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.',
      });
    } finally {
      setSaving(false);
    }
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

  const npwpDigits = normalizeNpwpDigits(form.npwp);
  const npwpFormatBadge =
    npwpDigits.length === 16
      ? 'NPWP 16 Digit (Coretax / NIK)'
      : npwpDigits.length === 15
      ? 'NPWP 15 Digit (Format Lama)'
      : '15 atau 16 digit angka';

  const versionColumns: DataColumn<TaxSnapshotRecord>[] = [
    {
      key: 'taxVersion',
      header: 'Versi',
      mono: true,
      widthClass: 'w-20',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <CodeBadge code={`v${row.taxVersion}`} />
          {row.effectiveTo === null && <StatusBadge label="Aktif" tone="success" />}
        </div>
      ),
    },
    {
      key: 'period',
      header: 'Masa Berlaku Snapshot',
      widthClass: 'w-56',
      render: (row) => (
        <div className="space-y-0.5 text-[11px]">
          <span className="text-slate-800 font-medium block">
            Mulai: {formatDateTime(row.effectiveFrom)}
          </span>
          <span className="text-slate-500 block">
            Sampai: {formatDateTime(row.effectiveTo)}
          </span>
        </div>
      ),
    },
    {
      key: 'taxInfo',
      header: 'Identitas Pajak Saat Itu',
      render: (row) => (
        <div className="space-y-0.5">
          <span className="font-semibold text-slate-900 block">{row.taxInfo.taxpayerName}</span>
          <span className="text-[11px] font-mono-tabular text-[#0D5C7A] block">
            NPWP: {formatNpwpDisplay(row.taxInfo.npwp)}
          </span>
          <span className="text-[11px] text-slate-500 block">{row.taxInfo.taxAddress}</span>
        </div>
      ),
    },
    {
      key: 'pkp',
      header: 'Status PKP',
      widthClass: 'w-48',
      render: (row) => (
        <div className="space-y-0.5">
          <StatusBadge
            label={row.taxInfo.isPkp ? 'PKP (Ya)' : 'Non-PKP (Tidak)'}
            tone={row.taxInfo.isPkp ? 'info' : 'neutral'}
          />
          {row.taxInfo.isPkp && row.taxInfo.pkpNumber && (
            <span className="text-[11px] font-mono-tabular text-slate-600 block">
              {row.taxInfo.pkpNumber}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Uji',
      align: 'right',
      widthClass: 'w-28',
      render: (row) => (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const localVal = toDatetimeLocalValue(row.effectiveFrom);
            setSimIssuedAtLocal(localVal);
            resolveSnapshot(simModule, localVal);
          }}
        >
          Simulasikan
        </Button>
      ),
    },
  ];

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
      key: 'version',
      header: 'Versi',
      mono: true,
      widthClass: 'w-24',
      render: (row) => (
        <CodeBadge code={`v${Number(row.afterData?.taxVersion || 1)}`} />
      ),
    },
    {
      key: 'changedFields',
      header: 'Perubahan Informasi Pajak',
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
    { id: 'form', label: 'Identitas Perpajakan' },
    {
      id: 'history',
      label: 'Histori Snapshot & Penggunaan Modul',
      count: canReadAudit ? versions.length : undefined,
    },
    ...(canReadAudit
      ? [{ id: 'audit', label: 'Riwayat Audit Log', count: auditLogs.length }]
      : []),
  ];

  return (
    <div className="space-y-5">
      <Breadcrumb items={['Profil Bisnis', 'Informasi Pajak']} />

      <ToastBanner
        tone={toast?.type}
        message={toast?.message ?? null}
        onClose={() => setToast(null)}
      />

      {!canUpdate && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Anda masuk dengan role <strong className="font-semibold">{userRole}</strong> (akses hanya-baca). Hubungi <strong className="font-semibold">Admin</strong> atau <strong className="font-semibold">Owner</strong> untuk memperbarui Informasi Pajak.
          </p>
        </div>
      )}

      {/* Standalone UI Foundation Tabs Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as TaxTabId)}
          tabs={tabItems}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <CodeBadge code={`v${record?.taxVersion ?? 1}`} />
          <StatusBadge
            label={form.isPkp ? 'PKP Aktif' : 'Non-PKP'}
            tone={form.isPkp ? 'success' : 'neutral'}
          />
        </div>
      </div>

      {/* Adaptive Top Scope Box (UI Foundation BlockGrid + FormField) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <BlockGrid cols={12}>
          <FormField
            label="Business Scope"
            htmlFor="tax-business-selector"
            className="md:col-span-7"
          >
            <SelectInput
              id="tax-business-selector"
              value={businessId}
              onChange={(e) => handleBusinessSelect(e.target.value)}
            >
              {businesses.length > 0 ? (
                businesses.map((b) => (
                  <option key={b.businessId} value={b.businessId}>
                    [{b.businessCode}] {b.businessName} — {b.taxInfo?.isPkp ? 'PKP' : 'Non-PKP'} (v{b.taxVersion})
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
            htmlFor="tax-scope-business-id"
            className="md:col-span-5"
          >
            <TextInput
              id="tax-scope-business-id"
              value={businessId}
              readOnly
              mono
              className="bg-slate-50 text-slate-500 cursor-default select-all"
            />
          </FormField>
        </BlockGrid>
      </div>

      {activeTab !== 'form' && (
        <div className="flex flex-wrap items-center justify-start gap-2">
          {activeTab === 'history' && (
            <>
              <Button
                type="button"
                variant="primary"
                leftIcon={<FileText className="w-3.5 h-3.5" />}
                loading={simLoading}
                onClick={() => resolveSnapshot(simModule, simIssuedAtLocal)}
              >
                Uji Resolusi Snapshot
              </Button>
              <Button
                type="button"
                variant="outline"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={loadHistory}
              >
                Muat Ulang
              </Button>
            </>
          )}
          {activeTab === 'audit' && canReadAudit && (
            <Button
              type="button"
              variant="outline"
              leftIcon={<History className="w-3.5 h-3.5" />}
              onClick={loadHistory}
            >
              Muat Ulang
            </Button>
          )}
        </div>
      )}

      {activeTab === 'form' && (
        <div className="bg-white border border-slate-200 rounded-xl">
          {loading ? (
            <div className="p-5 space-y-4 animate-pulse">
              <div className="h-4 w-52 bg-slate-100 rounded" />
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-6 h-[38px] bg-slate-100 rounded-lg" />
                <div className="md:col-span-6 h-[38px] bg-slate-100 rounded-lg" />
                <div className="md:col-span-6 h-[38px] bg-slate-100 rounded-lg" />
                <div className="md:col-span-6 h-[38px] bg-slate-100 rounded-lg" />
              </div>
            </div>
          ) : (
            <form id="business-tax-form" onSubmit={handleSubmit} noValidate>
              <div className="p-5 space-y-5">
                <SectionDivider label="Identitas Wajib Pajak & Status PKP" />

                <BlockGrid cols={12}>
                  <FormField
                    label="Nama Wajib Pajak"
                    htmlFor="taxpayer-name"
                    required
                    hint="Nama resmi yang tercantum pada NPWP / SKT Pajak"
                    error={fieldErrors.taxpayerName}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="taxpayer-name"
                      value={form.taxpayerName}
                      onChange={(e) => updateField('taxpayerName', e.target.value)}
                      placeholder="Contoh: PT HIZAKI KREASI NUSANTARA"
                      disabled={!canUpdate}
                      hasError={Boolean(fieldErrors.taxpayerName)}
                    />
                  </FormField>

                  <FormField
                    label="NPWP"
                    htmlFor="tax-npwp"
                    required
                    hint={`Format berlaku: ${npwpFormatBadge}`}
                    error={fieldErrors.npwp}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="tax-npwp"
                      value={form.npwp}
                      onChange={(e) => updateField('npwp', e.target.value)}
                      onBlur={() => {
                        if (form.npwp.trim()) {
                          updateField('npwp', formatNpwpDisplay(form.npwp));
                        }
                      }}
                      placeholder="0941.2855.4001.2000 atau 09.412.855.4-001.200"
                      mono
                      disabled={!canUpdate}
                      hasError={Boolean(fieldErrors.npwp)}
                    />
                  </FormField>

                  <FormField
                    label="Status PKP (Pengusaha Kena Pajak)"
                    required
                    hint="Menentukan kewajiban pemungutan PPN pada Sales & Invoice"
                    error={fieldErrors.isPkp}
                    className="md:col-span-6"
                  >
                    <div className="min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center">
                      <RadioGroup
                        name="isPkp"
                        value={form.isPkp ? 'YA' : 'TIDAK'}
                        disabled={!canUpdate}
                        onChange={(val) => updateField('isPkp', val === 'YA')}
                        options={[
                          { value: 'YA', label: 'Ya (PKP)' },
                          { value: 'TIDAK', label: 'Tidak (Non-PKP)' },
                        ]}
                      />
                    </div>
                  </FormField>

                  <FormField
                    label="Nomor Pengukuhan PKP"
                    htmlFor="pkp-number"
                    required={form.isPkp}
                    hint={
                      form.isPkp
                        ? 'Wajib diisi sesuai Surat Pengukuhan PKP'
                        : 'Tidak berlaku karena Status PKP = Tidak'
                    }
                    error={fieldErrors.pkpNumber}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="pkp-number"
                      value={form.pkpNumber}
                      onChange={(e) => updateField('pkpNumber', e.target.value)}
                      placeholder={
                        form.isPkp ? 'Contoh: S-120PKP/WPJ.04/KP.0203/2022' : 'Hanya aktif jika PKP = Ya'
                      }
                      mono
                      disabled={!canUpdate || !form.isPkp}
                      hasError={Boolean(fieldErrors.pkpNumber)}
                    />
                  </FormField>
                </BlockGrid>

                <SectionDivider label="Alamat & Kontak Perpajakan" />

                <BlockGrid cols={12}>
                  <FormField
                    label="Alamat Pajak"
                    htmlFor="tax-address"
                    required
                    hint="Alamat terdaftar di DJP yang dicetak pada faktur & dokumen pajak"
                    error={fieldErrors.taxAddress}
                    className="md:col-span-12"
                  >
                    <div className="space-y-2">
                      <TextareaInput
                        id="tax-address"
                        rows={3}
                        value={form.taxAddress}
                        onChange={(e) => updateField('taxAddress', e.target.value)}
                        placeholder="Alamat lengkap sesuai kartu NPWP / SPPKP"
                        disabled={!canUpdate}
                        hasError={Boolean(fieldErrors.taxAddress)}
                      />
                      {canUpdate && (
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleCopyHqAddress}
                            leftIcon={<Copy className="w-3.5 h-3.5" />}
                          >
                            Salin dari Alamat Kantor Pusat
                          </Button>
                        </div>
                      )}
                    </div>
                  </FormField>

                  <FormField
                    label="Email Pajak"
                    htmlFor="tax-email"
                    hint="Opsional — email penerima e-Faktur, bukti potong, atau korespondensi pajak"
                    error={fieldErrors.taxEmail}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="tax-email"
                      type="email"
                      value={form.taxEmail}
                      onChange={(e) => updateField('taxEmail', e.target.value)}
                      placeholder="tax@perusahaan.id"
                      disabled={!canUpdate}
                      hasError={Boolean(fieldErrors.taxEmail)}
                    />
                  </FormField>

                  <div className="md:col-span-6 flex items-end">
                    <div className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#0D5C7A] shrink-0" />
                        Konsumsi otomatis ke 5 modul transaksi
                      </span>
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#0D5C7A]">
                        Snapshot v{record?.taxVersion ?? 1}
                      </span>
                    </div>
                  </div>
                </BlockGrid>

                {canUpdate && (
                  <>
                    <SectionDivider label="Konfirmasi Informasi Pajak" />
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <span className="text-xs text-slate-500">
                        {isDirty
                          ? 'Perubahan akan membuat versi snapshot pajak baru dan dicatat di Audit Log.'
                          : 'Informasi pajak aktif sudah tersimpan.'}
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
                          Simpan Informasi Pajak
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

      {activeTab === 'history' && (
        <div className="space-y-4">
          {/* Cross-Module Usage & Snapshot Resolver */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {CONSUMER_MODULE_LIST.map((mod) => {
                  const selected = simModule === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        setSimModule(mod.id);
                        resolveSnapshot(mod.id, simIssuedAtLocal);
                      }}
                      className={`text-left p-3 rounded-xl border transition-colors ${
                        selected
                          ? 'bg-[#EFF8FC] border-[#0D5C7A] text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0D5C7A]">{mod.label}</span>
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${
                            selected ? 'text-[#0D5C7A]' : 'text-emerald-600'
                          }`}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-snug">{mod.usage}</p>
                    </button>
                  );
                })}
              </div>

              <SectionDivider label="Simulasi Snapshot Dokumen Transaksi" />

              <BlockGrid cols={12}>
                <FormField
                  label="Modul Konsumen"
                  htmlFor="sim-module"
                  className="md:col-span-4"
                >
                  <SelectInput
                    id="sim-module"
                    value={simModule}
                    onChange={(e) => {
                      const nextMod = e.target.value as TaxConsumerModule;
                      setSimModule(nextMod);
                      resolveSnapshot(nextMod, simIssuedAtLocal);
                    }}
                  >
                    {CONSUMER_MODULE_LIST.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField
                  label="Tanggal Terbit Dokumen (Opsional)"
                  htmlFor="sim-issued-at"
                  hint="Kosongkan untuk snapshot pajak aktif terbaru; isi tanggal lama untuk verifikasi histori"
                  className="md:col-span-5"
                >
                  <TextInput
                    id="sim-issued-at"
                    type="datetime-local"
                    value={simIssuedAtLocal}
                    onChange={(e) => setSimIssuedAtLocal(e.target.value)}
                    mono
                  />
                </FormField>

                <div className="md:col-span-3 flex items-end gap-2 pb-[18px]">
                  <Button
                    type="button"
                    variant="primary"
                    leftIcon={<FileText className="w-3.5 h-3.5" />}
                    loading={simLoading}
                    onClick={() => resolveSnapshot(simModule, simIssuedAtLocal)}
                  >
                    Ambil Snapshot
                  </Button>
                  {simIssuedAtLocal && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setSimIssuedAtLocal('');
                        resolveSnapshot(simModule, '');
                      }}
                    >
                      Aktif Kini
                    </Button>
                  )}
                </div>
              </BlockGrid>

              {simSnapshot && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-[#0D5C7A]" />
                      <span className="text-xs font-bold text-slate-900">
                        Hasil Snapshot untuk Modul {simSnapshot.consumerModule || simModule}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CodeBadge code={`v${simSnapshot.taxVersion}`} />
                      <StatusBadge
                        label={simSnapshot.taxInfo.isPkp ? 'PKP (PPN Aktif)' : 'Non-PKP'}
                        tone={simSnapshot.taxInfo.isPkp ? 'success' : 'neutral'}
                      />
                    </div>
                  </div>
                  <DetailGrid cols={3}>
                    <DetailItem
                      label="Business"
                      value={`[${simSnapshot.businessCode}] ${simSnapshot.businessName}`}
                    />
                    <DetailItem
                      label="Nama Wajib Pajak (Snapshot)"
                      value={simSnapshot.taxInfo.taxpayerName}
                    />
                    <DetailItem
                      label="NPWP (Snapshot)"
                      value={formatNpwpDisplay(simSnapshot.taxInfo.npwp)}
                      mono
                    />
                    <DetailItem
                      label="Nomor Pengukuhan PKP"
                      value={simSnapshot.taxInfo.isPkp ? simSnapshot.taxInfo.pkpNumber : '-'}
                      mono
                    />
                    <DetailItem
                      label="Alamat Pajak (Snapshot)"
                      value={simSnapshot.taxInfo.taxAddress}
                    />
                    <DetailItem
                      label="Periode Berlaku Versi"
                      value={`${formatDateTime(simSnapshot.effectiveFrom)} — ${formatDateTime(
                        simSnapshot.effectiveTo
                      )}`}
                    />
                  </DetailGrid>
                </div>
              )}
            </div>
          </div>

          {/* Version History Table */}
          {canReadAudit ? (
            <DataTable
              data={versions}
              columns={versionColumns}
              rowKey={(row) => `${row.businessId}-v${row.taxVersion}`}
              loading={historyLoading}
              emptyTitle="Belum ada histori versi pajak"
              emptyDescription="Versi identitas pajak akan tampil di sini."
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-slate-600">
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                Role <strong className="font-semibold text-slate-900">{userRole}</strong> tidak memiliki izin membaca riwayat versi pajak secara lengkap, namun modul transaksi tetap dapat menggunakan endpoint snapshot pajak sesuai hak baca.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && canReadAudit && (
        <DataTable
          data={paginatedAuditLogs}
          columns={auditColumns}
          rowKey={(row) => row.id}
          loading={historyLoading}
          page={auditPage}
          pageSize={5}
          totalItems={auditLogs.length}
          onPageChange={setAuditPage}
          emptyTitle="Belum ada riwayat perubahan Informasi Pajak"
          emptyDescription="Setiap kali Informasi Pajak diperbarui dan disimpan, detail perubahan akan tercatat di Audit Log."
        />
      )}
    </div>
  );
}
