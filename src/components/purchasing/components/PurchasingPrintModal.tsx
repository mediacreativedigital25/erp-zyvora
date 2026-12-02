import React from 'react';
import { Printer } from 'lucide-react';
import { Button, Modal } from '../../ui';
import { formatIDR } from '../../../utils/quotationCalculator';
import {
  BILL_STATUS_META,
  GR_STATUS_META,
  PO_STATUS_META,
  PR_STATUS_META,
  SUPPLIER_PAYMENT_STATUS_META,
  type GoodsReceiptRecord,
  type PurchaseOrderRecord,
  type PurchaseRequisitionRecord,
  type PurchasingDocumentHeader,
  type SupplierPaymentRecord,
  type VendorBillRecord,
} from '../types/purchasing.types';

export type PrintablePurchasingDoc =
  | { type: 'PR'; doc: PurchaseRequisitionRecord }
  | { type: 'PO'; doc: PurchaseOrderRecord }
  | { type: 'GR'; doc: GoodsReceiptRecord }
  | { type: 'BILL'; doc: VendorBillRecord }
  | { type: 'PAYMENT'; doc: SupplierPaymentRecord };

interface PurchasingPrintModalProps {
  target: PrintablePurchasingDoc | null;
  documentHeader: PurchasingDocumentHeader | null;
  onClose: () => void;
}

export function PurchasingPrintModal({
  target,
  documentHeader,
  onClose,
}: PurchasingPrintModalProps) {
  if (!target) return null;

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

  const docTitle =
    target.type === 'PR'
      ? 'PERMINTAAN PEMBELIAN (PR)'
      : target.type === 'PO'
      ? 'SURAT PESANAN PEMBELIAN (PO)'
      : target.type === 'GR'
      ? 'BUKTI PENERIMAAN BARANG (GRN)'
      : target.type === 'BILL'
      ? 'TAGIHAN PEMBELIAN (VENDOR BILL)'
      : 'BUKTI PEMBAYARAN SUPPLIER';

  const docNumber =
    target.type === 'PR' ? target.doc.requisitionNumber : target.doc.code;

  const statusLabel =
    target.type === 'PR'
      ? PR_STATUS_META[target.doc.status]?.label || target.doc.status
      : target.type === 'PO'
      ? PO_STATUS_META[target.doc.status]?.label || target.doc.status
      : target.type === 'GR'
      ? GR_STATUS_META[target.doc.status]?.label || target.doc.status
      : target.type === 'BILL'
      ? BILL_STATUS_META[target.doc.status]?.label || target.doc.status
      : SUPPLIER_PAYMENT_STATUS_META[target.doc.status]?.label || target.doc.status;

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Pratinjau Dokumen — ${docNumber}`}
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
      <div className="p-6 bg-white border border-slate-200 rounded-xl space-y-6 text-xs text-slate-800">
        {/* Header Perusahaan */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            {logoSrc && (
              <img
                src={logoSrc}
                alt={companyName}
                referrerPolicy="no-referrer"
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
              {docTitle}
            </span>
            <p className="font-mono font-bold text-slate-900 mt-2 text-sm">{docNumber}</p>
            <p className="text-[11px] text-slate-500">Status: {statusLabel}</p>
          </div>
        </div>

        {/* Metadata Dokumen */}
        {target.type === 'PR' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">Informasi Pemohon:</p>
              <p className="font-bold text-slate-900 text-sm">{target.doc.requesterName}</p>
              <p className="text-slate-600">
                Departemen: <span className="font-medium">{target.doc.departmentName || '-'}</span>
              </p>
              <p className="text-slate-600">
                Gudang Tujuan: <span className="font-medium">{target.doc.warehouseName || '-'}</span>
              </p>
              {target.doc.suggestedSupplierName && (
                <p className="text-slate-600">
                  Rekomendasi Supplier:{' '}
                  <span className="font-medium">{target.doc.suggestedSupplierName}</span>
                </p>
              )}
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Jadwal &amp; Keperluan:</p>
              <p className="font-bold text-slate-900">{target.doc.purposeTitle}</p>
              <p className="font-mono text-slate-700">Tgl Permintaan: {target.doc.requestDate}</p>
              <p className="font-mono font-semibold text-[#0D5C7A]">
                Tgl Dibutuhkan: {target.doc.neededDate}
              </p>
              {target.doc.convertedToPoCode && (
                <p className="font-mono text-emerald-700">Ref PO: {target.doc.convertedToPoCode}</p>
              )}
            </div>
          </div>
        )}

        {target.type === 'PO' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">Kepada Supplier:</p>
              <p className="font-bold text-slate-900 text-sm">{target.doc.supplierName}</p>
              {target.doc.supplierContactName && (
                <p className="text-slate-600">UP / PIC: {target.doc.supplierContactName}</p>
              )}
              {target.doc.supplierPhone && (
                <p className="text-slate-600 font-mono">Telp: {target.doc.supplierPhone}</p>
              )}
              <p className="text-slate-600">
                Kirim ke Gudang: <span className="font-medium">{target.doc.warehouseName || '-'}</span>
              </p>
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Detail Pesanan:</p>
              <p className="font-mono text-slate-700">Tgl Pesanan: {target.doc.orderDate}</p>
              <p className="font-mono font-semibold text-[#0D5C7A]">
                Estimasi Tiba: {target.doc.expectedDeliveryDate}
              </p>
              <p className="text-slate-600">Syarat Pembayaran: {target.doc.paymentTerms}</p>
              {target.doc.requisitionCode && (
                <p className="font-mono text-slate-600">Ref PR: {target.doc.requisitionCode}</p>
              )}
            </div>
          </div>
        )}

        {target.type === 'GR' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">Diterima Dari Supplier:</p>
              <p className="font-bold text-slate-900 text-sm">{target.doc.supplierName}</p>
              <p className="text-slate-600 font-mono">Ref PO: {target.doc.purchaseOrderCode}</p>
              <p className="text-slate-600">
                No. Surat Jalan Supplier:{' '}
                <span className="font-mono font-medium">{target.doc.deliveryNoteNumber || '-'}</span>
              </p>
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Lokasi &amp; Penerima:</p>
              <p className="font-bold text-slate-900">{target.doc.warehouseName}</p>
              <p className="font-mono text-slate-700">Tgl Terima: {target.doc.receiptDate}</p>
              <p className="text-slate-600">Kurir: {target.doc.courierName || '-'}</p>
              <p className="text-slate-600">Pemeriksa: {target.doc.receiverName}</p>
            </div>
          </div>
        )}

        {target.type === 'BILL' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">Tagihan Dari Supplier:</p>
              <p className="font-bold text-slate-900 text-sm">{target.doc.supplierName}</p>
              <p className="text-slate-600 font-mono">
                No. Faktur Supplier: {target.doc.vendorInvoiceNumber}
              </p>
              <p className="text-slate-600 font-mono">
                Ref GR / PO: {target.doc.goodsReceiptCode} / {target.doc.purchaseOrderCode}
              </p>
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Status Keuangan &amp; Tempo:</p>
              <p className="font-mono text-slate-700">Tgl Tagihan: {target.doc.billDate}</p>
              <p className="font-mono font-semibold text-[#0D5C7A]">
                Jatuh Tempo: {target.doc.dueDate}
              </p>
              <p className="font-mono text-slate-700">No. Utang (Keuangan): {target.doc.payableCode}</p>
            </div>
          </div>
        )}

        {target.type === 'PAYMENT' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">Dibayarkan Kepada:</p>
              <p className="font-bold text-slate-900 text-sm">{target.doc.supplierName}</p>
              <p className="text-slate-600 font-mono">
                Ref Utang / Tagihan: {target.doc.payableCode}
                {target.doc.billCode ? ` (${target.doc.billCode})` : ''}
              </p>
              <p className="text-slate-600 font-mono">
                No. Faktur Supplier: {target.doc.vendorInvoiceNumber || '-'}
              </p>
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Detail Pembayaran:</p>
              <p className="font-mono text-slate-700">Tgl Bayar: {target.doc.paymentDate}</p>
              <p className="text-slate-700">
                Sumber Dana: <span className="font-semibold">{target.doc.accountName}</span>
              </p>
              <p className="text-slate-600">
                Metode: {target.doc.paymentMethod}
                {target.doc.referenceNumber ? ` • Ref: ${target.doc.referenceNumber}` : ''}
              </p>
            </div>
          </div>
        )}

        {/* Tabel Rincian Item */}
        {target.type !== 'PAYMENT' && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            {target.type === 'PR' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 w-10">NO</th>
                    <th className="px-3 py-2.5">ITEM / DESKRIPSI</th>
                    <th className="px-3 py-2.5 text-center">QTY</th>
                    <th className="px-3 py-2.5">SATUAN</th>
                    <th className="px-3 py-2.5 text-right">EST. HARGA</th>
                    <th className="px-3 py-2.5 text-right">EST. SUBTOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {target.doc.items.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{it.itemName}</td>
                      <td className="px-3 py-2.5 text-center font-mono">{it.quantity}</td>
                      <td className="px-3 py-2.5">{it.unit}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {formatIDR(it.estimatedUnitPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {formatIDR(it.estimatedSubtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {target.type === 'PO' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 w-10">NO</th>
                    <th className="px-3 py-2.5">NAMA BARANG / JASA</th>
                    <th className="px-3 py-2.5 text-center">QTY</th>
                    <th className="px-3 py-2.5">SATUAN</th>
                    <th className="px-3 py-2.5 text-right">HARGA SATUAN</th>
                    <th className="px-3 py-2.5 text-right">DISKON</th>
                    <th className="px-3 py-2.5 text-right">SUBTOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {target.doc.items.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{it.itemName}</td>
                      <td className="px-3 py-2.5 text-center font-mono">{it.quantity}</td>
                      <td className="px-3 py-2.5">{it.unit}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {formatIDR(it.unitPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-500">
                        {formatIDR(it.discountAmount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {formatIDR(it.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {target.type === 'GR' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 w-10">NO</th>
                    <th className="px-3 py-2.5">NAMA BARANG</th>
                    <th className="px-3 py-2.5 text-center">QTY PO</th>
                    <th className="px-3 py-2.5 text-center">DITERIMA</th>
                    <th className="px-3 py-2.5">SATUAN</th>
                    <th className="px-3 py-2.5">KONDISI</th>
                    <th className="px-3 py-2.5">CATATAN QC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {target.doc.items.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{it.itemName}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-slate-500">
                        {it.orderedQty}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold text-[#0D5C7A]">
                        {it.receivedNowQty}
                      </td>
                      <td className="px-3 py-2.5">{it.unit}</td>
                      <td className="px-3 py-2.5 font-semibold">{it.condition}</td>
                      <td className="px-3 py-2.5 text-slate-600">{it.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {target.type === 'BILL' && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[11px] uppercase text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 w-10">NO</th>
                    <th className="px-3 py-2.5">NAMA BARANG</th>
                    <th className="px-3 py-2.5 text-center">QTY</th>
                    <th className="px-3 py-2.5">SATUAN</th>
                    <th className="px-3 py-2.5 text-right">HARGA SATUAN</th>
                    <th className="px-3 py-2.5 text-right">SUBTOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {target.doc.items.map((it, idx) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{it.itemName}</td>
                      <td className="px-3 py-2.5 text-center font-mono">{it.quantity}</td>
                      <td className="px-3 py-2.5">{it.unit}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {formatIDR(it.unitPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {formatIDR(it.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Ringkasan Nominal */}
        {target.type === 'PR' && (
          <div className="flex justify-end">
            <div className="w-72 border border-slate-200 rounded-lg p-3 bg-slate-50 space-y-1.5">
              <div className="flex items-center justify-between pt-1.5 font-bold text-slate-900 text-sm">
                <span>Estimasi Total:</span>
                <span className="font-mono text-[#0D5C7A]">
                  {formatIDR(target.doc.estimatedTotal)}
                </span>
              </div>
            </div>
          </div>
        )}

        {(target.type === 'PO' || target.type === 'BILL') && (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-sm text-slate-600">
              <p className="font-semibold text-slate-800 mb-1">Catatan:</p>
              <p>{target.doc.notes || '-'}</p>
            </div>
            <div className="w-72 border border-slate-200 rounded-lg p-3 bg-slate-50 space-y-1.5">
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal:</span>
                <span className="font-mono">{formatIDR(target.doc.subtotal)}</span>
              </div>
              {target.doc.discountAmount > 0 && (
                <div className="flex items-center justify-between text-slate-600">
                  <span>Diskon:</span>
                  <span className="font-mono text-rose-600">
                    -{formatIDR(target.doc.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600">
                <span>PPN ({target.doc.taxRate}%):</span>
                <span className="font-mono">{formatIDR(target.doc.taxAmount)}</span>
              </div>
              {target.doc.shippingCost > 0 && (
                <div className="flex items-center justify-between text-slate-600">
                  <span>Ongkos Kirim:</span>
                  <span className="font-mono">{formatIDR(target.doc.shippingCost)}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-900 text-sm">
                <span>Grand Total:</span>
                <span className="font-mono text-[#0D5C7A]">
                  {formatIDR(target.doc.grandTotal)}
                </span>
              </div>
              {target.type === 'BILL' && (
                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>Sudah Dibayar:</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatIDR(target.doc.paidAmount)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {target.type === 'PAYMENT' && (
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2">
            <div className="flex justify-between text-sm font-bold text-slate-900">
              <span>Nominal Dibayarkan:</span>
              <span className="font-mono text-[#0D5C7A]">{formatIDR(target.doc.amount)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600">
              <span>Kode Mutasi Kas &amp; Bank:</span>
              <span className="font-mono">{target.doc.transactionCode}</span>
            </div>
            {target.doc.notes && (
              <p className="text-xs text-slate-600 pt-1 border-t border-slate-200">
                Catatan: {target.doc.notes}
              </p>
            )}
          </div>
        )}

        {/* Tanda Tangan */}
        <div className="grid grid-cols-2 gap-8 pt-6 border-t border-slate-200 text-center">
          <div>
            <p className="text-slate-500 mb-12">
              {target.type === 'GR'
                ? 'Diserahkan Oleh (Pengantar),'
                : target.type === 'PAYMENT'
                ? 'Dibayarkan Oleh (Keuangan),'
                : 'Dibuat Oleh,'}
            </p>
            <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5 inline-block min-w-[160px]">
              {target.type === 'PR'
                ? target.doc.requesterName
                : target.type === 'PO'
                ? target.doc.buyerName
                : target.type === 'GR'
                ? target.doc.courierName || 'Kurir Supplier'
                : target.doc.createdBy}
            </p>
          </div>
          <div>
            <p className="text-slate-500 mb-12">
              {target.type === 'PR'
                ? 'Disetujui Oleh,'
                : target.type === 'PO'
                ? 'Disetujui / Supplier,'
                : target.type === 'GR'
                ? 'Diterima & Diperiksa Oleh,'
                : target.type === 'BILL'
                ? 'Verifikasi Keuangan,'
                : 'Diterima Oleh (Supplier),'}
            </p>
            <p className="font-semibold text-slate-900 border-t border-slate-300 pt-1.5 inline-block min-w-[160px]">
              {target.type === 'PO' || target.type === 'PAYMENT'
                ? target.doc.supplierName
                : target.type === 'GR'
                ? target.doc.receiverName
                : 'Finance / Accounting'}
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
