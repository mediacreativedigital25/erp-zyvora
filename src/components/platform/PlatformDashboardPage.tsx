import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  Database,
  Layers,
  Package,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import {
  Button,
  CodeBadge,
  DataTable,
  PageHeader,
  StatusBadge,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { createApiClient, formatRupiah } from '../../lib/api';
import type {
  PlatformDashboardPayload,
  PlatformTenantRecord,
  UserRole,
} from '../../types/erp';

interface PlatformDashboardPageProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  onNavigate: (pageId: string) => void;
}

export function PlatformDashboardPage({
  tenantId,
  businessId,
  userRole,
  onNavigate,
}: PlatformDashboardPageProps) {
  const isSuperAdmin = userRole === 'SUPER_ADMIN';
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PlatformDashboardPayload | null>(null);
  const [toast, setToast] = useState<{ tone: 'error' | 'success'; message: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const res = await api.get<{ data: PlatformDashboardPayload }>('/api/platform/dashboard');
      setData(res?.data ?? null);
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal memuat Dashboard Platform.',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, isSuperAdmin]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (!isSuperAdmin) {
    return (
      <div className="space-y-5">
        <PageHeader
          breadcrumbs={['Platform', 'Dashboard Platform']}
          title="Dashboard Platform"
          subtitle="Pusat kendali lintas tenant dan infrastruktur Zyvora Enterprise ERP."
        />
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">Khusus Super Admin</p>
          <p className="text-xs text-slate-500 mt-1">
            Halaman Dashboard Platform hanya dapat diakses oleh role{' '}
            <span className="font-mono-tabular font-semibold">SUPER_ADMIN</span>.
          </p>
        </div>
      </div>
    );
  }

  const tenantCols: DataColumn<PlatformTenantRecord>[] = [
    {
      key: 'tenant',
      header: 'Tenant',
      render: (row) => (
        <div>
          <div className="flex items-center gap-2">
            <CodeBadge code={row.tenantCode} />
            <span className="font-semibold text-slate-900">{row.tenantName}</span>
          </div>
          {row.ownerEmail && (
            <p className="text-[11px] text-slate-500 mt-0.5">{row.ownerEmail}</p>
          )}
        </div>
      ),
    },
    {
      key: 'pkg',
      header: 'Paket',
      render: (row) => <CodeBadge code={row.packageCode} />,
    },
    {
      key: 'usage',
      header: 'Bisnis / Pengguna',
      mono: true,
      render: (row) => (
        <span className="font-mono-tabular text-slate-700">
          {row.businessCount} bisnis &middot; {row.userCount} / {row.maxUsers} user
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) =>
        row.status === 'ACTIVE' ? (
          <StatusBadge label="Aktif" tone="success" />
        ) : row.status === 'TRIAL' ? (
          <StatusBadge label="Trial" tone="warning" />
        ) : (
          <StatusBadge label="Ditangguhkan" tone="danger" />
        ),
    },
  ];

  const m = data?.metrics;
  const infra = data?.infrastructure;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Platform', 'Dashboard Platform']}
        title="Dashboard Platform"
        subtitle="Ringkasan kendali Super Admin untuk seluruh tenant, pengguna, hak akses, paket langganan, dan modul aktif."
        actions={
          <Button
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadDashboard()}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Muat Ulang
          </Button>
        }
      />

      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'error'}
        onClose={() => setToast(null)}
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Total Tenant</p>
            <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
              {m?.totalTenants ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
              {m?.activeTenants ?? 0} aktif &middot; {m?.totalBusinesses ?? 0} bisnis
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Pengguna Platform</p>
            <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
              {m?.totalUsers ?? 0}
            </p>
            <p className="text-[11px] text-emerald-700 font-mono-tabular mt-0.5">
              {m?.activeUsers ?? 0} aktif &middot; {m?.activeSessions ?? 0} sesi online
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Role & Paket Aktif</p>
            <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
              {m?.totalRoles ?? 0} / {m?.activePackages ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Role akses & paket langganan</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Modul Aktif Global</p>
            <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
              {m?.enabledModules ?? 0} / {m?.totalModules ?? 0}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Kesiapan modul ERP</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Infrastructure & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0D5C7A]" />
              Status Infrastruktur & Kebijakan
            </h2>
            <StatusBadge
              label={infra?.maintenanceMode ? 'Maintenance' : 'Operasional'}
              tone={infra?.maintenanceMode ? 'warning' : 'success'}
            />
          </div>

          <dl className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-500">Database Autentikasi</dt>
              <dd className="font-mono-tabular font-semibold text-slate-900 uppercase">
                {infra?.authDatabase || '-'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-500">Mode Penyimpanan ERP</dt>
              <dd className="font-mono-tabular font-semibold text-slate-900">
                {infra?.storageMode || '-'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-500">Paket Default Tenant Baru</dt>
              <dd>
                <CodeBadge code={infra?.defaultPackageCode || 'STARTER'} />
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-500">Registrasi Mandiri</dt>
              <dd>
                <StatusBadge
                  label={infra?.allowSelfSignup ? 'Diizinkan' : 'Dinonaktifkan'}
                  tone={infra?.allowSelfSignup ? 'info' : 'neutral'}
                />
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0D5C7A]" />
            Akses Cepat Modul Platform
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                id: 'platform-tenants',
                title: 'Manajemen Tenant',
                desc: 'Kelola organisasi tenant, paket aktif, dan batas pengguna.',
              },
              {
                id: 'platform-users',
                title: 'Manajemen Pengguna',
                desc: 'Tambah akun, atur role, reset kata sandi, dan cabut sesi.',
              },
              {
                id: 'platform-access',
                title: 'Manajemen Akses',
                desc: 'Kelola role sistem/kustom dan matriks hak akses modul.',
              },
              {
                id: 'platform-packages',
                title: 'Manajemen Paket',
                desc: 'Konfigurasi harga paket, kuota, dan cakupan modul.',
              },
              {
                id: 'platform-settings',
                title: 'Pengaturan Platform & Modul',
                desc: 'Aktifkan/nonaktifkan modul global dan kebijakan keamanan.',
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="text-left p-3.5 rounded-lg border border-slate-200 hover:border-[#0D5C7A]/40 hover:bg-[#F7FBFD] transition-colors flex items-start justify-between gap-2 group"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 group-hover:text-[#0D5C7A]">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#0D5C7A] shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tenant & Packages Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Daftar Tenant Terdaftar</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('platform-tenants')}
            >
              Kelola Tenant
            </Button>
          </div>
          <DataTable
            data={data?.tenants ?? []}
            columns={tenantCols}
            rowKey={(r) => r.id}
            loading={loading}
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-[#0D5C7A]" />
              Ringkasan Paket Langganan
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('platform-packages')}
            >
              Kelola Paket
            </Button>
          </div>

          <div className="space-y-2.5">
            {(data?.packages ?? []).map((pkg) => (
              <div
                key={pkg.code}
                className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <CodeBadge code={pkg.code} />
                    <span className="text-xs font-bold text-slate-900 truncate">{pkg.name}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono-tabular mt-1">
                    {pkg.tenantCount} tenant &middot; Maks {pkg.maxUsers} user &middot;{' '}
                    {pkg.includedModules.length} modul
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-bold text-slate-900 font-mono-tabular">
                    {formatRupiah(pkg.monthlyPrice)}
                  </p>
                  <p className="text-[10px] text-slate-400">/ bulan</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
