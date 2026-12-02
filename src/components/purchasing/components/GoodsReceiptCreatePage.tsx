import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck, PackageCheck, Search, Warehouse } from 'lucide-react';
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
  PO_STATUS_META,
  type GoodsCondition,
  type PurchaseOrderRecord,
  type WarehouseOption,
} from '../types/purchasing.types';

interface ReceiptLineDraft {
  poItemId: string;
  productId?: string;
  productCode?: string;
  itemName: string;
  unit: string;
  orderedQty: number;
  previouslyReceivedQty: number;
  remainingQty: number;
  receivedNowQty: number;
  condition: GoodsCondition;
  notes: string;
}

interface GoodsReceiptCreatePageProps {
  orders: PurchaseOrderRecord[];
  warehouses: WarehouseOption[];
  tenantId: string;
  businessId: string;
  initialOrderId?: string;
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function GoodsReceiptCreatePage({
  orders,
  warehouses,
  tenantId,
  businessId,
  initialOrderId,
  onCancel,
  onCreated,
  onError,
}: GoodsReceiptCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const receivableOrders = useMemo(
    () =>
      orders.filter(
        (po) =>
          (po.status === 'ORDERED' || po.status === 'PARTIAL_RECEIVED') &&
          po.items.some((it) => it.quantity > (it.receivedQty || 0))
      ),
    [orders]
  );

  const [selectedPoId, setSelectedPoId] = useState<string>(() => {
    if (initialOrderId && receivableOrders.some((o) => o.id === initialOrderId)) {
      return initialOrderId;
    }
    return '';
  });
  const [selectPoModalOpen, setSelectPoModalOpen] = useState<boolean>(() => !initialOrderId);
  const [poSearch, setPoSearch] = useState('');

  const [generatedGrCode, setGeneratedGrCode] = useState('');
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [warehouseId, setWarehouseId] = useState<string>(warehouses[0]?.id || '');
  const [deliveryNoteNumber, setDeliveryNoteNumber] = useState('');
  const [courierName, setCourierName] = useState('');
  const [receiverName, setReceiverName] = useState('Staff Gudang');
  const [notes, setNotes] = useState('');
  const [lineDrafts, setLineDrafts] = useState<ReceiptLineDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const selectedPo = useMemo(
    () => receivableOrders.find((o) => o.id === selectedPoId) || null,
    [receivableOrders, selectedPoId]
  );

  // Sync line items & warehouse from selected PO
  useEffect(() => {
    if (!selectedPo) {
      setLineDrafts([]);
      return;
    }
    if (selectedPo.warehouseId) {
      setWarehouseId(selectedPo.warehouseId);
    } else if (warehouses.length > 0) {
      setWarehouseId((prev) => prev || warehouses[0].id);
    }

    setLineDrafts(
      selectedPo.items
        .map((it) => {
          const prevRec = Number(it.receivedQty) || 0;
          const remaining = Math.max(0, it.quantity - prevRec);
          return {
            poItemId: it.id,
            productId: it.productId,
            productCode: it.productCode,
            itemName: it.itemName,
            unit: it.unit,
            orderedQty: it.quantity,
            previouslyReceivedQty: prevRec,
            remainingQty: remaining,
            receivedNowQty: remaining,
            condition: 'BAIK' as GoodsCondition,
            notes: '',
          };
        })
        .filter((line) => line.remainingQty > 0)
    );
  }, [selectedPo, warehouses]);

  // Generate GRYYYYMMXXXXX
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/purchasing/receipts/number/generate?receiptDate=${encodeURIComponent(
            receiptDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedGrCode(String(json.code));
        }
      } catch {
        // Fallback handled on submit
      }
    })();
    return () => {
      active = false;
    };
  }, [receiptDate, tenantId, businessId, scopeHeaders]);

  const modalFilteredOrders = useMemo(() => {
    const q = poSearch.trim().toLowerCase();
    if (!q) return receivableOrders;
    return receivableOrders.filter(
      (po) =>
        po.code.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        (po.requisitionCode || '').toLowerCase().includes(q)
    );
  }, [receivableOrders, poSearch]);

  function updateLine(poItemId: string, patch: Partial<ReceiptLineDraft>) {
    setLineDrafts((prev) =>
      prev.map((line) => {
        if (line.poItemId !== poItemId) return line;
        const next = { ...line, ...patch };
        if (patch.receivedNowQty !== undefined) {
          next.receivedNowQty = Math.max(
            0,
            Math.min(line.remainingQty, Number(patch.receivedNowQty) || 0)
          );
        }
        return next;
      })
    );
  }

  function handleFillAllRemaining() {
    setLineDrafts((prev) =>
      prev.map((line) => ({ ...line, receivedNowQty: line.remainingQty }))
    );
  }

  async function handleSaveReceipt(status: 'INSPECTING' | 'RECEIVED') {
    if (submitting) return;
    if (!selectedPo) {
      onError('Pilih Pesanan Pembelian (PO) terlebih dahulu.');
      return;
    }
    if (!warehouseId) {
      onError('Gudang penerima wajib dipilih.');
      return;
    }
    const itemsToSubmit = lineDrafts.filter((l) => l.receivedNowQty > 0);
    if (itemsToSubmit.length === 0) {
      onError('Minimal satu barang harus memiliki Qty Diterima Sekarang > 0.');
      return;
    }

    const wh = warehouses.find((w) => w.id === warehouseId);
    setSubmitting(true);
    try {
      const res = await fetch('/api/purchasing/receipts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          purchaseOrderId: selectedPo.id,
          receiptDate,
          warehouseId,
          warehouseName: wh?.warehouseName || 'Gudang Utama',
          deliveryNoteNumber: deliveryNoteNumber.trim(),
          courierName: courierName.trim(),
          receiverName: receiverName.trim(),
          status,
          notes: notes.trim(),
          items: itemsToSubmit,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(payload.error || 'Gagal menyimpan bukti penerimaan barang.');
        return;
      }

      const savedCode = payload.receipt?.code || generatedGrCode;
      await onCreated(
        status === 'INSPECTING'
          ? `Dokumen ${savedCode} disimpan dalam status Inspeksi QC.`
          : `Penerimaan ${savedCode} berhasil dikonfirmasi untuk PO ${selectedPo.code}.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan penerimaan barang.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Pembelian (Purchasing)',
          { label: 'Penerimaan', onClick: onCancel },
          'Buat Penerimaan Barang',
        ]}
        title="Buat Bukti Penerimaan Barang (Goods Receipt)"
        subtitle={`No. Penerimaan ${generatedGrCode || 'GR...'} · ${
          selectedPo ? `PO ${selectedPo.code} — ${selectedPo.supplierName}` : 'Belum memilih PO'
        }`}
      />

      {receivableOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <PackageCheck className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada Pesanan Pembelian (PO) yang siap diterima
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Semua PO aktif sudah diterima lengkap atau belum ada PO berstatus Dipesan (Aktif).
          </p>
          <div className="pt-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Kembali ke Daftar Penerimaan
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Section 1: Informasi Penerimaan */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1">
                <Warehouse className="w-4 h-4 text-[#0D5C7A]" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Informasi Penerimaan &amp; Referensi PO
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelectPoModalOpen(true)}
              >
                {selectedPo ? `Ganti PO (${selectedPo.code})` : 'Pilih PO'}
              </Button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField label="No. Penerimaan (GRN)" required>
                  <TextInput
                    value={generatedGrCode || 'GR...'}
                    readOnly
                    className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                  />
                </FormField>

                <FormField label="Referensi PO & Supplier">
                  <TextInput
                    value={
                      selectedPo
                        ? `${selectedPo.code} — ${selectedPo.supplierName}`
                        : 'Pilih PO terlebih dahulu'
                    }
                    readOnly
                    className="bg-slate-50 font-medium"
                  />
                </FormField>

                <FormField label="Tanggal Terima Barang" required>
                  <TextInput
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="font-mono"
                  />
                </FormField>

                <FormField label="Gudang Penerima" required>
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

                <FormField label="No. Surat Jalan Supplier">
                  <TextInput
                    value={deliveryNoteNumber}
                    onChange={(e) => setDeliveryNoteNumber(e.target.value)}
                    placeholder="e.g. SJ-SUP/2026/11/001"
                    mono
                  />
                </FormField>

                <FormField label="Nama Kurir / Pengantar">
                  <TextInput
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="Nama kurir / ekspedisi..."
                  />
                </FormField>

                <FormField label="Petugas Penerima / QC Gudang" required>
                  <TextInput
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="Nama petugas gudang..."
                  />
                </FormField>

                <FormField label="Catatan Inspeksi" className="sm:col-span-2 lg:col-span-1">
                  <TextInput
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Kondisi segel/kemasan..."
                  />
                </FormField>
              </div>
            </div>
          </section>

          {/* Section 2: Rincian Barang Diterima */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Rincian Barang Diterima
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              {lineDrafts.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  leftIcon={<CheckCheck className="w-3.5 h-3.5" />}
                  onClick={handleFillAllRemaining}
                >
                  Terima Semua Sisa
                </Button>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-3 w-10">NO</th>
                      <th className="px-3 py-3 min-w-[200px]">BARANG / ITEM PO</th>
                      <th className="px-3 py-3 text-center">QTY PO</th>
                      <th className="px-3 py-3 text-center">SUDAH DITERIMA</th>
                      <th className="px-3 py-3 text-center">SISA</th>
                      <th className="px-3 py-3 w-36">TERIMA SEKARANG</th>
                      <th className="px-3 py-3 w-32">KONDISI</th>
                      <th className="px-3 py-3 min-w-[160px]">CATATAN QC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lineDrafts.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                          Pilih Pesanan Pembelian (PO) untuk menampilkan rincian barang yang akan diterima.
                        </td>
                      </tr>
                    ) : (
                      lineDrafts.map((line, idx) => (
                        <tr key={line.poItemId} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-2.5">
                            <span className="font-semibold text-slate-900 block">
                              {line.itemName}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">
                              {[line.productCode, line.unit].filter(Boolean).join(' • ')}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono text-slate-600">
                            {line.orderedQty}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono text-slate-500">
                            {line.previouslyReceivedQty}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono font-semibold text-[#0D5C7A]">
                            {line.remainingQty}
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={0}
                              max={line.remainingQty}
                              step="any"
                              value={line.receivedNowQty}
                              onChange={(e) =>
                                updateLine(line.poItemId, {
                                  receivedNowQty: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <select
                              value={line.condition}
                              onChange={(e) =>
                                updateLine(line.poItemId, {
                                  condition: e.target.value as GoodsCondition,
                                })
                              }
                              className="w-full h-[34px] px-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                            >
                              <option value="BAIK">Baik</option>
                              <option value="KURANG">Kurang</option>
                              <option value="RUSAK">Rusak</option>
                            </select>
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="text"
                              value={line.notes}
                              onChange={(e) =>
                                updateLine(line.poItemId, { notes: e.target.value })
                              }
                              placeholder="Catatan inspeksi..."
                              className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-[#0D5C7A]"
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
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
              disabled={!selectedPo || submitting}
              onClick={() => handleSaveReceipt('INSPECTING')}
            >
              Simpan sebagai Inspeksi QC
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              disabled={!selectedPo || submitting}
              onClick={() => handleSaveReceipt('RECEIVED')}
            >
              Konfirmasi Barang Diterima
            </Button>
          </div>
        </div>
      )}

      {/* Modal Pilih PO */}
      <Modal
        open={selectPoModalOpen}
        onClose={() => {
          if (!selectedPoId) {
            onCancel();
          } else {
            setSelectPoModalOpen(false);
          }
        }}
        title="Pilih Pesanan Pembelian (PO) untuk Diterima"
        subtitle="Hanya menampilkan PO aktif yang masih memiliki sisa item untuk diterima."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={poSearch}
              onChange={(e) => setPoSearch(e.target.value)}
              placeholder="Cari nomor PO, supplier, atau ref PR..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[340px] overflow-y-auto">
            {modalFilteredOrders.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Tidak ada PO yang sesuai pencarian.
              </div>
            ) : (
              modalFilteredOrders.map((po) => {
                const st = PO_STATUS_META[po.status] || PO_STATUS_META.ORDERED;
                return (
                  <div
                    key={po.id}
                    onClick={() => {
                      setSelectedPoId(po.id);
                      setSelectPoModalOpen(false);
                    }}
                    className="p-3.5 hover:bg-sky-50/70 cursor-pointer flex items-start justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                          {po.code}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {po.supplierName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Tgl PO: {po.orderDate} • {po.items.length} item • Total:{' '}
                        <span className="font-mono font-semibold text-slate-700">
                          {formatIDR(po.grandTotal)}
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
    </div>
  );
}
