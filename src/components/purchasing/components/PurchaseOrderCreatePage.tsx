import React, { useEffect, useMemo, useState } from 'react';
import { FileCheck2, PackagePlus, Plus, Search, Trash2 } from 'lucide-react';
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
  PR_STATUS_META,
  type ProductOption,
  type PurchaseOrderItem,
  type PurchaseRequisitionRecord,
  type SupplierOption,
  type UnitOption,
  type WarehouseOption,
} from '../types/purchasing.types';

interface PurchaseOrderCreatePageProps {
  requisitions: PurchaseRequisitionRecord[];
  suppliers: SupplierOption[];
  warehouses: WarehouseOption[];
  products: ProductOption[];
  units: UnitOption[];
  tenantId: string;
  businessId: string;
  initialRequisitionId?: string;
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function PurchaseOrderCreatePage({
  requisitions,
  suppliers,
  warehouses,
  products,
  units,
  tenantId,
  businessId,
  initialRequisitionId,
  onCancel,
  onCreated,
  onError,
}: PurchaseOrderCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const eligibleRequisitions = useMemo(
    () =>
      requisitions.filter(
        (r) =>
          !r.convertedToPoCode &&
          r.status !== 'REJECTED' &&
          r.status !== 'CANCELLED'
      ),
    [requisitions]
  );

  const [selectedPrId, setSelectedPrId] = useState<string>(initialRequisitionId || '');
  const [selectPrModalOpen, setSelectPrModalOpen] = useState<boolean>(
    !initialRequisitionId && eligibleRequisitions.length > 0
  );
  const [prSearch, setPrSearch] = useState('');

  const [generatedPoCode, setGeneratedPoCode] = useState('');
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [supplierId, setSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [warehouseId, setWarehouseId] = useState<string>(warehouses[0]?.id || '');
  const [paymentTerms, setPaymentTerms] = useState<string>('NET 14');
  const [buyerName, setBuyerName] = useState<string>('Bagian Pembelian');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(11);
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [items, setItems] = useState<PurchaseOrderItem[]>([
    {
      id: `poi-${Date.now()}`,
      itemName: '',
      itemType: 'PHYSICAL',
      quantity: 1,
      receivedQty: 0,
      unit: 'PCS',
      unitPrice: 0,
      discountAmount: 0,
      subtotal: 0,
      sortOrder: 1,
    },
  ]);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedPr = useMemo(
    () => eligibleRequisitions.find((r) => r.id === selectedPrId) || null,
    [eligibleRequisitions, selectedPrId]
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || null,
    [suppliers, supplierId]
  );

  const unitChoices = useMemo(() => {
    const activeUnits = units.filter((u) => u.status === 'ACTIVE').map((u) => u.symbol);
    return Array.from(new Set([...activeUnits, 'PCS', 'UNIT', 'SET', 'PKG', 'BOX', 'ROLL']));
  }, [units]);

  // Apply PR details when PR is chosen
  useEffect(() => {
    if (!selectedPr) return;
    if (selectedPr.neededDate) setExpectedDeliveryDate(selectedPr.neededDate);
    if (selectedPr.warehouseId) setWarehouseId(selectedPr.warehouseId);
    if (selectedPr.suggestedSupplierId) setSupplierId(selectedPr.suggestedSupplierId);
    setNotes(`Referensi ${selectedPr.requisitionNumber}: ${selectedPr.purposeTitle}`);
    setItems(
      selectedPr.items.map((it, idx) => ({
        id: `poi-${Date.now()}-${idx}`,
        productId: it.productId,
        productCode: it.productCode,
        itemName: it.itemName,
        itemType: it.itemType,
        description: it.description,
        quantity: it.quantity,
        receivedQty: 0,
        unit: it.unit,
        unitPrice: it.estimatedUnitPrice,
        discountAmount: 0,
        subtotal: it.estimatedSubtotal,
        sortOrder: idx + 1,
      }))
    );
  }, [selectedPr]);

  // Generate PO code when orderDate changes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/purchasing/orders/number/generate?orderDate=${encodeURIComponent(
            orderDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedPoCode(String(json.code));
        }
      } catch {
        // Fallback handled on submit
      }
    })();
    return () => {
      active = false;
    };
  }, [orderDate, tenantId, businessId, scopeHeaders]);

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0),
    [items]
  );
  const taxableBase = Math.max(0, subtotal - (Number(discountAmount) || 0));
  const taxAmount = Math.round((taxableBase * (Number(taxRate) || 0)) / 100);
  const grandTotal = taxableBase + taxAmount + (Number(shippingCost) || 0);

  const modalFilteredPrs = useMemo(() => {
    const q = prSearch.trim().toLowerCase();
    if (!q) return eligibleRequisitions;
    return eligibleRequisitions.filter(
      (pr) =>
        pr.requisitionNumber.toLowerCase().includes(q) ||
        pr.purposeTitle.toLowerCase().includes(q) ||
        pr.requesterName.toLowerCase().includes(q)
    );
  }, [eligibleRequisitions, prSearch]);

  const filteredProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return products
      .filter((p) => p.status === 'ACTIVE')
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );
  }, [products, pickerSearch]);

  function updateItem(index: number, patch: Partial<PurchaseOrderItem>) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        const next = { ...it, ...patch };
        const qty = Math.max(0, Number(next.quantity) || 0);
        const price = Math.max(0, Number(next.unitPrice) || 0);
        const disc = Math.max(0, Number(next.discountAmount) || 0);
        next.subtotal = Math.max(0, Math.round(qty * price - disc));
        return next;
      })
    );
  }

  function addManualItem() {
    setItems((prev) => [
      ...prev,
      {
        id: `poi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemName: '',
        itemType: 'PHYSICAL',
        quantity: 1,
        receivedQty: 0,
        unit: 'PCS',
        unitPrice: 0,
        discountAmount: 0,
        subtotal: 0,
        sortOrder: prev.length + 1,
      },
    ]);
  }

  function addFromProduct(prod: ProductOption) {
    const unitPrice = Number(prod.cost) > 0 ? Number(prod.cost) : Number(prod.price) || 0;
    const newItem: PurchaseOrderItem = {
      id: `poi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: prod.id,
      productCode: prod.code,
      itemName: prod.name,
      itemType: prod.productType === 'SERVICE' ? 'SERVICE' : 'PHYSICAL',
      quantity: 1,
      receivedQty: 0,
      unit: prod.unit || 'PCS',
      unitPrice,
      discountAmount: 0,
      subtotal: unitPrice,
      sortOrder: items.length + 1,
    };

    setItems((prev) => {
      const cleaned = prev.filter((it) => it.itemName.trim() !== '' || it.productId);
      return [...cleaned, newItem].map((it, idx) => ({ ...it, sortOrder: idx + 1 }));
    });
    setPickerOpen(false);
  }

  function removeItem(index: number) {
    if (items.length <= 1) {
      onError('Minimal 1 item wajib ada dalam Pesanan Pembelian.');
      return;
    }
    setItems((prev) =>
      prev.filter((_, i) => i !== index).map((it, idx) => ({ ...it, sortOrder: idx + 1 }))
    );
  }

  async function handleSaveOrder(status: 'DRAFT' | 'ORDERED') {
    if (submitting) return;
    if (!selectedSupplier) {
      onError('Supplier wajib dipilih sebelum menyimpan PO.');
      return;
    }
    const validItems = items.filter((it) => it.itemName.trim().length > 0);
    if (validItems.length === 0) {
      onError('Minimal satu item pembelian wajib diisi.');
      return;
    }

    const selectedWh = warehouses.find((w) => w.id === warehouseId);
    setSubmitting(true);
    try {
      const res = await fetch('/api/purchasing/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          requisitionId: selectedPr?.id || undefined,
          requisitionCode: selectedPr?.requisitionNumber || undefined,
          orderDate,
          expectedDeliveryDate,
          supplierId: selectedSupplier.id,
          supplierCode: selectedSupplier.code,
          supplierName: selectedSupplier.name,
          supplierContactName: selectedSupplier.contactPerson || '',
          supplierPhone: selectedSupplier.phone || '',
          warehouseId: selectedWh?.id || '',
          warehouseName: selectedWh?.warehouseName || '',
          buyerName: buyerName.trim(),
          paymentTerms,
          items: validItems,
          discountAmount: Number(discountAmount) || 0,
          taxRate: Number(taxRate) || 0,
          shippingCost: Number(shippingCost) || 0,
          status,
          notes: notes.trim(),
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(payload.error || 'Gagal menyimpan Pesanan Pembelian.');
        return;
      }

      const savedCode = payload.order?.code || generatedPoCode;
      await onCreated(
        status === 'DRAFT'
          ? `Draft PO ${savedCode} berhasil disimpan.`
          : `Pesanan Pembelian ${savedCode} berhasil diterbitkan ke ${selectedSupplier.name}.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan Pesanan Pembelian.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Pembelian (Purchasing)',
          { label: 'Pesanan Pembelian', onClick: onCancel },
          'Buat Pesanan Pembelian',
        ]}
        title="Buat Pesanan Pembelian (PO) Baru"
        subtitle={`No. PO ${generatedPoCode || 'PO...'} · Grand Total: ${formatIDR(grandTotal)}`}
      />

      <div className="space-y-8">
        {/* Section 1: Informasi PO & Supplier */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Informasi Pesanan &amp; Supplier
              </h2>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
            {eligibleRequisitions.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<FileCheck2 className="w-3.5 h-3.5" />}
                onClick={() => setSelectPrModalOpen(true)}
              >
                {selectedPr ? `Sumber PR: ${selectedPr.requisitionNumber}` : 'Tarik dari Permintaan (PR)'}
              </Button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <FormField label="Nomor Pesanan (PO Number)" required>
                <TextInput
                  value={generatedPoCode || 'PO...'}
                  readOnly
                  className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                />
              </FormField>

              <FormField label="Tanggal Pesanan" required>
                <TextInput
                  type="date"
                  value={orderDate}
                  onChange={(e) => {
                    setOrderDate(e.target.value);
                    if (expectedDeliveryDate && e.target.value > expectedDeliveryDate) {
                      setExpectedDeliveryDate(e.target.value);
                    }
                  }}
                  className="font-mono"
                />
              </FormField>

              <FormField label="Estimasi Tiba Barang" required>
                <TextInput
                  type="date"
                  value={expectedDeliveryDate}
                  min={orderDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                  className="font-mono"
                />
              </FormField>

              <FormField label="Syarat Pembayaran">
                <SelectInput
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                >
                  <option value="CASH">Tunai / COD</option>
                  <option value="NET 7">Tempo 7 Hari (NET 7)</option>
                  <option value="NET 14">Tempo 14 Hari (NET 14)</option>
                  <option value="NET 30">Tempo 30 Hari (NET 30)</option>
                  <option value="DP 50% / Pelunasan setelah Terima">
                    DP 50% / Pelunasan setelah Terima
                  </option>
                </SelectInput>
              </FormField>

              <FormField label="Supplier / Vendor" required className="sm:col-span-2">
                <SelectInput
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  <option value="">-- Pilih Supplier --</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.code} — {sup.name} ({sup.category || 'Umum'})
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField label="Gudang Tujuan Penerimaan">
                <SelectInput
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                >
                  <option value="">-- Pilih Gudang --</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.warehouseCode} — {w.warehouseName}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField label="PIC Pembelian (Buyer)">
                <TextInput
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Nama petugas pembelian..."
                />
              </FormField>
            </div>
          </div>
        </section>

        {/* Section 2: Rincian Barang & Harga */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Rincian Barang &amp; Harga Beli
              </h2>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                leftIcon={<PackagePlus className="w-3.5 h-3.5" />}
                onClick={() => {
                  setPickerSearch('');
                  setPickerOpen(true);
                }}
              >
                Pilih dari Katalog
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={addManualItem}
              >
                Tambah Baris
              </Button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-3 py-3 w-10">NO</th>
                    <th className="px-3 py-3 min-w-[220px]">NAMA BARANG / JASA</th>
                    <th className="px-3 py-3 w-24">QTY</th>
                    <th className="px-3 py-3 w-28">SATUAN</th>
                    <th className="px-3 py-3 w-36 text-right">HARGA SATUAN</th>
                    <th className="px-3 py-3 w-32 text-right">DISKON</th>
                    <th className="px-3 py-3 w-36 text-right">SUBTOTAL</th>
                    <th className="px-3 py-3 w-12 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={item.itemName}
                          onChange={(e) => updateItem(idx, { itemName: e.target.value })}
                          placeholder="Nama barang / jasa..."
                          className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                        />
                        {item.productCode && (
                          <span className="text-[10px] font-mono text-slate-400 mt-0.5 block">
                            SKU: {item.productCode}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0.01}
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(idx, { quantity: Number(e.target.value) || 0 })
                          }
                          className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={item.unit}
                          onChange={(e) => updateItem(idx, { unit: e.target.value })}
                          className="w-full h-[34px] px-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                        >
                          {unitChoices.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0}
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateItem(idx, { unitPrice: Number(e.target.value) || 0 })
                          }
                          className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-right text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0}
                          value={item.discountAmount}
                          onChange={(e) =>
                            updateItem(idx, { discountAmount: Number(e.target.value) || 0 })
                          }
                          className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-right text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatIDR(item.subtotal)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Section 3: Ringkasan Biaya & Catatan */}
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Ringkasan Biaya &amp; Pajak
            </h2>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <FormField label="Catatan Pesanan untuk Supplier">
                <TextareaInput
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Instruksi pengiriman ke gudang, syarat pengemasan, atau lampiran spesifikasi..."
                />
              </FormField>
            </div>

            <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="grid grid-cols-3 gap-3">
                <FormField label="Diskon Tambahan (Rp)">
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
                    <option value="0">Non-PKP (0%)</option>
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
                  <span>Subtotal Item</span>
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
                  <span>Grand Total PO</span>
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
            variant="secondary"
            loading={submitting}
            disabled={submitting}
            onClick={() => handleSaveOrder('DRAFT')}
          >
            Simpan Draft PO
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={submitting}
            disabled={submitting}
            onClick={() => handleSaveOrder('ORDERED')}
          >
            Terbitkan Pesanan (PO)
          </Button>
        </div>
      </div>

      {/* Modal Pilih PR Sumber */}
      <Modal
        open={selectPrModalOpen}
        onClose={() => setSelectPrModalOpen(false)}
        title="Pilih Permintaan Pembelian (PR)"
        subtitle="Tarik data item dari Permintaan Pembelian atau buat PO secara langsung."
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSelectedPrId('');
                setSelectPrModalOpen(false);
              }}
            >
              Buat PO Langsung Tanpa PR
            </Button>
            <Button type="button" variant="outline" onClick={() => setSelectPrModalOpen(false)}>
              Tutup
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={prSearch}
              onChange={(e) => setPrSearch(e.target.value)}
              placeholder="Cari nomor PR, keperluan, atau nama pemohon..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[340px] overflow-y-auto">
            {modalFilteredPrs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Tidak ada Permintaan Pembelian yang siap dikonversi.
              </div>
            ) : (
              modalFilteredPrs.map((pr) => {
                const st = PR_STATUS_META[pr.status] || PR_STATUS_META.DRAFT;
                return (
                  <div
                    key={pr.id}
                    onClick={() => {
                      setSelectedPrId(pr.id);
                      setSelectPrModalOpen(false);
                    }}
                    className="p-3.5 hover:bg-sky-50/70 cursor-pointer flex items-start justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                          {pr.requisitionNumber}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {pr.purposeTitle}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Pemohon: {pr.requesterName} • {pr.items.length} item • Est.{' '}
                        <span className="font-mono font-semibold text-slate-700">
                          {formatIDR(pr.estimatedTotal)}
                        </span>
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

      {/* Modal Katalog Produk */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Pilih Produk / Jasa dari Katalog"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="Cari kode SKU, nama produk, atau kategori..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[340px] overflow-y-auto">
            {filteredProducts.map((prod) => (
              <div
                key={prod.id}
                onClick={() => addFromProduct(prod)}
                className="p-3 hover:bg-sky-50/60 cursor-pointer flex items-center justify-between gap-3 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#0D5C7A]">
                      {prod.code}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">{prod.name}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {prod.category} • Satuan: {prod.unit}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-800">
                  {formatIDR(prod.cost > 0 ? prod.cost : prod.price)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
