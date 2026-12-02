import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Plus,
  Search,
  Truck,
  X,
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
import type { InvoiceRecord } from '../SalesPage';

interface WarehouseOption {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: string;
  status: string;
}

interface SalesOrderRef {
  id: string;
  code: string;
  customerType?: 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';
  projectLocation?: string;
  customerAddress?: string;
  customerPhone?: string;
  warehouseId?: string;
  warehouseName?: string;
}

interface ExistingShipmentRef {
  id: string;
  code: string;
  invoiceId?: string;
  invoiceCode?: string;
  invoiceIds?: string[];
  invoiceCodes?: string[];
}

interface ShipmentCreatePageProps {
  invoices: InvoiceRecord[];
  salesOrders: SalesOrderRef[];
  existingShipments: ExistingShipmentRef[];
  tenantId: string;
  businessId: string;
  initialInvoiceId?: string;
  onCancel: () => void;
  onCreated: (message: string, createdCode: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function ShipmentCreatePage({
  invoices,
  salesOrders,
  existingShipments,
  tenantId,
  businessId,
  initialInvoiceId,
  onCancel,
  onCreated,
  onError,
}: ShipmentCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const shipmentByInvoiceMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const shp of existingShipments) {
      if (Array.isArray(shp.invoiceIds)) {
        for (const id of shp.invoiceIds) {
          if (id) map.set(id, shp.code);
        }
      }
      if (Array.isArray(shp.invoiceCodes)) {
        for (const code of shp.invoiceCodes) {
          if (code) map.set(code, shp.code);
        }
      }
      if (shp.invoiceId) map.set(shp.invoiceId, shp.code);
      if (shp.invoiceCode) map.set(shp.invoiceCode, shp.code);
    }
    return map;
  }, [existingShipments]);

  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>(() => {
    if (initialInvoiceId && invoices.some((inv) => inv.id === initialInvoiceId)) {
      return [initialInvoiceId];
    }
    return [];
  });

  // Draft selection inside multi-select modal
  const [selectModalOpen, setSelectModalOpen] = useState<boolean>(() => !initialInvoiceId);
  const [draftModalIds, setDraftModalIds] = useState<string[]>(() =>
    initialInvoiceId && invoices.some((inv) => inv.id === initialInvoiceId)
      ? [initialInvoiceId]
      : []
  );
  const [modalSearchQuery, setModalSearchQuery] = useState<string>('');
  const [tableSearchQuery, setTableSearchQuery] = useState<string>('');

  const [shippingDate, setShippingDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [estimatedArrivalDate, setEstimatedArrivalDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [generatedDoCode, setGeneratedDoCode] = useState<string>('');
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [courier, setCourier] = useState<string>('Armada Internal Zyvora');
  const [driverName, setDriverName] = useState<string>('');
  const [driverPhone, setDriverPhone] = useState<string>('');
  const [vehicleNumber, setVehicleNumber] = useState<string>('');
  const [shippingNotes, setShippingNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const enrichedInvoices = useMemo(() => {
    return invoices
      .filter((inv) => {
        const linkedSo = salesOrders.find(
          (so) =>
            (inv.orderId && so.id === inv.orderId) ||
            (inv.orderCode && so.code === inv.orderCode)
        );
        const resolvedCustomerType = inv.customerType || linkedSo?.customerType;
        return resolvedCustomerType !== 'EVENT';
      })
      .map((inv) => {
        const linkedSo = salesOrders.find(
          (so) =>
            (inv.orderId && so.id === inv.orderId) ||
            (inv.orderCode && so.code === inv.orderCode)
        );
        const resolvedAddress =
          inv.customerAddress ||
          linkedSo?.projectLocation ||
          linkedSo?.customerAddress ||
          inv.eventTitle ||
          '-';
        const resolvedPhone = inv.customerPhone || linkedSo?.customerPhone || '-';
        const resolvedDate = inv.invoiceDate || (inv.createdAt ? inv.createdAt.slice(0, 10) : '-');
        const resolvedCustomerName = inv.companyName || inv.clientName || '-';
        return {
          ...inv,
          resolvedAddress,
          resolvedPhone,
          resolvedDate,
          resolvedCustomerName,
          linkedWarehouseId: linkedSo?.warehouseId || '',
        };
      });
  }, [invoices, salesOrders]);

  const selectedInvoiceRows = useMemo(() => {
    const selectedSet = new Set(selectedInvoiceIds);
    return enrichedInvoices.filter((inv) => selectedSet.has(inv.id));
  }, [enrichedInvoices, selectedInvoiceIds]);

  const filteredSelectedRows = useMemo(() => {
    const q = tableSearchQuery.trim().toLowerCase();
    if (!q) return selectedInvoiceRows;
    return selectedInvoiceRows.filter(
      (inv) =>
        inv.code.toLowerCase().includes(q) ||
        inv.resolvedDate.toLowerCase().includes(q) ||
        inv.resolvedCustomerName.toLowerCase().includes(q) ||
        inv.resolvedAddress.toLowerCase().includes(q) ||
        inv.resolvedPhone.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        (inv.companyName || '').toLowerCase().includes(q)
    );
  }, [selectedInvoiceRows, tableSearchQuery]);

  const modalFilteredInvoices = useMemo(() => {
    const q = modalSearchQuery.trim().toLowerCase();
    if (!q) return enrichedInvoices;
    return enrichedInvoices.filter(
      (inv) =>
        inv.code.toLowerCase().includes(q) ||
        inv.orderCode.toLowerCase().includes(q) ||
        inv.resolvedAddress.toLowerCase().includes(q) ||
        inv.resolvedPhone.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        (inv.companyName || '').toLowerCase().includes(q)
    );
  }, [enrichedInvoices, modalSearchQuery]);

  // Load active warehouses once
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
        // Ignore transient warehouse fetch failure
      }
    })();
    return () => {
      active = false;
    };
  }, [tenantId, businessId, scopeHeaders]);

  // Pre-select warehouse from first selected invoice's SO if none chosen
  useEffect(() => {
    if (selectedInvoiceRows.length > 0 && !selectedWarehouseId) {
      const firstWh = selectedInvoiceRows.find((r) => r.linkedWarehouseId)?.linkedWarehouseId;
      if (firstWh) setSelectedWarehouseId(firstWh);
    }
  }, [selectedInvoiceRows, selectedWarehouseId]);

  // Generate DOYYYYMMXXXXX code whenever shippingDate changes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/shipments/number/generate?shippingDate=${encodeURIComponent(
            shippingDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedDoCode(String(json.code));
        }
      } catch {
        // Fallback handled on submit
      }
    })();
    return () => {
      active = false;
    };
  }, [shippingDate, tenantId, businessId, scopeHeaders]);

  function openInvoiceSelectorModal() {
    setDraftModalIds(selectedInvoiceIds);
    setModalSearchQuery('');
    setSelectModalOpen(true);
  }

  function toggleDraftInvoice(id: string) {
    setDraftModalIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleAllModalInvoices() {
    const visibleIds = modalFilteredInvoices.map((inv) => inv.id);
    if (visibleIds.length === 0) return;
    const allChecked = visibleIds.every((id) => draftModalIds.includes(id));
    if (allChecked) {
      setDraftModalIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setDraftModalIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function handleConfirmModalSelection() {
    setSelectedInvoiceIds(draftModalIds);
    setSelectModalOpen(false);
  }

  function removeSelectedInvoice(id: string) {
    setSelectedInvoiceIds((prev) => prev.filter((item) => item !== id));
  }

  async function handleConfirmSave() {
    if (submitting) return;
    if (selectedInvoiceIds.length === 0) {
      onError('Minimal satu faktur penjualan wajib dipilih dalam surat jalan.');
      return;
    }
    if (!courier.trim()) {
      onError('Kurir / armada pengiriman wajib diisi.');
      return;
    }

    const selectedWarehouse = warehouses.find((w) => w.id === selectedWarehouseId);

    setSubmitting(true);
    try {
      const res = await fetch('/api/shipments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          invoiceIds: selectedInvoiceIds,
          invoiceOverrides: selectedInvoiceRows.map((inv) => ({
            invoiceId: inv.id,
            address: inv.resolvedAddress,
            phone: inv.resolvedPhone,
          })),
          shippingDate,
          estimatedArrivalDate: estimatedArrivalDate || shippingDate,
          courier: courier.trim(),
          driverName: driverName.trim(),
          driverPhone: driverPhone.trim(),
          vehicleNumber: vehicleNumber.trim(),
          warehouseId: selectedWarehouse?.id || '',
          warehouseName: selectedWarehouse?.warehouseName || '',
          notes: shippingNotes.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || 'Gagal menyimpan surat jalan pengiriman.');
        return;
      }

      const savedCode = data.shipment?.code || generatedDoCode || 'DO20261100001';
      await onCreated(
        `Surat Jalan ${savedCode} berhasil dibuat untuk ${selectedInvoiceIds.length} faktur.`,
        savedCode
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan surat jalan pengiriman.');
    } finally {
      setSubmitting(false);
    }
  }

  const allModalVisibleChecked =
    modalFilteredInvoices.length > 0 &&
    modalFilteredInvoices.every((inv) => draftModalIds.includes(inv.id));

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Penjualan (Sales)',
          { label: 'Pengiriman', onClick: onCancel },
          'Buat Surat Jalan',
        ]}
        title="Buat Surat Jalan Pengiriman Baru"
        subtitle={`No. Surat Jalan ${generatedDoCode || 'DO...'} · ${selectedInvoiceRows.length} Faktur Dipilih`}
      />

      {invoices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada Faktur Penjualan yang dapat dibuatkan pengiriman
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Pastikan sudah ada faktur yang terbentuk pada menu Print Faktur sebelum membuat surat jalan pengiriman.
          </p>
          <div className="pt-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Kembali ke Daftar Pengiriman
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Modal Multi-Select Faktur Penjualan */}
          <Modal
            open={selectModalOpen}
            onClose={() => {
              if (selectedInvoiceIds.length === 0 && draftModalIds.length === 0) {
                onCancel();
              } else {
                setSelectModalOpen(false);
              }
            }}
            title="Pilih Faktur Penjualan untuk Surat Jalan"
            subtitle="Anda dapat memilih lebih dari satu faktur dalam 1 surat jalan (DO)."
            maxWidth="max-w-3xl"
            footer={
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-mono-tabular font-semibold text-[#0D5C7A]">
                  {draftModalIds.length} faktur dipilih
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (selectedInvoiceIds.length === 0) {
                        onCancel();
                      } else {
                        setSelectModalOpen(false);
                      }
                    }}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={draftModalIds.length === 0}
                    onClick={handleConfirmModalSelection}
                  >
                    Tambahkan {draftModalIds.length > 0 ? `(${draftModalIds.length})` : ''} Faktur
                  </Button>
                </div>
              </div>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={modalSearchQuery}
                    onChange={(e) => setModalSearchQuery(e.target.value)}
                    placeholder="Cari No. Faktur (INV...), pelanggan, alamat, atau no HP..."
                    className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allModalVisibleChecked}
                    disabled={modalFilteredInvoices.length === 0}
                    onChange={toggleAllModalInvoices}
                    className="w-4 h-4 rounded border-slate-300 accent-[#0D5C7A]"
                  />
                  <span>Pilih Semua</span>
                </label>
              </div>

              {modalFilteredInvoices.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Tidak ada faktur penjualan yang sesuai pencarian.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[360px] overflow-y-auto">
                  {modalFilteredInvoices.map((inv) => {
                    const checked = draftModalIds.includes(inv.id);
                    const existingDoCode =
                      shipmentByInvoiceMap.get(inv.id) || shipmentByInvoiceMap.get(inv.code);
                    const isPrinted = (inv.printStatus || 'NOT_PRINTED') === 'PRINTED';

                    return (
                      <div
                        key={inv.id}
                        onClick={() => toggleDraftInvoice(inv.id)}
                        className={`p-3.5 cursor-pointer transition-colors flex items-start gap-3 ${
                          checked ? 'bg-[#E6F4FA]/75' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraftInvoice(inv.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 w-4 h-4 rounded border-slate-300 accent-[#0D5C7A] shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                              {inv.code}
                            </span>
                            <span className="text-xs font-semibold text-slate-900">
                              {inv.companyName || inv.clientName}
                            </span>
                            {existingDoCode && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                                Sudah Ada: {existingDoCode}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600">
                            Alamat: {inv.resolvedAddress}
                          </p>
                          <p className="text-[11px] font-mono-tabular text-slate-500">
                            No HP: {inv.resolvedPhone}
                          </p>
                        </div>
                        <div className="shrink-0">
                          <StatusBadge
                            label={isPrinted ? 'Sudah Dicetak' : 'Belum Dicetak'}
                            tone={isPrinted ? 'success' : 'warning'}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Modal>

          <div className="space-y-8">
            {/* Section 1: Informasi Kurir / Armada Pengiriman */}
            <section className="space-y-3">
              <div className="flex items-center gap-3">
                <Truck className="w-4 h-4 text-[#0D5C7A]" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Informasi Kurir / Armada Pengiriman
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <FormField label="Nomor Surat Jalan (DO Number)" required>
                    <TextInput
                      value={generatedDoCode || 'DO20261100001'}
                      readOnly
                      className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                    />
                  </FormField>

                  <FormField label="Tanggal Pengiriman" required>
                    <TextInput
                      type="date"
                      value={shippingDate}
                      onChange={(e) => {
                        setShippingDate(e.target.value);
                        if (estimatedArrivalDate && e.target.value > estimatedArrivalDate) {
                          setEstimatedArrivalDate(e.target.value);
                        }
                      }}
                      className="font-mono"
                    />
                  </FormField>

                  <FormField label="Estimasi Tiba di Tujuan" required>
                    <TextInput
                      type="date"
                      value={estimatedArrivalDate}
                      min={shippingDate}
                      onChange={(e) => setEstimatedArrivalDate(e.target.value)}
                      className="font-mono"
                    />
                  </FormField>

                  <FormField label="Gudang Asal Pengiriman">
                    <SelectInput
                      value={selectedWarehouseId}
                      onChange={(e) => setSelectedWarehouseId(e.target.value)}
                    >
                      <option value="">-- Pilih Gudang --</option>
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.warehouseCode} — {w.warehouseName}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>

                  <FormField label="Kurir / Armada" required>
                    <TextInput
                      value={courier}
                      onChange={(e) => setCourier(e.target.value)}
                      placeholder="e.g. Armada Internal Zyvora / JNE Cargo"
                    />
                  </FormField>

                  <FormField label="No. Polisi / No. Resi">
                    <TextInput
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="e.g. B 9123 XYZ"
                      mono
                    />
                  </FormField>

                  <FormField label="Nama Supir / Kurir">
                    <TextInput
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="Nama petugas pengantar..."
                    />
                  </FormField>

                  <FormField label="No. HP Supir / Kurir">
                    <TextInput
                      value={driverPhone}
                      onChange={(e) => setDriverPhone(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      mono
                    />
                  </FormField>

                  <FormField label="Catatan Pengiriman" className="sm:col-span-2 lg:col-span-4">
                    <TextInput
                      value={shippingNotes}
                      onChange={(e) => setShippingNotes(e.target.value)}
                      placeholder="Instruksi rute pengantaran, jadwal serah terima, atau catatan kurir..."
                    />
                  </FormField>
                </div>
              </div>
            </section>

            {/* Section 2: Rincian Faktur (Multi-Faktur dalam 1 DO, tanpa rincian isi faktur) */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Rincian Faktur
                  </h2>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={openInvoiceSelectorModal}
                >
                  Pilih / Tambah Faktur
                </Button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                {/* Bar Pencarian Rincian Faktur */}
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[240px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tableSearchQuery}
                      onChange={(e) => setTableSearchQuery(e.target.value)}
                      placeholder="Pencarian No Faktur, Tanggal, Nama Pelanggan, Alamat, No HP..."
                      className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                    />
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold text-[#0D5C7A]">
                    Total: {selectedInvoiceRows.length} Faktur
                  </span>
                </div>

                {/* Tabel Rincian Faktur: No | No Faktur | Tanggal | Nama Pelanggan | Alamat | No Hp */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3 w-12">NO</th>
                        <th className="px-4 py-3">NO FAKTUR</th>
                        <th className="px-4 py-3">TANGGAL</th>
                        <th className="px-4 py-3">NAMA PELANGGAN</th>
                        <th className="px-4 py-3">ALAMAT</th>
                        <th className="px-4 py-3">NO HP</th>
                        <th className="px-3 py-3 w-10 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedInvoiceRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                            Belum ada faktur dipilih. Klik{' '}
                            <button
                              type="button"
                              onClick={openInvoiceSelectorModal}
                              className="text-[#0D5C7A] font-semibold underline"
                            >
                              Pilih / Tambah Faktur
                            </button>{' '}
                            untuk memasukkan beberapa faktur ke dalam surat jalan ini.
                          </td>
                        </tr>
                      ) : filteredSelectedRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                            Tidak ada faktur yang cocok dengan pencarian &ldquo;{tableSearchQuery}&rdquo;.
                          </td>
                        </tr>
                      ) : (
                        filteredSelectedRows.map((inv, idx) => (
                          <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-4 py-3 font-mono-tabular text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular font-semibold text-[#0D5C7A] whitespace-nowrap">
                              {inv.code}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                              {inv.resolvedDate}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900">
                              {inv.resolvedCustomerName}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {inv.resolvedAddress}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                              {inv.resolvedPhone}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => removeSelectedInvoice(inv.id)}
                                className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                                title={`Keluarkan ${inv.code} dari surat jalan`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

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
                disabled={selectedInvoiceIds.length === 0 || submitting}
                onClick={handleConfirmSave}
              >
                Simpan Surat Jalan
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
