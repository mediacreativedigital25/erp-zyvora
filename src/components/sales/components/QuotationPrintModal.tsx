import React from 'react';
import { Printer } from 'lucide-react';
import { Button, Modal } from '../../ui';
import { formatIDR, QUOTATION_STATUS_META } from '../../../utils/quotationCalculator';
import type {
  QuotationDocumentHeader,
  QuotationRecord,
} from '../types/quotation.types';

interface QuotationPrintModalProps {
  quotation: QuotationRecord | null;
  documentHeader: QuotationDocumentHeader | null;
  onClose: () => void;
}

export function QuotationPrintModal({
  quotation,
  documentHeader,
  onClose,
}: QuotationPrintModalProps) {
  if (!quotation) return null;

  const companyName =
    documentHeader?.commercialName ||
    documentHeader?.businessName ||
    'PT ZYVORA ENTERPRISE INDONESIA';
  const addressText = documentHeader?.address
    ? [
        documentHeader.address.alamatLengkap,
        documentHeader.address.kabupatenKota,
        documentHeader.address.provinsi,
      ]
        .filter(Boolean)
        .join(', ')
    : 'Jakarta, Indonesia';
  const logoSrc =
    documentHeader?.logo?.viewUrl ||
    (documentHeader?.logo?.objectKey
      ? `/api/files/view?key=${encodeURIComponent(documentHeader.logo.objectKey)}`
      : null);

  return (
    <Modal
      open={Boolean(quotation)}
      onClose={onClose}
      title={`Pratinjau Dokumen Penawaran — ${quotation.quotationNumber}`}
      maxWidth="max-w-3xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
          <Button
            variant="primary"
            leftIcon={<Printer className="w-4 h-4" />}
            onClick={() => window.print()}
          >
            Cetak / Simpan PDF
          </Button>
        </div>
      }
    >
      {/* Customer-facing Quotation PDF layout — internalNotes is strictly excluded */}
      <div className="p-6 bg-white border border-slate-200 rounded-xl space-y-6 text-xs text-slate-800">
        {/* Header Branding */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            {logoSrc && (
              <img
                src={logoSrc}
                alt={companyName}
                className="w-12 h-12 object-contain rounded-lg border border-slate-100 p-1"
              />
            )}
            <div>
              <h2 className="text-base font-bold text-[#0D5C7A]">{companyName}</h2>
              <p className="text-slate-500 max-w-md">{addressText}</p>
              <p className="text-slate-500">
                {[
                  documentHeader?.contactEmail && `Email: ${documentHeader.contactEmail}`,
                  documentHeader?.contactPhone && `Telp: ${documentHeader.contactPhone}`,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
              {documentHeader?.taxInfo?.npwp && (
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  NPWP: {documentHeader.taxInfo.npwp}
                </p>
              )}
            </div>
          </div>

          <div className="text-right">
            <span className="inline-block px-3 py-1 bg-[#E6F4FA] text-[#0D5C7A] font-bold rounded-lg text-xs border border-sky-200">
              SURAT PENAWARAN HARGA
            </span>
            <p className="font-mono font-bold text-slate-900 mt-2 text-sm">
              {quotation.quotationNumber}
            </p>
            <p className="text-[11px] text-slate-500">
              Status: {QUOTATION_STATUS_META[quotation.status]?.label || quotation.status}
            </p>
          </div>
        </div>

        {/* Customer & Quotation Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Ditujukan Kepada:
            </p>
            <p className="font-bold text-slate-900 text-sm">
              {quotation.companyName || quotation.customerName}
            </p>
            <p className="text-slate-600">
              UP / PIC: <span className="font-medium">{quotation.customerContactName || '-'}</span>
            </p>
            <p className="text-slate-600">
              {[quotation.customerEmail, quotation.customerPhone].filter(Boolean).join(' • ')}
            </p>
            {quotation.customerAddress && (
              <p className="text-slate-500">{quotation.customerAddress}</p>
            )}
          </div>

          <div className="space-y-1 sm:text-right">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Informasi Penawaran &amp; Proyek:
            </p>
            <p className="font-bold text-slate-900">{quotation.projectTitle}</p>
            <p className="font-mono text-slate-700">
              Tanggal Penawaran: {quotation.quotationDate}
            </p>
            <p className="font-mono font-semibold text-[#0D5C7A]">
              Berlaku Sampai: {quotation.validUntil}
            </p>
            {quotation.eventStartDate && (
              <p className="text-slate-600">
                Pelaksanaan: {quotation.eventStartDate}
                {quotation.eventEndDate && quotation.eventEndDate !== quotation.eventStartDate
                  ? ` s.d. ${quotation.eventEndDate}`
                  : ''}
                {(quotation.eventStartTime || quotation.eventEndTime) && (
                  <span className="font-mono">
                    {' '}
                    ({quotation.eventStartTime || '--:--'} - {quotation.eventEndTime || '--:--'})
                  </span>
                )}
                {quotation.eventDuration ? ` • ${quotation.eventDuration}` : ''}
              </p>
            )}
            {quotation.eventParticipantCount !== undefined &&
              quotation.eventParticipantCount !== '' && (
                <p className="text-slate-600">
                  Jumlah Peserta: <span className="font-semibold">{quotation.eventParticipantCount} Orang</span>
                </p>
              )}
            {(quotation.projectLocation ||
              quotation.eventAddressDetail ||
              quotation.eventVillage ||
              quotation.eventDistrict ||
              quotation.eventRegency ||
              quotation.eventProvince) && (
              <p className="text-slate-500">
                Lokasi:{' '}
                {[
                  quotation.projectLocation,
                  quotation.eventAddressDetail,
                  quotation.eventVillage ? `Desa/Kel. ${quotation.eventVillage}` : '',
                  quotation.eventDistrict ? `Kec. ${quotation.eventDistrict}` : '',
                  quotation.eventRegency,
                  quotation.eventProvince,
                  quotation.eventPostalCode,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
            {quotation.eventLocationNotes && (
              <p className="text-[11px] text-slate-500 italic">
                Catatan Lokasi: {quotation.eventLocationNotes}
              </p>
            )}
          </div>
        </div>

        {/* Item Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-[11px]">
                <th className="p-2.5 w-8">No</th>
                <th className="p-2.5">Produk / Layanan</th>
                <th className="p-2.5 text-center">Qty</th>
                <th className="p-2.5 text-center">Satuan</th>
                <th className="p-2.5 text-right">Harga Satuan</th>
                <th className="p-2.5 text-right">Diskon</th>
                <th className="p-2.5 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quotation.items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="p-2.5 font-mono text-slate-500">{idx + 1}</td>
                  <td className="p-2.5">
                    <p className="font-semibold text-slate-900">{item.itemName}</p>
                    {item.description && (
                      <p className="text-[11px] text-slate-500 mt-0.5">{item.description}</p>
                    )}
                  </td>
                  <td className="p-2.5 text-center font-mono">{item.quantity}</td>
                  <td className="p-2.5 text-center">{item.unit}</td>
                  <td className="p-2.5 text-right font-mono">{formatIDR(item.unitPrice)}</td>
                  <td className="p-2.5 text-right font-mono text-slate-500">
                    {item.discountAmount > 0 ? formatIDR(item.discountAmount) : '-'}
                  </td>
                  <td className="p-2.5 text-right font-mono font-semibold text-slate-900">
                    {formatIDR(item.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary & Terms */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 pt-2">
          <div className="sm:col-span-7 space-y-3 text-[11px]">
            {quotation.paymentTerms.length > 0 && (
              <div>
                <p className="font-bold text-slate-800 mb-1">
                  Syarat Pembayaran ({quotation.paymentMethod}):
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                  {quotation.paymentTerms.map((term) => (
                    <li key={term.id}>
                      <span className="font-semibold">{term.label}</span> —{' '}
                      {term.type === 'PERCENT' ? `${term.value}%` : formatIDR(term.value)}
                      {term.dueCondition ? ` (${term.dueCondition})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {quotation.scheduleNotes && (
              <div>
                <p className="font-bold text-slate-800 mb-0.5">Jadwal Pelaksanaan:</p>
                <p className="text-slate-600">{quotation.scheduleNotes}</p>
              </div>
            )}

            {quotation.customerNotes && (
              <div>
                <p className="font-bold text-slate-800 mb-0.5">Catatan:</p>
                <p className="text-slate-600 whitespace-pre-line">{quotation.customerNotes}</p>
              </div>
            )}
          </div>

          <div className="sm:col-span-5 space-y-1.5 text-xs border border-slate-200 rounded-lg p-3.5 bg-slate-50/60">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-mono">{formatIDR(quotation.subtotal)}</span>
            </div>
            {quotation.globalDiscountAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Diskon Global:</span>
                <span className="font-mono text-amber-700">
                  - {formatIDR(quotation.globalDiscountAmount)}
                </span>
              </div>
            )}
            {(quotation.additionalCosts || []).map((c) => (
              <div key={c.id} className="flex justify-between text-slate-600">
                <span>{c.name}:</span>
                <span className="font-mono">{formatIDR(c.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between text-slate-600">
              <span>DPP:</span>
              <span className="font-mono">{formatIDR(quotation.dpp)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Pajak:</span>
              <span className="font-mono">{formatIDR(quotation.taxAmount)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#0D5C7A] border-t border-slate-200 pt-2 mt-2">
              <span>Grand Total:</span>
              <span className="font-mono">{formatIDR(quotation.grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Signature Block */}
        <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-6 text-[11px] text-slate-600">
          <div>
            <p>Disetujui oleh Pelanggan,</p>
            <div className="h-14" />
            <p className="font-bold text-slate-800">
              ( {quotation.customerContactName || quotation.customerName} )
            </p>
          </div>
          <div className="text-right">
            <p>Hormat kami, {companyName}</p>
            <div className="h-14" />
            <p className="font-bold text-slate-800">
              ( {quotation.salesPersonName || 'PIC Sales'} )
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
