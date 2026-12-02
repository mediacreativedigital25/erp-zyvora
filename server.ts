import { loadAppEnv } from './server/utils/envLoader';
loadAppEnv();

import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { toNodeHandler } from 'better-auth/node';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import {
  ensureAuthMigrated,
  getAuth,
  getAuthDatabaseType,
  hasRegisteredUsers,
  isBetterAuthDashboardConnected,
} from './lib/auth';
import {
  createBusinessIdentityRouter,
  getBusinessIdentity,
} from './server/routes/businessIdentity';
import { createLegalEntitiesRouter, hydrateLegalEntitiesStore } from './server/routes/legalEntities';
import { createFilesRouter } from './server/routes/files';
import { createOrganizationStructureRouter } from './server/routes/organizationStructure';
import { createWarehouseRouter } from './server/routes/warehouse';
import { employeeRouter, hydrateEmployeeStore } from './server/routes/employees';
import { createDepartmentRouter } from './server/routes/departments';
import { createPositionRouter } from './server/routes/positions';
import { createWilayahRouter } from './server/routes/wilayah';
import { createProductsRouter } from './server/routes/products';
import { createCustomersRouter, hydrateCustomersCache } from './server/routes/customers';
import { createCrmRouter, hydrateCrmStore } from './server/routes/crm';
import { createQuotationsRouter, hydrateQuotationStore } from './server/routes/quotations';
import { createSalesOrdersRouter, hydrateSalesOrderStore } from './server/routes/salesOrders';
import { createInvoicesRouter } from './server/routes/invoices';
import { createShipmentsRouter, hydrateShipmentStore } from './server/routes/shipments';
import { createSchedulesRouter, hydrateScheduleStore } from './server/routes/schedules';
import { createResourcesRouter, hydrateResourceStore } from './server/routes/resources';
import { createFinanceRouter, hydrateFinanceStore } from './server/routes/finance';
import { createAccountingRouter } from './server/routes/accounting';
import { createPurchasingRouter, hydratePurchasingStore } from './server/routes/purchasing';
import { createAccessControlRouter } from './server/routes/accessControl';
import { createPlatformRouter } from './server/routes/platform';
import { createReportsRouter } from './server/routes/reports';
import { createInventoryRouter } from './server/routes/inventory';
import {
  isValidRoleAsync,
  resolveAuthenticatedActor,
  setPreviewRoleForSession,
} from './server/utils/authContext';
import { requireMenuCrud } from './server/utils/menuCrudGuard';
import { getStorageMode, getSupabaseAdminClient, isSupabaseConfigured } from './server/utils/supabaseClient';
import { ensureErpSchemaMigrated, getLastErpMigrationSummary } from './server/utils/postgresMigrator';
import {
  getUserCredentialPasswordHash,
  getUserProfileAccessState,
  listUserActiveSessions,
  revokeOtherUserSessions,
  revokeSingleUserSession,
  setUserPasswordHash,
  syncAccessControlPermissions,
  updateMyProfile,
  type UserProfileAvatarFile,
} from './server/utils/accessStore';
import { initPgStoreSync } from './server/utils/pgStoreSync';
import { hydrateAccountingStore } from './server/utils/accountingEngine';
import { hydrateInventoryStore } from './server/utils/inventoryStockStore';
import { getPlatformSettings, listPlatformTenants, syncAllowedHostsFromStore } from './server/utils/platformStore';
import { getFileFromStorage } from './server/utils/r2Storage';
import {
  extractClientIpFromHeaders,
  extractRawHostFromHeaders,
  isHttpsProxyHeaders,
  normalizeDomainHost,
  resolveTenantByHost,
} from './server/utils/domainResolver';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseUserAgentSummary(rawUa: string): {
  deviceType: 'Desktop' | 'Mobile' | 'Tablet' | 'Unknown';
  browser: string;
  os: string;
  label: string;
} {
  const ua = rawUa.trim();
  if (!ua) {
    return {
      deviceType: 'Unknown',
      browser: 'Browser Tidak Diketahui',
      os: 'Sistem Tidak Diketahui',
      label: 'Perangkat Tidak Diketahui',
    };
  }

  let os = 'Sistem Lainnya';
  if (/iPad/i.test(ua)) os = 'iPadOS';
  else if (/iPhone|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows NT 10\.0|Windows NT 11\.0/i.test(ua)) os = 'Windows';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser Lainnya';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\/|CriOS\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Google Chrome';
  else if (/Firefox\/|FxiOS\//i.test(ua)) browser = 'Mozilla Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\/|Chromium\//i.test(ua)) browser = 'Safari';

  let deviceType: 'Desktop' | 'Mobile' | 'Tablet' | 'Unknown' = 'Desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'Tablet';
  } else if (/Mobile|iPhone|iPod|Android.*Mobile|BlackBerry|IEMobile/i.test(ua)) {
    deviceType = 'Mobile';
  }

  return {
    deviceType,
    browser,
    os,
    label: `${browser} · ${os}`,
  };
}

function isHttpsRequest(req: Request): boolean {
  return isHttpsProxyHeaders(req.headers, req.secure);
}

function upgradeCookieForIframeHttps(cookie: string): string {
  let updated = cookie.replace(/;\s*SameSite=(Lax|Strict)/gi, '; SameSite=None');
  if (!/;\s*SameSite=/i.test(updated)) {
    updated += '; SameSite=None';
  }
  if (!/;\s*Secure/i.test(updated)) {
    updated += '; Secure';
  }
  if (!/;\s*Partitioned/i.test(updated)) {
    updated += '; Partitioned';
  }
  return updated;
}

function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const originHeader = req.headers.origin;
  if (originHeader) {
    const expectedHost = extractRawHostFromHeaders(req.headers).toLowerCase();
    const normalizedExpected = normalizeDomainHost(expectedHost);
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      const normalizedOrigin = normalizeDomainHost(originHost);
      if (expectedHost && originHost !== expectedHost && normalizedOrigin !== normalizedExpected) {
        res.status(403).json({ error: 'Origin permintaan tidak valid.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Format header Origin tidak valid.' });
      return;
    }
  }
  next();
}

async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const actor = await resolveAuthenticatedActor(req);
  if (!actor) {
    res.status(401).json({ error: 'Autentikasi diperlukan. Silakan login terlebih dahulu.' });
    return;
  }
  if (actor.domainRestriction) {
    const msg =
      actor.domainRestriction.reason === 'TENANT_SUSPENDED'
        ? `Organisasi untuk domain ${actor.domainRestriction.host} sedang ditangguhkan.`
        : `Akun Anda tidak terdaftar pada domain ${actor.domainRestriction.host}.`;
    res.status(403).json({ error: msg });
    return;
  }
  next();
}

async function startServer() {
  await ensureAuthMigrated();
  await ensureErpSchemaMigrated();
  await initPgStoreSync();
  await syncAllowedHostsFromStore();
  await Promise.all([
    hydrateLegalEntitiesStore(),
    hydrateEmployeeStore(),
    hydrateCustomersCache(),
    hydrateCrmStore(),
    hydrateQuotationStore(),
    hydrateSalesOrderStore(),
    hydrateShipmentStore(),
    hydrateScheduleStore(),
    hydrateResourceStore(),
    hydrateFinanceStore(),
    hydrateAccountingStore(),
    hydratePurchasingStore(),
    hydrateInventoryStore(),
  ]);
  await syncAccessControlPermissions();

  const app = express();
  app.set('trust proxy', 1);

  const betterAuthNodeHandler = toNodeHandler(getAuth());

  // Mount Better Auth BEFORE express.json() so raw request streams are preserved
  app.all('/api/auth/*', (req: Request, res: Response) => {
    if (isHttpsRequest(req)) {
      const origSetHeader = res.setHeader.bind(res);
      res.setHeader = ((name: string, value: number | string | readonly string[]) => {
        if (name.toLowerCase() === 'set-cookie') {
          if (Array.isArray(value)) {
            return origSetHeader(name, value.map((c) => upgradeCookieForIframeHttps(String(c))));
          }
          return origSetHeader(name, upgradeCookieForIframeHttps(String(value)));
        }
        return origSetHeader(name, value as any);
      }) as typeof res.setHeader;
    }
    return betterAuthNodeHandler(req, res);
  });

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const erpMigrations = getLastErpMigrationSummary();
    res.json({
      ok: true,
      service: 'zyvora-erp',
      storageMode: getStorageMode(),
      authDatabase: getAuthDatabaseType(),
      authDashboardConnected: isBetterAuthDashboardConnected(),
      erpMigrations: {
        enabled: erpMigrations.enabled,
        appliedCount: erpMigrations.applied.length,
        upToDateCount: erpMigrations.alreadyUpToDate,
        failedCount: erpMigrations.failed.length,
      },
    });
  });

  app.get('/api/platform/branding/logo', async (req: Request, res: Response) => {
    try {
      const requestedTenantId = String(req.query?.tenantId || '').trim();
      const reqHost = extractRawHostFromHeaders(req.headers);
      let tenantLogoUrl = '';

      if (requestedTenantId) {
        const allTenants = await listPlatformTenants();
        const found = allTenants.find((t) => t.id === requestedTenantId);
        tenantLogoUrl = found?.domainLogoUrl || '';
      } else if (reqHost) {
        const domainTenant = await resolveTenantByHost(reqHost);
        tenantLogoUrl = domainTenant?.domainLogoUrl || '';
      }

      if (tenantLogoUrl) {
        if (tenantLogoUrl.startsWith('/api/files/view?')) {
          const parsed = new URL(tenantLogoUrl, 'http://localhost');
          const key = parsed.searchParams.get('key') || '';
          if (key) {
            const file = await getFileFromStorage(key);
            res.setHeader('Content-Type', file.contentType);
            res.setHeader('Cache-Control', 'public, max-age=300');
            res.send(file.buffer);
            return;
          }
        } else if (/^https?:\/\//i.test(tenantLogoUrl)) {
          res.redirect(302, tenantLogoUrl);
          return;
        }
      }

      const settings = await getPlatformSettings();
      const key = settings.platformLogo?.objectKey;
      if (!key) {
        res.status(404).json({ error: 'Logo platform belum dikonfigurasi.' });
        return;
      }
      const file = await getFileFromStorage(key);
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(file.buffer);
    } catch {
      res.status(404).json({ error: 'Logo platform tidak ditemukan.' });
    }
  });

  app.get('/api/shell/context', async (req: Request, res: Response) => {
    const reqHost = extractRawHostFromHeaders(req.headers);
    const normalizedHost = normalizeDomainHost(reqHost);
    const [actor, registered, platformSettings, domainTenant] = await Promise.all([
      resolveAuthenticatedActor(req),
      hasRegisteredUsers(),
      getPlatformSettings(),
      reqHost ? resolveTenantByHost(reqHost) : Promise.resolve(null),
    ]);

    let resolvedLogoUrl = platformSettings.platformLogoUrl;
    if (domainTenant?.domainLogoUrl) {
      if (domainTenant.domainLogoUrl.startsWith('/api/files/view?')) {
        resolvedLogoUrl = `/api/platform/branding/logo?tenantId=${encodeURIComponent(domainTenant.id)}`;
      } else {
        resolvedLogoUrl = domainTenant.domainLogoUrl;
      }
    }

    const platformBranding = {
      platformName:
        domainTenant?.domainBrandingName ||
        domainTenant?.tenantName ||
        platformSettings.platformName,
      platformLogoUrl: resolvedLogoUrl,
      platformTagline:
        domainTenant?.domainBrandingTagline || platformSettings.platformTagline,
      footerCopyright: domainTenant
        ? `${domainTenant.domainBrandingName || domainTenant.tenantName} • ${platformSettings.platformName}`
        : platformSettings.footerCopyright,
      toastStyle: platformSettings.toastStyle || 'MODERN_CARD',
      toastPosition: platformSettings.toastPosition || 'bottom-right',
      toastDuration: platformSettings.toastDuration ?? 4,
    };

    const domainContext = domainTenant
      ? {
          isCustomDomain: true,
          host: normalizedHost || reqHost,
          tenantId: domainTenant.id,
          tenantCode: domainTenant.tenantCode,
          tenantName: domainTenant.tenantName,
          status: domainTenant.status,
          domainStatus: domainTenant.domainStatus,
        }
      : {
          isCustomDomain: false,
          host: normalizedHost || reqHost,
          status: 'ACTIVE' as const,
        };

    let domainError = '';
    if (domainTenant?.status === 'SUSPENDED' && actor?.role !== 'SUPER_ADMIN') {
      domainError = `Akses untuk domain ${domainTenant.customDomain} (${domainTenant.tenantName}) sedang ditangguhkan oleh administrator platform.`;
    } else if (actor?.domainRestriction) {
      domainError =
        actor.domainRestriction.reason === 'TENANT_SUSPENDED'
          ? `Akses untuk domain ${actor.domainRestriction.host} sedang ditangguhkan.`
          : `Akun Anda (${actor.email}) tidak terdaftar pada organisasi pemilik domain ${actor.domainRestriction.host}.`;
    }

    if (!actor || actor.domainRestriction) {
      res.json({
        authenticated: false,
        hasUsers: registered,
        allowSelfSignup: platformSettings.allowSelfSignup,
        authDatabase: getAuthDatabaseType(),
        storageMode: getStorageMode(),
        platformBranding,
        domainContext,
        domainError: domainError || undefined,
        tenant: null,
        user: null,
      });
      return;
    }

    const business = getBusinessIdentity(actor.tenantId, actor.businessId);
    res.json({
      authenticated: true,
      hasUsers: registered,
      allowSelfSignup: platformSettings.allowSelfSignup,
      authDatabase: getAuthDatabaseType(),
      platformBranding,
      domainContext,
      tenant: {
        id: business.businessId,
        tenantId: actor.tenantId,
        code: business.businessCode,
        name:
          domainTenant?.tenantName ||
          business.commercialName ||
          business.displayName ||
          business.businessName,
        tier: 'ENTERPRISE',
      },
      user: {
        id: actor.userId,
        name: actor.name,
        email: actor.email,
        initials: actor.initials,
        avatarUrl: actor.avatarUrl || '',
        role: actor.role,
        permissions: actor.permissions,
      },
      storageMode: getStorageMode(),
    });
  });

  app.use('/api', verifyMutationOrigin);

  app.get('/api/debug/supabase-test', requireAuth, async (_req: Request, res: Response) => {
    const configured = isSupabaseConfigured();
    if (!configured) {
      res.json({ success: false, message: 'Supabase belum dikonfigurasi (URL atau Key kosong).' });
      return;
    }
    const supabase = getSupabaseAdminClient();
    if (!supabase) {
      res.json({ success: false, message: 'Gagal menginisialisasi Supabase admin client.' });
      return;
    }
    try {
      const { data, error } = await supabase.from('businesses').select('*').limit(5);
      if (error) {
        res.json({ success: false, error: error.message, code: error.code, details: error.details });
        return;
      }
      res.json({ success: true, count: data?.length || 0, data });
    } catch (err: any) {
      res.json({ success: false, error: err.message });
    }
  });

  app.put('/api/shell/active-role', requireAuth, async (req: Request, res: Response) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({ error: 'Penggantian role pratinjau dinonaktifkan di mode produksi.' });
      return;
    }
    const actor = await resolveAuthenticatedActor(req);
    if (!actor || !actor.sessionId) {
      res.status(401).json({ error: 'Sesi aktif diperlukan.' });
      return;
    }
    const roleRaw = String(req.body?.role ?? '').trim().toUpperCase();
    if (!(await isValidRoleAsync(roleRaw))) {
      res.status(400).json({ error: 'Role tidak valid.' });
      return;
    }
    setPreviewRoleForSession(actor.sessionId, roleRaw);
    delete (req as Request & { __zyvoraActor?: unknown }).__zyvoraActor;
    const updatedActor = await resolveAuthenticatedActor(req);
    res.json({
      user: updatedActor
        ? {
            id: updatedActor.userId,
            name: updatedActor.name,
            email: updatedActor.email,
            initials: updatedActor.initials,
            avatarUrl: updatedActor.avatarUrl || '',
            role: updatedActor.role,
            permissions: updatedActor.permissions,
          }
        : null,
    });
  });

  app.get('/api/shell/profile', requireAuth, async (req: Request, res: Response) => {
    const actor = await resolveAuthenticatedActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Sesi aktif diperlukan.' });
      return;
    }
    const profileState = await getUserProfileAccessState(actor.userId);
    res.json({
      user: {
        id: actor.userId,
        name: actor.name,
        email: actor.email,
        initials: actor.initials,
        avatarUrl: profileState.avatarUrl || actor.avatarUrl || '',
        avatarFile: profileState.avatarFile,
        role: actor.role,
        permissions: actor.permissions,
      },
    });
  });

  app.put('/api/shell/profile', requireAuth, async (req: Request, res: Response) => {
    const actor = await resolveAuthenticatedActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Sesi aktif diperlukan.' });
      return;
    }

    const nameRaw = typeof req.body?.name === 'string' ? req.body.name.trim() : undefined;
    if (nameRaw !== undefined && (nameRaw.length < 2 || nameRaw.length > 100)) {
      res.status(400).json({ error: 'Nama pengguna wajib antara 2 hingga 100 karakter.' });
      return;
    }

    const rawAvatarFile = req.body?.avatarFile as UserProfileAvatarFile | null | undefined;
    let sanitizedAvatarFile: UserProfileAvatarFile | null | undefined = undefined;
    if (rawAvatarFile === null) {
      sanitizedAvatarFile = null;
    } else if (rawAvatarFile && typeof rawAvatarFile === 'object') {
      if (!rawAvatarFile.objectKey || !rawAvatarFile.fileName) {
        res.status(400).json({ error: 'Data file foto profil tidak valid.' });
        return;
      }
      sanitizedAvatarFile = {
        fileName: String(rawAvatarFile.fileName),
        fileSize: Number(rawAvatarFile.fileSize) || 0,
        mimeType: String(rawAvatarFile.mimeType || 'image/webp'),
        uploadedAt: String(rawAvatarFile.uploadedAt || new Date().toISOString()),
        storageProvider: rawAvatarFile.storageProvider === 'R2' ? 'R2' : 'LOCAL',
        objectKey: String(rawAvatarFile.objectKey),
        bucket: rawAvatarFile.bucket ? String(rawAvatarFile.bucket) : undefined,
        viewUrl: rawAvatarFile.viewUrl
          ? String(rawAvatarFile.viewUrl)
          : `/api/files/view?key=${encodeURIComponent(String(rawAvatarFile.objectKey))}`,
      };
    }

    let sanitizedAvatarUrl: string | undefined = undefined;
    if (typeof req.body?.avatarUrl === 'string') {
      const candidate = req.body.avatarUrl.trim();
      if (
        candidate &&
        !candidate.startsWith('/api/files/view?') &&
        !/^https?:\/\//i.test(candidate)
      ) {
        res.status(400).json({ error: 'URL foto profil tidak valid.' });
        return;
      }
      sanitizedAvatarUrl = candidate;
    }

    const updated = await updateMyProfile(actor.userId, {
      name: nameRaw,
      avatarUrl: sanitizedAvatarUrl,
      avatarFile: sanitizedAvatarFile,
    });

    if (!updated) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    delete (req as Request & { __zyvoraActor?: unknown }).__zyvoraActor;
    const updatedActor = await resolveAuthenticatedActor(req);

    res.json({
      user: {
        id: actor.userId,
        name: updatedActor?.name || updated.name,
        email: updatedActor?.email || actor.email,
        initials: updatedActor?.initials || actor.initials,
        avatarUrl: updated.avatarUrl,
        avatarFile: updated.avatarFile,
        role: updatedActor?.role || actor.role,
        permissions: updatedActor?.permissions || actor.permissions,
      },
      message: 'Pengaturan profil berhasil diperbarui.',
    });
  });

  app.put('/api/shell/profile/password', requireAuth, async (req: Request, res: Response) => {
    const actor = await resolveAuthenticatedActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Sesi aktif diperlukan.' });
      return;
    }

    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    const revokeOthers = req.body?.revokeOtherSessions !== false;

    if (!currentPassword) {
      res.status(400).json({ error: 'Kata sandi saat ini wajib diisi.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Kata sandi baru wajib 6 hingga 128 karakter.' });
      return;
    }
    if (newPassword === currentPassword) {
      res.status(400).json({ error: 'Kata sandi baru tidak boleh sama dengan kata sandi saat ini.' });
      return;
    }

    try {
      const existingHash = await getUserCredentialPasswordHash(actor.userId);
      if (!existingHash) {
        res.status(400).json({ error: 'Akun ini tidak memiliki kredensial kata sandi lokal.' });
        return;
      }

      const validCurrent = await verifyPassword({
        hash: existingHash,
        password: currentPassword,
      });
      if (!validCurrent) {
        res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
        return;
      }

      const nextHash = await hashPassword(newPassword);
      await setUserPasswordHash(actor.userId, nextHash);

      let revokedCount = 0;
      if (revokeOthers) {
        revokedCount = await revokeOtherUserSessions(actor.userId, actor.sessionId);
      }

      res.json({
        ok: true,
        revokedCount,
        message:
          revokedCount > 0
            ? `Kata sandi berhasil diperbarui dan ${revokedCount} sesi perangkat lain telah dikeluarkan.`
            : 'Kata sandi berhasil diperbarui.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memperbarui kata sandi.' });
    }
  });

  app.get('/api/shell/profile/sessions', requireAuth, async (req: Request, res: Response) => {
    const actor = await resolveAuthenticatedActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Sesi aktif diperlukan.' });
      return;
    }

    try {
      const reqUa = String(req.headers['user-agent'] || '').trim();
      const reqIp = extractClientIpFromHeaders(req.headers, req.ip || '');

      const rawSessions = await listUserActiveSessions(actor.userId, actor.sessionId);
      const sessions = rawSessions.map((session) => {
        const effectiveUa = session.userAgent || (session.isCurrent ? reqUa : '');
        const effectiveIp = session.ipAddress || (session.isCurrent ? reqIp : '');
        return {
          ...session,
          userAgent: effectiveUa,
          ipAddress: effectiveIp,
          device: parseUserAgentSummary(effectiveUa),
        };
      });

      res.json({
        currentSessionId: actor.sessionId || null,
        sessions,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat daftar sesi aktif.' });
    }
  });

  app.post('/api/shell/profile/sessions/revoke-others', requireAuth, async (req: Request, res: Response) => {
    const actor = await resolveAuthenticatedActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Sesi aktif diperlukan.' });
      return;
    }

    try {
      const revokedCount = await revokeOtherUserSessions(actor.userId, actor.sessionId);
      res.json({
        ok: true,
        revokedCount,
        message:
          revokedCount > 0
            ? `${revokedCount} sesi perangkat lain berhasil dikeluarkan.`
            : 'Tidak ada sesi perangkat lain yang aktif.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal mengeluarkan sesi perangkat lain.' });
    }
  });

  app.delete('/api/shell/profile/sessions/:sessionId', requireAuth, async (req: Request, res: Response) => {
    const actor = await resolveAuthenticatedActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Sesi aktif diperlukan.' });
      return;
    }

    const targetSessionId = String(req.params.sessionId ?? '').trim();
    if (!targetSessionId) {
      res.status(400).json({ error: 'ID sesi wajib diisi.' });
      return;
    }
    if (actor.sessionId && targetSessionId === actor.sessionId) {
      res.status(400).json({
        error: 'Gunakan menu Keluar untuk mengakhiri sesi perangkat yang sedang Anda gunakan.',
      });
      return;
    }

    try {
      const removed = await revokeSingleUserSession(actor.userId, targetSessionId);
      if (!removed) {
        res.status(404).json({ error: 'Sesi tidak ditemukan atau sudah berakhir.' });
        return;
      }
      res.json({
        ok: true,
        message: 'Sesi perangkat berhasil dicabut.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal mencabut sesi.' });
    }
  });

  app.use('/api/business-identity', requireAuth, requireMenuCrud('/api/business-identity'), createBusinessIdentityRouter());
  app.use('/api/legal-entities', requireAuth, requireMenuCrud('/api/legal-entities'), createLegalEntitiesRouter());
  app.use('/api/files', createFilesRouter());
  app.use('/api/organization-structure', requireAuth, requireMenuCrud('/api/organization-structure'), createOrganizationStructureRouter());
  app.use('/api/warehouses', requireAuth, requireMenuCrud('/api/warehouses'), createWarehouseRouter());
  app.use('/api/employees', requireAuth, requireMenuCrud('/api/employees'), employeeRouter);
  app.use('/api/departments', requireAuth, requireMenuCrud('/api/departments'), createDepartmentRouter());
  app.use('/api/positions', requireAuth, requireMenuCrud('/api/positions'), createPositionRouter());
  app.use('/api/wilayah', requireAuth, createWilayahRouter());
  app.use('/api/products', requireAuth, requireMenuCrud('/api/products'), createProductsRouter());
  app.use('/api/customers', requireAuth, requireMenuCrud('/api/customers'), createCustomersRouter());
  app.use('/api/crm', requireAuth, requireMenuCrud('/api/crm'), createCrmRouter());
  app.use('/api/quotations', requireAuth, requireMenuCrud('/api/quotations'), createQuotationsRouter());
  app.use('/api/sales-orders', requireAuth, requireMenuCrud('/api/sales-orders'), createSalesOrdersRouter());
  app.use('/api/invoices', requireAuth, requireMenuCrud('/api/invoices'), createInvoicesRouter());
  app.use('/api/shipments', requireAuth, requireMenuCrud('/api/shipments'), createShipmentsRouter());
  app.use('/api/schedules', requireAuth, requireMenuCrud('/api/schedules'), createSchedulesRouter());
  app.use('/api/resources', requireAuth, requireMenuCrud('/api/resources'), createResourcesRouter());
  app.use('/api/finance', requireAuth, requireMenuCrud('/api/finance'), createFinanceRouter());
  app.use('/api/accounting', requireAuth, requireMenuCrud('/api/accounting'), createAccountingRouter());
  app.use('/api/purchasing', requireAuth, requireMenuCrud('/api/purchasing'), createPurchasingRouter());
  app.use('/api/access-control', requireAuth, createAccessControlRouter());
  app.use('/api/platform', requireAuth, createPlatformRouter());
  app.use('/api/reports', requireAuth, requireMenuCrud('/api/reports'), createReportsRouter());
  app.use('/api/inventory', requireAuth, requireMenuCrud('/api/inventory'), createInventoryRouter());

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zyvora Enterprise ERP shell running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
