import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  BlockGrid,
  Button,
  CodeBadge,
  ConfirmDialog,
  DataTable,
  DetailGrid,
  DetailItem,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import type { ProductItemRecord } from '../../../server/routes/products';
import type {
  StockAdjustmentReason,
  StockAdjustmentRecord,
  StockAdjustmentStatus,
  StockAdjustmentType,
} from '../../../server/utils/inventoryStockStore';

import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';

interface StockAdjustmentPanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
}

interface WarehouseOption {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  status: 'ACTIVE' | 'INACTIVE';
}

interface DraftLineItem {
  key: string;
  productId: string;
  sku: string;
  productName: string;
  productType: 'PHYSICAL' | 'SERVICE' | 'INVENTORY_INTERNAL';
  unit: string;
  systemQty: number;
  inputQty: number;
  unitCost: number;
  itemNotes: string;
}

const TYPE_LABEL: Record<StockAdjustmentType, string> = {
  INCREASE: 'Penambahan (+)',
  DECREASE: 'Pengurangan (-)',
  SET: 'Set Stok Fisik (=)',
};

const REASON_LABEL: Record<StockAdjustmentReason, string> = {
  SELISIH_OPNAME: 'Selisih Stok Opname',
  RUSAK_EXPIRED: 'Barang Rusak / Kedaluwarsa',
  HILANG_SUSUT: 'Barang Hilang / Susut',
  PEMAKAIAN_INTERNAL: 'Pemakaian Internal Operasional',
  TEMUAN_LEBIH: 'Temuan Stok Lebih',
  SALDO_AWAL: 'Koreksi Saldo Awal',
  LAINNYA: 'Penyesuaian Lainnya',
};

const formatRp = (val: number): string => {
  const abs = Math.abs(Math.round(val));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  if (val < 0) return `-Rp ${formatted}`;
  if (val > 0) return `+Rp ${formatted}`;
  return 'Rp 0';
};

const createEmptyLine = (): DraftLineItem => ({
  key: Math.random().toString(36).slice(2),
  productId: '',
  sku: '',
  productName: '',
  productType: 'PHYSICAL',
  unit: 'PCS',
  systemQty: 0,
  inputQty: 1,
  unitCost: 0,
  itemNotes: '',
});

export function StockAdjustmentPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
}: StockAdjustmentPanelProps) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'inv-penyesuaian'
  );
  const [adjustments, setAdjustments] = useState<StockAdjustmentRecord[]>([]);
  const [products, setProducts] = useState<ProductItemRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockAdjustmentStatus>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | StockAdjustmentType>('ALL');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [adjustmentDate, setAdjustmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [warehouseId, setWarehouseId] = useState('');
  const [adjustmentType, setAdjustmentType] = useState<StockAdjustmentType>('INCREASE');
  const [reasonCategory, setReasonCategory] = useState<StockAdjustmentReason>('SELISIH_OPNAME');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLineItem[]>([createEmptyLine()]);

  // Detail Modal
  const [detailTarget, setDetailTarget] = useState<StockAdjustmentRecord | null>(null);

  // Confirm Dialogs
  const [confirmPostFormOpen, setConfirmPostFormOpen] = useState(false);
  const [postTarget, setPostTarget] = useState<StockAdjustmentRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<StockAdjustmentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StockAdjustmentRecord | null>(null);

  const stockableProducts = useMemo(
    () => products.filter((p) => p.productType !== 'SERVICE' && p.status === 'ACTIVE'),
    [products]
  );

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [adjRes, prodRes, whRes] = await Promise.all([
        fetch(`/api/inventory/adjustments?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/products/items?tenantId=${tenantId}&businessId=${businessId}`),
        fetch('/api/warehouses'),
      ]);

      if (adjRes.ok) {
        const adjData = await adjRes.json();
        setAdjustments(adjData.adjustments || []);
      }
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        setProducts(prodData.products || []);
      }
      if (whRes.ok) {
        const whData = await whRes.json();
        const whList: WarehouseOption[] = (whData?.data?.warehouses || []).filter(
          (w: WarehouseOption) => w.status === 'ACTIVE'
        );
        setWarehouses(whList);
      }
    } catch {
      setToast({ message: 'Gagal memuat data penyesuaian stok.', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const fetchWarehouseSkuStock = async (whId: string, sku: string, productType: string): Promise<number> => {
    if (!whId || !sku) return 0;
    try {
      const res = await fetch(
        `/api/inventory/stock-check?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}&warehouseId=${encodeURIComponent(whId)}&sku=${encodeURIComponent(sku)}&productType=${encodeURIComponent(productType)}`
      );
      if (res.ok) {
        const data = await res.json();
        return Number(data.stockQty) || 0;
      }
    } catch {
      // fallback
    }
    return 0;
  };

  const refreshLineStocksForWarehouse = async (whId: string, currentLines: DraftLineItem[]) => {
    if (!whId) return;
    const updated = await Promise.all(
      currentLines.map(async (line) => {
        if (!line.sku) return line;
        const sysQty = await fetchWarehouseSkuStock(whId, line.sku, line.productType);
        return {
          ...line,
          systemQty: sysQty,
          inputQty: adjustmentType === 'SET' ? sysQty : line.inputQty,
        };
      })
    );
    setLines(updated);
  };

  const openCreateModal = () => {
    const defaultWh = warehouses[0]?.id || 'w1000001-1111-4111-8111-111111111001';
    setEditingId(null);
    setFormError('');
    setAdjustmentDate(new Date().toISOString().slice(0, 10));
    setWarehouseId(defaultWh);
    setAdjustmentType('INCREASE');
    setReasonCategory('SELISIH_OPNAME');
    setNotes('');
    setLines([createEmptyLine()]);
    setFormOpen(true);
  };

  const openEditModal = (adj: StockAdjustmentRecord) => {
    setEditingId(adj.id);
    setFormError('');
    setAdjustmentDate(adj.adjustmentDate);
    setWarehouseId(adj.warehouseId);
    setAdjustmentType(adj.adjustmentType);
    setReasonCategory(adj.reasonCategory);
    setNotes(adj.notes || '');
    setLines(
      adj.items.map((it) => ({
        key: it.id || Math.random().toString(36).slice(2),
        productId: it.productId,
        sku: it.sku,
        productName: it.productName,
        productType: it.productType,
        unit: it.unit,
        systemQty: it.systemQty,
        inputQty: adj.adjustmentType === 'SET' ? it.actualQty : Math.abs(it.deltaQty),
        unitCost: it.unitCost,
        itemNotes: it.itemNotes || '',
      }))
    );
    setFormOpen(true);
  };

  const handleSelectLineProduct = async (lineKey: string, productId: string) => {
    const prod = stockableProducts.find((p) => p.id === productId);
    if (!prod) {
      setLines((prev) =>
        prev.map((l) => (l.key === lineKey ? { ...createEmptyLine(), key: lineKey } : l))
      );
      return;
    }

    const sysQty = await fetchWarehouseSkuStock(warehouseId, prod.code, prod.productType);
    setLines((prev) =>
      prev.map((l) =>
        l.key === lineKey
          ? {
              ...l,
              productId: prod.id,
              sku: prod.code,
              productName: prod.name,
              productType: prod.productType,
              unit: prod.unit || 'PCS',
              systemQty: sysQty,
              inputQty: adjustmentType === 'SET' ? sysQty : l.inputQty || 1,
              unitCost: Number(prod.cost) || 0,
            }
          : l
      )
    );
    if (formError) setFormError('');
  };

  const computeLinePreview = (line: DraftLineItem) => {
    if (adjustmentType === 'INCREASE') {
      const delta = Math.abs(Number(line.inputQty) || 0);
      const actual = line.systemQty + delta;
      return { delta, actual, valueImpact: delta * line.unitCost };
    }
    if (adjustmentType === 'DECREASE') {
      const delta = -Math.abs(Number(line.inputQty) || 0);
      const actual = line.systemQty + delta;
      return { delta, actual, valueImpact: delta * line.unitCost };
    }
    const actual = Math.max(0, Number(line.inputQty) || 0);
    const delta = actual - line.systemQty;
    return { delta, actual, valueImpact: delta * line.unitCost };
  };

  const validateForm = (): string | null => {
    if (!warehouseId) return 'Gudang wajib dipilih.';
    if (!adjustmentDate) return 'Tanggal penyesuaian wajib diisi.';
    const validLines = lines.filter((l) => l.productId);
    if (validLines.length === 0) return 'Pilih minimal 1 produk/SKU untuk disesuaikan.';

    const seen = new Set<string>();
    for (let i = 0; i < validLines.length; i++) {
      const l = validLines[i];
      if (seen.has(l.productId)) {
        return `SKU ${l.sku} dipilih lebih dari sekali dalam satu dokumen.`;
      }
      seen.add(l.productId);
      const preview = computeLinePreview(l);
      if (preview.delta === 0) {
        return `Baris ${l.sku}: selisih penyesuaian tidak boleh 0.`;
      }
      if (preview.actual < 0) {
        return `Baris ${l.sku}: stok akhir tidak boleh minus (${preview.actual}).`;
      }
    }
    return null;
  };

  const submitAdjustment = async (postImmediately: boolean) => {
    const errMsg = validateForm();
    if (errMsg) {
      setFormError(errMsg);
      setConfirmPostFormOpen(false);
      return;
    }

    const whObj = warehouses.find((w) => w.id === warehouseId);
    const warehouseName = whObj?.warehouseName || 'Gudang Utama Logistik & Dekorasi Jakarta';
    const validLines = lines.filter((l) => l.productId);

    setSubmitting(true);
    try {
      const url = editingId
        ? `/api/inventory/adjustments/${editingId}`
        : '/api/inventory/adjustments';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          businessId,
          adjustmentDate,
          warehouseId,
          warehouseName,
          adjustmentType,
          reasonCategory,
          notes,
          postImmediately,
          items: validLines.map((l) => {
            const preview = computeLinePreview(l);
            return {
              productId: l.productId,
              sku: l.sku,
              inputQty: l.inputQty,
              actualQty: preview.actual,
              deltaQty: preview.delta,
              unitCost: l.unitCost,
              itemNotes: l.itemNotes,
            };
          }),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Gagal menyimpan penyesuaian stok.');
        setConfirmPostFormOpen(false);
        return;
      }

      setConfirmPostFormOpen(false);
      setFormOpen(false);
      setToast({
        message:
          data.message ||
          (postImmediately
            ? 'Penyesuaian stok berhasil disimpan & diposting.'
            : 'Draft penyesuaian stok berhasil disimpan.'),
        tone: 'success',
      });
      await fetchAll();
    } catch {
      setFormError('Gagal terhubung ke server.');
      setConfirmPostFormOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPostRow = async () => {
    if (!postTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/adjustments/${postTarget.id}/post`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ message: data.error || 'Gagal memposting penyesuaian stok.', tone: 'error' });
      } else {
        setToast({ message: data.message || 'Penyesuaian stok berhasil diposting.', tone: 'success' });
        if (detailTarget?.id === postTarget.id) {
          setDetailTarget(data.adjustment || null);
        }
        await fetchAll();
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server.', tone: 'error' });
    } finally {
      setSubmitting(false);
      setPostTarget(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/adjustments/${cancelTarget.id}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ message: data.error || 'Gagal membatalkan dokumen.', tone: 'error' });
      } else {
        setToast({ message: data.message || 'Dokumen berhasil dibatalkan.', tone: 'success' });
        await fetchAll();
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server.', tone: 'error' });
    } finally {
      setSubmitting(false);
      setCancelTarget(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/adjustments/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ message: data.error || 'Gagal menghapus dokumen.', tone: 'error' });
      } else {
        setToast({ message: data.message || 'Dokumen berhasil dihapus.', tone: 'success' });
        await fetchAll();
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server.', tone: 'error' });
    } finally {
      setSubmitting(false);
      setDeleteTarget(null);
    }
  };

  const filtered = useMemo(() => {
    return adjustments.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && a.adjustmentType !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const itemMatch = a.items.some(
          (it) => it.sku.toLowerCase().includes(q) || it.productName.toLowerCase().includes(q)
        );
        return (
          a.adjustmentNo.toLowerCase().includes(q) ||
          a.warehouseName.toLowerCase().includes(q) ||
          (a.notes || '').toLowerCase().includes(q) ||
          itemMatch
        );
      }
      return true;
    });
  }, [adjustments, statusFilter, typeFilter, searchQuery]);


  const columns: DataColumn<StockAdjustmentRecord>[] = [
    {
      key: 'adjustmentNo',
      header: 'No. Penyesuaian',
      render: (row) => <CodeBadge code={row.adjustmentNo} />,
    },
    {
      key: 'adjustmentDate',
      header: 'Tanggal',
      mono: true,
      render: (row) => <span className="text-slate-700">{row.adjustmentDate}</span>,
    },
    {
      key: 'warehouseName',
      header: 'Gudang',
      render: (row) => <span className="font-medium text-slate-800">{row.warehouseName}</span>,
    },
    {
      key: 'typeReason',
      header: 'Tipe & Alasan',
      render: (row) => (
        <div>
          <span className="font-semibold text-slate-900 block">
            {TYPE_LABEL[row.adjustmentType] || row.adjustmentType}
          </span>
          <span className="text-[11px] text-slate-500">
            {REASON_LABEL[row.reasonCategory] || row.reasonCategory}
          </span>
        </div>
      ),
    },
    {
      key: 'itemsCount',
      header: 'Item',
      align: 'center',
      mono: true,
      render: (row) => <span className="font-semibold text-slate-700">{row.items.length} SKU</span>,
    },
    {
      key: 'deltaQty',
      header: 'Selisih Qty',
      align: 'right',
      mono: true,
      render: (row) => (
        <span
          className={`font-bold ${
            row.totalDeltaQty > 0
              ? 'text-emerald-700'
              : row.totalDeltaQty < 0
              ? 'text-rose-700'
              : 'text-slate-600'
          }`}
        >
          {row.totalDeltaQty > 0 ? `+${row.totalDeltaQty}` : row.totalDeltaQty}
        </span>
      ),
    },
    {
      key: 'valueImpact',
      header: 'Dampak Nilai',
      align: 'right',
      mono: true,
      render: (row) => (
        <span
          className={`font-semibold ${
            row.totalValueImpact > 0
              ? 'text-emerald-700'
              : row.totalValueImpact < 0
              ? 'text-rose-700'
              : 'text-slate-600'
          }`}
        >
          {formatRp(row.totalValueImpact)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={
            row.status === 'POSTED'
              ? 'success'
              : row.status === 'DRAFT'
              ? 'warning'
              : 'neutral'
          }
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDetailTarget(row)}
            title="Lihat Detail"
          >
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {row.status === 'DRAFT' && (
            <>
              {canUpdate && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEditModal(row)}
                  title="Edit Draft"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </Button>
              )}
              {canUpdate && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPostTarget(row)}
                  title="Posting ke Stok Gudang"
                  className="text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCancelTarget(row)}
                  title="Batalkan Draft"
                  className="text-amber-700 hover:text-amber-800 hover:bg-amber-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                </Button>
              )}
            </>
          )}
          {row.status !== 'POSTED' && canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(row)}
              title="Hapus Dokumen"
              className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const formTotals = useMemo(() => {
    const valid = lines.filter((l) => l.productId);
    let deltaQty = 0;
    let valueImpact = 0;
    for (const l of valid) {
      const p = computeLinePreview(l);
      deltaQty += p.delta;
      valueImpact += p.valueImpact;
    }
    return { itemCount: valid.length, deltaQty, valueImpact };
  }, [lines, adjustmentType]);

  return (
    <div className="space-y-5">
      <PageHeader breadcrumbs={['Persediaan', 'Penyesuaian']} />

      <ToastBanner
        message={toast?.message || null}
        tone={toast?.tone || 'success'}
        onClose={() => setToast(null)}
      />

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative min-w-[240px] flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <TextInput
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari no. dokumen, SKU, nama produk..."
                className="pl-9 w-full"
              />
            </div>
            <SelectInput
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="w-44"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="INCREASE">Penambahan (+)</option>
              <option value="DECREASE">Pengurangan (-)</option>
              <option value="SET">Set Stok Fisik (=)</option>
            </SelectInput>
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-36"
            >
              <option value="ALL">Semua Status</option>
              <option value="DRAFT">DRAFT</option>
              <option value="POSTED">POSTED</option>
              <option value="CANCELLED">CANCELLED</option>
            </SelectInput>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
            Total: {filtered.length} dokumen
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Buat Penyesuaian Stok
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={fetchAll}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Table */}
      <DataTable
        data={filtered}
        columns={columns}
        loading={loading}
        rowKey={(r) => r.id}
        emptyTitle="Belum ada dokumen penyesuaian stok"
        emptyDescription="Buat dokumen penyesuaian untuk mencatat penambahan, penyusutan, barang rusak, atau koreksi stok fisik gudang."
        emptyActionLabel={canCreate ? 'Buat Penyesuaian Stok' : undefined}
        onEmptyAction={canCreate ? openCreateModal : undefined}
      />

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          if (!submitting) setFormOpen(false);
        }}
        title={editingId ? 'Edit Draft Penyesuaian Stok' : 'Buat Penyesuaian Stok Baru'}
        subtitle="Pilih gudang, tipe penyesuaian, serta daftar SKU fisik atau inventaris internal yang akan disesuaikan."
        maxWidth="max-w-4xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button
              variant="outline"
              onClick={() => submitAdjustment(false)}
              disabled={submitting}
            >
              Simpan Draft
            </Button>
            <Button
              variant="primary"
              leftIcon={<Check className="w-3.5 h-3.5" />}
              onClick={() => {
                const errMsg = validateForm();
                if (errMsg) {
                  setFormError(errMsg);
                  return;
                }
                setConfirmPostFormOpen(true);
              }}
              loading={submitting}
            >
              Simpan &amp; Posting Stok
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <ToastBanner message={formError} tone="error" onClose={() => setFormError('')} />
          )}

          <BlockGrid cols={2}>
            <FormField label="Gudang Tujuan" required>
              <SelectInput
                value={warehouseId}
                onChange={(e) => {
                  const nextWh = e.target.value;
                  setWarehouseId(nextWh);
                  refreshLineStocksForWarehouse(nextWh, lines);
                }}
              >
                <option value="">-- Pilih Gudang --</option>
                {warehouses.length > 0 ? (
                  warehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.warehouseCode} — {wh.warehouseName}
                    </option>
                  ))
                ) : (
                  <option value="w1000001-1111-4111-8111-111111111001">
                    WH-JKT-01 — Gudang Utama Logistik &amp; Dekorasi Jakarta
                  </option>
                )}
              </SelectInput>
            </FormField>

            <FormField label="Tanggal Penyesuaian" required>
              <TextInput
                type="date"
                value={adjustmentDate}
                onChange={(e) => setAdjustmentDate(e.target.value)}
              />
            </FormField>

            <FormField label="Tipe Penyesuaian" required>
              <SelectInput
                value={adjustmentType}
                onChange={(e) => {
                  const nextType = e.target.value as StockAdjustmentType;
                  setAdjustmentType(nextType);
                  if (nextType === 'SET') {
                    setLines((prev) =>
                      prev.map((l) => (l.productId ? { ...l, inputQty: l.systemQty } : l))
                    );
                  } else {
                    setLines((prev) =>
                      prev.map((l) => (l.productId ? { ...l, inputQty: Math.max(1, l.inputQty || 1) } : l))
                    );
                  }
                }}
              >
                <option value="INCREASE">Penambahan Stok (+)</option>
                <option value="DECREASE">Pengurangan Stok (-)</option>
                <option value="SET">Set Stok Fisik Akhir (=)</option>
              </SelectInput>
            </FormField>

            <FormField label="Kategori Alasan" required>
              <SelectInput
                value={reasonCategory}
                onChange={(e) => setReasonCategory(e.target.value as StockAdjustmentReason)}
              >
                <option value="SELISIH_OPNAME">Selisih Stok Opname</option>
                <option value="RUSAK_EXPIRED">Barang Rusak / Kedaluwarsa</option>
                <option value="HILANG_SUSUT">Barang Hilang / Susut</option>
                <option value="PEMAKAIAN_INTERNAL">Pemakaian Internal Operasional</option>
                <option value="TEMUAN_LEBIH">Temuan Stok Lebih</option>
                <option value="SALDO_AWAL">Koreksi Saldo Awal</option>
                <option value="LAINNYA">Penyesuaian Lainnya</option>
              </SelectInput>
            </FormField>
          </BlockGrid>

          <FormField label="Catatan Dokumen">
            <TextareaInput
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Hasil pengecekan gudang akhir bulan atau berita acara barang rusak..."
            />
          </FormField>

          {/* Line items section */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-900">Daftar SKU yang Disesuaikan</h4>
                <p className="text-[11px] text-slate-500">
                  Hanya produk bertipe Fisik &amp; Inventaris Internal yang memiliki stok.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setLines((prev) => [...prev, createEmptyLine()])}
              >
                Tambah Baris SKU
              </Button>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-3 min-w-[230px]">Produk / SKU</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Stok Sistem</th>
                    <th className="py-2 px-3 w-28 text-right whitespace-nowrap">
                      {adjustmentType === 'SET'
                        ? 'Stok Fisik Baru'
                        : adjustmentType === 'INCREASE'
                        ? 'Qty Tambah (+)'
                        : 'Qty Kurang (-)'}
                    </th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Selisih</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Stok Akhir</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Dampak Nilai</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((line) => {
                    const preview = computeLinePreview(line);
                    return (
                      <tr key={line.key} className="align-top">
                        <td className="p-2.5 space-y-1.5">
                          <SelectInput
                            value={line.productId}
                            onChange={(e) => handleSelectLineProduct(line.key, e.target.value)}
                          >
                            <option value="">-- Pilih Produk / SKU --</option>
                            {stockableProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.code} — {p.name}
                                {p.productType === 'INVENTORY_INTERNAL' ? ' [Inventaris Internal]' : ''}
                              </option>
                            ))}
                          </SelectInput>
                          <TextInput
                            value={line.itemNotes}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, itemNotes: e.target.value } : l
                                )
                              )
                            }
                            placeholder="Catatan baris (opsional)..."
                            className="h-8 text-[11px]"
                          />
                        </td>
                        <td className="p-2.5 text-right font-mono-tabular pt-4 text-slate-700">
                          {line.productId ? `${line.systemQty} ${line.unit}` : '-'}
                        </td>
                        <td className="p-2.5">
                          <TextInput
                            mono
                            type="number"
                            min={adjustmentType === 'SET' ? 0 : 1}
                            disabled={!line.productId}
                            value={line.inputQty}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? { ...l, inputQty: Number.isFinite(val) ? val : 0 }
                                    : l
                                )
                              );
                            }}
                            className="text-right"
                          />
                        </td>
                        <td
                          className={`p-2.5 text-right font-mono-tabular font-bold pt-4 ${
                            preview.delta > 0
                              ? 'text-emerald-700'
                              : preview.delta < 0
                              ? 'text-rose-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {line.productId
                            ? preview.delta > 0
                              ? `+${preview.delta}`
                              : preview.delta
                            : '-'}
                        </td>
                        <td
                          className={`p-2.5 text-right font-mono-tabular font-bold pt-4 ${
                            preview.actual < 0 ? 'text-rose-600' : 'text-slate-900'
                          }`}
                        >
                          {line.productId ? `${preview.actual} ${line.unit}` : '-'}
                        </td>
                        <td className="p-2.5 text-right font-mono-tabular pt-4 text-slate-700 whitespace-nowrap">
                          {line.productId ? formatRp(preview.valueImpact) : '-'}
                        </td>
                        <td className="p-2.5 pt-3 text-center">
                          <button
                            type="button"
                            disabled={lines.length <= 1}
                            onClick={() =>
                              setLines((prev) => prev.filter((l) => l.key !== line.key))
                            }
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                            title="Hapus baris"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-600">
                Ringkasan: <strong className="text-slate-900">{formTotals.itemCount} SKU</strong>
              </span>
              <div className="flex items-center gap-4 font-mono-tabular">
                <span className="text-slate-600">
                  Total Selisih:{' '}
                  <strong
                    className={
                      formTotals.deltaQty > 0
                        ? 'text-emerald-700'
                        : formTotals.deltaQty < 0
                        ? 'text-rose-700'
                        : 'text-slate-800'
                    }
                  >
                    {formTotals.deltaQty > 0 ? `+${formTotals.deltaQty}` : formTotals.deltaQty}
                  </strong>
                </span>
                <span className="text-slate-600">
                  Dampak Nilai:{' '}
                  <strong className="text-slate-900">{formatRp(formTotals.valueImpact)}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Detail Penyesuaian ${detailTarget.adjustmentNo}` : 'Detail Penyesuaian'}
        subtitle={detailTarget ? detailTarget.warehouseName : ''}
        maxWidth="max-w-3xl"
        footer={
          detailTarget && (
            <>
              <Button variant="outline" onClick={() => setDetailTarget(null)}>
                Tutup
              </Button>
              {detailTarget.status === 'DRAFT' && canUpdate && (
                <Button
                  variant="primary"
                  leftIcon={<Sliders className="w-3.5 h-3.5" />}
                  onClick={() => setPostTarget(detailTarget)}
                >
                  Posting Stok Sekarang
                </Button>
              )}
            </>
          )
        }
      >
        {detailTarget && (
          <div className="space-y-4">
            <DetailGrid cols={3}>
              <DetailItem label="No. Penyesuaian">
                <CodeBadge code={detailTarget.adjustmentNo} />
              </DetailItem>
              <DetailItem label="Tanggal" value={detailTarget.adjustmentDate} mono />
              <DetailItem label="Status">
                <StatusBadge
                  label={detailTarget.status}
                  tone={
                    detailTarget.status === 'POSTED'
                      ? 'success'
                      : detailTarget.status === 'DRAFT'
                      ? 'warning'
                      : 'neutral'
                  }
                />
              </DetailItem>
              <DetailItem label="Gudang" value={detailTarget.warehouseName} />
              <DetailItem
                label="Tipe Penyesuaian"
                value={TYPE_LABEL[detailTarget.adjustmentType]}
              />
              <DetailItem
                label="Alasan"
                value={REASON_LABEL[detailTarget.reasonCategory]}
              />
              <DetailItem label="Dibuat Oleh" value={detailTarget.createdBy} />
              <DetailItem
                label="Diposting Oleh"
                value={detailTarget.postedBy || '-'}
              />
              <DetailItem label="Dampak Nilai" value={formatRp(detailTarget.totalValueImpact)} mono />
            </DetailGrid>

            {detailTarget.notes && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <span className="font-semibold text-slate-900 block mb-0.5">Catatan:</span>
                {detailTarget.notes}
              </div>
            )}

            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-3">SKU</th>
                    <th className="py-2 px-3">Nama Produk</th>
                    <th className="py-2 px-3 text-right">Stok Sistem</th>
                    <th className="py-2 px-3 text-right">Selisih</th>
                    <th className="py-2 px-3 text-right">Stok Akhir</th>
                    <th className="py-2 px-3 text-right">Dampak Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailTarget.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 px-3">
                        <CodeBadge code={it.sku} />
                      </td>
                      <td className="py-2 px-3">
                        <span className="font-semibold text-slate-900 block">{it.productName}</span>
                        {it.itemNotes && (
                          <span className="text-[11px] text-slate-500">{it.itemNotes}</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular">
                        {it.systemQty} {it.unit}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono-tabular font-bold ${
                          it.deltaQty > 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {it.deltaQty > 0 ? `+${it.deltaQty}` : it.deltaQty}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-bold text-slate-900">
                        {it.actualQty} {it.unit}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular">
                        {formatRp(it.valueImpact)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Posting from Modal */}
      <ConfirmDialog
        open={confirmPostFormOpen}
        title="Konfirmasi Posting Penyesuaian Stok"
        subtitle="Stok gudang dan histori mutasi persediaan akan langsung diperbarui."
        message={`Anda akan memposting ${formTotals.itemCount} item SKU dengan total selisih ${
          formTotals.deltaQty > 0 ? `+${formTotals.deltaQty}` : formTotals.deltaQty
        } dan dampak nilai ${formatRp(formTotals.valueImpact)}. Dokumen yang sudah diposting tidak dapat diubah lagi.`}
        confirmLabel="Ya, Posting Stok"
        cancelLabel="Kembali"
        tone="primary"
        loading={submitting}
        onConfirm={() => submitAdjustment(true)}
        onClose={() => setConfirmPostFormOpen(false)}
      />

      {/* Confirm Posting from Row/Detail */}
      <ConfirmDialog
        open={Boolean(postTarget)}
        title="Konfirmasi Posting Penyesuaian"
        subtitle="Mutasi stok akan tercatat permanen di kartu stok."
        message={
          postTarget
            ? `Posting dokumen "${postTarget.adjustmentNo}" untuk gudang "${postTarget.warehouseName}"? Stok ${postTarget.items.length} SKU akan langsung diperbarui.`
            : ''
        }
        confirmLabel="Ya, Posting Sekarang"
        cancelLabel="Batal"
        tone="primary"
        loading={submitting}
        onConfirm={handleConfirmPostRow}
        onClose={() => setPostTarget(null)}
      />

      {/* Confirm Cancel Draft */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Batalkan Draft Penyesuaian"
        subtitle="Status dokumen akan diubah menjadi CANCELLED."
        message={
          cancelTarget
            ? `Apakah Anda yakin ingin membatalkan draft "${cancelTarget.adjustmentNo}"?`
            : ''
        }
        confirmLabel="Ya, Batalkan"
        cancelLabel="Kembali"
        tone="warning"
        loading={submitting}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />

      {/* Confirm Delete Draft/Cancelled */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Dokumen Penyesuaian"
        subtitle="Data draft penyesuaian akan dihapus permanen."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus dokumen "${deleteTarget.adjustmentNo}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        tone="danger"
        loading={submitting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
