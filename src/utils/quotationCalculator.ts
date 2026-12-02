import type {
  DiscountType,
  QuotationAdditionalCost,
  QuotationFormData,
  QuotationItemInput,
  QuotationStatus,
  QuotationTabId,
  QuotationTotals,
  QuotationValidationResult,
} from '../components/sales/types/quotation.types';

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

export function formatIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function calculateDiscountAmount(
  grossAmount: number,
  discountType: DiscountType,
  discountValue: number
): number {
  const safeGross = Math.max(0, Number(grossAmount) || 0);
  const safeVal = Math.max(0, Number(discountValue) || 0);
  if (discountType === 'PERCENT') {
    const pct = Math.min(100, safeVal);
    return roundCurrency((safeGross * pct) / 100);
  }
  return roundCurrency(Math.min(safeGross, safeVal));
}

export function calculateQuotationTotals(input: {
  items: QuotationItemInput[];
  globalDiscountType: DiscountType;
  globalDiscountValue: number;
  globalDiscountMaxAmount?: number;
  additionalCosts: QuotationAdditionalCost[];
  taxEnabled: boolean;
}): QuotationTotals {
  const itemsWithTotals: QuotationItemInput[] = (input.items || []).map((item, idx) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const gross = qty * unitPrice;
    const discountAmount = calculateDiscountAmount(
      gross,
      item.discountType === 'PERCENT' ? 'PERCENT' : 'AMOUNT',
      Number(item.discountValue) || 0
    );
    const subtotal = Math.max(0, roundCurrency(gross - discountAmount));
    const taxRate = input.taxEnabled ? Math.max(0, Number(item.taxRate) || 0) : 0;

    return {
      ...item,
      quantity: qty,
      unitPrice,
      discountAmount,
      taxRate,
      subtotal,
      sortOrder: idx + 1,
    };
  });

  const subtotal = roundCurrency(
    itemsWithTotals.reduce((sum, item) => sum + item.subtotal, 0)
  );
  const totalItemDiscount = roundCurrency(
    itemsWithTotals.reduce((sum, item) => sum + item.discountAmount, 0)
  );

  const rawGlobalDiscountAmount = calculateDiscountAmount(
    subtotal,
    input.globalDiscountType === 'PERCENT' ? 'PERCENT' : 'AMOUNT',
    Number(input.globalDiscountValue) || 0
  );
  const maxCap = Number(input.globalDiscountMaxAmount || 0);
  const globalDiscountAmount =
    maxCap > 0
      ? Math.min(rawGlobalDiscountAmount, roundCurrency(maxCap), subtotal)
      : rawGlobalDiscountAmount;

  const totalDiscount = roundCurrency(totalItemDiscount + globalDiscountAmount);
  const dpp = Math.max(0, roundCurrency(subtotal - globalDiscountAmount));

  // Distribute global discount proportionally across items before computing tax
  // so item tax is calculated once on net taxable base (no double taxation).
  let taxAmount = 0;
  if (input.taxEnabled && dpp > 0 && subtotal > 0) {
    const netRatio = dpp / subtotal;
    taxAmount = roundCurrency(
      itemsWithTotals.reduce((sum, item) => {
        if (!item.taxRate || item.subtotal <= 0) return sum;
        const itemTaxableBase = item.subtotal * netRatio;
        return sum + (itemTaxableBase * item.taxRate) / 100;
      }, 0)
    );
  }

  const additionalCostTotal = roundCurrency(
    (input.additionalCosts || []).reduce(
      (sum, cost) => sum + Math.max(0, Number(cost.amount) || 0),
      0
    )
  );

  const grandTotal = Math.max(0, roundCurrency(dpp + additionalCostTotal + taxAmount));

  return {
    subtotal,
    totalItemDiscount,
    globalDiscountAmount,
    totalDiscount,
    additionalCostTotal,
    dpp,
    taxAmount,
    grandTotal,
    itemsWithTotals,
  };
}

export const QUOTATION_STATUS_META: Record<
  QuotationStatus,
  { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  WAITING_APPROVAL: { label: 'Menunggu Persetujuan', tone: 'warning' },
  APPROVED: { label: 'Disetujui', tone: 'info' },
  SENT: { label: 'Terkirim', tone: 'info' },
  ACCEPTED: { label: 'Diterima', tone: 'success' },
  REJECTED: { label: 'Ditolak', tone: 'danger' },
  EXPIRED: { label: 'Kedaluwarsa', tone: 'warning' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
};

export const QUOTATION_STATUS_TRANSITIONS: Record<QuotationStatus, QuotationStatus[]> = {
  DRAFT: ['DRAFT', 'WAITING_APPROVAL', 'SENT', 'CANCELLED'],
  WAITING_APPROVAL: ['WAITING_APPROVAL', 'APPROVED', 'REJECTED', 'DRAFT', 'CANCELLED'],
  APPROVED: ['APPROVED', 'SENT', 'ACCEPTED', 'CANCELLED'],
  SENT: ['SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED'],
  ACCEPTED: ['ACCEPTED', 'CANCELLED'],
  REJECTED: ['REJECTED', 'DRAFT'],
  EXPIRED: ['EXPIRED', 'DRAFT'],
  CANCELLED: ['CANCELLED'],
};

export function validateQuotationForm(
  data: QuotationFormData,
  options?: { isCreate?: boolean }
): QuotationValidationResult {
  const errors: Record<string, string> = {};
  const tabErrors: Record<QuotationTabId, string[]> = {
    info: [],
    customer: [],
    items: [],
    summary: [],
    terms: [],
  };

  const addError = (tab: QuotationTabId, field: string, message: string) => {
    errors[field] = message;
    tabErrors[tab].push(message);
  };

  // Tab 1: Informasi Penawaran
  if (!data.quotationDate) {
    addError('info', 'quotationDate', 'Tanggal penawaran wajib diisi.');
  }
  if (!data.validUntil) {
    addError('info', 'validUntil', 'Tanggal berlaku sampai wajib diisi.');
  } else if (data.quotationDate && data.validUntil < data.quotationDate) {
    addError(
      'info',
      'validUntil',
      'Tanggal berlaku sampai tidak boleh lebih awal dari tanggal penawaran.'
    );
  }
  if (!data.salesPersonId) {
    addError('info', 'salesPersonId', 'PIC Sales wajib dipilih dari master karyawan aktif.');
  }
  if (options?.isCreate && data.status !== 'DRAFT' && data.status !== 'WAITING_APPROVAL') {
    addError('info', 'status', 'Status awal penawaran harus Draft atau Menunggu Persetujuan.');
  }

  // Tab 2: Pelanggan & Proyek
  if (!data.customerId) {
    addError('customer', 'customerId', 'Pelanggan wajib dipilih.');
  }
  if (data.customerType === 'EVENT') {
    if (!data.projectTitle || !data.projectTitle.trim()) {
      addError('customer', 'projectTitle', 'Judul Event / Proyek wajib diisi untuk pelanggan Event.');
    }
    if (data.eventStartDate && data.eventEndDate && data.eventEndDate < data.eventStartDate) {
      addError(
        'customer',
        'eventEndDate',
        'Tanggal selesai pelaksanaan tidak boleh lebih awal dari tanggal mulai.'
      );
    }
    const isSameDay =
      (!data.eventStartDate && !data.eventEndDate) ||
      (data.eventStartDate && data.eventEndDate && data.eventStartDate === data.eventEndDate) ||
      (data.eventStartDate && !data.eventEndDate);
    if (isSameDay && data.eventStartTime && data.eventEndTime && data.eventEndTime < data.eventStartTime) {
      addError(
        'customer',
        'eventEndTime',
        'Jam selesai tidak boleh lebih awal dari jam mulai pada hari yang sama.'
      );
    }
    if (
      data.eventParticipantCount !== undefined &&
      data.eventParticipantCount !== '' &&
      Number(data.eventParticipantCount) < 0
    ) {
      addError('customer', 'eventParticipantCount', 'Jumlah peserta tidak boleh negatif.');
    }
  }

  // Tab 3: Produk & Layanan
  if (!Array.isArray(data.items) || data.items.length === 0) {
    addError('items', 'items', 'Minimal satu item produk atau layanan harus ditambahkan.');
  } else {
    data.items.forEach((item, index) => {
      if (!item.productId && !item.itemName.trim()) {
        addError('items', `items.${index}.productId`, `Item #${index + 1}: Pilih produk atau layanan.`);
      }
      if (!Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0) {
        addError('items', `items.${index}.quantity`, `Item #${index + 1}: Quantity harus lebih dari 0.`);
      }
      if (!Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0) {
        addError('items', `items.${index}.unitPrice`, `Item #${index + 1}: Harga satuan tidak boleh negatif.`);
      }
      if (Number(item.discountValue) < 0) {
        addError('items', `items.${index}.discountValue`, `Item #${index + 1}: Diskon tidak boleh negatif.`);
      }
      if (item.discountType === 'PERCENT' && Number(item.discountValue) > 100) {
        addError('items', `items.${index}.discountValue`, `Item #${index + 1}: Diskon persentase maksimal 100%.`);
      }
    });
  }

  // Tab 4: Ringkasan Harga
  if (Number(data.globalDiscountValue) < 0) {
    addError('summary', 'globalDiscountValue', 'Diskon global tidak boleh negatif.');
  }
  if (data.globalDiscountType === 'PERCENT' && Number(data.globalDiscountValue) > 100) {
    addError('summary', 'globalDiscountValue', 'Diskon global persentase maksimal 100%.');
  }
  (data.additionalCosts || []).forEach((cost, index) => {
    if (!cost.name.trim()) {
      addError('summary', `additionalCosts.${index}.name`, `Biaya tambahan #${index + 1}: Nama biaya wajib diisi.`);
    }
    if (Number(cost.amount) < 0) {
      addError('summary', `additionalCosts.${index}.amount`, `Biaya tambahan #${index + 1}: Nominal tidak boleh negatif.`);
    }
  });

  // Tab 5: Ketentuan Penawaran
  const terms = data.paymentTerms || [];
  if (terms.length > 0) {
    const percentTerms = terms.filter((t) => t.type === 'PERCENT');
    if (percentTerms.length > 0 && percentTerms.length === terms.length) {
      const totalPercent = percentTerms.reduce((sum, t) => sum + (Number(t.value) || 0), 0);
      if (Math.abs(totalPercent - 100) > 0.01) {
        addError(
          'terms',
          'paymentTerms',
          `Total persentase termin pembayaran harus 100% (saat ini ${totalPercent}%).`
        );
      }
    }
    terms.forEach((term, index) => {
      if (!term.label.trim()) {
        addError('terms', `paymentTerms.${index}.label`, `Termin #${index + 1}: Nama termin wajib diisi.`);
      }
      if (Number(term.value) <= 0) {
        addError('terms', `paymentTerms.${index}.value`, `Termin #${index + 1}: Nilai termin harus lebih dari 0.`);
      }
    });
  }

  const orderedTabs: QuotationTabId[] = ['info', 'customer', 'items', 'summary', 'terms'];
  const firstErrorTab = orderedTabs.find((t) => tabErrors[t].length > 0) || null;

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    tabErrors,
    firstErrorTab,
  };
}
