export type BusinessTier = 'STARTER' | 'PRO' | 'ENTERPRISE';

export type UserRole = 'SUPER_ADMIN' | 'OWNER' | 'ADMIN' | 'STAFF' | 'VIEWER' | (string & {});

export type BusinessPermission =
  | 'business_profile:read'
  | 'business_profile:update'
  | 'business_profile:manage_code'
  | 'business_profile:manage_status'
  | 'audit_log:read'
  | 'org_structure:read'
  | 'org_structure:create_business'
  | 'org_structure:manage_relations'
  | 'users:read'
  | 'users:manage'
  | 'roles:read'
  | 'roles:manage'
  | (string & {});

export interface PermissionCatalogItem {
  code: string;
  label: string;
  description: string;
  source?: 'SYSTEM' | 'AUTO_MENU';
  menuId?: string;
  crudAction?: 'create' | 'read' | 'update' | 'delete';
}

export interface PermissionCatalogGroup {
  moduleId: string;
  moduleLabel: string;
  permissions: PermissionCatalogItem[];
}

export interface ErpRoleRecord {
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ErpUserRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  tenantId: string;
  businessId: string;
  status: 'ACTIVE' | 'SUSPENDED';
  department: string;
  phone: string;
  notes: string;
  activeSessions: number;
  createdAt: string;
  updatedAt: string;
}

export type PlatformTenantStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
export type DomainVerificationStatus = 'UNCONFIGURED' | 'PENDING' | 'VERIFIED';

export interface DomainContextShell {
  isCustomDomain: boolean;
  host: string;
  tenantId?: string;
  tenantCode?: string;
  tenantName?: string;
  status: PlatformTenantStatus;
  domainStatus?: DomainVerificationStatus;
}

export interface DomainDnsVerificationResult {
  domain: string;
  verified: boolean;
  txtMatched: boolean;
  cnameMatched: boolean;
  dnsResolvable: boolean;
  cloudflareProxiedLikely: boolean;
  records: {
    cname: string[];
    ipv4: string[];
    txt: string[];
  };
  checkedAt: string;
  message: string;
}

export interface PlatformTenantRecord {
  id: string;
  tenantCode: string;
  tenantName: string;
  tier: string;
  packageCode: string;
  status: PlatformTenantStatus;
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

export type ToastStyleOption = 'MODERN_CARD' | 'LEFT_ACCENT' | 'COMPACT_PILL' | 'INLINE_BANNER';
export type ToastPositionOption = 'bottom-right' | 'top-right' | 'top-center' | 'bottom-center';

export interface PlatformBranding {
  platformName: string;
  platformLogoUrl: string;
  platformTagline: string;
  footerCopyright: string;
  toastStyle?: ToastStyleOption;
  toastPosition?: ToastPositionOption;
  toastDuration?: number;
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
  platformLogo: FileAttachment | null;
  platformLogoUrl: string;
  platformTagline: string;
  footerCopyright: string;
  primaryDomain: string;
  cloudflareCnameTarget: string;
  toastStyle?: ToastStyleOption;
  toastPosition?: ToastPositionOption;
  toastDuration?: number;
  updatedAt: string;
}

export interface PlatformDashboardPayload {
  metrics: {
    totalTenants: number;
    activeTenants: number;
    suspendedTenants: number;
    totalBusinesses: number;
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    activeSessions: number;
    totalRoles: number;
    totalPackages: number;
    activePackages: number;
    enabledModules: number;
    totalModules: number;
  };
  infrastructure: {
    authDatabase: string;
    storageMode: string;
    maintenanceMode: boolean;
    allowSelfSignup: boolean;
    defaultPackageCode: string;
  };
  tenants: PlatformTenantRecord[];
  recentUsers: ErpUserRecord[];
  packages: PlatformPackageRecord[];
  modules: PlatformModuleConfig[];
}

export type BusinessType =
  | 'COMPANY'
  | 'GROUP'
  | 'ORGANIZATION'
  | 'PT'
  | 'CV'
  | 'FIRMA'
  | 'UMKM'
  | 'INDIVIDUAL';

export type BusinessStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export type StorageMode = 'SUPABASE' | 'LOCAL_FALLBACK';

export interface TenantShell {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  tier: BusinessTier;
}

export interface UserShell {
  id?: string;
  name: string;
  email: string;
  initials: string;
  role: UserRole;
  permissions: BusinessPermission[];
  avatarUrl?: string;
  avatarFile?: FileAttachment | null;
}

export interface HeadquartersAddress {
  negara: string;
  provinsi: string;
  kabupatenKota: string;
  kecamatan: string;
  kelurahanDesa: string;
  kodePos: string;
  alamatLengkap: string;
  koordinatPeta: string;
}

export type TaxConsumerModule =
  | 'SALES'
  | 'PURCHASING'
  | 'FINANCE'
  | 'ACCOUNTING'
  | 'INVOICE';

export interface BusinessTaxInfo {
  taxpayerName: string;
  npwp: string;
  isPkp: boolean;
  pkpNumber: string;
  taxAddress: string;
  taxEmail: string;
}

export interface TaxSnapshotRecord {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  taxVersion: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  capturedAt: string;
  consumerModule?: TaxConsumerModule;
  taxInfo: BusinessTaxInfo;
  actorName?: string;
  actorRole?: UserRole;
}

export type BrandingDocumentType =
  | 'INVOICE'
  | 'QUOTATION'
  | 'SALES_ORDER'
  | 'COMPANY_DOCUMENT';

export interface BusinessBranding {
  primaryLogo: FileAttachment | null;
  documentLogo: FileAttachment | null;
  favicon: FileAttachment | null;
  primaryColor: string;
  secondaryColor: string;
  tagline: string;
}

export interface ResolvedBrandingProfile {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
  documentType?: BrandingDocumentType;
  configured: BusinessBranding;
  effective: {
    primaryLogo: FileAttachment | null;
    documentLogo: FileAttachment | null;
    favicon: FileAttachment | null;
    primaryColor: string;
    secondaryColor: string;
    tagline: string;
  };
  defaultsApplied: {
    primaryLogo: boolean;
    documentLogo: boolean;
    favicon: boolean;
    primaryColor: boolean;
    secondaryColor: boolean;
    tagline: boolean;
    usingZyvoraDefault: boolean;
  };
  brandingUpdatedAt: string;
}

export interface BusinessIdentity {
  tenantId: string;
  businessId: string;
  businessCode: string;
  businessName: string;
  commercialName: string;
  displayName: string;
  businessType: BusinessType;
  businessCategory: string;
  description: string;
  establishedDate: string;
  businessStatus: BusinessStatus;
  logo: FileAttachment | null;
  headquartersAddress: HeadquartersAddress;
  taxInfo?: BusinessTaxInfo;
  taxVersion?: number;
  taxUpdatedAt?: string;
  branding?: BusinessBranding;
  brandingUpdatedAt?: string;
  primaryContact: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  createdAt: string;
  updatedAt: string;
  historicalTransactionCount?: number;
  storageMode?: StorageMode;
  costCenterCode?: string;
  costBudgetMonthly?: number;
  expenseCategory?: string;
  profitCenterCode?: string;
  targetOmzetMonthly?: number;
  omzetReportCategory?: string;
}

export interface BusinessDirectorySummary extends BusinessIdentity {
  branchCount: number;
  activeBranchCount: number;
  locationCount: number;
  historicalTransactionCount: number;
  canAcceptNewTransactions: boolean;
  branches: BranchRecord[];
}

export interface AuditFieldChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  businessId: string;
  module: string;
  entityType: string;
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'STATUS_CHANGE';
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: UserRole;
  beforeData: Record<string, unknown>;
  afterData: Record<string, unknown>;
  changedFields: AuditFieldChange[];
  createdAt: string;
}

export interface FileAttachment {
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  storageProvider?: 'R2' | 'LOCAL';
  objectKey?: string;
  bucket?: string;
  viewUrl?: string;
  previewUrl?: string;
}

export type JenisBadanUsaha =
  | 'PT'
  | 'CV'
  | 'FIRMA'
  | 'PERUSAHAAN_PERSEORANGAN'
  | 'PERSEROAN_PERORANGAN'
  | 'YAYASAN'
  | 'KOPERASI'
  | 'LAINNYA';

export type StatusPerusahaan = 'ACTIVE' | 'INACTIVE' | 'DORMANT';
export type StatusPkp = 'PKP' | 'NON_PKP';
export type StatusRegistrasiPajak = 'REGISTERED' | 'PENDING' | 'EXEMPT' | 'SUSPENDED';
export type StatusNib = 'AKTIF' | 'DALAM_PROSES' | 'DIBEKUKAN' | 'TIDAK_BERLAKU' | '';

export type JenisAlamat =
  | 'ALAMAT_TERDAFTAR'
  | 'ALAMAT_PAJAK'
  | 'KANTOR_PUSAT'
  | 'KANTOR_OPERASIONAL'
  | 'ALAMAT_KORESPONDENSI'
  | 'ALAMAT_CABANG';

export type StatusAlamat = 'AKTIF' | 'TIDAK_AKTIF';

export type StatusLegalitas =
  | 'DRAFT'
  | 'MENUNGGU_VERIFIKASI'
  | 'TERVERIFIKASI'
  | 'AKTIF'
  | 'DITANGGUHKAN'
  | 'DIARSIPKAN';

export type StatusVerifikasi =
  | 'BELUM_DIVERIFIKASI'
  | 'DALAM_PEMERIKSAAN'
  | 'VALID'
  | 'PERLU_PERBAIKAN'
  | 'DITOLAK';

export interface LegalEntityAddress {
  id: string;
  jenisAlamat: JenisAlamat;
  labelAlamat: string;
  negara: string;
  provinsi: string;
  kabupatenKota: string;
  kecamatan: string;
  kelurahanDesa: string;
  kodePos: string;
  alamatLengkap: string;
  statusAlamat: StatusAlamat;
  alamatUtama: boolean;
}

export interface LegalEntityOfficer {
  id: string;
  namaLengkap: string;
  jabatan: string;
  nik: string;
  email: string;
  nomorTelepon: string;
  tanggalMulaiMenjabat: string;
  tanggalSelesaiMenjabat: string;
  dokumenPendukung: FileAttachment | null;
}

export interface LegalEntityDocument {
  id: string;
  namaDokumen: string;
  jenisDokumen: string;
  nomorDokumen: string;
  tanggalTerbit: string;
  tanggalKedaluwarsa: string;
  fileDokumen: FileAttachment | null;
  keterangan: string;
  statusVerifikasi: StatusVerifikasi;
}

export interface LegalEntityRecord {
  id: string;
  businessId: string;
  // Tab 1: Identitas Badan Usaha
  kodeBadanUsaha: string;
  namaLegalPerusahaan: string;
  namaTampilan: string;
  jenisBadanUsaha: JenisBadanUsaha;
  negara: string;
  tanggalPendirian: string;
  statusPerusahaan: StatusPerusahaan;
  emailPerusahaan: string;
  nomorTelepon: string;
  website: string;
  // Tab 2: Data Akta dan Pengesahan
  nomorAktaPendirian: string;
  tanggalAktaPendirian: string;
  namaNotaris: string;
  kotaNotaris: string;
  nomorSkKemenkumham: string;
  tanggalSkKemenkumham: string;
  nomorAktaPerubahanTerakhir: string;
  tanggalAktaPerubahanTerakhir: string;
  dokumenAkta: FileAttachment | null;
  dokumenSk: FileAttachment | null;
  // Tab 3: Informasi Perpajakan
  npwp: string;
  namaWajibPajak: string;
  statusPkp: StatusPkp;
  nomorPengukuhanPkp: string;
  tanggalPengukuhanPkp: string;
  kppTerdaftar: string;
  nitku: string;
  statusRegistrasiPajak: StatusRegistrasiPajak;
  alamatPajakId: string;
  // Tab 4: Nomor Perizinan dan Registrasi
  nomorNib: string;
  tanggalTerbitNib: string;
  statusNib: StatusNib;
  kbliUtama: string;
  kbliTambahan: string[];
  nomorIzinUsaha: string;
  instansiPenerbit: string;
  dokumenPerizinan: FileAttachment | null;
  // Tab 5: Alamat Perusahaan
  addresses: LegalEntityAddress[];
  // Tab 6: Pengurus dan Penanggung Jawab
  officers: LegalEntityOfficer[];
  // Tab 7: Dokumen Perusahaan
  documents: LegalEntityDocument[];
  // Detail: Status dan Verifikasi (Super Admin)
  statusLegalitas: StatusLegalitas;
  statusVerifikasi: StatusVerifikasi;
  diverifikasiOleh: string;
  tanggalVerifikasi: string;
  catatanVerifikasi: string;
  updatedAt: string;
}

export type OrgUnitStatus = 'ACTIVE' | 'INACTIVE';

export type LocationCategory =
  | 'OFFICE'
  | 'OUTLET'
  | 'STUDIO'
  | 'VENUE'
  | 'SERVICE_POINT';

export interface TenantOrganizationSummary {
  tenantId: string;
  tenantCode: string;
  tenantName: string;
  tier: BusinessTier;
  status: OrgUnitStatus;
}

export interface BranchRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchCode: string;
  branchName: string;
  isHeadquarters: boolean;
  negara: string;
  province: string;
  city: string;
  district: string;
  village: string;
  postalCode: string;
  address: string;
  mapCoordinate: string;
  branchAddress: HeadquartersAddress;
  phone: string;
  email: string;
  managerName: string;
  status: OrgUnitStatus;
  historicalTransactionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocationRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchId: string;
  locationCode: string;
  locationName: string;
  locationType: LocationCategory;
  floorOrZone: string;
  addressDetail: string;
  picName: string;
  picPhone: string;
  status: OrgUnitStatus;
  historicalTransactionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationTreePayload {
  tenant: TenantOrganizationSummary;
  businesses: BusinessIdentity[];
  branches: BranchRecord[];
  locations: LocationRecord[];
  stats: {
    businessCount: number;
    activeBusinessCount: number;
    branchCount: number;
    activeBranchCount: number;
    locationCount: number;
    activeLocationCount: number;
  };
  storageMode?: StorageMode;
}

