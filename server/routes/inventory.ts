import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  hasPermission,
  resolveActorContext,
} from '../utils/authContext';
import { getSupabaseAdminClient } from '../utils/supabaseClient';
import { appendAuditLog, resolveTenantScope } from './businessIdentity';
import { listProductsForScope } from './products';
import {
  getBaselineDefaultStock,
  getProductTotalStockMap,
  getWarehouseSkuStock,
  readInventoryStore,
  setWarehouseSkuStock,
  writeInventoryStore,
  type InventoryMovementRecord,
  type StockAdjustmentItemRecord,
  type StockAdjustmentReason,
  type StockAdjustmentRecord,
  type StockAdjustmentStatus,
  type StockAdjustmentType,
} from '../utils/inventoryStockStore';
import { registerInventoryOperationsRoutes } from './inventoryOperations';

const VALID_TYPES = new Set<StockAdjustmentType>(['INCREASE', 'DECREASE', 'SET']);
const VALID_REASONS = new Set<StockAdjustmentReason>([
  'SELISIH_OPNAME',
  'RUSAK_EXPIRED',
  'HILANG_SUSUT',
  'PEMAKAIAN_INTERNAL',
  'TEMUAN_LEBIH',
  'SALDO_AWAL',
  'LAINNYA',
]);

function generateAdjustmentNo(existingCount: number): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const seq = String(existingCount + 1).padStart(4, '0');
  const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `ADJ-${ym}-${seq}-${suffix}`;
}

function formatDateTimeMinute(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace('T', ' ');
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function createInventoryRouter(): Router {
  const router = Router();

  // ── GET /api/inventory/summary ─────────────────────────────────────────────
  router.get('/summary', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : String(req.query.tenantId || DEFAULT_TENANT_ID);
      const businessId = scope.ok ? scope.businessId : String(req.query.businessId || DEFAULT_BUSINESS_ID);

      const products = await listProductsForScope(tenantId, businessId);
      const stockMap = getProductTotalStockMap(tenantId, businessId);
      const store = readInventoryStore();

      const items = products.map((p) => {
        const skuKey = p.code.trim().toUpperCase();
        const isService = p.productType === 'SERVICE';
        const stockQty = isService
          ? 0
          : stockMap.has(skuKey)
          ? Number(stockMap.get(skuKey) || 0)
          : getBaselineDefaultStock(p.code, p.productType);

        const warehouseBreakdown = store.balances
          .filter(
            (b) =>
              b.tenantId === tenantId &&
              b.businessId === businessId &&
              b.sku.trim().toUpperCase() === skuKey
          )
          .map((b) => ({
            warehouseId: b.warehouseId,
            warehouseName: b.warehouseName,
            qty: Number(b.qty) || 0,
          }));

        let stockStatus: 'Non Stock' | 'Habis' | 'Menipis' | 'Tersedia' | 'Berlebih' = 'Tersedia';
        if (isService) stockStatus = 'Non Stock';
        else if (stockQty <= 0) stockStatus = 'Habis';
        else if (stockQty <= 5) stockStatus = 'Menipis';
        else if (stockQty >= 30) stockStatus = 'Berlebih';

        return {
          ...p,
          stockQty,
          valuation: isService ? 0 : stockQty * (Number(p.cost) || 0),
          stockStatus,
          warehouseBreakdown,
        };
      });

      const movements = store.movements
        .filter((m) => m.tenantId === tenantId && m.businessId === businessId)
        .sort((a, b) => b.date.localeCompare(a.date));

      res.json({
        items,
        movements,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat ringkasan persediaan.',
      });
    }
  });

  // ── GET /api/inventory/stock-check ─────────────────────────────────────────
  router.get('/stock-check', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : String(req.query.tenantId || DEFAULT_TENANT_ID);
      const businessId = scope.ok ? scope.businessId : String(req.query.businessId || DEFAULT_BUSINESS_ID);
      const warehouseId = String(req.query.warehouseId || '').trim();
      const sku = String(req.query.sku || '').trim();
      const productType = String(req.query.productType || 'PHYSICAL').trim();

      if (!warehouseId || !sku) {
        res.status(400).json({ error: 'warehouseId dan sku wajib diisi.' });
        return;
      }

      const qty = getWarehouseSkuStock(tenantId, businessId, warehouseId, sku, productType);
      res.json({ sku, warehouseId, stockQty: qty });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengecek stok gudang.',
      });
    }
  });

  // ── GET /api/inventory/adjustments ─────────────────────────────────────────
  router.get('/adjustments', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : String(req.query.tenantId || DEFAULT_TENANT_ID);
      const businessId = scope.ok ? scope.businessId : String(req.query.businessId || DEFAULT_BUSINESS_ID);

      const store = readInventoryStore();
      const list = store.adjustments
        .filter((a) => a.tenantId === tenantId && a.businessId === businessId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ adjustments: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar penyesuaian stok.',
      });
    }
  });

  // ── Helper: build validated adjustment items ───────────────────────────────
  async function buildValidatedItems(params: {
    tenantId: string;
    businessId: string;
    warehouseId: string;
    adjustmentType: StockAdjustmentType;
    rawItems: any[];
  }): Promise<{ ok: true; items: StockAdjustmentItemRecord[] } | { ok: false; error: string }> {
    const products = await listProductsForScope(params.tenantId, params.businessId);
    const productById = new Map(products.map((p) => [p.id, p]));
    const productBySku = new Map(products.map((p) => [p.code.trim().toUpperCase(), p]));

    const result: StockAdjustmentItemRecord[] = [];
    const seenKeys = new Set<string>();

    for (let i = 0; i < params.rawItems.length; i++) {
      const raw = params.rawItems[i] || {};
      const product =
        productById.get(String(raw.productId || '')) ||
        productBySku.get(String(raw.sku || '').trim().toUpperCase());

      if (!product) {
        return { ok: false, error: `Baris #${i + 1}: Produk / SKU tidak ditemukan.` };
      }
      if (product.productType === 'SERVICE') {
        return {
          ok: false,
          error: `Baris #${i + 1} (${product.code}): Produk bertipe Jasa (Non-Stock) tidak dapat dilakukan penyesuaian stok.`,
        };
      }

      const skuKey = product.code.trim().toUpperCase();
      if (seenKeys.has(skuKey)) {
        return {
          ok: false,
          error: `SKU ${product.code} duplikat di dokumen penyesuaian yang sama.`,
        };
      }
      seenKeys.add(skuKey);

      const systemQty = getWarehouseSkuStock(
        params.tenantId,
        params.businessId,
        params.warehouseId,
        product.code,
        product.productType
      );

      let actualQty = systemQty;
      let deltaQty = 0;

      if (params.adjustmentType === 'INCREASE') {
        const inputQty = Math.abs(Number(raw.inputQty ?? raw.deltaQty ?? 0));
        if (!Number.isFinite(inputQty) || inputQty <= 0) {
          return {
            ok: false,
            error: `Baris #${i + 1} (${product.code}): Jumlah penambahan stok harus lebih dari 0.`,
          };
        }
        deltaQty = inputQty;
        actualQty = systemQty + deltaQty;
      } else if (params.adjustmentType === 'DECREASE') {
        const inputQty = Math.abs(Number(raw.inputQty ?? raw.deltaQty ?? 0));
        if (!Number.isFinite(inputQty) || inputQty <= 0) {
          return {
            ok: false,
            error: `Baris #${i + 1} (${product.code}): Jumlah pengurangan stok harus lebih dari 0.`,
          };
        }
        deltaQty = -inputQty;
        actualQty = systemQty + deltaQty;
      } else {
        const targetQty = Number(raw.actualQty ?? raw.inputQty ?? 0);
        if (!Number.isFinite(targetQty) || targetQty < 0) {
          return {
            ok: false,
            error: `Baris #${i + 1} (${product.code}): Stok fisik akhir tidak boleh negatif.`,
          };
        }
        actualQty = targetQty;
        deltaQty = actualQty - systemQty;
        if (deltaQty === 0) {
          return {
            ok: false,
            error: `Baris #${i + 1} (${product.code}): Stok fisik sama dengan stok sistem (selisih 0).`,
          };
        }
      }

      if (actualQty < 0) {
        return {
          ok: false,
          error: `Baris #${i + 1} (${product.code}): Stok akhir tidak boleh minus (${actualQty}). Stok gudang saat ini: ${systemQty} ${product.unit}.`,
        };
      }

      const unitCost = Number(raw.unitCost ?? product.cost ?? 0) || 0;
      const valueImpact = deltaQty * unitCost;

      result.push({
        id: String(raw.id || crypto.randomUUID()),
        productId: product.id,
        sku: product.code,
        productName: product.name,
        productType: product.productType,
        unit: product.unit || 'PCS',
        systemQty,
        actualQty,
        deltaQty,
        unitCost,
        valueImpact,
        itemNotes: String(raw.itemNotes || '').trim(),
      });
    }

    return { ok: true, items: result };
  }

  // ── Helper: commit adjustment to stock balances & movements ────────────────
  async function commitAdjustmentPosting(
    adjustment: StockAdjustmentRecord,
    actor: Awaited<ReturnType<typeof resolveActorContext>>
  ): Promise<{ ok: true; posted: StockAdjustmentRecord } | { ok: false; error: string }> {
    const store = readInventoryStore();
    const now = new Date().toISOString();
    const refreshedItems: StockAdjustmentItemRecord[] = [];

    // Pre-validate live stocks before mutating any row
    for (const item of adjustment.items) {
      const currentSystemQty = getWarehouseSkuStock(
        adjustment.tenantId,
        adjustment.businessId,
        adjustment.warehouseId,
        item.sku,
        item.productType
      );

      let nextActualQty = currentSystemQty;
      let nextDeltaQty = item.deltaQty;

      if (adjustment.adjustmentType === 'SET') {
        nextActualQty = item.actualQty;
        nextDeltaQty = nextActualQty - currentSystemQty;
      } else {
        nextActualQty = currentSystemQty + item.deltaQty;
      }

      if (nextActualQty < 0) {
        return {
          ok: false,
          error: `Gagal posting: stok "${item.sku} — ${item.productName}" di gudang ${adjustment.warehouseName} hanya ${currentSystemQty} ${item.unit}, tidak cukup untuk pengurangan ${Math.abs(nextDeltaQty)}.`,
        };
      }

      refreshedItems.push({
        ...item,
        systemQty: currentSystemQty,
        actualQty: nextActualQty,
        deltaQty: nextDeltaQty,
        valueImpact: nextDeltaQty * item.unitCost,
      });
    }

    // Apply stock updates and movements
    const newMovements: InventoryMovementRecord[] = [];
    for (const item of refreshedItems) {
      if (item.deltaQty === 0) continue;

      setWarehouseSkuStock({
        tenantId: adjustment.tenantId,
        businessId: adjustment.businessId,
        warehouseId: adjustment.warehouseId,
        warehouseName: adjustment.warehouseName,
        productId: item.productId,
        sku: item.sku,
        newQty: item.actualQty,
      });

      newMovements.push({
        id: crypto.randomUUID(),
        tenantId: adjustment.tenantId,
        businessId: adjustment.businessId,
        date: formatDateTimeMinute(now),
        refNo: adjustment.adjustmentNo,
        sourceType: 'ADJUSTMENT',
        type: item.deltaQty > 0 ? 'IN' : 'OUT',
        warehouseId: adjustment.warehouseId,
        warehouse: adjustment.warehouseName,
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        qty: Math.abs(item.deltaQty),
        balanceAfter: item.actualQty,
        notes: `${adjustment.reasonCategory}${item.itemNotes ? ` — ${item.itemNotes}` : adjustment.notes ? ` — ${adjustment.notes}` : ''}`,
        createdBy: actor.name,
      });
    }

    const latestStore = readInventoryStore();
    const adjIdx = latestStore.adjustments.findIndex((a) => a.id === adjustment.id);
    const totalDeltaQty = refreshedItems.reduce((sum, it) => sum + it.deltaQty, 0);
    const totalValueImpact = refreshedItems.reduce((sum, it) => sum + it.valueImpact, 0);

    const postedRecord: StockAdjustmentRecord = {
      ...adjustment,
      items: refreshedItems,
      totalDeltaQty,
      totalValueImpact,
      status: 'POSTED',
      postedBy: actor.name,
      postedAt: now,
      updatedAt: now,
    };

    if (adjIdx >= 0) {
      latestStore.adjustments[adjIdx] = postedRecord;
    } else {
      latestStore.adjustments.unshift(postedRecord);
    }
    latestStore.movements.unshift(...newMovements);
    writeInventoryStore(latestStore);

    // Best-effort Supabase sync if tables exist
    const supabase = getSupabaseAdminClient();
    if (supabase) {
      try {
        await supabase.from('inventory_adjustments').upsert({
          id: postedRecord.id,
          tenant_id: postedRecord.tenantId,
          business_id: postedRecord.businessId,
          adjustment_no: postedRecord.adjustmentNo,
          adjustment_date: postedRecord.adjustmentDate,
          warehouse_id: postedRecord.warehouseId,
          warehouse_name: postedRecord.warehouseName,
          adjustment_type: postedRecord.adjustmentType,
          reason_category: postedRecord.reasonCategory,
          notes: postedRecord.notes,
          status: postedRecord.status,
          total_delta_qty: postedRecord.totalDeltaQty,
          total_value_impact: postedRecord.totalValueImpact,
          created_by: postedRecord.createdBy,
          posted_by: postedRecord.postedBy,
          posted_at: postedRecord.postedAt,
          created_at: postedRecord.createdAt,
          updated_at: postedRecord.updatedAt,
        });
      } catch {
        // Ignore if table not yet migrated in remote Supabase
      }
    }

    await appendAuditLog({
      id: crypto.randomUUID(),
      tenantId: postedRecord.tenantId,
      businessId: postedRecord.businessId,
      module: 'INVENTORY_ADJUSTMENT',
      entityType: 'STOCK_ADJUSTMENT',
      entityId: postedRecord.id,
      action: 'STATUS_CHANGE',
      actorId: actor.userId,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      beforeData: { status: adjustment.status },
      afterData: {
        adjustmentNo: postedRecord.adjustmentNo,
        status: postedRecord.status,
        totalDeltaQty: postedRecord.totalDeltaQty,
        totalValueImpact: postedRecord.totalValueImpact,
      },
      changedFields: [
        {
          field: 'status',
          label: 'Posting Penyesuaian Stok',
          from: adjustment.status,
          to: `POSTED (${postedRecord.adjustmentNo})`,
        },
      ],
      createdAt: now,
    });

    return { ok: true, posted: postedRecord };
  }

  // ── POST /api/inventory/adjustments ────────────────────────────────────────
  router.post('/adjustments', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'inventory:manage')) {
        res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengelola penyesuaian stok.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const body = req.body || {};
      const tenantId = scope.tenantId;
      const businessId = String(body.businessId || scope.businessId || DEFAULT_BUSINESS_ID);
      const warehouseId = String(body.warehouseId || '').trim();
      const warehouseName = String(body.warehouseName || '').trim();
      const adjustmentDate = String(body.adjustmentDate || new Date().toISOString().slice(0, 10)).trim();
      const adjustmentType = String(body.adjustmentType || 'INCREASE').trim().toUpperCase() as StockAdjustmentType;
      const reasonCategory = String(body.reasonCategory || 'SELISIH_OPNAME').trim().toUpperCase() as StockAdjustmentReason;
      const notes = String(body.notes || '').trim();
      const postImmediately = Boolean(body.postImmediately);
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (!warehouseId || !warehouseName) {
        res.status(400).json({ error: 'Gudang wajib dipilih.' });
        return;
      }
      if (!VALID_TYPES.has(adjustmentType)) {
        res.status(400).json({ error: 'Tipe penyesuaian tidak valid.' });
        return;
      }
      if (!VALID_REASONS.has(reasonCategory)) {
        res.status(400).json({ error: 'Kategori alasan penyesuaian tidak valid.' });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Minimal harus ada 1 item produk untuk disesuaikan.' });
        return;
      }

      const validated = await buildValidatedItems({
        tenantId,
        businessId,
        warehouseId,
        adjustmentType,
        rawItems,
      });

      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const store = readInventoryStore();
      const now = new Date().toISOString();
      const adjustmentNo = String(body.adjustmentNo || '').trim().toUpperCase() || generateAdjustmentNo(store.adjustments.length);

      const newRecord: StockAdjustmentRecord = {
        id: crypto.randomUUID(),
        tenantId,
        businessId,
        adjustmentNo,
        adjustmentDate,
        warehouseId,
        warehouseName,
        adjustmentType,
        reasonCategory,
        notes,
        status: 'DRAFT',
        items: validated.items,
        totalDeltaQty: validated.items.reduce((s, it) => s + it.deltaQty, 0),
        totalValueImpact: validated.items.reduce((s, it) => s + it.valueImpact, 0),
        createdBy: actor.name,
        createdAt: now,
        updatedAt: now,
      };

      store.adjustments.unshift(newRecord);
      writeInventoryStore(store);

      if (postImmediately) {
        const postedRes = await commitAdjustmentPosting(newRecord, actor);
        if (!postedRes.ok) {
          // Rollback draft if immediate posting fails? No, keep error clear & rollback draft creation so user can fix input
          const rollbackStore = readInventoryStore();
          rollbackStore.adjustments = rollbackStore.adjustments.filter((a) => a.id !== newRecord.id);
          writeInventoryStore(rollbackStore);
          res.status(400).json({ error: postedRes.error });
          return;
        }
        res.status(201).json({
          adjustment: postedRes.posted,
          message: `Penyesuaian stok ${postedRes.posted.adjustmentNo} berhasil disimpan dan diposting.`,
        });
        return;
      }

      res.status(201).json({
        adjustment: newRecord,
        message: `Draft penyesuaian stok ${newRecord.adjustmentNo} berhasil disimpan.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan penyesuaian stok.',
      });
    }
  });

  // ── PUT /api/inventory/adjustments/:id ─────────────────────────────────────
  router.put('/adjustments/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'inventory:manage')) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const { id } = req.params;
      const store = readInventoryStore();
      const idx = store.adjustments.findIndex((a) => a.id === id && a.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen penyesuaian stok tidak ditemukan.' });
        return;
      }

      const current = store.adjustments[idx];
      if (current.status !== 'DRAFT') {
        res.status(400).json({ error: `Dokumen berstatus ${current.status} tidak dapat diubah.` });
        return;
      }

      const body = req.body || {};
      const warehouseId = String(body.warehouseId || current.warehouseId).trim();
      const warehouseName = String(body.warehouseName || current.warehouseName).trim();
      const adjustmentDate = String(body.adjustmentDate || current.adjustmentDate).trim();
      const adjustmentType = String(body.adjustmentType || current.adjustmentType).trim().toUpperCase() as StockAdjustmentType;
      const reasonCategory = String(body.reasonCategory || current.reasonCategory).trim().toUpperCase() as StockAdjustmentReason;
      const notes = body.notes !== undefined ? String(body.notes).trim() : current.notes;
      const postImmediately = Boolean(body.postImmediately);
      const rawItems = Array.isArray(body.items) ? body.items : current.items;

      if (!VALID_TYPES.has(adjustmentType) || !VALID_REASONS.has(reasonCategory)) {
        res.status(400).json({ error: 'Tipe atau kategori alasan tidak valid.' });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Minimal harus ada 1 item produk.' });
        return;
      }

      const validated = await buildValidatedItems({
        tenantId: current.tenantId,
        businessId: current.businessId,
        warehouseId,
        adjustmentType,
        rawItems,
      });

      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const updated: StockAdjustmentRecord = {
        ...current,
        warehouseId,
        warehouseName,
        adjustmentDate,
        adjustmentType,
        reasonCategory,
        notes,
        items: validated.items,
        totalDeltaQty: validated.items.reduce((s, it) => s + it.deltaQty, 0),
        totalValueImpact: validated.items.reduce((s, it) => s + it.valueImpact, 0),
        updatedAt: new Date().toISOString(),
      };

      store.adjustments[idx] = updated;
      writeInventoryStore(store);

      if (postImmediately) {
        const postedRes = await commitAdjustmentPosting(updated, actor);
        if (!postedRes.ok) {
          res.status(400).json({ error: postedRes.error });
          return;
        }
        res.json({
          adjustment: postedRes.posted,
          message: `Penyesuaian stok ${postedRes.posted.adjustmentNo} berhasil diperbarui dan diposting.`,
        });
        return;
      }

      res.json({
        adjustment: updated,
        message: `Draft ${updated.adjustmentNo} berhasil diperbarui.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui penyesuaian stok.',
      });
    }
  });

  // ── POST /api/inventory/adjustments/:id/post ───────────────────────────────
  router.post('/adjustments/:id/post', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'inventory:manage')) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const { id } = req.params;
      const store = readInventoryStore();
      const adjustment = store.adjustments.find((a) => a.id === id && a.tenantId === scope.tenantId);
      if (!adjustment) {
        res.status(404).json({ error: 'Dokumen penyesuaian stok tidak ditemukan.' });
        return;
      }
      if (adjustment.status !== 'DRAFT') {
        res.status(400).json({ error: `Dokumen berstatus ${adjustment.status} tidak dapat diposting ulang.` });
        return;
      }

      const result = await commitAdjustmentPosting(adjustment, actor);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      res.json({
        adjustment: result.posted,
        message: `Penyesuaian stok ${result.posted.adjustmentNo} berhasil diposting ke stok gudang.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memposting penyesuaian stok.',
      });
    }
  });

  // ── POST /api/inventory/adjustments/:id/cancel ─────────────────────────────
  router.post('/adjustments/:id/cancel', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'inventory:manage')) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const { id } = req.params;
      const store = readInventoryStore();
      const idx = store.adjustments.findIndex((a) => a.id === id && a.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen penyesuaian tidak ditemukan.' });
        return;
      }
      if (store.adjustments[idx].status !== 'DRAFT') {
        res.status(400).json({ error: 'Hanya dokumen berstatus DRAFT yang dapat dibatalkan.' });
        return;
      }

      store.adjustments[idx] = {
        ...store.adjustments[idx],
        status: 'CANCELLED',
        updatedAt: new Date().toISOString(),
      };
      writeInventoryStore(store);

      res.json({
        adjustment: store.adjustments[idx],
        message: `Dokumen ${store.adjustments[idx].adjustmentNo} berhasil dibatalkan.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membatalkan dokumen penyesuaian.',
      });
    }
  });

  // ── DELETE /api/inventory/adjustments/:id ──────────────────────────────────
  router.delete('/adjustments/:id', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'inventory:manage')) {
        res.status(403).json({ error: 'Akses ditolak.' });
        return;
      }

      const scope = resolveTenantScope(req, actor);
      if (!scope.ok) {
        res.status(403).json({ error: scope.message });
        return;
      }

      const { id } = req.params;
      const store = readInventoryStore();
      const idx = store.adjustments.findIndex((a) => a.id === id && a.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen penyesuaian tidak ditemukan.' });
        return;
      }
      if (store.adjustments[idx].status === 'POSTED') {
        res.status(400).json({ error: 'Dokumen yang sudah POSTED tidak dapat dihapus untuk menjaga audit persediaan.' });
        return;
      }

      const removed = store.adjustments[idx];
      store.adjustments.splice(idx, 1);
      writeInventoryStore(store);

      res.json({
        success: true,
        message: `Dokumen ${removed.adjustmentNo} berhasil dihapus.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus dokumen penyesuaian.',
      });
    }
  });

  registerInventoryOperationsRoutes(router);

  return router;
}
