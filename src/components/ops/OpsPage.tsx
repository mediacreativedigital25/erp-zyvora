/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  MapPin,
  Search,
  Users,
} from 'lucide-react';
import {
  Button,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  ToastBanner,
} from '../ui';
import type { UserRole } from '../../types/erp';
import { ResourcePanel } from './components/ResourcePanel';
import { ServiceCompletionPanel } from './components/ServiceCompletionPanel';

interface OpsPageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onNavigate?: (pageId: string) => void;
}

interface ScheduleItemInput {
  id: string;
  productCode?: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

interface ScheduleRecord {
  id: string;
  code: string; // BKYYYYMM00001
  scheduleDate: string;
  invoiceId: string;
  invoiceCode: string;
  invoiceDate: string;
  orderId: string;
  orderCode: string;
  orderDate: string;
  quotationId: string;
  quotationCode: string;
  quotationDate: string;
  customerId: string;
  customerCode: string;
  customerType: 'EVENT';
  clientName: string;
  companyName: string;
  customerContactName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  salesPersonName: string;
  eventTitle: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime: string;
  eventEndTime: string;
  eventDuration: string;
  projectLocation: string;
  eventProvince: string;
  eventRegency: string;
  eventDistrict: string;
  eventVillage: string;
  eventPostalCode: string;
  eventAddressDetail: string;
  eventParticipantCount: number | '';
  eventLocationNotes: string;
  items: ScheduleItemInput[];
  subtotal: number;
  totalDiscount: number;
  additionalCostTotal: number;
  taxAmount: number;
  totalAmount: number;
  paymentMethod: string;
  paymentTerms: Array<{
    id: string;
    label: string;
    type: string;
    value: number;
    dueCondition?: string;
  }>;
  scheduleNotes: string;
  customerNotes: string;
  status: 'SCHEDULED' | 'ONGOING' | 'COMPLETED';
  createdBy: string;
  createdAt: string;
}

export function OpsPage({
  pageId,
  tenantId,
  businessId,
  userRole,
  permissions,
}: OpsPageProps) {
  const [toast, setToast] = useState<{ message: string; tone?: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(10);

  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [detailScheduleModal, setDetailScheduleModal] = useState<ScheduleRecord | null>(null);
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);

  const loadSchedules = useCallback(async () => {
    setLoadingSchedules(true);
    try {
      const res = await fetch(
        `/api/schedules?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setSchedules(Array.isArray(json.schedules) ? json.schedules : []);
      }
    } catch {
      // keep current schedules on transient error
    } finally {
      setLoadingSchedules(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    if (pageId === 'ops-kalender' || pageId === 'ops-jadwal' || pageId === 'ops-resource') {
      loadSchedules();
    }
  }, [pageId, loadSchedules]);

  const getPageMeta = () => {
    switch (pageId) {
      case 'ops-kalender':
        return {
          title: 'Kalender Acara',
          subtitle: 'Pengingat Kalender Acara & Jadwal Mendatang',
        };
      case 'ops-jadwal':
        return {
          title: 'Jadwal Event & Booking',
          subtitle: 'Daftar jadwal pelaksanaan event hasil konversi dari Print Faktur',
        };
      case 'ops-resource':
        return {
          title: 'Manajemen Resource & Venue',
          subtitle: 'Ketersediaan ruangan, kendaraan, dan peralatan operasional',
        };
      case 'ops-checkin':
        return {
          title: 'Check-in Kehadiran Tamu',
          subtitle: 'Pencatatan kedatangan klien dan peserta di lokasi acara',
        };
      case 'ops-penyelesaian':
        return {
          title: 'Penyelesaian Layanan & Berita Acara',
          subtitle: 'Verifikasi penyelesaian event dan serah terima akhir',
        };
      default:
        return {
          title: 'Booking & Operasional',
          subtitle: 'Modul Manajemen Operasional & Layanan',
        };
    }
  };

  const meta = getPageMeta();

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schedules.filter((sch) => {
      if (statusFilter !== 'ALL' && sch.status !== statusFilter) return false;
      const targetDate = sch.eventStartDate || sch.scheduleDate;
      if (dateFrom && targetDate < dateFrom) return false;
      if (dateTo && targetDate > dateTo) return false;
      if (!q) return true;
      return (
        sch.code.toLowerCase().includes(q) ||
        sch.invoiceCode.toLowerCase().includes(q) ||
        sch.orderCode.toLowerCase().includes(q) ||
        sch.quotationCode.toLowerCase().includes(q) ||
        sch.companyName.toLowerCase().includes(q) ||
        sch.clientName.toLowerCase().includes(q) ||
        sch.eventTitle.toLowerCase().includes(q) ||
        sch.projectLocation.toLowerCase().includes(q) ||
        sch.eventRegency.toLowerCase().includes(q)
      );
    });
  }, [schedules, searchQuery, statusFilter, dateFrom, dateTo]);

  const calendarCells = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstDay = new Date(year, month, 1);
    const firstWeekdayMondayBased = (firstDay.getDay() + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const cells: Array<{
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
      events: ScheduleRecord[];
    }> = [];

    const pad = (n: number) => String(n).padStart(2, '0');
    const formatYmd = (y: number, mZero: number, d: number) => {
      const dt = new Date(y, mZero, d);
      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    };

    const matchesDate = (sch: ScheduleRecord, dateStr: string) => {
      const start = sch.eventStartDate || sch.scheduleDate;
      const end = sch.eventEndDate || start;
      if (!start) return false;
      return dateStr >= start && dateStr <= end;
    };

    for (let i = firstWeekdayMondayBased - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const dateStr = formatYmd(year, month - 1, dayNum);
      cells.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        events: schedules.filter((s) => matchesDate(s, dateStr)),
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = formatYmd(year, month, d);
      cells.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: true,
        events: schedules.filter((s) => matchesDate(s, dateStr)),
      });
    }

    while (cells.length % 7 !== 0 || cells.length < 35) {
      const nextDay = cells.length - (firstWeekdayMondayBased + daysInMonth) + 1;
      const dateStr = formatYmd(year, month + 1, nextDay);
      cells.push({
        dateStr,
        dayNum: nextDay,
        isCurrentMonth: false,
        events: schedules.filter((s) => matchesDate(s, dateStr)),
      });
    }

    return cells;
  }, [calendarMonth, schedules]);

  const calendarMonthLabel = useMemo(() => {
    const dt = new Date(calendarMonth.year, calendarMonth.month, 1);
    return dt.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }, [calendarMonth]);

  const calendarVisibleEvents = useMemo(() => {
    if (selectedCalendarDate) {
      return schedules.filter((sch) => {
        const start = sch.eventStartDate || sch.scheduleDate;
        const end = sch.eventEndDate || start;
        return Boolean(start) && selectedCalendarDate >= start && selectedCalendarDate <= end;
      });
    }
    return schedules;
  }, [schedules, selectedCalendarDate]);

  return (
    <div className="space-y-6">
      {toast && (
        <ToastBanner
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}

      <PageHeader breadcrumbs={['Booking & Operasional', meta.title]} />

      {/* Modal Detail Jadwal Event (Read-only dari Penawaran -> Pesanan Penjualan -> Faktur) */}
      <Modal
        open={Boolean(detailScheduleModal)}
        onClose={() => setDetailScheduleModal(null)}
        title={
          detailScheduleModal
            ? `Detail Jadwal Event — ${detailScheduleModal.code}`
            : 'Detail Jadwal Event'
        }
        subtitle="Rincian transaksi & jadwal acara yang ditarik otomatis dari Penawaran, Pesanan Penjualan, dan Faktur."
        maxWidth="max-w-3xl"
        footer={
          <div className="flex items-center justify-end w-full">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDetailScheduleModal(null)}
            >
              Tutup
            </Button>
          </div>
        }
      >
        {detailScheduleModal && (
          <div className="space-y-5 text-xs text-slate-800">
            {/* Header Referensi Transaksi */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-sm text-[#0D5C7A]">
                    {detailScheduleModal.code}
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-600">
                    Faktur: {detailScheduleModal.invoiceCode}
                  </span>
                  {detailScheduleModal.orderCode && (
                    <span className="px-2 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-600">
                      Reserve: {detailScheduleModal.orderCode}
                    </span>
                  )}
                  {detailScheduleModal.quotationCode && (
                    <span className="px-2 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-600">
                      Sales Order: {detailScheduleModal.quotationCode}
                    </span>
                  )}
                </div>
                <p className="font-bold text-slate-900 text-sm">
                  {detailScheduleModal.eventTitle}
                </p>
                <p className="text-slate-600">
                  Pelanggan:{' '}
                  <strong className="text-slate-900">
                    {detailScheduleModal.companyName || detailScheduleModal.clientName}
                  </strong>
                  {detailScheduleModal.customerCode
                    ? ` (${detailScheduleModal.customerCode})`
                    : ''}{' '}
                  · PIC: {detailScheduleModal.customerContactName || '-'}
                  {detailScheduleModal.customerPhone
                    ? ` (${detailScheduleModal.customerPhone})`
                    : ''}
                </p>
                {detailScheduleModal.salesPersonName && (
                  <p className="text-[11px] text-slate-500">
                    PIC Sales: {detailScheduleModal.salesPersonName}
                  </p>
                )}
              </div>

              <div className="text-right space-y-1.5">
                <StatusBadge
                  label={
                    detailScheduleModal.status === 'COMPLETED'
                      ? 'Selesai'
                      : detailScheduleModal.status === 'ONGOING'
                      ? 'Berlangsung'
                      : 'Terjadwal'
                  }
                  tone={
                    detailScheduleModal.status === 'COMPLETED'
                      ? 'success'
                      : detailScheduleModal.status === 'ONGOING'
                      ? 'info'
                      : 'warning'
                  }
                />
                <p className="font-mono text-slate-500 text-[11px]">
                  Dikonversi: {detailScheduleModal.scheduleDate}
                </p>
              </div>
            </div>

            {/* Jadwal & Lokasi Lengkap */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
                <h4 className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Jadwal &amp; Kapasitas Acara
                </h4>
                <p>
                  <strong>Tanggal:</strong>{' '}
                  <span className="font-mono">
                    {detailScheduleModal.eventStartDate || '-'}
                    {detailScheduleModal.eventEndDate &&
                    detailScheduleModal.eventEndDate !== detailScheduleModal.eventStartDate
                      ? ` s.d. ${detailScheduleModal.eventEndDate}`
                      : ''}
                  </span>
                </p>
                <p>
                  <strong>Waktu:</strong>{' '}
                  <span className="font-mono">
                    {detailScheduleModal.eventStartTime || '--:--'} -{' '}
                    {detailScheduleModal.eventEndTime || '--:--'}
                  </span>
                  {detailScheduleModal.eventDuration
                    ? ` (${detailScheduleModal.eventDuration})`
                    : ''}
                </p>
                <p>
                  <strong>Jumlah Peserta:</strong>{' '}
                  {detailScheduleModal.eventParticipantCount !== '' &&
                  detailScheduleModal.eventParticipantCount !== undefined
                    ? `${detailScheduleModal.eventParticipantCount} Orang`
                    : '-'}
                </p>
              </div>

              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
                <h4 className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Venue &amp; Alamat Lokasi
                </h4>
                <p>
                  <strong>Venue:</strong> {detailScheduleModal.projectLocation || '-'}
                </p>
                <p>
                  <strong>Alamat Lengkap:</strong>{' '}
                  {[
                    detailScheduleModal.eventAddressDetail,
                    detailScheduleModal.eventVillage
                      ? `Desa/Kel. ${detailScheduleModal.eventVillage}`
                      : '',
                    detailScheduleModal.eventDistrict
                      ? `Kec. ${detailScheduleModal.eventDistrict}`
                      : '',
                    detailScheduleModal.eventRegency,
                    detailScheduleModal.eventProvince,
                    detailScheduleModal.eventPostalCode,
                  ]
                    .filter(Boolean)
                    .join(', ') ||
                    detailScheduleModal.customerAddress ||
                    '-'}
                </p>
                {detailScheduleModal.eventLocationNotes && (
                  <p className="text-slate-600">
                    <strong>Catatan Lokasi:</strong> {detailScheduleModal.eventLocationNotes}
                  </p>
                )}
              </div>
            </div>

            {/* Daftar Item / Layanan Transaksi */}
            {Array.isArray(detailScheduleModal.items) && detailScheduleModal.items.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  Daftar Produk &amp; Layanan Transaksi
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-500">
                      <tr>
                        <th className="p-2.5 w-10">No</th>
                        <th className="p-2.5">Produk / Layanan</th>
                        <th className="p-2.5 text-center">Qty</th>
                        <th className="p-2.5 text-right">Harga Satuan</th>
                        <th className="p-2.5 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailScheduleModal.items.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="p-2.5 font-mono text-slate-500">{idx + 1}</td>
                          <td className="p-2.5">
                            <span className="font-medium text-slate-900 block">{it.itemName}</span>
                            {it.productCode && (
                              <span className="font-mono text-[10px] text-slate-400">
                                {it.productCode}
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-center font-mono">
                            {it.quantity} {it.unit}
                          </td>
                          <td className="p-2.5 text-right font-mono">
                            Rp {Number(it.unitPrice || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="p-2.5 text-right font-mono font-semibold text-[#0D5C7A]">
                            Rp {Number(it.subtotal || 0).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Ringkasan Transaksi & Catatan */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#E6F4FA] border border-sky-200 p-3.5">
              <div className="space-y-0.5 text-[11px] text-slate-600">
                <div>
                  Metode Pembayaran:{' '}
                  <strong className="text-slate-900">
                    {detailScheduleModal.paymentMethod || 'Transfer Bank'}
                  </strong>
                </div>
                {(detailScheduleModal.scheduleNotes || detailScheduleModal.customerNotes) && (
                  <div>
                    Catatan:{' '}
                    <span className="text-slate-800">
                      {[detailScheduleModal.scheduleNotes, detailScheduleModal.customerNotes]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                )}
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-[#0D5C7A] block">
                  Total Nilai Transaksi
                </span>
                <span className="text-sm font-mono font-bold text-[#0D5C7A]">
                  Rp {Number(detailScheduleModal.totalAmount || 0).toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* KALENDER VIEW */}
      {pageId === 'ops-kalender' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Pengingat Kalender Acara
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth((prev) => {
                        const d = new Date(prev.year, prev.month - 1, 1);
                        return { year: d.getFullYear(), month: d.getMonth() };
                      })
                    }
                    className="p-1 rounded hover:bg-slate-100 text-slate-500"
                    title="Bulan Sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-semibold px-2 text-slate-800 capitalize min-w-[115px] text-center">
                    {calendarMonthLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth((prev) => {
                        const d = new Date(prev.year, prev.month + 1, 1);
                        return { year: d.getFullYear(), month: d.getMonth() };
                      })
                    }
                    className="p-1 rounded hover:bg-slate-100 text-slate-500"
                    title="Bulan Berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-7 text-center font-semibold text-[11px] uppercase text-slate-400">
                  <span>Mon</span>
                  <span>Tue</span>
                  <span>Wed</span>
                  <span>Thu</span>
                  <span>Fri</span>
                  <span>Sat</span>
                  <span>Sun</span>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center text-xs">
                  {calendarCells.map((cell) => {
                    const isSelected = selectedCalendarDate === cell.dateStr;
                    const hasEvents = cell.events.length > 0;
                    const todayStr = new Date().toISOString().slice(0, 10);
                    const isToday = cell.dateStr === todayStr;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() =>
                          setSelectedCalendarDate((prev) =>
                            prev === cell.dateStr ? null : cell.dateStr
                          )
                        }
                        className={`h-9 flex flex-col items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#E6F4FA] text-[#0D5C7A] font-bold border border-sky-300'
                            : isToday
                            ? 'border border-sky-200 text-[#0D5C7A] font-semibold hover:bg-sky-50'
                            : !cell.isCurrentMonth
                            ? 'text-slate-300 hover:bg-slate-50'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                        title={
                          hasEvents
                            ? `${cell.events.length} acara pada ${cell.dateStr}`
                            : cell.dateStr
                        }
                      >
                        <span>{cell.dayNum}</span>
                        {hasEvents && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                              isSelected ? 'bg-[#0D5C7A]' : 'bg-rose-500'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {selectedCalendarDate
                      ? `Jadwal Acara Tanggal ${selectedCalendarDate}`
                      : 'Jadwal Acara Mendatang'}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {loadingSchedules
                      ? 'Memuat jadwal acara...'
                      : `${calendarVisibleEvents.length} Acara Terjadwal dari Konversi Faktur`}
                  </p>
                </div>
                {selectedCalendarDate && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedCalendarDate(null)}
                  >
                    Tampilkan Semua
                  </Button>
                )}
              </div>

              {loadingSchedules ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Memuat daftar jadwal acara...
                </div>
              ) : calendarVisibleEvents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 px-4 text-center text-xs text-slate-500">
                  {selectedCalendarDate
                    ? `Tidak ada jadwal acara pada tanggal ${selectedCalendarDate}.`
                    : 'Belum ada jadwal acara. Konversikan faktur pelanggan Event yang sudah dicetak dari menu Print Faktur.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {calendarVisibleEvents.map((sch) => {
                    const targetDateStr = sch.eventStartDate || sch.scheduleDate;
                    const parsedDate = targetDateStr
                      ? new Date(`${targetDateStr}T00:00:00`)
                      : new Date();
                    const monthShort = parsedDate
                      .toLocaleDateString('id-ID', { month: 'short' })
                      .toUpperCase();
                    const dayTwoDigit = String(parsedDate.getDate()).padStart(2, '0');
                    const fullDateLabel = parsedDate.toLocaleDateString('id-ID', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                    });

                    const todayStart = new Date();
                    todayStart.setHours(0, 0, 0, 0);
                    const diffDays = Math.round(
                      (parsedDate.getTime() - todayStart.getTime()) / (24 * 3600 * 1000)
                    );
                    const countdownLabel =
                      diffDays > 0
                        ? `H-${diffDays}`
                        : diffDays === 0
                        ? 'Hari Ini'
                        : 'Selesai';

                    return (
                      <div
                        key={sch.id}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-4 hover:border-[#0D5C7A] transition-colors"
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex flex-col items-center justify-center font-mono shrink-0">
                            <span className="text-[9px] font-bold uppercase">{monthShort}</span>
                            <span className="text-base font-bold leading-none">{dayTwoDigit}</span>
                          </div>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#E6F4FA] text-[#0D5C7A] rounded border border-sky-200">
                                {sch.code}
                              </span>
                              <h4 className="text-xs font-bold text-slate-900">
                                {sch.eventTitle}
                              </h4>
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-rose-100 text-rose-700 rounded">
                                {countdownLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
                              <span>{fullDateLabel}</span>
                              {(sch.eventStartTime || sch.eventEndTime) && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono text-slate-500 flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    {sch.eventStartTime || '--:--'} - {sch.eventEndTime || '--:--'}
                                  </span>
                                </>
                              )}
                              {sch.eventParticipantCount !== '' &&
                                sch.eventParticipantCount !== undefined && (
                                  <>
                                    <span>·</span>
                                    <span className="text-slate-500 flex items-center gap-1">
                                      <Users className="w-3 h-3" /> {sch.eventParticipantCount} Pax
                                    </span>
                                  </>
                                )}
                            </p>
                            <p className="text-[11px] text-slate-500 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#0D5C7A]" />
                              {[sch.projectLocation, sch.eventRegency, sch.eventProvince]
                                .filter(Boolean)
                                .join(', ') || sch.customerAddress || '-'}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDetailScheduleModal(sch)}
                        >
                          Lihat Detail →
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* JADWAL VIEW (LIST ONLY + AKSI DETAIL, TANPA TOMBOL TAMBAH JADWAL) */}
      {pageId === 'ops-jadwal' && (
        <div className="space-y-4">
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
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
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
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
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
                  placeholder="Cari no jadwal (BK...), ref faktur, ref reserve, pelanggan, event, atau venue..."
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
                  <option value="SCHEDULED">Terjadwal</option>
                  <option value="ONGOING">Berlangsung</option>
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

          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-12">NO</th>
                    <th className="px-4 py-3">NO JADWAL</th>
                    <th className="px-4 py-3">REF TRANSAKSI</th>
                    <th className="px-4 py-3">TANGGAL &amp; JAM</th>
                    <th className="px-4 py-3">PELANGGAN &amp; EVENT</th>
                    <th className="px-4 py-3">VENUE / LOKASI</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingSchedules ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar jadwal acara...
                      </td>
                    </tr>
                  ) : filteredSchedules.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Belum ada jadwal acara. Konversikan faktur pelanggan Event yang sudah dicetak melalui menu Print Faktur.
                      </td>
                    </tr>
                  ) : (
                    filteredSchedules.slice(0, pageSize).map((sch, idx) => (
                      <tr key={sch.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                        <td className="px-4 py-3 font-mono-tabular font-semibold text-[#0D5C7A] whitespace-nowrap">
                          {sch.code}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          <span className="block font-semibold text-slate-800">
                            {sch.invoiceCode}
                          </span>
                          <span className="text-slate-500">
                            {[sch.orderCode, sch.quotationCode].filter(Boolean).join(' • ') || '-'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                          <span className="block font-semibold">
                            {sch.eventStartDate || sch.scheduleDate}
                            {sch.eventEndDate &&
                            sch.eventEndDate !== (sch.eventStartDate || sch.scheduleDate)
                              ? ` s.d. ${sch.eventEndDate}`
                              : ''}
                          </span>
                          {(sch.eventStartTime || sch.eventEndTime) && (
                            <span className="text-[11px] text-slate-500">
                              {sch.eventStartTime || '--:--'} - {sch.eventEndTime || '--:--'}
                              {sch.eventDuration ? ` (${sch.eventDuration})` : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-slate-900 block">
                            {sch.eventTitle}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {sch.companyName || sch.clientName}
                            {sch.customerContactName ? ` • PIC: ${sch.customerContactName}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium text-slate-800 block">
                            {sch.projectLocation || '-'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {[sch.eventRegency, sch.eventProvince].filter(Boolean).join(', ') ||
                              sch.customerAddress ||
                              '-'}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge
                            label={
                              sch.status === 'COMPLETED'
                                ? 'Selesai'
                                : sch.status === 'ONGOING'
                                ? 'Berlangsung'
                                : 'Terjadwal'
                            }
                            tone={
                              sch.status === 'COMPLETED'
                                ? 'success'
                                : sch.status === 'ONGOING'
                                ? 'info'
                                : 'warning'
                            }
                          />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setDetailScheduleModal(sch)}
                            className="px-2.5 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors"
                            title="Lihat Detail Jadwal"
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

            <div className="px-4 py-3 border-t border-slate-200 bg-white text-xs text-slate-500">
              Menampilkan{' '}
              <strong className="text-slate-800">
                {filteredSchedules.length === 0 ? 0 : 1} –{' '}
                {Math.min(pageSize, filteredSchedules.length)}
              </strong>{' '}
              dari <strong className="text-slate-800">{filteredSchedules.length}</strong> jadwal
            </div>
          </div>
        </div>
      )}

      {/* RESOURCE VIEW */}
      {pageId === 'ops-resource' && (
        <ResourcePanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          schedules={schedules}
          loadingSchedules={loadingSchedules}
          onRefreshSchedules={loadSchedules}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
          onViewScheduleDetail={(scheduleId) => {
            const found = schedules.find((s) => s.id === scheduleId);
            if (found) setDetailScheduleModal(found);
          }}
        />
      )}

      {/* PENYELESAIAN LAYANAN & BERITA ACARA VIEW (LIST ONLY + AKSI SELESAI) */}
      {pageId === 'ops-penyelesaian' && (
        <ServiceCompletionPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onRefreshSchedules={loadSchedules}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {/* SUBMENU OPS LAINNYA (Check-in) */}
      {pageId !== 'ops-kalender' &&
        pageId !== 'ops-jadwal' &&
        pageId !== 'ops-resource' &&
        pageId !== 'ops-penyelesaian' && (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2 shadow-xs">
            <p className="text-sm font-semibold text-slate-800">{meta.title}</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {meta.subtitle}. Data acara yang telah dijadwalkan melalui konversi Faktur akan terintegrasi pada modul operasional ini.
            </p>
          </div>
        )}
    </div>
  );
}
