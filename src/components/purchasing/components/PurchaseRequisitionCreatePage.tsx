import React, { useEffect, useMemo, useState } from 'react';
import { PackagePlus, Plus, Search, Trash2 } from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  TextInput,
  TextareaInput,
} from '../../ui';
import { formatIDR } from '../../../utils/quotationCalculator';
import type {
  EmployeeOption,
  ProductOption,
  PurchaseRequisitionItem,
  PurchaseRequisitionPriority,
  PurchaseRequisitionRecord,
  SupplierOption,
  UnitOption,
  WarehouseOption,
} from '../types/purchasing.types';

interface PurchaseRequisitionCreatePageProps {
  editingRecord: PurchaseRequisitionRecord | null;
  employees: EmployeeOption[];
  suppliers: SupplierOption[];
  warehouses: WarehouseOption[];
  products: ProductOption[];
  units: UnitOption[];
  tenantId: string;
  businessId: string;
  onCancel: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function PurchaseRequisitionCreatePage({
  editingRecord,
  employees,
  suppliers,
  warehouses,
  products,
  units,
  tenantId,
  businessId,
  onCancel,
  onSaved,
  onError,
}: PurchaseRequisitionCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [requisitionNumber, setRequisitionNumber] = useState<string>(
    editingRecord?.requisitionNumber || ''
  );
  const [requestDate, setRequestDate] = useState<string>(
    editingRecord?.requestDate || new Date().toISOString().slice(0, 10)
  );
  const [neededDate, setNeededDate] = useState<string>(
    editingRecord?.neededDate || new Date().toISOString().slice(0, 10)
  );
  const [requesterId, setRequesterId] = useState<string>(editingRecord?.requesterId || '');
  const [requesterName, setRequesterName] = useState<string>(
    editingRecord?.requesterName || (employees[0]?.fullName ?? '')
  );
  const [departmentName, setDepartmentName] = useState<string>(
    editingRecord?.departmentName || (employees[0]?.department ?? '')
  );
  const [warehouseId, setWarehouseId] = useState<string>(
    editingRecord?.warehouseId || (warehouses[0]?.id ?? '')
  );
  const [suggestedSupplierId, setSuggestedSupplierId] = useState<string>(
    editingRecord?.suggestedSupplierId || ''
  );
  const [purposeTitle, setPurposeTitle] = useState<string>(editingRecord?.purposeTitle || '');
  const [priority, setPriority] = useState<PurchaseRequisitionPriority>(
    editingRecord?.priority || 'NORMAL'
  );
  const [notes, setNotes] = useState<string>(editingRecord?.notes || '');
  const [items, setItems] = useState<PurchaseRequisitionItem[]>(
    editingRecord?.items?.length
      ? editingRecord.items
      : [
          {
            id: `pri-${Date.now()}`,
            itemName: '',
            itemType: 'PHYSICAL',
            quantity: 1,
            unit: 'PCS',
            estimatedUnitPrice: 0,
            estimatedSubtotal: 0,
            notes: '',
            sortOrder: 1,
          },
        ]
  );

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const unitChoices = useMemo(() => {
    const activeUnits = units.filter((u) => u.status === 'ACTIVE').map((u) => u.symbol);
    return Array.from(new Set([...activeUnits, 'PCS', 'UNIT', 'SET', 'PKG', 'BOX', 'ROLL']));
  }, [units]);

  useEffect(() => {
    if (editingRecord) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/purchasing/requisitions/number/generate?requestDate=${encodeURIComponent(
            requestDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setRequisitionNumber(String(json.code));
        }
      } catch {
        // Fallback handled on save
      }
    })();
    return () => {
      active = false;
    };
  }, [editingRecord, requestDate, tenantId, businessId, scopeHeaders]);

  const estimatedTotal = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.estimatedSubtotal) || 0), 0),
    [items]
  );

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

  function handleSelectEmployee(empId: string) {
    setRequesterId(empId);
    const emp = employees.find((e) => e.id === empId);
    if (emp) {
      setRequesterName(emp.fullName);
      if (emp.department) setDepartmentName(emp.department);
    }
  }

  function updateItem(index: number, patch: Partial<PurchaseRequisitionItem>) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== index) return it;
        const next = { ...it, ...patch };
        const qty = Math.max(0, Number(next.quantity) || 0);
        const price = Math.max(0, Number(next.estimatedUnitPrice) || 0);
        next.estimatedSubtotal = Math.round(qty * price);
        return next;
      })
    );
  }

  function addManualItem() {
    setItems((prev) => [
      ...prev,
      {
        id: `pri-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemName: '',
        itemType: 'PHYSICAL',
        quantity: 1,
        unit: 'PCS',
        estimatedUnitPrice: 0,
        estimatedSubtotal: 0,
        notes: '',
        sortOrder: prev.length + 1,
      },
    ]);
  }

  function addFromProduct(prod: ProductOption) {
    const estPrice = Number(prod.cost) > 0 ? Number(prod.cost) : Number(prod.price) || 0;
    const newItem: PurchaseRequisitionItem = {
      id: `pri-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: prod.id,
      productCode: prod.code,
      itemName: prod.name,
      itemType: prod.productType === 'SERVICE' ? 'SERVICE' : 'PHYSICAL',
      quantity: 1,
      unit: prod.unit || 'PCS',
      estimatedUnitPrice: estPrice,
      estimatedSubtotal: estPrice,
      notes: '',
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
      onError('Minimal 1 item wajib ada dalam permintaan pembelian.');
      return;
    }
    setItems((prev) =>
      prev.filter((_, i) => i !== index).map((it, idx) => ({ ...it, sortOrder: idx + 1 }))
    );
  }

  async function handleSubmit(submitForApproval: boolean) {
    if (submitting) return;
    if (!requesterName.trim()) {
      onError('Nama pemohon wajib diisi.');
      return;
    }
    if (!purposeTitle.trim()) {
      onError('Judul keperluan pengadaan wajib diisi.');
      return;
    }
    const validItems = items.filter((it) => it.itemName.trim().length > 0);
    if (validItems.length === 0) {
      onError('Minimal satu item dengan nama barang/jasa wajib diisi.');
      return;
    }

    const chosenWarehouse = warehouses.find((w) => w.id === warehouseId);
    const chosenSupplier = suppliers.find((s) => s.id === suggestedSupplierId);

    setSubmitting(true);
    try {
      const url = editingRecord
        ? `/api/purchasing/requisitions/${encodeURIComponent(editingRecord.id)}`
        : '/api/purchasing/requisitions';
      const method = editingRecord ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          requestDate,
          neededDate,
          requesterId,
          requesterName: requesterName.trim(),
          departmentName: departmentName.trim(),
          warehouseId: chosenWarehouse?.id || '',
          warehouseName: chosenWarehouse?.warehouseName || '',
          suggestedSupplierId: chosenSupplier?.id || '',
          suggestedSupplierName: chosenSupplier?.name || '',
          purposeTitle: purposeTitle.trim(),
          priority,
          notes: notes.trim(),
          items: validItems,
          submitForApproval,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(payload.error || 'Gagal menyimpan permintaan pembelian.');
        return;
      }

      const code = payload.requisition?.requisitionNumber || requisitionNumber;
      await onSaved(
        submitForApproval
          ? `Permintaan Pembelian ${code} berhasil disimpan & diajukan persetujuan.`
          : `Permintaan Pembelian ${code} berhasil disimpan sebagai Draft.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan permintaan pembelian.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Pembelian (Purchasing)',
          { label: 'Permintaan Pembelian', onClick: onCancel },
          editingRecord ? 'Edit Permintaan' : 'Buat Permintaan Pembelian',
        ]}
        title={
          editingRecord
            ? `Edit Permintaan Pembelian (${editingRecord.requisitionNumber})`
            : 'Buat Permintaan Pembelian Baru'
        }
        subtitle={`No. PR ${requisitionNumber || 'PR...'} · Estimasi Total: ${formatIDR(
          estimatedTotal
        )}`}
      />

      <div className="space-y-8">
        {/* Section 1: Informasi Permintaan */}
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Informasi Permintaan
            </h2>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <FormField label="No. Permintaan (PR Number)" required>
                <TextInput
                  value={requisitionNumber || 'PR...'}
                  readOnly
                  className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                />
              </FormField>

              <FormField label="Tanggal Permintaan" required>
                <TextInput
                  type="date"
                  value={requestDate}
                  onChange={(e) => {
                    setRequestDate(e.target.value);
                    if (neededDate && e.target.value > neededDate) {
                      setNeededDate(e.target.value);
                    }
                  }}
                  className="font-mono"
                />
              </FormField>

              <FormField label="Tanggal Dibutuhkan" required>
                <TextInput
                  type="date"
                  value={neededDate}
                  min={requestDate}
                  onChange={(e) => setNeededDate(e.target.value)}
                  className="font-mono"
                />
              </FormField>

              <FormField label="Prioritas Kebutuhan">
                <SelectInput
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PurchaseRequisitionPriority)}
                >
                  <option value="LOW">Rendah</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">Tinggi</option>
                  <option value="URGENT">Mendesak (Urgent)</option>
                </SelectInput>
              </FormField>

              <FormField label="Pilih Pemohon (Karyawan)">
                <SelectInput
                  value={requesterId}
                  onChange={(e) => handleSelectEmployee(e.target.value)}
                >
                  <option value="">-- Input Manual / Pilih Karyawan --</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} {emp.department ? `(${emp.department})` : ''}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField label="Nama Pemohon" required>
                <TextInput
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  placeholder="Nama lengkap pemohon..."
                />
              </FormField>

              <FormField label="Departemen / Divisi">
                <TextInput
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  placeholder="e.g. Operasional & Event"
                />
              </FormField>

              <FormField label="Gudang Tujuan">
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

              <FormField label="Judul / Keperluan Pengadaan" required className="sm:col-span-2">
                <TextInput
                  value={purposeTitle}
                  onChange={(e) => setPurposeTitle(e.target.value)}
                  placeholder="e.g. Pengadaan Dekorasi & Lighting Event Akhir Tahun"
                />
              </FormField>

              <FormField label="Rekomendasi Supplier (Opsional)" className="sm:col-span-2">
                <SelectInput
                  value={suggestedSupplierId}
                  onChange={(e) => setSuggestedSupplierId(e.target.value)}
                >
                  <option value="">-- Belum Ditentukan --</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.code} — {sup.name} ({sup.category || 'Umum'})
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField label="Catatan Tambahan" className="sm:col-span-2 lg:col-span-4">
                <TextareaInput
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Spesifikasi khusus, alasan kebutuhan mendesak, atau referensi proyek..."
                />
              </FormField>
            </div>
          </div>
        </section>

        {/* Section 2: Daftar Item Barang & Jasa */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Daftar Item Barang &amp; Jasa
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
                    <th className="px-3 py-3 min-w-[220px]">NAMA ITEM / BARANG</th>
                    <th className="px-3 py-3 w-28">QTY</th>
                    <th className="px-3 py-3 w-28">SATUAN</th>
                    <th className="px-3 py-3 w-40 text-right">EST. HARGA SATUAN</th>
                    <th className="px-3 py-3 w-40 text-right">EST. SUBTOTAL</th>
                    <th className="px-3 py-3 min-w-[160px]">CATATAN ITEM</th>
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
                          value={item.estimatedUnitPrice}
                          onChange={(e) =>
                            updateItem(idx, {
                              estimatedUnitPrice: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-right text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatIDR(item.estimatedSubtotal)}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={item.notes || ''}
                          onChange={(e) => updateItem(idx, { notes: e.target.value })}
                          placeholder="Spesifikasi / warna..."
                          className="w-full h-[34px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-[#0D5C7A]"
                        />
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

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Total <strong className="text-slate-800">{items.length}</strong> baris item pengadaan
              </span>
              <div className="flex items-center gap-3 text-sm">
                <span className="text-slate-600 font-medium">Estimasi Total:</span>
                <span className="font-mono font-bold text-[#0D5C7A]">
                  {formatIDR(estimatedTotal)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
            Batal
          </Button>
          <Button
            type="button"
            variant="secondary"
            loading={submitting}
            disabled={submitting}
            onClick={() => handleSubmit(false)}
          >
            Simpan Draft
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={submitting}
            disabled={submitting}
            onClick={() => handleSubmit(true)}
          >
            Ajukan Persetujuan
          </Button>
        </div>
      </div>

      {/* Product Picker Modal */}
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
            {filteredProducts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Tidak ada item katalog yang sesuai pencarian.
              </div>
            ) : (
              filteredProducts.map((prod) => (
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
                  <div className="text-right shrink-0">
                    <span className="font-mono text-xs font-semibold text-slate-800 block">
                      {formatIDR(prod.cost > 0 ? prod.cost : prod.price)}
                    </span>
                    <span className="text-[10px] text-[#0D5C7A] font-medium">+ Pilih Item</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
