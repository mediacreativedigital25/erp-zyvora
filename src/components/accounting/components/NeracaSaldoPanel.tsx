import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  RefreshCw,
  Scale,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  FormField,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import type { ChartAccountRecord } from './DaftarAkunPanel';
import type { JournalEntryRecord } from './JurnalUmumPanel';

interface NeracaSaldoPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function NeracaSaldoPanel({
  tenantId,
  businessId,
  userRole: _userRole,
  onToast,
}: NeracaSaldoPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [accounts, setAccounts] = useState<ChartAccountRecord[]>([]);
  const [journals, setJournals] = useState<JournalEntryRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [asOfDate, setAsOfDate] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [accRes, jRes] = await Promise.all([
        fetch(
          `/api/accounting/accounts?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch(
          `/api/accounting/journals?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
      ]);

      if (accRes.ok) {
        const aa = await accRes.json();
        setAccounts(Array.isArray(aa.accounts) ? aa.accounts : []);
      }

      if (jRes.ok) {
        const jj = await jRes.json();
        setJournals(Array.isArray(jj.journals) ? jj.journals : []);
      }
    } catch {
      onToast('Gagal memuat data Neraca Saldo', 'error');
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Calculate trial balance rows for each account
  const trialBalanceRows = useMemo(() => {
    // Map account id / code to accumulated debit & credit from posted journals up to asOfDate
    const postings: Record<string, { debit: number; credit: number }> = {};

    for (const j of journals) {
      if (j.status !== 'POSTED') continue;
      if (asOfDate && j.journalDate > asOfDate) continue;

      for (const line of j.lines) {
        const key = line.accountId || line.accountCode;
        if (!postings[key]) {
          postings[key] = { debit: 0, credit: 0 };
        }
        postings[key].debit += line.debit;
        postings[key].credit += line.credit;
      }
    }

    return accounts.map((acc) => {
      const post = postings[acc.id] || postings[acc.code] || { debit: 0, credit: 0 };
      const opening = Number(acc.openingBalance || 0);
      const isNormalDebit = acc.normalBalance === 'DEBIT';

      let debitBalance = 0;
      let creditBalance = 0;

      if (isNormalDebit) {
        const net = opening + post.debit - post.credit;
        if (net >= 0) {
          debitBalance = net;
        } else {
          creditBalance = Math.abs(net);
        }
      } else {
        const net = opening + post.credit - post.debit;
        if (net >= 0) {
          creditBalance = net;
        } else {
          debitBalance = Math.abs(net);
        }
      }

      return {
        id: acc.id,
        code: acc.code,
        name: acc.name,
        category: acc.category,
        openingBalance: opening,
        mutationDebit: post.debit,
        mutationCredit: post.credit,
        debitBalance,
        creditBalance,
      };
    });
  }, [accounts, journals, asOfDate]);

  const grandTotalDebit = useMemo(
    () => trialBalanceRows.reduce((acc, r) => acc + r.debitBalance, 0),
    [trialBalanceRows]
  );

  const grandTotalCredit = useMemo(
    () => trialBalanceRows.reduce((acc, r) => acc + r.creditBalance, 0),
    [trialBalanceRows]
  );

  const isBalanced = Math.abs(grandTotalDebit - grandTotalCredit) < 1;

  const handleExportPdf = () => {
    const doc = new jsPDF('landscape');
    doc.setFontSize(16);
    doc.text('Neraca Saldo (Trial Balance)', 14, 20);
    
    doc.setFontSize(10);
    doc.text(`Per Tanggal: ${asOfDate || 'Hari Ini'} | Status: ${isBalanced ? 'SEIMBANG (BALANCED)' : 'TIDAK SEIMBANG'}`, 14, 27);

    const tableData = trialBalanceRows.map((r, idx) => [
      idx + 1,
      r.code,
      r.name,
      r.category,
      formatIdr(r.openingBalance),
      formatIdr(r.mutationDebit),
      formatIdr(r.mutationCredit),
      r.debitBalance > 0 ? formatIdr(r.debitBalance) : '-',
      r.creditBalance > 0 ? formatIdr(r.creditBalance) : '-',
    ]);

    autoTable(doc, {
      startY: 35,
      head: [['No', 'Kode', 'Nama Akun', 'Kategori', 'Saldo Awal', 'Mutasi Debit', 'Mutasi Kredit', 'Debit Akhir', 'Kredit Akhir']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [13, 92, 122] },
      foot: [[
        'TOTAL',
        '',
        '',
        '',
        '',
        '',
        '',
        formatIdr(grandTotalDebit),
        formatIdr(grandTotalCredit),
      ]],
      footStyles: { fillColor: [240, 244, 248], textColor: [15, 23, 42], fontStyle: 'bold' },
    });

    doc.save(`neraca-saldo-${asOfDate || 'sekarang'}.pdf`);
    onToast('Berhasil mengekspor PDF Neraca Saldo');
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FormField label="Per Tanggal (As Of Date)">
          <TextInput
            type="date"
            value={asOfDate}
            onChange={(e) => setAsOfDate(e.target.value)}
          />
        </FormField>
        <div className="sm:col-span-2 flex items-end">
          <div className={`p-3 rounded-lg border text-xs flex items-center gap-2.5 w-full ${
            isBalanced ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}>
            {isBalanced ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <div>
              <p className="font-bold">
                {isBalanced ? 'Neraca Saldo Seimbang (Balanced)' : 'Neraca Saldo Belum Seimbang (Unbalanced)'}
              </p>
              <p className="text-[11px] opacity-90">
                Total Debit ({formatIdr(grandTotalDebit)}) {isBalanced ? '=' : '!='} Total Kredit ({formatIdr(grandTotalCredit)})
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <Button
          variant="outline"
          onClick={handleExportPdf}
          disabled={trialBalanceRows.length === 0}
          leftIcon={<Download className="w-3.5 h-3.5" />}
        >
          Ekspor PDF
        </Button>
        <Button
          variant="outline"
          onClick={loadData}
          disabled={loading}
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Segarkan
        </Button>
      </div>

      {/* Trial Balance Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Rincian Saldo Akun</h3>
            <p className="text-xs text-slate-500">Saldo akun berdasarkan jurnal terposting</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <th className="p-3">Kode Akun</th>
                <th className="p-3">Nama Akun</th>
                <th className="p-3">Kategori</th>
                <th className="p-3 text-right">Saldo Awal</th>
                <th className="p-3 text-right">Mutasi Debit</th>
                <th className="p-3 text-right">Mutasi Kredit</th>
                <th className="p-3 text-right">Debit Akhir</th>
                <th className="p-3 text-right">Kredit Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    Memuat data neraca saldo...
                  </td>
                </tr>
              ) : trialBalanceRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400 space-y-2">
                    <Scale className="w-8 h-8 mx-auto text-slate-300" />
                    <p>Belum ada akun atau jurnal tercatat.</p>
                  </td>
                </tr>
              ) : (
                trialBalanceRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3 font-mono-tabular font-bold text-[#0D5C7A]">{r.code}</td>
                    <td className="p-3 font-medium text-slate-900">{r.name}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded">
                        {r.category}
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono-tabular text-slate-600">
                      {formatIdr(r.openingBalance)}
                    </td>
                    <td className="p-3 text-right font-mono-tabular text-sky-600">
                      {r.mutationDebit > 0 ? formatIdr(r.mutationDebit) : '-'}
                    </td>
                    <td className="p-3 text-right font-mono-tabular text-indigo-600">
                      {r.mutationCredit > 0 ? formatIdr(r.mutationCredit) : '-'}
                    </td>
                    <td className="p-3 text-right font-mono-tabular font-bold text-slate-900">
                      {r.debitBalance > 0 ? formatIdr(r.debitBalance) : '-'}
                    </td>
                    <td className="p-3 text-right font-mono-tabular font-bold text-slate-900">
                      {r.creditBalance > 0 ? formatIdr(r.creditBalance) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t border-slate-200">
                <td colSpan={6} className="p-3 text-right uppercase tracking-wider text-xs">Total Keseluruhan</td>
                <td className="p-3 text-right font-mono-tabular text-sm text-[#0D5C7A]">
                  {formatIdr(grandTotalDebit)}
                </td>
                <td className="p-3 text-right font-mono-tabular text-sm text-[#0D5C7A]">
                  {formatIdr(grandTotalCredit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
