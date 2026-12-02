import React, { useEffect, useMemo, useState } from 'react';
import { FileText, PackageCheck, Search } from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  TextInput,
  TextareaInput,
} from '../../ui';
import { formatIDR } from '../../../utils/quotationCalculator';
import {
  GR_STATUS_META,
  type GoodsReceiptRecord,
  type PurchaseOrderRecord,
  type VendorBillItem,
} from '../types/purchasing.types';

interface VendorBillCreatePageProps {
  receipts: GoodsReceiptRecord[];
  orders: PurchaseOrderRecord[];
  tenantId: string;
  businessId: string;
  initialReceiptId?: string;
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

function computeDueDate(billDate: string, paymentTerms?: string): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(billDate)
    ? new Date(`${billDate}T00:00:00`)
    : new Date();
  const terms = (paymentTerms || '').toUpperCase();
  let days = 14;
  if (terms.includes('CASH') || terms.includes('COD')) days = 0;
  else if (terms.includes('30')) days = 30;
  else if (terms.includes('7')) days = 7;
  else if (terms.includes('14')) days = 14;
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

export function VendorBillCreatePage({
  receipts,
  orders,
  tenantId,
  businessId,
  initialReceiptId,
  onCancel,
  onCreated,
  onError,
}: VendorBillCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const billableReceipts = useMemo(
    () => receipts.filter((gr) => gr.status === 'RECEIVED' && !gr.billedCode),
    [receipts]
  );

  const [selectedGrId, setSelectedGrId] = useState<string>(() => {
    if (initialReceiptId && billableReceipts.some((r) => r.id === initialReceiptId)) {
      return initialReceiptId;
    }
    return '';
  });
  const [selectModalOpen, setSelectModalOpen] = useState<boolean>(() => !initialReceiptId);
  const [grSearch, setGrSearch] = useState('');

  const [generatedBillCode, setGeneratedBillCode] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() =>
    computeDueDate(new Date().toISOString().slice(0, 10), 'NET 14')
  );
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('');
  const [category, setCategory] = useState('Utang Vendor & Supplier');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(11);
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<VendorBillItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const selectedGr = useMemo(
    () => billableReceipts.find((r) => r.id === selectedGrId) || null,
    [billableReceipts, selectedGrId]
  );

  const linkedPo = useMemo(
    () =>
      selectedGr
        ? orders.find((o) => o.id === selectedGr.purchaseOrderId) || null
        : null,
    [orders, selectedGr]
  );

  // Sync items & pricing when GR changes
  useEffect(() => {
    if (!selectedGr) {
      setItems([]);
      return;
    }
    const poPriceMap = new Map<string, number>();
    if (linkedPo) {
      for (const it of linkedPo.items) {
        poPriceMap.set(it.id, Number(it.unitPrice) || 0);
      }
      setTaxRate(Number(linkedPo.taxRate ?? 11));
      setShippingCost(Number(linkedPo.shippingCost ?? 0));
      setDiscountAmount(Number(linkedPo.discountAmount ?? 0));
      setDueDate(computeDueDate(billDate, linkedPo.paymentTerms));
    }

    const mapped: VendorBillItem[] = selectedGr.items
      .filter((it) => it.condition !== 'RUSAK' && it.receivedNowQty > 0)
      .map((it, idx) => {
        const unitPrice = poPriceMap.get(it.poItemId) ?? 0;
        const qty = Number(it.receivedNowQty) || 0;
        return {
          id: `vbi-${Date.now()}-${idx}`,
          productId: it.productId,
          productCode: it.productCode,
          itemName: it.itemName,
          unit: it.unit,
          quantity: qty,
          unitPrice,
          subtotal: Math.round(qty * unitPrice),
          sortOrder: idx + 1,
        };
      });
    setItems(mapped);
  }, [selectedGr, linkedPo, billDate]);

  // Generate BILLYYYYMMXXXXX
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/purchasing/bills/number/generate?billDate=${encodeURIComponent(
            billDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedBillCode(String(json.code));
        }
      } catch {
        // Fallback on submit
      }
    })();
    return () => {
      active = false;
    };
  }, [billDate, tenantId, businessId, scopeHeaders]);

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0),
    [items]
  );
  const taxableBase = Math.max(0, subtotal - (Number(discountAmount) || 0));
  const taxAmount = Math.round((taxableBase * (Number(taxRate) || 0)) / 100);
  const grandTotal = taxableBase + taxAmount + (Number(shippingCost) || 0);

  const modalFilteredGrs = useMemo(() => {
    const q = grSearch.trim().toLowerCase();
    if (!q) return billableReceipts;
    return billableReceipts.filter(
      (gr) =>
        gr.code.toLowerCase().includes(q) ||
        gr.purchaseOrderCode.toLowerCase().includes(q) ||
        gr.supplierName.toLowerCase().includes(q)
    );
  }, [billableReceipts, grSearch]);

  function updateItemPrice(index: number, unitPrice: number) {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== index) return it;
        const cleanPrice = Math.max(0, unitPrice);
        return {
          ...it,
          unitPrice: cleanPrice,
          subtotal: Math.round(it.quantity * cleanPrice),
        };
      })
    );
  }

  async function handleSubmit() {
    if (submitting) return;
    if (!selectedGr) {
      onError('Pilih dokumen Penerimaan Barang (GR) terlebih dahulu.');
      return;
    }
    if (items.length === 0 || grandTotal <= 0) {
      onError('Nominal tagihan harus lebih besar dari 0.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/purchasing/bills', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          goodsReceiptId: selectedGr.id,
          billDate,
          dueDate,
          vendorInvoiceNumber: vendorInvoiceNumber.trim(),
          category,
          items,
          discountAmount: Number(discountAmount) || 0,
          taxRate: Number(taxRate) || 0,
          shippingCost: Number(shippingCost) || 0,
          notes: notes.trim(),
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(payload.error || 'Gagal menyimpan Tagihan Pembelian.');
        return;
      }

      await onCreated(
        payload.message ||
          `Tagihan ${payload.bill?.code || generatedBillCode} tersimpan & otomatis tercatat di Utang.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan Tagihan Pembelian.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Pembelian (Purchasing)',
          { label: 'Tagihan', onClick: onCancel },
          'Buat Tagihan Supplier',
        ]}
        title="Buat Tagihan Pembelian (Otomatis ke Utang)"
        subtitle={`No. Tagihan ${generatedBillCode || 'BILL...'} · Total: ${formatIDR(
          grandTotal
        )}`}
      />

      {billableReceipts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <PackageCheck className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada Penerimaan Barang (GR) yang siap ditagihkan
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Pastikan barang pada menu Penerimaan sudah berstatus Diterima di Gudang sebelum membuat Tagihan Supplier.
          </p>
          <div className="pt-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Kembali ke Daftar Tagihan
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Section 1: Informasi Tagihan & Referensi Penerimaan */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1">
                <FileText className="w-4 h-4 text-[#0D5C7A]" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Informasi Tagihan &amp; Referensi Penerimaan
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelectModalOpen(true)}
              >
                {selectedGr ? `Ganti Penerimaan (${selectedGr.code})` : 'Pilih Penerimaan (GR)'}
              </Button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField label="No. Tagihan Internal" required>
                  <TextInput
                    value={generatedBillCode || 'BILL...'}
                    readOnly
                    className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                  />
                </FormField>

                <FormField label="Ref. Penerimaan & PO">
                  <TextInput
                    value={
                      selectedGr
                        ? `${selectedGr.code} / ${selectedGr.purchaseOrderCode}`
                        : 'Pilih Penerimaan terlebih dahulu'
                    }
                    readOnly
                    className="bg-slate-50 font-mono"
                  />
                </FormField>

                <FormField label="Supplier">
                  <TextInput
                    value={selectedGr?.supplierName || '-'}
                    readOnly
                    className="bg-slate-50 font-medium"
                  />
                </FormField>

                <FormField label="No. Faktur / Invoice Supplier">
                  <TextInput
                    value={vendorInvoiceNumber}
                    onChange={(e) => setVendorInvoiceNumber(e.target.value)}
                    placeholder="e.g. INV-SUP/2026/11/045"
                    mono
                  />
                </FormField>

                <FormField label="Tanggal Tagihan" required>
                  <TextInput
                    type="date"
                    value={billDate}
                    onChange={(e) => {
                      setBillDate(e.target.value);
                      if (dueDate && e.target.value > dueDate) {
                        setDueDate(e.target.value);
                      }
                    }}
                    className="font-mono"
                  />
                </FormField>

                <FormField label="Tanggal Jatuh Tempo" required>
                  <TextInput
                    type="date"
                    value={dueDate}
                    min={billDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="font-mono"
                  />
                </FormField>

                <FormField label="Kategori Akun Utang" className="sm:col-span-2">
                  <SelectInput value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="Utang Vendor & Supplier">Utang Vendor &amp; Supplier</option>
                    <option value="Pembelian Perlengkapan & Stok">
                      Pembelian Perlengkapan &amp; Stok
                    </option>
                    <option value="Biaya Vendor & Dekorasi Event">
                      Biaya Vendor &amp; Dekorasi Event
                    </option>
                    <option value="Operasional & Logistik">Operasional &amp; Logistik</option>
                  </SelectInput>
                </FormField>
              </div>
            </div>
          </section>

          {/* Section 2: Rincian Item yang Ditagihkan */}
          <section className="space-y-3">
            <div className="flex items-center gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Rincian Item Diterima (Sesuai Kondisi Baik)
              </h2>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                    <tr>
                      <th className="px-4 py-3 w-10">NO</th>
                      <th className="px-4 py-3">NAMA BARANG</th>
                      <th className="px-4 py-3 text-center">QTY DITERIMA</th>
                      <th className="px-4 py-3">SATUAN</th>
                      <th className="px-4 py-3 w-44 text-right">HARGA SATUAN</th>
                      <th className="px-4 py-3 w-44 text-right">SUBTOTAL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          Pilih dokumen Penerimaan Barang (GR) untuk memuat item tagihan.
                        </td>
                      </tr>
                    ) : (
                      items.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-slate-500">{idx + 1}</td>
                          <td className="px-4 py-3">
                            <span className="font-semibold text-slate-900 block">
                              {item.itemName}
                            </span>
                            {item.productCode && (
                              <span className="text-[11px] font-mono text-slate-400">
                                {item.productCode}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-semibold text-[#0D5C7A]">
                            {item.quantity}
                          </td>
                          <td className="px-4 py-3">{item.unit}</td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              min={0}
                              value={item.unitPrice}
                              onChange={(e) =>
                                updateItemPrice(idx, Number(e.target.value) || 0)
                              }
                              className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-right text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                            />
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                            {formatIDR(item.subtotal)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Section 3: Ringkasan Tagihan */}
          <section className="space-y-3">
            <div className="flex items-center gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Ringkasan Nominal Tagihan &amp; Utang
              </h2>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <FormField label="Catatan Tagihan">
                  <TextareaInput
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Keterangan faktur supplier atau catatan tambahan untuk bagian keuangan..."
                  />
                </FormField>
                <p className="mt-2 text-[11px] text-[#0D5C7A] font-medium">
                  Saat disimpan, tagihan ini otomatis masuk ke Keuangan → Utang Usaha dengan status Belum Lunas.
                </p>
              </div>

              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="grid grid-cols-3 gap-3">
                  <FormField label="Diskon (Rp)">
                    <TextInput
                      type="number"
                      min={0}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
                      className="font-mono text-right"
                    />
                  </FormField>
                  <FormField label="Tarif PPN (%)">
                    <SelectInput
                      value={String(taxRate)}
                      onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
                    >
                      <option value="0">Non-PPN (0%)</option>
                      <option value="11">PPN 11%</option>
                    </SelectInput>
                  </FormField>
                  <FormField label="Ongkos Kirim (Rp)">
                    <TextInput
                      type="number"
                      min={0}
                      value={shippingCost}
                      onChange={(e) => setShippingCost(Number(e.target.value) || 0)}
                      className="font-mono text-right"
                    />
                  </FormField>
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal Barang Diterima</span>
                    <span className="font-mono">{formatIDR(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>PPN ({taxRate}%)</span>
                    <span className="font-mono">{formatIDR(taxAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Ongkos Kirim</span>
                    <span className="font-mono">{formatIDR(shippingCost)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                    <span>Total Tagihan / Utang</span>
                    <span className="font-mono text-[#0D5C7A]">{formatIDR(grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              disabled={!selectedGr || submitting}
              onClick={handleSubmit}
            >
              Simpan Tagihan &amp; Catat Utang
            </Button>
          </div>
        </div>
      )}

      {/* Modal Pilih Penerimaan */}
      <Modal
        open={selectModalOpen}
        onClose={() => {
          if (!selectedGrId) onCancel();
          else setSelectModalOpen(false);
        }}
        title="Pilih Penerimaan Barang (GR) untuk Ditagihkan"
        subtitle="Hanya menampilkan penerimaan yang sudah selesai diterima di gudang dan belum dibuatkan tagihan."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={grSearch}
              onChange={(e) => setGrSearch(e.target.value)}
              placeholder="Cari No. Penerimaan (GR...), Ref PO, atau nama supplier..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[340px] overflow-y-auto">
            {modalFilteredGrs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Tidak ada dokumen penerimaan yang sesuai pencarian.
              </div>
            ) : (
              modalFilteredGrs.map((gr) => {
                const st = GR_STATUS_META[gr.status] || GR_STATUS_META.RECEIVED;
                return (
                  <div
                    key={gr.id}
                    onClick={() => {
                      setSelectedGrId(gr.id);
                      setSelectModalOpen(false);
                    }}
                    className="p-3.5 hover:bg-sky-50/70 cursor-pointer flex items-start justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                          {gr.code}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {gr.supplierName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Ref PO: <span className="font-mono">{gr.purchaseOrderCode}</span> • Tgl
                        Terima: {gr.receiptDate} • {gr.items.length} item
                      </p>
                    </div>
                    <StatusBadge label={st.label} tone={st.tone} />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
