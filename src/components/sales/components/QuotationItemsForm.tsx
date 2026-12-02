import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Card,
  CodeBadge,
  EmptyState,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextInput,
} from '../../ui';
import { calculateDiscountAmount, formatIDR } from '../../../utils/quotationCalculator';
import type {
  DiscountType,
  ItemCategoryType,
  ProductOption,
  QuotationBusinessConfig,
  QuotationItemInput,
  UnitOption,
} from '../types/quotation.types';

interface QuotationItemsFormProps {
  items: QuotationItemInput[];
  products: ProductOption[];
  units: UnitOption[];
  config: QuotationBusinessConfig | null;
  errors: Record<string, string>;
  onChange: (items: QuotationItemInput[]) => void;
}

export function QuotationItemsForm({
  items,
  products,
  units,
  config,
  errors,
  onChange,
}: QuotationItemsFormProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerTypeFilter, setPickerTypeFilter] = useState<'ALL' | 'PHYSICAL' | 'SERVICE'>('ALL');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [expandedRowIds, setExpandedRowIds] = useState<string[]>([]);

  const canEditPrice = config?.permissions?.canEditPrice ?? true;
  const defaultTaxRate = config?.defaultTaxRate ?? 0;
  const availableTaxRates = config?.availableTaxRates ?? [
    {
      rate: defaultTaxRate,
      label: defaultTaxRate > 0 ? `PPN ${defaultTaxRate}%` : 'Non-PKP (0%)',
    },
  ];

  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'ACTIVE'),
    [products]
  );

  const filteredMasterProducts = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (pickerTypeFilter !== 'ALL' && p.productType !== pickerTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [activeProducts, pickerSearch, pickerTypeFilter]);

  const unitChoices = useMemo(() => {
    const activeUnits = units.filter((u) => u.status === 'ACTIVE').map((u) => u.symbol);
    const defaults = ['PCS', 'UNIT', 'SET', 'PKG', 'HARI', 'JAM'];
    return Array.from(new Set([...activeUnits, ...defaults]));
  }, [units]);

  function recalcItem(item: QuotationItemInput): QuotationItemInput {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const gross = qty * price;
    const discountAmount = calculateDiscountAmount(
      gross,
      item.discountType,
      Number(item.discountValue) || 0
    );
    const subtotal = Math.max(0, Math.round(gross - discountAmount));
    return {
      ...item,
      discountAmount,
      subtotal,
    };
  }

  function createItemFromProduct(prod: ProductOption, sortOrder: number): QuotationItemInput {
    return recalcItem({
      id: `qitem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: prod.id,
      productCode: prod.code,
      itemName: prod.name,
      description: prod.description || '',
      itemType: prod.productType === 'PHYSICAL' ? 'PRODUCT' : 'SERVICE',
      quantity: 1,
      unit: prod.unit || 'UNIT',
      unitPrice: Number(prod.price) || 0,
      discountType: 'AMOUNT',
      discountValue: 0,
      discountAmount: 0,
      taxRate: defaultTaxRate,
      subtotal: Number(prod.price) || 0,
      sortOrder,
    });
  }

  function openProductPicker() {
    setPickerSearch('');
    setPickerTypeFilter('ALL');
    setSelectedProductIds([]);
    setPickerOpen(true);
  }

  function handleToggleSelectProduct(prodId: string) {
    setSelectedProductIds((prev) =>
      prev.includes(prodId) ? prev.filter((id) => id !== prodId) : [...prev, prodId]
    );
  }

  function handleQuickAddSingleProduct(prod: ProductOption) {
    const next = [...items, createItemFromProduct(prod, items.length + 1)];
    onChange(next.map((it, idx) => ({ ...it, sortOrder: idx + 1 })));
    setPickerOpen(false);
  }

  function handleConfirmSelectedProducts() {
    if (selectedProductIds.length === 0) return;
    const chosen = activeProducts.filter((p) => selectedProductIds.includes(p.id));
    const added = chosen.map((p, idx) => createItemFromProduct(p, items.length + idx + 1));
    const next = [...items, ...added].map((it, idx) => ({ ...it, sortOrder: idx + 1 }));
    onChange(next);
    setSelectedProductIds([]);
    setPickerOpen(false);
  }

  function handleUpdateItem(index: number, patch: Partial<QuotationItemInput>) {
    const updated = [...items];
    updated[index] = recalcItem({ ...updated[index], ...patch });
    onChange(updated);
  }

  function handleDuplicateItem(index: number) {
    const source = items[index];
    const clone: QuotationItemInput = {
      ...source,
      id: `qitem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sortOrder: items.length + 1,
    };
    const updated = [...items];
    updated.splice(index + 1, 0, clone);
    onChange(updated.map((it, i) => ({ ...it, sortOrder: i + 1 })));
  }

  function handleMoveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const updated = [...items];
    const [moved] = updated.splice(index, 1);
    updated.splice(target, 0, moved);
    onChange(updated.map((it, i) => ({ ...it, sortOrder: i + 1 })));
  }

  function handleRemoveItem(index: number) {
    const updated = items.filter((_, idx) => idx !== index);
    onChange(updated.map((it, i) => ({ ...it, sortOrder: i + 1 })));
  }

  function toggleExpandRow(id: string) {
    setExpandedRowIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  const totalItemsSubtotal = items.reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0);
  const existingProductIds = new Set(items.map((it) => it.productId));

  return (
    <>
      <Card
        title="Daftar Produk & Layanan"
        subtitle="Klik Tambah Produk / Layanan untuk memilih item dari master data. Subtotal dihitung otomatis."
        actions={
          <Button
            type="button"
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openProductPicker}
          >
            Tambah Produk / Layanan
          </Button>
        }
      >
        <div className="space-y-4">
          {errors.items && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errors.items}
            </div>
          )}

          {items.length === 0 ? (
            <EmptyState
              title="Belum ada produk atau layanan dipilih"
              description="Klik tombol Tambah Produk / Layanan di kanan atas untuk memilih produk atau jasa dari master data."
            />
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3 whitespace-nowrap">SKU</th>
                      <th className="py-2.5 px-3 min-w-[220px]">Produk / Layanan</th>
                      <th className="py-2.5 px-3 w-24">Qty</th>
                      <th className="py-2.5 px-3 w-28">Satuan</th>
                      <th className="py-2.5 px-3 w-40">Harga</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Subtotal</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => {
                      const itemErrQty = errors[`items.${idx}.quantity`];
                      const itemErrPrice = errors[`items.${idx}.unitPrice`];
                      const itemErrDisc = errors[`items.${idx}.discountValue`];
                      const isExpanded =
                        expandedRowIds.includes(item.id) || Boolean(itemErrDisc);

                      const unitOptionsForRow = unitChoices.includes(item.unit)
                        ? unitChoices
                        : [item.unit, ...unitChoices].filter(Boolean);

                      return (
                        <React.Fragment key={item.id}>
                          <tr className="hover:bg-slate-50/60 align-top">
                            <td className="py-3 px-3 whitespace-nowrap">
                              {item.productCode ? (
                                <CodeBadge code={item.productCode} />
                              ) : (
                                <span className="text-slate-400 font-mono">-</span>
                              )}
                            </td>

                            <td className="py-3 px-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-slate-900">
                                    {item.itemName || 'Item tanpa nama'}
                                  </span>
                                  <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 text-slate-600">
                                    {item.itemType === 'PRODUCT' ? 'Produk' : 'Jasa'}
                                  </span>
                                </div>
                                {(item.discountAmount > 0 || (config?.isPkp && item.taxRate > 0)) && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                                    {item.discountAmount > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-mono">
                                        Diskon: -
                                        {item.discountType === 'PERCENT'
                                          ? `${item.discountValue}%`
                                          : formatIDR(item.discountAmount)}
                                      </span>
                                    )}
                                    {config?.isPkp && item.taxRate > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#0D5C7A] border border-sky-200 font-mono">
                                        PPN {item.taxRate}%
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-3">
                              <TextInput
                                type="number"
                                min={1}
                                step="1"
                                mono
                                hasError={Boolean(itemErrQty)}
                                value={item.quantity}
                                className="h-[34px] text-xs"
                                onChange={(e) =>
                                  handleUpdateItem(idx, {
                                    quantity: Math.max(0, Number(e.target.value)),
                                  })
                                }
                              />
                              {itemErrQty && (
                                <p className="text-[10px] text-rose-600 mt-1">{itemErrQty}</p>
                              )}
                            </td>

                            <td className="py-2.5 px-3">
                              <SelectInput
                                value={item.unit}
                                className="h-[34px] text-xs"
                                onChange={(e) =>
                                  handleUpdateItem(idx, { unit: e.target.value })
                                }
                              >
                                {unitOptionsForRow.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </SelectInput>
                            </td>

                            <td className="py-2.5 px-3">
                              <TextInput
                                type="number"
                                min={0}
                                mono
                                disabled={!canEditPrice}
                                hasError={Boolean(itemErrPrice)}
                                value={item.unitPrice}
                                className="h-[34px] text-xs"
                                onChange={(e) =>
                                  handleUpdateItem(idx, {
                                    unitPrice: Math.max(0, Number(e.target.value)),
                                  })
                                }
                              />
                              {itemErrPrice && (
                                <p className="text-[10px] text-rose-600 mt-1">{itemErrPrice}</p>
                              )}
                            </td>

                            <td className="py-3.5 px-3 text-right font-mono font-bold text-[#0D5C7A] whitespace-nowrap">
                              {formatIDR(item.subtotal)}
                            </td>

                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => toggleExpandRow(item.id)}
                                  className={`p-1.5 rounded border text-xs transition-colors ${
                                    isExpanded
                                      ? 'bg-[#E6F4FA] border-sky-200 text-[#0D5C7A]'
                                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                                  }`}
                                  title="Atur Kategori, Diskon & Pajak"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveItem(idx, -1)}
                                  className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                                  title="Naikkan urutan"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === items.length - 1}
                                  onClick={() => handleMoveItem(idx, 1)}
                                  className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
                                  title="Turunkan urutan"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateItem(idx)}
                                  className="p-1.5 rounded border border-slate-200 bg-white text-[#0D5C7A] hover:bg-sky-50"
                                  title="Duplikasi Item"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(idx)}
                                  className="p-1.5 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                                  title="Hapus Item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/80">
                              <td colSpan={7} className="px-4 py-3 border-t border-slate-100">
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                                  <div className="md:col-span-3">
                                    <FormField label="Kategori">
                                      <SelectInput
                                        value={item.itemType}
                                        onChange={(e) =>
                                          handleUpdateItem(idx, {
                                            itemType: e.target.value as ItemCategoryType,
                                          })
                                        }
                                      >
                                        <option value="PRODUCT">Produk</option>
                                        <option value="SERVICE">Jasa / Layanan</option>
                                      </SelectInput>
                                    </FormField>
                                  </div>
                                  <div className="md:col-span-5">
                                    <FormField label="Diskon Item" error={itemErrDisc}>
                                      <div className="flex gap-1.5">
                                        <SelectInput
                                          className="w-20 shrink-0"
                                          value={item.discountType}
                                          onChange={(e) =>
                                            handleUpdateItem(idx, {
                                              discountType: e.target.value as DiscountType,
                                            })
                                          }
                                        >
                                          <option value="AMOUNT">Rp</option>
                                          <option value="PERCENT">%</option>
                                        </SelectInput>
                                        <TextInput
                                          type="number"
                                          min={0}
                                          max={
                                            item.discountType === 'PERCENT' ? 100 : undefined
                                          }
                                          mono
                                          hasError={Boolean(itemErrDisc)}
                                          value={item.discountValue}
                                          onChange={(e) =>
                                            handleUpdateItem(idx, {
                                              discountValue: Math.max(
                                                0,
                                                Number(e.target.value)
                                              ),
                                            })
                                          }
                                        />
                                      </div>
                                    </FormField>
                                  </div>
                                  <div className="md:col-span-4">
                                    <FormField label="Pajak Item">
                                      <SelectInput
                                        value={String(item.taxRate)}
                                        disabled={!config?.isPkp}
                                        onChange={(e) =>
                                          handleUpdateItem(idx, {
                                            taxRate: Number(e.target.value) || 0,
                                          })
                                        }
                                      >
                                        {availableTaxRates.map((taxOpt) => (
                                          <option
                                            key={taxOpt.rate}
                                            value={String(taxOpt.rate)}
                                          >
                                            {taxOpt.label}
                                          </option>
                                        ))}
                                      </SelectInput>
                                    </FormField>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-end pt-1">
                <div className="text-xs text-slate-600">
                  Total Subtotal Item ({items.length} baris):{' '}
                  <span className="ml-2 font-mono font-bold text-sm text-[#0D5C7A]">
                    {formatIDR(totalItemsSubtotal)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Popup List Produk dari Master Data */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Pilih Produk & Layanan"
        maxWidth="max-w-3xl"
        footer={
          <div className="flex items-center justify-between w-full gap-3">
            <span className="text-xs text-slate-500">
              {selectedProductIds.length > 0
                ? `${selectedProductIds.length} produk dipilih`
                : 'Centang beberapa item atau klik Tambah langsung pada baris.'}
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setPickerOpen(false)}>
                Tutup
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={selectedProductIds.length === 0}
                onClick={handleConfirmSelectedProducts}
              >
                Tambahkan ({selectedProductIds.length})
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Cari SKU, nama produk/layanan, atau kategori..."
                className="w-full h-[38px] pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
              />
            </div>
            <SelectInput
              className="sm:w-44"
              value={pickerTypeFilter}
              onChange={(e) =>
                setPickerTypeFilter(e.target.value as 'ALL' | 'PHYSICAL' | 'SERVICE')
              }
            >
              <option value="ALL">Semua Kategori</option>
              <option value="PHYSICAL">Produk</option>
              <option value="SERVICE">Jasa / Layanan</option>
            </SelectInput>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 z-10">
                <tr>
                  <th className="py-2.5 px-3 w-9" />
                  <th className="py-2.5 px-3">SKU</th>
                  <th className="py-2.5 px-3">Produk / Layanan</th>
                  <th className="py-2.5 px-3">Satuan</th>
                  <th className="py-2.5 px-3 text-right">Harga</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMasterProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Produk atau layanan aktif tidak ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredMasterProducts.map((prod) => {
                    const isChecked = selectedProductIds.includes(prod.id);
                    const alreadyAdded = existingProductIds.has(prod.id);

                    return (
                      <tr
                        key={prod.id}
                        onClick={() => handleToggleSelectProduct(prod.id)}
                        className={`cursor-pointer transition-colors ${
                          isChecked ? 'bg-[#E6F4FA]/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <span
                            className={`w-4 h-4 rounded border inline-flex items-center justify-center ${
                              isChecked
                                ? 'bg-[#0D5C7A] border-[#0D5C7A] text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3" />}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <CodeBadge code={prod.code} />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{prod.name}</span>
                            {alreadyAdded && (
                              <StatusBadge label="Sudah di tabel" tone="info" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {prod.productType === 'SERVICE' ? 'Jasa / Layanan' : 'Produk'} •{' '}
                            {prod.category}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">{prod.unit}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {formatIDR(prod.price)}
                        </td>
                        <td
                          className="py-2.5 px-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleQuickAddSingleProduct(prod)}
                          >
                            + Tambah
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
    </>
  );
}
