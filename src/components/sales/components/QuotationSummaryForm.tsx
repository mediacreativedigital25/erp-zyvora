import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  Info,
  Plus,
  Search,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  FormField,
  Modal,
  TextInput,
} from '../../ui';
import { formatIDR } from '../../../utils/quotationCalculator';
import type {
  QuotationBusinessConfig,
  QuotationFormData,
  QuotationTotals,
  QuotationVoucherProgram,
} from '../types/quotation.types';

interface QuotationSummaryFormProps {
  data: QuotationFormData;
  totals: QuotationTotals;
  config: QuotationBusinessConfig | null;
  errors: Record<string, string>;
  onChange: (patch: Partial<QuotationFormData>) => void;
}

export function QuotationSummaryForm({
  data,
  totals,
  config,
  errors,
  onChange,
}: QuotationSummaryFormProps) {
  const isPkp = config?.isPkp ?? false;
  const activeVouchers = useMemo(
    () => (config?.activeVouchers || []).filter((v) => v.isActive),
    [config?.activeVouchers]
  );

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [voucherSearch, setVoucherSearch] = useState('');

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    if (!q) return activeVouchers;
    return activeVouchers.filter(
      (v) =>
        v.code.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
    );
  }, [activeVouchers, voucherSearch]);

  const appliedVoucher = useMemo(
    () =>
      activeVouchers.find(
        (v) => v.code.toUpperCase() === (data.voucherCode || '').toUpperCase()
      ) || null,
    [activeVouchers, data.voucherCode]
  );

  function handleAddCost() {
    onChange({
      additionalCosts: [
        ...(data.additionalCosts || []),
        {
          id: `cost-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: '',
          amount: 0,
        },
      ],
    });
  }

  function handleUpdateCost(idx: number, field: 'name' | 'amount', value: string | number) {
    const next = [...(data.additionalCosts || [])];
    next[idx] = {
      ...next[idx],
      [field]: field === 'amount' ? Math.max(0, Number(value) || 0) : String(value),
    };
    onChange({ additionalCosts: next });
  }

  function handleRemoveCost(idx: number) {
    onChange({
      additionalCosts: (data.additionalCosts || []).filter((_, i) => i !== idx),
    });
  }

  function handleApplyVoucher(voucher: QuotationVoucherProgram) {
    onChange({
      voucherCode: voucher.code,
      voucherName: voucher.name,
      globalDiscountType: voucher.discountType,
      globalDiscountValue: voucher.discountValue,
      globalDiscountMaxAmount: voucher.maxDiscount || 0,
    });
    setVoucherModalOpen(false);
    setVoucherSearch('');
  }

  function handleClearVoucher() {
    onChange({
      voucherCode: '',
      voucherName: '',
      globalDiscountType: 'AMOUNT',
      globalDiscountValue: 0,
      globalDiscountMaxAmount: 0,
    });
  }

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Biaya Tambahan */}
        <div className="lg:col-span-7 space-y-5">
          <Card
            title="Biaya Tambahan"
            subtitle="Tambahkan biaya transportasi, akomodasi, pengiriman, atau biaya operasional lainnya."
            actions={
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleAddCost}
              >
                Tambah Biaya
              </Button>
            }
          >
            {(data.additionalCosts || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Belum ada biaya tambahan. Klik <strong>Tambah Biaya</strong> bila diperlukan (misal: Transportasi, Akomodasi, Pengiriman).
              </p>
            ) : (
              <div className="space-y-3">
                {data.additionalCosts.map((cost, idx) => (
                  <div
                    key={cost.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start bg-slate-50 border border-slate-200 rounded-lg p-3"
                  >
                    <div className="sm:col-span-7">
                      <FormField
                        label={`Nama Biaya #${idx + 1}`}
                        error={errors[`additionalCosts.${idx}.name`]}
                      >
                        <TextInput
                          value={cost.name}
                          hasError={Boolean(errors[`additionalCosts.${idx}.name`])}
                          placeholder="cth: Transportasi & Akomodasi Tim"
                          onChange={(e) => handleUpdateCost(idx, 'name', e.target.value)}
                        />
                      </FormField>
                    </div>
                    <div className="sm:col-span-4">
                      <FormField
                        label="Nominal (Rp)"
                        error={errors[`additionalCosts.${idx}.amount`]}
                      >
                        <TextInput
                          type="number"
                          min={0}
                          mono
                          hasError={Boolean(errors[`additionalCosts.${idx}.amount`])}
                          value={cost.amount}
                          onChange={(e) => handleUpdateCost(idx, 'amount', e.target.value)}
                        />
                      </FormField>
                    </div>
                    <div className="sm:col-span-1 flex justify-end sm:pt-6">
                      <button
                        type="button"
                        onClick={() => handleRemoveCost(idx)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                        title="Hapus Biaya"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Realtime Summary Card */}
        <div className="lg:col-span-5">
          <Card
            title="Ringkasan Nilai Penawaran"
            subtitle="Diperbarui secara otomatis dan realtime (IDR)."
            actions={<Calculator className="w-4 h-4 text-[#0D5C7A]" />}
          >
            <div className="space-y-4">
              {/* Program Kupon / Voucher */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                {data.voucherCode ? (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Ticket className="w-3.5 h-3.5 text-[#0D5C7A] shrink-0" />
                        <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                          {data.voucherCode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                        {data.voucherName || appliedVoucher?.name || 'Program Voucher Aktif'}
                      </p>
                      {appliedVoucher && totals.subtotal < appliedVoucher.minSubtotal && (
                        <p className="text-[11px] text-rose-600 mt-1">
                          Minimal subtotal {formatIDR(appliedVoucher.minSubtotal)} belum terpenuhi.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setVoucherModalOpen(true)}
                        className="px-2 py-1 text-[11px] font-medium text-[#0D5C7A] hover:bg-sky-50 rounded"
                      >
                        Ganti
                      </button>
                      <button
                        type="button"
                        onClick={handleClearVoucher}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="Hapus Kupon / Voucher"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-500">
                      Program Promo / Kupon
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      leftIcon={<Ticket className="w-3.5 h-3.5" />}
                      onClick={() => setVoucherModalOpen(true)}
                    >
                      Tambah Kupon / Voucher
                    </Button>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Subtotal Item ({data.items.length} item)</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatIDR(totals.subtotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-500">
                  <span>Total Diskon (Item + Kupon)</span>
                  <span className="font-mono font-medium text-amber-700">
                    - {formatIDR(totals.totalDiscount)}
                  </span>
                </div>
                {totals.totalItemDiscount > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pl-3">
                    <span>• Diskon Item (sudah di subtotal)</span>
                    <span className="font-mono">{formatIDR(totals.totalItemDiscount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] text-slate-400 pl-3">
                  <span>
                    • Diskon Kupon{data.voucherCode ? ` (${data.voucherCode})` : ''}
                  </span>
                  <span className="font-mono">- {formatIDR(totals.globalDiscountAmount)}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                  <span>Dasar Pengenaan Pajak (DPP)</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatIDR(totals.dpp)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>Biaya Tambahan ({(data.additionalCosts || []).length})</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatIDR(totals.additionalCostTotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>
                    Pajak{' '}
                    <span className="text-[11px] text-slate-400">
                      ({isPkp ? 'Sesuai Setting PKP' : 'Non-PKP 0%'})
                    </span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatIDR(totals.taxAmount)}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#E6F4FA] border border-sky-200 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C7A]">
                    Grand Total
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Subtotal - Kupon + Biaya Tambahan + Pajak
                  </p>
                </div>
                <p className="text-xl font-mono font-bold text-[#0D5C7A] whitespace-nowrap">
                  {formatIDR(totals.grandTotal)}
                </p>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <Info className="w-3.5 h-3.5 text-[#0D5C7A] shrink-0 mt-0.5" />
                <span>
                  Pengaturan pajak mengikuti konfigurasi bisnis yang berlaku, dan potongan harga hanya dapat diterapkan melalui program kupon / voucher aktif.
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Popup Daftar Program Kupon / Voucher Berjalan */}
      <Modal
        open={voucherModalOpen}
        onClose={() => {
          setVoucherModalOpen(false);
          setVoucherSearch('');
        }}
        title="Pilih Kupon / Voucher Program Berjalan"
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-end w-full">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setVoucherModalOpen(false);
                setVoucherSearch('');
              }}
            >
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
              value={voucherSearch}
              onChange={(e) => setVoucherSearch(e.target.value)}
              placeholder="Cari kode kupon atau nama program promosi..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          {filteredVouchers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Tidak ada program kupon / voucher aktif yang sesuai pencarian.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {filteredVouchers.map((voucher) => {
                const isSelected =
                  (data.voucherCode || '').toUpperCase() === voucher.code.toUpperCase();
                const isEligible = totals.subtotal >= voucher.minSubtotal;
                const benefitText =
                  voucher.discountType === 'PERCENT'
                    ? `Diskon ${voucher.discountValue}%${
                        voucher.maxDiscount
                          ? ` (maks. ${formatIDR(voucher.maxDiscount)})`
                          : ''
                      }`
                    : `Potongan ${formatIDR(voucher.discountValue)}`;

                return (
                  <div
                    key={voucher.id}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'border-[#0D5C7A] bg-[#E6F4FA]/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-sky-50 text-[#0D5C7A] border border-sky-200 rounded">
                          {voucher.code}
                        </span>
                        <span className="text-xs font-bold text-slate-900">
                          {voucher.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{voucher.description}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span className="font-semibold text-emerald-700">{benefitText}</span>
                        <span>• Min. subtotal: {formatIDR(voucher.minSubtotal)}</span>
                        <span>
                          • Berlaku: {voucher.validFrom} s.d. {voucher.validUntil}
                        </span>
                      </div>
                      {!isEligible && (
                        <p className="text-[11px] font-medium text-rose-600">
                          Subtotal saat ini ({formatIDR(totals.subtotal)}) belum memenuhi syarat minimal.
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? 'secondary' : 'primary'}
                        disabled={!isEligible || isSelected}
                        leftIcon={isSelected ? <Check className="w-3.5 h-3.5" /> : undefined}
                        onClick={() => handleApplyVoucher(voucher)}
                      >
                        {isSelected ? 'Dipakai' : 'Pakai Kupon'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
