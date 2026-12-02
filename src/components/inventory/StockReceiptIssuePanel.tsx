import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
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
  StockDocStatus,
  StockIssueCategory,
  StockIssueRecord,
  StockReceiptRecord,
  StockReceiptSourceCategory,
} from '../../../server/utils/inventoryStockStore';

import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';

interface StockReceiptIssuePanelProps {
  mode: 'RECEIPT' | 'ISSUE';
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
  availableQty: number;
  qty: number;
  unitCost: number;
  itemNotes: string;
}

const RECEIPT_SOURCE_LABEL: Record<StockReceiptSourceCategory, string> = {
  PEMBELIAN_SUPPLIER: 'Pembelian Supplier',
  RETUR_PELANGGAN: 'Retur Pelanggan',
  PRODUKSI_INTERNAL: 'Produksi / Perakitan Internal',
  HIBAH_MASUK: 'Hibah / Pemasukan Lain',
  LAINNYA: 'Lainnya',
};

const ISSUE_CATEGORY_LABEL: Record<StockIssueCategory, string> = {
  PENGIRIMAN_PENJUALAN: 'Pengiriman Penjualan',
  PEMAKAIAN_PROYEK_EVENT: 'Pemakaian Proyek / Event',
  PEMAKAIAN_INTERNAL: 'Pemakaian Internal Operasional',
  RETUR_SUPPLIER: 'Retur ke Supplier',
  SAMPEL_PROMOSI: 'Sampel / Promosi',
  LAINNYA: 'Lainnya',
};

const formatRp = (val: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(val || 0))}`;

const createEmptyLine = (): DraftLineItem => ({
  key: Math.random().toString(36).slice(2),
  productId: '',
  sku: '',
  productName: '',
  productType: 'PHYSICAL',
  unit: 'PCS',
  availableQty: 0,
  qty: 1,
  unitCost: 0,
  itemNotes: '',
});

type UnifiedDocRecord = (StockReceiptRecord | StockIssueRecord) & {
  docNo: string;
  docDate: string;
  categoryKey: string;
  partyName: string;
};

export function StockReceiptIssuePanel({
  mode,
  tenantId,
  businessId,
  userRole,
  permissions,
}: StockReceiptIssuePanelProps) {
  const isReceipt = mode === 'RECEIPT';
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    isReceipt ? 'inv-penerimaan' : 'inv-pengeluaran'
  );

  const [docs, setDocs] = useState<UnifiedDocRecord[]>([]);
  const [products, setProducts] = useState<ProductItemRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockDocStatus>('ALL');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [docDate, setDocDate] = useState(new Date().toISOString().slice(0, 10));
  const [warehouseId, setWarehouseId] = useState('');
  const [categoryKey, setCategoryKey] = useState<string>(
    isReceipt ? 'PEMBELIAN_SUPPLIER' : 'PEMAKAIAN_PROYEK_EVENT'
  );
  const [partyName, setPartyName] = useState('');
  const [referenceDoc, setReferenceDoc] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLineItem[]>([createEmptyLine()]);

  // Detail Modal
  const [detailTarget, setDetailTarget] = useState<UnifiedDocRecord | null>(null);

  // Confirm Dialogs
  const [confirmPostFormOpen, setConfirmPostFormOpen] = useState(false);
  const [postTarget, setPostTarget] = useState<UnifiedDocRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<UnifiedDocRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedDocRecord | null>(null);

  const stockableProducts = useMemo(
    () => products.filter((p) => p.productType !== 'SERVICE' && p.status === 'ACTIVE'),
    [products]
  );

  // Reset mode-specific filters/modals when switching between Penerimaan and Pengeluaran
  useEffect(() => {
    setFormOpen(false);
    setDetailTarget(null);
    setSearchQuery('');
    setStatusFilter('ALL');
    setCategoryKey(isReceipt ? 'PEMBELIAN_SUPPLIER' : 'PEMAKAIAN_PROYEK_EVENT');
  }, [isReceipt]);

  const normalizeReceipt = (r: StockReceiptRecord): UnifiedDocRecord => ({
    ...r,
    docNo: r.receiptNo,
    docDate: r.receiptDate,
    categoryKey: r.sourceCategory,
    partyName: r.supplierName,
  });

  const normalizeIssue = (r: StockIssueRecord): UnifiedDocRecord => ({
    ...r,
    docNo: r.issueNo,
    docDate: r.issueDate,
    categoryKey: r.issueCategory,
    partyName: r.recipientName,
  });

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = isReceipt ? 'receipts' : 'issues';
      const [docRes, prodRes, whRes] = await Promise.all([
        fetch(`/api/inventory/${endpoint}?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/products/items?tenantId=${tenantId}&businessId=${businessId}`),
        fetch('/api/warehouses'),
      ]);

      if (docRes.ok) {
        const data = await docRes.json();
        if (isReceipt) {
          setDocs((data.receipts || []).map(normalizeReceipt));
        } else {
          setDocs((data.issues || []).map(normalizeIssue));
        }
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
      setToast({
        message: `Gagal memuat data ${isReceipt ? 'penerimaan' : 'pengeluaran'} stok.`,
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [isReceipt, tenantId, businessId]);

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
      // ignore
    }
    return 0;
  };

  const refreshLineStocksForWarehouse = async (whId: string, currentLines: DraftLineItem[]) => {
    if (!whId) return;
    const updated = await Promise.all(
      currentLines.map(async (line) => {
        if (!line.sku) return line;
        const avail = await fetchWarehouseSkuStock(whId, line.sku, line.productType);
        return { ...line, availableQty: avail };
      })
    );
    setLines(updated);
  };

  const openCreateModal = () => {
    const defaultWh = warehouses[0]?.id || 'w1000001-1111-4111-8111-111111111001';
    setEditingId(null);
    setFormError('');
    setDocDate(new Date().toISOString().slice(0, 10));
    setWarehouseId(defaultWh);
    setCategoryKey(isReceipt ? 'PEMBELIAN_SUPPLIER' : 'PEMAKAIAN_PROYEK_EVENT');
    setPartyName('');
    setReferenceDoc('');
    setNotes('');
    setLines([createEmptyLine()]);
    setFormOpen(true);
  };

  const openEditModal = (doc: UnifiedDocRecord) => {
    setEditingId(doc.id);
    setFormError('');
    setDocDate(doc.docDate);
    setWarehouseId(doc.warehouseId);
    setCategoryKey(doc.categoryKey);
    setPartyName(doc.partyName || '');
    setReferenceDoc(doc.referenceDoc || '');
    setNotes(doc.notes || '');
    setLines(
      doc.items.map((it: any) => ({
        key: it.id || Math.random().toString(36).slice(2),
        productId: it.productId,
        sku: it.sku,
        productName: it.productName,
        productType: it.productType,
        unit: it.unit,
        availableQty: it.availableBefore ?? 0,
        qty: it.qty,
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

    const avail = await fetchWarehouseSkuStock(warehouseId, prod.code, prod.productType);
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
              availableQty: avail,
              qty: l.qty > 0 ? l.qty : 1,
              unitCost: Number(prod.cost) || 0,
            }
          : l
      )
    );
    if (formError) setFormError('');
  };

  const validateForm = (): string | null => {
    if (!warehouseId) return `${isReceipt ? 'Gudang tujuan' : 'Gudang asal'} wajib dipilih.`;
    if (!docDate) return 'Tanggal dokumen wajib diisi.';
    const validLines = lines.filter((l) => l.productId);
    if (validLines.length === 0) return 'Pilih minimal 1 produk / SKU.';

    const seen = new Set<string>();
    for (const l of validLines) {
      if (seen.has(l.productId)) {
        return `SKU ${l.sku} dipilih lebih dari sekali dalam satu dokumen.`;
      }
      seen.add(l.productId);
      if (!Number.isFinite(l.qty) || l.qty <= 0) {
        return `Baris ${l.sku}: jumlah harus lebih dari 0.`;
      }
      if (!isReceipt && l.qty > l.availableQty) {
        return `Baris ${l.sku}: stok gudang tersedia hanya ${l.availableQty} ${l.unit}, tidak cukup untuk mengeluarkan ${l.qty}.`;
      }
    }
    return null;
  };

  const submitDocument = async (postImmediately: boolean) => {
    const errMsg = validateForm();
    if (errMsg) {
      setFormError(errMsg);
      setConfirmPostFormOpen(false);
      return;
    }

    const whObj = warehouses.find((w) => w.id === warehouseId);
    const warehouseName = whObj?.warehouseName || 'Gudang Utama Logistik & Dekorasi Jakarta';
    const validLines = lines.filter((l) => l.productId);
    const endpoint = isReceipt ? 'receipts' : 'issues';

    setSubmitting(true);
    try {
      const url = editingId
        ? `/api/inventory/${endpoint}/${editingId}`
        : `/api/inventory/${endpoint}`;
      const method = editingId ? 'PUT' : 'POST';

      const payload = isReceipt
        ? {
            tenantId,
            businessId,
            receiptDate: docDate,
            warehouseId,
            warehouseName,
            sourceCategory: categoryKey,
            supplierName: partyName,
            referenceDoc,
            notes,
            postImmediately,
            items: validLines.map((l) => ({
              productId: l.productId,
              sku: l.sku,
              qty: l.qty,
              unitCost: l.unitCost,
              itemNotes: l.itemNotes,
            })),
          }
        : {
            tenantId,
            businessId,
            issueDate: docDate,
            warehouseId,
            warehouseName,
            issueCategory: categoryKey,
            recipientName: partyName,
            referenceDoc,
            notes,
            postImmediately,
            items: validLines.map((l) => ({
              productId: l.productId,
              sku: l.sku,
              qty: l.qty,
              unitCost: l.unitCost,
              itemNotes: l.itemNotes,
            })),
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Gagal menyimpan dokumen.');
        setConfirmPostFormOpen(false);
        return;
      }

      setConfirmPostFormOpen(false);
      setFormOpen(false);
      setToast({
        message: data.message || 'Dokumen berhasil disimpan.',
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
    const endpoint = isReceipt ? 'receipts' : 'issues';
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/${endpoint}/${postTarget.id}/post`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ message: data.error || 'Gagal memposting dokumen.', tone: 'error' });
      } else {
        setToast({ message: data.message || 'Dokumen berhasil diposting.', tone: 'success' });
        if (detailTarget?.id === postTarget.id) {
          const updated = isReceipt ? data.receipt : data.issue;
          setDetailTarget(updated ? (isReceipt ? normalizeReceipt(updated) : normalizeIssue(updated)) : null);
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
    const endpoint = isReceipt ? 'receipts' : 'issues';
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/${endpoint}/${cancelTarget.id}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ message: data.error || 'Gagal membatalkan dokumen.', tone: 'error' });
      } else {
        setToast({ message: data.message || 'Dokumen dibatalkan.', tone: 'success' });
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
    const endpoint = isReceipt ? 'receipts' : 'issues';
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/${endpoint}/${deleteTarget.id}`, {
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
    return docs.filter((d) => {
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const itemMatch = d.items.some(
          (it: any) => it.sku.toLowerCase().includes(q) || it.productName.toLowerCase().includes(q)
        );
        return (
          d.docNo.toLowerCase().includes(q) ||
          d.warehouseName.toLowerCase().includes(q) ||
          (d.partyName || '').toLowerCase().includes(q) ||
          (d.referenceDoc || '').toLowerCase().includes(q) ||
          itemMatch
        );
      }
      return true;
    });
  }, [docs, statusFilter, searchQuery]);


  const formTotals = useMemo(() => {
    const valid = lines.filter((l) => l.productId);
    const totalQty = valid.reduce((s, l) => s + (Number(l.qty) || 0), 0);
    const totalValue = valid.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0);
    return { itemCount: valid.length, totalQty, totalValue };
  }, [lines]);

  const columns: DataColumn<UnifiedDocRecord>[] = [
    {
      key: 'docNo',
      header: isReceipt ? 'No. Penerimaan' : 'No. Pengeluaran',
      render: (row) => <CodeBadge code={row.docNo} />,
    },
    {
      key: 'docDate',
      header: 'Tanggal',
      mono: true,
      render: (row) => <span className="text-slate-700">{row.docDate}</span>,
    },
    {
      key: 'warehouseName',
      header: isReceipt ? 'Gudang Tujuan' : 'Gudang Asal',
      render: (row) => <span className="font-medium text-slate-800">{row.warehouseName}</span>,
    },
    {
      key: 'category',
      header: isReceipt ? 'Sumber & Supplier' : 'Kategori & Penerima',
      render: (row) => (
        <div>
          <span className="font-semibold text-slate-900 block">
            {isReceipt
              ? RECEIPT_SOURCE_LABEL[row.categoryKey as StockReceiptSourceCategory] || row.categoryKey
              : ISSUE_CATEGORY_LABEL[row.categoryKey as StockIssueCategory] || row.categoryKey}
          </span>
          <span className="text-[11px] text-slate-500">
            {row.partyName || '-'}{row.referenceDoc ? ` · Ref: ${row.referenceDoc}` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'totalQty',
      header: 'Total Qty',
      align: 'right',
      mono: true,
      render: (row) => (
        <span className={`font-bold ${isReceipt ? 'text-emerald-700' : 'text-amber-700'}`}>
          {isReceipt ? `+${row.totalQty}` : `-${row.totalQty}`}
        </span>
      ),
    },
    {
      key: 'totalValue',
      header: 'Nilai Persediaan',
      align: 'right',
      mono: true,
      render: (row) => <span className="font-semibold text-slate-800">{formatRp(row.totalValue)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={row.status === 'POSTED' ? 'success' : row.status === 'DRAFT' ? 'warning' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => setDetailTarget(row)} title="Lihat Detail">
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {row.status === 'DRAFT' && (
            <>
              {canUpdate && (
                <Button variant="ghost" size="sm" onClick={() => openEditModal(row)} title="Edit Draft">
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

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Persediaan', isReceipt ? 'Penerimaan stok' : 'Pengeluaran stok']}
      />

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
                placeholder="Cari no. dokumen, SKU, gudang, referensi..."
                className="pl-9 w-full"
              />
            </div>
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
            {isReceipt ? 'Catat Penerimaan Stok' : 'Catat Pengeluaran Stok'}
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
        emptyTitle={
          isReceipt ? 'Belum ada dokumen penerimaan stok' : 'Belum ada dokumen pengeluaran stok'
        }
        emptyDescription={
          isReceipt
            ? 'Catat barang masuk ke gudang untuk menambah saldo stok dan riwayat persediaan.'
            : 'Catat barang keluar dari gudang untuk pemakaian operasional, proyek, atau pengiriman.'
        }
        emptyActionLabel={
          canCreate
            ? isReceipt
              ? 'Catat Penerimaan Stok'
              : 'Catat Pengeluaran Stok'
            : undefined
        }
        onEmptyAction={canCreate ? openCreateModal : undefined}
      />

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          if (!submitting) setFormOpen(false);
        }}
        title={
          editingId
            ? `Edit Draft ${isReceipt ? 'Penerimaan' : 'Pengeluaran'} Stok`
            : isReceipt
            ? 'Catat Penerimaan Stok Baru'
            : 'Catat Pengeluaran Stok Baru'
        }
        subtitle="Lengkapi informasi gudang, referensi dokumen, serta rincian SKU barang."
        maxWidth="max-w-4xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="outline" onClick={() => submitDocument(false)} disabled={submitting}>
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
            <FormField label={isReceipt ? 'Gudang Tujuan' : 'Gudang Asal'} required>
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

            <FormField label={isReceipt ? 'Tanggal Penerimaan' : 'Tanggal Pengeluaran'} required>
              <TextInput
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
              />
            </FormField>

            <FormField label={isReceipt ? 'Sumber Penerimaan' : 'Kategori Pengeluaran'} required>
              <SelectInput value={categoryKey} onChange={(e) => setCategoryKey(e.target.value)}>
                {isReceipt
                  ? Object.entries(RECEIPT_SOURCE_LABEL).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))
                  : Object.entries(ISSUE_CATEGORY_LABEL).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
              </SelectInput>
            </FormField>

            <FormField label={isReceipt ? 'Nama Supplier / Pengirim' : 'Penerima / Divisi / PIC'}>
              <TextInput
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder={
                  isReceipt
                    ? 'Contoh: PT Sinar Audio Nusantara'
                    : 'Contoh: Tim Operasional Event / Divisi Dekorasi'
                }
              />
            </FormField>

            <FormField label={isReceipt ? 'No. Referensi (PO / Surat Jalan)' : 'No. Referensi (SO / Work Order)'}>
              <TextInput
                mono
                value={referenceDoc}
                onChange={(e) => setReferenceDoc(e.target.value)}
                placeholder={isReceipt ? 'PO-2026-001 / SJ-882' : 'SO-2026-014 / WO-EVT-09'}
              />
            </FormField>

            <FormField label="Catatan Dokumen">
              <TextareaInput
                rows={1}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Keterangan tambahan..."
              />
            </FormField>
          </BlockGrid>

          {/* Line items */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-900">Rincian Item SKU</h4>
                <p className="text-[11px] text-slate-500">
                  Mencakup produk Fisik dan Inventaris Internal yang dikelola di gudang.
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
                    <th className="py-2 px-3 text-right whitespace-nowrap">Stok Gudang</th>
                    <th className="py-2 px-3 w-28 text-right whitespace-nowrap">
                      {isReceipt ? 'Qty Masuk' : 'Qty Keluar'}
                    </th>
                    <th className="py-2 px-3 w-36 text-right whitespace-nowrap">HPP Satuan (Rp)</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Subtotal</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((line) => {
                    const overStock = !isReceipt && line.productId && line.qty > line.availableQty;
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
                        <td
                          className={`p-2.5 text-right font-mono-tabular pt-4 ${
                            overStock ? 'text-rose-600 font-bold' : 'text-slate-700'
                          }`}
                        >
                          {line.productId ? `${line.availableQty} ${line.unit}` : '-'}
                        </td>
                        <td className="p-2.5">
                          <TextInput
                            mono
                            type="number"
                            min={1}
                            hasError={Boolean(overStock)}
                            disabled={!line.productId}
                            value={line.qty}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, qty: Number.isFinite(val) ? val : 0 } : l
                                )
                              );
                            }}
                            className="text-right"
                          />
                        </td>
                        <td className="p-2.5">
                          <TextInput
                            mono
                            type="number"
                            min={0}
                            disabled={!line.productId}
                            value={line.unitCost}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? { ...l, unitCost: Number.isFinite(val) ? val : 0 }
                                    : l
                                )
                              );
                            }}
                            className="text-right"
                          />
                        </td>
                        <td className="p-2.5 text-right font-mono-tabular pt-4 font-semibold text-slate-800 whitespace-nowrap">
                          {line.productId ? formatRp((line.qty || 0) * (line.unitCost || 0)) : '-'}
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
                Total Item: <strong className="text-slate-900">{formTotals.itemCount} SKU</strong>
              </span>
              <div className="flex items-center gap-4 font-mono-tabular">
                <span className="text-slate-600">
                  Total Qty:{' '}
                  <strong className={isReceipt ? 'text-emerald-700' : 'text-amber-700'}>
                    {isReceipt ? `+${formTotals.totalQty}` : `-${formTotals.totalQty}`}
                  </strong>
                </span>
                <span className="text-slate-600">
                  Total Nilai: <strong className="text-slate-900">{formatRp(formTotals.totalValue)}</strong>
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
        title={detailTarget ? `Detail ${detailTarget.docNo}` : 'Detail Dokumen'}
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
                  leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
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
              <DetailItem label="No. Dokumen">
                <CodeBadge code={detailTarget.docNo} />
              </DetailItem>
              <DetailItem label="Tanggal" value={detailTarget.docDate} mono />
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
              <DetailItem
                label={isReceipt ? 'Gudang Tujuan' : 'Gudang Asal'}
                value={detailTarget.warehouseName}
              />
              <DetailItem
                label={isReceipt ? 'Sumber' : 'Kategori'}
                value={
                  isReceipt
                    ? RECEIPT_SOURCE_LABEL[detailTarget.categoryKey as StockReceiptSourceCategory] ||
                      detailTarget.categoryKey
                    : ISSUE_CATEGORY_LABEL[detailTarget.categoryKey as StockIssueCategory] ||
                      detailTarget.categoryKey
                }
              />
              <DetailItem
                label={isReceipt ? 'Supplier / Pengirim' : 'Penerima / PIC'}
                value={detailTarget.partyName || '-'}
              />
              <DetailItem label="No. Referensi" value={detailTarget.referenceDoc || '-'} mono />
              <DetailItem label="Diposting Oleh" value={detailTarget.postedBy || '-'} />
              <DetailItem label="Total Nilai" value={formatRp(detailTarget.totalValue)} mono />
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
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">HPP Satuan</th>
                    <th className="py-2 px-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailTarget.items.map((it: any) => (
                    <tr key={it.id}>
                      <td className="py-2 px-3">
                        <CodeBadge code={it.sku} />
                      </td>
                      <td className="py-2 px-3">
                        <span className="font-semibold text-slate-900 block">{it.productName}</span>
                        {it.itemNotes && <span className="text-[11px] text-slate-500">{it.itemNotes}</span>}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono-tabular font-bold ${
                          isReceipt ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {isReceipt ? `+${it.qty}` : `-${it.qty}`} {it.unit}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular">
                        {formatRp(it.unitCost)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                        {formatRp(it.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Post from Modal */}
      <ConfirmDialog
        open={confirmPostFormOpen}
        title={isReceipt ? 'Konfirmasi Posting Penerimaan Stok' : 'Konfirmasi Posting Pengeluaran Stok'}
        subtitle="Saldo stok gudang dan riwayat transaksi In/Out akan langsung diperbarui."
        message={`Posting ${formTotals.itemCount} SKU (${isReceipt ? '+' : '-'}${formTotals.totalQty} unit) senilai ${formatRp(
          formTotals.totalValue
        )}? Dokumen yang sudah diposting tidak dapat diubah lagi.`}
        confirmLabel="Ya, Posting Stok"
        cancelLabel="Kembali"
        tone="primary"
        loading={submitting}
        onConfirm={() => submitDocument(true)}
        onClose={() => setConfirmPostFormOpen(false)}
      />

      {/* Confirm Post from Table Row */}
      <ConfirmDialog
        open={Boolean(postTarget)}
        title={isReceipt ? 'Posting Penerimaan Stok' : 'Posting Pengeluaran Stok'}
        subtitle="Mutasi persediaan akan tercatat permanen."
        message={
          postTarget
            ? `Posting dokumen "${postTarget.docNo}" di gudang "${postTarget.warehouseName}"? Saldo stok ${postTarget.items.length} SKU akan langsung diperbarui.`
            : ''
        }
        confirmLabel="Ya, Posting Sekarang"
        cancelLabel="Batal"
        tone="primary"
        loading={submitting}
        onConfirm={handleConfirmPostRow}
        onClose={() => setPostTarget(null)}
      />

      {/* Confirm Cancel */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Batalkan Draft Dokumen"
        subtitle="Status dokumen akan diubah menjadi CANCELLED."
        message={
          cancelTarget
            ? `Apakah Anda yakin ingin membatalkan draft "${cancelTarget.docNo}"?`
            : ''
        }
        confirmLabel="Ya, Batalkan"
        cancelLabel="Kembali"
        tone="warning"
        loading={submitting}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />

      {/* Confirm Delete */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Dokumen"
        subtitle="Data dokumen akan dihapus permanen."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus dokumen "${deleteTarget.docNo}"? Tindakan ini tidak dapat dibatalkan.`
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
