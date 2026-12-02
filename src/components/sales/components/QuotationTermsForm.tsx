import React, { useRef, useState } from 'react';
import {
  Calendar,
  CreditCard,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button, Card } from '../../ui';
import { formatIDR } from '../../../utils/quotationCalculator';
import type {
  CustomerOption,
  QuotationAttachment,
  QuotationBusinessConfig,
  QuotationFormData,
} from '../types/quotation.types';

interface QuotationTermsFormProps {
  data: QuotationFormData;
  selectedCustomer: CustomerOption | null;
  grandTotal: number;
  tenantId: string;
  businessId: string;
  config: QuotationBusinessConfig | null;
  onChange: (patch: Partial<QuotationFormData>) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function QuotationTermsForm({
  data,
  selectedCustomer,
  grandTotal,
  tenantId,
  businessId,
  config,
  onChange,
}: QuotationTermsFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const canViewInternalNotes = config?.permissions?.canViewInternalNotes ?? true;
  const terms = data.paymentTerms || [];

  const displayPaymentTerm =
    selectedCustomer?.paymentTerm ||
    (terms.length > 0 ? terms.map((t) => t.label).join(' • ') : '-');
  const displayPaymentMethod =
    selectedCustomer?.preferredPaymentMethod || data.paymentMethod || '-';
  const displayCreditLimit =
    selectedCustomer?.creditLimit !== undefined
      ? formatIDR(selectedCustomer.creditLimit)
      : '-';
  const displayPriceCategory = selectedCustomer?.priceCategory || '-';
  const displayTaxAndCurrency = [
    selectedCustomer?.taxStatus || (config?.isPkp ? 'PKP' : 'Non-PKP'),
    selectedCustomer?.defaultCurrency || config?.currency || 'IDR',
  ]
    .filter(Boolean)
    .join(' • ');
  const displayCustomerNotes =
    selectedCustomer?.specialInstructions || data.customerNotes || '';
  const displayInternalNotes =
    selectedCustomer?.internalNotes || data.internalNotes || '';

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    setUploadError(null);
    setUploading(true);

    try {
      const uploaded: QuotationAttachment[] = [];
      for (const file of selectedFiles) {
        if (file.size > 10 * 1024 * 1024) {
          throw new Error(`File "${file.name}" melebihi ukuran maksimal 10 MB.`);
        }
        const formData = new FormData();
        formData.append('file', file);
        formData.append('module', 'Sales Quotation');
        formData.append('entityCode', data.quotationNumber || 'draft');
        formData.append('category', 'quotation-attachments');

        const res = await fetch('/api/files/upload', {
          method: 'POST',
          headers: {
            'x-tenant-id': tenantId,
            'x-business-id': businessId,
          },
          body: formData,
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload.error || `Gagal mengunggah "${file.name}".`);
        }
        uploaded.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...payload.data,
        });
      }

      onChange({
        attachments: [...(data.attachments || []), ...uploaded],
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah lampiran.');
    } finally {
      setUploading(false);
    }
  }

  function handleRemoveAttachment(id: string) {
    onChange({
      attachments: (data.attachments || []).filter((a) => a.id !== id),
    });
  }

  return (
    <div className="space-y-5">
      {/* Ketentuan Pelanggan (Read-only dari Master Customer) */}
      <Card
        title="Ketentuan Pembayaran & Catatan Pelanggan"
        subtitle="Ditampilkan otomatis sesuai ketentuan yang telah didaftarkan pada profil Customer."
        actions={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D5C7A]" />
            Tersetting dari Master Customer
          </span>
        }
      >
        {!data.customerId ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-6 px-4 text-center text-xs text-slate-500">
            Pilih pelanggan terlebih dahulu pada bagian <strong>Pelanggan &amp; Proyek</strong> untuk menampilkan ketentuan pembayaran, batas kredit, dan catatan yang sudah terdaftar pada data customer.
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="text-[11px] text-slate-500 block mb-1">
                  Syarat / Term Pembayaran
                </span>
                <span className="text-xs font-bold text-slate-900">
                  {displayPaymentTerm}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="text-[11px] text-slate-500 block mb-1 flex items-center gap-1">
                  <CreditCard className="w-3 h-3" /> Metode Pembayaran
                </span>
                <span className="text-xs font-bold text-slate-900">
                  {displayPaymentMethod}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="text-[11px] text-slate-500 block mb-1">
                  Batas Kredit (Credit Limit)
                </span>
                <span className="text-xs font-mono font-bold text-slate-900">
                  {displayCreditLimit}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="text-[11px] text-slate-500 block mb-1">
                  Kategori Harga &amp; Pajak
                </span>
                <span className="text-xs font-semibold text-slate-900">
                  {displayPriceCategory}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  {displayTaxAndCurrency}
                </span>
              </div>
            </div>

            {terms.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-3.5 py-2 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  Rincian Termin Pembayaran Customer
                </div>
                <div className="divide-y divide-slate-100">
                  {terms.map((term) => {
                    const nominal =
                      term.type === 'PERCENT'
                        ? Math.round((grandTotal * (Number(term.value) || 0)) / 100)
                        : Number(term.value) || 0;
                    return (
                      <div
                        key={term.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs bg-white"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{term.label}</span>
                          {term.dueCondition && (
                            <span className="text-[11px] text-slate-500 ml-2">
                              ({term.dueCondition})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="text-slate-500">
                            {term.type === 'PERCENT' ? `${term.value}%` : formatIDR(term.value)}
                          </span>
                          <span className="font-semibold text-[#0D5C7A]">
                            {formatIDR(nominal)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {data.customerType === 'EVENT' && (
              <div className="rounded-xl border border-sky-200/80 bg-[#E6F4FA]/50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#0D5C7A]">
                <Calendar className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div>
                    Jadwal Pelaksanaan Event:{' '}
                    <strong>
                      {data.eventStartDate
                        ? `${data.eventStartDate}${
                            data.eventEndDate && data.eventEndDate !== data.eventStartDate
                              ? ` s.d. ${data.eventEndDate}`
                              : ''
                          }`
                        : 'Belum ditentukan pada Identitas Event'}
                    </strong>
                    {(data.eventStartTime || data.eventEndTime || data.eventDuration) && (
                      <span className="ml-2 font-mono">
                        ({data.eventStartTime || '--:--'} - {data.eventEndTime || '--:--'}
                        {data.eventDuration ? ` • ${data.eventDuration}` : ''})
                      </span>
                    )}
                    {data.eventParticipantCount !== undefined &&
                      data.eventParticipantCount !== '' && (
                        <span className="ml-2">
                          • <strong>{data.eventParticipantCount} Peserta</strong>
                        </span>
                      )}
                  </div>
                  {(data.projectLocation || data.eventRegency || data.eventProvince) && (
                    <div className="text-[11px] text-[#0D5C7A]/90">
                      Lokasi:{' '}
                      {[
                        data.projectLocation,
                        data.eventAddressDetail,
                        data.eventVillage ? `Desa/Kel. ${data.eventVillage}` : '',
                        data.eventDistrict ? `Kec. ${data.eventDistrict}` : '',
                        data.eventRegency,
                        data.eventProvince,
                        data.eventPostalCode,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Instruksi Khusus / Catatan untuk Customer
                  </span>
                  <span className="text-[10px] text-slate-400">Ditampilkan di PDF</span>
                </div>
                <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {displayCustomerNotes || 'Tidak ada instruksi khusus yang didaftarkan.'}
                </p>
              </div>

              {canViewInternalNotes && (
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-700" />
                      Catatan Internal Pelanggan
                    </span>
                    <span className="text-[10px] text-amber-700">Dikecualikan dari PDF</span>
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                    {displayInternalNotes || 'Tidak ada catatan internal yang didaftarkan.'}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                Perubahan syarat pembayaran, batas kredit, atau instruksi pelanggan dilakukan melalui master <strong>CRM &gt; Pelanggan</strong>.
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Lampiran Pendukung */}
      <Card
        title="Lampiran Dokumen Pendukung"
        subtitle="Unggah brief proyek, spesifikasi teknis, atau dokumen permintaan pelanggan (PDF, DOCX, JPG, PNG, maks. 10 MB)."
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
              onChange={handleFilesSelected}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              leftIcon={
                uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )
              }
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? 'Mengunggah...' : 'Upload Lampiran'}
            </Button>
          </>
        }
      >
        {uploadError && (
          <div className="mb-3 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {uploadError}
          </div>
        )}

        {(data.attachments || []).length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada lampiran diunggah.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {data.attachments.map((att) => {
              const viewHref =
                att.viewUrl ||
                (att.objectKey ? `/api/files/view?key=${encodeURIComponent(att.objectKey)}` : undefined);

              return (
                <div
                  key={att.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#0D5C7A] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {att.fileName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {formatBytes(att.fileSize)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {viewHref && (
                      <a
                        href={viewHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 h-7 text-[11px] font-medium text-[#0D5C7A] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Lihat
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveAttachment(att.id)}
                      className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50"
                      title="Hapus lampiran"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
