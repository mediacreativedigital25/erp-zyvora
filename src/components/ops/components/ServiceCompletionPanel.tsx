import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Eye, Search } from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextareaInput,
} from '../../ui';
import type {
  ResourceAllocationRecord,
  ResourceCategory,
  ResourceStatus,
} from './ResourcePanel';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';

interface ResourceCompletionRecord extends ResourceAllocationRecord {
  completedAt?: string | null;
  completedBy?: string;
  completionNotes?: string;
}

interface ServiceCompletionPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onRefreshSchedules: () => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  TIM_CREW: 'Tim / Crew',
  PERALATAN: 'Peralatan',
  KENDARAAN: 'Kendaraan / Armada',
  RUANGAN_VENUE: 'Ruangan / Venue',
};

const STATUS_META: Record<
  ResourceStatus,
  { label: string; tone: 'warning' | 'info' | 'success' | 'neutral' }
> = {
  PLANNED: { label: 'Direncanakan', tone: 'warning' },
  READY: { label: 'Siap Digunakan', tone: 'info' },
  DEPLOYED: { label: 'Sedang Bertugas', tone: 'info' },
  COMPLETED: { label: 'Selesai', tone: 'success' },
};

export function ServiceCompletionPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  onRefreshSchedules,
  onToast,
}: ServiceCompletionPanelProps) {
  const { canUpdate } = getMenuCrudPermissions(permissions, userRole, 'ops-penyelesaian');
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [resources, setResources] = useState<ResourceCompletionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pageSize, setPageSize] = useState(10);

  const [detailModal, setDetailModal] = useState<ResourceCompletionRecord | null>(null);
  const [completeModal, setCompleteModal] = useState<ResourceCompletionRecord | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [completing, setCompleting] = useState(false);

  const loadResources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/resources?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
          businessId
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setResources(Array.isArray(json.resources) ? json.resources : []);
      }
    } catch {
      // keep current state on transient failure
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      const targetDate = r.eventStartDate || r.allocationDate;
      if (dateFrom && targetDate < dateFrom) return false;
      if (dateTo && targetDate > dateTo) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.scheduleCode.toLowerCase().includes(q) ||
        r.eventTitle.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.coordinatorName.toLowerCase().includes(q) ||
        r.projectLocation.toLowerCase().includes(q)
      );
    });
  }, [resources, searchQuery, statusFilter, dateFrom, dateTo]);

  function openCompleteModal(rec: ResourceCompletionRecord) {
    setCompletionNotes(rec.completionNotes || '');
    setCompleteModal(rec);
  }

  async function handleConfirmComplete() {
    if (!completeModal || completing) return;
    setCompleting(true);
    try {
      const res = await fetch(`/api/resources/${completeModal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          status: 'COMPLETED',
          completionNotes: completionNotes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menyelesaikan layanan.', 'error');
        return;
      }

      onToast(
        `Penyelesaian layanan ${completeModal.code} (Jadwal ${completeModal.scheduleCode}) telah ditandai Selesai.`
      );
      setCompleteModal(null);
      if (detailModal && detailModal.id === completeModal.id && data.resource) {
        setDetailModal(data.resource);
      }
      await Promise.all([loadResources(), onRefreshSchedules()]);
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan berita acara penyelesaian.', 'error');
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span>Rentang Tgl Acara</span>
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

            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="px-2.5 h-[36px] text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Reset Tanggal
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100" />

        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari no resource (RSC...), no jadwal (BK...), nama event, pelanggan, venue, atau koordinator..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SelectInput
              className="w-full sm:w-44"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Semua Status</option>
              <option value="PLANNED">Direncanakan</option>
              <option value="READY">Siap Digunakan</option>
              <option value="DEPLOYED">Sedang Bertugas</option>
              <option value="COMPLETED">Selesai</option>
            </SelectInput>

            <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[38px]">
              <span className="text-xs text-slate-500">Tampilkan</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value) || 10)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* List-Only Table Card */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">No Resource</th>
                <th className="px-4 py-3">No Jadwal &amp; Event</th>
                <th className="px-4 py-3">Tanggal &amp; Venue</th>
                <th className="px-4 py-3">Koordinator &amp; Resource</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Memuat daftar penyelesaian layanan dari data Resource...
                  </td>
                </tr>
              ) : resources.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Belum ada data Resource yang dapat diselesaikan. Tambahkan alokasi pada menu Resource terlebih dahulu.
                  </td>
                </tr>
              ) : filteredResources.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Tidak ada data yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredResources.slice(0, pageSize).map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setDetailModal(rec)}
                        className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline"
                      >
                        {rec.code}
                      </button>
                      <span className="block text-[11px] font-mono-tabular text-slate-400">
                        {rec.allocationDate}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono-tabular font-semibold text-slate-800 block">
                        {rec.scheduleCode}
                      </span>
                      <span className="font-medium text-slate-900 block">{rec.eventTitle}</span>
                      <span className="text-[11px] text-slate-500">
                        {rec.companyName || rec.clientName}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono-tabular font-medium text-slate-800 block whitespace-nowrap">
                        {rec.eventStartDate || rec.scheduleDate}
                        {(rec.eventStartTime || rec.eventEndTime) &&
                          ` (${rec.eventStartTime || '--:--'})`}
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        {rec.projectLocation || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 block">
                        {rec.coordinatorName || '-'}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono-tabular">
                        {rec.items.length} Item Resource
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={STATUS_META[rec.status].label}
                        tone={STATUS_META[rec.status].tone}
                      />
                      {rec.status === 'COMPLETED' && rec.completedAt && (
                        <span className="block text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                          {rec.completedAt.slice(0, 10)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailModal(rec)}
                          className="px-2.5 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors"
                          title="Lihat Detail & Berita Acara"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                        {canUpdate && rec.status !== 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => openCompleteModal(rec)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-medium inline-flex items-center gap-1 transition-colors"
                            title="Tandai Layanan Selesai & Berita Acara"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Selesai
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-white text-xs text-slate-500">
          Menampilkan{' '}
          <strong className="text-slate-800">
            {filteredResources.length === 0 ? 0 : 1} –{' '}
            {Math.min(pageSize, filteredResources.length)}
          </strong>{' '}
          dari <strong className="text-slate-800">{filteredResources.length}</strong> layanan
        </div>
      </div>

      {/* Modal Detail & Berita Acara */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={
          detailModal
            ? `Detail Penyelesaian & Berita Acara — ${detailModal.code}`
            : 'Detail Penyelesaian Layanan'
        }
        subtitle={
          detailModal
            ? `Jadwal ${detailModal.scheduleCode} · ${detailModal.eventTitle}`
            : undefined
        }
        maxWidth="max-w-3xl"
        footer={
          detailModal && (
            <div className="flex items-center justify-between gap-2 w-full">
              <div>
                {canUpdate && detailModal.status !== 'COMPLETED' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    onClick={() => openCompleteModal(detailModal)}
                  >
                    Tandai Selesai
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
          <div className="space-y-5 text-xs text-slate-800">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular font-bold text-sm text-[#0D5C7A]">
                    {detailModal.code}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono-tabular font-semibold text-slate-700">
                    Jadwal: {detailModal.scheduleCode}
                  </span>
                  {detailModal.invoiceCode && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono-tabular text-slate-500">
                        Faktur: {detailModal.invoiceCode}
                      </span>
                    </>
                  )}
                </div>
                <p className="font-bold text-slate-900 text-sm">{detailModal.eventTitle}</p>
                <p className="text-slate-600">
                  Pelanggan:{' '}
                  <strong className="text-slate-900">
                    {detailModal.companyName || detailModal.clientName}
                  </strong>
                  {detailModal.customerContactName &&
                    ` · PIC: ${detailModal.customerContactName}`}
                </p>
              </div>
              <div className="text-right space-y-1">
                <StatusBadge
                  label={STATUS_META[detailModal.status].label}
                  tone={STATUS_META[detailModal.status].tone}
                />
                {detailModal.completedAt && (
                  <p className="font-mono-tabular text-[11px] text-emerald-700">
                    Selesai: {detailModal.completedAt.slice(0, 10)}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
                <h4 className="text-[11px] font-bold text-slate-600">Pelaksanaan Acara</h4>
                <p>
                  <strong>Tanggal:</strong>{' '}
                  <span className="font-mono-tabular">
                    {detailModal.eventStartDate || detailModal.scheduleDate}
                    {detailModal.eventEndDate &&
                    detailModal.eventEndDate !==
                      (detailModal.eventStartDate || detailModal.scheduleDate)
                      ? ` s.d. ${detailModal.eventEndDate}`
                      : ''}
                  </span>
                </p>
                <p>
                  <strong>Venue:</strong> {detailModal.projectLocation || '-'}
                </p>
                <p className="text-slate-600">
                  <strong>Alamat:</strong> {detailModal.eventAddressSummary || '-'}
                </p>
              </div>

              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
                <h4 className="text-[11px] font-bold text-slate-600">
                  Koordinator &amp; Berita Acara
                </h4>
                <p>
                  <strong>Koordinator:</strong> {detailModal.coordinatorName || '-'}
                  {detailModal.coordinatorPhone ? ` (${detailModal.coordinatorPhone})` : ''}
                </p>
                <p>
                  <strong>Gudang / Basecamp:</strong> {detailModal.warehouseName || '-'}
                </p>
                <p>
                  <strong>Diselesaikan oleh:</strong> {detailModal.completedBy || '-'}
                </p>
                {detailModal.completionNotes && (
                  <p className="text-slate-700">
                    <strong>Catatan Berita Acara:</strong> {detailModal.completionNotes}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-[11px] font-bold text-slate-600">
                Daftar Resource Terkait ({detailModal.items.length} Item)
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-500">
                    <tr>
                      <th className="p-2.5 w-10">No</th>
                      <th className="p-2.5">Kategori</th>
                      <th className="p-2.5">Nama Resource</th>
                      <th className="p-2.5 text-center">Qty</th>
                      <th className="p-2.5">PIC / Operator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailModal.items.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td className="p-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                        <td className="p-2.5 whitespace-nowrap">
                          {CATEGORY_LABELS[it.category]}
                        </td>
                        <td className="p-2.5">
                          <span className="font-semibold text-slate-900 block">
                            {it.resourceName}
                          </span>
                          {it.roleOrSpec && (
                            <span className="text-[11px] text-slate-500">{it.roleOrSpec}</span>
                          )}
                        </td>
                        <td className="p-2.5 text-center font-mono-tabular whitespace-nowrap">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="p-2.5 text-slate-700">
                          {it.picName || '-'}
                          {it.picPhone ? ` (${it.picPhone})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Penyelesaian & Berita Acara */}
      <Modal
        open={Boolean(completeModal)}
        onClose={() => !completing && setCompleteModal(null)}
        title="Konfirmasi Penyelesaian Layanan"
        subtitle={
          completeModal
            ? `${completeModal.code} · Jadwal ${completeModal.scheduleCode}`
            : undefined
        }
        maxWidth="max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={completing}
              onClick={() => setCompleteModal(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              loading={completing}
              onClick={handleConfirmComplete}
            >
              Selesai
            </Button>
          </div>
        }
      >
        {completeModal && (
          <div className="space-y-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              Tandai pelaksanaan layanan untuk acara{' '}
              <strong className="text-slate-900">{completeModal.eventTitle}</strong> (
              <span className="font-mono-tabular text-[#0D5C7A]">
                {completeModal.scheduleCode}
              </span>
              ) sebagai <strong>Selesai</strong>? Status alokasi resource dan jadwal acara akan
              otomatis diperbarui menjadi Selesai.
            </p>
            <FormField label="Catatan Berita Acara / Serah Terima (Opsional)">
              <TextareaInput
                rows={3}
                value={completionNotes}
                onChange={(e) => setCompletionNotes(e.target.value)}
                placeholder="Contoh: Seluruh peralatan kembali lengkap, serah terima selesai bersama PIC klien."
              />
            </FormField>
          </div>
        )}
      </Modal>
    </div>
  );
}
