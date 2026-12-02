import crypto from 'node:crypto';
import {
  getAuthDatabaseType,
  getAuthPgPool,
  getAuthSqliteDb,
  syncBetterAuthAllowedHosts,
} from '../../lib/auth';
import { listRoles, listUsers } from './accessStore';
import { DEFAULT_TENANT_ID } from './authContext';
import {
  generateDomainVerificationToken,
  invalidateDomainCache,
  isValidCustomDomain,
  normalizeDomainHost,
  verifyCustomDomainDns,
  type DomainDnsVerificationResult,
  type DomainVerificationStatus,
} from './domainResolver';
import { getStorageMode } from './supabaseClient';

export type TenantStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED';

export interface PlatformTenantRecord {
  id: string;
  tenantCode: string;
  tenantName: string;
  tier: string;
  packageCode: string;
  status: TenantStatus;
  ownerEmail: string;
  customDomain: string;
  domainStatus: DomainVerificationStatus;
  domainVerificationToken: string;
  domainVerifiedAt: string | null;
  domainBrandingName: string;
  domainBrandingTagline: string;
  domainLogoUrl: string;
  maxUsers: number;
  notes: string;
  businessCount: number;
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformPackageRecord {
  code: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxUsers: number;
  maxBusinesses: number;
  maxBranches: number;
  includedModules: string[];
  isActive: boolean;
  isSystem: boolean;
  tenantCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformModuleConfig {
  moduleCode: string;
  moduleName: string;
  category: string;
  description: string;
  isEnabled: boolean;
  minPackage: string;
  updatedAt: string;
}

export interface PlatformLogoAttachment {
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  storageProvider?: 'R2' | 'LOCAL';
  objectKey?: string;
  bucket?: string;
  viewUrl?: string;
}

export interface PlatformSettingsRecord {
  id: string;
  platformName: string;
  supportEmail: string;
  defaultPackageCode: string;
  allowSelfSignup: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  enforceStrongPassword: boolean;
  sessionTimeoutHours: number;
  platformLogo: PlatformLogoAttachment | null;
  platformLogoUrl: string;
  platformTagline: string;
  footerCopyright: string;
  primaryDomain: string;
  cloudflareCnameTarget: string;
  toastStyle?: string;
  toastPosition?: string;
  toastDuration?: number;
  updatedAt: string;
}

const DEFAULT_PACKAGES: Omit<PlatformPackageRecord, 'tenantCount' | 'createdAt' | 'updatedAt'>[] = [
  {
    code: 'STARTER',
    name: 'Starter',
    description:
      'Paket dasar untuk usaha rintisan dengan fitur inti profil bisnis, produk, CRM, dan penjualan.',
    monthlyPrice: 299000,
    yearlyPrice: 2990000,
    maxUsers: 5,
    maxBusinesses: 1,
    maxBranches: 2,
    includedModules: ['business_management', 'products', 'crm', 'sales', 'finance'],
    isActive: true,
    isSystem: true,
  },
  {
    code: 'PRO',
    name: 'Professional',
    description:
      'Paket menengah untuk perusahaan berkembang dengan modul persediaan, pembelian, HR, dan operasional.',
    monthlyPrice: 799000,
    yearlyPrice: 7990000,
    maxUsers: 25,
    maxBusinesses: 3,
    maxBranches: 10,
    includedModules: [
      'business_management',
      'hr',
      'products',
      'inventory',
      'crm',
      'sales',
      'purchasing',
      'ops',
      'finance',
    ],
    isActive: true,
    isSystem: true,
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    description:
      'Paket penuh multi-bisnis & multi-cabang dengan akuntansi lengkap, aset tetap, dan kapasitas tinggi.',
    monthlyPrice: 1999000,
    yearlyPrice: 19990000,
    maxUsers: 250,
    maxBusinesses: 25,
    maxBranches: 100,
    includedModules: [
      'business_management',
      'hr',
      'products',
      'inventory',
      'crm',
      'sales',
      'purchasing',
      'ops',
      'finance',
      'accounting',
    ],
    isActive: true,
    isSystem: true,
  },
];

const DEFAULT_MODULES: Omit<PlatformModuleConfig, 'updatedAt'>[] = [
  {
    moduleCode: 'business_management',
    moduleName: 'Profil & Pengaturan Business',
    category: 'CORE',
    description: 'Identitas perusahaan, business mapping, cabang, dan konfigurasi pajak.',
    isEnabled: true,
    minPackage: 'STARTER',
  },
  {
    moduleCode: 'hr',
    moduleName: 'HR & Payroll',
    category: 'OPERATIONAL',
    description: 'Manajemen karyawan, departemen, jabatan, kehadiran, dan penggajian.',
    isEnabled: true,
    minPackage: 'PRO',
  },
  {
    moduleCode: 'products',
    moduleName: 'Produk & Layanan',
    category: 'CORE',
    description: 'Katalog produk, kategori, satuan unit, dan daftar harga.',
    isEnabled: true,
    minPackage: 'STARTER',
  },
  {
    moduleCode: 'inventory',
    moduleName: 'Persediaan (Inventory)',
    category: 'OPERATIONAL',
    description: 'Stok gudang, penerimaan, pengeluaran, transfer, opname, dan valuasi.',
    isEnabled: true,
    minPackage: 'PRO',
  },
  {
    moduleCode: 'crm',
    moduleName: 'CRM (Pelanggan & Supplier)',
    category: 'CORE',
    description: 'Database pelanggan, prospek, supplier, aktivitas, dan follow-up.',
    isEnabled: true,
    minPackage: 'STARTER',
  },
  {
    moduleCode: 'sales',
    moduleName: 'Penjualan (Sales)',
    category: 'CORE',
    description: 'Penawaran, pesanan penjualan, cetak faktur, dan pengiriman.',
    isEnabled: true,
    minPackage: 'STARTER',
  },
  {
    moduleCode: 'purchasing',
    moduleName: 'Pembelian (Purchasing)',
    category: 'OPERATIONAL',
    description: 'Permintaan pembelian, PO, penerimaan barang, tagihan, dan retur.',
    isEnabled: true,
    minPackage: 'PRO',
  },
  {
    moduleCode: 'ops',
    moduleName: 'Booking & Operasional',
    category: 'OPERATIONAL',
    description: 'Kalender, jadwal layanan, alokasi resource, check-in, dan penyelesaian.',
    isEnabled: true,
    minPackage: 'PRO',
  },
  {
    moduleCode: 'finance',
    moduleName: 'Keuangan (Finance)',
    category: 'FINANCE',
    description: 'Kas & bank, piutang, utang, transfer dana, dan rekonsiliasi bank.',
    isEnabled: true,
    minPackage: 'STARTER',
  },
  {
    moduleCode: 'accounting',
    moduleName: 'Akuntansi (Accounting)',
    category: 'FINANCE',
    description: 'Daftar akun (COA), jurnal umum, buku besar, aset tetap, penyusutan, dan tutup buku.',
    isEnabled: true,
    minPackage: 'ENTERPRISE',
  },
];

const DEFAULT_SETTINGS: Omit<PlatformSettingsRecord, 'updatedAt'> = {
  id: 'global',
  platformName: 'Zyvora Enterprise ERP',
  supportEmail: 'support@zyvora.id',
  defaultPackageCode: 'STARTER',
  allowSelfSignup: true,
  maintenanceMode: false,
  maintenanceMessage: 'Sistem sedang dalam pemeliharaan terjadwal.',
  enforceStrongPassword: true,
  sessionTimeoutHours: 24,
  platformLogo: null,
  platformLogoUrl: '',
  platformTagline: 'Grow Smarter. Operate Better.',
  footerCopyright: 'Zyvora Enterprise ERP • Built for a Smarter Business',
  primaryDomain: '',
  cloudflareCnameTarget: '',
  toastStyle: 'MODERN_CARD',
  toastPosition: 'bottom-right',
  toastDuration: 4,
};

let pgReady = false;
let sqliteReady = false;

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x));
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parsePlatformLogo(raw: unknown): PlatformLogoAttachment | null {
  if (!raw) return null;
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Record<string, unknown>;
  const objectKey = typeof rec.objectKey === 'string' ? rec.objectKey.trim() : '';
  const fileName = typeof rec.fileName === 'string' ? rec.fileName.trim() : '';
  if (!objectKey && !fileName) return null;
  return {
    fileName: fileName || 'platform-logo.webp',
    fileSize: Number(rec.fileSize) || 0,
    mimeType: typeof rec.mimeType === 'string' ? rec.mimeType : 'image/webp',
    uploadedAt: typeof rec.uploadedAt === 'string' ? rec.uploadedAt : new Date().toISOString(),
    storageProvider: rec.storageProvider === 'R2' || rec.storageProvider === 'LOCAL' ? rec.storageProvider : undefined,
    objectKey: objectKey || undefined,
    bucket: typeof rec.bucket === 'string' ? rec.bucket : undefined,
    viewUrl: typeof rec.viewUrl === 'string' ? rec.viewUrl : undefined,
  };
}

function resolvePlatformLogoUrl(
  logo: PlatformLogoAttachment | null,
  rawUrl: unknown,
  updatedAt: string
): string {
  if (logo?.objectKey) {
    return `/api/platform/branding/logo?v=${encodeURIComponent(updatedAt || logo.uploadedAt || '1')}`;
  }
  return typeof rawUrl === 'string' ? rawUrl.trim() : '';
}

async function ensurePlatformTablesReady(): Promise<void> {
  const pg = getAuthPgPool();
  if (pg) {
    if (pgReady) return;
    await pg.query(`
      ALTER TABLE public.tenants
        ADD COLUMN IF NOT EXISTS package_code TEXT NOT NULL DEFAULT 'ENTERPRISE',
        ADD COLUMN IF NOT EXISTS owner_email TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS custom_domain TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS domain_status TEXT NOT NULL DEFAULT 'UNCONFIGURED',
        ADD COLUMN IF NOT EXISTS domain_verification_token TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS domain_verified_at TIMESTAMPTZ DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS domain_branding_name TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS domain_branding_tagline TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS domain_logo_url TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS max_users INTEGER NOT NULL DEFAULT 25,
        ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';
    `);
    await pg.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_custom_domain_unique
        ON public.tenants (LOWER(custom_domain))
        WHERE custom_domain <> '';
    `).catch(() => {});
    await pg.query(
      `INSERT INTO public.tenants (id, tenant_code, tenant_name, tier, status, package_code)
       VALUES ($1, 'TEN001', 'Hizaki Group', 'ENTERPRISE', 'ACTIVE', 'ENTERPRISE')
       ON CONFLICT (id) DO NOTHING`,
      [DEFAULT_TENANT_ID]
    );
    await pg.query(`
      CREATE TABLE IF NOT EXISTS public.platform_packages (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        monthly_price BIGINT NOT NULL DEFAULT 0,
        yearly_price BIGINT NOT NULL DEFAULT 0,
        max_users INTEGER NOT NULL DEFAULT 5,
        max_businesses INTEGER NOT NULL DEFAULT 1,
        max_branches INTEGER NOT NULL DEFAULT 3,
        included_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        is_system BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    for (const pkg of DEFAULT_PACKAGES) {
      await pg.query(
        `INSERT INTO public.platform_packages (
           code, name, description, monthly_price, yearly_price,
           max_users, max_businesses, max_branches, included_modules, is_active, is_system
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
         ON CONFLICT (code) DO NOTHING`,
        [
          pkg.code,
          pkg.name,
          pkg.description,
          pkg.monthlyPrice,
          pkg.yearlyPrice,
          pkg.maxUsers,
          pkg.maxBusinesses,
          pkg.maxBranches,
          JSON.stringify(pkg.includedModules),
          pkg.isActive,
          pkg.isSystem,
        ]
      );
    }
    await pg.query(`
      CREATE TABLE IF NOT EXISTS public.platform_module_configs (
        module_code TEXT PRIMARY KEY,
        module_name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'CORE',
        description TEXT NOT NULL DEFAULT '',
        is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        min_package TEXT NOT NULL DEFAULT 'STARTER',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    for (const mod of DEFAULT_MODULES) {
      await pg.query(
        `INSERT INTO public.platform_module_configs (module_code, module_name, category, description, is_enabled, min_package)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (module_code) DO NOTHING`,
        [mod.moduleCode, mod.moduleName, mod.category, mod.description, mod.isEnabled, mod.minPackage]
      );
    }
    await pg.query(`
      CREATE TABLE IF NOT EXISTS public.platform_settings (
        id TEXT PRIMARY KEY,
        platform_name TEXT NOT NULL DEFAULT 'Zyvora Enterprise ERP',
        support_email TEXT NOT NULL DEFAULT 'support@zyvora.id',
        default_package_code TEXT NOT NULL DEFAULT 'STARTER',
        allow_self_signup BOOLEAN NOT NULL DEFAULT TRUE,
        maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
        maintenance_message TEXT NOT NULL DEFAULT '',
        enforce_strong_password BOOLEAN NOT NULL DEFAULT TRUE,
        session_timeout_hours INTEGER NOT NULL DEFAULT 24,
        platform_logo JSONB DEFAULT NULL,
        platform_logo_url TEXT NOT NULL DEFAULT '',
        platform_tagline TEXT NOT NULL DEFAULT 'Grow Smarter. Operate Better.',
        footer_copyright TEXT NOT NULL DEFAULT 'Zyvora Enterprise ERP • Built for a Smarter Business',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE public.platform_settings
        ADD COLUMN IF NOT EXISTS platform_logo JSONB DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS platform_logo_url TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS platform_tagline TEXT NOT NULL DEFAULT 'Grow Smarter. Operate Better.',
        ADD COLUMN IF NOT EXISTS footer_copyright TEXT NOT NULL DEFAULT 'Zyvora Enterprise ERP • Built for a Smarter Business',
        ADD COLUMN IF NOT EXISTS toast_style TEXT NOT NULL DEFAULT 'MODERN_CARD',
        ADD COLUMN IF NOT EXISTS toast_position TEXT NOT NULL DEFAULT 'bottom-right',
        ADD COLUMN IF NOT EXISTS toast_duration INTEGER NOT NULL DEFAULT 4,
        ADD COLUMN IF NOT EXISTS primary_domain TEXT NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS cloudflare_cname_target TEXT NOT NULL DEFAULT '';
    `);
    await pg.query(
      `INSERT INTO public.platform_settings (
         id, platform_name, support_email, default_package_code,
         allow_self_signup, maintenance_mode, maintenance_message,
         enforce_strong_password, session_timeout_hours, platform_logo, platform_logo_url, platform_tagline, footer_copyright
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13)
       ON CONFLICT (id) DO NOTHING`,
      [
        DEFAULT_SETTINGS.id,
        DEFAULT_SETTINGS.platformName,
        DEFAULT_SETTINGS.supportEmail,
        DEFAULT_SETTINGS.defaultPackageCode,
        DEFAULT_SETTINGS.allowSelfSignup,
        DEFAULT_SETTINGS.maintenanceMode,
        DEFAULT_SETTINGS.maintenanceMessage,
        DEFAULT_SETTINGS.enforceStrongPassword,
        DEFAULT_SETTINGS.sessionTimeoutHours,
        null,
        DEFAULT_SETTINGS.platformLogoUrl,
        DEFAULT_SETTINGS.platformTagline,
        DEFAULT_SETTINGS.footerCopyright,
      ]
    );
    pgReady = true;
    return;
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite || sqliteReady) return;
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS platform_tenants (
      id TEXT PRIMARY KEY,
      tenant_code TEXT NOT NULL UNIQUE,
      tenant_name TEXT NOT NULL,
      tier TEXT NOT NULL DEFAULT 'ENTERPRISE',
      package_code TEXT NOT NULL DEFAULT 'ENTERPRISE',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      owner_email TEXT NOT NULL DEFAULT '',
      custom_domain TEXT NOT NULL DEFAULT '',
      max_users INTEGER NOT NULL DEFAULT 25,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS platform_packages (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      monthly_price INTEGER NOT NULL DEFAULT 0,
      yearly_price INTEGER NOT NULL DEFAULT 0,
      max_users INTEGER NOT NULL DEFAULT 5,
      max_businesses INTEGER NOT NULL DEFAULT 1,
      max_branches INTEGER NOT NULL DEFAULT 3,
      included_modules TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      is_system INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS platform_module_configs (
      module_code TEXT PRIMARY KEY,
      module_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'CORE',
      description TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      min_package TEXT NOT NULL DEFAULT 'STARTER',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS platform_settings (
      id TEXT PRIMARY KEY,
      platform_name TEXT NOT NULL,
      support_email TEXT NOT NULL,
      default_package_code TEXT NOT NULL,
      allow_self_signup INTEGER NOT NULL DEFAULT 1,
      maintenance_mode INTEGER NOT NULL DEFAULT 0,
      maintenance_message TEXT NOT NULL DEFAULT '',
      enforce_strong_password INTEGER NOT NULL DEFAULT 1,
      session_timeout_hours INTEGER NOT NULL DEFAULT 24,
      platform_logo TEXT NOT NULL DEFAULT '',
      platform_logo_url TEXT NOT NULL DEFAULT '',
      platform_tagline TEXT NOT NULL DEFAULT 'Grow Smarter. Operate Better.',
      footer_copyright TEXT NOT NULL DEFAULT 'Zyvora Enterprise ERP • Built for a Smarter Business',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const settingsCols = sqlite.prepare(`PRAGMA table_info(platform_settings)`).all() as Array<{ name: string }>;
  const colNames = new Set(settingsCols.map((c) => c.name));
  if (!colNames.has('platform_logo')) {
    sqlite.exec(`ALTER TABLE platform_settings ADD COLUMN platform_logo TEXT NOT NULL DEFAULT ''`);
  }
  if (!colNames.has('platform_logo_url')) {
    sqlite.exec(`ALTER TABLE platform_settings ADD COLUMN platform_logo_url TEXT NOT NULL DEFAULT ''`);
  }
  if (!colNames.has('platform_tagline')) {
    sqlite.exec(
      `ALTER TABLE platform_settings ADD COLUMN platform_tagline TEXT NOT NULL DEFAULT 'Grow Smarter. Operate Better.'`
    );
  }
  if (!colNames.has('footer_copyright')) {
    sqlite.exec(
      `ALTER TABLE platform_settings ADD COLUMN footer_copyright TEXT NOT NULL DEFAULT 'Zyvora Enterprise ERP • Built for a Smarter Business'`
    );
  }
  if (!colNames.has('toast_style')) {
    sqlite.exec(
      `ALTER TABLE platform_settings ADD COLUMN toast_style TEXT NOT NULL DEFAULT 'MODERN_CARD'`
    );
  }
  if (!colNames.has('toast_position')) {
    sqlite.exec(
      `ALTER TABLE platform_settings ADD COLUMN toast_position TEXT NOT NULL DEFAULT 'bottom-right'`
    );
  }
  if (!colNames.has('toast_duration')) {
    sqlite.exec(
      `ALTER TABLE platform_settings ADD COLUMN toast_duration INTEGER NOT NULL DEFAULT 4`
    );
  }
  if (!colNames.has('primary_domain')) {
    sqlite.exec(
      `ALTER TABLE platform_settings ADD COLUMN primary_domain TEXT NOT NULL DEFAULT ''`
    );
  }
  if (!colNames.has('cloudflare_cname_target')) {
    sqlite.exec(
      `ALTER TABLE platform_settings ADD COLUMN cloudflare_cname_target TEXT NOT NULL DEFAULT ''`
    );
  }

  const tenantCols = sqlite.prepare(`PRAGMA table_info(platform_tenants)`).all() as Array<{ name: string }>;
  const tenantColSet = new Set(tenantCols.map((c) => c.name));
  if (!tenantColSet.has('domain_status')) {
    sqlite.exec(`ALTER TABLE platform_tenants ADD COLUMN domain_status TEXT NOT NULL DEFAULT 'UNCONFIGURED'`);
  }
  if (!tenantColSet.has('domain_verification_token')) {
    sqlite.exec(`ALTER TABLE platform_tenants ADD COLUMN domain_verification_token TEXT NOT NULL DEFAULT ''`);
  }
  if (!tenantColSet.has('domain_verified_at')) {
    sqlite.exec(`ALTER TABLE platform_tenants ADD COLUMN domain_verified_at TEXT DEFAULT NULL`);
  }
  if (!tenantColSet.has('domain_branding_name')) {
    sqlite.exec(`ALTER TABLE platform_tenants ADD COLUMN domain_branding_name TEXT NOT NULL DEFAULT ''`);
  }
  if (!tenantColSet.has('domain_branding_tagline')) {
    sqlite.exec(`ALTER TABLE platform_tenants ADD COLUMN domain_branding_tagline TEXT NOT NULL DEFAULT ''`);
  }
  if (!tenantColSet.has('domain_logo_url')) {
    sqlite.exec(`ALTER TABLE platform_tenants ADD COLUMN domain_logo_url TEXT NOT NULL DEFAULT ''`);
  }
  sqlite.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_tenants_custom_domain_unique
      ON platform_tenants (custom_domain)
      WHERE custom_domain <> '';
  `);

  sqlite
    .prepare(
      `INSERT OR IGNORE INTO platform_tenants (id, tenant_code, tenant_name, tier, package_code, status)
       VALUES (?, 'TEN001', 'Hizaki Group', 'ENTERPRISE', 'ENTERPRISE', 'ACTIVE')`
    )
    .run(DEFAULT_TENANT_ID);

  const insertPkg = sqlite.prepare(
    `INSERT OR IGNORE INTO platform_packages (
       code, name, description, monthly_price, yearly_price,
       max_users, max_businesses, max_branches, included_modules, is_active, is_system
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const pkg of DEFAULT_PACKAGES) {
    insertPkg.run(
      pkg.code,
      pkg.name,
      pkg.description,
      pkg.monthlyPrice,
      pkg.yearlyPrice,
      pkg.maxUsers,
      pkg.maxBusinesses,
      pkg.maxBranches,
      JSON.stringify(pkg.includedModules),
      pkg.isActive ? 1 : 0,
      pkg.isSystem ? 1 : 0
    );
  }

  const insertMod = sqlite.prepare(
    `INSERT OR IGNORE INTO platform_module_configs (module_code, module_name, category, description, is_enabled, min_package)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const mod of DEFAULT_MODULES) {
    insertMod.run(
      mod.moduleCode,
      mod.moduleName,
      mod.category,
      mod.description,
      mod.isEnabled ? 1 : 0,
      mod.minPackage
    );
  }

  sqlite
    .prepare(
      `INSERT OR IGNORE INTO platform_settings (
         id, platform_name, support_email, default_package_code,
         allow_self_signup, maintenance_mode, maintenance_message,
         enforce_strong_password, session_timeout_hours,
         platform_logo, platform_logo_url, platform_tagline, footer_copyright
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      DEFAULT_SETTINGS.id,
      DEFAULT_SETTINGS.platformName,
      DEFAULT_SETTINGS.supportEmail,
      DEFAULT_SETTINGS.defaultPackageCode,
      DEFAULT_SETTINGS.allowSelfSignup ? 1 : 0,
      DEFAULT_SETTINGS.maintenanceMode ? 1 : 0,
      DEFAULT_SETTINGS.maintenanceMessage,
      DEFAULT_SETTINGS.enforceStrongPassword ? 1 : 0,
      DEFAULT_SETTINGS.sessionTimeoutHours,
      '',
      DEFAULT_SETTINGS.platformLogoUrl,
      DEFAULT_SETTINGS.platformTagline,
      DEFAULT_SETTINGS.footerCopyright
    );

  sqliteReady = true;
}

function normalizeDomainStatus(raw: unknown, customDomain: string): DomainVerificationStatus {
  if (!customDomain) return 'UNCONFIGURED';
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'VERIFIED') return 'VERIFIED';
  return 'PENDING';
}

export async function syncAllowedHostsFromStore(): Promise<void> {
  try {
    const [tenants, settings] = await Promise.all([
      listPlatformTenants(),
      getPlatformSettings(),
    ]);
    const hosts: string[] = [];
    for (const t of tenants) {
      if (t.customDomain) {
        hosts.push(t.customDomain);
      }
    }
    if (settings.primaryDomain) {
      hosts.push(settings.primaryDomain);
    }
    if (settings.cloudflareCnameTarget) {
      hosts.push(settings.cloudflareCnameTarget);
    }
    syncBetterAuthAllowedHosts(hosts);
  } catch {
    // Keep baseline allowed hosts if store is not ready yet
  }
}

export async function listPlatformTenants(): Promise<PlatformTenantRecord[]> {
  await ensurePlatformTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(`
      SELECT
        t.id::text AS id,
        t.tenant_code,
        t.tenant_name,
        t.tier,
        COALESCE(t.package_code, t.tier, 'ENTERPRISE') AS package_code,
        t.status,
        COALESCE(t.owner_email, '') AS owner_email,
        COALESCE(t.max_users, 25) AS max_users,
        COALESCE(t.notes, '') AS notes,
        t.created_at,
        t.updated_at,
        COALESCE(t.custom_domain, '') AS custom_domain,
        COALESCE(t.domain_status, 'UNCONFIGURED') AS domain_status,
        COALESCE(t.domain_verification_token, '') AS domain_verification_token,
        t.domain_verified_at,
        COALESCE(t.domain_branding_name, '') AS domain_branding_name,
        COALESCE(t.domain_branding_tagline, '') AS domain_branding_tagline,
        COALESCE(t.domain_logo_url, '') AS domain_logo_url,
        COALESCE(b.biz_count, 0)::int AS business_count,
        COALESCE(u.user_count, 0)::int AS user_count
      FROM public.tenants t
      LEFT JOIN (
        SELECT tenant_id::text AS tid, COUNT(*) AS biz_count
        FROM public.businesses
        GROUP BY tenant_id::text
      ) b ON b.tid = t.id::text
      LEFT JOIN (
        SELECT "tenantId" AS tid, COUNT(*) AS user_count
        FROM "user"
        GROUP BY "tenantId"
      ) u ON u.tid = t.id::text
      ORDER BY t.created_at ASC
    `);
    return res.rows.map((r) => {
      const customDomain = normalizeDomainHost(String(r.custom_domain || ''));
      return {
        id: String(r.id),
        tenantCode: String(r.tenant_code),
        tenantName: String(r.tenant_name),
        tier: String(r.tier),
        packageCode: String(r.package_code),
        status: (String(r.status).toUpperCase() as TenantStatus) || 'ACTIVE',
        ownerEmail: String(r.owner_email || ''),
        customDomain,
        domainStatus: normalizeDomainStatus(r.domain_status, customDomain),
        domainVerificationToken: String(r.domain_verification_token || ''),
        domainVerifiedAt: r.domain_verified_at ? new Date(r.domain_verified_at).toISOString() : null,
        domainBrandingName: String(r.domain_branding_name || ''),
        domainBrandingTagline: String(r.domain_branding_tagline || ''),
        domainLogoUrl: String(r.domain_logo_url || ''),
        maxUsers: Number(r.max_users || 25),
        notes: String(r.notes || ''),
        businessCount: Number(r.business_count || 0),
        userCount: Number(r.user_count || 0),
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      };
    });
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite) return [];
  const rows = sqlite
    .prepare(
      `SELECT t.*,
              COALESCE(t.custom_domain, '') AS custom_domain,
              (SELECT COUNT(*) FROM "user" u WHERE u.tenantId = t.id) AS user_count
       FROM platform_tenants t
       ORDER BY t.created_at ASC`
    )
    .all() as Array<Record<string, any>>;

  return rows.map((r) => {
    const customDomain = normalizeDomainHost(String(r.custom_domain || ''));
    return {
      id: String(r.id),
      tenantCode: String(r.tenant_code),
      tenantName: String(r.tenant_name),
      tier: String(r.tier),
      packageCode: String(r.package_code || r.tier),
      status: (String(r.status).toUpperCase() as TenantStatus) || 'ACTIVE',
      ownerEmail: String(r.owner_email || ''),
      customDomain,
      domainStatus: normalizeDomainStatus(r.domain_status, customDomain),
      domainVerificationToken: String(r.domain_verification_token || ''),
      domainVerifiedAt: r.domain_verified_at ? String(r.domain_verified_at) : null,
      domainBrandingName: String(r.domain_branding_name || ''),
      domainBrandingTagline: String(r.domain_branding_tagline || ''),
      domainLogoUrl: String(r.domain_logo_url || ''),
      maxUsers: Number(r.max_users || 25),
      notes: String(r.notes || ''),
      businessCount: r.id === DEFAULT_TENANT_ID ? 1 : 0,
      userCount: Number(r.user_count || 0),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });
}

function validateCustomDomainInput(rawDomain: string): string {
  const normalized = normalizeDomainHost(rawDomain);
  if (!normalized) return '';
  if (!isValidCustomDomain(normalized)) {
    throw new Error(
      'Format custom domain tidak valid. Gunakan domain penuh seperti erp.perusahaan.com tanpa http:// atau port.'
    );
  }
  return normalized;
}

export async function createPlatformTenant(input: {
  tenantCode: string;
  tenantName: string;
  packageCode: string;
  status: TenantStatus;
  ownerEmail: string;
  customDomain: string;
  domainBrandingName?: string;
  domainBrandingTagline?: string;
  domainLogoUrl?: string;
  maxUsers: number;
  notes: string;
}): Promise<PlatformTenantRecord> {
  await ensurePlatformTablesReady();
  const id = crypto.randomUUID();
  const code = input.tenantCode.trim().toUpperCase();
  const pkgCode = input.packageCode.trim().toUpperCase() || 'STARTER';
  const customDomain = validateCustomDomainInput(input.customDomain);

  if (customDomain) {
    const existing = await listPlatformTenants();
    if (existing.some((t) => t.customDomain === customDomain)) {
      throw new Error(`Custom domain ${customDomain} sudah digunakan oleh tenant lain.`);
    }
  }

  const domainStatus: DomainVerificationStatus = customDomain ? 'PENDING' : 'UNCONFIGURED';
  const domainVerificationToken = customDomain ? generateDomainVerificationToken() : '';
  const domainBrandingName = String(input.domainBrandingName ?? '').trim();
  const domainBrandingTagline = String(input.domainBrandingTagline ?? '').trim();
  const domainLogoUrl = String(input.domainLogoUrl ?? '').trim();

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `INSERT INTO public.tenants (
         id, tenant_code, tenant_name, tier, package_code, status, owner_email,
         custom_domain, domain_status, domain_verification_token, domain_verified_at,
         domain_branding_name, domain_branding_tagline, domain_logo_url,
         max_users, notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULL, $11, $12, $13, $14, $15)`,
      [
        id,
        code,
        input.tenantName.trim(),
        pkgCode,
        pkgCode,
        input.status,
        input.ownerEmail.trim(),
        customDomain,
        domainStatus,
        domainVerificationToken,
        domainBrandingName,
        domainBrandingTagline,
        domainLogoUrl,
        input.maxUsers,
        input.notes.trim(),
      ]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `INSERT INTO platform_tenants (
           id, tenant_code, tenant_name, tier, package_code, status, owner_email,
           custom_domain, domain_status, domain_verification_token, domain_verified_at,
           domain_branding_name, domain_branding_tagline, domain_logo_url,
           max_users, notes
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        code,
        input.tenantName.trim(),
        pkgCode,
        pkgCode,
        input.status,
        input.ownerEmail.trim(),
        customDomain,
        domainStatus,
        domainVerificationToken,
        domainBrandingName,
        domainBrandingTagline,
        domainLogoUrl,
        input.maxUsers,
        input.notes.trim()
      );
  }

  invalidateDomainCache();
  await syncAllowedHostsFromStore();
  const all = await listPlatformTenants();
  return all.find((t) => t.id === id)!;
}

export async function updatePlatformTenant(
  id: string,
  input: {
    tenantName?: string;
    packageCode?: string;
    status?: TenantStatus;
    ownerEmail?: string;
    customDomain?: string;
    domainBrandingName?: string;
    domainBrandingTagline?: string;
    domainLogoUrl?: string;
    regenerateDomainToken?: boolean;
    maxUsers?: number;
    notes?: string;
  }
): Promise<PlatformTenantRecord | null> {
  await ensurePlatformTablesReady();
  const all = await listPlatformTenants();
  const existing = all.find((t) => t.id === id);
  if (!existing) return null;

  const nextName = input.tenantName !== undefined ? input.tenantName.trim() : existing.tenantName;
  const nextPkg =
    input.packageCode !== undefined ? input.packageCode.trim().toUpperCase() : existing.packageCode;
  const nextStatus = input.status ?? existing.status;
  const nextEmail = input.ownerEmail !== undefined ? input.ownerEmail.trim() : existing.ownerEmail;
  const nextDomain =
    input.customDomain !== undefined
      ? validateCustomDomainInput(input.customDomain)
      : existing.customDomain;

  if (nextDomain && all.some((t) => t.id !== id && t.customDomain === nextDomain)) {
    throw new Error(`Custom domain ${nextDomain} sudah digunakan oleh tenant lain.`);
  }

  const domainChanged = nextDomain !== existing.customDomain;
  let nextDomainStatus: DomainVerificationStatus = existing.domainStatus;
  let nextDomainToken = existing.domainVerificationToken;
  let nextDomainVerifiedAt = existing.domainVerifiedAt;

  if (!nextDomain) {
    nextDomainStatus = 'UNCONFIGURED';
    nextDomainToken = '';
    nextDomainVerifiedAt = null;
  } else if (domainChanged || input.regenerateDomainToken) {
    nextDomainStatus = 'PENDING';
    nextDomainToken = generateDomainVerificationToken();
    nextDomainVerifiedAt = null;
  } else if (!nextDomainToken) {
    nextDomainToken = generateDomainVerificationToken();
    if (nextDomainStatus === 'UNCONFIGURED') {
      nextDomainStatus = 'PENDING';
    }
  }

  const nextBrandingName =
    input.domainBrandingName !== undefined
      ? input.domainBrandingName.trim()
      : existing.domainBrandingName;
  const nextBrandingTagline =
    input.domainBrandingTagline !== undefined
      ? input.domainBrandingTagline.trim()
      : existing.domainBrandingTagline;
  const nextLogoUrl =
    input.domainLogoUrl !== undefined ? input.domainLogoUrl.trim() : existing.domainLogoUrl;

  const nextMaxUsers = input.maxUsers !== undefined ? input.maxUsers : existing.maxUsers;
  const nextNotes = input.notes !== undefined ? input.notes.trim() : existing.notes;

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `UPDATE public.tenants
       SET tenant_name = $2, tier = $3, package_code = $4, status = $5,
           owner_email = $6, custom_domain = $7, domain_status = $8,
           domain_verification_token = $9, domain_verified_at = ($10::text)::timestamptz,
           domain_branding_name = $11, domain_branding_tagline = $12, domain_logo_url = $13,
           max_users = $14, notes = $15, updated_at = NOW()
       WHERE id::text = $1`,
      [
        id,
        nextName,
        nextPkg,
        nextPkg,
        nextStatus,
        nextEmail,
        nextDomain,
        nextDomainStatus,
        nextDomainToken,
        nextDomainVerifiedAt,
        nextBrandingName,
        nextBrandingTagline,
        nextLogoUrl,
        nextMaxUsers,
        nextNotes,
      ]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `UPDATE platform_tenants
         SET tenant_name = ?, tier = ?, package_code = ?, status = ?,
             owner_email = ?, custom_domain = ?, domain_status = ?,
             domain_verification_token = ?, domain_verified_at = ?,
             domain_branding_name = ?, domain_branding_tagline = ?, domain_logo_url = ?,
             max_users = ?, notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(
        nextName,
        nextPkg,
        nextPkg,
        nextStatus,
        nextEmail,
        nextDomain,
        nextDomainStatus,
        nextDomainToken,
        nextDomainVerifiedAt,
        nextBrandingName,
        nextBrandingTagline,
        nextLogoUrl,
        nextMaxUsers,
        nextNotes,
        id
      );
  }

  invalidateDomainCache();
  await syncAllowedHostsFromStore();
  const refreshed = await listPlatformTenants();
  return refreshed.find((t) => t.id === id) ?? null;
}

export async function verifyAndRecordTenantDomain(id: string): Promise<{
  tenant: PlatformTenantRecord;
  verification: DomainDnsVerificationResult;
} | null> {
  await ensurePlatformTablesReady();
  const [tenants, settings] = await Promise.all([
    listPlatformTenants(),
    getPlatformSettings(),
  ]);
  const target = tenants.find((t) => t.id === id);
  if (!target) return null;
  if (!target.customDomain) {
    throw new Error('Tenant ini belum memiliki custom domain yang dikonfigurasi.');
  }

  const token = target.domainVerificationToken || generateDomainVerificationToken();
  const verification = await verifyCustomDomainDns(
    target.customDomain,
    token,
    settings.cloudflareCnameTarget || settings.primaryDomain
  );

  const nextStatus: DomainVerificationStatus = verification.verified ? 'VERIFIED' : 'PENDING';
  const nextVerifiedAt = verification.verified ? verification.checkedAt : null;

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `UPDATE public.tenants
       SET domain_status = $2, domain_verification_token = $3, domain_verified_at = ($4::text)::timestamptz, updated_at = NOW()
       WHERE id::text = $1`,
      [id, nextStatus, token, nextVerifiedAt]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `UPDATE platform_tenants
         SET domain_status = ?, domain_verification_token = ?, domain_verified_at = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(nextStatus, token, nextVerifiedAt, id);
  }

  invalidateDomainCache();
  await syncAllowedHostsFromStore();
  const refreshed = await listPlatformTenants();
  const updatedTenant = refreshed.find((t) => t.id === id) || target;
  return { tenant: updatedTenant, verification };
}

export async function deletePlatformTenant(id: string): Promise<boolean> {
  await ensurePlatformTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(`DELETE FROM public.tenants WHERE id::text = $1`, [id]);
    invalidateDomainCache();
    await syncAllowedHostsFromStore();
    return (res.rowCount ?? 0) > 0;
  }
  const sqlite = getAuthSqliteDb();
  const res = sqlite?.prepare(`DELETE FROM platform_tenants WHERE id = ?`).run(id);
  invalidateDomainCache();
  await syncAllowedHostsFromStore();
  return Boolean(res && res.changes > 0);
}

// ── Packages ────────────────────────────────────────────────────────────────

export async function listPlatformPackages(): Promise<PlatformPackageRecord[]> {
  await ensurePlatformTablesReady();
  const tenants = await listPlatformTenants();
  const tenantCounts = new Map<string, number>();
  for (const t of tenants) {
    const key = (t.packageCode || t.tier || '').toUpperCase();
    tenantCounts.set(key, (tenantCounts.get(key) ?? 0) + 1);
  }

  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `SELECT code, name, description, monthly_price, yearly_price,
              max_users, max_businesses, max_branches, included_modules,
              is_active, is_system, created_at, updated_at
       FROM public.platform_packages
       ORDER BY monthly_price ASC, code ASC`
    );
    return res.rows.map((r) => ({
      code: String(r.code),
      name: String(r.name),
      description: String(r.description || ''),
      monthlyPrice: Number(r.monthly_price || 0),
      yearlyPrice: Number(r.yearly_price || 0),
      maxUsers: Number(r.max_users || 5),
      maxBusinesses: Number(r.max_businesses || 1),
      maxBranches: Number(r.max_branches || 3),
      includedModules: parseStringArray(r.included_modules),
      isActive: Boolean(r.is_active),
      isSystem: Boolean(r.is_system),
      tenantCount: tenantCounts.get(String(r.code).toUpperCase()) ?? 0,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite) return [];
  const rows = sqlite
    .prepare(`SELECT * FROM platform_packages ORDER BY monthly_price ASC, code ASC`)
    .all() as Array<Record<string, any>>;

  return rows.map((r) => ({
    code: String(r.code),
    name: String(r.name),
    description: String(r.description || ''),
    monthlyPrice: Number(r.monthly_price || 0),
    yearlyPrice: Number(r.yearly_price || 0),
    maxUsers: Number(r.max_users || 5),
    maxBusinesses: Number(r.max_businesses || 1),
    maxBranches: Number(r.max_branches || 3),
    includedModules: parseStringArray(r.included_modules),
    isActive: Boolean(r.is_active),
    isSystem: Boolean(r.is_system),
    tenantCount: tenantCounts.get(String(r.code).toUpperCase()) ?? 0,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export async function createPlatformPackage(input: {
  code: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxUsers: number;
  maxBusinesses: number;
  maxBranches: number;
  includedModules: string[];
  isActive: boolean;
}): Promise<PlatformPackageRecord> {
  await ensurePlatformTablesReady();
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `INSERT INTO public.platform_packages (
         code, name, description, monthly_price, yearly_price,
         max_users, max_businesses, max_branches, included_modules, is_active, is_system
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, FALSE)`,
      [
        code,
        input.name.trim(),
        input.description.trim(),
        input.monthlyPrice,
        input.yearlyPrice,
        input.maxUsers,
        input.maxBusinesses,
        input.maxBranches,
        JSON.stringify(input.includedModules),
        input.isActive,
      ]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `INSERT INTO platform_packages (
           code, name, description, monthly_price, yearly_price,
           max_users, max_businesses, max_branches, included_modules, is_active, is_system
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        code,
        input.name.trim(),
        input.description.trim(),
        input.monthlyPrice,
        input.yearlyPrice,
        input.maxUsers,
        input.maxBusinesses,
        input.maxBranches,
        JSON.stringify(input.includedModules),
        input.isActive ? 1 : 0
      );
  }

  const all = await listPlatformPackages();
  return all.find((p) => p.code === code)!;
}

export async function updatePlatformPackage(
  code: string,
  input: {
    name?: string;
    description?: string;
    monthlyPrice?: number;
    yearlyPrice?: number;
    maxUsers?: number;
    maxBusinesses?: number;
    maxBranches?: number;
    includedModules?: string[];
    isActive?: boolean;
  }
): Promise<PlatformPackageRecord | null> {
  await ensurePlatformTablesReady();
  const normalized = code.trim().toUpperCase();
  const all = await listPlatformPackages();
  const existing = all.find((p) => p.code === normalized);
  if (!existing) return null;

  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  const nextDesc = input.description !== undefined ? input.description.trim() : existing.description;
  const nextMonthly = input.monthlyPrice !== undefined ? input.monthlyPrice : existing.monthlyPrice;
  const nextYearly = input.yearlyPrice !== undefined ? input.yearlyPrice : existing.yearlyPrice;
  const nextUsers = input.maxUsers !== undefined ? input.maxUsers : existing.maxUsers;
  const nextBiz = input.maxBusinesses !== undefined ? input.maxBusinesses : existing.maxBusinesses;
  const nextBranch = input.maxBranches !== undefined ? input.maxBranches : existing.maxBranches;
  const nextMods =
    input.includedModules !== undefined ? input.includedModules : existing.includedModules;
  const nextActive = input.isActive !== undefined ? input.isActive : existing.isActive;

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `UPDATE public.platform_packages
       SET name = $2, description = $3, monthly_price = $4, yearly_price = $5,
           max_users = $6, max_businesses = $7, max_branches = $8,
           included_modules = $9::jsonb, is_active = $10, updated_at = NOW()
       WHERE code = $1`,
      [
        normalized,
        nextName,
        nextDesc,
        nextMonthly,
        nextYearly,
        nextUsers,
        nextBiz,
        nextBranch,
        JSON.stringify(nextMods),
        nextActive,
      ]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `UPDATE platform_packages
         SET name = ?, description = ?, monthly_price = ?, yearly_price = ?,
             max_users = ?, max_businesses = ?, max_branches = ?,
             included_modules = ?, is_active = ?, updated_at = datetime('now')
         WHERE code = ?`
      )
      .run(
        nextName,
        nextDesc,
        nextMonthly,
        nextYearly,
        nextUsers,
        nextBiz,
        nextBranch,
        JSON.stringify(nextMods),
        nextActive ? 1 : 0,
        normalized
      );
  }

  const refreshed = await listPlatformPackages();
  return refreshed.find((p) => p.code === normalized) ?? null;
}

export async function deletePlatformPackage(code: string): Promise<boolean> {
  await ensurePlatformTablesReady();
  const normalized = code.trim().toUpperCase();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `DELETE FROM public.platform_packages WHERE code = $1 AND is_system = FALSE`,
      [normalized]
    );
    return (res.rowCount ?? 0) > 0;
  }
  const sqlite = getAuthSqliteDb();
  const res = sqlite
    ?.prepare(`DELETE FROM platform_packages WHERE code = ? AND is_system = 0`)
    .run(normalized);
  return Boolean(res && res.changes > 0);
}

// ── Module Configs (Pengaturan Modul) ───────────────────────────────────────

export async function listPlatformModuleConfigs(): Promise<PlatformModuleConfig[]> {
  await ensurePlatformTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `SELECT module_code, module_name, category, description, is_enabled, min_package, updated_at
       FROM public.platform_module_configs
       ORDER BY category ASC, module_name ASC`
    );
    return res.rows.map((r) => ({
      moduleCode: String(r.module_code),
      moduleName: String(r.module_name),
      category: String(r.category),
      description: String(r.description || ''),
      isEnabled: Boolean(r.is_enabled),
      minPackage: String(r.min_package || 'STARTER'),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite) return [];
  const rows = sqlite
    .prepare(`SELECT * FROM platform_module_configs ORDER BY category ASC, module_name ASC`)
    .all() as Array<Record<string, any>>;

  return rows.map((r) => ({
    moduleCode: String(r.module_code),
    moduleName: String(r.module_name),
    category: String(r.category),
    description: String(r.description || ''),
    isEnabled: Boolean(r.is_enabled),
    minPackage: String(r.min_package || 'STARTER'),
    updatedAt: String(r.updated_at),
  }));
}

export async function updatePlatformModuleConfigs(
  updates: Array<{ moduleCode: string; isEnabled: boolean; minPackage?: string }>
): Promise<PlatformModuleConfig[]> {
  await ensurePlatformTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    for (const item of updates) {
      const code = item.moduleCode.trim();
      const minPkg = item.minPackage ? item.minPackage.trim().toUpperCase() : undefined;
      if (minPkg) {
        await pg.query(
          `UPDATE public.platform_module_configs
           SET is_enabled = $2, min_package = $3, updated_at = NOW()
           WHERE module_code = $1`,
          [code, item.isEnabled, minPkg]
        );
      } else {
        await pg.query(
          `UPDATE public.platform_module_configs
           SET is_enabled = $2, updated_at = NOW()
           WHERE module_code = $1`,
          [code, item.isEnabled]
        );
      }
    }
  } else {
    const sqlite = getAuthSqliteDb();
    for (const item of updates) {
      const code = item.moduleCode.trim();
      const minPkg = item.minPackage ? item.minPackage.trim().toUpperCase() : undefined;
      if (minPkg) {
        sqlite
          ?.prepare(
            `UPDATE platform_module_configs
             SET is_enabled = ?, min_package = ?, updated_at = datetime('now')
             WHERE module_code = ?`
          )
          .run(item.isEnabled ? 1 : 0, minPkg, code);
      } else {
        sqlite
          ?.prepare(
            `UPDATE platform_module_configs
             SET is_enabled = ?, updated_at = datetime('now')
             WHERE module_code = ?`
          )
          .run(item.isEnabled ? 1 : 0, code);
      }
    }
  }
  return listPlatformModuleConfigs();
}

// ── Platform Settings ───────────────────────────────────────────────────────

export async function getPlatformSettings(): Promise<PlatformSettingsRecord> {
  await ensurePlatformTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(`SELECT * FROM public.platform_settings WHERE id = 'global' LIMIT 1`);
    const r = res.rows[0];
    if (r) {
      const updatedAt = new Date(r.updated_at).toISOString();
      const logo = parsePlatformLogo(r.platform_logo);
      return {
        id: String(r.id),
        platformName: String(r.platform_name),
        supportEmail: String(r.support_email),
        defaultPackageCode: String(r.default_package_code),
        allowSelfSignup: Boolean(r.allow_self_signup),
        maintenanceMode: Boolean(r.maintenance_mode),
        maintenanceMessage: String(r.maintenance_message || ''),
        enforceStrongPassword: Boolean(r.enforce_strong_password),
        sessionTimeoutHours: Number(r.session_timeout_hours || 24),
        platformLogo: logo,
        platformLogoUrl: resolvePlatformLogoUrl(logo, r.platform_logo_url, updatedAt),
        platformTagline: String(r.platform_tagline || 'Grow Smarter. Operate Better.'),
        footerCopyright: String(r.footer_copyright || 'Zyvora Enterprise ERP • Built for a Smarter Business'),
        primaryDomain: normalizeDomainHost(String(r.primary_domain || '')),
        cloudflareCnameTarget: normalizeDomainHost(String(r.cloudflare_cname_target || '')),
        toastStyle: String(r.toast_style || 'MODERN_CARD'),
        toastPosition: String(r.toast_position || 'bottom-right'),
        toastDuration: r.toast_duration !== undefined && r.toast_duration !== null ? Number(r.toast_duration) : 4,
        updatedAt,
      };
    }
  } else {
    const sqlite = getAuthSqliteDb();
    const r = sqlite
      ?.prepare(`SELECT * FROM platform_settings WHERE id = 'global' LIMIT 1`)
      .get() as Record<string, any> | undefined;
    if (r) {
      const updatedAt = String(r.updated_at);
      const logo = parsePlatformLogo(r.platform_logo);
      return {
        id: String(r.id),
        platformName: String(r.platform_name),
        supportEmail: String(r.support_email),
        defaultPackageCode: String(r.default_package_code),
        allowSelfSignup: Boolean(r.allow_self_signup),
        maintenanceMode: Boolean(r.maintenance_mode),
        maintenanceMessage: String(r.maintenance_message || ''),
        enforceStrongPassword: Boolean(r.enforce_strong_password),
        sessionTimeoutHours: Number(r.session_timeout_hours || 24),
        platformLogo: logo,
        platformLogoUrl: resolvePlatformLogoUrl(logo, r.platform_logo_url, updatedAt),
        platformTagline: String(r.platform_tagline || 'Grow Smarter. Operate Better.'),
        footerCopyright: String(r.footer_copyright || 'Zyvora Enterprise ERP • Built for a Smarter Business'),
        primaryDomain: normalizeDomainHost(String(r.primary_domain || '')),
        cloudflareCnameTarget: normalizeDomainHost(String(r.cloudflare_cname_target || '')),
        toastStyle: String(r.toast_style || 'MODERN_CARD'),
        toastPosition: String(r.toast_position || 'bottom-right'),
        toastDuration: r.toast_duration !== undefined && r.toast_duration !== null ? Number(r.toast_duration) : 4,
        updatedAt,
      };
    }
  }

  return {
    ...DEFAULT_SETTINGS,
    updatedAt: new Date().toISOString(),
  };
}

export async function updatePlatformSettings(
  input: Partial<Omit<PlatformSettingsRecord, 'id' | 'updatedAt'>>
): Promise<PlatformSettingsRecord> {
  await ensurePlatformTablesReady();
  const current = await getPlatformSettings();
  const nextLogo =
    input.platformLogo !== undefined ? parsePlatformLogo(input.platformLogo) : current.platformLogo;
  const nextLogoUrl = nextLogo?.objectKey
    ? `/api/platform/branding/logo?v=${Date.now()}`
    : input.platformLogo === null
      ? ''
      : input.platformLogoUrl !== undefined
        ? input.platformLogoUrl.trim()
        : current.platformLogoUrl;

  const nextPrimaryDomain =
    input.primaryDomain !== undefined
      ? validateCustomDomainInput(input.primaryDomain)
      : current.primaryDomain;
  const nextCloudflareTarget =
    input.cloudflareCnameTarget !== undefined
      ? validateCustomDomainInput(input.cloudflareCnameTarget)
      : current.cloudflareCnameTarget;

  const next: Omit<PlatformSettingsRecord, 'updatedAt'> = {
    id: 'global',
    platformName: input.platformName?.trim() || current.platformName,
    supportEmail: input.supportEmail?.trim() || current.supportEmail,
    defaultPackageCode:
      input.defaultPackageCode?.trim().toUpperCase() || current.defaultPackageCode,
    allowSelfSignup:
      input.allowSelfSignup !== undefined ? input.allowSelfSignup : current.allowSelfSignup,
    maintenanceMode:
      input.maintenanceMode !== undefined ? input.maintenanceMode : current.maintenanceMode,
    maintenanceMessage:
      input.maintenanceMessage !== undefined
        ? input.maintenanceMessage.trim()
        : current.maintenanceMessage,
    enforceStrongPassword:
      input.enforceStrongPassword !== undefined
        ? input.enforceStrongPassword
        : current.enforceStrongPassword,
    sessionTimeoutHours:
      input.sessionTimeoutHours !== undefined
        ? Math.max(1, Math.min(720, Number(input.sessionTimeoutHours) || 24))
        : current.sessionTimeoutHours,
    platformLogo: nextLogo,
    platformLogoUrl: nextLogoUrl,
    platformTagline:
      input.platformTagline !== undefined ? input.platformTagline.trim() : current.platformTagline,
    footerCopyright:
      input.footerCopyright !== undefined ? input.footerCopyright.trim() : current.footerCopyright,
    primaryDomain: nextPrimaryDomain,
    cloudflareCnameTarget: nextCloudflareTarget,
    toastStyle: input.toastStyle || current.toastStyle || 'MODERN_CARD',
    toastPosition: input.toastPosition || current.toastPosition || 'bottom-right',
    toastDuration:
      input.toastDuration !== undefined
        ? Number(input.toastDuration)
        : current.toastDuration !== undefined
        ? Number(current.toastDuration)
        : 4,
  };

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `UPDATE public.platform_settings
       SET platform_name = $1, support_email = $2, default_package_code = $3,
           allow_self_signup = $4, maintenance_mode = $5, maintenance_message = $6,
           enforce_strong_password = $7, session_timeout_hours = $8,
           platform_logo = $9::jsonb, platform_logo_url = $10, platform_tagline = $11, footer_copyright = $12,
           toast_style = $13, toast_position = $14, toast_duration = $15,
           primary_domain = $16, cloudflare_cname_target = $17, updated_at = NOW()
       WHERE id = 'global'`,
      [
        next.platformName,
        next.supportEmail,
        next.defaultPackageCode,
        next.allowSelfSignup,
        next.maintenanceMode,
        next.maintenanceMessage,
        next.enforceStrongPassword,
        next.sessionTimeoutHours,
        next.platformLogo ? JSON.stringify(next.platformLogo) : null,
        next.platformLogoUrl,
        next.platformTagline,
        next.footerCopyright,
        next.toastStyle,
        next.toastPosition,
        next.toastDuration,
        next.primaryDomain,
        next.cloudflareCnameTarget,
      ]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `UPDATE platform_settings
         SET platform_name = ?, support_email = ?, default_package_code = ?,
             allow_self_signup = ?, maintenance_mode = ?, maintenance_message = ?,
             enforce_strong_password = ?, session_timeout_hours = ?,
             platform_logo = ?, platform_logo_url = ?, platform_tagline = ?, footer_copyright = ?,
             toast_style = ?, toast_position = ?, toast_duration = ?,
             primary_domain = ?, cloudflare_cname_target = ?, updated_at = datetime('now')
         WHERE id = 'global'`
      )
      .run(
        next.platformName,
        next.supportEmail,
        next.defaultPackageCode,
        next.allowSelfSignup ? 1 : 0,
        next.maintenanceMode ? 1 : 0,
        next.maintenanceMessage,
        next.enforceStrongPassword ? 1 : 0,
        next.sessionTimeoutHours,
        next.platformLogo ? JSON.stringify(next.platformLogo) : '',
        next.platformLogoUrl,
        next.platformTagline,
        next.footerCopyright,
        next.toastStyle,
        next.toastPosition,
        next.toastDuration,
        next.primaryDomain,
        next.cloudflareCnameTarget
      );
  }

  await syncAllowedHostsFromStore();
  return getPlatformSettings();
}

// ── Dashboard Aggregation ───────────────────────────────────────────────────

export async function getPlatformDashboardStats() {
  const [tenants, users, roles, packages, modules, settings] = await Promise.all([
    listPlatformTenants(),
    listUsers(),
    listRoles(),
    listPlatformPackages(),
    listPlatformModuleConfigs(),
    getPlatformSettings(),
  ]);

  const totalBusinesses = tenants.reduce((acc, t) => acc + t.businessCount, 0);
  const activeSessions = users.reduce((acc, u) => acc + u.activeSessions, 0);

  return {
    metrics: {
      totalTenants: tenants.length,
      activeTenants: tenants.filter((t) => t.status === 'ACTIVE').length,
      suspendedTenants: tenants.filter((t) => t.status === 'SUSPENDED').length,
      totalBusinesses,
      totalUsers: users.length,
      activeUsers: users.filter((u) => u.status === 'ACTIVE').length,
      suspendedUsers: users.filter((u) => u.status === 'SUSPENDED').length,
      activeSessions,
      totalRoles: roles.length,
      totalPackages: packages.length,
      activePackages: packages.filter((p) => p.isActive).length,
      enabledModules: modules.filter((m) => m.isEnabled).length,
      totalModules: modules.length,
    },
    infrastructure: {
      authDatabase: getAuthDatabaseType(),
      storageMode: getStorageMode(),
      maintenanceMode: settings.maintenanceMode,
      allowSelfSignup: settings.allowSelfSignup,
      defaultPackageCode: settings.defaultPackageCode,
    },
    tenants,
    recentUsers: users.slice(0, 6),
    packages,
    modules,
  };
}

export async function resetTenantTransactions(tenantId: string): Promise<boolean> {
  await ensurePlatformTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const transactionTables = [
      'quotations',
      'sales_orders',
      'invoices',
      'shipments',
      'purchase_requisitions',
      'purchase_orders',
      'goods_receipts',
      'vendor_bills',
      'supplier_payments',
      'cash_transactions',
      'accounts_receivable',
      'accounts_payable',
      'journal_entries',
      'stock_movements',
      'stock_adjustments',
    ];
    for (const tbl of transactionTables) {
      await pg.query(`DELETE FROM public.${tbl} WHERE tenant_id::text = $1`, [tenantId]).catch(() => {});
    }
  }
  return true;
}

