import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  Search,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  Modal,
  SelectInput,
  StatusBadge,
} from '../../ui';
import type { CashBankAccountRecord, CashBankAccountType } from './CashBankPanel';

export interface ReportTransactionItem {
  id: string;
  tenantId: string;
  businessId: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: CashBankAccountType;
  transactionCode: string;
  transactionDate: string;
  direction: 'IN' | 'OUT';
  sourceType:
    | 'OPENING_BALANCE'
    | 'RECEIPT'
    | 'EXPENSE'
    | 'PAYABLE_PAYMENT'
    | 'TRANSFER_IN'
    | 'TRANSFER_OUT'
    | 'ADJUSTMENT';
  sourceLabel: string;
  isInternalMutation: boolean;
  referenceCode: string;
  businessUnitId: string;
  businessUnitName: string;
  category: string;
  counterparty: string;
  paymentMethod: string;
  documentStatus: 'POSTED' | 'VOID' | 'ACTIVE';
  description: string;
  amount: number;
  balanceAfter: number;
  createdBy: string;
  createdAt: string;
}

interface ReportTransaksiPanelProps {
  tenantId: string;
  businessId: string;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

type ActiveReportTab = 'DETAILS' | 'PER_ACCOUNT';

const ACCOUNT_TYPE_LABELS: Record<CashBankAccountType, string> = {
  KAS: 'Kas Tunai',
  BANK: 'Rekening Bank',
  E_WALLET: 'Dompet Digital / QRIS',
};

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const formatSignedIdr = (value: number) => {
  const num = Number(value || 0);
  if (num > 0) return `+Rp ${num.toLocaleString('id-ID')}`;
  if (num < 0) return `-Rp ${Math.abs(num).toLocaleString('id-ID')}`;
  return 'Rp 0';
};

export function ReportTransaksiPanel({
  tenantId,
  businessId,
  onToast,
}: ReportTransaksiPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [transactions, setTransactions] = useState<ReportTransactionItem[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountRecord[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<ActiveReportTab>('DETAILS');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [businessFilter, setBusinessFilter] = useState('ALL');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState<number>(25);

  const [detailModal, setDetailModal] = useState<ReportTransactionItem | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, bizRes] = await Promise.all([
        fetch(
          `/api/finance/report-transactions?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch('/api/organization-structure/businesses', {
          headers: scopeHeaders,
        }),
      ]);

      if (repRes.ok) {
        const rj = await repRes.json();
        setTransactions(Array.isArray(rj.transactions) ? rj.transactions : []);
        setAccounts(Array.isArray(rj.accounts) ? rj.accounts : []);
      }

      if (bizRes.ok) {
        const bj = await bizRes.json();
        if (bj?.data?.businesses && Array.isArray(bj.data.businesses)) {
          setBusinesses(bj.data.businesses);
        }
      }
    } catch {
      // ignore transient network issue
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function applyQuickDate(preset: 'ALL' | 'TODAY' | '7D' | 'THIS_MONTH' | 'LAST_MONTH') {
    const today = new Date();
    const toIso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;

    if (preset === 'ALL') {
      setDateFrom('');
      setDateTo('');
      return;
    }
    if (preset === 'TODAY') {
      const s = toIso(today);
      setDateFrom(s);
      setDateTo(s);
      return;
    }
    if (preset === '7D') {
      const start = new Date(today);
      start.setDate(today.getDate() - 6);
      setDateFrom(toIso(start));
      setDateTo(toIso(today));
      return;
    }
    if (preset === 'THIS_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      setDateFrom(toIso(start));
      setDateTo(toIso(today));
      return;
    }
    if (preset === 'LAST_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      setDateFrom(toIso(start));
      setDateTo(toIso(end));
    }
  }

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((trx) => {
      if (accountFilter !== 'ALL' && trx.accountId !== accountFilter) return false;
      if (businessFilter !== 'ALL' && trx.businessUnitId !== businessFilter) return false;
      if (directionFilter !== 'ALL' && trx.direction !== directionFilter) return false;
      if (sourceFilter !== 'ALL') {
        if (sourceFilter === 'OPENING_OR_ADJ') {
          if (trx.sourceType !== 'OPENING_BALANCE' && trx.sourceType !== 'ADJUSTMENT') {
            return false;
          }
        } else if (trx.sourceType !== sourceFilter) {
          return false;
        }
      }
      if (dateFrom && trx.transactionDate < dateFrom) return false;
      if (dateTo && trx.transactionDate > dateTo) return false;
      if (!q) return true;
      return (
        trx.transactionCode.toLowerCase().includes(q) ||
        trx.referenceCode.toLowerCase().includes(q) ||
        trx.accountCode.toLowerCase().includes(q) ||
        trx.accountName.toLowerCase().includes(q) ||
        trx.sourceLabel.toLowerCase().includes(q) ||
        trx.category.toLowerCase().includes(q) ||
        trx.counterparty.toLowerCase().includes(q) ||
        trx.description.toLowerCase().includes(q) ||
        (trx.isInternalMutation && 'mutasi akun'.includes(q))
      );
    });
  }, [
    transactions,
    accountFilter,
    businessFilter,
    directionFilter,
    sourceFilter,
    dateFrom,
    dateTo,
    searchQuery,
  ]);

  const summary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    let inCount = 0;
    let outCount = 0;
    let mutationIn = 0;
    let mutationOut = 0;

    for (const trx of filteredTransactions) {
      if (trx.direction === 'IN') {
        totalIn += Number(trx.amount || 0);
        inCount += 1;
        if (trx.isInternalMutation) mutationIn += Number(trx.amount || 0);
      } else {
        totalOut += Number(trx.amount || 0);
        outCount += 1;
        if (trx.isInternalMutation) mutationOut += Number(trx.amount || 0);
      }
    }

    const selectedAccount =
      accountFilter !== 'ALL' ? accounts.find((a) => a.id === accountFilter) || null : null;
    const totalCurrentBalance = selectedAccount
      ? Number(selectedAccount.currentBalance || 0)
      : accounts.reduce((sum, a) => sum + Number(a.currentBalance || 0), 0);

    return {
      totalIn,
      totalOut,
      netFlow: totalIn - totalOut,
      inCount,
      outCount,
      mutationIn,
      mutationOut,
      totalCurrentBalance,
      selectedAccount,
    };
  }, [filteredTransactions, accountFilter, accounts]);

  const perAccountRows = useMemo(() => {
    const visibleAccounts =
      accountFilter !== 'ALL' ? accounts.filter((a) => a.id === accountFilter) : accounts;

    return visibleAccounts.map((acc) => {
      const rows = filteredTransactions.filter((t) => t.accountId === acc.id);
      const totalIn = rows
        .filter((r) => r.direction === 'IN')
        .reduce((sum, r) => sum + Number(r.amount || 0), 0);
      const totalOut = rows
        .filter((r) => r.direction === 'OUT')
        .reduce((sum, r) => sum + Number(r.amount || 0), 0);
      const mutasiCount = rows.filter((r) => r.isInternalMutation).length;
      return {
        account: acc,
        txCount: rows.length,
        mutasiCount,
        totalIn,
        totalOut,
        netFlow: totalIn - totalOut,
      };
    });
  }, [accounts, accountFilter, filteredTransactions]);

  const visibleTransactions = useMemo(() => {
    if (pageSize <= 0) return filteredTransactions;
    return filteredTransactions.slice(0, pageSize);
  }, [filteredTransactions, pageSize]);

  function handleExportCsv() {
    if (
      (activeTab === 'DETAILS' && filteredTransactions.length === 0) ||
      (activeTab === 'PER_ACCOUNT' && perAccountRows.length === 0)
    ) {
      onToast('Tidak ada data transaksi untuk diekspor ke CSV.', 'error');
      return;
    }

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };

    const lines: string[] = [];
    if (activeTab === 'DETAILS') {
      lines.push(
        [
          'No',
          'Tanggal',
          'Kode Mutasi',
          'Kode Akun',
          'Nama Akun',
          'Unit Bisnis',
          'Sumber',
          'Keterangan Jenis',
          'No Referensi',
          'Kategori',
          'Pihak / Keterangan Sumber',
          'Deskripsi',
          'Masuk (Rp)',
          'Keluar (Rp)',
          'Saldo Akun (Rp)',
        ]
          .map(escapeCsv)
          .join(',')
      );
      filteredTransactions.forEach((trx, idx) => {
        lines.push(
          [
            idx + 1,
            trx.transactionDate,
            trx.transactionCode,
            trx.accountCode,
            trx.accountName,
            trx.businessUnitName,
            trx.sourceLabel,
            trx.isInternalMutation ? 'Mutasi Akun' : trx.direction === 'IN' ? 'Pemasukan' : 'Pengeluaran',
            trx.referenceCode,
            trx.category,
            trx.counterparty,
            trx.description,
            trx.direction === 'IN' ? trx.amount : 0,
            trx.direction === 'OUT' ? trx.amount : 0,
            trx.balanceAfter,
          ]
            .map(escapeCsv)
            .join(',')
        );
      });
    } else {
      lines.push(
        [
          'No',
          'Kode Akun',
          'Nama Akun',
          'Tipe Akun',
          'Jumlah Transaksi',
          'Total Pemasukan (Rp)',
          'Total Pengeluaran (Rp)',
          'Net Mutasi (Rp)',
          'Saldo Saat Ini (Rp)',
        ]
          .map(escapeCsv)
          .join(',')
      );
      perAccountRows.forEach((row, idx) => {
        lines.push(
          [
            idx + 1,
            row.account.code,
            row.account.accountName,
            ACCOUNT_TYPE_LABELS[row.account.accountType],
            row.txCount,
            row.totalIn,
            row.totalOut,
            row.netFlow,
            row.account.currentBalance,
          ]
            .map(escapeCsv)
            .join(',')
        );
      });
    }

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download =
      activeTab === 'DETAILS'
        ? `report-transaksi-${stamp}.csv`
        : `rekap-transaksi-per-akun-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast('File CSV report transaksi berhasil diunduh.');
  }

  function handleExportPdf() {
    if (
      (activeTab === 'DETAILS' && filteredTransactions.length === 0) ||
      (activeTab === 'PER_ACCOUNT' && perAccountRows.length === 0)
    ) {
      onToast('Tidak ada data transaksi untuk diekspor ke PDF.', 'error');
      return;
    }

    setExportingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const stamp = new Date().toISOString().slice(0, 10);
      const periodText =
        dateFrom && dateTo
          ? `${dateFrom} s/d ${dateTo}`
          : dateFrom
          ? `Mulai ${dateFrom}`
          : dateTo
          ? `Sampai ${dateTo}`
          : 'Semua Periode';
      const accountText = summary.selectedAccount
        ? `${summary.selectedAccount.code} — ${summary.selectedAccount.accountName}`
        : 'Semua Akun Kas & Bank';

      // Title & Header Info
      doc.setFontSize(15);
      doc.setTextColor(15, 23, 42);
      doc.text(
        activeTab === 'DETAILS'
          ? 'LAPORAN REPORT TRANSAKSI KEUANGAN'
          : 'REKAPITULASI TRANSAKSI PER AKUN KAS & BANK',
        14,
        15
      );

      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(`Periode: ${periodText}   |   Akun: ${accountText}`, 14, 21);
      doc.text(`Dicetak: ${stamp}`, pageWidth - 14, 21, { align: 'right' });

      // Summary Box
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(14, 25, pageWidth - 28, 16, 2, 2, 'FD');

      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('TOTAL PEMASUKAN (MASUK)', 18, 30);
      doc.text('TOTAL PENGELUARAN (KELUAR)', 88, 30);
      doc.text('ARUS BERSIH (NET)', 158, 30);
      doc.text(
        summary.selectedAccount ? 'SALDO AKUN TERPILIH' : 'TOTAL SALDO AKUN',
        228,
        30
      );

      doc.setFontSize(10);
      doc.setTextColor(4, 120, 87);
      doc.text(formatIdr(summary.totalIn), 18, 37);

      doc.setTextColor(190, 18, 60);
      doc.text(formatIdr(summary.totalOut), 88, 37);

      doc.setTextColor(13, 92, 122);
      doc.text(formatSignedIdr(summary.netFlow), 158, 37);

      doc.setTextColor(15, 23, 42);
      doc.text(formatIdr(summary.totalCurrentBalance), 228, 37);

      if (activeTab === 'DETAILS') {
        autoTable(doc, {
          startY: 46,
          head: [
            [
              'No',
              'Tanggal',
              'Kode Mutasi',
              'Akun Kas & Bank',
              'Sumber / Keterangan',
              'No. Dokumen',
              'Deskripsi',
              'Masuk (+)',
              'Keluar (-)',
              'Saldo',
            ],
          ],
          body: filteredTransactions.map((trx, idx) => [
            String(idx + 1),
            trx.transactionDate,
            trx.transactionCode,
            `${trx.accountCode} - ${trx.accountName}`,
            trx.isInternalMutation ? `${trx.sourceLabel}\n(Mutasi Akun)` : trx.sourceLabel,
            trx.referenceCode || '-',
            trx.counterparty && trx.counterparty !== '-'
              ? `${trx.description}\n(${trx.counterparty})`
              : trx.description,
            trx.direction === 'IN' ? formatIdr(trx.amount) : '-',
            trx.direction === 'OUT' ? formatIdr(trx.amount) : '-',
            formatIdr(trx.balanceAfter),
          ]),
          styles: {
            fontSize: 7.5,
            cellPadding: 2.2,
            textColor: [30, 41, 59],
            valign: 'top',
          },
          headStyles: {
            fillColor: [13, 92, 122],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 8,
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252],
          },
          columnStyles: {
            0: { cellWidth: 9, halign: 'center' },
            1: { cellWidth: 20 },
            2: { cellWidth: 27 },
            3: { cellWidth: 38 },
            4: { cellWidth: 30 },
            5: { cellWidth: 26 },
            6: { cellWidth: 50 },
            7: { cellWidth: 23, halign: 'right' },
            8: { cellWidth: 23, halign: 'right' },
            9: { cellWidth: 23, halign: 'right' },
          },
        });
      } else {
        autoTable(doc, {
          startY: 46,
          head: [
            [
              'No',
              'Kode Akun',
              'Nama Akun Kas & Bank',
              'Tipe Akun',
              'Jml Transaksi',
              'Total Pemasukan (+)',
              'Total Pengeluaran (-)',
              'Mutasi Bersih',
              'Saldo Saat Ini',
            ],
          ],
          body: perAccountRows.map((row, idx) => [
            String(idx + 1),
            row.account.code,
            row.account.accountName,
            ACCOUNT_TYPE_LABELS[row.account.accountType],
            String(row.txCount),
            formatIdr(row.totalIn),
            formatIdr(row.totalOut),
            formatSignedIdr(row.netFlow),
            formatIdr(row.account.currentBalance),
          ]),
          styles: {
            fontSize: 8,
            cellPadding: 2.5,
            textColor: [30, 41, 59],
          },
          headStyles: {
            fillColor: [13, 92, 122],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
          },
          alternateRowStyles: {
            fillColor: [248, 250, 252],
          },
          columnStyles: {
            0: { cellWidth: 10, halign: 'center' },
            4: { halign: 'center' },
            5: { halign: 'right' },
            6: { halign: 'right' },
            7: { halign: 'right' },
            8: { halign: 'right' },
          },
        });
      }

      doc.save(
        activeTab === 'DETAILS'
          ? `report-transaksi-${stamp}.pdf`
          : `rekap-transaksi-per-akun-${stamp}.pdf`
      );
      onToast('File PDF report transaksi berhasil diunduh.');
    } catch {
      onToast('Gagal membuat dokumen PDF report transaksi.', 'error');
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
              <Calendar className="w-4 h-4 text-slate-400" />
              <span>Periode</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                <span className="text-[11px] text-slate-400">Dari</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono-tabular"
                />
              </div>
              <span className="text-slate-400">-</span>
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                <span className="text-[11px] text-slate-400">Sampai</span>
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono-tabular"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'ALL', label: 'Semua' },
              { key: 'TODAY', label: 'Hari Ini' },
              { key: '7D', label: '7 Hari' },
              { key: 'THIS_MONTH', label: 'Bulan Ini' },
              { key: 'LAST_MONTH', label: 'Bulan Lalu' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  applyQuickDate(
                    item.key as 'ALL' | 'TODAY' | '7D' | 'THIS_MONTH' | 'LAST_MONTH'
                  )
                }
                className="px-2.5 h-[32px] text-[11px] font-medium text-slate-600 hover:text-[#0D5C7A] bg-slate-50 hover:bg-sky-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-100" />

        <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari kode mutasi (TRX...), dokumen (RCP/EXP/BYR/TRF...), pihak, atau keterangan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              className="w-full sm:w-52"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
            >
              <option value="ALL">Semua Akun Kas &amp; Bank</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} — {acc.accountName}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              className="w-full sm:w-44"
              value={businessFilter}
              onChange={(e) => setBusinessFilter(e.target.value)}
            >
              <option value="ALL">Semua Unit Bisnis (Order By)</option>
              {businesses.map((b) => (
                <option key={b.businessId} value={b.businessId}>
                  {b.businessCode} — {b.businessName}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              className="w-full sm:w-40"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as 'ALL' | 'IN' | 'OUT')}
            >
              <option value="ALL">Semua Arus Dana</option>
              <option value="IN">Pemasukan (Masuk)</option>
              <option value="OUT">Pengeluaran (Keluar)</option>
            </SelectInput>

            <SelectInput
              className="w-full sm:w-48"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="ALL">Semua Sumber Transaksi</option>
              <option value="RECEIPT">Penerimaan (RCP)</option>
              <option value="EXPENSE">Pengeluaran (EXP / Admin)</option>
              <option value="PAYABLE_PAYMENT">Pembayaran Utang (BYR)</option>
              <option value="TRANSFER_IN">Mutasi Akun (Masuk)</option>
              <option value="TRANSFER_OUT">Mutasi Akun (Keluar)</option>
              <option value="OPENING_OR_ADJ">Saldo Awal &amp; Penyesuaian</option>
            </SelectInput>
          </div>
        </div>
      </div>

      {/* Ringkasan Rekapitulasi (4 Kolom) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
          <span className="text-xs text-slate-500 block">Total Pemasukan (Masuk)</span>
          <p className="text-lg font-bold font-mono-tabular text-emerald-700 mt-1">
            {formatIdr(summary.totalIn)}
          </p>
          <span className="text-[11px] text-slate-500 mt-1 block font-mono-tabular">
            {summary.inCount} transaksi masuk
            {summary.mutationIn > 0 ? ` · Mutasi Akun: ${formatIdr(summary.mutationIn)}` : ''}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
          <span className="text-xs text-slate-500 block">Total Pengeluaran (Keluar)</span>
          <p className="text-lg font-bold font-mono-tabular text-rose-700 mt-1">
            {formatIdr(summary.totalOut)}
          </p>
          <span className="text-[11px] text-slate-500 mt-1 block font-mono-tabular">
            {summary.outCount} transaksi keluar
            {summary.mutationOut > 0 ? ` · Mutasi Akun: ${formatIdr(summary.mutationOut)}` : ''}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
          <span className="text-xs text-slate-500 block">Arus Kas Bersih (Selisih)</span>
          <p
            className={`text-lg font-bold font-mono-tabular mt-1 ${
              summary.netFlow >= 0 ? 'text-[#0D5C7A]' : 'text-rose-700'
            }`}
          >
            {formatSignedIdr(summary.netFlow)}
          </p>
          <span className="text-[11px] text-slate-500 mt-1 block font-mono-tabular">
            Dari {filteredTransactions.length} total baris mutasi
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
          <span className="text-xs text-slate-500 block">
            {summary.selectedAccount ? 'Saldo Akun Terpilih' : 'Total Saldo Seluruh Akun'}
          </span>
          <p className="text-lg font-bold font-mono-tabular text-slate-900 mt-1">
            {formatIdr(summary.totalCurrentBalance)}
          </p>
          <span className="text-[11px] text-slate-500 mt-1 block truncate">
            {summary.selectedAccount
              ? `${summary.selectedAccount.code} — ${summary.selectedAccount.accountName}`
              : `${accounts.length} akun Kas & Bank terdaftar`}
          </span>
        </div>
      </div>

      {/* Toolbar Tab + Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('DETAILS')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'DETAILS'
                ? 'bg-white text-[#0D5C7A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rincian Transaksi ({filteredTransactions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PER_ACCOUNT')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'PER_ACCOUNT'
                ? 'bg-white text-[#0D5C7A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ringkasan Per Akun ({perAccountRows.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'DETAILS' && (
            <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[36px]">
              <span className="text-xs text-slate-500">Tampilkan</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={0}>Semua</option>
              </select>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<FileSpreadsheet className="w-3.5 h-3.5" />}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={exportingPdf}
            leftIcon={<Download className="w-3.5 h-3.5" />}
            onClick={handleExportPdf}
          >
            Export PDF
          </Button>
        </div>
      </div>

      {/* Tab 1: Tabel Rincian Semua Transaksi */}
      {activeTab === 'DETAILS' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 w-12">No</th>
                  <th className="px-4 py-3">Tanggal &amp; Mutasi</th>
                  <th className="px-4 py-3">Akun Kas &amp; Bank</th>
                  <th className="px-4 py-3">Sumber &amp; Dokumen</th>
                  <th className="px-4 py-3">Keterangan &amp; Pihak</th>
                  <th className="px-4 py-3 text-right">Masuk (+)</th>
                  <th className="px-4 py-3 text-right">Keluar (-)</th>
                  <th className="px-4 py-3 text-right">Saldo Akun</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Memuat laporan transaksi keuangan...
                    </td>
                  </tr>
                ) : visibleTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      {transactions.length === 0
                        ? 'Belum ada riwayat transaksi keuangan pada periode atau akun ini.'
                        : 'Tidak ada transaksi yang cocok dengan filter laporan saat ini.'}
                    </td>
                  </tr>
                ) : (
                  visibleTransactions.map((trx, idx) => (
                    <tr key={trx.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailModal(trx)}
                          className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline cursor-pointer"
                        >
                          {trx.transactionCode}
                        </button>
                        <span className="block text-[11px] font-mono-tabular text-slate-400">
                          {trx.transactionDate}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-900 block">
                          <span className="font-mono-tabular text-[#0D5C7A]">
                            {trx.accountCode}
                          </span>{' '}
                          — {trx.accountName}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {ACCOUNT_TYPE_LABELS[trx.accountType] || trx.accountType} ·{' '}
                          {trx.businessUnitName}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-semibold block ${
                            trx.isInternalMutation
                              ? 'text-[#0D5C7A]'
                              : trx.direction === 'IN'
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {trx.isInternalMutation ? 'Mutasi Akun' : trx.sourceLabel}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono-tabular block">
                          {trx.isInternalMutation
                            ? `${trx.direction === 'IN' ? 'Transfer Masuk' : 'Transfer Keluar'} · ${
                                trx.referenceCode
                              }`
                            : trx.referenceCode || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-[300px]">
                        <span className="font-medium text-slate-800 block truncate" title={trx.description}>
                          {trx.description}
                        </span>
                        <span className="text-[11px] text-slate-500 block truncate">
                          {trx.category}
                          {trx.counterparty && trx.counterparty !== '-'
                            ? ` · ${trx.counterparty}`
                            : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-emerald-700 whitespace-nowrap">
                        {trx.direction === 'IN' ? formatIdr(trx.amount) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-rose-700 whitespace-nowrap">
                        {trx.direction === 'OUT' ? formatIdr(trx.amount) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatIdr(trx.balanceAfter)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailModal(trx)}
                          className="px-2 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="Lihat Detail Transaksi"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Menampilkan{' '}
              <strong className="text-slate-800">
                {visibleTransactions.length === 0 ? 0 : 1} – {visibleTransactions.length}
              </strong>{' '}
              dari <strong className="text-slate-800">{filteredTransactions.length}</strong>{' '}
              transaksi
            </span>
            <span className="font-mono-tabular">
              Total Masuk: <strong className="text-emerald-700">{formatIdr(summary.totalIn)}</strong>{' '}
              · Total Keluar:{' '}
              <strong className="text-rose-700">{formatIdr(summary.totalOut)}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Tab 2: Ringkasan Per Akun */}
      {activeTab === 'PER_ACCOUNT' && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 w-12">No</th>
                  <th className="px-4 py-3">Kode &amp; Nama Akun</th>
                  <th className="px-4 py-3">Tipe Akun</th>
                  <th className="px-4 py-3 text-center">Jml Transaksi</th>
                  <th className="px-4 py-3 text-right">Total Pemasukan (+)</th>
                  <th className="px-4 py-3 text-right">Total Pengeluaran (-)</th>
                  <th className="px-4 py-3 text-right">Mutasi Bersih</th>
                  <th className="px-4 py-3 text-right">Saldo Saat Ini</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Memuat rekapitulasi per akun...
                    </td>
                  </tr>
                ) : perAccountRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Belum ada akun Kas &amp; Bank terdaftar.
                    </td>
                  </tr>
                ) : (
                  perAccountRows.map((row, idx) => (
                    <tr key={row.account.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-900 block">
                          <span className="font-mono-tabular text-[#0D5C7A]">
                            {row.account.code}
                          </span>{' '}
                          — {row.account.accountName}
                        </span>
                        {row.account.bankName && (
                          <span className="text-[11px] text-slate-500">
                            {row.account.bankName}
                            {row.account.accountNumber && row.account.accountNumber !== '-'
                              ? ` · ${row.account.accountNumber}`
                              : ''}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {ACCOUNT_TYPE_LABELS[row.account.accountType] || row.account.accountType}
                      </td>
                      <td className="px-4 py-3 text-center font-mono-tabular">
                        <span className="font-semibold text-slate-900">{row.txCount}</span>
                        {row.mutasiCount > 0 && (
                          <span className="block text-[11px] text-[#0D5C7A]">
                            {row.mutasiCount} Mutasi Akun
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-emerald-700 whitespace-nowrap">
                        {formatIdr(row.totalIn)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-rose-700 whitespace-nowrap">
                        {formatIdr(row.totalOut)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono-tabular font-bold whitespace-nowrap ${
                          row.netFlow >= 0 ? 'text-[#0D5C7A]' : 'text-rose-700'
                        }`}
                      >
                        {formatSignedIdr(row.netFlow)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                        {formatIdr(row.account.currentBalance)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setAccountFilter(row.account.id);
                            setActiveTab('DETAILS');
                          }}
                          className="px-2.5 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Lihat Mutasi
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Detail Transaksi */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Detail Transaksi — ${detailModal.transactionCode}` : 'Detail Transaksi'}
        subtitle={
          detailModal
            ? `${detailModal.accountCode} — ${detailModal.accountName} · Tanggal ${detailModal.transactionDate}`
            : undefined
        }
        maxWidth="max-w-lg"
        footer={
          <Button type="button" variant="outline" onClick={() => setDetailModal(null)}>
            Tutup
          </Button>
        }
      >
        {detailModal && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <p className="text-slate-500">Jenis Transaksi</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {detailModal.isInternalMutation
                    ? `Mutasi Akun (${
                        detailModal.direction === 'IN' ? 'Transfer Masuk' : 'Transfer Keluar'
                      })`
                    : detailModal.sourceLabel}
                </p>
              </div>
              <StatusBadge
                label={detailModal.direction === 'IN' ? 'Pemasukan (Masuk)' : 'Pengeluaran (Keluar)'}
                tone={detailModal.direction === 'IN' ? 'success' : 'danger'}
              />
            </div>

            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="flex items-center justify-between px-4 py-2.5">
                <span className="text-slate-500">Nominal Mutasi</span>
                <strong
                  className={`font-mono-tabular text-sm ${
                    detailModal.direction === 'IN' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {detailModal.direction === 'IN' ? '+' : '-'}
                  {formatIdr(detailModal.amount)}
                </strong>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50">
                <span className="font-medium text-slate-600">Saldo Akun Setelah Transaksi</span>
                <strong className="font-mono-tabular text-slate-900">
                  {formatIdr(detailModal.balanceAfter)}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-slate-500 block">No. Dokumen Referensi</span>
                <span className="font-mono-tabular font-semibold text-[#0D5C7A]">
                  {detailModal.referenceCode || '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Unit Bisnis (Order By)</span>
                <span className="font-medium text-slate-900">{detailModal.businessUnitName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Kategori</span>
                <span className="font-medium text-slate-900">{detailModal.category}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Pihak / Akun Terkait</span>
                <span className="font-medium text-slate-900">{detailModal.counterparty}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Dicatat Oleh</span>
                <span className="font-medium text-slate-900">{detailModal.createdBy}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Metode</span>
                <span className="font-medium text-slate-900">{detailModal.paymentMethod}</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[11px] text-slate-500 block mb-1">Keterangan Lengkap</span>
              <p className="text-slate-800">{detailModal.description}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
