import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { getSupabaseAdminClient } from '../utils/supabaseClient';
import { getBaselineDefaultStock, getProductTotalStockMap } from '../utils/inventoryStockStore';

export interface CategoryRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  description: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface UnitRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  symbol: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface ProductItemRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string; // SKU
  name: string;
  category: string;
  unit: string;
  price: number;
  cost: number;
  productType: 'PHYSICAL' | 'SERVICE' | 'INVENTORY_INTERNAL';
  status: 'ACTIVE' | 'INACTIVE';
  description: string;
  imageUrl?: string;
  businessUnit: string;
  costCenterCode: string;
  revenueStreamCode: string;
  targetOmzet: number;
  stockQty?: number;
  createdAt: string;
  updatedAt: string;
}

const memoryCategories: CategoryRecord[] = [
  {
    id: 'cat-01',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'CAT-001',
    name: 'Elektronik & Perangkat',
    description: 'Peralatan elektronik, audio, dan lighting pesta',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'cat-02',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'CAT-002',
    name: 'Jasa Dekorasi & Tema',
    description: 'Layanan dekorasi venue, floral, dan tata panggung',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'cat-03',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'CAT-003',
    name: 'Konsumsi & Catering',
    description: 'Paket makanan prasmanan, kue, dan beverages',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const memoryUnits: UnitRecord[] = [
  {
    id: 'unt-01',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'UNT-001',
    symbol: 'PCS',
    name: 'Pieces (Buah)',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'unt-02',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'UNT-002',
    symbol: 'SET',
    name: 'Set / Paket',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'unt-03',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'UNT-003',
    symbol: 'PKG',
    name: 'Package (Paket Layanan)',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'unt-04',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'UNT-004',
    symbol: 'JAM',
    name: 'Jam Layanan (Hours)',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const memoryProducts: ProductItemRecord[] = [
  {
    id: 'prd-01',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'PRD-ELC-001',
    name: 'Sound System Wireless Portable 15"',
    category: 'Elektronik & Perangkat',
    unit: 'UNIT',
    price: 3500000,
    cost: 2800000,
    productType: 'PHYSICAL',
    status: 'ACTIVE',
    description: 'Speaker aktif portable dengan 2 mic wireless untuk acara indoor/outdoor',
    imageUrl: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=300&auto=format&fit=crop&q=60',
    businessUnit: 'Bisnis A (Divisi Event Utama)',
    costCenterCode: 'CC-EVT-01',
    revenueStreamCode: 'REV-EVT-01',
    targetOmzet: 35000000,
    stockQty: 25,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prd-02',
    tenantId: '11111111-1111-4111-8111-111111111111',
    businessId: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    code: 'PRD-SRV-001',
    name: 'Jasa Dekorasi Pelaminan Eksklusif',
    category: 'Jasa Dekorasi & Tema',
    unit: 'PKG',
    price: 15000000,
    cost: 10000000,
    productType: 'SERVICE',
    status: 'ACTIVE',
    description: 'Layanan dekorasi lengkap pelaminan modern minimalis dengan bunga segar',
    imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?w=300&auto=format&fit=crop&q=60',
    businessUnit: 'Bisnis B (Divisi Dekorasi & Tema)',
    costCenterCode: 'CC-DEK-01',
    revenueStreamCode: 'REV-DEK-01',
    targetOmzet: 75000000,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function normalizeProductType(value: unknown): 'PHYSICAL' | 'SERVICE' | 'INVENTORY_INTERNAL' {
  if (value === 'SERVICE') return 'SERVICE';
  if (value === 'INVENTORY_INTERNAL') return 'INVENTORY_INTERNAL';
  return 'PHYSICAL';
}

function attachLiveStock(
  items: ProductItemRecord[],
  tenantId: string,
  businessId: string
): ProductItemRecord[] {
  const stockMap = getProductTotalStockMap(tenantId, businessId);
  return items.map((item) => {
    if (item.productType === 'SERVICE') return { ...item, stockQty: 0 };
    const skuKey = item.code.trim().toUpperCase();
    const liveQty = stockMap.has(skuKey)
      ? Number(stockMap.get(skuKey) || 0)
      : typeof item.stockQty === 'number'
      ? item.stockQty
      : getBaselineDefaultStock(item.code, item.productType);
    return { ...item, stockQty: liveQty };
  });
}

export async function listProductsForScope(
  tenantId: string,
  businessId: string
): Promise<ProductItemRecord[]> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    let query = supabase.from('product_items').select('*');
    if (tenantId) query = query.eq('tenant_id', tenantId);
    if (businessId) query = query.eq('business_id', businessId);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (!error && data && data.length > 0) {
      const mapped: ProductItemRecord[] = data.map((row: any) => ({
        id: String(row.id),
        tenantId: String(row.tenant_id),
        businessId: String(row.business_id),
        code: String(row.code),
        name: String(row.name),
        category: String(row.category || 'Umum'),
        unit: String(row.unit || 'PCS'),
        price: Number(row.price) || 0,
        cost: Number(row.cost) || 0,
        productType: normalizeProductType(row.product_type),
        status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        description: String(row.description || ''),
        imageUrl: row.image_url ? String(row.image_url) : undefined,
        businessUnit: String(row.business_unit || 'Bisnis A'),
        costCenterCode: String(row.cost_center_code || 'CC-01'),
        revenueStreamCode: String(row.revenue_stream_code || 'REV-01'),
        targetOmzet: Number(row.target_omzet) || 0,
        createdAt: String(row.created_at || new Date().toISOString()),
        updatedAt: String(row.updated_at || new Date().toISOString()),
      }));
      return attachLiveStock(mapped, tenantId, businessId);
    }
  }

  let list = memoryProducts;
  if (tenantId) list = list.filter((p) => p.tenantId === tenantId);
  if (businessId) list = list.filter((p) => p.businessId === businessId);
  return attachLiveStock(list, tenantId, businessId);
}

export function createProductsRouter(): Router {
  const router = Router();

  // Categories API
  router.get('/categories', async (req: Request, res: Response) => {
    const tenantId = String(req.query.tenantId || '').trim();
    const businessId = String(req.query.businessId || '').trim();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      let query = supabase.from('product_categories').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      if (businessId) query = query.eq('business_id', businessId);
      const { data, error } = await query.order('created_at', { ascending: false });
      if (!error && data) {
        if (data.length === 0 && memoryCategories.length > 0) {
          for (const cat of memoryCategories) {
            await supabase.from('product_categories').upsert({
              id: cat.id,
              tenant_id: cat.tenantId,
              business_id: cat.businessId,
              code: cat.code,
              name: cat.name,
              description: cat.description,
              status: cat.status,
              created_at: cat.createdAt,
              updated_at: cat.updatedAt,
            });
          }
          const { data: seededData } = await supabase
            .from('product_categories')
            .select('*')
            .order('created_at', { ascending: false });
          if (seededData) {
            const list: CategoryRecord[] = seededData.map((row: any) => ({
              id: String(row.id),
              tenantId: String(row.tenant_id),
              businessId: String(row.business_id),
              code: String(row.code),
              name: String(row.name),
              description: String(row.description || ''),
              status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
              createdAt: String(row.created_at || new Date().toISOString()),
              updatedAt: String(row.updated_at || new Date().toISOString()),
            }));
            res.json({ categories: list, storage: 'SUPABASE' });
            return;
          }
        }
        const list: CategoryRecord[] = data.map((row: any) => ({
          id: String(row.id),
          tenantId: String(row.tenant_id),
          businessId: String(row.business_id),
          code: String(row.code),
          name: String(row.name),
          description: String(row.description || ''),
          status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          createdAt: String(row.created_at || new Date().toISOString()),
          updatedAt: String(row.updated_at || new Date().toISOString()),
        }));
        res.json({ categories: list, storage: 'SUPABASE' });
        return;
      }
    }

    let list = memoryCategories;
    if (tenantId) list = list.filter((c) => c.tenantId === tenantId);
    if (businessId) list = list.filter((c) => c.businessId === businessId);
    res.json({ categories: list, storage: 'LOCAL_FALLBACK' });
  });

  router.post('/categories', async (req: Request, res: Response) => {
    const { tenantId, businessId, code, name, description, status } = req.body || {};
    if (!name || !code) {
      res.status(400).json({ error: 'Kode dan Nama Kategori wajib diisi.' });
      return;
    }

    const newId = `cat-${crypto.randomUUID()}`;
    const tId = tenantId || '11111111-1111-4111-8111-111111111111';
    const bId = businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f';
    const now = new Date().toISOString();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('product_categories')
        .insert({
          id: newId,
          tenant_id: tId,
          business_id: bId,
          code: code.trim(),
          name: name.trim(),
          description: description || '',
          status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();

      if (!error && data) {
        res.status(201).json({
          category: {
            id: String(data.id),
            tenantId: String(data.tenant_id),
            businessId: String(data.business_id),
            code: String(data.code),
            name: String(data.name),
            description: String(data.description || ''),
            status: data.status,
            createdAt: String(data.created_at),
            updatedAt: String(data.updated_at),
          },
        });
        return;
      }
    }

    const newRecord: CategoryRecord = {
      id: newId,
      tenantId: tId,
      businessId: bId,
      code: code.trim(),
      name: name.trim(),
      description: description || '',
      status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };
    memoryCategories.unshift(newRecord);
    res.status(201).json({ category: newRecord });
  });

  router.put('/categories/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const { code, name, description, status } = req.body || {};
    const now = new Date().toISOString();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      const updatePayload: any = { updated_at: now };
      if (code) updatePayload.code = code.trim();
      if (name) updatePayload.name = name.trim();
      if (description !== undefined) updatePayload.description = description;
      if (status) updatePayload.status = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

      const { data, error } = await supabase
        .from('product_categories')
        .update(updatePayload)
        .eq('id', id)
        .select('*')
        .single();

      if (!error && data) {
        res.json({
          category: {
            id: String(data.id),
            tenantId: String(data.tenant_id),
            businessId: String(data.business_id),
            code: String(data.code),
            name: String(data.name),
            description: String(data.description || ''),
            status: data.status,
            createdAt: String(data.created_at),
            updatedAt: String(data.updated_at),
          },
        });
        return;
      }
    }

    const idx = memoryCategories.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }

    const updated: CategoryRecord = {
      ...memoryCategories[idx],
      code: code ? code.trim() : memoryCategories[idx].code,
      name: name ? name.trim() : memoryCategories[idx].name,
      description: description !== undefined ? description : memoryCategories[idx].description,
      status: status ? (status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE') : memoryCategories[idx].status,
      updatedAt: now,
    };

    memoryCategories[idx] = updated;
    res.json({ category: updated });
  });

  router.delete('/categories/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const supabase = getSupabaseAdminClient();
    if (supabase) {
      await supabase.from('product_categories').delete().eq('id', id);
    }

    const idx = memoryCategories.findIndex((c) => c.id === id);
    if (idx !== -1) {
      memoryCategories.splice(idx, 1);
    }
    res.json({ success: true });
  });

  // Units API
  router.get('/units', async (req: Request, res: Response) => {
    const tenantId = String(req.query.tenantId || '').trim();
    const businessId = String(req.query.businessId || '').trim();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      let query = supabase.from('product_units').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      if (businessId) query = query.eq('business_id', businessId);
      const { data, error } = await query.order('created_at', { ascending: false });
      if (!error && data) {
        if (data.length === 0 && memoryUnits.length > 0) {
          for (const u of memoryUnits) {
            await supabase.from('product_units').upsert({
              id: u.id,
              tenant_id: u.tenantId,
              business_id: u.businessId,
              code: u.code,
              symbol: u.symbol,
              name: u.name,
              status: u.status,
              created_at: u.createdAt,
              updated_at: u.updatedAt,
            });
          }
          const { data: seededData } = await supabase
            .from('product_units')
            .select('*')
            .order('created_at', { ascending: false });
          if (seededData) {
            const list: UnitRecord[] = seededData.map((row: any) => ({
              id: String(row.id),
              tenantId: String(row.tenant_id),
              businessId: String(row.business_id),
              code: String(row.code),
              symbol: String(row.symbol),
              name: String(row.name),
              status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
              createdAt: String(row.created_at || new Date().toISOString()),
              updatedAt: String(row.updated_at || new Date().toISOString()),
            }));
            res.json({ units: list, storage: 'SUPABASE' });
            return;
          }
        }
        const list: UnitRecord[] = data.map((row: any) => ({
          id: String(row.id),
          tenantId: String(row.tenant_id),
          businessId: String(row.business_id),
          code: String(row.code),
          symbol: String(row.symbol),
          name: String(row.name),
          status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          createdAt: String(row.created_at || new Date().toISOString()),
          updatedAt: String(row.updated_at || new Date().toISOString()),
        }));
        res.json({ units: list, storage: 'SUPABASE' });
        return;
      }
    }

    let list = memoryUnits;
    if (tenantId) list = list.filter((u) => u.tenantId === tenantId);
    if (businessId) list = list.filter((u) => u.businessId === businessId);
    res.json({ units: list, storage: 'LOCAL_FALLBACK' });
  });

  router.post('/units', async (req: Request, res: Response) => {
    const { tenantId, businessId, code, symbol, name, status } = req.body || {};
    if (!symbol || !name || !code) {
      res.status(400).json({ error: 'Kode, Simbol, dan Nama Satuan wajib diisi.' });
      return;
    }

    const newId = `unt-${crypto.randomUUID()}`;
    const tId = tenantId || '11111111-1111-4111-8111-111111111111';
    const bId = businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f';
    const now = new Date().toISOString();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('product_units')
        .insert({
          id: newId,
          tenant_id: tId,
          business_id: bId,
          code: code.trim(),
          symbol: symbol.trim().toUpperCase(),
          name: name.trim(),
          status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();

      if (!error && data) {
        res.status(201).json({
          unit: {
            id: String(data.id),
            tenantId: String(data.tenant_id),
            businessId: String(data.business_id),
            code: String(data.code),
            symbol: String(data.symbol),
            name: String(data.name),
            status: data.status,
            createdAt: String(data.created_at),
            updatedAt: String(data.updated_at),
          },
        });
        return;
      }
    }

    const newRecord: UnitRecord = {
      id: newId,
      tenantId: tId,
      businessId: bId,
      code: code.trim(),
      symbol: symbol.trim().toUpperCase(),
      name: name.trim(),
      status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };
    memoryUnits.unshift(newRecord);
    res.status(201).json({ unit: newRecord });
  });

  router.put('/units/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const { code, symbol, name, status } = req.body || {};
    const now = new Date().toISOString();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      const updatePayload: any = { updated_at: now };
      if (code) updatePayload.code = code.trim();
      if (symbol) updatePayload.symbol = symbol.trim().toUpperCase();
      if (name) updatePayload.name = name.trim();
      if (status) updatePayload.status = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

      const { data, error } = await supabase
        .from('product_units')
        .update(updatePayload)
        .eq('id', id)
        .select('*')
        .single();

      if (!error && data) {
        res.json({
          unit: {
            id: String(data.id),
            tenantId: String(data.tenant_id),
            businessId: String(data.business_id),
            code: String(data.code),
            symbol: String(data.symbol),
            name: String(data.name),
            status: data.status,
            createdAt: String(data.created_at),
            updatedAt: String(data.updated_at),
          },
        });
        return;
      }
    }

    const idx = memoryUnits.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Satuan tidak ditemukan.' });
      return;
    }

    const updated: UnitRecord = {
      ...memoryUnits[idx],
      code: code ? code.trim() : memoryUnits[idx].code,
      symbol: symbol ? symbol.trim().toUpperCase() : memoryUnits[idx].symbol,
      name: name ? name.trim() : memoryUnits[idx].name,
      status: status ? (status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE') : memoryUnits[idx].status,
      updatedAt: now,
    };

    memoryUnits[idx] = updated;
    res.json({ unit: updated });
  });

  router.delete('/units/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const supabase = getSupabaseAdminClient();
    if (supabase) {
      await supabase.from('product_units').delete().eq('id', id);
    }

    const idx = memoryUnits.findIndex((u) => u.id === id);
    if (idx !== -1) {
      memoryUnits.splice(idx, 1);
    }
    res.json({ success: true });
  });

  // Products Items API
  router.get('/items', async (req: Request, res: Response) => {
    const tenantId = String(req.query.tenantId || '').trim();
    const businessId = String(req.query.businessId || '').trim();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      let query = supabase.from('product_items').select('*');
      if (tenantId) query = query.eq('tenant_id', tenantId);
      if (businessId) query = query.eq('business_id', businessId);
      const { data, error } = await query.order('created_at', { ascending: false });
      if (!error && data) {
        if (data.length === 0 && memoryProducts.length > 0) {
          for (const p of memoryProducts) {
            await supabase.from('product_items').upsert({
              id: p.id,
              tenant_id: p.tenantId,
              business_id: p.businessId,
              code: p.code,
              name: p.name,
              category: p.category,
              unit: p.unit,
              price: p.price,
              cost: p.cost,
              product_type: p.productType,
              status: p.status,
              description: p.description,
              image_url: p.imageUrl || null,
              business_unit: p.businessUnit,
              cost_center_code: p.costCenterCode,
              revenue_stream_code: p.revenueStreamCode,
              target_omzet: p.targetOmzet,
              created_at: p.createdAt,
              updated_at: p.updatedAt,
            });
          }
          const { data: seededData } = await supabase
            .from('product_items')
            .select('*')
            .order('created_at', { ascending: false });
          if (seededData) {
            const list: ProductItemRecord[] = seededData.map((row: any) => ({
              id: String(row.id),
              tenantId: String(row.tenant_id),
              businessId: String(row.business_id),
              code: String(row.code),
              name: String(row.name),
              category: String(row.category || 'Umum'),
              unit: String(row.unit || 'PCS'),
              price: Number(row.price) || 0,
              cost: Number(row.cost) || 0,
              productType: normalizeProductType(row.product_type),
              status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
              description: String(row.description || ''),
              imageUrl: row.image_url ? String(row.image_url) : undefined,
              businessUnit: String(row.business_unit || 'Bisnis A'),
              costCenterCode: String(row.cost_center_code || 'CC-01'),
              revenueStreamCode: String(row.revenue_stream_code || 'REV-01'),
              targetOmzet: Number(row.target_omzet) || 0,
              createdAt: String(row.created_at || new Date().toISOString()),
              updatedAt: String(row.updated_at || new Date().toISOString()),
            }));
            res.json({ products: attachLiveStock(list, tenantId, businessId), storage: 'SUPABASE' });
            return;
          }
        }
        const list: ProductItemRecord[] = data.map((row: any) => ({
          id: String(row.id),
          tenantId: String(row.tenant_id),
          businessId: String(row.business_id),
          code: String(row.code),
          name: String(row.name),
          category: String(row.category || 'Umum'),
          unit: String(row.unit || 'PCS'),
          price: Number(row.price) || 0,
          cost: Number(row.cost) || 0,
          productType: normalizeProductType(row.product_type),
          status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          description: String(row.description || ''),
          imageUrl: row.image_url ? String(row.image_url) : undefined,
          businessUnit: String(row.business_unit || 'Bisnis A'),
          costCenterCode: String(row.cost_center_code || 'CC-01'),
          revenueStreamCode: String(row.revenue_stream_code || 'REV-01'),
          targetOmzet: Number(row.target_omzet) || 0,
          createdAt: String(row.created_at || new Date().toISOString()),
          updatedAt: String(row.updated_at || new Date().toISOString()),
        }));
        res.json({ products: attachLiveStock(list, tenantId, businessId), storage: 'SUPABASE' });
        return;
      }
    }

    let list = memoryProducts;
    if (tenantId) list = list.filter((p) => p.tenantId === tenantId);
    if (businessId) list = list.filter((p) => p.businessId === businessId);
    res.json({ products: attachLiveStock(list, tenantId, businessId), storage: 'LOCAL_FALLBACK' });
  });

  router.post('/items', async (req: Request, res: Response) => {
    const {
      tenantId,
      businessId,
      code,
      name,
      category,
      unit,
      price,
      cost,
      productType,
      status,
      description,
      imageUrl,
      businessUnit,
      costCenterCode,
      revenueStreamCode,
      targetOmzet,
    } = req.body || {};

    if (!name || !code) {
      res.status(400).json({ error: 'SKU/Kode dan Nama Produk wajib diisi.' });
      return;
    }

    const newId = `prd-${crypto.randomUUID()}`;
    const tId = tenantId || '11111111-1111-4111-8111-111111111111';
    const bId = businessId || '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f';
    const pType = normalizeProductType(productType);
    const pPrice = pType === 'INVENTORY_INTERNAL' ? 0 : Number(price) || 0;
    const now = new Date().toISOString();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('product_items')
        .insert({
          id: newId,
          tenant_id: tId,
          business_id: bId,
          code: code.trim(),
          name: name.trim(),
          category: category || 'Umum',
          unit: unit || 'PCS',
          price: pPrice,
          cost: Number(cost) || 0,
          product_type: pType,
          status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          description: description || '',
          image_url: imageUrl ? imageUrl.trim() : null,
          business_unit: businessUnit ? businessUnit.trim() : 'Bisnis A',
          cost_center_code: costCenterCode ? costCenterCode.trim() : 'CC-01',
          revenue_stream_code: revenueStreamCode ? revenueStreamCode.trim() : 'REV-01',
          target_omzet: Number(targetOmzet) || pPrice * 10,
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();

      if (!error && data) {
        res.status(201).json({
          product: {
            id: String(data.id),
            tenantId: String(data.tenant_id),
            businessId: String(data.business_id),
            code: String(data.code),
            name: String(data.name),
            category: String(data.category),
            unit: String(data.unit),
            price: Number(data.price),
            cost: Number(data.cost),
            productType: normalizeProductType(data.product_type),
            status: data.status,
            description: String(data.description || ''),
            imageUrl: data.image_url ? String(data.image_url) : undefined,
            businessUnit: String(data.business_unit),
            costCenterCode: String(data.cost_center_code),
            revenueStreamCode: String(data.revenue_stream_code),
            targetOmzet: Number(data.target_omzet),
            createdAt: String(data.created_at),
            updatedAt: String(data.updated_at),
          },
        });
        return;
      }
    }

    const newRecord: ProductItemRecord = {
      id: newId,
      tenantId: tId,
      businessId: bId,
      code: code.trim(),
      name: name.trim(),
      category: category || 'Umum',
      unit: unit || 'PCS',
      price: pPrice,
      cost: Number(cost) || 0,
      productType: pType,
      status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      description: description || '',
      imageUrl: imageUrl ? imageUrl.trim() : undefined,
      businessUnit: businessUnit ? businessUnit.trim() : 'Bisnis A',
      costCenterCode: costCenterCode ? costCenterCode.trim() : 'CC-01',
      revenueStreamCode: revenueStreamCode ? revenueStreamCode.trim() : 'REV-01',
      targetOmzet: Number(targetOmzet) || pPrice * 10,
      createdAt: now,
      updatedAt: now,
    };

    memoryProducts.unshift(newRecord);
    res.status(201).json({ product: newRecord });
  });

  router.put('/items/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const {
      code,
      name,
      category,
      unit,
      price,
      cost,
      productType,
      status,
      description,
      imageUrl,
      businessUnit,
      costCenterCode,
      revenueStreamCode,
      targetOmzet,
    } = req.body || {};
    const now = new Date().toISOString();

    const supabase = getSupabaseAdminClient();
    if (supabase) {
      const updatePayload: any = { updated_at: now };
      if (code) updatePayload.code = code.trim();
      if (name) updatePayload.name = name.trim();
      if (category !== undefined) updatePayload.category = category;
      if (unit !== undefined) updatePayload.unit = unit;
      if (price !== undefined) updatePayload.price = Number(price) || 0;
      if (cost !== undefined) updatePayload.cost = Number(cost) || 0;
      const normalizedType = productType ? normalizeProductType(productType) : undefined;
      if (normalizedType) updatePayload.product_type = normalizedType;
      if (normalizedType === 'INVENTORY_INTERNAL') {
        updatePayload.price = 0;
        updatePayload.target_omzet = 0;
      }
      if (status) updatePayload.status = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
      if (description !== undefined) updatePayload.description = description;
      if (imageUrl !== undefined) updatePayload.image_url = imageUrl ? imageUrl.trim() : null;
      if (businessUnit !== undefined) updatePayload.business_unit = businessUnit.trim();
      if (costCenterCode !== undefined) updatePayload.cost_center_code = costCenterCode.trim();
      if (revenueStreamCode !== undefined) updatePayload.revenue_stream_code = revenueStreamCode.trim();
      if (targetOmzet !== undefined && normalizedType !== 'INVENTORY_INTERNAL') {
        updatePayload.target_omzet = Number(targetOmzet) || 0;
      }

      const { data, error } = await supabase
        .from('product_items')
        .update(updatePayload)
        .eq('id', id)
        .select('*')
        .single();

      if (!error && data) {
        res.json({
          product: {
            id: String(data.id),
            tenantId: String(data.tenant_id),
            businessId: String(data.business_id),
            code: String(data.code),
            name: String(data.name),
            category: String(data.category),
            unit: String(data.unit),
            price: Number(data.price),
            cost: Number(data.cost),
            productType: normalizeProductType(data.product_type),
            status: data.status,
            description: String(data.description || ''),
            imageUrl: data.image_url ? String(data.image_url) : undefined,
            businessUnit: String(data.business_unit),
            costCenterCode: String(data.cost_center_code),
            revenueStreamCode: String(data.revenue_stream_code),
            targetOmzet: Number(data.target_omzet),
            createdAt: String(data.created_at),
            updatedAt: String(data.updated_at),
          },
        });
        return;
      }
    }

    const idx = memoryProducts.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }

    const nextType = productType ? normalizeProductType(productType) : memoryProducts[idx].productType;
    const isInternal = nextType === 'INVENTORY_INTERNAL';
    const updated: ProductItemRecord = {
      ...memoryProducts[idx],
      code: code ? code.trim() : memoryProducts[idx].code,
      name: name ? name.trim() : memoryProducts[idx].name,
      category: category !== undefined ? category : memoryProducts[idx].category,
      unit: unit !== undefined ? unit : memoryProducts[idx].unit,
      price: isInternal ? 0 : price !== undefined ? Number(price) || 0 : memoryProducts[idx].price,
      cost: cost !== undefined ? Number(cost) || 0 : memoryProducts[idx].cost,
      productType: nextType,
      status: status ? (status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE') : memoryProducts[idx].status,
      description: description !== undefined ? description : memoryProducts[idx].description,
      imageUrl: imageUrl !== undefined ? (imageUrl ? imageUrl.trim() : undefined) : memoryProducts[idx].imageUrl,
      businessUnit: businessUnit !== undefined ? businessUnit.trim() : memoryProducts[idx].businessUnit,
      costCenterCode: costCenterCode !== undefined ? costCenterCode.trim() : memoryProducts[idx].costCenterCode,
      revenueStreamCode: revenueStreamCode !== undefined ? revenueStreamCode.trim() : memoryProducts[idx].revenueStreamCode,
      targetOmzet: isInternal ? 0 : targetOmzet !== undefined ? Number(targetOmzet) || 0 : memoryProducts[idx].targetOmzet,
      updatedAt: now,
    };

    memoryProducts[idx] = updated;
    res.json({ product: updated });
  });

  router.delete('/items/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const supabase = getSupabaseAdminClient();
    if (supabase) {
      await supabase.from('product_items').delete().eq('id', id);
    }

    const idx = memoryProducts.findIndex((p) => p.id === id);
    if (idx !== -1) {
      memoryProducts.splice(idx, 1);
    }
    res.json({ success: true });
  });

  return router;
}
