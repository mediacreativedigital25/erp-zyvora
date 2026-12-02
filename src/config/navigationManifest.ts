export interface NavChildManifest {
  id: string;
  label: string;
}

export interface NavGroupManifest {
  id: string;
  label: string;
  iconKey: string;
  page?: string;
  requiredRole?: string;
  moduleId?: string;
  children?: NavChildManifest[];
}

export interface NavSectionManifest {
  id: string;
  label: string;
  requiredRole?: string;
  groups: NavGroupManifest[];
}

export const navSectionManifest: NavSectionManifest[] = [
  {
    id: 'dashboard-section',
    label: 'UTAMA',
    groups: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        iconKey: 'LayoutDashboard',
        page: 'dashboard',
        moduleId: 'general',
      },
    ],
  },
  {
    id: 'business-management',
    label: 'PROFIL & PENGATURAN BUSINESS',
    groups: [
      {
        id: 'bm-profil-pengaturan-business',
        label: 'Profil & Pengaturan Business',
        iconKey: 'Building2',
        moduleId: 'business_profile',
        children: [
          { id: 'bm-pb-profile', label: 'Profil perusahaan' },
          { id: 'bm-pb-mapping', label: 'Business Mapping' },
          { id: 'bm-pb-branches', label: 'Cabang dan lokasi' },
          { id: 'bm-pb-tax-config', label: 'Pajak dan konfigurasi bisnis' },
        ],
      },
    ],
  },
  {
    id: 'crm-section',
    label: 'CRM',
    groups: [
      {
        id: 'crm-group',
        label: 'CRM',
        iconKey: 'Handshake',
        moduleId: 'crm',
        children: [
          { id: 'crm-pelanggan', label: 'Pelanggan' },
          { id: 'crm-prospek', label: 'Prospek' },
          { id: 'crm-supplier', label: 'Supplier' },
          { id: 'crm-aktivitas', label: 'Aktivitas' },
          { id: 'crm-followup', label: 'Follow-up' },
        ],
      },
    ],
  },
  {
    id: 'sales-section',
    label: 'PENJUALAN',
    groups: [
      {
        id: 'sales-group',
        label: 'Penjualan',
        iconKey: 'ShoppingCart',
        moduleId: 'sales',
        children: [
          { id: 'sales-penawaran', label: 'Penawaran' },
          { id: 'sales-pesanan', label: 'Pesanan penjualan' },
          { id: 'sales-faktur', label: 'Print Faktur' },
          { id: 'sales-pengiriman', label: 'Pengiriman' },
        ],
      },
    ],
  },
  {
    id: 'booking-operasional-section',
    label: 'BOOKING & OPERASIONAL',
    groups: [
      {
        id: 'booking-operasional-group',
        label: 'Booking & Operasional',
        iconKey: 'CalendarCheck',
        moduleId: 'ops',
        children: [
          { id: 'ops-kalender', label: 'Kalender' },
          { id: 'ops-jadwal', label: 'Jadwal' },
          { id: 'ops-resource', label: 'Resource' },
          { id: 'ops-checkin', label: 'Check-in' },
          { id: 'ops-penyelesaian', label: 'Penyelesaian layanan' },
        ],
      },
    ],
  },
  {
    id: 'produk-layanan-section',
    label: 'PRODUK & LAYANAN',
    groups: [
      {
        id: 'produk-layanan-group',
        label: 'Produk & Layanan',
        iconKey: 'Package',
        moduleId: 'products',
        children: [
          { id: 'prod-produk', label: 'Produk' },
          { id: 'prod-kendaraan', label: 'Kendaraan' },
          { id: 'prod-kategori', label: 'Kategori' },
          { id: 'prod-satuan', label: 'Satuan' },
          { id: 'prod-harga', label: 'Daftar harga' },
        ],
      },
    ],
  },
  {
    id: 'persediaan-section',
    label: 'PERSEDIAAN',
    groups: [
      {
        id: 'persediaan-group',
        label: 'Persediaan',
        iconKey: 'Boxes',
        moduleId: 'inventory',
        children: [
          { id: 'inv-ringkasan', label: 'Ringkasan stok' },
          { id: 'inv-gudang', label: 'Gudang' },
          { id: 'inv-penerimaan', label: 'Penerimaan stok' },
          { id: 'inv-pengeluaran', label: 'Pengeluaran stok' },
          { id: 'inv-transfer', label: 'Transfer stok' },
          { id: 'inv-penyesuaian', label: 'Penyesuaian' },
          { id: 'inv-opname', label: 'Stok opname' },
          { id: 'inv-valuation', label: 'Stock valuation' },
        ],
      },
    ],
  },
  {
    id: 'purchasing-section',
    label: 'PEMBELIAN',
    groups: [
      {
        id: 'purchasing-group',
        label: 'Pembelian',
        iconKey: 'ShoppingCart',
        moduleId: 'purchasing',
        children: [
          { id: 'purch-permintaan', label: 'Permintaan pembelian' },
          { id: 'purch-pesanan', label: 'Pesanan pembelian' },
          { id: 'purch-penerimaan', label: 'Penerimaan' },
          { id: 'purch-tagihan', label: 'Tagihan' },
          { id: 'purch-retur', label: 'Retur' },
        ],
      },
    ],
  },
  {
    id: 'hr-payroll-section',
    label: 'HR & PAYROLL',
    groups: [
      {
        id: 'hr-payroll-group',
        label: 'HR & Payroll',
        iconKey: 'Users',
        moduleId: 'hr',
        children: [
          { id: 'hr-karyawan', label: 'Karyawan' },
          { id: 'hr-departemen', label: 'Departemen' },
          { id: 'hr-jabatan', label: 'Jabatan' },
          { id: 'hr-kehadiran', label: 'Kehadiran' },
          { id: 'hr-cuti', label: 'Cuti' },
          { id: 'hr-penggajian', label: 'Penggajian' },
          { id: 'hr-komponen-gaji', label: 'Komponen gaji' },
        ],
      },
    ],
  },
  {
    id: 'keuangan-section',
    label: 'KEUANGAN',
    groups: [
      {
        id: 'keuangan-group',
        label: 'Keuangan',
        iconKey: 'Wallet',
        moduleId: 'finance',
        children: [
          { id: 'fin-kas-bank', label: 'Kas & bank' },
          { id: 'fin-penerimaan-pembayaran', label: 'Penerimaan pembayaran' },
          { id: 'fin-pembayaran-hutang', label: 'Pembayaran hutang' },
          { id: 'fin-pengeluaran-operasional', label: 'Pengeluaran operasional' },
          { id: 'fin-piutang', label: 'Piutang' },
          { id: 'fin-master-kas', label: 'Master kas' },
          { id: 'fin-utang', label: 'Utang' },
          { id: 'fin-transfer-dana', label: 'Transfer dana' },
          { id: 'fin-report-transaksi', label: 'Report transaksi' },
          { id: 'fin-rekonsiliasi-bank', label: 'Rekonsiliasi bank' },
        ],
      },
    ],
  },
  {
    id: 'akuntansi-section',
    label: 'AKUNTANSI',
    groups: [
      {
        id: 'akuntansi-group',
        label: 'Akuntansi',
        iconKey: 'BookOpen',
        moduleId: 'accounting',
        children: [
          { id: 'acc-daftar-akun', label: 'Daftar akun' },
          { id: 'acc-jurnal-umum', label: 'Jurnal umum' },
          { id: 'acc-buku-besar', label: 'Buku besar' },
          { id: 'acc-neraca-saldo', label: 'Neraca saldo' },
          { id: 'acc-aset-tetap', label: 'Aset tetap' },
          { id: 'acc-penyusutan', label: 'Penyusutan' },
          { id: 'acc-tutup-buku', label: 'Tutup buku' },
        ],
      },
    ],
  },
  {
    id: 'laporan-section',
    label: 'LAPORAN',
    groups: [
      {
        id: 'laporan-group',
        label: 'Laporan',
        iconKey: 'BarChart3',
        moduleId: 'reports',
        children: [
          { id: 'rep-penjualan', label: 'Laporan penjualan' },
          { id: 'rep-pembelian', label: 'Laporan pembelian' },
          { id: 'rep-persediaan', label: 'Laporan persediaan' },
          { id: 'rep-booking', label: 'Laporan booking' },
          { id: 'rep-keuangan', label: 'Laporan keuangan' },
          { id: 'rep-pajak', label: 'Laporan pajak' },
          { id: 'rep-profitabilitas', label: 'Profitabilitas & Cost Ratio' },
          { id: 'rep-hr', label: 'Laporan HR' },
        ],
      },
    ],
  },
  {
    id: 'platform-section',
    label: 'PLATFORM',
    requiredRole: 'SUPER_ADMIN',
    groups: [
      {
        id: 'platform-group',
        label: 'Platform',
        iconKey: 'ShieldCheck',
        requiredRole: 'SUPER_ADMIN',
        moduleId: 'platform',
        children: [
          { id: 'platform-dashboard', label: 'Dashboard Platform' },
          { id: 'platform-tenants', label: 'Manajemen Tenant' },
          { id: 'platform-users', label: 'Manajemen Pengguna' },
          { id: 'platform-access', label: 'Manajemen Akses' },
          { id: 'platform-packages', label: 'Manajemen Paket' },
          { id: 'platform-settings', label: 'Pengaturan Platform' },
          { id: 'ui-foundation', label: 'UI Foundation (Styleguide)' },
        ],
      },
    ],
  },
];
