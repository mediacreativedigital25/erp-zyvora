import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Scale, Trash2 } from 'lucide-react';
import {
  Button,
  FormField,
  SelectInput,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { ChartAccountRecord } from './DaftarAkunPanel';

interface DraftJournalLine {
  id: string;
  accountId: string;
  description: string;
  debit: string;
  credit: string;
}

interface JurnalUmumCreatePageProps {
  tenantId: string;
  businessId: string;
  accounts: ChartAccountRecord[];
  businesses: any[];
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const createEmptyLine = (): DraftJournalLine => ({
  id: `jl-draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  accountId: '',
  description: '',
  debit: '',
  credit: '',
});

export function JurnalUmumCreatePage({
  tenantId,
  businessId,
  accounts,
  businesses,
  onCancel,
  onCreated,
  onError,
}: JurnalUmumCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const detailAccounts = useMemo(
    () =>
      accounts
        .filter((a) => !a.isHeader && a.status === 'ACTIVE')
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  const [generatedCode, setGeneratedCode] = useState('JRN20261100001');
  const [journalDate, setJournalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState(businessId);
  const [referenceCode, setReferenceCode] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<DraftJournalLine[]>(() => [
    createEmptyLine(),
    createEmptyLine(),
  ]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/accounting/journals/number/generate?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}&journalDate=${encodeURIComponent(
            journalDate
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
  }, [tenantId, businessId, journalDate, scopeHeaders]);

  const totals = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    for (const row of lines) {
      const d = Math.round(Number(row.debit || 0));
      const c = Math.round(Number(row.credit || 0));
      if (Number.isFinite(d) && d > 0) totalDebit += d;
      if (Number.isFinite(c) && c > 0) totalCredit += c;
    }
    const diff = totalDebit - totalCredit;
    const isBalanced = totalDebit > 0 && diff === 0;
    return { totalDebit, totalCredit, diff, isBalanced };
  }, [lines]);

  function updateLine(id: string, patch: Partial<DraftJournalLine>) {
    setLines((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function handleAddLine() {
    setLines((prev) => [...prev, createEmptyLine()]);
  }

  function handleRemoveLine(id: string) {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((row) => row.id !== id));
  }

  function handleAutoBalance() {
    if (totals.diff === 0) return;
    // Find last row with no debit/credit or fallback to last row
    const targetIdx =
      lines.findIndex((r) => !Number(r.debit) && !Number(r.credit)) !== -1
        ? lines.findIndex((r) => !Number(r.debit) && !Number(r.credit))
        : lines.length - 1;
    const target = lines[targetIdx];
    if (!target) return;

    if (totals.diff > 0) {
      // Total debit > total credit -> add difference to credit
      const curC = Math.round(Number(target.credit || 0));
      updateLine(target.id, { credit: String(curC + totals.diff), debit: '' });
    } else {
      // Total credit > total debit -> add abs(diff) to debit
      const curD = Math.round(Number(target.debit || 0));
      updateLine(target.id, { debit: String(curD + Math.abs(totals.diff)), credit: '' });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (!description.trim()) {
      onError('Keterangan / deskripsi jurnal wajib diisi.');
      return;
    }

    for (let i = 0; i < lines.length; i++) {
      const row = lines[i];
      if (!row.accountId) {
        onError(`Baris ke-${i + 1}: Pilih akun akuntansi terlebih dahulu.`);
        return;
      }
      const d = Math.round(Number(row.debit || 0));
      const c = Math.round(Number(row.credit || 0));
      if ((d <= 0 && c <= 0) || (d > 0 && c > 0)) {
        onError(`Baris ke-${i + 1}: Isi tepat salah satu kolom Debit atau Kredit (> 0).`);
        return;
      }
    }

    if (!totals.isBalanced) {
      onError('Total Debit dan Total Kredit harus seimbang (Balance) sebelum diposting.');
      return;
    }

    const selectedBiz = businesses.find((b) => b.businessId === selectedBusinessUnitId);
    const businessUnitName = selectedBiz?.businessName || 'Unit Bisnis Utama';

    setSaving(true);
    try {
      const res = await fetch('/api/accounting/journals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          code: generatedCode,
          journalDate,
          businessUnitId: selectedBusinessUnitId,
          businessUnitName,
          referenceCode: referenceCode.trim(),
          description: description.trim(),
          lines: lines.map((l) => ({
            accountId: l.accountId,
            description: l.description.trim() || description.trim(),
            debit: Math.round(Number(l.debit || 0)),
            credit: Math.round(Number(l.credit || 0)),
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || 'Gagal menyimpan jurnal umum.');
        return;
      }

      await onCreated(
        `Jurnal Umum ${data.journal?.code || generatedCode} (${formatIdr(
          totals.totalDebit
        )}) berhasil diposting dan saldo akun diperbarui.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan jurnal umum.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Card 1: Informasi Dokumen Jurnal */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              1. Informasi Dokumen Jurnal Umum
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catat jurnal penyesuaian, koreksi, setoran modal, atau transaksi akuntansi manual secara berpasangan (Debit = Kredit).
            </p>
          </div>
          <div
            className={`px-2.5 py-1 border rounded-lg text-xs font-semibold font-mono-tabular ${
              totals.isBalanced
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {totals.isBalanced
              ? `Seimbang: ${formatIdr(totals.totalDebit)}`
              : totals.diff === 0
              ? 'Belum Ada Nominal'
              : `Selisih: ${formatIdr(Math.abs(totals.diff))}`}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <FormField label="Nomor Jurnal" required>
            <TextInput
              value={generatedCode}
              readOnly
              mono
              className="bg-slate-50 font-bold text-[#0D5C7A]"
            />
          </FormField>

          <FormField label="Tanggal Jurnal" required>
            <TextInput
              type="date"
              value={journalDate}
              onChange={(e) => setJournalDate(e.target.value)}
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

          <FormField label="No. Referensi / Memo">
            <TextInput
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="Contoh: MEMO-2026-01"
              mono
            />
          </FormField>
        </div>

        <FormField label="Keterangan / Deskripsi Jurnal" required>
          <TextareaInput
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contoh: Penyesuaian beban sewa kantor bulan November atau setoran tambahan modal pemilik..."
          />
        </FormField>
      </div>

      {/* Card 2: Baris Entri Akun (Debit & Kredit) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              2. Rincian Baris Akun (Debit &amp; Kredit)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih akun bertipe <strong>Detail (Posting)</strong> dan pastikan jumlah kolom Debit sama persis dengan Kredit.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {totals.diff !== 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Scale className="w-3.5 h-3.5" />}
                onClick={handleAutoBalance}
              >
                Seimbangkan ({formatIdr(Math.abs(totals.diff))})
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={handleAddLine}
            >
              Tambah Baris
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3 min-w-[260px]">Akun Akuntansi (Detail)</th>
                <th className="px-4 py-3 min-w-[200px]">Keterangan Baris</th>
                <th className="px-4 py-3 w-44 text-right">Debit (Rp)</th>
                <th className="px-4 py-3 w-44 text-right">Kredit (Rp)</th>
                <th className="px-4 py-3 w-14 text-right">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((row, idx) => (
                <tr key={row.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                  <td className="px-4 py-2.5">
                    <SelectInput
                      value={row.accountId}
                      onChange={(e) => updateLine(row.id, { accountId: e.target.value })}
                    >
                      <option value="">-- Pilih Akun Akuntansi --</option>
                      {detailAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.code} — {acc.name} ({acc.normalBalance === 'DEBIT' ? 'D' : 'K'})
                        </option>
                      ))}
                    </SelectInput>
                  </td>
                  <td className="px-4 py-2.5">
                    <TextInput
                      value={row.description}
                      onChange={(e) => updateLine(row.id, { description: e.target.value })}
                      placeholder={description || 'Keterangan baris...'}
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <TextInput
                      type="number"
                      min={0}
                      step="1"
                      value={row.debit}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateLine(row.id, {
                          debit: val,
                          credit: Number(val) > 0 ? '' : row.credit,
                        });
                      }}
                      placeholder="0"
                      mono
                      className="text-right font-semibold text-emerald-700"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <TextInput
                      type="number"
                      min={0}
                      step="1"
                      value={row.credit}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateLine(row.id, {
                          credit: val,
                          debit: Number(val) > 0 ? '' : row.debit,
                        });
                      }}
                      placeholder="0"
                      mono
                      className="text-right font-semibold text-[#0D5C7A]"
                    />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(row.id)}
                      disabled={lines.length <= 2}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      title="Hapus Baris"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Balance Summary */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Total <strong className="text-slate-800">{lines.length}</strong> baris entri akun ·{' '}
            {totals.isBalanced ? (
              <span className="font-semibold text-emerald-700">Status: Seimbang (Balance)</span>
            ) : (
              <span className="font-semibold text-rose-600">
                Status: Belum Seimbang (Selisih {formatIdr(Math.abs(totals.diff))})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 text-right">
            <div>
              <span className="text-[11px] text-slate-500 block">Total Debit</span>
              <p className="text-base font-bold font-mono-tabular text-emerald-700">
                {formatIdr(totals.totalDebit)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Total Kredit</span>
              <p className="text-base font-bold font-mono-tabular text-[#0D5C7A]">
                {formatIdr(totals.totalCredit)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Card 3: Aksi Simpan */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 flex flex-wrap items-center justify-end gap-2.5">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Batal
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={saving}
          disabled={!totals.isBalanced || !description.trim()}
        >
          Posting Jurnal Umum
        </Button>
      </div>
    </form>
  );
}
