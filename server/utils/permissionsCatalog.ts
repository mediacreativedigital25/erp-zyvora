import { navSectionManifest } from '../../src/config/navigationManifest';

export type CrudAction = 'create' | 'read' | 'update' | 'delete';

export interface PermissionItem {
  code: string;
  label: string;
  description: string;
  source?: 'SYSTEM' | 'AUTO_MENU';
  menuId?: string;
  crudAction?: CrudAction;
}

export interface PermissionGroup {
  moduleId: string;
  moduleLabel: string;
  permissions: PermissionItem[];
}

export interface FlatPermissionDefinition extends PermissionItem {
  moduleId: string;
  moduleLabel: string;
  source: 'SYSTEM' | 'AUTO_MENU';
  menuId: string;
}

export interface RoleDefinition {
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}

const CRUD_LABELS: Record<CrudAction, { short: string; verb: string; desc: string }> = {
  create: { short: 'C', verb: 'Tambah', desc: 'Menambahkan / membuat data baru pada menu' },
  read: { short: 'R', verb: 'Lihat', desc: 'Membuka menu dan melihat daftar/detail data' },
  update: { short: 'U', verb: 'Ubah', desc: 'Mengubah, memproses, atau memperbarui data pada menu' },
  delete: { short: 'D', verb: 'Hapus', desc: 'Menghapus atau membatalkan data pada menu' },
};

const BASE_PERMISSION_GROUPS: PermissionGroup[] = [
  {
    moduleId: 'general',
    moduleLabel: 'Utama & Dashboard',
    permissions: [],
  },
  {
    moduleId: 'business_profile',
    moduleLabel: 'Profil & Struktur Bisnis',
    permissions: [
      {
        code: 'business_profile:read',
        label: 'Lihat Profil Bisnis',
        description: 'Membaca identitas perusahaan, legalitas, pajak, dan profil cabang.',
      },
      {
        code: 'business_profile:update',
        label: 'Ubah Profil Bisnis',
        description: 'Memperbarui informasi bisnis, NPWP/PKP, dan branding.',
      },
      {
        code: 'business_profile:manage_code',
        label: 'Kelola Kode Bisnis',
        description: 'Mengubah kode unit usaha dan urutan penomoran bisnis.',
      },
      {
        code: 'business_profile:manage_status',
        label: 'Kelola Status Bisnis',
        description: 'Mengaktifkan atau menangguhkan status unit usaha.',
      },
      {
        code: 'org_structure:read',
        label: 'Lihat Struktur Organisasi',
        description: 'Membaca pemetaan bisnis, cabang, dan lokasi operasional.',
      },
      {
        code: 'org_structure:create_business',
        label: 'Buat Unit Bisnis Baru',
        description: 'Menambahkan entitas bisnis atau unit usaha baru.',
      },
      {
        code: 'org_structure:manage_relations',
        label: 'Kelola Cabang & Lokasi',
        description: 'Menambah dan mengubah cabang, lokasi, serta relasi organisasi.',
      },
      {
        code: 'audit_log:read',
        label: 'Lihat Log Audit',
        description: 'Melihat riwayat perubahan data sistem dan aktivitas pengguna.',
      },
    ],
  },
  {
    moduleId: 'hr',
    moduleLabel: 'HR & Payroll',
    permissions: [
      { code: 'hr:read', label: 'Lihat Data HR', description: 'Melihat karyawan, departemen, jabatan, dan jadwal.' },
      { code: 'hr:manage', label: 'Kelola HR & Penggajian', description: 'Menambah dan memperbarui karyawan, struktur HR, dan payroll.' },
    ],
  },
  {
    moduleId: 'products',
    moduleLabel: 'Produk & Layanan',
    permissions: [
      { code: 'products:read', label: 'Lihat Katalog Produk', description: 'Melihat produk, kategori, satuan, dan daftar harga.' },
      { code: 'products:manage', label: 'Kelola Produk & Harga', description: 'Menambah dan mengubah item produk, jasa, kategori, dan harga.' },
    ],
  },
  {
    moduleId: 'inventory',
    moduleLabel: 'Persediaan (Inventory)',
    permissions: [
      { code: 'inventory:read', label: 'Lihat Stok & Gudang', description: 'Melihat ringkasan stok, gudang, dan valuasi persediaan.' },
      { code: 'inventory:manage', label: 'Kelola Mutasi Stok', description: 'Mencatat penerimaan, pengeluaran, transfer, penyesuaian, dan opname.' },
    ],
  },
  {
    moduleId: 'crm',
    moduleLabel: 'CRM (Pelanggan & Supplier)',
    permissions: [
      { code: 'crm:read', label: 'Lihat Data CRM', description: 'Melihat data pelanggan, prospek, supplier, dan aktivitas.' },
      { code: 'crm:manage', label: 'Kelola Pelanggan & Supplier', description: 'Menambah dan memperbarui pelanggan, prospek, supplier, dan follow-up.' },
    ],
  },
  {
    moduleId: 'sales',
    moduleLabel: 'Penjualan (Sales)',
    permissions: [
      { code: 'sales:read', label: 'Lihat Transaksi Penjualan', description: 'Melihat penawaran, pesanan penjualan, faktur, dan pengiriman.' },
      { code: 'sales:manage', label: 'Kelola Penjualan & Faktur', description: 'Membuat dan memproses penawaran, SO, faktur, serta pengiriman.' },
    ],
  },
  {
    moduleId: 'purchasing',
    moduleLabel: 'Pembelian (Purchasing)',
    permissions: [
      { code: 'purchasing:read', label: 'Lihat Pembelian & Tagihan', description: 'Melihat PR, PO, penerimaan barang, dan tagihan supplier.' },
      { code: 'purchasing:manage', label: 'Kelola Pembelian & Tagihan', description: 'Membuat PR, PO, penerimaan barang, tagihan, dan retur pembelian.' },
    ],
  },
  {
    moduleId: 'ops',
    moduleLabel: 'Booking & Operasional',
    permissions: [
      { code: 'ops:read', label: 'Lihat Jadwal & Resource', description: 'Melihat kalender, jadwal layanan, dan alokasi resource.' },
      { code: 'ops:manage', label: 'Kelola Booking & Check-in', description: 'Mengatur jadwal, check-in, dan penyelesaian layanan.' },
    ],
  },
  {
    moduleId: 'finance',
    moduleLabel: 'Keuangan (Finance)',
    permissions: [
      { code: 'finance:read', label: 'Lihat Kas & Arus Keuangan', description: 'Melihat kas bank, piutang, utang, dan laporan transaksi.' },
      { code: 'finance:manage', label: 'Kelola Penerimaan & Pembayaran', description: 'Mencatat penerimaan pembayaran, pelunasan hutang, pengeluaran, dan transfer.' },
    ],
  },
  {
    moduleId: 'accounting',
    moduleLabel: 'Akuntansi (Accounting)',
    permissions: [
      { code: 'accounting:read', label: 'Lihat COA & Laporan Akuntansi', description: 'Melihat daftar akun, jurnal umum, buku besar, dan neraca saldo.' },
      { code: 'accounting:manage', label: 'Kelola Jurnal, Aset & Tutup Buku', description: 'Membuat jurnal, mengelola aset tetap, penyusutan, dan tutup buku.' },
    ],
  },
  {
    moduleId: 'reports',
    moduleLabel: 'Laporan (Reporting)',
    permissions: [
      { code: 'reports:read', label: 'Lihat Seluruh Laporan', description: 'Membaca laporan penjualan, pembelian, persediaan, booking, keuangan, pajak, profitabilitas, dan HR.' },
    ],
  },
  {
    moduleId: 'platform',
    moduleLabel: 'Platform (Khusus Super Admin)',
    permissions: [
      {
        code: 'users:read',
        label: 'Lihat Daftar Pengguna',
        description: 'Melihat akun pengguna, peran aktif, departemen, dan status.',
      },
      {
        code: 'users:manage',
        label: 'Kelola Pengguna',
        description: 'Menambah akun baru, mengubah role/status, reset kata sandi, dan menghapus pengguna.',
      },
      {
        code: 'roles:read',
        label: 'Lihat Manajemen Akses',
        description: 'Melihat daftar peran dan matriks hak akses modul.',
      },
      {
        code: 'roles:manage',
        label: 'Kelola Manajemen Akses',
        description: 'Membuat role kustom dan mengubah izin akses setiap peran.',
      },
      {
        code: 'platform:dashboard',
        label: 'Dashboard Platform',
        description: 'Melihat ringkasan statistik tenant, pengguna, dan kesehatan platform.',
      },
      {
        code: 'platform:tenants',
        label: 'Manajemen Tenant',
        description: 'Membuat, mengubah, dan menangguhkan tenant di platform.',
      },
      {
        code: 'platform:packages',
        label: 'Manajemen Paket',
        description: 'Mengatur paket langganan, kuota tenant, dan modul per paket.',
      },
      {
        code: 'platform:settings',
        label: 'Pengaturan Platform & Modul',
        description: 'Mengatur aktivasi modul global, kebijakan keamanan, dan konfigurasi platform.',
      },
    ],
  },
];

export function menuPermissionCode(menuId: string): string {
  return `menu:${menuId}:read`;
}

export function menuCrudPermissionCode(menuId: string, action: CrudAction): string {
  return `menu:${menuId}:${action}`;
}

function inferModuleId(groupId: string, explicitModuleId?: string): string {
  if (explicitModuleId) return explicitModuleId;
  if (groupId.startsWith('platform')) return 'platform';
  if (groupId.startsWith('bm-')) return 'business_profile';
  if (groupId.startsWith('hr')) return 'hr';
  if (groupId.startsWith('prod')) return 'products';
  if (groupId.startsWith('persediaan') || groupId.startsWith('inv')) return 'inventory';
  if (groupId.startsWith('crm')) return 'crm';
  if (groupId.startsWith('sales')) return 'sales';
  if (groupId.startsWith('purch')) return 'purchasing';
  if (groupId.startsWith('booking') || groupId.startsWith('ops')) return 'ops';
  if (groupId.startsWith('keuangan') || groupId.startsWith('fin')) return 'finance';
  if (groupId.startsWith('akuntansi') || groupId.startsWith('acc')) return 'accounting';
  if (groupId.startsWith('laporan') || groupId.startsWith('rep')) return 'reports';
  return groupId;
}

export function buildPermissionCatalog(): PermissionGroup[] {
  const groups: PermissionGroup[] = BASE_PERMISSION_GROUPS.map((g) => ({
    moduleId: g.moduleId,
    moduleLabel: g.moduleLabel,
    permissions: g.permissions.map((p) => ({
      ...p,
      source: 'SYSTEM',
      menuId: '',
    })),
  }));

  const groupMap = new Map<string, PermissionGroup>();
  for (const g of groups) {
    groupMap.set(g.moduleId, g);
  }

  const actions: CrudAction[] = ['create', 'read', 'update', 'delete'];

  for (const section of navSectionManifest) {
    for (const grp of section.groups) {
      const moduleId = inferModuleId(grp.id, grp.moduleId);
      let targetGroup = groupMap.get(moduleId);
      if (!targetGroup) {
        targetGroup = {
          moduleId,
          moduleLabel: grp.label || section.label,
          permissions: [],
        };
        groups.push(targetGroup);
        groupMap.set(moduleId, targetGroup);
      }

      const menuEntries = grp.page
        ? [{ id: grp.page, label: grp.label }]
        : grp.children ?? [];

      for (const item of menuEntries) {
        for (const action of actions) {
          const code = menuCrudPermissionCode(item.id, action);
          const meta = CRUD_LABELS[action];
          if (!targetGroup.permissions.some((p) => p.code === code)) {
            targetGroup.permissions.push({
              code,
              label: `${item.label} — ${meta.verb} (${meta.short})`,
              description: `${meta.desc} ${item.label} (${item.id}).`,
              source: 'AUTO_MENU',
              menuId: item.id,
              crudAction: action,
            });
          }
        }
      }
    }
  }

  return groups.filter((g) => g.permissions.length > 0);
}

export const PERMISSION_CATALOG: PermissionGroup[] = buildPermissionCatalog();

export const ALL_PERMISSION_CODES: string[] = PERMISSION_CATALOG.flatMap((g) =>
  g.permissions.map((p) => p.code)
);

export function getFlatPermissionDefinitions(): FlatPermissionDefinition[] {
  const items: FlatPermissionDefinition[] = [];
  for (const group of PERMISSION_CATALOG) {
    for (const perm of group.permissions) {
      items.push({
        ...perm,
        moduleId: group.moduleId,
        moduleLabel: group.moduleLabel,
        source: perm.source ?? 'SYSTEM',
        menuId: perm.menuId ?? '',
      });
    }
  }
  return items;
}

export function getMenuModuleMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const group of PERMISSION_CATALOG) {
    for (const perm of group.permissions) {
      if (perm.source === 'AUTO_MENU') {
        map.set(perm.code, group.moduleId);
      }
    }
  }
  return map;
}

export const SUPER_ADMIN_CORE_PERMISSIONS: string[] = [
  'business_profile:read',
  'business_profile:update',
  'business_profile:manage_code',
  'business_profile:manage_status',
  'audit_log:read',
  'org_structure:read',
  'org_structure:create_business',
  'org_structure:manage_relations',
  'users:read',
  'users:manage',
  'roles:read',
  'roles:manage',
  'platform:dashboard',
  'platform:tenants',
  'platform:packages',
  'platform:settings',
  ...ALL_PERMISSION_CODES.filter((c) => c.startsWith('menu:platform-')),
];

function menuCodesForModules(
  moduleIds: string[],
  actions: CrudAction[] = ['create', 'read', 'update', 'delete']
): string[] {
  const allowedModules = new Set(moduleIds);
  const allowedActions = new Set<CrudAction>(actions);
  const codes: string[] = [];
  for (const group of PERMISSION_CATALOG) {
    if (!allowedModules.has(group.moduleId)) continue;
    for (const p of group.permissions) {
      if (p.source === 'AUTO_MENU' && p.crudAction && allowedActions.has(p.crudAction)) {
        codes.push(p.code);
      }
    }
  }
  return codes;
}

export const DEFAULT_ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description:
      'Akses penuh ke seluruh platform, tenant, manajemen pengguna, manajemen akses, paket, dan seluruh menu ERP (CRUD).',
    isSystem: true,
    permissions: [...ALL_PERMISSION_CODES],
  },
  {
    code: 'OWNER',
    name: 'Owner / Pemilik Bisnis',
    description:
      'Akses penuh operasional bisnis, keuangan, struktur entitas bisnis, dan transaksi (CRUD).',
    isSystem: true,
    permissions: ALL_PERMISSION_CODES.filter(
      (code) =>
        !code.startsWith('platform:') &&
        !code.startsWith('users:') &&
        !code.startsWith('roles:') &&
        !code.startsWith('menu:platform-') &&
        !code.startsWith('menu:ui-foundation:')
    ),
  },
  {
    code: 'ADMIN',
    name: 'Administrator Operasional',
    description: 'Mengelola transaksi harian, struktur cabang, SDM, dan operasional bisnis.',
    isSystem: true,
    permissions: [
      'business_profile:read',
      'business_profile:update',
      'audit_log:read',
      'org_structure:read',
      'org_structure:manage_relations',
      'hr:read',
      'hr:manage',
      'products:read',
      'products:manage',
      'inventory:read',
      'inventory:manage',
      'crm:read',
      'crm:manage',
      'sales:read',
      'sales:manage',
      'purchasing:read',
      'purchasing:manage',
      'ops:read',
      'ops:manage',
      'finance:read',
      'finance:manage',
      'accounting:read',
      'reports:read',
      ...menuCodesForModules(
        [
          'general',
          'business_profile',
          'hr',
          'products',
          'inventory',
          'crm',
          'sales',
          'purchasing',
          'ops',
          'finance',
        ],
        ['create', 'read', 'update', 'delete']
      ),
      ...menuCodesForModules(['accounting', 'reports'], ['read']),
    ].filter((c) => !c.startsWith('menu:ui-foundation:')),
  },
  {
    code: 'STAFF',
    name: 'Staf Operasional',
    description:
      'Akses pencatatan operasional harian pada penjualan, persediaan, CRM, dan layanan sesuai hak CRUD menu.',
    isSystem: true,
    permissions: [
      'products:read',
      'inventory:read',
      'inventory:manage',
      'crm:read',
      'crm:manage',
      'sales:read',
      'sales:manage',
      'ops:read',
      'ops:manage',
      ...menuCodesForModules(['general'], ['read']),
      ...menuCodesForModules(['inventory', 'crm', 'sales', 'ops'], ['create', 'read', 'update', 'delete']),
    ].filter((c) => !c.startsWith('menu:ui-foundation:')),
  },
  {
    code: 'VIEWER',
    name: 'Viewer (Baca Saja)',
    description: 'Akses lihat data dan laporan tanpa hak menambah, mengubah, atau menghapus transaksi.',
    isSystem: true,
    permissions: [
      'reports:read',
      ...menuCodesForModules(['general', 'reports'], ['read']),
    ].filter((c) => !c.startsWith('menu:ui-foundation:')),
  },
];
