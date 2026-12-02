import React, { useEffect, useMemo, useState } from 'react';
import { CreditCard, Search, Wallet } from 'lucide-react';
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
  BILL_STATUS_META,
  type CashBankAccountOption,
  type VendorBillRecord,
} from '../types/purchasing.types';

interface SupplierPaymentCreatePageProps {
  bills: VendorBillRecord[];
  accounts: CashBankAccountOption[];
  tenantId: string;
  businessId: string;
  initialBillId?: string;
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

export function SupplierPaymentCreatePage({
  bills,
  accounts,
  tenantId,
  businessId,
  initialBillId,
  onCancel,
  onCreated,
  onError,
}: SupplierPaymentCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const payableBills = useMemo(
    () =>
      bills.filter(
        (b) =>
          (b.status === 'UNPAID' || b.status === 'PARTIAL') &&
          Math.max(0, b.grandTotal - b.paidAmount) > 0
      ),
    [bills]
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.status === 'ACTIVE'),
    [accounts]
  );

  const [selectedBillId, setSelectedBillId] = useState<string>(() => {
    if (initialBillId && payableBills.some((b) => b.id === initialBillId)) {
      return initialBillId;
    }
    return '';
  });
  const [selectBillModalOpen, setSelectBillModalOpen] = useState<boolean>(() => !initialBillId);
  const [billSearch, setBillSearch] = useState('');

  const [generatedPayCode, setGeneratedPayCode] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState<string>(() => activeAccounts[0]?.id || '');
  const [paymentMethod, setPaymentMethod] = useState('Transfer Bank');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedBill = useMemo(
    () => payableBills.find((b) => b.id === selectedBillId) || null,
    [payableBills, selectedBillId]
  );

  const remainingAmount = useMemo(() => {
    if (!selectedBill) return 0;
    return Math.max(0, Number(selectedBill.grandTotal) - Number(selectedBill.paidAmount || 0));
  }, [selectedBill]);

  const selectedAccount = useMemo(
    () => activeAccounts.find((a) => a.id === accountId) || null,
    [activeAccounts, accountId]
  );

  // Set default amount to remaining when bill changes
  useEffect(() => {
    if (selectedBill) {
      setAmount(remainingAmount);
    } else {
      setAmount(0);
    }
  }, [selectedBill, remainingAmount]);

  useEffect(() => {
    if (!accountId && activeAccounts.length > 0) {
      setAccountId(activeAccounts[0].id);
    }
  }, [accountId, activeAccounts]);

  // Generate BYRYYYYMMXXXXX
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/purchasing/supplier-payments/number/generate?paymentDate=${encodeURIComponent(
            paymentDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedPayCode(String(json.code));
        }
      } catch {
        // Fallback on submit
      }
    })();
    return () => {
      active = false;
    };
  }, [paymentDate, tenantId, businessId, scopeHeaders]);

  const modalFilteredBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    if (!q) return payableBills;
    return payableBills.filter(
      (b) =>
        b.code.toLowerCase().includes(q) ||
        b.payableCode.toLowerCase().includes(q) ||
        b.supplierName.toLowerCase().includes(q) ||
        b.vendorInvoiceNumber.toLowerCase().includes(q)
    );
  }, [payableBills, billSearch]);

  async function handleSubmit() {
    if (submitting) return;
    if (!selectedBill) {
      onError('Pilih Tagihan Supplier yang akan dibayar.');
      return;
    }
    if (!accountId) {
      onError('Akun Kas & Bank sumber pembayaran wajib dipilih.');
      return;
    }
    if (amount <= 0) {
      onError('Nominal pembayaran harus lebih besar dari 0.');
      return;
    }
    if (amount > remainingAmount) {
      onError(`Nominal pembayaran melebihi sisa tagihan (${formatIDR(remainingAmount)}).`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/purchasing/supplier-payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          billId: selectedBill.id,
          payableId: selectedBill.payableId,
          paymentDate,
          accountId,
          paymentMethod,
          referenceNumber: referenceNumber.trim(),
          amount: Math.round(amount),
          notes: notes.trim(),
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(payload.error || 'Gagal mencatat pembayaran supplier.');
        return;
      }

      await onCreated(
        payload.message ||
          `Pembayaran ${payload.payment?.code || generatedPayCode} berhasil dicatat.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat mencatat pembayaran supplier.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          'Pembelian (Purchasing)',
          { label: 'Pembayaran Supplier', onClick: onCancel },
          'Catat Pembayaran Supplier',
        ]}
        title="Catat Pembayaran Supplier"
        subtitle={`No. Pembayaran ${generatedPayCode || 'BYR...'} · Nominal: ${formatIDR(
          amount
        )}`}
      />

      {payableBills.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <Wallet className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Tidak ada Tagihan Supplier yang menunggu pembayaran
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Buat tagihan terlebih dahulu pada menu Tagihan Pembelian dari barang yang sudah diterima di gudang.
          </p>
          <div className="pt-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Kembali ke Daftar Pembayaran
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1">
                <CreditCard className="w-4 h-4 text-[#0D5C7A]" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Informasi Pembayaran &amp; Sumber Kas/Bank
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelectBillModalOpen(true)}
              >
                {selectedBill ? `Ganti Tagihan (${selectedBill.code})` : 'Pilih Tagihan'}
              </Button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField label="No. Pembayaran (BYR)" required>
                  <TextInput
                    value={generatedPayCode || 'BYR...'}
                    readOnly
                    className="font-mono font-bold text-[#0D5C7A] bg-slate-50"
                  />
                </FormField>

                <FormField label="Ref. Tagihan / No. Utang">
                  <TextInput
                    value={
                      selectedBill
                        ? `${selectedBill.code} (${selectedBill.payableCode})`
                        : 'Pilih Tagihan terlebih dahulu'
                    }
                    readOnly
                    className="bg-slate-50 font-mono"
                  />
                </FormField>

                <FormField label="Supplier Penerima">
                  <TextInput
                    value={selectedBill?.supplierName || '-'}
                    readOnly
                    className="bg-slate-50 font-medium"
                  />
                </FormField>

                <FormField label="Tanggal Pembayaran" required>
                  <TextInput
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="font-mono"
                  />
                </FormField>

                <FormField label="Akun Kas / Bank Sumber Dana" required className="sm:col-span-2">
                  <SelectInput
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                  >
                    <option value="">-- Pilih Akun Kas / Bank --</option>
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.code} — {acc.accountName} (Saldo: {formatIDR(acc.currentBalance)})
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Metode Pembayaran">
                  <SelectInput
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Tunai / Kas">Tunai / Kas</option>
                    <option value="Virtual Account">Virtual Account</option>
                    <option value="Giro / Cek">Giro / Cek</option>
                  </SelectInput>
                </FormField>

                <FormField label="No. Referensi / Bukti Transfer">
                  <TextInput
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="e.g. TRF-BCA-99210"
                    mono
                  />
                </FormField>

                <FormField label="Nominal Pembayaran (Rp)" required className="sm:col-span-2">
                  <div className="flex items-center gap-2">
                    <TextInput
                      type="number"
                      min={1}
                      max={remainingAmount || undefined}
                      value={amount}
                      onChange={(e) => setAmount(Number(e.target.value) || 0)}
                      className="font-mono font-bold text-right"
                    />
                    {selectedBill && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setAmount(remainingAmount)}
                      >
                        Bayar Penuh
                      </Button>
                    )}
                  </div>
                </FormField>

                <FormField label="Catatan Pembayaran" className="sm:col-span-2">
                  <TextareaInput
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Keterangan pelunasan atau termin pembayaran..."
                  />
                </FormField>
              </div>
            </div>
          </section>

          {/* Ringkasan Tagihan & Saldo */}
          {selectedBill && (
            <section className="space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Ringkasan Tagihan &amp; Sisa Utang
                </h2>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-1.5">
                  <p className="text-slate-500">
                    No. Faktur Supplier:{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedBill.vendorInvoiceNumber}
                    </span>
                  </p>
                  <p className="text-slate-500">
                    Referensi Dokumen:{' '}
                    <span className="font-mono text-slate-700">
                      {selectedBill.goodsReceiptCode} / {selectedBill.purchaseOrderCode}
                    </span>
                  </p>
                  <p className="text-slate-500">
                    Jatuh Tempo:{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedBill.dueDate}
                    </span>
                  </p>
                  {selectedAccount && (
                    <p className="text-slate-500 pt-1">
                      Saldo Akun Dipilih ({selectedAccount.accountName}):{' '}
                      <span className="font-mono font-bold text-slate-900">
                        {formatIDR(selectedAccount.currentBalance)}
                      </span>
                    </p>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Total Tagihan:</span>
                    <span className="font-mono">{formatIDR(selectedBill.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Sudah Dibayar Sebelumnya:</span>
                    <span className="font-mono text-emerald-700">
                      {formatIDR(selectedBill.paidAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-700 font-semibold">
                    <span>Sisa Tagihan Saat Ini:</span>
                    <span className="font-mono">{formatIDR(remainingAmount)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-900 text-sm">
                    <span>Sisa Setelah Pembayaran Ini:</span>
                    <span className="font-mono text-[#0D5C7A]">
                      {formatIDR(Math.max(0, remainingAmount - (Number(amount) || 0)))}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              disabled={!selectedBill || amount <= 0 || submitting}
              onClick={handleSubmit}
            >
              Simpan Pembayaran Supplier
            </Button>
          </div>
        </div>
      )}

      {/* Modal Pilih Tagihan */}
      <Modal
        open={selectBillModalOpen}
        onClose={() => {
          if (!selectedBillId) onCancel();
          else setSelectBillModalOpen(false);
        }}
        title="Pilih Tagihan Supplier yang Akan Dibayar"
        subtitle="Menampilkan tagihan yang belum lunas dan sinkron dengan Keuangan -> Utang."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
              placeholder="Cari no tagihan, no utang (UTG...), supplier, atau no faktur..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[340px] overflow-y-auto">
            {modalFilteredBills.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Tidak ada tagihan yang sesuai pencarian.
              </div>
            ) : (
              modalFilteredBills.map((bill) => {
                const st = BILL_STATUS_META[bill.status] || BILL_STATUS_META.UNPAID;
                const rem = Math.max(0, bill.grandTotal - bill.paidAmount);
                return (
                  <div
                    key={bill.id}
                    onClick={() => {
                      setSelectedBillId(bill.id);
                      setSelectBillModalOpen(false);
                    }}
                    className="p-3.5 hover:bg-sky-50/70 cursor-pointer flex items-start justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0D5C7A]">
                          {bill.code}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          ({bill.payableCode})
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {bill.supplierName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Jatuh Tempo: {bill.dueDate} • Total:{' '}
                        <span className="font-mono">{formatIDR(bill.grandTotal)}</span> • Sisa:{' '}
                        <span className="font-mono font-semibold text-rose-700">
                          {formatIDR(rem)}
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
