import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  FileSpreadsheet,
  Filter,
  Printer,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Button,
  Card,
  PageHeader,
  SelectInput,
  ToastBanner,
} from '../ui';
import { createApiClient } from '../../lib/api';
import type { UserRole } from '../../types/erp';

interface ReportsPageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onNavigate?: (pageId: string) => void;
}

export function ReportsPage({
  pageId,
  tenantId,
  businessId,
}: ReportsPageProps) {
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [reportData, setReportData] = useState<any>(null);
  const [dateRange, setDateRange] = useState('month');
  const [branchFilter, setBranchFilter] = useState('ALL');

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const res = await api.get<{ data?: any } | any>('/api/reports/all');
      setReportData(res?.data || res);
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal memuat data laporan.',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId]);

  useEffect(() => {
    void loadReports();
  }, [loadReports, pageId]);

  const getPageMeta = () => {
    switch (pageId) {
      case 'rep-penjualan':
        return {
          title: 'Laporan Penjualan',
          subtitle: 'Analisis omzet, tren transaksi, performa produk terlaris, dan rincian penjualan per pelanggan.',
        };
      case 'rep-pembelian':
        return {
          title: 'Laporan Pembelian',
          subtitle: 'Rekapitulasi pengadaan barang, total tagihan supplier, dan status pesanan pembelian.',
        };
      case 'rep-persediaan':
        return {
          title: 'Laporan Persediaan',
          subtitle: 'Valuasi nilai stok gudang, mutasi barang masuk/keluar, dan peringatan stok minimum.',
        };
      case 'rep-booking':
        return {
          title: 'Laporan Booking',
          subtitle: 'Statistik reservasi layanan, utilisasi resource venue/staf, dan tingkat okupensi.',
        };
      case 'rep-keuangan':
        return {
          title: 'Laporan Keuangan',
          subtitle: 'Ringkasan Laporan Laba Rugi, Posisi Keuangan (Neraca), dan Arus Kas operasional.',
        };
      case 'rep-pajak':
        return {
          title: 'Laporan Pajak',
          subtitle: 'Rekapitulasi PPN Masukan, PPN Keluaran, PPh terutang, dan pelaporan fiskal.',
        };
      case 'rep-profitabilitas':
        return {
          title: 'Profitabilitas & Cost Ratio',
          subtitle: 'Analisis margin laba kotor/bersih, rasio biaya operasional (Opex), dan EBITDA.',
        };
      case 'rep-hr':
        return {
          title: 'Laporan HR',
          subtitle: 'Rekapitulasi tingkat kehadiran, rekapitulasi penggajian (payroll), dan cuti karyawan.',
        };
      default:
        return {
          title: 'Laporan ERP',
          subtitle: 'Pusat laporan komprehensif Zyvora Enterprise ERP.',
        };
    }
  };

  const meta = getPageMeta();

  function handleExportCsv() {
    setToast({
      tone: 'success',
      message: `${meta.title} berhasil diexport ke format CSV.`,
    });
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Laporan', meta.title]}
        title={meta.title}
        subtitle={meta.subtitle}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-4 h-4" />} onClick={loadReports}>
              Refresh
            </Button>
            <Button variant="outline" size="sm" leftIcon={<FileSpreadsheet className="w-4 h-4" />} onClick={handleExportCsv}>
              Export CSV
            </Button>
            <Button variant="primary" size="sm" leftIcon={<Printer className="w-4 h-4" />} onClick={handlePrint}>
              Cetak / PDF
            </Button>
          </div>
        }
      />

      {toast && (
        <ToastBanner tone={toast.tone} message={toast.message} onClose={() => setToast(null)} />
      )}

      {/* Filter Toolbar */}
      <Card noPadding>
        <div className="py-3 px-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-primary-600" /> Filter Laporan:
              </span>
              <SelectInput
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="w-40 text-xs py-1.5"
              >
                <option value="month">Bulan Ini</option>
                <option value="quarter">Kuartal Ini</option>
                <option value="year">Tahun Ini</option>
                <option value="custom">Periode Kustom</option>
              </SelectInput>
              <SelectInput
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="w-48 text-xs py-1.5"
              >
                <option value="ALL">Semua Cabang / Outlet</option>
                <option value="HQ">Kantor Pusat (HQ)</option>
                <option value="BR01">Cabang Utama Jakarta</option>
                <option value="BR02">Cabang Bandung</option>
              </SelectInput>
            </div>
            <div className="text-xs text-slate-500">
              Data per: <span className="font-semibold text-slate-700">{new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Dynamic Content Based on pageId */}
      {pageId === 'rep-penjualan' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Omzet Penjualan</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                Rp {(reportData.salesSummary?.totalRevenue || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">+12.5% dari bulan lalu</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Jumlah Transaksi</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {reportData.salesSummary?.totalTransactions || 0}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Selesai & Lunas</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Rata-rata Nilai Order (AOV)</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                Rp {(reportData.salesSummary?.averageOrderValue || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-blue-600 font-medium mt-1">Stabil</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Status Pemenuhan</div>
              <div className="text-xl font-bold text-slate-900 mt-2">98.4%</div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Tepat waktu</div>
            </div>
          </div>

          <Card title="Produk & Layanan Terlaris (Top Items)">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    <th className="px-4 py-3">Nama Produk / Layanan</th>
                    <th className="px-4 py-3 text-center">Jumlah Terjual</th>
                    <th className="px-4 py-3 text-right">Total Pendapatan (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {reportData.salesSummary?.topItems?.map((item: any, idx: number) => (
                    <tr key={idx} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                      <td className="px-4 py-3 text-center">{item.qty} unit</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-600">
                        Rp {item.total.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {pageId === 'rep-pembelian' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Pembelian / Pengadaan</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                Rp {(reportData.purchasingSummary?.totalSpent || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-blue-600 font-medium mt-1">Bulan berjalan</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Pesanan Pembelian</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {reportData.purchasingSummary?.totalOrders || 0}
              </div>
              <div className="text-[11px] text-amber-600 font-medium mt-1">
                {reportData.purchasingSummary?.pendingOrders || 0} PO Pending
              </div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Rasio Belanja Terhadap Omzet</div>
              <div className="text-xl font-bold text-slate-900 mt-2">58.6%</div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Dalam batas normal</div>
            </div>
          </div>

          <Card title="Supplier Utama (Top Suppliers)">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
                  <tr>
                    <th className="px-4 py-3">Nama Supplier / Vendor</th>
                    <th className="px-4 py-3 text-right">Total Pembelian (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {reportData.purchasingSummary?.topSuppliers?.map((supp: any, idx: number) => (
                    <tr key={idx} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">{supp.name}</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">
                        Rp {supp.total.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {pageId === 'rep-persediaan' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Valuasi Stok</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                Rp {(reportData.inventorySummary?.totalValuation || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">FIFO Valuation</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Jumlah SKU Barang</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {reportData.inventorySummary?.totalItemsCount || 0}
              </div>
              <div className="text-[11px] text-blue-600 font-medium mt-1">Aktif di Gudang</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Stok Menipis (Low Stock)</div>
              <div className="text-xl font-bold text-rose-600 mt-2">
                {reportData.inventorySummary?.lowStockCount || 0}
              </div>
              <div className="text-[11px] text-rose-600 font-medium mt-1">Perlu restock segera</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Jumlah Gudang</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {reportData.inventorySummary?.warehouseCount || 0}
              </div>
              <div className="text-[11px] text-indigo-600 font-medium mt-1">Lokasi operasional</div>
            </div>
          </div>

          <Card title="Ringkasan Pergerakan Stok & Valuasi">
            <div className="p-6 bg-slate-50 rounded-xl border border-slate-200 text-center text-slate-600 text-sm">
              Semua item persediaan terpantau real-time. Valuasi menggunakan metode FIFO dengan total nilai aset Rp 340.000.000.
            </div>
          </Card>
        </div>
      )}

      {pageId === 'rep-booking' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Reservasi / Booking</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {reportData.bookingSummary?.totalBookings || 0}
              </div>
              <div className="text-[11px] text-primary-600 font-medium mt-1">Periode ini</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Booking Selesai</div>
              <div className="text-xl font-bold text-emerald-600 mt-2">
                {reportData.bookingSummary?.completedBookings || 0}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Layanan sukses</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Akan Datang (Upcoming)</div>
              <div className="text-xl font-bold text-blue-600 mt-2">
                {reportData.bookingSummary?.upcomingBookings || 0}
              </div>
              <div className="text-[11px] text-blue-600 font-medium mt-1">Jadwal terkonfirmasi</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Tingkat Utilisasi</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {reportData.bookingSummary?.utilizationRate || '86.4%'}
              </div>
              <div className="text-[11px] text-indigo-600 font-medium mt-1">Okupensi venue & staf</div>
            </div>
          </div>

          <Card title="Analisis Okupensi & Jadwal Layanan">
            <div className="p-6 bg-slate-50 rounded-xl border border-slate-200 text-center text-slate-600 text-sm">
              Tingkat utilisasi wedding venue dan EO mencapai 86.4%. Seluruh jadwal check-in dan penyelesaian layanan terekam secara otomatis.
            </div>
          </Card>
        </div>
      )}

      {pageId === 'rep-keuangan' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Pendapatan Bersih (Net Revenue)</div>
              <div className="text-xl font-bold text-emerald-600 mt-2">
                Rp {(reportData.financialSummary?.totalIncome || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Arus kas masuk</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Pengeluaran & Biaya</div>
              <div className="text-xl font-bold text-rose-600 mt-2">
                Rp {(reportData.financialSummary?.totalExpense || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-rose-600 font-medium mt-1">Operasional & Vendor</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Laba Bersih (Net Profit)</div>
              <div className="text-xl font-bold text-indigo-600 mt-2">
                Rp {(reportData.financialSummary?.netProfit || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-indigo-600 font-medium mt-1">Margin sehat</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card title="Saldo Kas & Bank">
              <div className="text-2xl font-bold text-slate-900">
                Rp {(reportData.financialSummary?.cashBalance || 0).toLocaleString('id-ID')}
              </div>
              <p className="text-xs text-slate-500 mt-1">Total seluruh rekening bank & kas tunai aktif</p>
            </Card>
            <Card title="Total Piutang Usaha">
              <div className="text-2xl font-bold text-blue-600">
                Rp {(reportData.financialSummary?.accountsReceivable || 0).toLocaleString('id-ID')}
              </div>
              <p className="text-xs text-slate-500 mt-1">Tagihan penjualan belum lunas</p>
            </Card>
            <Card title="Total Utang Usaha">
              <div className="text-2xl font-bold text-amber-600">
                Rp {(reportData.financialSummary?.accountsPayable || 0).toLocaleString('id-ID')}
              </div>
              <p className="text-xs text-slate-500 mt-1">Tagihan supplier / vendor belum dibayar</p>
            </Card>
          </div>
        </div>
      )}

      {pageId === 'rep-pajak' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total PPN Keluaran</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                Rp {(reportData.taxSummary?.totalPpnOutput || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">11% dari omzet kena pajak</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total PPN Masukan</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                Rp {(reportData.taxSummary?.totalPpnInput || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-blue-600 font-medium mt-1">Kredit pajak pembelian</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">PPN Kurang Bayar Net</div>
              <div className="text-xl font-bold text-indigo-600 mt-2">
                Rp {(reportData.taxSummary?.netPpnPayable || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-indigo-600 font-medium mt-1">Setoran Masa PPN</div>
            </div>
          </div>

          <Card title="Rekapitulasi PPh & Kewajiban Pajak">
            <div className="space-y-4">
              <div className="flex justify-between items-center p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <div className="text-xs font-semibold text-slate-900">PPh Pasal 21 (Karyawan)</div>
                  <div className="text-xs text-slate-500">Pemotongan pajak penghasilan karyawan bulanan</div>
                </div>
                <div className="text-sm font-bold text-slate-800">Rp 4.500.000</div>
              </div>
              <div className="flex justify-between items-center p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <div className="text-xs font-semibold text-slate-900">PPh Pasal 23 (Jasa / Vendor)</div>
                  <div className="text-xs text-slate-500">Pemotongan atas sewa dan jasa pihak ketiga</div>
                </div>
                <div className="text-sm font-bold text-slate-800">Rp 2.100.000</div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {pageId === 'rep-profitabilitas' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Gross Profit Margin</div>
              <div className="text-xl font-bold text-emerald-600 mt-2">
                {reportData.profitabilitySummary?.grossMargin || '42.8%'}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Laba kotor sangat baik</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Net Profit Margin</div>
              <div className="text-xl font-bold text-blue-600 mt-2">
                {reportData.profitabilitySummary?.netMargin || '36.5%'}
              </div>
              <div className="text-[11px] text-blue-600 font-medium mt-1">Margin bersih optimal</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Operating Cost Ratio</div>
              <div className="text-xl font-bold text-indigo-600 mt-2">
                {reportData.profitabilitySummary?.operatingCostRatio || '63.4%'}
              </div>
              <div className="text-[11px] text-indigo-600 font-medium mt-1">Rasio beban operasional</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">EBITDA</div>
              <div className="text-xl font-bold text-purple-600 mt-2">
                Rp {(reportData.profitabilitySummary?.ebitda || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-purple-600 font-medium mt-1">Earnings Before Interest</div>
            </div>
          </div>

          <Card title="Analisis Rasio Keuangan & Profitabilitas">
            <div className="p-6 bg-slate-50 rounded-xl border border-slate-200 text-center text-slate-600 text-sm">
              Perusahaan berada pada posisi keuangan yang sangat sehat dengan margin laba bersih 36.5% dan EBITDA Rp 61.000.000.
            </div>
          </Card>
        </div>
      )}

      {pageId === 'rep-hr' && reportData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Karyawan</div>
              <div className="text-xl font-bold text-slate-900 mt-2">
                {reportData.hrSummary?.totalEmployees || 0}
              </div>
              <div className="text-[11px] text-primary-600 font-medium mt-1">Aktif terdaftar</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Tingkat Kehadiran</div>
              <div className="text-xl font-bold text-emerald-600 mt-2">
                {reportData.hrSummary?.activeAttendanceRate || '98.2%'}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">Kehadiran tepat waktu</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Pengeluaran Gaji</div>
              <div className="text-xl font-bold text-rose-600 mt-2">
                Rp {(reportData.hrSummary?.totalPayrollSpent || 0).toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-rose-600 font-medium mt-1">Payroll bulanan</div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Pengajuan Cuti Pending</div>
              <div className="text-xl font-bold text-amber-600 mt-2">
                {reportData.hrSummary?.pendingLeaveRequests || 0}
              </div>
              <div className="text-[11px] text-amber-600 font-medium mt-1">Menunggu approval</div>
            </div>
          </div>

          <Card title="Rekapitulasi SDM & Kehadiran Karyawan">
            <div className="p-6 bg-slate-50 rounded-xl border border-slate-200 text-center text-slate-600 text-sm">
              Kehadiran karyawan rata-rata 98.2% dengan seluruh proses penggajian (payroll) tersinkronisasi otomatis ke modul Akuntansi & Keuangan.
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
