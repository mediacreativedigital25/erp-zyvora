import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  RefreshCw,
  Unlock,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  CodeBadge,
  DataTable,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  Tabs,
  TextInput,
  TextareaInput,
  type DataColumn,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';
import type { AccountCategory, ChartAccountRecord, NormalBalance } from './DaftarAkunPanel';

type ClosingPeriodType = 'MONTHLY' | 'YEARLY';

interface NominalClosingRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  category: AccountCategory;
  normalBalance: NormalBalance;
  balance: number;
}

interface ClosingPeriodRecord {
  id: string;
  code: string;
  periodType: ClosingPeriodType;
  periodKey: string;
  periodLabel: string;
  closingDate: string;
  totalRevenue: number;
  totalCogs: number;
  totalExpense: number;
  netIncome: number;
  retainedEarningsAccountId: string;
  retainedEarningsAccountCode: string;
  retainedEarningsAccountName: string;
  closingJournalId: string;
  closingJournalCode: string;
  status: 'CLOSED' | 'REOPENED';
  reopenReason?: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

interface TutupBukuPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function TutupBukuPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: TutupBukuPanelProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const { canCreate, canUpdate } = getMenuCrudPermissions(
    permissions,
    userRole,
    'acc-tutup-buku'
  );
  const canExecute = canCreate || canUpdate;
  const canReopen = canUpdate || canCreate;

  const [activeTab, setActiveTab] = useState<'process' | 'history'>('process');
  const [periodType, setPeriodType] = useState<ClosingPeriodType>('MONTHLY');
  const [periodKey, setPeriodKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [closingDate, setClosingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [retainedEarningsAccountId, setRetainedEarningsAccountId] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [nominalAccounts, setNominalAccounts] = useState<NominalClosingRow[]>([]);
  const [equityAccounts, setEquityAccounts] = useState<ChartAccountRecord[]>([]);
  const [history, setHistory] = useState<ClosingPeriodRecord[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalCogs, setTotalCogs] = useState(0);
  const [totalExpense, setTotalExpense] = useState(0);
  const [netIncome, setNetIncome] = useState(0);
  const [journalCountInPeriod, setJournalCountInPeriod] = useState(0);
  const [isTrialBalanceBalanced, setIsTrialBalanceBalanced] = useState(true);
  const [depreciationPosted, setDepreciationPosted] = useState(false);
  const [alreadyClosed, setAlreadyClosed] = useState(false);
  const [activeClosing, setActiveClosing] = useState<ClosingPeriodRecord | null>(null);

  // Confirm modals
  const [executeModalOpen, setExecuteModalOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [reopenTarget, setReopenTarget] = useState<ClosingPeriodRecord | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [reopening, setReopening] = useState(false);

  const handlePeriodTypeChange = (nextType: ClosingPeriodType) => {
    setPeriodType(nextType);
    const now = new Date().toISOString();
    setPeriodKey(nextType === 'MONTHLY' ? now.slice(0, 7) : now.slice(0, 4));
  };

  useEffect(() => {
    if (periodType === 'MONTHLY' && /^\d{4}-\d{2}$/.test(periodKey)) {
      const [y, m] = periodKey.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      setClosingDate(`${periodKey}-${String(lastDay).padStart(2, '0')}`);
    } else if (periodType === 'YEARLY' && /^\d{4}$/.test(periodKey)) {
      setClosingDate(`${periodKey}-12-31`);
    }
  }, [periodType, periodKey]);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/accounting/closing/preview?periodType=${encodeURIComponent(
          periodType
        )}&periodKey=${encodeURIComponent(periodKey)}&tenantId=${encodeURIComponent(
          tenantId
        )}&businessId=${encodeURIComponent(businessId)}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const data = await res.json();
        setNominalAccounts(Array.isArray(data.nominalAccounts) ? data.nominalAccounts : []);
        const eqList: ChartAccountRecord[] = Array.isArray(data.equityAccounts)
          ? data.equityAccounts
          : [];
        setEquityAccounts(eqList);
        if (eqList.length > 0 && !retainedEarningsAccountId) {
          const retained =
            eqList.find((a) => a.code === '3-2101') || eqList[0];
          setRetainedEarningsAccountId(retained.id);
        }
        setHistory(Array.isArray(data.history) ? data.history : []);
        setTotalRevenue(Number(data.totalRevenue || 0));
        setTotalCogs(Number(data.totalCogs || 0));
        setTotalExpense(Number(data.totalExpense || 0));
        setNetIncome(Number(data.netIncome || 0));
        setJournalCountInPeriod(Number(data.journalCountInPeriod || 0));
        setIsTrialBalanceBalanced(Boolean(data.isTrialBalanceBalanced));
        setDepreciationPosted(Boolean(data.depreciationPosted));
        setAlreadyClosed(Boolean(data.alreadyClosed));
        setActiveClosing(data.activeClosing || null);
      }
    } catch {
      onToast('Gagal memuat pratinjau tutup buku.', 'error');
    } finally {
      setLoading(false);
    }
  }, [periodType, periodKey, tenantId, businessId, scopeHeaders, retainedEarningsAccountId, onToast]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  async function handleConfirmExecute() {
    if (executing) return;
    setExecuting(true);
    try {
      const res = await fetch('/api/accounting/closing/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          periodType,
          periodKey,
          closingDate,
          retainedEarningsAccountId,
          notes: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menjalankan proses tutup buku.', 'error');
        return;
      }
      onToast(
        `Tutup buku periode ${periodKey} berhasil diselesaikan (${data.closing?.code}).`
      );
      setExecuteModalOpen(false);
      setNotes('');
      await loadPreview();
    } catch {
      onToast('Terjadi kesalahan jaringan saat melakukan tutup buku.', 'error');
    } finally {
      setExecuting(false);
    }
  }

  async function handleConfirmReopen() {
    if (!reopenTarget || reopening) return;
    setReopening(true);
    try {
      const res = await fetch(`/api/accounting/closing/${reopenTarget.id}/reopen`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ reopenReason: reopenReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal membuka kembali periode tutup buku.', 'error');
        return;
      }
      onToast(`Periode ${reopenTarget.periodKey} berhasil dibuka kembali.`);
      setReopenTarget(null);
      setReopenReason('');
      await loadPreview();
    } catch {
      onToast('Terjadi kesalahan jaringan saat membuka kembali periode.', 'error');
    } finally {
      setReopening(false);
    }
  }

  function handleExportPdf() {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(15);
    doc.text(`LAPORAN IKHTISAR TUTUP BUKU — ${periodKey}`, 14, 16);
    doc.setFontSize(9);
    doc.text(
      `Tipe: ${periodType === 'MONTHLY' ? 'Bulanan' : 'Tahunan'} | Status: ${
        alreadyClosed ? `Ditutup (${activeClosing?.code})` : 'Belum Ditutup'
      }`,
      14,
      22
    );

    autoTable(doc, {
      startY: 28,
      head: [['Kode Akun', 'Nama Akun', 'Kategori', 'Saldo Periode']],
      body: nominalAccounts.map((n) => [
        n.accountCode,
        n.accountName,
        n.category,
        formatIdr(n.balance),
      ]),
      foot: [
        ['TOTAL PENDAPATAN', '', '', formatIdr(totalRevenue)],
        ['TOTAL HPP & BEBAN', '', '', formatIdr(totalCogs + totalExpense)],
        ['LABA / RUGI BERSIH', '', '', formatIdr(netIncome)],
      ],
      theme: 'grid',
      headStyles: { fillColor: [13, 92, 122] },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    });

    doc.save(`tutup-buku-${periodKey}.pdf`);
    onToast('Laporan Ikhtisar Tutup Buku (PDF) berhasil diunduh.');
  }

  const nominalColumns: DataColumn<NominalClosingRow>[] = [
    {
      key: 'accountCode',
      header: 'Kode Akun',
      mono: true,
      render: (r) => <CodeBadge code={r.accountCode} />,
    },
    {
      key: 'accountName',
      header: 'Nama Akun Nominal',
      render: (r) => <span className="font-semibold text-slate-900">{r.accountName}</span>,
    },
    {
      key: 'category',
      header: 'Kelompok',
      render: (r) => (
        <StatusBadge
          label={
            r.category === 'REVENUE'
              ? 'Pendapatan'
              : r.category === 'COGS'
              ? 'HPP'
              : 'Beban'
          }
          tone={
            r.category === 'REVENUE'
              ? 'success'
              : r.category === 'COGS'
              ? 'warning'
              : 'neutral'
          }
        />
      ),
    },
    {
      key: 'closingAction',
      header: 'Posisi Jurnal Penutup',
      render: (r) => (
        <span className="text-xs text-slate-600">
          {r.category === 'REVENUE' ? 'Ditutup di Debit' : 'Ditutup di Kredit'}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Saldo Periode',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="font-bold text-slate-900">{formatIdr(r.balance)}</span>
      ),
    },
  ];

  const historyColumns: DataColumn<ClosingPeriodRecord>[] = [
    {
      key: 'code',
      header: 'Kode Tutup Buku',
      mono: true,
      render: (r) => <CodeBadge code={r.code} />,
    },
    {
      key: 'periodLabel',
      header: 'Periode',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.periodLabel}</p>
          <p className="text-[11px] text-slate-500">Tanggal tutup: {r.closingDate}</p>
        </div>
      ),
    },
    {
      key: 'closingJournalCode',
      header: 'Jurnal Penutup',
      mono: true,
      render: (r) => <span className="font-semibold text-[#0D5C7A]">{r.closingJournalCode}</span>,
    },
    {
      key: 'totalRevenue',
      header: 'Pendapatan',
      align: 'right',
      mono: true,
      render: (r) => <span className="text-emerald-700">{formatIdr(r.totalRevenue)}</span>,
    },
    {
      key: 'totalExpense',
      header: 'HPP & Beban',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="text-slate-700">{formatIdr(r.totalCogs + r.totalExpense)}</span>
      ),
    },
    {
      key: 'netIncome',
      header: 'Laba/Rugi Bersih',
      align: 'right',
      mono: true,
      render: (r) => (
        <span
          className={`font-bold ${
            r.netIncome >= 0 ? 'text-[#0D5C7A]' : 'text-rose-600'
          }`}
        >
          {formatIdr(r.netIncome)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge
          label={r.status === 'CLOSED' ? 'Ditutup (Locked)' : 'Dibuka Kembali'}
          tone={r.status === 'CLOSED' ? 'success' : 'warning'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {canReopen && r.status === 'CLOSED' && (
            <button
              type="button"
              onClick={() => {
                setReopenTarget(r);
                setReopenReason('');
              }}
              className="p-1.5 rounded-md text-slate-500 hover:text-amber-700 hover:bg-amber-50"
              title="Buka Kembali Periode"
            >
              <Unlock className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'process' | 'history')}
        tabs={[
          {
            id: 'process',
            label: 'Proses & Checklist Tutup Buku',
            count: nominalAccounts.length,
          },
          {
            id: 'history',
            label: 'Riwayat Tutup Buku',
            count: history.length,
          },
        ]}
      />

      {activeTab === 'process' ? (
        <div className="space-y-5">
          {/* Period Selector */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Jenis Periode Tutup Buku">
              <SelectInput
                value={periodType}
                onChange={(e) =>
                  handlePeriodTypeChange(e.target.value as ClosingPeriodType)
                }
              >
                <option value="MONTHLY">Tutup Buku Bulanan</option>
                <option value="YEARLY">Tutup Buku Akhir Tahun</option>
              </SelectInput>
            </FormField>

            <FormField label={periodType === 'MONTHLY' ? 'Pilih Bulan' : 'Pilih Tahun Buku'}>
              {periodType === 'MONTHLY' ? (
                <TextInput
                  type="month"
                  value={periodKey}
                  onChange={(e) => setPeriodKey(e.target.value)}
                />
              ) : (
                <TextInput
                  type="number"
                  min="2020"
                  max="2099"
                  value={periodKey}
                  onChange={(e) => setPeriodKey(e.target.value)}
                />
              )}
            </FormField>

            <FormField label="Akun Tujuan Laba Ditahan (Ekuitas)">
              <SelectInput
                value={retainedEarningsAccountId}
                onChange={(e) => setRetainedEarningsAccountId(e.target.value)}
              >
                {equityAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.code} — {acc.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </div>

          {/* Pre-Closing Checklist */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                isTrialBalanceBalanced
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {isTrialBalanceBalanced ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold">Kesetimbangan Neraca Saldo</p>
                <p className="text-[11px] opacity-90">
                  {isTrialBalanceBalanced
                    ? 'Seluruh jurnal seimbang (Debit = Kredit).'
                    : 'Neraca Saldo tidak seimbang! Perbaiki terlebih dahulu.'}
                </p>
              </div>
            </div>

            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                depreciationPosted
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {depreciationPosted ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold">Penyusutan Aset Periode Ini</p>
                <p className="text-[11px] opacity-90">
                  {depreciationPosted
                    ? 'Jurnal penyusutan aset tetap telah diposting.'
                    : 'Penyusutan aset periode ini belum diposting (opsional).'}
                </p>
              </div>
            </div>

            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                alreadyClosed
                  ? 'bg-sky-50 border-sky-200 text-[#0D5C7A]'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  {alreadyClosed ? 'Periode Sudah Ditutup' : 'Periode Terbuka (Open)'}
                </p>
                <p className="text-[11px] opacity-90">
                  {alreadyClosed
                    ? `Ditutup pada ${activeClosing?.closingDate} (${activeClosing?.code})`
                    : `${journalCountInPeriod} jurnal tercatat pada periode ${periodKey}.`}
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-start gap-2">
            {canExecute && !alreadyClosed && isTrialBalanceBalanced && (
              <Button
                variant="primary"
                onClick={() => setExecuteModalOpen(true)}
                leftIcon={<Lock className="w-3.5 h-3.5" />}
              >
                Jalankan Tutup Buku
              </Button>
            )}
            <Button
              variant="outline"
              onClick={handleExportPdf}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Ekspor PDF
            </Button>
            <Button
              variant="outline"
              onClick={loadPreview}
              disabled={loading}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            >
              Segarkan
            </Button>
          </div>

          {/* Preview Nominal Accounts */}
          <DataTable
            data={nominalAccounts}
            columns={nominalColumns}
            rowKey={(r) => r.accountId}
            loading={loading}
            emptyTitle="Belum ada mutasi akun nominal pada periode ini"
            emptyDescription={`Tidak ada saldo Pendapatan, HPP, atau Beban pada periode ${periodKey}. Anda tetap dapat mengunci periode ini jika diperlukan.`}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-start gap-2">
            <Button
              variant="outline"
              onClick={loadPreview}
              disabled={loading}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            >
              Segarkan
            </Button>
          </div>

          <DataTable
            data={history}
            columns={historyColumns}
            rowKey={(r) => r.id}
            loading={loading}
            emptyTitle="Belum ada riwayat tutup buku"
            emptyDescription="Periode akuntansi yang telah ditutup buku akan tercatat beserta nomor jurnal penutupnya di sini."
          />
        </div>
      )}

      {/* Execute Closing Modal */}
      <Modal
        open={executeModalOpen}
        onClose={() => setExecuteModalOpen(false)}
        title={`Konfirmasi Tutup Buku — ${periodKey}`}
        subtitle="Jurnal Penutup akan dibuat otomatis dan memindahkan Laba/Rugi Bersih ke Laba Ditahan"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setExecuteModalOpen(false)}
              disabled={executing}
            >
              Batal
            </Button>
            <Button variant="primary" onClick={handleConfirmExecute} loading={executing}>
              Eksekusi Tutup Buku
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Periode:</span>
              <span className="font-bold text-slate-900 font-mono-tabular">
                {periodKey} ({periodType === 'MONTHLY' ? 'Bulanan' : 'Tahunan'})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Pendapatan:</span>
              <span className="font-semibold text-emerald-700 font-mono-tabular">
                {formatIdr(totalRevenue)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total HPP & Beban:</span>
              <span className="font-semibold text-rose-700 font-mono-tabular">
                {formatIdr(totalCogs + totalExpense)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5">
              <span className="font-bold text-slate-800">Laba / Rugi Bersih:</span>
              <span className="font-bold text-[#0D5C7A] font-mono-tabular">
                {formatIdr(netIncome)}
              </span>
            </div>
          </div>

          <FormField label="Tanggal Jurnal Penutup" required>
            <TextInput
              type="date"
              value={closingDate}
              onChange={(e) => setClosingDate(e.target.value)}
            />
          </FormField>

          <FormField label="Catatan Tutup Buku">
            <TextareaInput
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={`Tutup buku periode ${periodKey}`}
            />
          </FormField>
        </div>
      </Modal>

      {/* Reopen Modal */}
      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        title="Buka Kembali Periode Tutup Buku"
        subtitle={reopenTarget ? `${reopenTarget.code} — ${reopenTarget.periodLabel}` : undefined}
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setReopenTarget(null)}
              disabled={reopening}
            >
              Batal
            </Button>
            <Button variant="danger" onClick={handleConfirmReopen} loading={reopening}>
              Ya, Buka Kembali Periode
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Membuka kembali periode ini akan menandai jurnal penutup{' '}
            <strong>{reopenTarget?.closingJournalCode}</strong> sebagai VOID dan mengembalikan saldo
            akun Pendapatan serta Beban untuk revisi pembukuan.
          </p>
          <FormField label="Alasan Pembukaan Kembali" required>
            <TextareaInput
              rows={2}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Contoh: Ada faktur atau jurnal penyesuaian yang perlu ditambahkan"
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
