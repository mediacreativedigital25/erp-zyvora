import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowRight } from 'lucide-react';
import {
  Button,
  FormField,
  SelectInput,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { CashBankAccountRecord, CashBankAccountType } from './CashBankPanel';

interface TransferDanaCreatePageProps {
  tenantId: string;
  businessId: string;
  accounts: CashBankAccountRecord[];
  businesses: any[];
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

const ACCOUNT_TYPE_LABELS: Record<CashBankAccountType, string> = {
  KAS: 'Kas Tunai',
  BANK: 'Rekening Bank',
  E_WALLET: 'Dompet Digital / QRIS',
};

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const inferTransferMethod = (
  fromType?: CashBankAccountType,
  toType?: CashBankAccountType
): string => {
  if (!fromType || !toType) return 'Transfer Bank';
  if (fromType === 'KAS' && toType === 'BANK') return 'Setor Tunai';
  if (fromType === 'BANK' && toType === 'KAS') return 'Tarik Tunai';
  if (toType === 'E_WALLET') return 'Top Up E-Wallet';
  if (fromType === 'E_WALLET' && toType === 'BANK') return 'Pencairan E-Wallet';
  if (fromType === 'KAS' && toType === 'KAS') return 'Mutasi Kas Tunai';
  return 'Transfer Bank';
};

export function TransferDanaCreatePage({
  tenantId,
  businessId,
  accounts,
  businesses,
  onCancel,
  onCreated,
  onError,
}: TransferDanaCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const defaultFrom = useMemo(
    () => accounts.find((a) => a.isDefault) || accounts[0] || null,
    [accounts]
  );
  const defaultTo = useMemo(
    () => accounts.find((a) => a.id !== defaultFrom?.id) || null,
    [accounts, defaultFrom]
  );

  const [generatedCode, setGeneratedCode] = useState('TRF20261100001');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState(businessId);
  const [referenceNumber, setReferenceNumber] = useState('');

  const [fromAccountId, setFromAccountId] = useState(defaultFrom?.id || '');
  const [toAccountId, setToAccountId] = useState(defaultTo?.id || '');
  const [transferMethod, setTransferMethod] = useState(() =>
    inferTransferMethod(defaultFrom?.accountType, defaultTo?.accountType)
  );
  const [methodTouched, setMethodTouched] = useState(false);

  const [amountInput, setAmountInput] = useState('');
  const [adminFeeInput, setAdminFeeInput] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Sync defaults if accounts loaded asynchronously
  useEffect(() => {
    if (!fromAccountId && accounts.length > 0) {
      const def = accounts.find((a) => a.isDefault) || accounts[0];
      setFromAccountId(def.id);
      const other = accounts.find((a) => a.id !== def.id);
      if (other && !toAccountId) {
        setToAccountId(other.id);
      }
    }
  }, [accounts, fromAccountId, toAccountId]);

  // Fetch auto-generated transfer number when date changes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/finance/transfers/number/generate?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}&transferDate=${encodeURIComponent(
            transferDate
          )}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedCode(String(json.code));
        }
      } catch {
        // ignore transient error
      }
    })();
    return () => {
      active = false;
    };
  }, [tenantId, businessId, transferDate, scopeHeaders]);

  const fromAccount = useMemo(
    () => accounts.find((a) => a.id === fromAccountId) || null,
    [accounts, fromAccountId]
  );
  const toAccount = useMemo(
    () => accounts.find((a) => a.id === toAccountId) || null,
    [accounts, toAccountId]
  );

  // Auto-suggest method when accounts change unless manually picked
  useEffect(() => {
    if (!methodTouched && fromAccount && toAccount) {
      setTransferMethod(inferTransferMethod(fromAccount.accountType, toAccount.accountType));
    }
  }, [fromAccount, toAccount, methodTouched]);

  const amountNum = useMemo(() => {
    const cleaned = Number(String(amountInput).replace(/[^\d.]/g, ''));
    return Number.isFinite(cleaned) && cleaned > 0 ? Math.round(cleaned) : 0;
  }, [amountInput]);

  const adminFeeNum = useMemo(() => {
    if (!adminFeeInput.trim()) return 0;
    const cleaned = Number(String(adminFeeInput).replace(/[^\d.]/g, ''));
    return Number.isFinite(cleaned) && cleaned >= 0 ? Math.round(cleaned) : 0;
  }, [adminFeeInput]);

  const totalOutAmount = amountNum + adminFeeNum;
  const sameAccountSelected = Boolean(fromAccountId && toAccountId && fromAccountId === toAccountId);
  const insufficientBalance = Boolean(
    fromAccount && totalOutAmount > Number(fromAccount.currentBalance || 0)
  );

  const projectedFromBalance = fromAccount
    ? Number(fromAccount.currentBalance || 0) - totalOutAmount
    : 0;
  const projectedToBalance = toAccount
    ? Number(toAccount.currentBalance || 0) + amountNum
    : 0;

  function handleSwapAccounts() {
    if (!fromAccountId && !toAccountId) return;
    const prevFrom = fromAccountId;
    const prevTo = toAccountId;
    setFromAccountId(prevTo);
    setToAccountId(prevFrom);
    setMethodTouched(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (accounts.length < 2) {
      onError('Minimal dibutuhkan 2 akun Kas & Bank berstatus Aktif untuk melakukan transfer dana.');
      return;
    }
    if (!fromAccountId || !toAccountId) {
      onError('Pilih Akun Sumber dan Akun Tujuan terlebih dahulu.');
      return;
    }
    if (sameAccountSelected) {
      onError('Akun Sumber dan Akun Tujuan tidak boleh sama.');
      return;
    }
    if (amountNum <= 0) {
      onError('Nominal transfer harus lebih besar dari Rp 0.');
      return;
    }
    if (insufficientBalance && fromAccount) {
      onError(
        `Saldo ${fromAccount.accountName} (${formatIdr(
          fromAccount.currentBalance
        )}) tidak mencukupi untuk total keluar ${formatIdr(totalOutAmount)}.`
      );
      return;
    }

    const selectedBiz = businesses.find((b) => b.businessId === selectedBusinessUnitId);
    const businessUnitName = selectedBiz?.businessName || 'Unit Bisnis Utama';

    setSaving(true);
    try {
      const res = await fetch('/api/finance/transfers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          code: generatedCode,
          transferDate,
          businessUnitId: selectedBusinessUnitId,
          businessUnitName,
          fromAccountId,
          toAccountId,
          amount: amountNum,
          adminFee: adminFeeNum,
          transferMethod,
          referenceNumber: referenceNumber.trim(),
          notes: notes.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || 'Gagal menyimpan transaksi transfer dana.');
        return;
      }

      const codeText = data.transfer?.code || generatedCode;
      await onCreated(
        `Transfer dana ${codeText} sebesar ${formatIdr(amountNum)} dari ${
          fromAccount?.accountName || 'Akun Sumber'
        } ke ${toAccount?.accountName || 'Akun Tujuan'} berhasil dicatat.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan transfer dana.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {accounts.length < 2 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800">
          Saat ini baru terdapat <strong className="font-mono-tabular">{accounts.length}</strong>{' '}
          akun Kas &amp; Bank aktif. Tambahkan minimal 2 akun aktif di menu{' '}
          <strong>Kas &amp; Bank</strong> agar dapat melakukan transfer dana antar akun.
        </div>
      )}

      {/* Card 1: Informasi Dokumen & Akun Asal / Tujuan */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              1. Informasi Transaksi &amp; Alur Akun Kas / Bank
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih akun sumber dan akun tujuan untuk pemindahan saldo internal (Tunai ke Bank, Bank ke Tunai, antar Bank, atau E-Wallet).
            </p>
          </div>
          {totalOutAmount > 0 && (
            <div className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700">
              Total Keluar Sumber:{' '}
              <strong
                className={`font-mono-tabular font-bold ${
                  insufficientBalance ? 'text-rose-600' : 'text-[#0D5C7A]'
                }`}
              >
                {formatIdr(totalOutAmount)}
              </strong>
            </div>
          )}
        </div>

        {/* Baris 1: Administrasi Dokumen */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <FormField label="Nomor Transfer" required>
            <TextInput
              value={generatedCode}
              readOnly
              mono
              className="bg-slate-50 font-bold text-[#0D5C7A]"
            />
          </FormField>

          <FormField label="Tanggal Transfer" required>
            <TextInput
              type="date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
              mono
            />
          </FormField>

          <FormField label="Unit Bisnis (Order By)" required>
            <SelectInput
              value={selectedBusinessUnitId}
              onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
            >
              {businesses.length > 0 ? (
                businesses.map((b) => (
                  <option key={b.businessId} value={b.businessId}>
                    {b.businessCode} — {b.businessName}
                  </option>
                ))
              ) : (
                <option value={businessId}>Default Business</option>
              )}
            </SelectInput>
          </FormField>

          <FormField label="No. Referensi / Bukti Transfer">
            <TextInput
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Contoh: BIFAST-882910"
              mono
            />
          </FormField>
        </div>

        {/* Baris 2: Pemilihan Dari Akun -> Ke Akun */}
        <div className="pt-2 border-t border-slate-100">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-3.5 items-start">
            {/* Akun Sumber */}
            <div className="space-y-2">
              <FormField label="Dari Akun (Sumber Dana)" required>
                <SelectInput
                  value={fromAccountId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setFromAccountId(nextId);
                    if (nextId === toAccountId) {
                      const alt = accounts.find((a) => a.id !== nextId);
                      setToAccountId(alt?.id || '');
                    }
                  }}
                >
                  <option value="">-- Pilih Akun Sumber --</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} — {acc.accountName} ({ACCOUNT_TYPE_LABELS[acc.accountType]})
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              {fromAccount && (
                <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">
                      {ACCOUNT_TYPE_LABELS[fromAccount.accountType]}
                      {fromAccount.accountNumber && fromAccount.accountNumber !== '-'
                        ? ` · ${fromAccount.accountNumber}`
                        : ''}
                    </span>
                    <span className="font-mono-tabular text-slate-600">
                      Saldo: <strong className="text-slate-900">{formatIdr(fromAccount.currentBalance)}</strong>
                    </span>
                  </div>
                  {totalOutAmount > 0 && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                      <span className="text-slate-500">Estimasi Saldo Akhir:</span>
                      <strong
                        className={`font-mono-tabular ${
                          insufficientBalance ? 'text-rose-600' : 'text-slate-800'
                        }`}
                      >
                        {formatIdr(projectedFromBalance)}
                      </strong>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Tombol Tukar Arah */}
            <div className="flex lg:flex-col items-center justify-center lg:pt-7">
              <button
                type="button"
                onClick={handleSwapAccounts}
                disabled={!fromAccountId && !toAccountId}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 hover:text-[#0D5C7A] transition-colors cursor-pointer disabled:opacity-50"
                title="Tukar posisi Akun Sumber dan Akun Tujuan"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span className="lg:hidden">Tukar Akun</span>
              </button>
            </div>

            {/* Akun Tujuan */}
            <div className="space-y-2">
              <FormField label="Ke Akun (Tujuan Dana)" required>
                <SelectInput
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                >
                  <option value="">-- Pilih Akun Tujuan --</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id} disabled={acc.id === fromAccountId}>
                      {acc.code} — {acc.accountName} ({ACCOUNT_TYPE_LABELS[acc.accountType]})
                      {acc.id === fromAccountId ? ' (Akun Sumber)' : ''}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              {toAccount && (
                <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">
                      {ACCOUNT_TYPE_LABELS[toAccount.accountType]}
                      {toAccount.accountNumber && toAccount.accountNumber !== '-'
                        ? ` · ${toAccount.accountNumber}`
                        : ''}
                    </span>
                    <span className="font-mono-tabular text-slate-600">
                      Saldo: <strong className="text-slate-900">{formatIdr(toAccount.currentBalance)}</strong>
                    </span>
                  </div>
                  {amountNum > 0 && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                      <span className="text-slate-500">Estimasi Saldo Akhir:</span>
                      <strong className="font-mono-tabular text-emerald-700">
                        {formatIdr(projectedToBalance)}
                      </strong>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Card 2: Nominal Transfer & Biaya Admin Bank */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              2. Nominal Transfer &amp; Biaya Admin Bank
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Masukkan nominal pokok yang dipindahkan beserta biaya admin bank bila ada (opsional).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="Jenis / Metode Transfer" required>
              <SelectInput
                value={transferMethod}
                onChange={(e) => {
                  setTransferMethod(e.target.value);
                  setMethodTouched(true);
                }}
              >
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="BI-FAST / Kliring">BI-FAST / Kliring</option>
                <option value="Setor Tunai">Setor Tunai (Kas ke Bank)</option>
                <option value="Tarik Tunai">Tarik Tunai (Bank ke Kas)</option>
                <option value="Top Up E-Wallet">Top Up E-Wallet / QRIS</option>
                <option value="Pencairan E-Wallet">Pencairan E-Wallet</option>
                <option value="Mutasi Kas Tunai">Mutasi Kas Tunai</option>
              </SelectInput>
            </FormField>

            <FormField label="Nominal Transfer (Rp)" required>
              <TextInput
                type="number"
                min={1}
                step="1"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0"
                mono
                className="text-right font-semibold"
              />
              {fromAccount && (
                <div className="flex items-center justify-between mt-1 text-[11px] text-slate-500">
                  <span>Dana diterima utuh di akun tujuan</span>
                  <button
                    type="button"
                    onClick={() => {
                      const maxAvail = Math.max(0, Number(fromAccount.currentBalance || 0) - adminFeeNum);
                      setAmountInput(String(maxAvail));
                    }}
                    className="text-[#0D5C7A] hover:underline font-medium cursor-pointer"
                  >
                    Pakai Sisa Saldo
                  </button>
                </div>
              )}
            </FormField>

            <FormField label="Biaya Admin Bank (Opsional)">
              <TextInput
                type="number"
                min={0}
                step="1"
                value={adminFeeInput}
                onChange={(e) => setAdminFeeInput(e.target.value)}
                placeholder="0 (bebas biaya)"
                mono
                className="text-right"
              />
              <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                <span>Cepat:</span>
                {[0, 2500, 6500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAdminFeeInput(preset === 0 ? '' : String(preset))}
                    className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono-tabular transition-colors cursor-pointer"
                  >
                    {preset === 0 ? 'Rp 0' : formatIdr(preset)}
                  </button>
                ))}
              </div>
            </FormField>
          </div>
        </div>

        {/* Footer Ringkasan Mutasi */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-600 space-y-1">
            {fromAccount && toAccount ? (
              <div className="flex flex-wrap items-center gap-1.5 font-medium">
                <span className="font-mono-tabular text-[#0D5C7A]">{fromAccount.code}</span>
                <span>{fromAccount.accountName}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-mono-tabular text-emerald-700">{toAccount.code}</span>
                <span>{toAccount.accountName}</span>
              </div>
            ) : (
              <span className="text-slate-400">Pilih akun sumber dan tujuan untuk melihat ringkasan mutasi</span>
            )}
            <p className="text-[11px] text-slate-500">
              Otomatis mencatat mutasi <strong>Transfer Keluar</strong> di akun sumber
              {adminFeeNum > 0 ? ', potongan biaya admin bank,' : ''} dan{' '}
              <strong>Transfer Masuk</strong> di akun tujuan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-right">
            <div>
              <span className="text-[11px] text-slate-500 block">Diterima Akun Tujuan</span>
              <p className="text-sm font-bold font-mono-tabular text-emerald-700">
                {formatIdr(amountNum)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Biaya Admin</span>
              <p className="text-sm font-semibold font-mono-tabular text-slate-700">
                {formatIdr(adminFeeNum)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Total Keluar Akun Sumber</span>
              <p
                className={`text-lg font-bold font-mono-tabular ${
                  insufficientBalance ? 'text-rose-600' : 'text-[#0D5C7A]'
                }`}
              >
                {formatIdr(totalOutAmount)}
              </p>
              {insufficientBalance && (
                <span className="text-[11px] font-semibold text-rose-600 block">
                  Saldo sumber tidak mencukupi
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Card 3: Catatan & Aksi Simpan */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
        <FormField label="Catatan Transfer (Opsional)">
          <TextareaInput
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Pengisian kas kecil operasional bulan berjalan atau setor tunai hasil penjualan..."
          />
        </FormField>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={
              accounts.length < 2 ||
              !fromAccountId ||
              !toAccountId ||
              sameAccountSelected ||
              amountNum <= 0 ||
              insufficientBalance
            }
          >
            Simpan Transfer Dana
          </Button>
        </div>
      </div>
    </form>
  );
}
