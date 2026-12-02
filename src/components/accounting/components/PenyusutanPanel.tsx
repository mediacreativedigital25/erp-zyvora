import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calculator,
  CheckCircle2,
  Download,
  Eye,
  Play,
  RefreshCw,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Button,
  CodeBadge,
  DataTable,
  FormField,
  Modal,
  StatusBadge,
  Tabs,
  TextInput,
  TextareaInput,
  type DataColumn,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';
import type { DepreciationMethod, FixedAssetCategory } from './AsetTetapPanel';

interface DepreciationRunItem {
  assetId: string;
  assetCode: string;
  assetName: string;
  category: FixedAssetCategory;
  method: DepreciationMethod;
  acquisitionCost: number;
  salvageValue: number;
  prevAccumulated: number;
  depreciationAmount: number;
  newAccumulated: number;
  netBookValueAfter: number;
}

interface DepreciationRunRecord {
  id: string;
  code: string;
  period: string;
  postingDate: string;
  assetCount: number;
  totalAmount: number;
  items: DepreciationRunItem[];
  journalId: string;
  journalCode: string;
  status: 'POSTED' | 'VOID';
  voidReason?: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

interface PenyusutanPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

export function PenyusutanPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onToast,
}: PenyusutanPanelProps) {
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
    'acc-penyusutan'
  );
  const canPost = canCreate || canUpdate;

  const [activeTab, setActiveTab] = useState<'schedule' | 'history'>('schedule');
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [postingDate, setPostingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [alreadyPosted, setAlreadyPosted] = useState(false);
  const [postedRun, setPostedRun] = useState<DepreciationRunRecord | null>(null);
  const [previewItems, setPreviewItems] = useState<DepreciationRunItem[]>([]);
  const [runs, setRuns] = useState<DepreciationRunRecord[]>([]);
  const [summary, setSummary] = useState({
    eligibleAssetCount: 0,
    totalPreviewAmount: 0,
    postedRunsCount: 0,
    totalPostedAllTime: 0,
  });

  // Confirm post modal
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [posting, setPosting] = useState(false);

  // Detail & Void modals
  const [detailRun, setDetailRun] = useState<DepreciationRunRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<DepreciationRunRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/accounting/depreciations?period=${encodeURIComponent(
          period
        )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
          businessId
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const data = await res.json();
        setAlreadyPosted(Boolean(data.alreadyPosted));
        setPostedRun(data.postedRun || null);
        setPreviewItems(Array.isArray(data.previewItems) ? data.previewItems : []);
        setRuns(Array.isArray(data.runs) ? data.runs : []);
        if (data.summary) setSummary(data.summary);
      }
    } catch {
      onToast('Gagal memuat data penyusutan aset tetap.', 'error');
    } finally {
      setLoading(false);
    }
  }, [period, tenantId, businessId, scopeHeaders, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const [y, m] = period.split('-').map(Number);
    if (y && m) {
      const lastDay = new Date(y, m, 0).getDate();
      setPostingDate(`${period}-${String(lastDay).padStart(2, '0')}`);
    }
  }, [period]);

  async function handleConfirmPost() {
    if (posting) return;
    setPosting(true);
    try {
      const res = await fetch('/api/accounting/depreciations/post', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          period,
          postingDate,
          notes: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal memposting jurnal penyusutan.', 'error');
        return;
      }
      onToast(
        `Penyusutan periode ${period} berhasil diposting ke Jurnal Umum (${data.journal?.code}).`
      );
      setConfirmOpen(false);
      setNotes('');
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat memposting penyusutan.', 'error');
    } finally {
      setPosting(false);
    }
  }

  async function handleConfirmVoid() {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/accounting/depreciations/${voidTarget.id}/void`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ voidReason: voidReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal membatalkan posting penyusutan.', 'error');
        return;
      }
      onToast(`Posting penyusutan ${voidTarget.code} berhasil dibatalkan.`);
      setVoidTarget(null);
      setVoidReason('');
      await loadData();
    } catch {
      onToast('Terjadi kesalahan jaringan saat membatalkan penyusutan.', 'error');
    } finally {
      setVoiding(false);
    }
  }

  function handleExportPdf() {
    const items = alreadyPosted && postedRun ? postedRun.items : previewItems;
    if (items.length === 0) {
      onToast('Tidak ada data penyusutan untuk diekspor.', 'error');
      return;
    }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(15);
    doc.text(`JADWAL PENYUSUTAN ASET TETAP — PERIODE ${period}`, 14, 15);
    doc.setFontSize(9);
    doc.text(
      `Status: ${alreadyPosted ? `Sudah Diposting (${postedRun?.journalCode})` : 'Simulasi / Belum Diposting'} | Total Beban: ${formatIdr(
        items.reduce((s, i) => s + i.depreciationAmount, 0)
      )}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 27,
      head: [
        [
          'Kode Aset',
          'Nama Aset',
          'Metode',
          'Harga Perolehan',
          'Akum. Sebelumnya',
          'Susut Bulan Ini',
          'Akum. Sesudah',
          'Nilai Buku Akhir',
        ],
      ],
      body: items.map((i) => [
        i.assetCode,
        i.assetName,
        i.method === 'STRAIGHT_LINE' ? 'Garis Lurus' : 'Saldo Menurun',
        formatIdr(i.acquisitionCost),
        formatIdr(i.prevAccumulated),
        formatIdr(i.depreciationAmount),
        formatIdr(i.newAccumulated),
        formatIdr(i.netBookValueAfter),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [13, 92, 122] },
    });

    doc.save(`penyusutan-aset-${period}.pdf`);
    onToast('Laporan Penyusutan Aset (PDF) berhasil diunduh.');
  }

  const displayedPreview = alreadyPosted && postedRun ? postedRun.items : previewItems;

  const scheduleColumns: DataColumn<DepreciationRunItem>[] = [
    {
      key: 'assetCode',
      header: 'Kode Aset',
      mono: true,
      render: (r) => <CodeBadge code={r.assetCode} />,
    },
    {
      key: 'assetName',
      header: 'Nama Aset',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.assetName}</p>
          <p className="text-[11px] text-slate-500">
            {r.method === 'STRAIGHT_LINE' ? 'Garis Lurus' : 'Saldo Menurun'}
          </p>
        </div>
      ),
    },
    {
      key: 'acquisitionCost',
      header: 'Nilai Perolehan',
      align: 'right',
      mono: true,
      render: (r) => <span className="text-slate-700">{formatIdr(r.acquisitionCost)}</span>,
    },
    {
      key: 'prevAccumulated',
      header: 'Akum. Sebelumnya',
      align: 'right',
      mono: true,
      render: (r) => <span className="text-slate-500">{formatIdr(r.prevAccumulated)}</span>,
    },
    {
      key: 'depreciationAmount',
      header: 'Beban Periode Ini',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="font-bold text-amber-700">{formatIdr(r.depreciationAmount)}</span>
      ),
    },
    {
      key: 'newAccumulated',
      header: 'Akum. Setelah Posting',
      align: 'right',
      mono: true,
      render: (r) => <span className="text-slate-700">{formatIdr(r.newAccumulated)}</span>,
    },
    {
      key: 'netBookValueAfter',
      header: 'Nilai Buku Akhir',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="font-bold text-[#0D5C7A]">{formatIdr(r.netBookValueAfter)}</span>
      ),
    },
  ];

  const historyColumns: DataColumn<DepreciationRunRecord>[] = [
    {
      key: 'code',
      header: 'Kode Posting',
      mono: true,
      render: (r) => <CodeBadge code={r.code} />,
    },
    {
      key: 'period',
      header: 'Periode',
      mono: true,
      render: (r) => <span className="font-semibold text-slate-900">{r.period}</span>,
    },
    {
      key: 'postingDate',
      header: 'Tgl Posting',
      mono: true,
      render: (r) => <span className="text-slate-600">{r.postingDate}</span>,
    },
    {
      key: 'journalCode',
      header: 'No. Jurnal Umum',
      mono: true,
      render: (r) => <span className="font-semibold text-[#0D5C7A]">{r.journalCode}</span>,
    },
    {
      key: 'assetCount',
      header: 'Jumlah Aset',
      align: 'right',
      mono: true,
      render: (r) => <span>{r.assetCount} aset</span>,
    },
    {
      key: 'totalAmount',
      header: 'Total Penyusutan',
      align: 'right',
      mono: true,
      render: (r) => (
        <span className="font-bold text-slate-900">{formatIdr(r.totalAmount)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge
          label={r.status === 'POSTED' ? 'Terposting' : 'Dibatalkan (Void)'}
          tone={r.status === 'POSTED' ? 'success' : 'danger'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailRun(r)}
            className="p-1.5 rounded-md text-slate-500 hover:text-[#0D5C7A] hover:bg-sky-50"
            title="Lihat Rincian"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canDelete && r.status === 'POSTED' && (
            <button
              type="button"
              onClick={() => {
                setVoidTarget(r);
                setVoidReason('');
              }}
              className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50"
              title="Batalkan (Void) Posting"
            >
              <Ban className="w-3.5 h-3.5" />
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
        onChange={(id) => setActiveTab(id as 'schedule' | 'history')}
        tabs={[
          {
            id: 'schedule',
            label: 'Jadwal & Simulasi Periode',
            count: displayedPreview.length,
          },
          {
            id: 'history',
            label: 'Riwayat Posting Penyusutan',
            count: runs.length,
          },
        ]}
      />

      {activeTab === 'schedule' && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="w-48">
              <TextInput
                type="month"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              />
            </div>
            <div className="flex-1 min-w-[260px]">
              {alreadyPosted && postedRun ? (
                <div className="p-2.5 rounded-lg border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Periode {period} sudah diposting ({postedRun.journalCode}).
                  </span>
                  <CodeBadge code={postedRun.code} />
                </div>
              ) : (
                <div className="p-2.5 rounded-lg border bg-sky-50 border-sky-200 text-[#0D5C7A] text-xs">
                  <strong>Simulasi:</strong> Beban penyusutan aset aktif s/d {period}.
                </div>
              )}
            </div>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
            Total: {displayedPreview.length} aset
          </span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {activeTab === 'schedule' && canPost && !alreadyPosted && previewItems.length > 0 && (
          <Button
            variant="primary"
            onClick={() => setConfirmOpen(true)}
            leftIcon={<Play className="w-3.5 h-3.5" />}
          >
            Posting Penyusutan Periode Ini
          </Button>
        )}
        <Button
          variant="outline"
          onClick={handleExportPdf}
          disabled={displayedPreview.length === 0}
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

      {/* Table */}
      {activeTab === 'schedule' ? (
        <DataTable
          data={displayedPreview}
          columns={scheduleColumns}
          rowKey={(r) => r.assetId}
          loading={loading}
          emptyTitle="Tidak ada aset yang perlu disusutkan"
          emptyDescription={`Seluruh aset aktif telah disusutkan penuh atau belum diperoleh pada periode ${period}.`}
        />
      ) : (
        <DataTable
          data={runs}
          columns={historyColumns}
          rowKey={(r) => r.id}
          loading={loading}
          onRowClick={(r) => setDetailRun(r)}
          emptyTitle="Belum ada riwayat posting penyusutan"
          emptyDescription="Riwayat jurnal penyusutan bulanan yang telah diposting akan tampil di sini."
        />
      )}

      {/* Confirm Post Modal */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Posting Jurnal Penyusutan — ${period}`}
        subtitle="Sistem akan membuat entri Jurnal Umum otomatis dan memperbarui nilai buku aset"
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={posting}>
              Batal
            </Button>
            <Button variant="primary" onClick={handleConfirmPost} loading={posting}>
              Posting Jurnal Sekarang
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Periode Penyusutan:</span>
              <span className="font-bold text-slate-900 font-mono-tabular">{period}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Jumlah Aset Disusutkan:</span>
              <span className="font-bold text-slate-900 font-mono-tabular">
                {previewItems.length} Aset
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5">
              <span className="text-slate-700 font-semibold">Total Beban Penyusutan:</span>
              <span className="font-bold text-[#0D5C7A] font-mono-tabular">
                {formatIdr(summary.totalPreviewAmount)}
              </span>
            </div>
          </div>

          <FormField label="Tanggal Posting Jurnal" required>
            <TextInput
              type="date"
              value={postingDate}
              onChange={(e) => setPostingDate(e.target.value)}
            />
          </FormField>

          <FormField label="Catatan Posting (Opsional)">
            <TextareaInput
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={`Posting penyusutan bulanan periode ${period}`}
            />
          </FormField>
        </div>
      </Modal>

      {/* Detail Run Modal */}
      <Modal
        open={Boolean(detailRun)}
        onClose={() => setDetailRun(null)}
        title={detailRun ? `Rincian Penyusutan — ${detailRun.code}` : 'Rincian Penyusutan'}
        subtitle={
          detailRun
            ? `Periode ${detailRun.period} · Jurnal ${detailRun.journalCode}`
            : undefined
        }
        maxWidth="max-w-3xl"
        footer={
          <Button variant="outline" onClick={() => setDetailRun(null)}>
            Tutup
          </Button>
        }
      >
        {detailRun && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100">
              <span className="text-slate-500">
                Diposting oleh <strong>{detailRun.createdBy}</strong> pada {detailRun.postingDate}
              </span>
              <StatusBadge
                label={detailRun.status === 'POSTED' ? 'Terposting' : 'Dibatalkan (Void)'}
                tone={detailRun.status === 'POSTED' ? 'success' : 'danger'}
              />
            </div>

            <DataTable
              data={detailRun.items}
              columns={scheduleColumns}
              rowKey={(i) => i.assetId}
            />
          </div>
        )}
      </Modal>

      {/* Void Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title="Batalkan (Void) Posting Penyusutan"
        subtitle={voidTarget ? `${voidTarget.code} — Periode ${voidTarget.period}` : undefined}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setVoidTarget(null)} disabled={voiding}>
              Tutup
            </Button>
            <Button variant="danger" onClick={handleConfirmVoid} loading={voiding}>
              Konfirmasi Batalkan (Void)
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Membatalkan posting ini akan menandai jurnal terkait (
            <strong>{voidTarget?.journalCode}</strong>) sebagai VOID dan mengembalikan akumulasi
            penyusutan aset ke kondisi sebelum periode ini.
          </p>
          <FormField label="Alasan Pembatalan" required>
            <TextareaInput
              rows={2}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Contoh: Koreksi nilai residu atau tanggal perolehan aset"
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}
