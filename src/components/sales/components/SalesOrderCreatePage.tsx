import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  Search,
  Warehouse,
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
import { formatIDR, QUOTATION_STATUS_META } from '../../../utils/quotationCalculator';
import type { QuotationRecord } from '../types/quotation.types';

export interface StockAvailabilityRow {
  itemId: string;
  productId: string;
  productCode: string;
  itemName: string;
  itemType: 'PHYSICAL' | 'SERVICE';
  unit: string;
  requestedQty: number;
  physicalStock: number | null;
  reservedQty: number;
  availableStock: number | null;
  remainingAfterOrder: number | null;
  status: 'AVAILABLE' | 'LOW' | 'INSUFFICIENT' | 'OUT_OF_STOCK' | 'NON_STOCK';
}

interface WarehouseOption {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: string;
  status: string;
}

interface SalesOrderCreatePageProps {
  quotations: QuotationRecord[];
  tenantId: string;
  businessId: string;
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

const STOCK_STATUS_META: Record<
  StockAvailabilityRow['status'],
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  AVAILABLE: { label: 'Stok Tersedia', tone: 'success' },
  LOW: { label: 'Stok Menipis', tone: 'warning' },
  INSUFFICIENT: { label: 'Stok Kurang', tone: 'danger' },
  OUT_OF_STOCK: { label: 'Stok Habis', tone: 'danger' },
  NON_STOCK: { label: 'Non-Stock (Jasa)', tone: 'neutral' },
};

export function SalesOrderCreatePage({
  quotations,
  tenantId,
  businessId,
  onCancel,
  onCreated,
  onError,
}: SalesOrderCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const eligibleQuotations = useMemo(
    () =>
      quotations.filter(
        (q) =>
          !q.convertedToSoCode &&
          q.status !== 'REJECTED' &&
          q.status !== 'CANCELLED' &&
          q.status !== 'EXPIRED'
      ),
    [quotations]
  );

  const [selectedQuotationId, setSelectedQuotationId] = useState<string>('');
  const [selectModalOpen, setSelectModalOpen] = useState<boolean>(true);
  const [modalSearchQuery, setModalSearchQuery] = useState<string>('');

  const [orderDate, setOrderDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [generatedSoCode, setGeneratedSoCode] = useState<string>('');
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');

  const [stockRows, setStockRows] = useState<StockAvailabilityRow[]>([]);
  const [checkingStock, setCheckingStock] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Reserve All state: boolean flag. Before clicking Reserve All, Qty Rsv = 0.
  const [isReservedAll, setIsReservedAll] = useState<boolean>(false);

  // Keep selectedQuotationId valid if currently selected quotation is removed
  useEffect(() => {
    if (
      selectedQuotationId &&
      !eligibleQuotations.some((q) => q.id === selectedQuotationId)
    ) {
      setSelectedQuotationId('');
    }
  }, [eligibleQuotations, selectedQuotationId]);

  // Reset isReservedAll whenever selected quotation changes
  useEffect(() => {
    setIsReservedAll(false);
  }, [selectedQuotationId]);

  const selectedQuotation = useMemo(
    () => eligibleQuotations.find((q) => q.id === selectedQuotationId) || null,
    [eligibleQuotations, selectedQuotationId]
  );

  const modalFilteredQuotations = useMemo(() => {
    const q = modalSearchQuery.trim().toLowerCase();
    if (!q) return eligibleQuotations;
    return eligibleQuotations.filter(
      (item) =>
        item.quotationNumber.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        (item.companyName || '').toLowerCase().includes(q) ||
        item.projectTitle.toLowerCase().includes(q)
    );
  }, [eligibleQuotations, modalSearchQuery]);

  // Fetch warehouses once
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/warehouses?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
            businessId
          )}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          const list = Array.isArray(json.data?.warehouses)
            ? (json.data.warehouses as WarehouseOption[]).filter((w) => w.status === 'ACTIVE')
            : [];
          setWarehouses(list);
          if (list.length > 0) {
            setSelectedWarehouseId((prev) => prev || list[0].id);
          }
        }
      } catch {
        // Fallback silently
      }
    })();
    return () => {
      active = false;
    };
  }, [tenantId, businessId, scopeHeaders]);

  // Generate next RSVYYYYMMXXXXX code when orderDate changes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/sales-orders/number/generate?orderDate=${encodeURIComponent(
            orderDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedSoCode(String(json.code));
        }
      } catch {
        // Ignore transient failure
      }
    })();
    return () => {
      active = false;
    };
  }, [orderDate, tenantId, businessId, scopeHeaders]);

  // Check stock availability whenever selected quotation changes
  useEffect(() => {
    if (!selectedQuotation) {
      setStockRows([]);
      return;
    }
    let active = true;
    setCheckingStock(true);
    (async () => {
      try {
        const res = await fetch('/api/sales-orders/stock-check', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...scopeHeaders,
          },
          body: JSON.stringify({ items: selectedQuotation.items || [] }),
        });
        if (res.ok && active) {
          const json = await res.json();
          setStockRows(Array.isArray(json.availability) ? json.availability : []);
        }
      } catch {
        if (active) setStockRows([]);
      } finally {
        if (active) setCheckingStock(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedQuotation, scopeHeaders]);

  const stockMap = useMemo(() => {
    const map = new Map<string, StockAvailabilityRow>();
    for (const row of stockRows) {
      map.set(row.itemId || row.productCode, row);
    }
    return map;
  }, [stockRows]);

  const stockSummary = useMemo(() => {
    let physicalCount = 0;
    let serviceCount = 0;
    let shortageCount = 0;
    let lowCount = 0;
    for (const row of stockRows) {
      if (row.itemType === 'SERVICE') {
        serviceCount += 1;
      } else {
        physicalCount += 1;
        if (row.status === 'INSUFFICIENT' || row.status === 'OUT_OF_STOCK') {
          shortageCount += 1;
        } else if (row.status === 'LOW') {
          lowCount += 1;
        }
      }
    }
    return { physicalCount, serviceCount, shortageCount, lowCount };
  }, [stockRows]);

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => w.id === selectedWarehouseId) || null,
    [warehouses, selectedWarehouseId]
  );

  async function handleConfirmCreate() {
    if (!selectedQuotation || submitting) return;
    setSubmitting(true);
    try {
      const warehouseLabel = selectedWarehouse
        ? `${selectedWarehouse.warehouseCode} — ${selectedWarehouse.warehouseName}`
        : undefined;
      const res = await fetch(
        `/api/sales-orders/from-quotation/${encodeURIComponent(selectedQuotation.id)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...scopeHeaders,
          },
          body: JSON.stringify({
            orderDate,
            warehouseId: selectedWarehouse?.id,
            warehouseName: warehouseLabel,
            notes: orderNotes.trim(),
          }),
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(payload.error || 'Gagal membuat pesanan penjualan.');
        return;
      }
      await onCreated(
        `Pesanan Penjualan ${payload.salesOrder?.code || generatedSoCode} berhasil dibuat dari penawaran ${selectedQuotation.quotationNumber}.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan pesanan penjualan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Penjualan (Sales)',
          { label: 'Pesanan Penjualan', onClick: onCancel },
          'Buat Pesanan',
        ]}
        title="Buat Pesanan Penjualan Baru"
        subtitle={
          selectedQuotation
            ? `No. Pesanan ${generatedSoCode || 'RSV...'} · Ref. Penawaran ${selectedQuotation.quotationNumber} · Nilai ${formatIDR(selectedQuotation.grandTotal)}`
            : 'Pilih penawaran sumber untuk diproses menjadi Pesanan Penjualan'
        }
      />

      {eligibleQuotations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada Penawaran yang siap dibuat Pesanan Penjualan
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Semua penawaran aktif sudah dikonversi menjadi Pesanan Penjualan atau belum ada penawaran baru. Buat penawaran terlebih dahulu di menu Penawaran.
          </p>
          <div className="pt-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Kembali ke Daftar Pesanan
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Modal: Pilih Penawaran Sumber (Popup List SO / Penawaran) */}
          <Modal
            open={selectModalOpen}
            onClose={() => {
              if (!selectedQuotationId) {
                onCancel();
              } else {
                setSelectModalOpen(false);
              }
            }}
            title="Pilih Penawaran Sumber untuk Pesanan Penjualan"
            maxWidth="max-w-2xl"
            footer={
              <div className="flex items-center justify-between w-full">
                <Button type="button" variant="outline" onClick={onCancel}>
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={!selectedQuotationId}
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
                  placeholder="Cari nomor penawaran, pelanggan, atau nama proyek..."
                  className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </div>

              {modalFilteredQuotations.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Tidak ada penawaran yang sesuai dengan pencarian.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[360px] overflow-y-auto">
                  {modalFilteredQuotations.map((q) => {
                    const active = q.id === selectedQuotationId;
                    const stMeta =
                      QUOTATION_STATUS_META[q.status] || QUOTATION_STATUS_META.DRAFT;
                    return (
                      <div
                        key={q.id}
                        onClick={() => setSelectedQuotationId(q.id)}
                        className={`p-3.5 cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                          active ? 'bg-[#E6F4FA]/80 border-l-4 border-l-[#0D5C7A]' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                              {q.quotationNumber}
                            </span>
                            <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                          </div>
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {q.companyName || q.customerName}
                            {q.projectTitle ? ` — ${q.projectTitle}` : ''}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Tanggal: {q.quotationDate} · PIC: {q.salesPersonName || '-'}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <span className="font-mono tabular-nums text-xs font-bold text-slate-900 block">
                            {formatIDR(q.grandTotal)}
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
            {/* Section 1: Informasi Pesanan & Ubah Penawaran Sumber */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Referensi Penawaran &amp; Informasi Pesanan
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
                  Ganti Penawaran Sumber
                </Button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <FormField label="No. Pesanan Penjualan" required>
                    <TextInput
                      value={generatedSoCode || 'Memuat kode...'}
                      readOnly
                      className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                    />
                  </FormField>

                  <FormField label="Tanggal Pesanan" required>
                    <TextInput
                      type="date"
                      value={orderDate}
                      onChange={(e) => setOrderDate(e.target.value)}
                      className="font-mono"
                    />
                  </FormField>

                  <FormField label="Ref. Penawaran (No. SO)">
                    <TextInput
                      value={selectedQuotation?.quotationNumber || '-'}
                      readOnly
                      className="font-mono bg-slate-50 text-slate-700 font-semibold"
                    />
                  </FormField>

                  <FormField label="PIC Sales">
                    <TextInput
                      value={selectedQuotation?.salesPersonName || '-'}
                      readOnly
                      className="bg-slate-50 text-slate-700"
                    />
                  </FormField>

                  <FormField label="Gudang Sumber / Pengiriman">
                    <SelectInput
                      value={selectedWarehouseId}
                      onChange={(e) => setSelectedWarehouseId(e.target.value)}
                    >
                      {warehouses.length === 0 ? (
                        <option value="">Gudang Utama (Default)</option>
                      ) : (
                        warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.warehouseCode} — {w.warehouseName}
                          </option>
                        ))
                      )}
                    </SelectInput>
                  </FormField>

                  <FormField label="Catatan Pesanan" className="sm:col-span-3">
                    <TextInput
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Catatan operasional / instruksi gudang..."
                    />
                  </FormField>
                </div>
              </div>
            </section>

            {/* Section 2: Detail Pelanggan, Proyek & Ketentuan Pembayaran */}
            {selectedQuotation && (
              <section className="space-y-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Detail Pelanggan &amp; Ketentuan Pembayaran
                  </h2>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                  <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 text-xs">
                    {/* Data Pelanggan */}
                    <div className="p-4 space-y-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Informasi Pelanggan
                      </p>
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <dt className="text-[11px] text-slate-500">Pelanggan / Perusahaan</dt>
                          <dd className="font-semibold text-slate-900 mt-0.5">
                            {selectedQuotation.companyName || selectedQuotation.customerName}
                          </dd>
                          <dd className="font-mono text-[11px] text-slate-500">
                            Kode: {selectedQuotation.customerCode || '-'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-slate-500">PIC Kontak</dt>
                          <dd className="font-medium text-slate-900 mt-0.5">
                            {selectedQuotation.customerContactName || selectedQuotation.customerName}
                          </dd>
                          <dd className="text-[11px] text-slate-500">
                            {[selectedQuotation.customerPhone, selectedQuotation.customerEmail]
                              .filter(Boolean)
                              .join(' · ') || '-'}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-[11px] text-slate-500">Alamat Pengiriman / Penagihan</dt>
                          <dd className="text-slate-700 mt-0.5 leading-relaxed">
                            {selectedQuotation.customerAddress || '-'}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    {/* Proyek & Ketentuan Pembayaran */}
                    <div className="p-4 space-y-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Proyek &amp; Ketentuan Pembayaran
                      </p>
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {selectedQuotation.projectTitle && (
                          <div>
                            <dt className="text-[11px] text-slate-500">Event / Proyek</dt>
                            <dd className="font-semibold text-slate-900 mt-0.5">
                              {selectedQuotation.projectTitle}
                            </dd>
                            {selectedQuotation.projectLocation && (
                              <dd className="text-[11px] text-slate-500">
                                {selectedQuotation.projectLocation}
                              </dd>
                            )}
                          </div>
                        )}
                        <div>
                          <dt className="text-[11px] text-slate-500">Metode Pembayaran</dt>
                          <dd className="font-medium text-slate-900 mt-0.5">
                            {selectedQuotation.paymentMethod || 'Transfer Bank'}
                          </dd>
                          {selectedQuotation.eventStartDate && (
                            <dd className="font-mono text-[11px] text-slate-500">
                              Jadwal: {selectedQuotation.eventStartDate}
                              {selectedQuotation.eventEndDate &&
                              selectedQuotation.eventEndDate !== selectedQuotation.eventStartDate
                                ? ` s/d ${selectedQuotation.eventEndDate}`
                                : ''}
                            </dd>
                          )}
                        </div>
                      </dl>

                      {Array.isArray(selectedQuotation.paymentTerms) &&
                        selectedQuotation.paymentTerms.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 space-y-1.5">
                            <span className="text-[11px] font-medium text-slate-500 block">
                              Termin Pembayaran Terdaftar:
                            </span>
                            <div className="space-y-1">
                              {selectedQuotation.paymentTerms.map((term) => {
                                const termAmount =
                                  term.type === 'PERCENT'
                                    ? Math.round((selectedQuotation.grandTotal * term.value) / 100)
                                    : term.value;
                                return (
                                  <div
                                    key={term.id}
                                    className="flex items-center justify-between gap-2 text-xs text-slate-700"
                                  >
                                    <span>
                                      {term.label}
                                      {term.dueCondition ? ` (${term.dueCondition})` : ''}
                                    </span>
                                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                                      {formatIDR(termAmount)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Section 3: Detail Produk / Layanan & Ketersediaan Stock */}
            {selectedQuotation && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Detail Item &amp; Ketersediaan Stock
                    </h2>
                    <div className="flex-1 h-px bg-slate-200" />
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedWarehouse && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 whitespace-nowrap shrink-0 mr-1">
                        <Warehouse className="w-3.5 h-3.5 text-slate-400" />
                        {selectedWarehouse.warehouseCode}
                      </span>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant={isReservedAll ? 'primary' : 'outline'}
                      onClick={() => setIsReservedAll((prev) => !prev)}
                    >
                      {isReservedAll ? 'Reserved Active (Batalkan)' : 'Reserve All'}
                    </Button>
                  </div>
                </div>

                {/* Stock Readiness Alert Strip */}
                {!checkingStock && stockRows.length > 0 && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
                      stockSummary.shortageCount > 0
                        ? 'bg-red-50/70 border-red-200 text-red-800'
                        : stockSummary.lowCount > 0
                        ? 'bg-amber-50/70 border-amber-200 text-amber-800'
                        : 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {stockSummary.shortageCount > 0 || stockSummary.lowCount > 0 ? (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      )}
                      <span className="font-medium">
                        {isReservedAll
                          ? stockSummary.shortageCount > 0
                            ? `Perhatian: ${stockSummary.shortageCount} item produk fisik memiliki stok tersedia kurang dari permintaan reservasi.`
                            : 'Seluruh item berhasil di-reserve dari gudang.'
                          : 'Klik tombol "Reserve All" untuk mengalokasikan (reserve) stok pesanan dari gudang.'}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums text-[11px]">
                      {stockSummary.physicalCount} item fisik · {stockSummary.serviceCount} item jasa
                    </div>
                  </div>
                )}

                {/* Item & Stock Table Card (SKU | Produk | QTY Pesan | Qty Rsv | Stock | Status) */}
                <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                        <tr>
                          <th className="px-4 py-3">SKU</th>
                          <th className="px-4 py-3">Produk / Layanan</th>
                          <th className="px-4 py-3 text-right">QTY Pesan</th>
                          <th className="px-4 py-3 text-right">Qty Rsv</th>
                          <th className="px-4 py-3 text-right">Stock</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {checkingStock ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                              Memeriksa ketersediaan stok produk dari gudang...
                            </td>
                          </tr>
                        ) : (selectedQuotation.items || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                              Tidak ada item dalam penawaran ini.
                            </td>
                          </tr>
                        ) : (
                          selectedQuotation.items.map((item) => {
                            const stock =
                              stockMap.get(item.id) || stockMap.get(item.productCode);
                            const stBadge = stock
                              ? STOCK_STATUS_META[stock.status]
                              : item.itemType === 'SERVICE'
                              ? STOCK_STATUS_META.NON_STOCK
                              : STOCK_STATUS_META.AVAILABLE;

                            const qtyRsv = isReservedAll ? item.quantity : 0;

                            return (
                              <tr key={item.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                                  {item.productCode}
                                </td>
                                <td className="px-4 py-3">
                                  <span className="font-medium text-slate-900 block">
                                    {item.itemName}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    {(stock?.itemType || item.itemType) === 'SERVICE'
                                      ? 'Layanan / Jasa'
                                      : 'Produk Fisik'}{' '}
                                    · Satuan {item.unit}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                  {item.quantity} {item.unit}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#0D5C7A] whitespace-nowrap">
                                  {qtyRsv} {item.unit}
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                  {stock?.physicalStock !== null &&
                                  stock?.physicalStock !== undefined
                                    ? `${stock.physicalStock} ${item.unit}`
                                    : 'Non-Stock'}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <StatusBadge label={stBadge.label} tone={stBadge.tone} />
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Footer */}
                  <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="text-slate-600">
                      Total Item: <strong className="text-slate-900">{selectedQuotation.items.length} jenis item</strong> ({stockSummary.physicalCount} fisik, {stockSummary.serviceCount} jasa)
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mr-2">
                        Total Nilai Pesanan
                      </span>
                      <span className="text-sm font-mono tabular-nums font-bold text-[#0D5C7A]">
                        {formatIDR(selectedQuotation.grandTotal)}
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
                disabled={!selectedQuotation || checkingStock || submitting}
                onClick={handleConfirmCreate}
              >
                Simpan Pesanan
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
