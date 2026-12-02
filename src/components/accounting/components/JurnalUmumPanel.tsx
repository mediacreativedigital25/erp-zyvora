import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';
import type { ChartAccountRecord } from './DaftarAkunPanel';
import { JurnalUmumCreatePage } from './JurnalUmumCreatePage';

export type JournalSourceType =
  | 'MANUAL'
  | 'RECEIPT'
  | 'EXPENSE'
  | 'PAYABLE'
  | 'PAYABLE_PAYMENT'
  | 'TRANSFER'
  | 'INVOICE'
  | 'DEPRECIATION'
  | 'CLOSING';

export type JournalStatus = 'POSTED' | 'VOID';

export interface JournalLineRecord {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  description: string;
  debit: number;
  credit: number;
}

export interface JournalEntryRecord {
  id: string;
  tenantId: string;
  businessId: string;
  businessUnitId?: string;
  businessUnitName?: string;
  code: string;
  journalDate: string;
  sourceType: JournalSourceType;
  sourceId?: string;
  referenceCode: string;
  description: string;
  totalDebit: number;
  totalCredit: number;
  lines: JournalLineRecord[];
  status: JournalStatus;
  voidReason?: string;
  voidedAt?: string | null;
  voidedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface JurnalUmumPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  isCreating?: boolean;
  onCreateModeChange?: (creating: boolean) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const SOURCE_LABELS: Record<JournalSourceType, string> = {
  MANUAL: 'Jurnal Manual',
  RECEIPT: 'Penerimaan (Keuangan)',
  EXPENSE: 'Pengeluaran (Keuangan)',
  PAYABLE: 'Pencatatan Utang',
  PAYABLE_PAYMENT: 'Pembayaran Utang',
  TRANSFER: 'Mutasi Akun (Transfer)',
  INVOICE: 'Faktur Penjualan',
  DEPRECIATION: 'Penyusutan Aset',
  CLOSING: 'Tutup Buku',
};

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function JurnalUmumPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  isCreating = false,
  onCreateModeChange,
  onToast,
}: JurnalUmumPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'acc-jurnal-umum'
  );

  const [journals, setJournals] = useState<JournalEntryRecord[]>([]);
  const [accounts, setAccounts] = useState<ChartAccountRecord[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | JournalSourceType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | JournalStatus>('ALL');
  const [pageSize, setPageSize] = useState(25);

  // Modals
  const [detailModal, setDetailModal] = useState<JournalEntryRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<JournalEntryRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [jRes, bizRes] = await Promise.all([
        fetch(
          `/api/accounting/journals?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch('/api/organization-structure/businesses', { headers: scopeHeaders }),
      ]);

      if (jRes.ok) {
        const jj = await jRes.json();
        setJournals(Array.isArray(jj.journals) ? jj.journals : []);
        setAccounts(Array.isArray(jj.accounts) ? jj.accounts : []);
      }

      if (bizRes.ok) {
        const bj = await bizRes.json();
        if (bj?.data?.businesses && Array.isArray(bj.data.businesses)) {
          setBusinesses(bj.data.businesses);
        }
      }
    } catch {
      // ignore transient error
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
      setDateFrom(toIso(new Date(today.getFullYear(), today.getMonth(), 1)));
      setDateTo(toIso(today));
      return;
    }
    if (preset === 'LAST_MONTH') {
      setDateFrom(toIso(new Date(today.getFullYear(), today.getMonth() - 1, 1)));
      setDateTo(toIso(new Date(today.getFullYear(), today.getMonth(), 0)));
    }
  }

  const filteredJournals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journals.filter((j) => {
      if (sourceFilter !== 'ALL' && j.sourceType !== sourceFilter) return false;
      if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
      if (dateFrom && j.journalDate < dateFrom) return false;
      if (dateTo && j.journalDate > dateTo) return false;
      if (!q) return true;
      const lineMatch = (j.lines || []).some(
        (l) =>
          l.accountCode.toLowerCase().includes(q) ||
          l.accountName.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q)
      );
      return (
        j.code.toLowerCase().includes(q) ||
        j.referenceCode.toLowerCase().includes(q) ||
        j.description.toLowerCase().includes(q) ||
        (SOURCE_LABELS[j.sourceType] || '').toLowerCase().includes(q) ||
        lineMatch
      );
    });
  }, [journals, sourceFilter, statusFilter, dateFrom, dateTo, searchQuery]);


  async function handleSyncFinance() {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/accounting/journals/sync-finance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal melakukan sinkronisasi jurnal.', 'error');
        return;
      }

      const synced = Number(data.syncedCount || 0);
      const upgraded = Number(data.upgradedCount || 0);
      const voided = Number(data.voidedCount || 0);
      if (synced === 0 && upgraded === 0 && voided === 0) {
        onToast('Semua transaksi Penjualan & Keuangan sudah tersinkron otomatis secara real-time.');
      } else {
        const parts: string[] = [];
        if (synced > 0) parts.push(`${synced} jurnal baru dibuat`);
        if (upgraded > 0) parts.push(`${upgraded} jurnal faktur dipisahkan PPN`);
        if (voided > 0) parts.push(`${voided} jurnal disesuaikan void`);
        onToast(`Sinkronisasi selesai: ${parts.join(', ')}.`);
      }
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyinkronkan jurnal.', 'error');
    } finally {
      setSyncing(false);
    }
  }

  async function handleConfirmVoid() {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/accounting/journals/${voidTarget.id}/void`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ voidReason: voidReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal membatalkan jurnal umum.', 'error');
        return;
      }
      onToast(`Jurnal ${voidTarget.code} berhasil dibatalkan dan saldo akun diperbarui.`);
      setVoidTarget(null);
      setVoidReason('');
      if (detailModal && detailModal.id === voidTarget.id && data.journal) {
        setDetailModal(data.journal);
      }
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat membatalkan jurnal.', 'error');
    } finally {
      setVoiding(false);
    }
  }

  function handleExportCsv() {
    if (filteredJournals.length === 0) {
      onToast('Tidak ada data jurnal untuk diekspor ke CSV.', 'error');
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines: string[] = [
      [
        'No Jurnal',
        'Tanggal',
        'Sumber',
        'Referensi',
        'Kode Akun',
        'Nama Akun',
        'Keterangan',
        'Debit (Rp)',
        'Kredit (Rp)',
        'Status',
      ]
        .map(esc)
        .join(','),
    ];

    filteredJournals.forEach((j) => {
      (j.lines || []).forEach((l) => {
        lines.push(
          [
            j.code,
            j.journalDate,
            SOURCE_LABELS[j.sourceType] || j.sourceType,
            j.referenceCode,
            l.accountCode,
            l.accountName,
            l.description || j.description,
            l.debit,
            l.credit,
            j.status === 'VOID' ? 'Dibatalkan' : 'Posted',
          ]
            .map(esc)
            .join(',')
        );
      });
    });

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jurnal-umum-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast('Jurnal Umum (CSV) berhasil diunduh.');
  }

  function handleExportPdf() {
    if (filteredJournals.length === 0) {
      onToast('Tidak ada data jurnal untuk diekspor ke PDF.', 'error');
      return;
    }

    const totalDebit = filteredJournals.reduce((acc, j) => acc + (j.totalDebit || 0), 0);
    const totalCredit = filteredJournals.reduce((acc, j) => acc + (j.totalCredit || 0), 0);

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const stamp = new Date().toISOString().slice(0, 10);

    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text('JURNAL UMUM (GENERAL JOURNAL)', 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Total Jurnal: ${filteredJournals.length}   |   Total Debit: ${formatIdr(
        totalDebit
      )}   |   Total Kredit: ${formatIdr(totalCredit)}   |   Dicetak: ${stamp}`,
      14,
      21
    );

    const rows: string[][] = [];
    filteredJournals.forEach((j) => {
      (j.lines || []).forEach((l, lineIdx) => {
        rows.push([
          lineIdx === 0 ? j.code : '',
          lineIdx === 0 ? j.journalDate : '',
          lineIdx === 0 ? SOURCE_LABELS[j.sourceType] || j.sourceType : '',
          `${l.accountCode} - ${l.accountName}`,
          l.description || j.description,
          l.debit > 0 ? formatIdr(l.debit) : '-',
          l.credit > 0 ? formatIdr(l.credit) : '-',
          lineIdx === 0 ? (j.status === 'VOID' ? 'Dibatalkan' : 'Posted') : '',
        ]);
      });
    });

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'No. Jurnal',
          'Tanggal',
          'Sumber',
          'Akun Akuntansi',
          'Keterangan',
          'Debit',
          'Kredit',
          'Status',
        ],
      ],
      body: rows,
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
      headStyles: { fillColor: [13, 92, 122], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        5: { halign: 'right' },
        6: { halign: 'right' },
      },
    });

    doc.save(`jurnal-umum-${stamp}.pdf`);
    onToast('Jurnal Umum (PDF) berhasil diunduh.');
  }

  if (isCreating) {
    return (
      <JurnalUmumCreatePage
        tenantId={tenantId}
        businessId={businessId}
        accounts={accounts}
        businesses={businesses}
        onCancel={() => onCreateModeChange?.(false)}
        onCreated={async (message) => {
          onToast(message, 'success');
          onCreateModeChange?.(false);
          await loadData();
        }}
        onError={(message) => onToast(message, 'error')}
      />
    );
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

        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari no jurnal (JRN...), referensi (RCP/EXP/INV/TRF...), kode akun, atau deskripsi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              className="w-full sm:w-48"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'ALL' | JournalSourceType)}
            >
              <option value="ALL">Semua Sumber Jurnal</option>
              <option value="MANUAL">Jurnal Manual</option>
              <option value="INVOICE">Faktur Penjualan</option>
              <option value="RECEIPT">Penerimaan (Keuangan)</option>
              <option value="EXPENSE">Pengeluaran (Keuangan)</option>
              <option value="PAYABLE">Pencatatan Utang</option>
              <option value="PAYABLE_PAYMENT">Pembayaran Utang</option>
              <option value="TRANSFER">Mutasi Akun (Transfer)</option>
            </SelectInput>

            <SelectInput
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | JournalStatus)}
            >
              <option value="ALL">Semua Status</option>
              <option value="POSTED">Posted</option>
              <option value="VOID">Dibatalkan</option>
            </SelectInput>

            <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[38px]">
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
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => onCreateModeChange?.(true)}
          >
            Buat Jurnal Umum
          </Button>
        )}
        {canUpdate && (
          <Button
            type="button"
            variant="outline"
            loading={syncing}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />}
            onClick={handleSyncFinance}
          >
            Sinkronisasi Keuangan &amp; Faktur
          </Button>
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
          variant="outline"
          size="sm"
          leftIcon={<Download className="w-3.5 h-3.5" />}
          onClick={handleExportPdf}
        >
          Export PDF
        </Button>
      </div>

      {/* Tabel Daftar Jurnal Umum */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">No. Jurnal &amp; Tanggal</th>
                <th className="px-4 py-3">Sumber &amp; Referensi</th>
                <th className="px-4 py-3">Keterangan &amp; Rincian Akun</th>
                <th className="px-4 py-3 text-right">Total Debit</th>
                <th className="px-4 py-3 text-right">Total Kredit</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar jurnal umum...
                  </td>
                </tr>
              ) : filteredJournals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    {journals.length === 0
                      ? 'Belum ada entri Jurnal Umum. Klik Buat Jurnal Umum untuk input manual atau klik Sinkronisasi Keuangan & Faktur untuk menarik jurnal otomatis.'
                      : 'Tidak ada data jurnal umum yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                (pageSize > 0 ? filteredJournals.slice(0, pageSize) : filteredJournals).map(
                  (j, idx) => (
                    <tr key={j.id} className="hover:bg-slate-50/80 transition-colors align-top">
                      <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailModal(j)}
                          className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline cursor-pointer"
                        >
                          {j.code}
                        </button>
                        <span className="block text-[11px] font-mono-tabular text-slate-400">
                          {j.journalDate}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-medium text-slate-900 block">
                          {SOURCE_LABELS[j.sourceType] || j.sourceType}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono-tabular">
                          Ref: {j.referenceCode || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-[380px]">
                        <span className="font-medium text-slate-900 block">{j.description}</span>
                        <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-500">
                          {(j.lines || []).slice(0, 3).map((l) => (
                            <div key={l.id} className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                <span className="font-mono-tabular text-[#0D5C7A]">
                                  {l.accountCode}
                                </span>{' '}
                                {l.accountName}
                              </span>
                              <span className="font-mono-tabular shrink-0 text-slate-700">
                                {l.debit > 0
                                  ? `D ${formatIdr(l.debit)}`
                                  : `K ${formatIdr(l.credit)}`}
                              </span>
                            </div>
                          ))}
                          {(j.lines || []).length > 3 && (
                            <span className="text-[11px] text-slate-400 block">
                              +{(j.lines || []).length - 3} baris akun lainnya
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-bold text-emerald-700 whitespace-nowrap">
                        {formatIdr(j.totalDebit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-bold text-[#0D5C7A] whitespace-nowrap">
                        {formatIdr(j.totalCredit)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          label={j.status === 'VOID' ? 'Dibatalkan' : 'Posted'}
                          tone={j.status === 'VOID' ? 'danger' : 'success'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailModal(j)}
                            className="px-2 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Lihat Detail Jurnal"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Detail
                          </button>
                          {canDelete && j.status === 'POSTED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidReason('');
                                setVoidTarget(j);
                              }}
                              className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md transition-colors cursor-pointer"
                              title="Batalkan Jurnal"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                )
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-white text-xs text-slate-500">
          Menampilkan{' '}
          <strong className="text-slate-800">
            {filteredJournals.length === 0 ? 0 : 1} –{' '}
            {pageSize > 0 ? Math.min(pageSize, filteredJournals.length) : filteredJournals.length}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredJournals.length}</strong> dokumen jurnal
          umum
        </div>
      </div>

      {/* Modal Detail Jurnal */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Detail Jurnal Umum — ${detailModal.code}` : 'Detail Jurnal'}
        subtitle={
          detailModal
            ? `${SOURCE_LABELS[detailModal.sourceType] || detailModal.sourceType} · Tanggal ${
                detailModal.journalDate
              }`
            : undefined
        }
        maxWidth="max-w-2xl"
        footer={
          detailModal && (
            <div className="flex items-center justify-between gap-2 w-full">
              <div>
                {canDelete && detailModal.status === 'POSTED' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    leftIcon={<Ban className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setVoidReason('');
                      setVoidTarget(detailModal);
                    }}
                  >
                    Batalkan Jurnal
                  </Button>
                )}
              </div>
              <Button type="button" variant="outline" onClick={() => setDetailModal(null)}>
                Tutup
              </Button>
            </div>
          )
        }
      >
        {detailModal && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <p className="text-slate-500">Deskripsi Jurnal</p>
                <p className="font-semibold text-slate-900 mt-0.5">{detailModal.description}</p>
              </div>
              <StatusBadge
                label={detailModal.status === 'VOID' ? 'Dibatalkan' : 'Posted'}
                tone={detailModal.status === 'VOID' ? 'danger' : 'success'}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="text-slate-500 block">No. Referensi</span>
                <span className="font-mono-tabular font-semibold text-[#0D5C7A]">
                  {detailModal.referenceCode || '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Unit Bisnis</span>
                <span className="font-medium text-slate-900">
                  {detailModal.businessUnitName || 'Unit Bisnis Utama'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Dicatat Oleh</span>
                <span className="font-medium text-slate-900">{detailModal.createdBy}</span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3.5 py-2.5">Akun Akuntansi</th>
                    <th className="px-3.5 py-2.5">Keterangan</th>
                    <th className="px-3.5 py-2.5 text-right">Debit</th>
                    <th className="px-3.5 py-2.5 text-right">Kredit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailModal.lines || []).map((l) => (
                    <tr key={l.id}>
                      <td className="px-3.5 py-2.5">
                        <span className="font-mono-tabular font-semibold text-[#0D5C7A]">
                          {l.accountCode}
                        </span>{' '}
                        <span className="text-slate-900">{l.accountName}</span>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600">{l.description}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono-tabular font-semibold text-emerald-700 whitespace-nowrap">
                        {l.debit > 0 ? formatIdr(l.debit) : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-tabular font-semibold text-[#0D5C7A] whitespace-nowrap">
                        {l.credit > 0 ? formatIdr(l.credit) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 border-t border-slate-200 font-bold">
                  <tr>
                    <td colSpan={2} className="px-3.5 py-2.5 text-slate-700">
                      Total Keseimbangan Jurnal
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-tabular text-emerald-700 whitespace-nowrap">
                      {formatIdr(detailModal.totalDebit)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-tabular text-[#0D5C7A] whitespace-nowrap">
                      {formatIdr(detailModal.totalCredit)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {detailModal.status === 'VOID' && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 space-y-1">
                <p className="font-semibold">Jurnal Dibatalkan</p>
                <p>
                  Alasan: {detailModal.voidReason || 'Tidak ada catatan alasan'} · Oleh:{' '}
                  {detailModal.voidedBy || '-'}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Void */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => !voiding && setVoidTarget(null)}
        title="Batalkan Jurnal Umum"
        subtitle={voidTarget ? `${voidTarget.code} · ${voidTarget.description}` : undefined}
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setVoidTarget(null)}
              disabled={voiding}
            >
              Kembali
            </Button>
            <Button type="button" variant="danger" loading={voiding} onClick={handleConfirmVoid}>
              Ya, Batalkan Jurnal
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
            Membatalkan jurnal ini akan mengeluarkan dampaknya dari perhitungan saldo berjalan pada{' '}
            <strong>Daftar Akun</strong>, <strong>Buku Besar</strong>, dan{' '}
            <strong>Neraca Saldo</strong>.
          </div>
          <FormField label="Alasan Pembatalan (Opsional)">
            <TextInput
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Contoh: Salah pemilihan akun beban atau salah periode"
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
