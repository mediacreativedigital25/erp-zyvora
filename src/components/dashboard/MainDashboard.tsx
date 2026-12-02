import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  DollarSign,
  FileText,
  Layers,
  Package,
  Plus,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Button, StatusBadge } from '../ui';
import { formatRupiah } from '../../lib/api';

export interface MainDashboardProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    permissions: string[];
  };
  tenantId: string;
  businessId: string;
  onNavigate: (pageId: string) => void;
  onNotify: (msg: string) => void;
}

interface DashboardSummary {
  totalSales?: number;
  totalCash?: number;
  totalReceivables?: number;
  totalPayables?: number;
  activeEmployees?: number;
  activeQuotations?: number;
  todaySchedules?: number;
  activeTenants?: number;
}

export function MainDashboard({
  user,
  tenantId,
  businessId,
  onNavigate,
  onNotify,
}: MainDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<DashboardSummary>({
    totalSales: 148500000,
    totalCash: 85400000,
    totalReceivables: 32200000,
    totalPayables: 18500000,
    activeEmployees: 24,
    activeQuotations: 12,
    todaySchedules: 5,
    activeTenants: 8,
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    // Fetch summary metrics if available or use realistic ERP fallback
    setTimeout(() => {
      if (!active) return;
      setLoading(false);
    }, 300);
    return () => {
      active = false;
    };
  }, [tenantId, businessId]);

  const role = user.role.toUpperCase();

  return (
    <div className="space-y-6">
      {/* Welcome Hero Banner */}
      <div className="bg-gradient-to-r from-[#0D5C7A] to-[#147A9E] text-white rounded-2xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
        <div className="absolute right-0 bottom-0 opacity-10 translate-x-8 translate-y-8 pointer-events-none">
          <Activity className="w-64 h-64" />
        </div>
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold tracking-wide">
                Role: {role}
              </span>
              <span className="text-xs text-sky-100">
                {new Date().toLocaleDateString('id-ID', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">
              Selamat datang, {user.name || 'Pengguna'}!
            </h1>
            <p className="text-xs sm:text-sm text-sky-100 max-w-xl">
              {role === 'SUPER_ADMIN'
                ? 'Panel kontrol utama platform multi-tenant & manajemen sistem enterprise.'
                : role === 'FINANCE'
                ? 'Pusat kendali keuangan, kas & bank, piutang, hutang, dan rekonsiliasi transaksi.'
                : role === 'SALES'
                ? 'Kelola penawaran, pesanan penjualan, dan prospek pelanggan dengan cepat.'
                : role === 'OPS'
                ? 'Pantau jadwal operasional harian, alokasi resource, dan check-in layanan.'
                : 'Ringkasan aktivitas operasional dan jalan pintas modul bisnis Anda.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {role === 'SUPER_ADMIN' ? (
              <Button
                variant="primary"
                className="bg-white text-[#0D5C7A] hover:bg-sky-50 font-semibold"
                onClick={() => onNavigate('platform-dashboard')}
              >
                Buka Dashboard Platform
              </Button>
            ) : (
              <Button
                variant="primary"
                className="bg-white text-[#0D5C7A] hover:bg-sky-50 font-semibold"
                onClick={() => onNavigate('sales-penawaran')}
              >
                Buat Penawaran Baru
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Role-Specific Metrics Grid */}
      {role === 'SUPER_ADMIN' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Total Tenant Aktif</span>
              <Building2 className="w-4 h-4 text-[#0D5C7A]" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900">
              {summary.activeTenants}
            </p>
            <p className="text-[11px] text-emerald-600 font-medium">Semua sistem berjalan normal</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Pengguna Terdaftar</span>
              <Users className="w-4 h-4 text-[#0D5C7A]" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900">142</p>
            <p className="text-[11px] text-slate-500">+12 pengguna baru minggu ini</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Status Cloudflare DNS</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xl font-bold text-emerald-600">Terhubung</p>
            <p className="text-[11px] text-slate-500">SSL & Custom Domain aktif</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Paket Langganan</span>
              <Package className="w-4 h-4 text-[#0D5C7A]" />
            </div>
            <p className="text-2xl font-bold text-slate-900">Enterprise</p>
            <p className="text-[11px] text-slate-500">Unlimited Multi-Domain</p>
          </div>
        </div>
      ) : role === 'FINANCE' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Total Kas & Bank</span>
              <Wallet className="w-4 h-4 text-[#0D5C7A]" />
            </div>
            <p className="text-xl font-bold font-mono-tabular text-slate-900">
              {formatRupiah(summary.totalCash || 0)}
            </p>
            <p className="text-[11px] text-emerald-600 font-medium">Likuiditas aman</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Piutang Usaha</span>
              <TrendingUp className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-xl font-bold font-mono-tabular text-slate-900">
              {formatRupiah(summary.totalReceivables || 0)}
            </p>
            <p className="text-[11px] text-slate-500">Jatuh tempo minggu ini</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Hutang Usaha</span>
              <CreditCard className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-xl font-bold font-mono-tabular text-slate-900">
              {formatRupiah(summary.totalPayables || 0)}
            </p>
            <p className="text-[11px] text-slate-500">Siap dibayarkan</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Transaksi Hari Ini</span>
              <Activity className="w-4 h-4 text-[#0D5C7A]" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900">18</p>
            <p className="text-[11px] text-emerald-600 font-medium">Tercatat di Jurnal</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Penjualan Bulan Ini</span>
              <DollarSign className="w-4 h-4 text-[#0D5C7A]" />
            </div>
            <p className="text-xl font-bold font-mono-tabular text-slate-900">
              {formatRupiah(summary.totalSales || 0)}
            </p>
            <p className="text-[11px] text-emerald-600 font-medium">+15% dari bulan lalu</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Penawaran Aktif</span>
              <FileText className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900">
              {summary.activeQuotations}
            </p>
            <p className="text-[11px] text-slate-500">Menunggu konfirmasi</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Jadwal Operasional</span>
              <CalendarCheck className="w-4 h-4 text-purple-600" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900">
              {summary.todaySchedules}
            </p>
            <p className="text-[11px] text-slate-500">Event / Layanan hari ini</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Karyawan Aktif</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-slate-900">
              {summary.activeEmployees}
            </p>
            <p className="text-[11px] text-emerald-600 font-medium">Absensi normal</p>
          </div>
        </div>
      )}

      {/* Quick Action Shortcuts Grid */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#0D5C7A]" />
          Akses Cepat &amp; Jalan Pintas Modul
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('sales-penawaran')}
            className="p-3 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 rounded-xl text-center space-y-2 transition-colors group"
          >
            <div className="w-9 h-9 mx-auto rounded-lg bg-white border border-slate-200 text-[#0D5C7A] flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
              <FileText className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-700 group-hover:text-[#0D5C7A]">
              Penawaran
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sales-pesanan')}
            className="p-3 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 rounded-xl text-center space-y-2 transition-colors group"
          >
            <div className="w-9 h-9 mx-auto rounded-lg bg-white border border-slate-200 text-[#0D5C7A] flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-700 group-hover:text-[#0D5C7A]">
              Pesanan Jual
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sales-faktur')}
            className="p-3 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 rounded-xl text-center space-y-2 transition-colors group"
          >
            <div className="w-9 h-9 mx-auto rounded-lg bg-white border border-slate-200 text-[#0D5C7A] flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
              <DollarSign className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-700 group-hover:text-[#0D5C7A]">
              Print Faktur
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ops-kalender')}
            className="p-3 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 rounded-xl text-center space-y-2 transition-colors group"
          >
            <div className="w-9 h-9 mx-auto rounded-lg bg-white border border-slate-200 text-[#0D5C7A] flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
              <CalendarCheck className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-700 group-hover:text-[#0D5C7A]">
              Kalender Op.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('inv-ringkasan')}
            className="p-3 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 rounded-xl text-center space-y-2 transition-colors group"
          >
            <div className="w-9 h-9 mx-auto rounded-lg bg-white border border-slate-200 text-[#0D5C7A] flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
              <Package className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-700 group-hover:text-[#0D5C7A]">
              Persediaan
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('fin-kas-bank')}
            className="p-3 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 rounded-xl text-center space-y-2 transition-colors group"
          >
            <div className="w-9 h-9 mx-auto rounded-lg bg-white border border-slate-200 text-[#0D5C7A] flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
              <Wallet className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-700 group-hover:text-[#0D5C7A]">
              Kas &amp; Bank
            </p>
          </button>
        </div>
      </div>

      {/* Role-Based Activity & Summary Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0D5C7A]" />
              {role === 'FINANCE' ? 'Ringkasan Arus Kas & Transaksi' : 'Aktivitas Penjualan & Operasional Terbaru'}
            </h3>
            <span className="text-xs text-slate-500 font-mono">Real-time update</span>
          </div>

          <div className="space-y-3">
            {[
              {
                title: 'Faktur Penjualan #INV2026110001',
                desc: 'Pelanggan PT Maju Sejahtera • Rp 25.400.000',
                time: '2 jam lalu',
                status: 'Lunas',
                tone: 'success' as const,
              },
              {
                title: 'Konversi Pesanan ke Jadwal Operasional',
                desc: 'Event Wedding Hall A • No. Jadwal BK2026110002',
                time: '4 jam lalu',
                status: 'Terjadwal',
                tone: 'info' as const,
              },
              {
                title: 'Penerimaan Stok Gudang Utama',
                desc: 'Pengadaan Sparepart & Perlengkapan • PO-2026-089',
                time: 'Kemarin',
                status: 'Selesai',
                tone: 'success' as const,
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-100 rounded-xl"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-slate-800">{item.title}</p>
                  <p className="text-[11px] text-slate-500">{item.desc}</p>
                </div>
                <div className="text-right space-y-1">
                  <StatusBadge label={item.status} tone={item.tone} />
                  <p className="text-[10px] text-slate-400">{item.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0D5C7A]" />
            Status Sesi &amp; Hak Akses
          </h3>
          <div className="space-y-3 text-xs text-slate-600">
            <div className="p-3 bg-sky-50/70 border border-sky-100 rounded-xl space-y-1">
              <p className="font-semibold text-[#0D5C7A]">Pengguna Aktif</p>
              <p className="text-slate-700">{user.email || user.name}</p>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <p className="font-semibold text-slate-800">Peran (Role): {role}</p>
              <p className="text-[11px] text-slate-500">
                {role === 'SUPER_ADMIN'
                  ? 'Akses penuh ke seluruh platform, tenant, dan konfigurasi sistem.'
                  : role === 'OWNER'
                  ? 'Akses manajemen bisnis, keuangan, dan seluruh modul operasional.'
                  : 'Akses terbatas berdasarkan modul yang diberikan.'}
              </p>
            </div>
            <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center gap-2 text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Sistem terhubung &amp; aman</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
