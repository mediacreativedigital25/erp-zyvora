import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  RefreshCw,
  Search,
  BookOpen,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  FormField,
  SelectInput,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import type { ChartAccountRecord } from './DaftarAkunPanel';
import type { JournalEntryRecord } from './JurnalUmumPanel';

interface BukuBesarPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function BukuBesarPanel({
  tenantId,
  businessId,
  userRole: _userRole,
  onToast,
}: BukuBesarPanelProps) {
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
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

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
        const list = Array.isArray(aa.accounts) ? aa.accounts : [];
        setAccounts(list);
        if (list.length > 0 && !selectedAccountId) {
          setSelectedAccountId(list[0].id);
        }
      }

      if (jRes.ok) {
        const jj = await jRes.json();
        setJournals(Array.isArray(jj.journals) ? jj.journals : []);
      }
    } catch {
      onToast('Gagal memuat data Buku Besar', 'error');
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders, selectedAccountId, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedAccount = useMemo(() => {
    return accounts.find((a) => a.id === selectedAccountId || a.code === selectedAccountId);
  }, [accounts, selectedAccountId]);

  // Extract all ledger lines for the selected account from posted journals
  const ledgerRows = useMemo(() => {
    if (!selectedAccount) return [];

    const rows: Array<{
      date: string;
      entryNumber: string;
      description: string;
      reference: string;
      debit: number;
      credit: number;
      sourceType: string;
    }> = [];

    for (const j of journals) {
      if (j.status !== 'POSTED') continue;
      // Filter by date range if provided
      if (dateFrom && j.journalDate < dateFrom) continue;
      if (dateTo && j.journalDate > dateTo) continue;

      for (const line of j.lines) {
        if (line.accountId === selectedAccount.id || line.accountCode === selectedAccount.code) {
          rows.push({
            date: j.journalDate,
            entryNumber: j.code,
            description: line.description || j.description,
            reference: j.referenceCode || '-',
            debit: line.debit,
            credit: line.credit,
            sourceType: j.sourceType,
          });
        }
      }
    }

    // Sort by date ascending
    rows.sort((a, b) => a.date.localeCompare(b.date));
    return rows;
  }, [journals, selectedAccount, dateFrom, dateTo]);

  // Filtered rows by search query
  const filteredRows = useMemo(() => {
    if (!searchQuery.trim()) return ledgerRows;
    const q = searchQuery.toLowerCase();
    return ledgerRows.filter(
      (r) =>
        r.entryNumber.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.reference.toLowerCase().includes(q)
    );
  }, [ledgerRows, searchQuery]);

  // Calculate Running Balances
  const rowsWithBalance = useMemo(() => {
    let runningBalance = Number(selectedAccount?.openingBalance || 0);
    const isNormalDebit = selectedAccount?.normalBalance === 'DEBIT';

    return filteredRows.map((r) => {
      if (isNormalDebit) {
        runningBalance += r.debit - r.credit;
      } else {
        runningBalance += r.credit - r.debit;
      }
      return {
        ...r,
        runningBalance,
      };
    });
  }, [filteredRows, selectedAccount]);

  const totalDebit = useMemo(() => filteredRows.reduce((acc, r) => acc + r.debit, 0), [filteredRows]);
  const totalCredit = useMemo(() => filteredRows.reduce((acc, r) => acc + r.credit, 0), [filteredRows]);
  
  const endingBalance = useMemo(() => {
    const lastRow = rowsWithBalance[rowsWithBalance.length - 1];
    return lastRow ? lastRow.runningBalance : Number(selectedAccount?.openingBalance || 0);
  }, [rowsWithBalance, selectedAccount]);

  const handleExportPdf = () => {
    if (!selectedAccount) return;
    const doc = new jsPDF('landscape');
    doc.setFontSize(16);
    doc.text(`Buku Besar (General Ledger) — ${selectedAccount.code} - ${selectedAccount.name}`, 14, 20);
    
    doc.setFontSize(10);
    doc.text(`Periode: ${dateFrom || 'Awal'} s.d. ${dateTo || 'Sekarang'}`, 14, 27);
    doc.text(`Kategori: ${selectedAccount.category} | Saldo Awal: ${formatIdr(selectedAccount.openingBalance)}`, 14, 33);

    const tableData = rowsWithBalance.map((r, idx) => [
      idx + 1,
      r.date,
      r.entryNumber,
      r.description,
      r.reference,
      r.debit > 0 ? formatIdr(r.debit) : '-',
      r.credit > 0 ? formatIdr(r.credit) : '-',
      formatIdr(r.runningBalance),
    ]);

    autoTable(doc, {
      startY: 40,
      head: [['No', 'Tanggal', 'No. Jurnal', 'Keterangan', 'Referensi', 'Debit', 'Kredit', 'Saldo']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [13, 92, 122] },
    });

    doc.save(`buku-besar-${selectedAccount.code}.pdf`);
    onToast('Berhasil mengekspor PDF Buku Besar');
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <FormField label="Pilih Akun">
          <SelectInput
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.code} - {acc.name} ({acc.category})
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField label="Dari Tanggal">
          <TextInput
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </FormField>

        <FormField label="Sampai Tanggal">
          <TextInput
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </FormField>

        <FormField label="Cari Keterangan / No. Jurnal">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <TextInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari transaksi..."
              className="pl-9"
            />
          </div>
        </FormField>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <Button
          variant="outline"
          onClick={handleExportPdf}
          disabled={!selectedAccount || rowsWithBalance.length === 0}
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

      {/* Summary Cards */}
      {selectedAccount && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Saldo Awal</span>
            <p className="text-lg font-bold text-slate-900 font-mono-tabular">
              {formatIdr(selectedAccount.openingBalance || 0)}
            </p>
            <span className="text-[11px] text-slate-500">Kategori: {selectedAccount.category}</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Debit (Mutasi)</span>
            <p className="text-lg font-bold text-sky-600 font-mono-tabular">
              {formatIdr(totalDebit)}
            </p>
            <span className="text-[11px] text-slate-500">{filteredRows.length} transaksi</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Kredit (Mutasi)</span>
            <p className="text-lg font-bold text-indigo-600 font-mono-tabular">
              {formatIdr(totalCredit)}
            </p>
            <span className="text-[11px] text-slate-500">Periode terpilih</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Saldo Akhir</span>
            <p className="text-lg font-bold text-emerald-600 font-mono-tabular">
              {formatIdr(endingBalance)}
            </p>
            <span className="text-[11px] text-slate-500">Running balance</span>
          </div>
        </div>
      )}

      {/* Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {selectedAccount ? `${selectedAccount.code} — ${selectedAccount.name}` : 'Pilih Akun'}
            </h3>
            <p className="text-xs text-slate-500">Menampilkan mutasi buku besar terposting</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <th className="p-3">Tanggal</th>
                <th className="p-3">No. Jurnal</th>
                <th className="p-3">Keterangan</th>
                <th className="p-3">Referensi</th>
                <th className="p-3 text-right">Debit</th>
                <th className="p-3 text-right">Kredit</th>
                <th className="p-3 text-right">Saldo Berjalan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Memuat data buku besar...
                  </td>
                </tr>
              ) : rowsWithBalance.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400 space-y-2">
                    <BookOpen className="w-8 h-8 mx-auto text-slate-300" />
                    <p>Tidak ada transaksi mutasi untuk akun ini pada periode yang dipilih.</p>
                  </td>
                </tr>
              ) : (
                rowsWithBalance.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3 font-mono-tabular text-slate-600">{r.date}</td>
                    <td className="p-3 font-mono-tabular font-medium text-[#0D5C7A]">{r.entryNumber}</td>
                    <td className="p-3 text-slate-900 font-medium">{r.description}</td>
                    <td className="p-3 text-slate-500 font-mono-tabular">{r.reference}</td>
                    <td className="p-3 text-right font-mono-tabular text-sky-600">
                      {r.debit > 0 ? formatIdr(r.debit) : '-'}
                    </td>
                    <td className="p-3 text-right font-mono-tabular text-indigo-600">
                      {r.credit > 0 ? formatIdr(r.credit) : '-'}
                    </td>
                    <td className="p-3 text-right font-mono-tabular font-bold text-slate-900">
                      {formatIdr(r.runningBalance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
