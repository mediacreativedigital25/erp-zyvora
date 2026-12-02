import { Router, type NextFunction, type Request, type Response } from 'express';
import { resolveActorContext, DEFAULT_TENANT_ID } from '../utils/authContext';
import {
  createPlatformPackage,
  createPlatformTenant,
  deletePlatformPackage,
  deletePlatformTenant,
  getPlatformDashboardStats,
  getPlatformSettings,
  listPlatformModuleConfigs,
  listPlatformPackages,
  listPlatformTenants,
  updatePlatformModuleConfigs,
  updatePlatformPackage,
  updatePlatformSettings,
  updatePlatformTenant,
  verifyAndRecordTenantDomain,
  resetTenantTransactions,
  type TenantStatus,
} from '../utils/platformStore';

async function requireSuperAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const actor = await resolveActorContext(req);
  if (actor.role !== 'SUPER_ADMIN') {
    res.status(403).json({
      error: 'Akses ditolak. Menu Platform hanya dapat diakses oleh role SUPER_ADMIN.',
    });
    return;
  }
  next();
}

function sanitizeDomainLogoUrl(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (val.startsWith('/api/files/view?') || /^https?:\/\//i.test(val)) {
    return val;
  }
  throw new Error('URL logo domain tidak valid. Gunakan upload file atau tautan https://.');
}

export function createPlatformRouter(): Router {
  const router = Router();
  router.use(requireSuperAdmin);

  // ── Dashboard Platform ──────────────────────────────────────────────────
  router.get('/dashboard', async (_req: Request, res: Response) => {
    try {
      const data = await getPlatformDashboardStats();
      res.json({ data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat Dashboard Platform.' });
    }
  });

  // ── Manajemen Tenant ────────────────────────────────────────────────────
  router.get('/tenants', async (_req: Request, res: Response) => {
    try {
      const data = await listPlatformTenants();
      res.json({ data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat daftar tenant.' });
    }
  });

  router.post('/tenants', async (req: Request, res: Response) => {
    const tenantCode = String(req.body?.tenantCode ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    const tenantName = String(req.body?.tenantName ?? '').trim();
    const packageCode = String(req.body?.packageCode ?? 'STARTER').trim().toUpperCase();
    const statusRaw = String(req.body?.status ?? 'ACTIVE').trim().toUpperCase();
    const status: TenantStatus =
      statusRaw === 'SUSPENDED' ? 'SUSPENDED' : statusRaw === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
    const ownerEmail = String(req.body?.ownerEmail ?? '').trim().toLowerCase();
    const customDomain = String(req.body?.customDomain ?? '').trim().toLowerCase();
    const domainBrandingName = String(req.body?.domainBrandingName ?? '').trim();
    const domainBrandingTagline = String(req.body?.domainBrandingTagline ?? '').trim();
    const maxUsers = Math.max(1, Math.min(100000, Number(req.body?.maxUsers ?? 10) || 10));
    const notes = String(req.body?.notes ?? '').trim();

    if (tenantCode.length < 2 || tenantCode.length > 32) {
      res.status(400).json({ error: 'Kode tenant wajib 2–32 karakter alfanumerik.' });
      return;
    }
    if (tenantName.length < 2) {
      res.status(400).json({ error: 'Nama tenant wajib diisi (minimal 2 karakter).' });
      return;
    }

    try {
      const domainLogoUrl = sanitizeDomainLogoUrl(req.body?.domainLogoUrl);
      const existing = await listPlatformTenants();
      if (existing.some((t) => t.tenantCode.toUpperCase() === tenantCode)) {
        res.status(409).json({ error: `Kode tenant ${tenantCode} sudah terdaftar.` });
        return;
      }
      const created = await createPlatformTenant({
        tenantCode,
        tenantName,
        packageCode,
        status,
        ownerEmail,
        customDomain,
        domainBrandingName,
        domainBrandingTagline,
        domainLogoUrl,
        maxUsers,
        notes,
      });
      res.status(201).json({ data: created });
    } catch (err: any) {
      const msg = err?.message || 'Gagal menambahkan tenant.';
      const statusCode = msg.includes('sudah digunakan')
        ? 409
        : msg.includes('Format custom domain') || msg.includes('URL logo')
          ? 400
          : 500;
      res.status(statusCode).json({ error: msg });
    }
  });

  router.put('/tenants/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const statusRaw =
      req.body?.status !== undefined ? String(req.body.status).trim().toUpperCase() : undefined;
    const status: TenantStatus | undefined =
      statusRaw === undefined
        ? undefined
        : statusRaw === 'SUSPENDED'
        ? 'SUSPENDED'
        : statusRaw === 'TRIAL'
        ? 'TRIAL'
        : 'ACTIVE';

    if (id === DEFAULT_TENANT_ID && status === 'SUSPENDED') {
      res.status(400).json({ error: 'Tenant utama platform tidak dapat ditangguhkan.' });
      return;
    }

    try {
      const domainLogoUrl =
        req.body?.domainLogoUrl !== undefined
          ? sanitizeDomainLogoUrl(req.body.domainLogoUrl)
          : undefined;
      const updated = await updatePlatformTenant(id, {
        tenantName: req.body?.tenantName !== undefined ? String(req.body.tenantName) : undefined,
        packageCode: req.body?.packageCode !== undefined ? String(req.body.packageCode) : undefined,
        status,
        ownerEmail: req.body?.ownerEmail !== undefined ? String(req.body.ownerEmail) : undefined,
        customDomain: req.body?.customDomain !== undefined ? String(req.body.customDomain) : undefined,
        domainBrandingName:
          req.body?.domainBrandingName !== undefined ? String(req.body.domainBrandingName) : undefined,
        domainBrandingTagline:
          req.body?.domainBrandingTagline !== undefined ? String(req.body.domainBrandingTagline) : undefined,
        domainLogoUrl,
        regenerateDomainToken: Boolean(req.body?.regenerateDomainToken),
        maxUsers:
          req.body?.maxUsers !== undefined
            ? Math.max(1, Math.min(100000, Number(req.body.maxUsers) || 10))
            : undefined,
        notes: req.body?.notes !== undefined ? String(req.body.notes) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Tenant tidak ditemukan.' });
        return;
      }
      res.json({ data: updated });
    } catch (err: any) {
      const msg = err?.message || 'Gagal memperbarui tenant.';
      const statusCode = msg.includes('sudah digunakan') ? 409 : msg.includes('Format custom domain') ? 400 : 500;
      res.status(statusCode).json({ error: msg });
    }
  });

  router.post('/tenants/:id/verify-domain', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    try {
      const result = await verifyAndRecordTenantDomain(id);
      if (!result) {
        res.status(404).json({ error: 'Tenant tidak ditemukan.' });
        return;
      }
      res.json({ data: result.tenant, verification: result.verification });
    } catch (err: any) {
      const msg = err?.message || 'Gagal memverifikasi DNS custom domain.';
      res.status(msg.includes('belum memiliki') ? 400 : 500).json({ error: msg });
    }
  });

  router.delete('/tenants/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (id === DEFAULT_TENANT_ID) {
      res.status(400).json({ error: 'Tenant utama sistem tidak dapat dihapus.' });
      return;
    }

    try {
      const all = await listPlatformTenants();
      const target = all.find((t) => t.id === id);
      if (!target) {
        res.status(404).json({ error: 'Tenant tidak ditemukan.' });
        return;
      }
      if (target.businessCount > 0 || target.userCount > 0) {
        res.status(400).json({
          error: 'Tenant yang masih memiliki bisnis atau pengguna aktif tidak dapat dihapus.',
        });
        return;
      }
      const ok = await deletePlatformTenant(id);
      res.json({ ok });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal menghapus tenant.' });
    }
  });

  router.post('/tenants/:id/reset-transactions', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    try {
      const ok = await resetTenantTransactions(id);
      res.json({ ok, message: 'Data transaksi tenant berhasil direset.' });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal mereset data transaksi tenant.' });
    }
  });

  // ── Manajemen Paket ─────────────────────────────────────────────────────
  router.get('/packages', async (_req: Request, res: Response) => {
    try {
      const data = await listPlatformPackages();
      res.json({ data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat daftar paket.' });
    }
  });

  router.post('/packages', async (req: Request, res: Response) => {
    const code = String(req.body?.code ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    const name = String(req.body?.name ?? '').trim();

    if (code.length < 2 || code.length > 32) {
      res.status(400).json({ error: 'Kode paket wajib 2–32 karakter.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Nama paket wajib diisi.' });
      return;
    }

    try {
      const existing = await listPlatformPackages();
      if (existing.some((p) => p.code === code)) {
        res.status(409).json({ error: `Kode paket ${code} sudah ada.` });
        return;
      }
      const created = await createPlatformPackage({
        code,
        name,
        description: String(req.body?.description ?? '').trim(),
        monthlyPrice: Math.max(0, Number(req.body?.monthlyPrice ?? 0) || 0),
        yearlyPrice: Math.max(0, Number(req.body?.yearlyPrice ?? 0) || 0),
        maxUsers: Math.max(1, Number(req.body?.maxUsers ?? 5) || 5),
        maxBusinesses: Math.max(1, Number(req.body?.maxBusinesses ?? 1) || 1),
        maxBranches: Math.max(1, Number(req.body?.maxBranches ?? 3) || 3),
        includedModules: Array.isArray(req.body?.includedModules)
          ? req.body.includedModules.map((m: unknown) => String(m))
          : ['business_management'],
        isActive: req.body?.isActive !== false,
      });
      res.status(201).json({ data: created });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal membuat paket baru.' });
    }
  });

  router.put('/packages/:code', async (req: Request, res: Response) => {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    try {
      const updated = await updatePlatformPackage(code, {
        name: req.body?.name !== undefined ? String(req.body.name) : undefined,
        description:
          req.body?.description !== undefined ? String(req.body.description) : undefined,
        monthlyPrice:
          req.body?.monthlyPrice !== undefined
            ? Math.max(0, Number(req.body.monthlyPrice) || 0)
            : undefined,
        yearlyPrice:
          req.body?.yearlyPrice !== undefined
            ? Math.max(0, Number(req.body.yearlyPrice) || 0)
            : undefined,
        maxUsers:
          req.body?.maxUsers !== undefined ? Math.max(1, Number(req.body.maxUsers) || 1) : undefined,
        maxBusinesses:
          req.body?.maxBusinesses !== undefined
            ? Math.max(1, Number(req.body.maxBusinesses) || 1)
            : undefined,
        maxBranches:
          req.body?.maxBranches !== undefined
            ? Math.max(1, Number(req.body.maxBranches) || 1)
            : undefined,
        includedModules: Array.isArray(req.body?.includedModules)
          ? req.body.includedModules.map((m: unknown) => String(m))
          : undefined,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Paket tidak ditemukan.' });
        return;
      }
      res.json({ data: updated });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memperbarui paket.' });
    }
  });

  router.delete('/packages/:code', async (req: Request, res: Response) => {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    try {
      const all = await listPlatformPackages();
      const target = all.find((p) => p.code === code);
      if (!target) {
        res.status(404).json({ error: 'Paket tidak ditemukan.' });
        return;
      }
      if (target.isSystem) {
        res.status(400).json({ error: 'Paket bawaan sistem tidak dapat dihapus.' });
        return;
      }
      if (target.tenantCount > 0) {
        res.status(400).json({
          error: `Paket ${code} masih dipakai oleh ${target.tenantCount} tenant.`,
        });
        return;
      }
      const ok = await deletePlatformPackage(code);
      res.json({ ok });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal menghapus paket.' });
    }
  });

  // ── Pengaturan Modul & Pengaturan Platform ──────────────────────────────
  router.get('/modules', async (_req: Request, res: Response) => {
    try {
      const data = await listPlatformModuleConfigs();
      res.json({ data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat konfigurasi modul.' });
    }
  });

  router.put('/modules', async (req: Request, res: Response) => {
    const updates = Array.isArray(req.body?.modules) ? req.body.modules : [];
    if (updates.length === 0) {
      res.status(400).json({ error: 'Daftar pembaruan modul wajib disertakan.' });
      return;
    }

    try {
      const data = await updatePlatformModuleConfigs(
        updates.map((u: any) => ({
          moduleCode: String(u.moduleCode ?? ''),
          isEnabled: Boolean(u.isEnabled),
          minPackage: u.minPackage ? String(u.minPackage) : undefined,
        }))
      );
      res.json({ data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal menyimpan pengaturan modul.' });
    }
  });

  router.get('/settings', async (_req: Request, res: Response) => {
    try {
      const data = await getPlatformSettings();
      res.json({ data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memuat pengaturan platform.' });
    }
  });

  router.put('/settings', async (req: Request, res: Response) => {
    try {
      const data = await updatePlatformSettings({
        platformName:
          req.body?.platformName !== undefined ? String(req.body.platformName) : undefined,
        supportEmail:
          req.body?.supportEmail !== undefined ? String(req.body.supportEmail) : undefined,
        defaultPackageCode:
          req.body?.defaultPackageCode !== undefined
            ? String(req.body.defaultPackageCode)
            : undefined,
        allowSelfSignup:
          req.body?.allowSelfSignup !== undefined
            ? Boolean(req.body.allowSelfSignup)
            : undefined,
        maintenanceMode:
          req.body?.maintenanceMode !== undefined
            ? Boolean(req.body.maintenanceMode)
            : undefined,
        maintenanceMessage:
          req.body?.maintenanceMessage !== undefined
            ? String(req.body.maintenanceMessage)
            : undefined,
        enforceStrongPassword:
          req.body?.enforceStrongPassword !== undefined
            ? Boolean(req.body.enforceStrongPassword)
            : undefined,
        sessionTimeoutHours:
          req.body?.sessionTimeoutHours !== undefined
            ? Number(req.body.sessionTimeoutHours)
            : undefined,
        platformLogo:
          req.body?.platformLogo !== undefined ? req.body.platformLogo : undefined,
        platformLogoUrl:
          req.body?.platformLogoUrl !== undefined
            ? String(req.body.platformLogoUrl)
            : undefined,
        platformTagline:
          req.body?.platformTagline !== undefined
            ? String(req.body.platformTagline)
            : undefined,
        footerCopyright:
          req.body?.footerCopyright !== undefined
            ? String(req.body.footerCopyright)
            : undefined,
        primaryDomain:
          req.body?.primaryDomain !== undefined
            ? String(req.body.primaryDomain)
            : undefined,
        cloudflareCnameTarget:
          req.body?.cloudflareCnameTarget !== undefined
            ? String(req.body.cloudflareCnameTarget)
            : undefined,
        toastStyle:
          req.body?.toastStyle !== undefined
            ? String(req.body.toastStyle)
            : undefined,
        toastPosition:
          req.body?.toastPosition !== undefined
            ? String(req.body.toastPosition)
            : undefined,
        toastDuration:
          req.body?.toastDuration !== undefined
            ? Number(req.body.toastDuration)
            : undefined,
      });
      res.json({ data });
    } catch (err: any) {
      const msg = err?.message || 'Gagal memperbarui pengaturan platform.';
      res.status(msg.includes('Format custom domain') ? 400 : 500).json({ error: msg });
    }
  });

  return router;
}
