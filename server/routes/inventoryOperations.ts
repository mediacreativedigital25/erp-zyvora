import crypto from 'crypto';
import type { Request, Response, Router } from 'express';
import {
  DEFAULT_BUSINESS_ID,
  DEFAULT_TENANT_ID,
  hasPermission,
  resolveActorContext,
} from '../utils/authContext';
import { appendAuditLog, resolveTenantScope } from './businessIdentity';
import { listProductsForScope } from './products';
import {
  getWarehouseSkuStock,
  readInventoryStore,
  setWarehouseSkuStock,
  writeInventoryStore,
  type InventoryMovementRecord,
  type StockIssueCategory,
  type StockIssueItemRecord,
  type StockIssueRecord,
  type StockReceiptItemRecord,
  type StockReceiptRecord,
  type StockReceiptSourceCategory,
  type StockTransferItemRecord,
  type StockTransferRecord,
} from '../utils/inventoryStockStore';

const VALID_RECEIPT_SOURCES = new Set<StockReceiptSourceCategory>([
  'PEMBELIAN_SUPPLIER',
  'RETUR_PELANGGAN',
  'PRODUKSI_INTERNAL',
  'HIBAH_MASUK',
  'LAINNYA',
]);

const VALID_ISSUE_CATEGORIES = new Set<StockIssueCategory>([
  'PENGIRIMAN_PENJUALAN',
  'PEMAKAIAN_PROYEK_EVENT',
  'PEMAKAIAN_INTERNAL',
  'RETUR_SUPPLIER',
  'SAMPEL_PROMOSI',
  'LAINNYA',
]);

function genDocNo(prefix: 'RCV' | 'ISS' | 'TRF', existingCount: number): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const seq = String(existingCount + 1).padStart(4, '0');
  const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `${prefix}-${ym}-${seq}-${suffix}`;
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

export function registerInventoryOperationsRoutes(router: Router): void {
  // ══════════════════════════════════════════════════════════════════════════
  // 1. PENERIMAAN STOK (RECEIPTS)
  // ══════════════════════════════════════════════════════════════════════════
  router.get('/receipts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : String(req.query.tenantId || DEFAULT_TENANT_ID);
      const businessId = scope.ok ? scope.businessId : String(req.query.businessId || DEFAULT_BUSINESS_ID);

      const store = readInventoryStore();
      const list = store.receipts
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ receipts: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar penerimaan stok.',
      });
    }
  });

  async function buildReceiptItems(
    tenantId: string,
    businessId: string,
    rawItems: any[]
  ): Promise<{ ok: true; items: StockReceiptItemRecord[] } | { ok: false; error: string }> {
    const products = await listProductsForScope(tenantId, businessId);
    const byId = new Map(products.map((p) => [p.id, p]));
    const bySku = new Map(products.map((p) => [p.code.trim().toUpperCase(), p]));
    const result: StockReceiptItemRecord[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < rawItems.length; i++) {
      const raw = rawItems[i] || {};
      const product =
        byId.get(String(raw.productId || '')) ||
        bySku.get(String(raw.sku || '').trim().toUpperCase());
      if (!product) {
        return { ok: false, error: `Baris #${i + 1}: Produk / SKU tidak ditemukan.` };
      }
      if (product.productType === 'SERVICE') {
        return {
          ok: false,
          error: `Baris #${i + 1} (${product.code}): Produk bertipe Jasa tidak memiliki stok gudang.`,
        };
      }
      const skuKey = product.code.trim().toUpperCase();
      if (seen.has(skuKey)) {
        return { ok: false, error: `SKU ${product.code} duplikat dalam satu dokumen.` };
      }
      seen.add(skuKey);

      const qty = Number(raw.qty || 0);
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: `Baris #${i + 1} (${product.code}): Qty penerimaan harus lebih dari 0.` };
      }
      const unitCost = Math.max(0, Number(raw.unitCost ?? product.cost ?? 0) || 0);
      result.push({
        id: String(raw.id || crypto.randomUUID()),
        productId: product.id,
        sku: product.code,
        productName: product.name,
        productType: product.productType,
        unit: product.unit || 'PCS',
        qty,
        unitCost,
        subtotal: qty * unitCost,
        itemNotes: String(raw.itemNotes || '').trim(),
      });
    }

    return { ok: true, items: result };
  }

  async function commitReceiptPost(
    receipt: StockReceiptRecord,
    actor: Awaited<ReturnType<typeof resolveActorContext>>
  ): Promise<StockReceiptRecord> {
    const now = new Date().toISOString();
    const movements: InventoryMovementRecord[] = [];

    for (const item of receipt.items) {
      const currentQty = getWarehouseSkuStock(
        receipt.tenantId,
        receipt.businessId,
        receipt.warehouseId,
        item.sku,
        item.productType
      );
      const nextQty = currentQty + item.qty;

      setWarehouseSkuStock({
        tenantId: receipt.tenantId,
        businessId: receipt.businessId,
        warehouseId: receipt.warehouseId,
        warehouseName: receipt.warehouseName,
        productId: item.productId,
        sku: item.sku,
        newQty: nextQty,
      });

      movements.push({
        id: crypto.randomUUID(),
        tenantId: receipt.tenantId,
        businessId: receipt.businessId,
        date: formatDateTimeMinute(now),
        refNo: receipt.receiptNo,
        sourceType: 'RECEIPT',
        type: 'IN',
        warehouseId: receipt.warehouseId,
        warehouse: receipt.warehouseName,
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        qty: item.qty,
        balanceAfter: nextQty,
        notes: `${receipt.sourceCategory}${receipt.supplierName ? ` (${receipt.supplierName})` : ''}${item.itemNotes ? ` — ${item.itemNotes}` : receipt.notes ? ` — ${receipt.notes}` : ''}`,
        createdBy: actor.name,
      });
    }

    const store = readInventoryStore();
    const idx = store.receipts.findIndex((r) => r.id === receipt.id);
    const posted: StockReceiptRecord = {
      ...receipt,
      status: 'POSTED',
      postedBy: actor.name,
      postedAt: now,
      updatedAt: now,
    };
    if (idx >= 0) store.receipts[idx] = posted;
    else store.receipts.unshift(posted);
    store.movements.unshift(...movements);
    writeInventoryStore(store);

    await appendAuditLog({
      id: crypto.randomUUID(),
      tenantId: posted.tenantId,
      businessId: posted.businessId,
      module: 'INVENTORY_RECEIPT',
      entityType: 'STOCK_RECEIPT',
      entityId: posted.id,
      action: 'STATUS_CHANGE',
      actorId: actor.userId,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      beforeData: { status: receipt.status },
      afterData: { receiptNo: posted.receiptNo, status: posted.status, totalQty: posted.totalQty },
      changedFields: [
        { field: 'status', label: 'Posting Penerimaan Stok', from: receipt.status, to: `POSTED (${posted.receiptNo})` },
      ],
      createdAt: now,
    });

    return posted;
  }

  router.post('/receipts', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      if (!hasPermission(actor, 'inventory:manage')) {
        res.status(403).json({ error: 'Akses ditolak: Anda tidak memiliki izin mengelola penerimaan stok.' });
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
      const receiptDate = String(body.receiptDate || new Date().toISOString().slice(0, 10)).trim();
      const sourceCategory = String(body.sourceCategory || 'PEMBELIAN_SUPPLIER').trim().toUpperCase() as StockReceiptSourceCategory;
      const supplierName = String(body.supplierName || '').trim();
      const referenceDoc = String(body.referenceDoc || '').trim();
      const notes = String(body.notes || '').trim();
      const postImmediately = Boolean(body.postImmediately);
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (!warehouseId || !warehouseName) {
        res.status(400).json({ error: 'Gudang tujuan wajib dipilih.' });
        return;
      }
      if (!VALID_RECEIPT_SOURCES.has(sourceCategory)) {
        res.status(400).json({ error: 'Kategori sumber penerimaan tidak valid.' });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Minimal harus ada 1 item SKU.' });
        return;
      }

      const validated = await buildReceiptItems(tenantId, businessId, rawItems);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const store = readInventoryStore();
      const now = new Date().toISOString();
      const receiptNo = String(body.receiptNo || '').trim().toUpperCase() || genDocNo('RCV', store.receipts.length);
      const record: StockReceiptRecord = {
        id: crypto.randomUUID(),
        tenantId,
        businessId,
        receiptNo,
        receiptDate,
        warehouseId,
        warehouseName,
        sourceCategory,
        supplierName,
        referenceDoc,
        notes,
        status: 'DRAFT',
        items: validated.items,
        totalQty: validated.items.reduce((s, i) => s + i.qty, 0),
        totalValue: validated.items.reduce((s, i) => s + i.subtotal, 0),
        createdBy: actor.name,
        createdAt: now,
        updatedAt: now,
      };

      store.receipts.unshift(record);
      writeInventoryStore(store);

      if (postImmediately) {
        const posted = await commitReceiptPost(record, actor);
        res.status(201).json({
          receipt: posted,
          message: `Penerimaan stok ${posted.receiptNo} berhasil disimpan & diposting.`,
        });
        return;
      }

      res.status(201).json({
        receipt: record,
        message: `Draft penerimaan stok ${record.receiptNo} berhasil disimpan.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan penerimaan stok.',
      });
    }
  });

  router.put('/receipts/:id', async (req: Request, res: Response) => {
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
      const idx = store.receipts.findIndex((r) => r.id === id && r.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen penerimaan tidak ditemukan.' });
        return;
      }
      const current = store.receipts[idx];
      if (current.status !== 'DRAFT') {
        res.status(400).json({ error: `Dokumen berstatus ${current.status} tidak dapat diubah.` });
        return;
      }

      const body = req.body || {};
      const warehouseId = String(body.warehouseId || current.warehouseId).trim();
      const warehouseName = String(body.warehouseName || current.warehouseName).trim();
      const receiptDate = String(body.receiptDate || current.receiptDate).trim();
      const sourceCategory = String(body.sourceCategory || current.sourceCategory).trim().toUpperCase() as StockReceiptSourceCategory;
      const supplierName = body.supplierName !== undefined ? String(body.supplierName).trim() : current.supplierName;
      const referenceDoc = body.referenceDoc !== undefined ? String(body.referenceDoc).trim() : current.referenceDoc;
      const notes = body.notes !== undefined ? String(body.notes).trim() : current.notes;
      const postImmediately = Boolean(body.postImmediately);
      const rawItems = Array.isArray(body.items) ? body.items : current.items;

      if (!VALID_RECEIPT_SOURCES.has(sourceCategory) || rawItems.length === 0) {
        res.status(400).json({ error: 'Data sumber atau item penerimaan tidak valid.' });
        return;
      }

      const validated = await buildReceiptItems(current.tenantId, current.businessId, rawItems);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const updated: StockReceiptRecord = {
        ...current,
        warehouseId,
        warehouseName,
        receiptDate,
        sourceCategory,
        supplierName,
        referenceDoc,
        notes,
        items: validated.items,
        totalQty: validated.items.reduce((s, i) => s + i.qty, 0),
        totalValue: validated.items.reduce((s, i) => s + i.subtotal, 0),
        updatedAt: new Date().toISOString(),
      };
      store.receipts[idx] = updated;
      writeInventoryStore(store);

      if (postImmediately) {
        const posted = await commitReceiptPost(updated, actor);
        res.json({
          receipt: posted,
          message: `Penerimaan stok ${posted.receiptNo} berhasil diperbarui & diposting.`,
        });
        return;
      }

      res.json({
        receipt: updated,
        message: `Draft ${updated.receiptNo} berhasil diperbarui.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui penerimaan stok.',
      });
    }
  });

  router.post('/receipts/:id/post', async (req: Request, res: Response) => {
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
      const receipt = store.receipts.find((r) => r.id === id && r.tenantId === scope.tenantId);
      if (!receipt) {
        res.status(404).json({ error: 'Dokumen penerimaan tidak ditemukan.' });
        return;
      }
      if (receipt.status !== 'DRAFT') {
        res.status(400).json({ error: `Dokumen berstatus ${receipt.status} tidak dapat diposting.` });
        return;
      }

      const posted = await commitReceiptPost(receipt, actor);
      res.json({
        receipt: posted,
        message: `Penerimaan stok ${posted.receiptNo} berhasil diposting ke gudang.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memposting penerimaan stok.',
      });
    }
  });

  router.post('/receipts/:id/cancel', async (req: Request, res: Response) => {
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
      const store = readInventoryStore();
      const idx = store.receipts.findIndex((r) => r.id === req.params.id && r.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen penerimaan tidak ditemukan.' });
        return;
      }
      if (store.receipts[idx].status !== 'DRAFT') {
        res.status(400).json({ error: 'Hanya dokumen DRAFT yang dapat dibatalkan.' });
        return;
      }
      store.receipts[idx] = { ...store.receipts[idx], status: 'CANCELLED', updatedAt: new Date().toISOString() };
      writeInventoryStore(store);
      res.json({ receipt: store.receipts[idx], message: `Draft ${store.receipts[idx].receiptNo} dibatalkan.` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membatalkan penerimaan.' });
    }
  });

  router.delete('/receipts/:id', async (req: Request, res: Response) => {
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
      const store = readInventoryStore();
      const idx = store.receipts.findIndex((r) => r.id === req.params.id && r.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen penerimaan tidak ditemukan.' });
        return;
      }
      if (store.receipts[idx].status === 'POSTED') {
        res.status(400).json({ error: 'Dokumen yang sudah POSTED tidak dapat dihapus.' });
        return;
      }
      const removed = store.receipts[idx];
      store.receipts.splice(idx, 1);
      writeInventoryStore(store);
      res.json({ success: true, message: `Dokumen ${removed.receiptNo} berhasil dihapus.` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menghapus penerimaan.' });
    }
  });

  // ══════════════════════════════════════════════════════════════════════════
  // 2. PENGELUARAN STOK (ISSUES)
  // ══════════════════════════════════════════════════════════════════════════
  router.get('/issues', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : String(req.query.tenantId || DEFAULT_TENANT_ID);
      const businessId = scope.ok ? scope.businessId : String(req.query.businessId || DEFAULT_BUSINESS_ID);

      const store = readInventoryStore();
      const list = store.issues
        .filter((r) => r.tenantId === tenantId && r.businessId === businessId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ issues: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar pengeluaran stok.',
      });
    }
  });

  async function buildIssueItems(
    tenantId: string,
    businessId: string,
    warehouseId: string,
    rawItems: any[]
  ): Promise<{ ok: true; items: StockIssueItemRecord[] } | { ok: false; error: string }> {
    const products = await listProductsForScope(tenantId, businessId);
    const byId = new Map(products.map((p) => [p.id, p]));
    const bySku = new Map(products.map((p) => [p.code.trim().toUpperCase(), p]));
    const result: StockIssueItemRecord[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < rawItems.length; i++) {
      const raw = rawItems[i] || {};
      const product =
        byId.get(String(raw.productId || '')) ||
        bySku.get(String(raw.sku || '').trim().toUpperCase());
      if (!product) {
        return { ok: false, error: `Baris #${i + 1}: Produk / SKU tidak ditemukan.` };
      }
      if (product.productType === 'SERVICE') {
        return {
          ok: false,
          error: `Baris #${i + 1} (${product.code}): Produk bertipe Jasa tidak memiliki stok gudang.`,
        };
      }
      const skuKey = product.code.trim().toUpperCase();
      if (seen.has(skuKey)) {
        return { ok: false, error: `SKU ${product.code} duplikat dalam satu dokumen.` };
      }
      seen.add(skuKey);

      const qty = Number(raw.qty || 0);
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: `Baris #${i + 1} (${product.code}): Qty pengeluaran harus lebih dari 0.` };
      }

      const availableBefore = getWarehouseSkuStock(
        tenantId,
        businessId,
        warehouseId,
        product.code,
        product.productType
      );
      if (qty > availableBefore) {
        return {
          ok: false,
          error: `Baris #${i + 1} (${product.code}): Stok gudang tersedia hanya ${availableBefore} ${product.unit}, tidak cukup untuk mengeluarkan ${qty}.`,
        };
      }

      const unitCost = Math.max(0, Number(raw.unitCost ?? product.cost ?? 0) || 0);
      result.push({
        id: String(raw.id || crypto.randomUUID()),
        productId: product.id,
        sku: product.code,
        productName: product.name,
        productType: product.productType,
        unit: product.unit || 'PCS',
        availableBefore,
        qty,
        unitCost,
        subtotal: qty * unitCost,
        itemNotes: String(raw.itemNotes || '').trim(),
      });
    }

    return { ok: true, items: result };
  }

  async function commitIssuePost(
    issue: StockIssueRecord,
    actor: Awaited<ReturnType<typeof resolveActorContext>>
  ): Promise<{ ok: true; posted: StockIssueRecord } | { ok: false; error: string }> {
    const now = new Date().toISOString();
    const refreshedItems: StockIssueItemRecord[] = [];

    for (const item of issue.items) {
      const availableBefore = getWarehouseSkuStock(
        issue.tenantId,
        issue.businessId,
        issue.warehouseId,
        item.sku,
        item.productType
      );
      if (item.qty > availableBefore) {
        return {
          ok: false,
          error: `Gagal posting: stok "${item.sku} — ${item.productName}" di ${issue.warehouseName} saat ini hanya ${availableBefore} ${item.unit}, tidak cukup untuk pengeluaran ${item.qty}.`,
        };
      }
      refreshedItems.push({ ...item, availableBefore });
    }

    const movements: InventoryMovementRecord[] = [];
    for (const item of refreshedItems) {
      const nextQty = item.availableBefore - item.qty;
      setWarehouseSkuStock({
        tenantId: issue.tenantId,
        businessId: issue.businessId,
        warehouseId: issue.warehouseId,
        warehouseName: issue.warehouseName,
        productId: item.productId,
        sku: item.sku,
        newQty: nextQty,
      });

      movements.push({
        id: crypto.randomUUID(),
        tenantId: issue.tenantId,
        businessId: issue.businessId,
        date: formatDateTimeMinute(now),
        refNo: issue.issueNo,
        sourceType: 'ISSUE',
        type: 'OUT',
        warehouseId: issue.warehouseId,
        warehouse: issue.warehouseName,
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        qty: item.qty,
        balanceAfter: nextQty,
        notes: `${issue.issueCategory}${issue.recipientName ? ` (${issue.recipientName})` : ''}${item.itemNotes ? ` — ${item.itemNotes}` : issue.notes ? ` — ${issue.notes}` : ''}`,
        createdBy: actor.name,
      });
    }

    const store = readInventoryStore();
    const idx = store.issues.findIndex((r) => r.id === issue.id);
    const posted: StockIssueRecord = {
      ...issue,
      items: refreshedItems,
      status: 'POSTED',
      postedBy: actor.name,
      postedAt: now,
      updatedAt: now,
    };
    if (idx >= 0) store.issues[idx] = posted;
    else store.issues.unshift(posted);
    store.movements.unshift(...movements);
    writeInventoryStore(store);

    await appendAuditLog({
      id: crypto.randomUUID(),
      tenantId: posted.tenantId,
      businessId: posted.businessId,
      module: 'INVENTORY_ISSUE',
      entityType: 'STOCK_ISSUE',
      entityId: posted.id,
      action: 'STATUS_CHANGE',
      actorId: actor.userId,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      beforeData: { status: issue.status },
      afterData: { issueNo: posted.issueNo, status: posted.status, totalQty: posted.totalQty },
      changedFields: [
        { field: 'status', label: 'Posting Pengeluaran Stok', from: issue.status, to: `POSTED (${posted.issueNo})` },
      ],
      createdAt: now,
    });

    return { ok: true, posted };
  }

  router.post('/issues', async (req: Request, res: Response) => {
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

      const body = req.body || {};
      const tenantId = scope.tenantId;
      const businessId = String(body.businessId || scope.businessId || DEFAULT_BUSINESS_ID);
      const warehouseId = String(body.warehouseId || '').trim();
      const warehouseName = String(body.warehouseName || '').trim();
      const issueDate = String(body.issueDate || new Date().toISOString().slice(0, 10)).trim();
      const issueCategory = String(body.issueCategory || 'PEMAKAIAN_INTERNAL').trim().toUpperCase() as StockIssueCategory;
      const recipientName = String(body.recipientName || '').trim();
      const referenceDoc = String(body.referenceDoc || '').trim();
      const notes = String(body.notes || '').trim();
      const postImmediately = Boolean(body.postImmediately);
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (!warehouseId || !warehouseName) {
        res.status(400).json({ error: 'Gudang asal wajib dipilih.' });
        return;
      }
      if (!VALID_ISSUE_CATEGORIES.has(issueCategory)) {
        res.status(400).json({ error: 'Kategori pengeluaran tidak valid.' });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Minimal harus ada 1 item SKU.' });
        return;
      }

      const validated = await buildIssueItems(tenantId, businessId, warehouseId, rawItems);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const store = readInventoryStore();
      const now = new Date().toISOString();
      const issueNo = String(body.issueNo || '').trim().toUpperCase() || genDocNo('ISS', store.issues.length);
      const record: StockIssueRecord = {
        id: crypto.randomUUID(),
        tenantId,
        businessId,
        issueNo,
        issueDate,
        warehouseId,
        warehouseName,
        issueCategory,
        recipientName,
        referenceDoc,
        notes,
        status: 'DRAFT',
        items: validated.items,
        totalQty: validated.items.reduce((s, i) => s + i.qty, 0),
        totalValue: validated.items.reduce((s, i) => s + i.subtotal, 0),
        createdBy: actor.name,
        createdAt: now,
        updatedAt: now,
      };

      store.issues.unshift(record);
      writeInventoryStore(store);

      if (postImmediately) {
        const postedRes = await commitIssuePost(record, actor);
        if (!postedRes.ok) {
          const rollback = readInventoryStore();
          rollback.issues = rollback.issues.filter((i) => i.id !== record.id);
          writeInventoryStore(rollback);
          res.status(400).json({ error: postedRes.error });
          return;
        }
        res.status(201).json({
          issue: postedRes.posted,
          message: `Pengeluaran stok ${postedRes.posted.issueNo} berhasil disimpan & diposting.`,
        });
        return;
      }

      res.status(201).json({
        issue: record,
        message: `Draft pengeluaran stok ${record.issueNo} berhasil disimpan.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran stok.',
      });
    }
  });

  router.put('/issues/:id', async (req: Request, res: Response) => {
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
      const idx = store.issues.findIndex((i) => i.id === id && i.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen pengeluaran tidak ditemukan.' });
        return;
      }
      const current = store.issues[idx];
      if (current.status !== 'DRAFT') {
        res.status(400).json({ error: `Dokumen berstatus ${current.status} tidak dapat diubah.` });
        return;
      }

      const body = req.body || {};
      const warehouseId = String(body.warehouseId || current.warehouseId).trim();
      const warehouseName = String(body.warehouseName || current.warehouseName).trim();
      const issueDate = String(body.issueDate || current.issueDate).trim();
      const issueCategory = String(body.issueCategory || current.issueCategory).trim().toUpperCase() as StockIssueCategory;
      const recipientName = body.recipientName !== undefined ? String(body.recipientName).trim() : current.recipientName;
      const referenceDoc = body.referenceDoc !== undefined ? String(body.referenceDoc).trim() : current.referenceDoc;
      const notes = body.notes !== undefined ? String(body.notes).trim() : current.notes;
      const postImmediately = Boolean(body.postImmediately);
      const rawItems = Array.isArray(body.items) ? body.items : current.items;

      if (!VALID_ISSUE_CATEGORIES.has(issueCategory) || rawItems.length === 0) {
        res.status(400).json({ error: 'Data kategori atau item pengeluaran tidak valid.' });
        return;
      }

      const validated = await buildIssueItems(current.tenantId, current.businessId, warehouseId, rawItems);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const updated: StockIssueRecord = {
        ...current,
        warehouseId,
        warehouseName,
        issueDate,
        issueCategory,
        recipientName,
        referenceDoc,
        notes,
        items: validated.items,
        totalQty: validated.items.reduce((s, i) => s + i.qty, 0),
        totalValue: validated.items.reduce((s, i) => s + i.subtotal, 0),
        updatedAt: new Date().toISOString(),
      };
      store.issues[idx] = updated;
      writeInventoryStore(store);

      if (postImmediately) {
        const postedRes = await commitIssuePost(updated, actor);
        if (!postedRes.ok) {
          res.status(400).json({ error: postedRes.error });
          return;
        }
        res.json({
          issue: postedRes.posted,
          message: `Pengeluaran stok ${postedRes.posted.issueNo} berhasil diperbarui & diposting.`,
        });
        return;
      }

      res.json({
        issue: updated,
        message: `Draft ${updated.issueNo} berhasil diperbarui.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui pengeluaran stok.',
      });
    }
  });

  router.post('/issues/:id/post', async (req: Request, res: Response) => {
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

      const store = readInventoryStore();
      const issue = store.issues.find((i) => i.id === req.params.id && i.tenantId === scope.tenantId);
      if (!issue) {
        res.status(404).json({ error: 'Dokumen pengeluaran tidak ditemukan.' });
        return;
      }
      if (issue.status !== 'DRAFT') {
        res.status(400).json({ error: `Dokumen berstatus ${issue.status} tidak dapat diposting.` });
        return;
      }

      const postedRes = await commitIssuePost(issue, actor);
      if (!postedRes.ok) {
        res.status(400).json({ error: postedRes.error });
        return;
      }
      res.json({
        issue: postedRes.posted,
        message: `Pengeluaran stok ${postedRes.posted.issueNo} berhasil diposting.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memposting pengeluaran stok.',
      });
    }
  });

  router.post('/issues/:id/cancel', async (req: Request, res: Response) => {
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
      const store = readInventoryStore();
      const idx = store.issues.findIndex((i) => i.id === req.params.id && i.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen pengeluaran tidak ditemukan.' });
        return;
      }
      if (store.issues[idx].status !== 'DRAFT') {
        res.status(400).json({ error: 'Hanya dokumen DRAFT yang dapat dibatalkan.' });
        return;
      }
      store.issues[idx] = { ...store.issues[idx], status: 'CANCELLED', updatedAt: new Date().toISOString() };
      writeInventoryStore(store);
      res.json({ issue: store.issues[idx], message: `Draft ${store.issues[idx].issueNo} dibatalkan.` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membatalkan pengeluaran.' });
    }
  });

  router.delete('/issues/:id', async (req: Request, res: Response) => {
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
      const store = readInventoryStore();
      const idx = store.issues.findIndex((i) => i.id === req.params.id && i.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen pengeluaran tidak ditemukan.' });
        return;
      }
      if (store.issues[idx].status === 'POSTED') {
        res.status(400).json({ error: 'Dokumen yang sudah POSTED tidak dapat dihapus.' });
        return;
      }
      const removed = store.issues[idx];
      store.issues.splice(idx, 1);
      writeInventoryStore(store);
      res.json({ success: true, message: `Dokumen ${removed.issueNo} berhasil dihapus.` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menghapus pengeluaran.' });
    }
  });

  // ══════════════════════════════════════════════════════════════════════════
  // 3. TRANSFER STOK ANTAR GUDANG (TRANSFERS)
  // ══════════════════════════════════════════════════════════════════════════
  router.get('/transfers', async (req: Request, res: Response) => {
    try {
      const actor = await resolveActorContext(req);
      const scope = resolveTenantScope(req, actor);
      const tenantId = scope.ok ? scope.tenantId : String(req.query.tenantId || DEFAULT_TENANT_ID);
      const businessId = scope.ok ? scope.businessId : String(req.query.businessId || DEFAULT_BUSINESS_ID);

      const store = readInventoryStore();
      const list = store.transfers
        .filter((t) => t.tenantId === tenantId && t.businessId === businessId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({ transfers: list });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memuat daftar transfer stok.',
      });
    }
  });

  async function buildTransferItems(
    tenantId: string,
    businessId: string,
    fromWarehouseId: string,
    rawItems: any[]
  ): Promise<{ ok: true; items: StockTransferItemRecord[] } | { ok: false; error: string }> {
    const products = await listProductsForScope(tenantId, businessId);
    const byId = new Map(products.map((p) => [p.id, p]));
    const bySku = new Map(products.map((p) => [p.code.trim().toUpperCase(), p]));
    const result: StockTransferItemRecord[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < rawItems.length; i++) {
      const raw = rawItems[i] || {};
      const product =
        byId.get(String(raw.productId || '')) ||
        bySku.get(String(raw.sku || '').trim().toUpperCase());
      if (!product) {
        return { ok: false, error: `Baris #${i + 1}: Produk / SKU tidak ditemukan.` };
      }
      if (product.productType === 'SERVICE') {
        return {
          ok: false,
          error: `Baris #${i + 1} (${product.code}): Produk bertipe Jasa tidak dapat ditransfer antar gudang.`,
        };
      }
      const skuKey = product.code.trim().toUpperCase();
      if (seen.has(skuKey)) {
        return { ok: false, error: `SKU ${product.code} duplikat dalam satu transfer.` };
      }
      seen.add(skuKey);

      const qty = Number(raw.qty || 0);
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: `Baris #${i + 1} (${product.code}): Qty transfer harus lebih dari 0.` };
      }

      const sourceAvailableBefore = getWarehouseSkuStock(
        tenantId,
        businessId,
        fromWarehouseId,
        product.code,
        product.productType
      );
      if (qty > sourceAvailableBefore) {
        return {
          ok: false,
          error: `Baris #${i + 1} (${product.code}): Stok di gudang asal hanya ${sourceAvailableBefore} ${product.unit}, tidak cukup untuk transfer ${qty}.`,
        };
      }

      const unitCost = Math.max(0, Number(raw.unitCost ?? product.cost ?? 0) || 0);
      result.push({
        id: String(raw.id || crypto.randomUUID()),
        productId: product.id,
        sku: product.code,
        productName: product.name,
        productType: product.productType,
        unit: product.unit || 'PCS',
        sourceAvailableBefore,
        qty,
        unitCost,
        subtotal: qty * unitCost,
        itemNotes: String(raw.itemNotes || '').trim(),
      });
    }

    return { ok: true, items: result };
  }

  async function dispatchTransfer(
    transfer: StockTransferRecord,
    actor: Awaited<ReturnType<typeof resolveActorContext>>
  ): Promise<{ ok: true; updated: StockTransferRecord } | { ok: false; error: string }> {
    const now = new Date().toISOString();
    const refreshedItems: StockTransferItemRecord[] = [];

    for (const item of transfer.items) {
      const available = getWarehouseSkuStock(
        transfer.tenantId,
        transfer.businessId,
        transfer.fromWarehouseId,
        item.sku,
        item.productType
      );
      if (item.qty > available) {
        return {
          ok: false,
          error: `Gagal kirim: stok "${item.sku} — ${item.productName}" di ${transfer.fromWarehouseName} hanya ${available} ${item.unit}, tidak cukup untuk transfer ${item.qty}.`,
        };
      }
      refreshedItems.push({ ...item, sourceAvailableBefore: available });
    }

    const outMovements: InventoryMovementRecord[] = [];
    for (const item of refreshedItems) {
      const nextFromQty = item.sourceAvailableBefore - item.qty;
      setWarehouseSkuStock({
        tenantId: transfer.tenantId,
        businessId: transfer.businessId,
        warehouseId: transfer.fromWarehouseId,
        warehouseName: transfer.fromWarehouseName,
        productId: item.productId,
        sku: item.sku,
        newQty: nextFromQty,
      });

      outMovements.push({
        id: crypto.randomUUID(),
        tenantId: transfer.tenantId,
        businessId: transfer.businessId,
        date: formatDateTimeMinute(now),
        refNo: transfer.transferNo,
        sourceType: 'TRANSFER',
        type: 'OUT',
        warehouseId: transfer.fromWarehouseId,
        warehouse: transfer.fromWarehouseName,
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        qty: item.qty,
        balanceAfter: nextFromQty,
        notes: `Transfer keluar ke ${transfer.toWarehouseName}${transfer.picName ? ` (PIC: ${transfer.picName})` : ''}`,
        createdBy: actor.name,
      });
    }

    const store = readInventoryStore();
    const idx = store.transfers.findIndex((t) => t.id === transfer.id);
    const updated: StockTransferRecord = {
      ...transfer,
      items: refreshedItems,
      status: 'IN_TRANSIT',
      dispatchedBy: actor.name,
      dispatchedAt: now,
      updatedAt: now,
    };
    if (idx >= 0) store.transfers[idx] = updated;
    else store.transfers.unshift(updated);
    store.movements.unshift(...outMovements);
    writeInventoryStore(store);

    return { ok: true, updated };
  }

  async function completeTransfer(
    transfer: StockTransferRecord,
    actor: Awaited<ReturnType<typeof resolveActorContext>>
  ): Promise<{ ok: true; updated: StockTransferRecord } | { ok: false; error: string }> {
    let working = transfer;
    if (working.status === 'DRAFT') {
      const dispatched = await dispatchTransfer(working, actor);
      if (!dispatched.ok) return dispatched;
      working = dispatched.updated;
    }

    const now = new Date().toISOString();
    const inMovements: InventoryMovementRecord[] = [];

    for (const item of working.items) {
      const destBefore = getWarehouseSkuStock(
        working.tenantId,
        working.businessId,
        working.toWarehouseId,
        item.sku,
        item.productType
      );
      const nextToQty = destBefore + item.qty;

      setWarehouseSkuStock({
        tenantId: working.tenantId,
        businessId: working.businessId,
        warehouseId: working.toWarehouseId,
        warehouseName: working.toWarehouseName,
        productId: item.productId,
        sku: item.sku,
        newQty: nextToQty,
      });

      inMovements.push({
        id: crypto.randomUUID(),
        tenantId: working.tenantId,
        businessId: working.businessId,
        date: formatDateTimeMinute(now),
        refNo: working.transferNo,
        sourceType: 'TRANSFER',
        type: 'IN',
        warehouseId: working.toWarehouseId,
        warehouse: working.toWarehouseName,
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        qty: item.qty,
        balanceAfter: nextToQty,
        notes: `Transfer masuk dari ${working.fromWarehouseName}${working.picName ? ` (PIC: ${working.picName})` : ''}`,
        createdBy: actor.name,
      });
    }

    const store = readInventoryStore();
    const idx = store.transfers.findIndex((t) => t.id === working.id);
    const completed: StockTransferRecord = {
      ...working,
      status: 'COMPLETED',
      completedBy: actor.name,
      completedAt: now,
      updatedAt: now,
    };
    if (idx >= 0) store.transfers[idx] = completed;
    else store.transfers.unshift(completed);
    store.movements.unshift(...inMovements);
    writeInventoryStore(store);

    await appendAuditLog({
      id: crypto.randomUUID(),
      tenantId: completed.tenantId,
      businessId: completed.businessId,
      module: 'INVENTORY_TRANSFER',
      entityType: 'STOCK_TRANSFER',
      entityId: completed.id,
      action: 'STATUS_CHANGE',
      actorId: actor.userId,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      beforeData: { status: transfer.status },
      afterData: {
        transferNo: completed.transferNo,
        from: completed.fromWarehouseName,
        to: completed.toWarehouseName,
        status: completed.status,
      },
      changedFields: [
        {
          field: 'status',
          label: 'Transfer Stok Selesai',
          from: transfer.status,
          to: `COMPLETED (${completed.transferNo})`,
        },
      ],
      createdAt: now,
    });

    return { ok: true, updated: completed };
  }

  router.post('/transfers', async (req: Request, res: Response) => {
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

      const body = req.body || {};
      const tenantId = scope.tenantId;
      const businessId = String(body.businessId || scope.businessId || DEFAULT_BUSINESS_ID);
      const fromWarehouseId = String(body.fromWarehouseId || '').trim();
      const fromWarehouseName = String(body.fromWarehouseName || '').trim();
      const toWarehouseId = String(body.toWarehouseId || '').trim();
      const toWarehouseName = String(body.toWarehouseName || '').trim();
      const transferDate = String(body.transferDate || new Date().toISOString().slice(0, 10)).trim();
      const picName = String(body.picName || '').trim();
      const notes = String(body.notes || '').trim();
      const actionMode = String(body.actionMode || 'DRAFT').trim().toUpperCase() as 'DRAFT' | 'DISPATCH' | 'COMPLETE';
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (!fromWarehouseId || !toWarehouseId || !fromWarehouseName || !toWarehouseName) {
        res.status(400).json({ error: 'Gudang asal dan gudang tujuan wajib dipilih.' });
        return;
      }
      if (fromWarehouseId === toWarehouseId) {
        res.status(400).json({ error: 'Gudang asal dan gudang tujuan tidak boleh sama.' });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Minimal harus ada 1 item SKU untuk ditransfer.' });
        return;
      }

      const validated = await buildTransferItems(tenantId, businessId, fromWarehouseId, rawItems);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const store = readInventoryStore();
      const now = new Date().toISOString();
      const transferNo = String(body.transferNo || '').trim().toUpperCase() || genDocNo('TRF', store.transfers.length);
      const record: StockTransferRecord = {
        id: crypto.randomUUID(),
        tenantId,
        businessId,
        transferNo,
        transferDate,
        fromWarehouseId,
        fromWarehouseName,
        toWarehouseId,
        toWarehouseName,
        picName,
        notes,
        status: 'DRAFT',
        items: validated.items,
        totalQty: validated.items.reduce((s, i) => s + i.qty, 0),
        totalValue: validated.items.reduce((s, i) => s + i.subtotal, 0),
        createdBy: actor.name,
        createdAt: now,
        updatedAt: now,
      };

      store.transfers.unshift(record);
      writeInventoryStore(store);

      if (actionMode === 'DISPATCH') {
        const result = await dispatchTransfer(record, actor);
        if (!result.ok) {
          const rollback = readInventoryStore();
          rollback.transfers = rollback.transfers.filter((t) => t.id !== record.id);
          writeInventoryStore(rollback);
          res.status(400).json({ error: result.error });
          return;
        }
        res.status(201).json({
          transfer: result.updated,
          message: `Transfer ${result.updated.transferNo} berhasil dikirim (In-Transit).`,
        });
        return;
      }

      if (actionMode === 'COMPLETE') {
        const result = await completeTransfer(record, actor);
        if (!result.ok) {
          const rollback = readInventoryStore();
          rollback.transfers = rollback.transfers.filter((t) => t.id !== record.id);
          writeInventoryStore(rollback);
          res.status(400).json({ error: result.error });
          return;
        }
        res.status(201).json({
          transfer: result.updated,
          message: `Transfer ${result.updated.transferNo} berhasil diselesaikan antar gudang.`,
        });
        return;
      }

      res.status(201).json({
        transfer: record,
        message: `Draft transfer stok ${record.transferNo} berhasil disimpan.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal menyimpan transfer stok.',
      });
    }
  });

  router.put('/transfers/:id', async (req: Request, res: Response) => {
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

      const store = readInventoryStore();
      const idx = store.transfers.findIndex((t) => t.id === req.params.id && t.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen transfer tidak ditemukan.' });
        return;
      }
      const current = store.transfers[idx];
      if (current.status !== 'DRAFT') {
        res.status(400).json({ error: `Dokumen berstatus ${current.status} tidak dapat diubah.` });
        return;
      }

      const body = req.body || {};
      const fromWarehouseId = String(body.fromWarehouseId || current.fromWarehouseId).trim();
      const fromWarehouseName = String(body.fromWarehouseName || current.fromWarehouseName).trim();
      const toWarehouseId = String(body.toWarehouseId || current.toWarehouseId).trim();
      const toWarehouseName = String(body.toWarehouseName || current.toWarehouseName).trim();
      const transferDate = String(body.transferDate || current.transferDate).trim();
      const picName = body.picName !== undefined ? String(body.picName).trim() : current.picName;
      const notes = body.notes !== undefined ? String(body.notes).trim() : current.notes;
      const actionMode = String(body.actionMode || 'DRAFT').trim().toUpperCase() as 'DRAFT' | 'DISPATCH' | 'COMPLETE';
      const rawItems = Array.isArray(body.items) ? body.items : current.items;

      if (fromWarehouseId === toWarehouseId) {
        res.status(400).json({ error: 'Gudang asal dan gudang tujuan tidak boleh sama.' });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Minimal harus ada 1 item SKU.' });
        return;
      }

      const validated = await buildTransferItems(current.tenantId, current.businessId, fromWarehouseId, rawItems);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const updated: StockTransferRecord = {
        ...current,
        fromWarehouseId,
        fromWarehouseName,
        toWarehouseId,
        toWarehouseName,
        transferDate,
        picName,
        notes,
        items: validated.items,
        totalQty: validated.items.reduce((s, i) => s + i.qty, 0),
        totalValue: validated.items.reduce((s, i) => s + i.subtotal, 0),
        updatedAt: new Date().toISOString(),
      };
      store.transfers[idx] = updated;
      writeInventoryStore(store);

      if (actionMode === 'DISPATCH') {
        const result = await dispatchTransfer(updated, actor);
        if (!result.ok) {
          res.status(400).json({ error: result.error });
          return;
        }
        res.json({
          transfer: result.updated,
          message: `Transfer ${result.updated.transferNo} berhasil dikirim (In-Transit).`,
        });
        return;
      }

      if (actionMode === 'COMPLETE') {
        const result = await completeTransfer(updated, actor);
        if (!result.ok) {
          res.status(400).json({ error: result.error });
          return;
        }
        res.json({
          transfer: result.updated,
          message: `Transfer ${result.updated.transferNo} berhasil diselesaikan.`,
        });
        return;
      }

      res.json({
        transfer: updated,
        message: `Draft transfer ${updated.transferNo} berhasil diperbarui.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memperbarui transfer stok.',
      });
    }
  });

  router.post('/transfers/:id/dispatch', async (req: Request, res: Response) => {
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

      const store = readInventoryStore();
      const transfer = store.transfers.find((t) => t.id === req.params.id && t.tenantId === scope.tenantId);
      if (!transfer) {
        res.status(404).json({ error: 'Dokumen transfer tidak ditemukan.' });
        return;
      }
      if (transfer.status !== 'DRAFT') {
        res.status(400).json({ error: `Hanya dokumen DRAFT yang dapat dikirim.` });
        return;
      }

      const result = await dispatchTransfer(transfer, actor);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        transfer: result.updated,
        message: `Transfer ${result.updated.transferNo} dikirim ke ${result.updated.toWarehouseName}.`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengirim transfer.' });
    }
  });

  router.post('/transfers/:id/complete', async (req: Request, res: Response) => {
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

      const store = readInventoryStore();
      const transfer = store.transfers.find((t) => t.id === req.params.id && t.tenantId === scope.tenantId);
      if (!transfer) {
        res.status(404).json({ error: 'Dokumen transfer tidak ditemukan.' });
        return;
      }
      if (transfer.status !== 'DRAFT' && transfer.status !== 'IN_TRANSIT') {
        res.status(400).json({ error: `Dokumen berstatus ${transfer.status} tidak dapat diselesaikan.` });
        return;
      }

      const result = await completeTransfer(transfer, actor);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        transfer: result.updated,
        message: `Transfer ${result.updated.transferNo} selesai diterima di ${result.updated.toWarehouseName}.`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyelesaikan transfer.' });
    }
  });

  router.post('/transfers/:id/cancel', async (req: Request, res: Response) => {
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
      const store = readInventoryStore();
      const idx = store.transfers.findIndex((t) => t.id === req.params.id && t.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen transfer tidak ditemukan.' });
        return;
      }
      if (store.transfers[idx].status !== 'DRAFT') {
        res.status(400).json({ error: 'Hanya dokumen DRAFT yang dapat dibatalkan.' });
        return;
      }
      store.transfers[idx] = { ...store.transfers[idx], status: 'CANCELLED', updatedAt: new Date().toISOString() };
      writeInventoryStore(store);
      res.json({ transfer: store.transfers[idx], message: `Draft ${store.transfers[idx].transferNo} dibatalkan.` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membatalkan transfer.' });
    }
  });

  router.delete('/transfers/:id', async (req: Request, res: Response) => {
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
      const store = readInventoryStore();
      const idx = store.transfers.findIndex((t) => t.id === req.params.id && t.tenantId === scope.tenantId);
      if (idx < 0) {
        res.status(404).json({ error: 'Dokumen transfer tidak ditemukan.' });
        return;
      }
      if (store.transfers[idx].status === 'IN_TRANSIT' || store.transfers[idx].status === 'COMPLETED') {
        res.status(400).json({ error: 'Dokumen yang sudah dikirim atau selesai tidak dapat dihapus.' });
        return;
      }
      const removed = store.transfers[idx];
      store.transfers.splice(idx, 1);
      writeInventoryStore(store);
      res.json({ success: true, message: `Dokumen ${removed.transferNo} berhasil dihapus.` });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menghapus transfer.' });
    }
  });
}
