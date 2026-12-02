import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CreditCard,
  FileCheck2,
  Package,
  Search,
} from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  TextInput,
} from '../../ui';
import { formatIDR } from '../../../utils/quotationCalculator';

interface SalesOrderItem {
  id: string;
  productId?: string;
  productCode: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

interface SalesOrderPaymentTerm {
  id: string;
  label: string;
  type: string;
  value: number;
  dueCondition?: string;
}

export interface SalesOrderOption {
  id: string;
  code: string; // RSV...
  quotationCode: string; // SO...
  customerId?: string;
  customerCode?: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  clientName: string;
  companyName?: string;
  customerContactName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  salesPersonName?: string;
  eventTitle: string;
  orderDate: string;
  totalAmount: number;
  items?: SalesOrderItem[];
  paymentTerms?: SalesOrderPaymentTerm[];
  paymentMethod?: string;
  invoiceCode?: string | null;
  status: string;
}

interface InvoiceCreatePageProps {
  salesOrders: SalesOrderOption[];
  tenantId: string;
  businessId: string;
  initialOrderId?: string;
  onCancel: () => void;
  onCreated: (message: string, createdCode: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function InvoiceCreatePage({
  salesOrders,
  tenantId,
  businessId,
  initialOrderId,
  onCancel,
  onCreated,
  onError,
}: InvoiceCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  // Eligible sales orders (not yet invoiced, or all if none)
  const eligibleOrders = useMemo(() => {
    return salesOrders;
  }, [salesOrders]);

  const [selectedOrderId, setSelectedOrderId] = useState<string>(() => {
    if (initialOrderId && salesOrders.some((s) => s.id === initialOrderId)) {
      return initialOrderId;
    }
    return '';
  });

  // Modal selector opens automatically on mount if no order is pre-selected
  const [selectModalOpen, setSelectModalOpen] = useState<boolean>(() => !initialOrderId);
  const [modalSearchQuery, setModalSearchQuery] = useState<string>('');

  const [invoiceDate, setInvoiceDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date(Date.now() + 14 * 24 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [generatedInvoiceCode, setGeneratedInvoiceCode] = useState<string>('');
  const [selectedTermId, setSelectedTermId] = useState<string>('full');
  const [invoiceNotes, setInvoiceNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const selectedOrder = useMemo(
    () => salesOrders.find((so) => so.id === selectedOrderId) || null,
    [salesOrders, selectedOrderId]
  );

  // Filter for modal selection
  const modalFilteredOrders = useMemo(() => {
    const q = modalSearchQuery.trim().toLowerCase();
    if (!q) return eligibleOrders;
    return eligibleOrders.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.quotationCode.toLowerCase().includes(q) ||
        item.clientName.toLowerCase().includes(q) ||
        (item.companyName || '').toLowerCase().includes(q) ||
        item.eventTitle.toLowerCase().includes(q)
    );
  }, [eligibleOrders, modalSearchQuery]);

  // Generate next INVYYYYMMXXXXX code whenever invoiceDate changes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/invoices/number/generate?invoiceDate=${encodeURIComponent(
            invoiceDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedInvoiceCode(String(json.code));
        }
      } catch {
        // Fallback
      }
    })();
    return () => {
      active = false;
    };
  }, [invoiceDate, tenantId, businessId, scopeHeaders]);

  // Keep payment setting as is from initial sales order configuration
  const billingCalculation = useMemo(() => {
    if (!selectedOrder) {
      return {
        termLabel: 'Sesuai Pengaturan Kontrak Pesanan Penjualan',
        percentage: 100,
        subtotal: 0,
        taxAmount: 0,
        totalAmount: 0,
      };
    }

    const grandTotal = selectedOrder.totalAmount;
    const subtotal = Math.round(grandTotal / 1.11);
    const taxAmount = grandTotal - subtotal;
    const termLabel =
      Array.isArray(selectedOrder.paymentTerms) && selectedOrder.paymentTerms.length > 0
        ? selectedOrder.paymentTerms.map((pt) => `${pt.label} (${pt.value}%)`).join(' • ')
        : 'Sesuai Kontrak Pesanan Penjualan';

    return {
      termLabel,
      percentage: 100,
      subtotal,
      taxAmount,
      totalAmount: grandTotal,
    };
  }, [selectedOrder]);

  async function handleConfirmSave() {
    if (!selectedOrder || submitting) return;
    setSubmitting(true);
    try {
      const payloadItems = (selectedOrder.items || []).map((it) => ({
        id: it.id,
        productCode: it.productCode,
        itemName: it.itemName,
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unitPrice,
        subtotal: it.subtotal,
      }));

      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          orderCode: selectedOrder.code,
          quotationCode: selectedOrder.quotationCode,
          customerId: selectedOrder.customerId || '',
          customerCode: selectedOrder.customerCode || '',
          customerType: selectedOrder.customerType,
          clientName: selectedOrder.companyName || selectedOrder.clientName,
          companyName: selectedOrder.companyName || selectedOrder.clientName,
          customerContactName: selectedOrder.customerContactName || '',
          customerEmail: selectedOrder.customerEmail || '',
          customerPhone: selectedOrder.customerPhone || '',
          customerAddress: selectedOrder.customerAddress || '',
          eventTitle: selectedOrder.eventTitle || '',
          salesPersonName: selectedOrder.salesPersonName || '',
          invoiceDate,
          dueDate,
          paymentTermLabel: billingCalculation.termLabel,
          paymentPercentage: billingCalculation.percentage,
          subtotal: billingCalculation.subtotal,
          taxAmount: billingCalculation.taxAmount,
          amount: billingCalculation.totalAmount,
          items: payloadItems,
          paymentMethod: selectedOrder.paymentMethod || 'Transfer Bank',
          bankName: 'Bank BCA',
          bankAccountNumber: '8830-1928-3910',
          bankAccountHolder: 'PT Zyvora Enterprise Indonesia',
          notes: invoiceNotes.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || 'Gagal menyimpan faktur penjualan.');
        return;
      }

      const savedCode = data.invoice?.code || generatedInvoiceCode || 'INV20261100001';
      await onCreated(
        `Faktur ${savedCode} berhasil diterbitkan dari Pesanan ${selectedOrder.code}.`,
        savedCode
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan faktur penjualan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Penjualan (Sales)',
          { label: 'Print Faktur', onClick: onCancel },
          'Buat Faktur',
        ]}
        title="Buat Faktur Penjualan Baru"
        subtitle={
          selectedOrder
            ? `No. Faktur ${generatedInvoiceCode || 'INV...'} · Ref. Pesanan ${selectedOrder.code} · Total Tagihan ${formatIDR(billingCalculation.totalAmount)}`
            : 'Pilih pesanan penjualan sumber untuk membuat dan menerbitkan faktur resmi'
        }
      />

      {eligibleOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada Pesanan Penjualan yang dapat dibuatkan faktur
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Pastikan sudah ada pesanan penjualan terkonfirmasi pada menu Pesanan Penjualan sebelum membuat faktur.
          </p>
          <div className="pt-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Kembali ke Daftar Faktur
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Modal: Pilih Pesanan Penjualan Sumber (Popup List SO) */}
          <Modal
            open={selectModalOpen}
            onClose={() => {
              if (!selectedOrderId) {
                onCancel();
              } else {
                setSelectModalOpen(false);
              }
            }}
            title="Pilih Pesanan Penjualan Sumber (Sales Order)"
            maxWidth="max-w-2xl"
            footer={
              <div className="flex items-center justify-between w-full">
                <Button type="button" variant="outline" onClick={onCancel}>
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={!selectedOrderId}
                  onClick={() => setSelectModalOpen(false)}
                >
                  Pilih &amp; Lanjutkan
                </Button>
              </div>
            }
          >
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modalSearchQuery}
                  onChange={(e) => setModalSearchQuery(e.target.value)}
                  placeholder="Cari No Pesanan (RSV...), pelanggan, atau proyek..."
                  className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </div>

              {modalFilteredOrders.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Tidak ada pesanan penjualan yang sesuai pencarian.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[360px] overflow-y-auto">
                  {modalFilteredOrders.map((so) => {
                    const active = so.id === selectedOrderId;
                    return (
                      <div
                        key={so.id}
                        onClick={() => setSelectedOrderId(so.id)}
                        className={`p-3.5 cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                          active ? 'bg-[#E6F4FA]/80 border-l-4 border-l-[#0D5C7A]' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                              {so.code}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              Ref SO: {so.quotationCode}
                            </span>
                            {so.invoiceCode && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                                Sudah Ada: {so.invoiceCode}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {so.companyName || so.clientName}
                            {so.eventTitle ? ` — ${so.eventTitle}` : ''}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Tgl Order: {so.orderDate} · PIC: {so.salesPersonName || '-'}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <span className="font-mono tabular-nums text-xs font-bold text-slate-900 block">
                            {formatIDR(so.totalAmount)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                              active
                                ? 'bg-[#0D5C7A] text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {active ? 'Dipilih' : 'Pilih'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Modal>

          <div className="space-y-8">
            {/* Section 1: Informasi Faktur & Referensi Pesanan */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Informasi Faktur &amp; Referensi Pesanan
                  </h2>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Search className="w-3.5 h-3.5" />}
                  onClick={() => setSelectModalOpen(true)}
                >
                  Ganti Pesanan Sumber
                </Button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <FormField label="Nomor Faktur (Invoice Number)" required>
                    <TextInput
                      value={generatedInvoiceCode || 'INV20261100001'}
                      readOnly
                      className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                    />
                  </FormField>

                  <FormField label="Tanggal Faktur" required>
                    <TextInput
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                      className="font-mono"
                    />
                  </FormField>

                  <FormField label="Jatuh Tempo Pembayaran" required>
                    <TextInput
                      type="date"
                      value={dueDate}
                      min={invoiceDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="font-mono font-semibold text-red-600"
                    />
                  </FormField>

                  <FormField label="Ref. No. Pesanan (Sales Order)">
                    <TextInput
                      value={selectedOrder?.code || '-'}
                      readOnly
                      className="font-mono bg-slate-50 text-slate-700 font-semibold"
                    />
                  </FormField>

                  <FormField label="Ref. Penawaran (No. SO)">
                    <TextInput
                      value={selectedOrder?.quotationCode || '-'}
                      readOnly
                      className="font-mono bg-slate-50 text-slate-700"
                    />
                  </FormField>

                  <FormField label="Ketentuan Pembayaran (Setting Awal)">
                    <TextInput
                      value={billingCalculation.termLabel}
                      readOnly
                      className="bg-slate-50 text-slate-700"
                    />
                  </FormField>

                  <FormField label="PIC Sales">
                    <TextInput
                      value={selectedOrder?.salesPersonName || '-'}
                      readOnly
                      className="bg-slate-50 text-slate-700"
                    />
                  </FormField>

                  <FormField label="Catatan Faktur / Referensi Pembayaran">
                    <TextInput
                      value={invoiceNotes}
                      onChange={(e) => setInvoiceNotes(e.target.value)}
                      placeholder="e.g. Pembayaran DP termin pertama..."
                    />
                  </FormField>
                </div>
              </div>
            </section>

            {/* Section 2: Detail Pelanggan & Rekening Pembayaran */}
            {selectedOrder && (
              <section className="space-y-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Detail Pelanggan &amp; Instruksi Pembayaran
                  </h2>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                  <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 text-xs">
                    {/* Data Pelanggan */}
                    <div className="p-4 space-y-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Ditujukan Kepada (Klien / Pelanggan)
                      </p>
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <dt className="text-[11px] text-slate-500">Pelanggan / Perusahaan</dt>
                          <dd className="font-semibold text-slate-900 mt-0.5">
                            {selectedOrder.companyName || selectedOrder.clientName}
                          </dd>
                          <dd className="font-mono text-[11px] text-slate-500">
                            Kode: {selectedOrder.customerCode || '-'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-slate-500">Kontak Person (PIC)</dt>
                          <dd className="font-medium text-slate-900 mt-0.5">
                            {selectedOrder.customerContactName || selectedOrder.clientName}
                          </dd>
                          <dd className="text-[11px] text-slate-500">
                            {[selectedOrder.customerPhone, selectedOrder.customerEmail]
                              .filter(Boolean)
                              .join(' · ') || '-'}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-[11px] text-slate-500">Alamat Penagihan Resmi</dt>
                          <dd className="text-slate-700 mt-0.5 leading-relaxed">
                            {selectedOrder.customerAddress || '-'}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    {/* Instruksi Pembayaran Transfer Bank */}
                    <div className="p-4 space-y-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Instruksi Rekening Pembayaran Resmi
                      </p>
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center gap-2 text-slate-800 font-semibold">
                          <CreditCard className="w-4 h-4 text-[#0D5C7A]" />
                          <span>Bank BCA (Kantor Cabang SCBD Jakarta)</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-500 block">Nomor Rekening:</span>
                            <span className="font-mono font-bold text-sm text-[#0D5C7A]">
                              8830-1928-3910
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Atas Nama:</span>
                            <span className="font-medium text-slate-900">
                              PT Zyvora Enterprise Indonesia
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-200">
                          Harap cantumkan nomor faktur ({generatedInvoiceCode || 'INV20261100001'}) pada berita transfer dan konfirmasikan bukti pembayaran.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Section 3: Rincian Item Tagihan */}
            {selectedOrder && (
              <section className="space-y-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Rincian Item &amp; Nilai Tagihan Faktur
                  </h2>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                        <tr>
                          <th className="px-4 py-3">SKU</th>
                          <th className="px-4 py-3">Deskripsi Produk / Layanan</th>
                          <th className="px-4 py-3 text-right">Qty</th>
                          <th className="px-4 py-3">Satuan</th>
                          <th className="px-4 py-3 text-right">Harga Satuan</th>
                          <th className="px-4 py-3 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(selectedOrder.items || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                              Tidak ada rincian item dalam pesanan ini.
                            </td>
                          </tr>
                        ) : (
                          selectedOrder.items!.map((it) => (
                            <tr key={it.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                                {it.productCode}
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-900">
                                {it.itemName}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                                {it.quantity}
                              </td>
                              <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                {it.unit}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {formatIDR(it.unitPrice)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                {formatIDR(it.subtotal)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Footer */}
                  <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-600">
                      <span>
                        Termin Tagihan:{' '}
                        <strong className="text-slate-900">
                          {billingCalculation.termLabel} ({billingCalculation.percentage}%)
                        </strong>
                      </span>
                      <span>
                        Subtotal:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {formatIDR(billingCalculation.subtotal)}
                        </strong>
                      </span>
                      <span>
                        PPN 11%:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {formatIDR(billingCalculation.taxAmount)}
                        </strong>
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mr-2">
                        Total Faktur Tagihan
                      </span>
                      <span className="text-base font-mono tabular-nums font-bold text-[#0D5C7A]">
                        {formatIDR(billingCalculation.totalAmount)}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Compact Bottom Action Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={onCancel}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={submitting}
                disabled={!selectedOrder || submitting}
                onClick={handleConfirmSave}
              >
                Simpan Faktur
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
