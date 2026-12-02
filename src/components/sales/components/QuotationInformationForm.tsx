import React, { useMemo } from 'react';
import { Clock, Lock } from 'lucide-react';
import {
  Card,
  FormField,
  SelectInput,
  StatusBadge,
  TextInput,
} from '../../ui';
import {
  QUOTATION_STATUS_META,
  QUOTATION_STATUS_TRANSITIONS,
} from '../../../utils/quotationCalculator';
import type {
  EmployeeOption,
  QuotationBusinessConfig,
  QuotationFormData,
  QuotationStatus,
  QuotationStatusHistoryEntry,
} from '../types/quotation.types';
import { SearchableSelect } from './SearchableSelect';

interface QuotationInformationFormProps {
  data: QuotationFormData;
  isEditMode: boolean;
  employees: EmployeeOption[];
  config: QuotationBusinessConfig | null;
  errors: Record<string, string>;
  statusHistory?: QuotationStatusHistoryEntry[];
  onChange: (patch: Partial<QuotationFormData>) => void;
}

export function QuotationInformationForm({
  data,
  isEditMode,
  employees,
  config,
  errors,
  statusHistory = [],
  onChange,
}: QuotationInformationFormProps) {
  const canEditDate = config?.permissions?.canEditDate ?? false;
  const canApprove = config?.permissions?.canApprove ?? false;

  const activeSalesOptions = useMemo(
    () =>
      employees
        .filter((e) => e.status === 'ACTIVE')
        .map((emp) => ({
          value: emp.id,
          label: emp.fullName,
          code: emp.salesCode || emp.nik,
          subtitle: `${emp.position || 'Sales'} • ${emp.department || 'Operasional'}`,
        })),
    [employees]
  );

  const availableStatuses = useMemo(() => {
    if (!isEditMode) {
      return ['DRAFT'] as QuotationStatus[];
    }
    const transitions = QUOTATION_STATUS_TRANSITIONS[data.status] || [data.status];
    return transitions.filter((status) => {
      if ((status === 'APPROVED' || status === 'REJECTED') && status !== data.status) {
        return canApprove;
      }
      return true;
    });
  }, [isEditMode, data.status, canApprove]);

  const statusMeta = QUOTATION_STATUS_META[data.status] || QUOTATION_STATUS_META.DRAFT;

  return (
    <div className="space-y-5">
      <Card
        title="Informasi Dokumen Penawaran"
        subtitle="Nomor penawaran dibuat otomatis oleh sistem secara unik dan tidak berubah saat dokumen diedit."
        actions={<StatusBadge label={statusMeta.label} tone={statusMeta.tone} />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <FormField
              label="Nomor Penawaran"
              required
              hint={
                isEditMode
                  ? 'Nomor permanen dan tidak dapat diubah.'
                  : 'Otomatis format SOYYYYMMXXXXX (cth: SO20261100001), reset setiap bulan.'
              }
            >
              <div className="relative">
                <TextInput
                  value={data.quotationNumber}
                  readOnly
                  disabled
                  mono
                  className="pr-8 bg-slate-50 font-semibold text-[#0D5C7A]"
                />
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </FormField>

            <FormField
              label="Tanggal Penawaran"
              required
              error={errors.quotationDate}
              hint={
                canEditDate
                  ? 'Dapat disesuaikan sesuai kebijakan penjualan.'
                  : 'Default tanggal hari ini (butuh izin Admin/Owner untuk mengubah).'
              }
            >
              <TextInput
                type="date"
                value={data.quotationDate}
                disabled={!canEditDate}
                hasError={Boolean(errors.quotationDate)}
                onChange={(e) => onChange({ quotationDate: e.target.value })}
              />
            </FormField>

            <FormField
              label="Berlaku Sampai"
              required
              error={errors.validUntil}
              hint="Batas akhir validitas penawaran harga."
            >
              <TextInput
                type="date"
                value={data.validUntil}
                min={data.quotationDate || undefined}
                hasError={Boolean(errors.validUntil)}
                onChange={(e) => onChange({ validUntil: e.target.value })}
              />
            </FormField>

            <FormField
              label="PIC Sales"
              required
              error={errors.salesPersonId}
              hint="Hanya menampilkan karyawan aktif dari modul HR & Payroll."
            >
              <SearchableSelect
                value={data.salesPersonId}
                hasError={Boolean(errors.salesPersonId)}
                placeholder="Pilih PIC Sales..."
                searchPlaceholder="Cari nama atau kode sales..."
                emptyText="Tidak ada karyawan aktif ditemukan."
                options={activeSalesOptions}
                onChange={(val) => {
                  const chosen = employees.find((e) => e.id === val);
                  onChange({
                    salesPersonId: val,
                    salesPersonName: chosen?.fullName || '',
                  });
                }}
              />
            </FormField>

            <FormField
              label="Status Penawaran"
              error={errors.status}
              hint={
                isEditMode
                  ? 'Perubahan status mengikuti alur kerja & hak akses pengguna.'
                  : 'Status awal penawaran baru adalah Draft.'
              }
            >
              <SelectInput
                value={data.status}
                disabled={!isEditMode}
                hasError={Boolean(errors.status)}
                onChange={(e) => onChange({ status: e.target.value as QuotationStatus })}
              >
                {availableStatuses.map((st) => (
                  <option key={st} value={st}>
                    {QUOTATION_STATUS_META[st]?.label || st}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              label="Referensi Penawaran"
              hint="Opsional — Nomor RFQ atau dokumen permintaan pelanggan."
            >
              <TextInput
                value={data.referenceNumber}
                placeholder="cth: RFQ-CUST-2026/11"
                onChange={(e) => onChange({ referenceNumber: e.target.value })}
              />
            </FormField>
          </div>
      </Card>

      {isEditMode && statusHistory.length > 0 && (
        <Card
          title="Riwayat Status Penawaran"
          subtitle="Jejak perubahan status dokumen sesuai alur persetujuan."
        >
          <div className="space-y-2.5">
              {statusHistory.map((entry) => {
                const meta = QUOTATION_STATUS_META[entry.toStatus];
                return (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2 px-3 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <StatusBadge label={meta?.label || entry.toStatus} tone={meta?.tone || 'neutral'} />
                      <span className="text-slate-700 font-medium">{entry.notes}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-tabular">
                      {entry.changedBy} ({entry.changedByRole}) •{' '}
                      {new Date(entry.changedAt).toLocaleString('id-ID')}
                    </div>
                  </div>
                );
              })}
            </div>
        </Card>
      )}
    </div>
  );
}
