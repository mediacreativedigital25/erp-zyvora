import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  resolveActorContext,
} from '../utils/authContext';
import {
  ALLOWED_CATEGORIES,
  DEFAULT_NORMAL_BALANCE,
  calculateMonthlyDepreciation,
  generateNextCoaCode,
  generateNextJournalCode,
  generateNextPrefixedCode,
  readAccountingStore,
  recalculateAccountBalances,
  syncAccountingForTenant,
  writeAccountingStore,
  type AccountCategory,
  type AccountStatus,
  type ChartAccountRecord,
  type ClosingPeriodRecord,
  type ClosingPeriodType,
  type DepreciationMethod,
  type DepreciationRunItem,
  type DepreciationRunRecord,
  type FixedAssetCategory,
  type FixedAssetRecord,
  type JournalEntryRecord,
  type JournalLineRecord,
  type NormalBalance,
} from '../utils/accountingEngine';
import { resolveTenantScope } from './businessIdentity';

export * from '../utils/accountingEngine';

const nowIso = () => new Date().toISOString();

export function createAccountingRouter(): Router {
  const router = Router();

  router.get('/accounts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      syncAccountingForTenant(tenantId, businessId, actor.name);

      const store = readAccountingStore();
      const accounts = store.accounts
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .sort((a, b) => a.code.localeCompare(b.code));

      const byCategory = {
        ASSET: accounts.filter((a) => a.category === 'ASSET').length,
        LIABILITY: accounts.filter((a) => a.category === 'LIABILITY').length,
        EQUITY: accounts.filter((a) => a.category === 'EQUITY').length,
        REVENUE: accounts.filter((a) => a.category === 'REVENUE').length,
        COGS: accounts.filter((a) => a.category === 'COGS').length,
        EXPENSE: accounts.filter((a) => a.category === 'EXPENSE').length,
      };

      const summary = {
        totalAccounts: accounts.length,
        activeCount: accounts.filter((a) => a.status === 'ACTIVE').length,
        headerCount: accounts.filter((a) => a.isHeader).length,
        detailCount: accounts.filter((a) => !a.isHeader).length,
        byCategory,
      };

      res.json({ accounts, summary });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar akun akuntansi.',
      });
    }
  });

  router.get('/accounts/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const rawCat = String(req.query.category ?? 'ASSET').trim().toUpperCase() as AccountCategory;
      const category = ALLOWED_CATEGORIES.includes(rawCat) ? rawCat : 'ASSET';
      const parentId = String(req.query.parentId ?? '').trim();

      const store = readAccountingStore();
      const scoped = store.accounts.filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId
      );
      const parentAcc = parentId ? scoped.find((a) => a.id === parentId) : undefined;

      res.json({
        code: generateNextCoaCode(scoped, category, parentAcc?.code),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat saran kode akun.',
      });
    }
  });

  router.post('/accounts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin menambahkan akun akuntansi.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawCat = String(body.category ?? 'ASSET').trim().toUpperCase() as AccountCategory;
      if (!ALLOWED_CATEGORIES.includes(rawCat)) {
        res.status(400).json({ error: 'Kategori akun tidak valid.' });
        return;
      }

      const code = String(body.code ?? '').trim().toUpperCase().slice(0, 24);
      const name = String(body.name ?? '').trim().slice(0, 140);
      const subCategory = String(body.subCategory ?? '').trim().slice(0, 80);
      const isHeader = Boolean(body.isHeader);
      const parentId = String(body.parentId ?? '').trim() || null;
      const rawNormal = String(
        body.normalBalance ?? DEFAULT_NORMAL_BALANCE[rawCat]
      )
        .trim()
        .toUpperCase();
      const normalBalance: NormalBalance = rawNormal === 'CREDIT' ? 'CREDIT' : 'DEBIT';
      const rawStatus = String(body.status ?? 'ACTIVE').trim().toUpperCase();
      const status: AccountStatus = rawStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const openingBalanceNum = isHeader
        ? 0
        : Number(
            body.openingBalance === undefined || body.openingBalance === ''
              ? 0
              : body.openingBalance
          );
      const description = String(body.description ?? '').trim().slice(0, 400);

      if (!code || code.length < 2) {
        res.status(400).json({ error: 'Kode akun wajib diisi (minimal 2 karakter).' });
        return;
      }
      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Nama akun wajib diisi (minimal 2 karakter).' });
        return;
      }
      if (!Number.isFinite(openingBalanceNum) || openingBalanceNum < 0) {
        res.status(400).json({ error: 'Saldo awal harus berupa angka >= 0.' });
        return;
      }

      const store = readAccountingStore();
      const scoped = store.accounts.filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId
      );

      if (scoped.some((a) => a.code.toUpperCase() === code)) {
        res.status(400).json({ error: `Kode akun "${code}" sudah digunakan.` });
        return;
      }

      if (parentId) {
        const parent = scoped.find((a) => a.id === parentId);
        if (!parent) {
          res.status(400).json({ error: 'Akun induk tidak ditemukan.' });
          return;
        }
        if (!parent.isHeader) {
          res.status(400).json({ error: 'Akun induk harus bertipe Akun Induk (Header).' });
          return;
        }
      }

      const timestamp = nowIso();
      const created: ChartAccountRecord = {
        id: `coa-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code,
        name,
        category: rawCat,
        subCategory: subCategory || (isHeader ? 'Akun Induk' : 'Umum'),
        normalBalance,
        parentId,
        isHeader,
        openingBalance: Math.round(openingBalanceNum),
        currentBalance: Math.round(openingBalanceNum),
        isSystem: false,
        status,
        description,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.accounts.push(created);
      writeAccountingStore(store);

      res.status(201).json({ account: created });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan akun akuntansi.',
      });
    }
  });

  router.put('/accounts/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah akun akuntansi.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = store.accounts.findIndex(
        (a) =>
          a.id === req.params.id &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Akun akuntansi tidak ditemukan.' });
        return;
      }

      const current = store.accounts[idx];
      const body = (req.body ?? {}) as Record<string, unknown>;

      const code = String(body.code ?? current.code).trim().toUpperCase().slice(0, 24);
      const name = String(body.name ?? current.name).trim().slice(0, 140);
      const rawCat = String(body.category ?? current.category)
        .trim()
        .toUpperCase() as AccountCategory;
      const category = ALLOWED_CATEGORIES.includes(rawCat) ? rawCat : current.category;
      const subCategory = String(body.subCategory ?? current.subCategory)
        .trim()
        .slice(0, 80);
      const isHeader =
        body.isHeader !== undefined ? Boolean(body.isHeader) : current.isHeader;
      const parentId =
        body.parentId !== undefined
          ? String(body.parentId ?? '').trim() || null
          : current.parentId;
      const rawNormal = String(body.normalBalance ?? current.normalBalance)
        .trim()
        .toUpperCase();
      const normalBalance: NormalBalance = rawNormal === 'CREDIT' ? 'CREDIT' : 'DEBIT';
      const rawStatus = String(body.status ?? current.status).trim().toUpperCase();
      const status: AccountStatus = rawStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const openingBalanceNum = isHeader
        ? 0
        : Number(
            body.openingBalance !== undefined ? body.openingBalance : current.openingBalance
          );
      const description = String(body.description ?? current.description)
        .trim()
        .slice(0, 400);

      if (!code || code.length < 2) {
        res.status(400).json({ error: 'Kode akun wajib diisi.' });
        return;
      }
      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Nama akun wajib diisi.' });
        return;
      }
      if (!Number.isFinite(openingBalanceNum) || openingBalanceNum < 0) {
        res.status(400).json({ error: 'Saldo awal harus berupa angka >= 0.' });
        return;
      }

      if (
        store.accounts.some(
          (a) =>
            a.id !== current.id &&
            a.tenantId === tenantId &&
            a.businessId === businessId &&
            a.code.toUpperCase() === code
        )
      ) {
        res.status(400).json({ error: `Kode akun "${code}" sudah dipakai akun lain.` });
        return;
      }

      if (parentId === current.id) {
        res.status(400).json({ error: 'Akun tidak boleh menjadi induk bagi dirinya sendiri.' });
        return;
      }

      const nextOpening = Math.round(openingBalanceNum);
      const balanceDelta = nextOpening - Number(current.openingBalance || 0);
      const nextCurrent = isHeader
        ? 0
        : Number(current.currentBalance || 0) + balanceDelta;

      const updated: ChartAccountRecord = {
        ...current,
        code,
        name,
        category,
        subCategory: subCategory || current.subCategory,
        normalBalance,
        parentId,
        isHeader,
        openingBalance: nextOpening,
        currentBalance: nextCurrent,
        status,
        description,
        updatedAt: nowIso(),
      };

      store.accounts[idx] = updated;
      writeAccountingStore(store);

      res.json({ account: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui akun akuntansi.',
      });
    }
  });

  router.delete('/accounts/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin menghapus akun akuntansi.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = store.accounts.findIndex(
        (a) =>
          a.id === req.params.id &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Akun akuntansi tidak ditemukan.' });
        return;
      }

      const target = store.accounts[idx];
      if (target.isSystem) {
        res.status(400).json({
          error:
            'Akun standar sistem tidak dapat dihapus. Anda dapat mengubah statusnya menjadi Nonaktif jika tidak digunakan.',
        });
        return;
      }

      const hasChildren = store.accounts.some(
        (a) =>
          a.parentId === target.id &&
          a.tenantId === tenantId &&
          a.businessId === businessId
      );
      if (hasChildren) {
        res.status(400).json({
          error: 'Akun induk yang masih memiliki sub-akun tidak dapat dihapus.',
        });
        return;
      }

      const usedInJournals = (store.journals || []).some(
        (j) =>
          j.tenantId === tenantId &&
          j.businessId === businessId &&
          j.lines.some((l) => l.accountId === target.id)
      );
      if (usedInJournals) {
        res.status(400).json({
          error:
            'Akun yang sudah pernah dipakai dalam entri Jurnal Umum tidak dapat dihapus. Ubah status menjadi Nonaktif jika tidak digunakan.',
        });
        return;
      }

      store.accounts.splice(idx, 1);
      writeAccountingStore(store);

      res.json({ success: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus akun akuntansi.',
      });
    }
  });

  // =========================================================================
  // JURNAL UMUM (GENERAL JOURNAL) & AUTO-SYNC REAL-TIME
  // =========================================================================

  router.get('/journals', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      syncAccountingForTenant(tenantId, businessId, actor.name);

      const store = readAccountingStore();
      const accounts = store.accounts
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .sort((a, b) => a.code.localeCompare(b.code));

      const journals = (store.journals || [])
        .filter((j) => j.tenantId === tenantId && j.businessId === businessId)
        .sort((a, b) => {
          const cmp = b.journalDate.localeCompare(a.journalDate);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        });

      const posted = journals.filter((j) => j.status === 'POSTED');
      const summary = {
        totalCount: journals.length,
        postedCount: posted.length,
        voidCount: journals.filter((j) => j.status === 'VOID').length,
        totalDebit: posted.reduce((sum, j) => sum + Number(j.totalDebit || 0), 0),
        totalCredit: posted.reduce((sum, j) => sum + Number(j.totalCredit || 0), 0),
      };

      res.json({ journals, summary, accounts });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar jurnal umum.',
      });
    }
  });

  router.get('/journals/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const rawDate = String(req.query.journalDate ?? '').trim();
      const store = readAccountingStore();
      const existingCodes = (store.journals || [])
        .filter((j) => j.tenantId === tenantId && j.businessId === businessId)
        .map((j) => j.code);

      res.json({
        code: generateNextJournalCode(existingCodes, rawDate || undefined),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor jurnal umum.',
      });
    }
  });

  router.post('/journals', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin mencatat jurnal umum.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawDate = String(body.journalDate ?? '').trim();
      const journalDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);

      const businessUnitId = String(body.businessUnitId ?? businessId).trim();
      const businessUnitName = String(body.businessUnitName ?? '').trim().slice(0, 140);
      const referenceCode = String(body.referenceCode ?? '').trim().slice(0, 80);
      const description = String(body.description ?? '').trim().slice(0, 300);
      const rawLines = Array.isArray(body.lines) ? body.lines : [];

      if (!description) {
        res.status(400).json({ error: 'Keterangan / deskripsi jurnal wajib diisi.' });
        return;
      }
      if (rawLines.length < 2) {
        res.status(400).json({
          error: 'Jurnal umum minimal memiliki 2 baris entri akun (Debit dan Kredit).',
        });
        return;
      }

      const store = readAccountingStore();
      const scopedAccounts = store.accounts.filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId
      );
      const accountMap = new Map(scopedAccounts.map((a) => [a.id, a]));

      const parsedLines: JournalLineRecord[] = [];
      let totalDebit = 0;
      let totalCredit = 0;

      for (const item of rawLines) {
        const row = item as Record<string, unknown>;
        const accountId = String(row.accountId ?? '').trim();
        const lineDesc = String(row.description ?? '').trim().slice(0, 240);
        const debit = Math.round(Number(row.debit || 0));
        const credit = Math.round(Number(row.credit || 0));

        const acc = accountMap.get(accountId);
        if (!acc) {
          res.status(400).json({ error: 'Terdapat akun akuntansi yang tidak valid.' });
          return;
        }
        if (acc.isHeader) {
          res.status(400).json({
            error: `Akun ${acc.code} (${acc.name}) adalah Akun Induk (Header) dan tidak dapat dipilih untuk posting jurnal.`,
          });
          return;
        }
        if (acc.status !== 'ACTIVE') {
          res.status(400).json({
            error: `Akun ${acc.code} (${acc.name}) berstatus Nonaktif.`,
          });
          return;
        }
        if (!Number.isFinite(debit) || debit < 0 || !Number.isFinite(credit) || credit < 0) {
          res.status(400).json({ error: 'Nominal Debit dan Kredit tidak boleh bernilai negatif.' });
          return;
        }
        if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
          res.status(400).json({
            error: `Setiap baris akun (${acc.code}) harus mengisi tepat salah satu sisi Debit atau Kredit (> 0).`,
          });
          return;
        }

        totalDebit += debit;
        totalCredit += credit;
        parsedLines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: acc.id,
          accountCode: acc.code,
          accountName: acc.name,
          description: lineDesc || description,
          debit,
          credit,
        });
      }

      if (totalDebit <= 0 || totalDebit !== totalCredit) {
        res.status(400).json({
          error: `Jurnal tidak seimbang. Total Debit (Rp ${totalDebit.toLocaleString(
            'id-ID'
          )}) harus sama dengan Total Kredit (Rp ${totalCredit.toLocaleString('id-ID')}).`,
        });
        return;
      }

      const existingCodes = (store.journals || [])
        .filter((j) => j.tenantId === tenantId && j.businessId === businessId)
        .map((j) => j.code);
      const requestedCode = String(body.code ?? '').trim().toUpperCase().slice(0, 32);
      const code =
        requestedCode && !existingCodes.includes(requestedCode)
          ? requestedCode
          : generateNextJournalCode(existingCodes, journalDate);

      const timestamp = nowIso();
      const created: JournalEntryRecord = {
        id: `jrn-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        businessUnitId: businessUnitId || businessId,
        businessUnitName: businessUnitName || 'Unit Bisnis Utama',
        code,
        journalDate,
        sourceType: 'MANUAL',
        referenceCode: referenceCode || code,
        description,
        totalDebit,
        totalCredit,
        lines: parsedLines,
        status: 'POSTED',
        voidedAt: null,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      if (!Array.isArray(store.journals)) store.journals = [];
      store.journals.unshift(created);
      recalculateAccountBalances(store, tenantId, businessId);
      writeAccountingStore(store);

      res.status(201).json({ journal: created });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan jurnal umum.',
      });
    }
  });

  router.post('/journals/sync-finance', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({
          error: 'Anda tidak memiliki izin melakukan sinkronisasi jurnal.',
        });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const result = syncAccountingForTenant(tenantId, businessId, actor.name);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyinkronkan transaksi ke jurnal umum.',
      });
    }
  });

  router.post('/journals/:id/void', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin membatalkan jurnal umum.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = (store.journals || []).findIndex(
        (j) =>
          j.id === req.params.id &&
          j.tenantId === tenantId &&
          j.businessId === businessId
      );

      if (idx === -1) {
        res.status(404).json({ error: 'Jurnal umum tidak ditemukan.' });
        return;
      }

      const current = store.journals![idx];
      if (current.status === 'VOID') {
        res.status(400).json({ error: 'Jurnal ini sudah dibatalkan sebelumnya.' });
        return;
      }

      const voidReason = String(req.body?.voidReason ?? '').trim().slice(0, 240);
      const timestamp = nowIso();
      const updated: JournalEntryRecord = {
        ...current,
        status: 'VOID',
        voidReason,
        voidedAt: timestamp,
        voidedBy: actor.name,
        updatedAt: timestamp,
      };
      store.journals![idx] = updated;
      recalculateAccountBalances(store, tenantId, businessId);
      writeAccountingStore(store);

      res.json({ journal: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan jurnal umum.',
      });
    }
  });

  // =========================================================================
  // ASET TETAP (FIXED ASSETS)
  // =========================================================================

  const ALLOWED_ASSET_CATEGORIES: FixedAssetCategory[] = [
    'PERALATAN',
    'KENDARAAN',
    'FURNITUR',
    'ELEKTRONIK',
    'BANGUNAN',
    'LAINNYA',
  ];

  router.get('/fixed-assets', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      syncAccountingForTenant(tenantId, businessId, actor.name);

      const store = readAccountingStore();
      const assets = (store.fixedAssets || [])
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .sort((a, b) => b.acquisitionDate.localeCompare(a.acquisitionDate) || a.code.localeCompare(b.code));

      const accounts = store.accounts
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId && !a.isHeader && a.status === 'ACTIVE')
        .sort((a, b) => a.code.localeCompare(b.code));

      const nonDisposed = assets.filter((a) => a.status !== 'DISPOSED');
      const totalAcquisition = nonDisposed.reduce((s, a) => s + Number(a.acquisitionCost || 0), 0);
      const totalAccumulated = nonDisposed.reduce((s, a) => s + Number(a.accumulatedDepreciation || 0), 0);

      res.json({
        assets,
        accounts,
        summary: {
          totalCount: assets.length,
          activeCount: assets.filter((a) => a.status === 'ACTIVE').length,
          fullyDepreciatedCount: assets.filter((a) => a.status === 'FULLY_DEPRECIATED').length,
          disposedCount: assets.filter((a) => a.status === 'DISPOSED').length,
          totalAcquisition,
          totalAccumulated,
          totalBookValue: Math.max(0, totalAcquisition - totalAccumulated),
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar aset tetap.',
      });
    }
  });

  router.get('/fixed-assets/number/generate', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const rawDate = String(req.query.acquisitionDate ?? '').trim();
      const store = readAccountingStore();
      const existingCodes = (store.fixedAssets || [])
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .map((a) => a.code);

      res.json({
        code: generateNextPrefixedCode('AST', existingCodes, rawDate || undefined),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat nomor aset tetap.',
      });
    }
  });

  router.post('/fixed-assets', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin menambahkan aset tetap.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = String(body.name ?? '').trim().slice(0, 180);
      const rawCat = String(body.category ?? 'PERALATAN').trim().toUpperCase() as FixedAssetCategory;
      const category: FixedAssetCategory = ALLOWED_ASSET_CATEGORIES.includes(rawCat)
        ? rawCat
        : 'PERALATAN';
      const rawDate = String(body.acquisitionDate ?? '').trim();
      const acquisitionDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : nowIso().slice(0, 10);

      const acquisitionCost = Math.round(Number(body.acquisitionCost || 0));
      const salvageValue = Math.round(Number(body.salvageValue || 0));
      const usefulLifeMonths = Math.round(Number(body.usefulLifeMonths || 0));
      const rawMethod = String(body.depreciationMethod ?? 'STRAIGHT_LINE').trim().toUpperCase();
      const depreciationMethod: DepreciationMethod =
        rawMethod === 'DECLINING_BALANCE' ? 'DECLINING_BALANCE' : 'STRAIGHT_LINE';

      const location = String(body.location ?? '').trim().slice(0, 140);
      const serialNumber = String(body.serialNumber ?? '').trim().slice(0, 100);
      const notes = String(body.notes ?? '').trim().slice(0, 400);
      const postAcquisitionJournal = Boolean(body.postAcquisitionJournal);
      const fundingAccountId = String(body.fundingAccountId ?? '').trim();

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Nama aset tetap wajib diisi (minimal 2 karakter).' });
        return;
      }
      if (!Number.isFinite(acquisitionCost) || acquisitionCost <= 0) {
        res.status(400).json({ error: 'Nilai perolehan aset harus lebih dari 0.' });
        return;
      }
      if (!Number.isFinite(salvageValue) || salvageValue < 0 || salvageValue >= acquisitionCost) {
        res.status(400).json({
          error: 'Nilai residu harus >= 0 dan lebih kecil dari nilai perolehan.',
        });
        return;
      }
      if (!Number.isFinite(usefulLifeMonths) || usefulLifeMonths < 1 || usefulLifeMonths > 600) {
        res.status(400).json({ error: 'Umur manfaat harus antara 1 sampai 600 bulan.' });
        return;
      }

      const store = readAccountingStore();
      const scopedAccounts = store.accounts.filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId && !a.isHeader
      );
      const accMap = new Map(scopedAccounts.map((a) => [a.id, a]));

      const assetAcc =
        accMap.get(String(body.assetAccountId ?? '').trim()) ||
        scopedAccounts.find((a) => a.code === '1-2101') ||
        scopedAccounts[0];
      const accumAcc =
        accMap.get(String(body.accumDeprAccountId ?? '').trim()) ||
        scopedAccounts.find((a) => a.code === '1-2201') ||
        scopedAccounts[0];
      const expenseAcc =
        accMap.get(String(body.deprExpenseAccountId ?? '').trim()) ||
        scopedAccounts.find((a) => a.code === '6-1701') ||
        scopedAccounts[0];

      if (!assetAcc || !accumAcc || !expenseAcc) {
        res.status(400).json({ error: 'Akun akuntansi aset tetap tidak lengkap.' });
        return;
      }

      if (!Array.isArray(store.fixedAssets)) store.fixedAssets = [];
      const existingCodes = store.fixedAssets
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .map((a) => a.code);
      const requestedCode = String(body.code ?? '').trim().toUpperCase().slice(0, 32);
      const code =
        requestedCode && !existingCodes.includes(requestedCode)
          ? requestedCode
          : generateNextPrefixedCode('AST', existingCodes, acquisitionDate);

      const timestamp = nowIso();
      let acquisitionJournalId: string | null = null;

      if (postAcquisitionJournal) {
        const creditAcc =
          accMap.get(fundingAccountId) ||
          scopedAccounts.find((a) => a.code === '1-1102') ||
          scopedAccounts.find((a) => a.code === '1-1101');
        if (!creditAcc) {
          res.status(400).json({ error: 'Akun sumber pembayaran/pendanaan perolehan aset tidak ditemukan.' });
          return;
        }
        if (!Array.isArray(store.journals)) store.journals = [];
        const jCodes = store.journals
          .filter((j) => j.tenantId === tenantId && j.businessId === businessId)
          .map((j) => j.code);
        const jCode = generateNextJournalCode(jCodes, acquisitionDate);
        acquisitionJournalId = `jrn-${crypto.randomUUID()}`;
        store.journals.unshift({
          id: acquisitionJournalId,
          tenantId,
          businessId,
          businessUnitId: businessId,
          businessUnitName: 'Unit Bisnis Utama',
          code: jCode,
          journalDate: acquisitionDate,
          sourceType: 'MANUAL',
          referenceCode: code,
          description: `Perolehan Aset Tetap ${code} — ${name}`,
          totalDebit: acquisitionCost,
          totalCredit: acquisitionCost,
          lines: [
            {
              id: `jl-${crypto.randomUUID()}`,
              accountId: assetAcc.id,
              accountCode: assetAcc.code,
              accountName: assetAcc.name,
              description: `Perolehan aset ${name}`,
              debit: acquisitionCost,
              credit: 0,
            },
            {
              id: `jl-${crypto.randomUUID()}`,
              accountId: creditAcc.id,
              accountCode: creditAcc.code,
              accountName: creditAcc.name,
              description: `Pembayaran perolehan ${code}`,
              debit: 0,
              credit: acquisitionCost,
            },
          ],
          status: 'POSTED',
          voidedAt: null,
          createdBy: actor.name,
          createdAt: timestamp,
          updatedAt: timestamp,
        });
      }

      const created: FixedAssetRecord = {
        id: `ast-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code,
        name,
        category,
        acquisitionDate,
        acquisitionCost,
        salvageValue,
        usefulLifeMonths,
        depreciationMethod,
        assetAccountId: assetAcc.id,
        assetAccountCode: assetAcc.code,
        assetAccountName: assetAcc.name,
        accumDeprAccountId: accumAcc.id,
        accumDeprAccountCode: accumAcc.code,
        accumDeprAccountName: accumAcc.name,
        deprExpenseAccountId: expenseAcc.id,
        deprExpenseAccountCode: expenseAcc.code,
        deprExpenseAccountName: expenseAcc.name,
        accumulatedDepreciation: 0,
        lastDepreciatedPeriod: null,
        location,
        serialNumber,
        status: 'ACTIVE',
        disposedAt: null,
        acquisitionJournalId,
        notes,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      store.fixedAssets.unshift(created);
      if (acquisitionJournalId) {
        recalculateAccountBalances(store, tenantId, businessId);
      }
      writeAccountingStore(store);

      res.status(201).json({ asset: created });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan aset tetap.',
      });
    }
  });

  router.put('/fixed-assets/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin mengubah aset tetap.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = (store.fixedAssets || []).findIndex(
        (a) => a.id === req.params.id && a.tenantId === tenantId && a.businessId === businessId
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Aset tetap tidak ditemukan.' });
        return;
      }

      const current = store.fixedAssets![idx];
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = String(body.name ?? current.name).trim().slice(0, 180);
      const rawCat = String(body.category ?? current.category).trim().toUpperCase() as FixedAssetCategory;
      const category = ALLOWED_ASSET_CATEGORIES.includes(rawCat) ? rawCat : current.category;
      const location = String(body.location ?? current.location).trim().slice(0, 140);
      const serialNumber = String(body.serialNumber ?? current.serialNumber).trim().slice(0, 100);
      const notes = String(body.notes ?? current.notes).trim().slice(0, 400);

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Nama aset tetap wajib diisi.' });
        return;
      }

      let acquisitionCost = current.acquisitionCost;
      let salvageValue = current.salvageValue;
      let usefulLifeMonths = current.usefulLifeMonths;
      let depreciationMethod = current.depreciationMethod;

      if (current.accumulatedDepreciation === 0 && current.status === 'ACTIVE') {
        if (body.acquisitionCost !== undefined) {
          acquisitionCost = Math.round(Number(body.acquisitionCost));
        }
        if (body.salvageValue !== undefined) {
          salvageValue = Math.round(Number(body.salvageValue));
        }
        if (body.usefulLifeMonths !== undefined) {
          usefulLifeMonths = Math.round(Number(body.usefulLifeMonths));
        }
        if (body.depreciationMethod !== undefined) {
          depreciationMethod =
            String(body.depreciationMethod).toUpperCase() === 'DECLINING_BALANCE'
              ? 'DECLINING_BALANCE'
              : 'STRAIGHT_LINE';
        }
        if (acquisitionCost <= 0 || salvageValue < 0 || salvageValue >= acquisitionCost || usefulLifeMonths < 1) {
          res.status(400).json({ error: 'Nilai perolehan, residu, atau umur manfaat tidak valid.' });
          return;
        }
      }

      const updated: FixedAssetRecord = {
        ...current,
        name,
        category,
        acquisitionCost,
        salvageValue,
        usefulLifeMonths,
        depreciationMethod,
        location,
        serialNumber,
        notes,
        updatedAt: nowIso(),
      };

      store.fixedAssets![idx] = updated;
      writeAccountingStore(store);

      res.json({ asset: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui aset tetap.',
      });
    }
  });

  router.post('/fixed-assets/:id/dispose', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin melepas/menghapus buku aset.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = (store.fixedAssets || []).findIndex(
        (a) => a.id === req.params.id && a.tenantId === tenantId && a.businessId === businessId
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Aset tetap tidak ditemukan.' });
        return;
      }

      const asset = store.fixedAssets![idx];
      if (asset.status === 'DISPOSED') {
        res.status(400).json({ error: 'Aset tetap ini sudah dilepas / dihapusbukukan sebelumnya.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawDate = String(body.disposedAt ?? '').trim();
      const disposedAt = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : nowIso().slice(0, 10);
      const disposalProceeds = Math.max(0, Math.round(Number(body.disposalProceeds || 0)));
      const disposalNotes = String(body.disposalNotes ?? '').trim().slice(0, 300);

      const updated: FixedAssetRecord = {
        ...asset,
        status: 'DISPOSED',
        disposedAt,
        disposalProceeds,
        disposalNotes,
        updatedAt: nowIso(),
      };

      store.fixedAssets![idx] = updated;
      writeAccountingStore(store);

      res.json({ asset: updated });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal melakukan pelepasan aset tetap.',
      });
    }
  });

  router.delete('/fixed-assets/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin menghapus aset tetap.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = (store.fixedAssets || []).findIndex(
        (a) => a.id === req.params.id && a.tenantId === tenantId && a.businessId === businessId
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Aset tetap tidak ditemukan.' });
        return;
      }

      const asset = store.fixedAssets![idx];
      if (asset.accumulatedDepreciation > 0) {
        res.status(400).json({
          error:
            'Aset yang sudah memiliki riwayat penyusutan tidak dapat dihapus permanen. Gunakan aksi Pelepasan Aset (Dispose).',
        });
        return;
      }

      store.fixedAssets!.splice(idx, 1);
      writeAccountingStore(store);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus aset tetap.',
      });
    }
  });

  // =========================================================================
  // PENYUSUTAN ASET TETAP (DEPRECIATION)
  // =========================================================================

  router.get('/depreciations', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      syncAccountingForTenant(tenantId, businessId, actor.name);

      const rawPeriod = String(req.query.period ?? '').trim();
      const period = /^\d{4}-\d{2}$/.test(rawPeriod)
        ? rawPeriod
        : nowIso().slice(0, 7);

      const store = readAccountingStore();
      const assets = (store.fixedAssets || []).filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId
      );
      const runs = (store.depreciationRuns || [])
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .sort((a, b) => b.period.localeCompare(a.period) || b.createdAt.localeCompare(a.createdAt));

      const alreadyPostedForPeriod = runs.find(
        (r) => r.period === period && r.status === 'POSTED'
      );

      // Compute preview items for assets acquired on or before end of selected period
      const periodEnd = `${period}-31`;
      const previewItems: DepreciationRunItem[] = [];

      for (const asset of assets) {
        if (asset.status !== 'ACTIVE') continue;
        if (asset.acquisitionDate > periodEnd) continue;
        if (asset.lastDepreciatedPeriod === period) continue;

        const monthlyAmount = calculateMonthlyDepreciation(asset);
        if (monthlyAmount <= 0) continue;

        const prevAccum = Number(asset.accumulatedDepreciation || 0);
        const newAccum = prevAccum + monthlyAmount;
        const nbvAfter = Math.max(0, Number(asset.acquisitionCost || 0) - newAccum);

        previewItems.push({
          assetId: asset.id,
          assetCode: asset.code,
          assetName: asset.name,
          category: asset.category,
          method: asset.depreciationMethod,
          acquisitionCost: asset.acquisitionCost,
          salvageValue: asset.salvageValue,
          prevAccumulated: prevAccum,
          depreciationAmount: monthlyAmount,
          newAccumulated: newAccum,
          netBookValueAfter: nbvAfter,
          deprExpenseAccountId: asset.deprExpenseAccountId,
          accumDeprAccountId: asset.accumDeprAccountId,
        });
      }

      const totalPreviewAmount = previewItems.reduce((s, i) => s + i.depreciationAmount, 0);

      res.json({
        period,
        alreadyPosted: Boolean(alreadyPostedForPeriod),
        postedRun: alreadyPostedForPeriod || null,
        previewItems,
        runs,
        summary: {
          eligibleAssetCount: previewItems.length,
          totalPreviewAmount,
          postedRunsCount: runs.filter((r) => r.status === 'POSTED').length,
          totalPostedAllTime: runs
            .filter((r) => r.status === 'POSTED')
            .reduce((s, r) => s + Number(r.totalAmount || 0), 0),
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat jadwal penyusutan aset.',
      });
    }
  });

  router.post('/depreciations/post', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin memposting jurnal penyusutan.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawPeriod = String(body.period ?? '').trim();
      const period = /^\d{4}-\d{2}$/.test(rawPeriod) ? rawPeriod : nowIso().slice(0, 7);
      const rawPostingDate = String(body.postingDate ?? '').trim();
      const postingDate = /^\d{4}-\d{2}-\d{2}$/.test(rawPostingDate)
        ? rawPostingDate
        : `${period}-28`;
      const selectedAssetIds = Array.isArray(body.assetIds)
        ? new Set(body.assetIds.map((id) => String(id)))
        : null;
      const notes = String(body.notes ?? '').trim().slice(0, 300);

      const store = readAccountingStore();
      if (!Array.isArray(store.depreciationRuns)) store.depreciationRuns = [];
      if (!Array.isArray(store.journals)) store.journals = [];
      if (!Array.isArray(store.fixedAssets)) store.fixedAssets = [];

      const existingPosted = store.depreciationRuns.find(
        (r) =>
          r.tenantId === tenantId &&
          r.businessId === businessId &&
          r.period === period &&
          r.status === 'POSTED'
      );
      if (existingPosted) {
        res.status(400).json({
          error: `Penyusutan untuk periode ${period} sudah diposting (${existingPosted.code}).`,
        });
        return;
      }

      // Check if period is closed
      const isClosed = (store.closingPeriods || []).some(
        (c) =>
          c.tenantId === tenantId &&
          c.businessId === businessId &&
          c.status === 'CLOSED' &&
          (c.periodKey === period || c.periodKey === period.slice(0, 4))
      );
      if (isClosed) {
        res.status(400).json({
          error: `Periode ${period} sudah ditutup buku. Buka kembali periode di menu Tutup Buku terlebih dahulu.`,
        });
        return;
      }

      const periodEnd = `${period}-31`;
      const scopedAccounts = store.accounts.filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId && !a.isHeader
      );
      const accMap = new Map(scopedAccounts.map((a) => [a.id, a]));

      const items: DepreciationRunItem[] = [];
      for (const asset of store.fixedAssets) {
        if (asset.tenantId !== tenantId || asset.businessId !== businessId) continue;
        if (asset.status !== 'ACTIVE') continue;
        if (asset.acquisitionDate > periodEnd) continue;
        if (selectedAssetIds && !selectedAssetIds.has(asset.id)) continue;

        const amount = calculateMonthlyDepreciation(asset);
        if (amount <= 0) continue;

        const prevAccum = Number(asset.accumulatedDepreciation || 0);
        const newAccum = prevAccum + amount;
        const nbvAfter = Math.max(0, Number(asset.acquisitionCost || 0) - newAccum);

        items.push({
          assetId: asset.id,
          assetCode: asset.code,
          assetName: asset.name,
          category: asset.category,
          method: asset.depreciationMethod,
          acquisitionCost: asset.acquisitionCost,
          salvageValue: asset.salvageValue,
          prevAccumulated: prevAccum,
          depreciationAmount: amount,
          newAccumulated: newAccum,
          netBookValueAfter: nbvAfter,
          deprExpenseAccountId: asset.deprExpenseAccountId,
          accumDeprAccountId: asset.accumDeprAccountId,
        });
      }

      if (items.length === 0) {
        res.status(400).json({
          error: 'Tidak ada aset aktif yang layak disusutkan untuk periode ini.',
        });
        return;
      }

      const totalAmount = items.reduce((s, i) => s + i.depreciationAmount, 0);

      // Group journal lines by accountId
      const debitByAcc = new Map<string, number>();
      const creditByAcc = new Map<string, number>();

      for (const item of items) {
        debitByAcc.set(
          item.deprExpenseAccountId,
          (debitByAcc.get(item.deprExpenseAccountId) || 0) + item.depreciationAmount
        );
        creditByAcc.set(
          item.accumDeprAccountId,
          (creditByAcc.get(item.accumDeprAccountId) || 0) + item.depreciationAmount
        );
      }

      const journalLines: JournalLineRecord[] = [];
      for (const [accId, amt] of debitByAcc.entries()) {
        const acc = accMap.get(accId) || scopedAccounts.find((a) => a.code === '6-1701');
        if (!acc) continue;
        journalLines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: acc.id,
          accountCode: acc.code,
          accountName: acc.name,
          description: `Beban penyusutan aset tetap periode ${period}`,
          debit: amt,
          credit: 0,
        });
      }
      for (const [accId, amt] of creditByAcc.entries()) {
        const acc = accMap.get(accId) || scopedAccounts.find((a) => a.code === '1-2201');
        if (!acc) continue;
        journalLines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: acc.id,
          accountCode: acc.code,
          accountName: acc.name,
          description: `Akumulasi penyusutan aset tetap periode ${period}`,
          debit: 0,
          credit: amt,
        });
      }

      const timestamp = nowIso();
      const existingDepCodes = store.depreciationRuns
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .map((r) => r.code);
      const depCode = generateNextPrefixedCode('DEP', existingDepCodes, period);

      const existingJrnCodes = store.journals
        .filter((j) => j.tenantId === tenantId && j.businessId === businessId)
        .map((j) => j.code);
      const jrnCode = generateNextJournalCode(existingJrnCodes, postingDate);
      const journalId = `jrn-${crypto.randomUUID()}`;

      const journalEntry: JournalEntryRecord = {
        id: journalId,
        tenantId,
        businessId,
        businessUnitId: businessId,
        businessUnitName: 'Unit Bisnis Utama',
        code: jrnCode,
        journalDate: postingDate,
        sourceType: 'DEPRECIATION',
        sourceId: depCode,
        referenceCode: depCode,
        description: `Penyusutan Aset Tetap Periode ${period} (${items.length} aset)`,
        totalDebit: totalAmount,
        totalCredit: totalAmount,
        lines: journalLines,
        status: 'POSTED',
        voidedAt: null,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const runRecord: DepreciationRunRecord = {
        id: `dep-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code: depCode,
        period,
        postingDate,
        assetCount: items.length,
        totalAmount,
        items,
        journalId,
        journalCode: jrnCode,
        status: 'POSTED',
        voidedAt: null,
        notes: notes || `Posting penyusutan bulanan periode ${period}`,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      // Update assets accumulated depreciation
      const itemMap = new Map(items.map((i) => [i.assetId, i]));
      for (let i = 0; i < store.fixedAssets.length; i++) {
        const asset = store.fixedAssets[i];
        if (asset.tenantId !== tenantId || asset.businessId !== businessId) continue;
        const item = itemMap.get(asset.id);
        if (!item) continue;

        const maxDepreciable = Math.max(
          0,
          Number(asset.acquisitionCost || 0) - Number(asset.salvageValue || 0)
        );
        const fullyDepreciated = item.newAccumulated >= maxDepreciable;
        store.fixedAssets[i] = {
          ...asset,
          accumulatedDepreciation: item.newAccumulated,
          lastDepreciatedPeriod: period,
          status: fullyDepreciated ? 'FULLY_DEPRECIATED' : 'ACTIVE',
          updatedAt: timestamp,
        };
      }

      store.journals.unshift(journalEntry);
      store.depreciationRuns.unshift(runRecord);
      recalculateAccountBalances(store, tenantId, businessId);
      writeAccountingStore(store);

      res.status(201).json({ run: runRecord, journal: journalEntry });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memposting jurnal penyusutan.',
      });
    }
  });

  router.post('/depreciations/:id/void', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin membatalkan posting penyusutan.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = (store.depreciationRuns || []).findIndex(
        (r) => r.id === req.params.id && r.tenantId === tenantId && r.businessId === businessId
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Riwayat penyusutan tidak ditemukan.' });
        return;
      }

      const run = store.depreciationRuns![idx];
      if (run.status === 'VOID') {
        res.status(400).json({ error: 'Posting penyusutan ini sudah dibatalkan.' });
        return;
      }

      const timestamp = nowIso();
      const voidReason = String(req.body?.voidReason ?? 'Dibatalkan oleh pengguna').trim().slice(0, 240);

      // Void linked journal
      const jIdx = (store.journals || []).findIndex(
        (j) => j.id === run.journalId && j.tenantId === tenantId && j.businessId === businessId
      );
      if (jIdx !== -1) {
        store.journals![jIdx] = {
          ...store.journals![jIdx],
          status: 'VOID',
          voidReason: `Pembatalan penyusutan ${run.code}: ${voidReason}`,
          voidedAt: timestamp,
          voidedBy: actor.name,
          updatedAt: timestamp,
        };
      }

      // Reverse asset accumulated depreciation
      const itemMap = new Map(run.items.map((i) => [i.assetId, i]));
      for (let i = 0; i < (store.fixedAssets || []).length; i++) {
        const asset = store.fixedAssets![i];
        if (asset.tenantId !== tenantId || asset.businessId !== businessId) continue;
        const item = itemMap.get(asset.id);
        if (!item) continue;

        const nextAccum = Math.max(0, Number(asset.accumulatedDepreciation || 0) - item.depreciationAmount);
        store.fixedAssets![i] = {
          ...asset,
          accumulatedDepreciation: nextAccum,
          lastDepreciatedPeriod: asset.lastDepreciatedPeriod === run.period ? null : asset.lastDepreciatedPeriod,
          status: asset.status === 'DISPOSED' ? 'DISPOSED' : 'ACTIVE',
          updatedAt: timestamp,
        };
      }

      store.depreciationRuns![idx] = {
        ...run,
        status: 'VOID',
        voidReason,
        voidedAt: timestamp,
        voidedBy: actor.name,
        updatedAt: timestamp,
      };

      recalculateAccountBalances(store, tenantId, businessId);
      writeAccountingStore(store);

      res.json({ run: store.depreciationRuns![idx] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan posting penyusutan.',
      });
    }
  });

  // =========================================================================
  // TUTUP BUKU (PERIOD CLOSING)
  // =========================================================================

  function computeClosingPreview(
    store: ReturnType<typeof readAccountingStore>,
    tenantId: string,
    businessId: string,
    periodType: ClosingPeriodType,
    periodKey: string
  ) {
    const scopedAccounts = store.accounts
      .filter((a) => a.tenantId === tenantId && a.businessId === businessId && !a.isHeader)
      .sort((a, b) => a.code.localeCompare(b.code));

    const journals = (store.journals || []).filter(
      (j) => j.tenantId === tenantId && j.businessId === businessId && j.status === 'POSTED'
    );

    // Filter journals within the period (excluding CLOSING journals of the same period)
    const periodJournals = journals.filter((j) => {
      if (j.sourceType === 'CLOSING' && j.referenceCode?.includes(periodKey)) {
        return false;
      }
      if (periodType === 'MONTHLY') {
        return j.journalDate.startsWith(periodKey); // YYYY-MM
      }
      return j.journalDate.startsWith(periodKey); // YYYY
    });

    const netByAcc = new Map<string, { debit: number; credit: number }>();
    for (const j of periodJournals) {
      for (const line of j.lines || []) {
        const prev = netByAcc.get(line.accountId) || { debit: 0, credit: 0 };
        netByAcc.set(line.accountId, {
          debit: prev.debit + Number(line.debit || 0),
          credit: prev.credit + Number(line.credit || 0),
        });
      }
    }

    const nominalAccounts: Array<{
      accountId: string;
      accountCode: string;
      accountName: string;
      category: AccountCategory;
      normalBalance: NormalBalance;
      balance: number;
    }> = [];

    let totalRevenue = 0;
    let totalCogs = 0;
    let totalExpense = 0;

    for (const acc of scopedAccounts) {
      if (acc.category !== 'REVENUE' && acc.category !== 'COGS' && acc.category !== 'EXPENSE') {
        continue;
      }
      const d = netByAcc.get(acc.id) || { debit: 0, credit: 0 };
      const net =
        acc.normalBalance === 'CREDIT' ? d.credit - d.debit : d.debit - d.credit;

      if (acc.category === 'REVENUE') totalRevenue += net;
      if (acc.category === 'COGS') totalCogs += net;
      if (acc.category === 'EXPENSE') totalExpense += net;

      if (net !== 0) {
        nominalAccounts.push({
          accountId: acc.id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          normalBalance: acc.normalBalance,
          balance: net,
        });
      }
    }

    const netIncome = totalRevenue - totalCogs - totalExpense;

    // Trial balance check across all posted journals up to period end
    const totalAllDebit = journals.reduce((s, j) => s + Number(j.totalDebit || 0), 0);
    const totalAllCredit = journals.reduce((s, j) => s + Number(j.totalCredit || 0), 0);
    const isTrialBalanceBalanced = Math.abs(totalAllDebit - totalAllCredit) < 1;

    const monthKeyForDepr =
      periodType === 'MONTHLY' ? periodKey : `${periodKey}-12`;
    const depreciationPosted = (store.depreciationRuns || []).some(
      (r) =>
        r.tenantId === tenantId &&
        r.businessId === businessId &&
        r.status === 'POSTED' &&
        (periodType === 'MONTHLY' ? r.period === monthKeyForDepr : r.period.startsWith(periodKey))
    );

    const activeClosing = (store.closingPeriods || []).find(
      (c) =>
        c.tenantId === tenantId &&
        c.businessId === businessId &&
        c.periodType === periodType &&
        c.periodKey === periodKey &&
        c.status === 'CLOSED'
    );

    const equityAccounts = scopedAccounts.filter((a) => a.category === 'EQUITY');

    return {
      periodType,
      periodKey,
      nominalAccounts,
      totalRevenue,
      totalCogs,
      totalExpense,
      netIncome,
      journalCountInPeriod: periodJournals.length,
      isTrialBalanceBalanced,
      depreciationPosted,
      alreadyClosed: Boolean(activeClosing),
      activeClosing: activeClosing || null,
      equityAccounts,
    };
  }

  router.get('/closing/preview', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      syncAccountingForTenant(tenantId, businessId, actor.name);

      const rawType = String(req.query.periodType ?? 'MONTHLY').trim().toUpperCase();
      const periodType: ClosingPeriodType = rawType === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
      const rawKey = String(req.query.periodKey ?? '').trim();
      const defaultKey = periodType === 'MONTHLY' ? nowIso().slice(0, 7) : nowIso().slice(0, 4);
      const periodKey = rawKey || defaultKey;

      const store = readAccountingStore();
      const preview = computeClosingPreview(store, tenantId, businessId, periodType, periodKey);
      const history = (store.closingPeriods || [])
        .filter((c) => c.tenantId === tenantId && c.businessId === businessId)
        .sort((a, b) => b.periodKey.localeCompare(a.periodKey) || b.createdAt.localeCompare(a.createdAt));

      res.json({
        ...preview,
        history,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat pratinjau tutup buku.',
      });
    }
  });

  router.post('/closing/execute', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role === 'VIEWER') {
        res.status(403).json({ error: 'Anda tidak memiliki izin melakukan tutup buku.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawType = String(body.periodType ?? 'MONTHLY').trim().toUpperCase();
      const periodType: ClosingPeriodType = rawType === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
      const periodKey = String(body.periodKey ?? '').trim();
      const rawDate = String(body.closingDate ?? '').trim();
      const closingDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : nowIso().slice(0, 10);
      const retainedEarningsAccountId = String(body.retainedEarningsAccountId ?? '').trim();
      const notes = String(body.notes ?? '').trim().slice(0, 300);

      if (
        (periodType === 'MONTHLY' && !/^\d{4}-\d{2}$/.test(periodKey)) ||
        (periodType === 'YEARLY' && !/^\d{4}$/.test(periodKey))
      ) {
        res.status(400).json({ error: 'Format periode tutup buku tidak valid.' });
        return;
      }

      const store = readAccountingStore();
      if (!Array.isArray(store.closingPeriods)) store.closingPeriods = [];
      if (!Array.isArray(store.journals)) store.journals = [];

      const preview = computeClosingPreview(store, tenantId, businessId, periodType, periodKey);
      if (preview.alreadyClosed) {
        res.status(400).json({
          error: `Periode ${periodKey} sudah ditutup buku (${preview.activeClosing?.code}).`,
        });
        return;
      }
      if (!preview.isTrialBalanceBalanced) {
        res.status(400).json({
          error: 'Neraca Saldo belum seimbang. Periksa jurnal yang bermasalah sebelum tutup buku.',
        });
        return;
      }

      const scopedAccounts = store.accounts.filter(
        (a) => a.tenantId === tenantId && a.businessId === businessId && !a.isHeader
      );
      const retainedAcc =
        scopedAccounts.find((a) => a.id === retainedEarningsAccountId) ||
        scopedAccounts.find((a) => a.code === '3-2101') ||
        scopedAccounts.find((a) => a.category === 'EQUITY');

      if (!retainedAcc) {
        res.status(400).json({ error: 'Akun Ekuitas / Laba Ditahan tidak ditemukan.' });
        return;
      }

      const timestamp = nowIso();
      const existingClsCodes = store.closingPeriods
        .filter((c) => c.tenantId === tenantId && c.businessId === businessId)
        .map((c) => c.code);
      const clsCode = generateNextPrefixedCode('CLS', existingClsCodes, closingDate);

      const existingJrnCodes = store.journals
        .filter((j) => j.tenantId === tenantId && j.businessId === businessId)
        .map((j) => j.code);
      const jrnCode = generateNextJournalCode(existingJrnCodes, closingDate);
      const journalId = `jrn-${crypto.randomUUID()}`;

      // Build balanced closing journal lines closing Revenue, COGS, Expense to Retained Earnings
      const lines: JournalLineRecord[] = [];
      for (const nom of preview.nominalAccounts) {
        if (nom.balance === 0) continue;
        if (nom.category === 'REVENUE') {
          // Revenue normal credit -> debit to close if positive
          if (nom.balance > 0) {
            lines.push({
              id: `jl-${crypto.randomUUID()}`,
              accountId: nom.accountId,
              accountCode: nom.accountCode,
              accountName: nom.accountName,
              description: `Penutupan pendapatan ${periodKey}`,
              debit: nom.balance,
              credit: 0,
            });
          } else {
            lines.push({
              id: `jl-${crypto.randomUUID()}`,
              accountId: nom.accountId,
              accountCode: nom.accountCode,
              accountName: nom.accountName,
              description: `Penutupan pendapatan ${periodKey}`,
              debit: 0,
              credit: Math.abs(nom.balance),
            });
          }
        } else {
          // COGS / EXPENSE normal debit -> credit to close if positive
          if (nom.balance > 0) {
            lines.push({
              id: `jl-${crypto.randomUUID()}`,
              accountId: nom.accountId,
              accountCode: nom.accountCode,
              accountName: nom.accountName,
              description: `Penutupan beban ${periodKey}`,
              debit: 0,
              credit: nom.balance,
            });
          } else {
            lines.push({
              id: `jl-${crypto.randomUUID()}`,
              accountId: nom.accountId,
              accountCode: nom.accountCode,
              accountName: nom.accountName,
              description: `Penutupan beban ${periodKey}`,
              debit: Math.abs(nom.balance),
              credit: 0,
            });
          }
        }
      }

      if (preview.netIncome > 0) {
        lines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: retainedAcc.id,
          accountCode: retainedAcc.code,
          accountName: retainedAcc.name,
          description: `Laba bersih periode ${periodKey} ke ${retainedAcc.name}`,
          debit: 0,
          credit: preview.netIncome,
        });
      } else if (preview.netIncome < 0) {
        lines.push({
          id: `jl-${crypto.randomUUID()}`,
          accountId: retainedAcc.id,
          accountCode: retainedAcc.code,
          accountName: retainedAcc.name,
          description: `Rugi bersih periode ${periodKey} ke ${retainedAcc.name}`,
          debit: Math.abs(preview.netIncome),
          credit: 0,
        });
      } else if (lines.length === 0) {
        // Zero activity closing marker
        lines.push(
          {
            id: `jl-${crypto.randomUUID()}`,
            accountId: retainedAcc.id,
            accountCode: retainedAcc.code,
            accountName: retainedAcc.name,
            description: `Penguncian tutup buku periode ${periodKey} (nihil)`,
            debit: 0,
            credit: 0,
          }
        );
      }

      const totalDebit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
      const totalCredit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);

      const periodLabel =
        periodType === 'MONTHLY' ? `Bulan ${periodKey}` : `Tahun Buku ${periodKey}`;

      const closingJournal: JournalEntryRecord = {
        id: journalId,
        tenantId,
        businessId,
        businessUnitId: businessId,
        businessUnitName: 'Unit Bisnis Utama',
        code: jrnCode,
        journalDate: closingDate,
        sourceType: 'CLOSING',
        sourceId: clsCode,
        referenceCode: `CLOSE-${periodKey}`,
        description: `Jurnal Penutup Tutup Buku ${periodLabel} (${clsCode})`,
        totalDebit,
        totalCredit,
        lines,
        status: 'POSTED',
        voidedAt: null,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      const closingRecord: ClosingPeriodRecord = {
        id: `cls-${crypto.randomUUID()}`,
        tenantId,
        businessId,
        code: clsCode,
        periodType,
        periodKey,
        periodLabel,
        closingDate,
        totalRevenue: preview.totalRevenue,
        totalCogs: preview.totalCogs,
        totalExpense: preview.totalExpense,
        netIncome: preview.netIncome,
        retainedEarningsAccountId: retainedAcc.id,
        retainedEarningsAccountCode: retainedAcc.code,
        retainedEarningsAccountName: retainedAcc.name,
        closingJournalId: journalId,
        closingJournalCode: jrnCode,
        status: 'CLOSED',
        reopenedAt: null,
        notes: notes || `Tutup buku ${periodLabel}`,
        createdBy: actor.name,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      if (totalDebit > 0) {
        store.journals.unshift(closingJournal);
        recalculateAccountBalances(store, tenantId, businessId);
      }
      store.closingPeriods.unshift(closingRecord);
      writeAccountingStore(store);

      res.status(201).json({
        closing: closingRecord,
        journal: totalDebit > 0 ? closingJournal : null,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengeksekusi tutup buku.',
      });
    }
  });

  router.post('/closing/:id/reopen', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (actor.role !== 'OWNER' && actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN') {
        res.status(403).json({ error: 'Hanya Admin/Owner yang dapat membuka kembali periode tutup buku.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : DEFAULT_TENANT_ID;
      const businessId = scope.ok ? scope.businessId : DEFAULT_BUSINESS_ID;

      const store = readAccountingStore();
      const idx = (store.closingPeriods || []).findIndex(
        (c) => c.id === req.params.id && c.tenantId === tenantId && c.businessId === businessId
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Data tutup buku tidak ditemukan.' });
        return;
      }

      const closing = store.closingPeriods![idx];
      if (closing.status === 'REOPENED') {
        res.status(400).json({ error: 'Periode ini sudah dibuka kembali sebelumnya.' });
        return;
      }

      const timestamp = nowIso();
      const reopenReason = String(req.body?.reopenReason ?? 'Pembukaan kembali periode untuk revisi').trim().slice(0, 240);

      const jIdx = (store.journals || []).findIndex(
        (j) => j.id === closing.closingJournalId && j.tenantId === tenantId && j.businessId === businessId
      );
      if (jIdx !== -1) {
        store.journals![jIdx] = {
          ...store.journals![jIdx],
          status: 'VOID',
          voidReason: `Buka kembali periode ${closing.periodKey}: ${reopenReason}`,
          voidedAt: timestamp,
          voidedBy: actor.name,
          updatedAt: timestamp,
        };
      }

      store.closingPeriods![idx] = {
        ...closing,
        status: 'REOPENED',
        reopenReason,
        reopenedAt: timestamp,
        reopenedBy: actor.name,
        updatedAt: timestamp,
      };

      recalculateAccountBalances(store, tenantId, businessId);
      writeAccountingStore(store);

      res.json({ closing: store.closingPeriods![idx] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuka kembali periode tutup buku.',
      });
    }
  });

  return router;
}
