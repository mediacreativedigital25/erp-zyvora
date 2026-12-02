import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Send,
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
  StockTransferRecord,
  StockTransferStatus,
} from '../../../server/utils/inventoryStockStore';

import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';

interface StockTransferPanelProps {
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
  fromQty: number;
  toQty: number;
  qty: number;
  unitCost: number;
  itemNotes: string;
}

const formatRp = (val: number): string =>
  `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(val || 0))}`;

const createEmptyLine = (): DraftLineItem => ({
  key: Math.random().toString(36).slice(2),
  productId: '',
  sku: '',
  productName: '',
  productType: 'PHYSICAL',
  unit: 'PCS',
  fromQty: 0,
  toQty: 0,
  qty: 1,
  unitCost: 0,
  itemNotes: '',
});

export function StockTransferPanel({
  tenantId,
  businessId,
  userRole,
  permissions,
}: StockTransferPanelProps) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'inv-transfer'
  );
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([]);
  const [products, setProducts] = useState<ProductItemRecord[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockTransferStatus>('ALL');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [fromWarehouseId, setFromWarehouseId] = useState('');
  const [toWarehouseId, setToWarehouseId] = useState('');
  const [picName, setPicName] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLineItem[]>([createEmptyLine()]);

  // Detail & Confirm Dialogs
  const [detailTarget, setDetailTarget] = useState<StockTransferRecord | null>(null);
  const [pendingFormAction, setPendingFormAction] = useState<'DISPATCH' | 'COMPLETE' | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<StockTransferRecord | null>(null);
  const [completeTarget, setCompleteTarget] = useState<StockTransferRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<StockTransferRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StockTransferRecord | null>(null);

  const stockableProducts = useMemo(
    () => products.filter((p) => p.productType !== 'SERVICE' && p.status === 'ACTIVE'),
    [products]
  );

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [trfRes, prodRes, whRes] = await Promise.all([
        fetch(`/api/inventory/transfers?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/products/items?tenantId=${tenantId}&businessId=${businessId}`),
        fetch('/api/warehouses'),
      ]);

      if (trfRes.ok) {
        const data = await trfRes.json();
        setTransfers(data.transfers || []);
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
      setToast({ message: 'Gagal memuat data transfer stok.', tone: 'error' });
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
      // ignore
    }
    return 0;
  };

  const refreshLinesForWarehouses = async (fromId: string, toId: string, currentLines: DraftLineItem[]) => {
    const updated = await Promise.all(
      currentLines.map(async (line) => {
        if (!line.sku) return line;
        const [fromQty, toQty] = await Promise.all([
          fromId ? fetchWarehouseSkuStock(fromId, line.sku, line.productType) : Promise.resolve(0),
          toId ? fetchWarehouseSkuStock(toId, line.sku, line.productType) : Promise.resolve(0),
        ]);
        return { ...line, fromQty, toQty };
      })
    );
    setLines(updated);
  };

  const openCreateModal = () => {
    const firstWh = warehouses[0]?.id || 'w1000001-1111-4111-8111-111111111001';
    const secondWh = warehouses[1]?.id || 'w1000002-1111-4111-8111-111111111002';
    setEditingId(null);
    setFormError('');
    setTransferDate(new Date().toISOString().slice(0, 10));
    setFromWarehouseId(firstWh);
    setToWarehouseId(secondWh !== firstWh ? secondWh : '');
    setPicName('');
    setNotes('');
    setLines([createEmptyLine()]);
    setFormOpen(true);
  };

  const openEditModal = async (trf: StockTransferRecord) => {
    setEditingId(trf.id);
    setFormError('');
    setTransferDate(trf.transferDate);
    setFromWarehouseId(trf.fromWarehouseId);
    setToWarehouseId(trf.toWarehouseId);
    setPicName(trf.picName || '');
    setNotes(trf.notes || '');
    const loadedLines: DraftLineItem[] = trf.items.map((it) => ({
      key: it.id || Math.random().toString(36).slice(2),
      productId: it.productId,
      sku: it.sku,
      productName: it.productName,
      productType: it.productType,
      unit: it.unit,
      fromQty: it.sourceAvailableBefore,
      toQty: 0,
      qty: it.qty,
      unitCost: it.unitCost,
      itemNotes: it.itemNotes || '',
    }));
    setLines(loadedLines);
    setFormOpen(true);
    await refreshLinesForWarehouses(trf.fromWarehouseId, trf.toWarehouseId, loadedLines);
  };

  const handleSelectLineProduct = async (lineKey: string, productId: string) => {
    const prod = stockableProducts.find((p) => p.id === productId);
    if (!prod) {
      setLines((prev) =>
        prev.map((l) => (l.key === lineKey ? { ...createEmptyLine(), key: lineKey } : l))
      );
      return;
    }

    const [fromQty, toQty] = await Promise.all([
      fromWarehouseId
        ? fetchWarehouseSkuStock(fromWarehouseId, prod.code, prod.productType)
        : Promise.resolve(0),
      toWarehouseId
        ? fetchWarehouseSkuStock(toWarehouseId, prod.code, prod.productType)
        : Promise.resolve(0),
    ]);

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
              fromQty,
              toQty,
              qty: l.qty > 0 ? l.qty : 1,
              unitCost: Number(prod.cost) || 0,
            }
          : l
      )
    );
    if (formError) setFormError('');
  };

  const validateForm = (): string | null => {
    if (!fromWarehouseId || !toWarehouseId) return 'Gudang asal dan gudang tujuan wajib dipilih.';
    if (fromWarehouseId === toWarehouseId) return 'Gudang asal dan gudang tujuan tidak boleh sama.';
    if (!transferDate) return 'Tanggal transfer wajib diisi.';
    const validLines = lines.filter((l) => l.productId);
    if (validLines.length === 0) return 'Pilih minimal 1 produk / SKU untuk ditransfer.';

    const seen = new Set<string>();
    for (const l of validLines) {
      if (seen.has(l.productId)) {
        return `SKU ${l.sku} dipilih lebih dari sekali dalam satu transfer.`;
      }
      seen.add(l.productId);
      if (!Number.isFinite(l.qty) || l.qty <= 0) {
        return `Baris ${l.sku}: jumlah transfer harus lebih dari 0.`;
      }
      if (l.qty > l.fromQty) {
        return `Baris ${l.sku}: stok gudang asal hanya ${l.fromQty} ${l.unit}, tidak cukup untuk transfer ${l.qty}.`;
      }
    }
    return null;
  };

  const submitTransfer = async (actionMode: 'DRAFT' | 'DISPATCH' | 'COMPLETE') => {
    const errMsg = validateForm();
    if (errMsg) {
      setFormError(errMsg);
      setPendingFormAction(null);
      return;
    }

    const fromWh = warehouses.find((w) => w.id === fromWarehouseId);
    const toWh = warehouses.find((w) => w.id === toWarehouseId);
    const fromWarehouseName =
      fromWh?.warehouseName ||
      (fromWarehouseId === 'w1000001-1111-4111-8111-111111111001'
        ? 'Gudang Utama Logistik & Dekorasi Jakarta'
        : 'Gudang Asal');
    const toWarehouseName =
      toWh?.warehouseName ||
      (toWarehouseId === 'w1000002-1111-4111-8111-111111111002'
        ? 'Gudang Transit & Display Bandung'
        : 'Gudang Tujuan');

    const validLines = lines.filter((l) => l.productId);
    setSubmitting(true);
    try {
      const url = editingId
        ? `/api/inventory/transfers/${editingId}`
        : '/api/inventory/transfers';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          businessId,
          transferDate,
          fromWarehouseId,
          fromWarehouseName,
          toWarehouseId,
          toWarehouseName,
          picName,
          notes,
          actionMode,
          items: validLines.map((l) => ({
            productId: l.productId,
            sku: l.sku,
            qty: l.qty,
            unitCost: l.unitCost,
            itemNotes: l.itemNotes,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Gagal menyimpan transfer stok.');
        setPendingFormAction(null);
        return;
      }

      setPendingFormAction(null);
      setFormOpen(false);
      setToast({ message: data.message || 'Transfer stok berhasil diproses.', tone: 'success' });
      await fetchAll();
    } catch {
      setFormError('Gagal terhubung ke server.');
      setPendingFormAction(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRowAction = async (
    target: StockTransferRecord,
    action: 'dispatch' | 'complete' | 'cancel',
    clear: () => void
  ) => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/transfers/${target.id}/${action}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ message: data.error || 'Gagal memproses transfer stok.', tone: 'error' });
      } else {
        setToast({ message: data.message || 'Status transfer berhasil diperbarui.', tone: 'success' });
        if (detailTarget?.id === target.id && data.transfer) {
          setDetailTarget(data.transfer);
        }
        await fetchAll();
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server.', tone: 'error' });
    } finally {
      setSubmitting(false);
      clear();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/inventory/transfers/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ message: data.error || 'Gagal menghapus dokumen transfer.', tone: 'error' });
      } else {
        setToast({ message: data.message || 'Dokumen transfer dihapus.', tone: 'success' });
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
    return transfers.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const itemMatch = t.items.some(
          (it) => it.sku.toLowerCase().includes(q) || it.productName.toLowerCase().includes(q)
        );
        return (
          t.transferNo.toLowerCase().includes(q) ||
          t.fromWarehouseName.toLowerCase().includes(q) ||
          t.toWarehouseName.toLowerCase().includes(q) ||
          (t.picName || '').toLowerCase().includes(q) ||
          itemMatch
        );
      }
      return true;
    });
  }, [transfers, statusFilter, searchQuery]);


  const formTotals = useMemo(() => {
    const valid = lines.filter((l) => l.productId);
    return {
      itemCount: valid.length,
      totalQty: valid.reduce((s, l) => s + (Number(l.qty) || 0), 0),
      totalValue: valid.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0),
    };
  }, [lines]);

  const columns: DataColumn<StockTransferRecord>[] = [
    {
      key: 'transferNo',
      header: 'No. Transfer',
      render: (row) => <CodeBadge code={row.transferNo} />,
    },
    {
      key: 'transferDate',
      header: 'Tanggal',
      mono: true,
      render: (row) => <span className="text-slate-700">{row.transferDate}</span>,
    },
    {
      key: 'route',
      header: 'Rute Gudang (Asal → Tujuan)',
      render: (row) => (
        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          <span className="font-semibold text-slate-800">{row.fromWarehouseName}</span>
          <ArrowRight className="w-3.5 h-3.5 text-[#0D5C7A] shrink-0" />
          <span className="font-semibold text-[#0D5C7A]">{row.toWarehouseName}</span>
        </div>
      ),
    },
    {
      key: 'picName',
      header: 'PIC / Kurir',
      render: (row) => <span className="text-slate-600">{row.picName || '-'}</span>,
    },
    {
      key: 'totalQty',
      header: 'Total Qty',
      align: 'right',
      mono: true,
      render: (row) => <span className="font-bold text-slate-900">{row.totalQty}</span>,
    },
    {
      key: 'totalValue',
      header: 'Estimasi Nilai',
      align: 'right',
      mono: true,
      render: (row) => <span className="text-slate-700">{formatRp(row.totalValue)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={row.status === 'IN_TRANSIT' ? 'IN TRANSIT' : row.status}
          tone={
            row.status === 'COMPLETED'
              ? 'success'
              : row.status === 'IN_TRANSIT'
              ? 'info'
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
                  onClick={() => setDispatchTarget(row)}
                  title="Kirim Barang (In-Transit)"
                  className="text-sky-700 hover:text-sky-800 hover:bg-sky-50"
                >
                  <Send className="w-3.5 h-3.5" />
                </Button>
              )}
              {canUpdate && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCompleteTarget(row)}
                  title="Selesaikan Transfer"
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
          {row.status === 'IN_TRANSIT' && canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCompleteTarget(row)}
              title="Konfirmasi Terima di Gudang Tujuan"
              className="text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </Button>
          )}
          {(row.status === 'DRAFT' || row.status === 'CANCELLED') && canDelete && (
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

  const warehouseList =
    warehouses.length > 0
      ? warehouses
      : [
          {
            id: 'w1000001-1111-4111-8111-111111111001',
            warehouseCode: 'WH-JKT-01',
            warehouseName: 'Gudang Utama Logistik & Dekorasi Jakarta',
            status: 'ACTIVE' as const,
          },
          {
            id: 'w1000002-1111-4111-8111-111111111002',
            warehouseCode: 'WH-BDG-01',
            warehouseName: 'Gudang Transit & Display Bandung',
            status: 'ACTIVE' as const,
          },
        ];

  return (
    <div className="space-y-5">
      <PageHeader breadcrumbs={['Persediaan', 'Transfer stok']} />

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
                placeholder="Cari no. transfer, gudang, SKU, PIC..."
                className="pl-9 w-full"
              />
            </div>
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-40"
            >
              <option value="ALL">Semua Status</option>
              <option value="DRAFT">DRAFT</option>
              <option value="IN_TRANSIT">IN TRANSIT</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </SelectInput>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
            Total: {filtered.length} dokumen
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Buat Transfer Stok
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
        emptyTitle="Belum ada dokumen transfer stok"
        emptyDescription="Buat dokumen transfer untuk memindahkan stok dari satu gudang ke gudang lainnya."
        emptyActionLabel={canCreate ? 'Buat Transfer Stok' : undefined}
        onEmptyAction={canCreate ? openCreateModal : undefined}
      />

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          if (!submitting) setFormOpen(false);
        }}
        title={editingId ? 'Edit Draft Transfer Stok' : 'Buat Transfer Stok Antar Gudang'}
        subtitle="Pilih gudang asal, gudang tujuan, serta rincian SKU yang akan dipindahkan."
        maxWidth="max-w-4xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Batal
            </Button>
            <Button variant="outline" onClick={() => submitTransfer('DRAFT')} disabled={submitting}>
              Simpan Draft
            </Button>
            <Button
              variant="outline"
              leftIcon={<Send className="w-3.5 h-3.5" />}
              onClick={() => {
                const err = validateForm();
                if (err) {
                  setFormError(err);
                  return;
                }
                setPendingFormAction('DISPATCH');
              }}
              disabled={submitting}
            >
              Kirim (In-Transit)
            </Button>
            <Button
              variant="primary"
              leftIcon={<Check className="w-3.5 h-3.5" />}
              onClick={() => {
                const err = validateForm();
                if (err) {
                  setFormError(err);
                  return;
                }
                setPendingFormAction('COMPLETE');
              }}
              loading={submitting}
            >
              Simpan &amp; Selesaikan
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <ToastBanner message={formError} tone="error" onClose={() => setFormError('')} />
          )}

          <BlockGrid cols={2}>
            <FormField label="Gudang Asal (Pengirim)" required>
              <SelectInput
                value={fromWarehouseId}
                onChange={(e) => {
                  const nextFrom = e.target.value;
                  setFromWarehouseId(nextFrom);
                  refreshLinesForWarehouses(nextFrom, toWarehouseId, lines);
                }}
              >
                <option value="">-- Pilih Gudang Asal --</option>
                {warehouseList.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.warehouseCode} — {wh.warehouseName}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Gudang Tujuan (Penerima)" required>
              <SelectInput
                value={toWarehouseId}
                onChange={(e) => {
                  const nextTo = e.target.value;
                  setToWarehouseId(nextTo);
                  refreshLinesForWarehouses(fromWarehouseId, nextTo, lines);
                }}
              >
                <option value="">-- Pilih Gudang Tujuan --</option>
                {warehouseList.map((wh) => (
                  <option key={wh.id} value={wh.id} disabled={wh.id === fromWarehouseId}>
                    {wh.warehouseCode} — {wh.warehouseName}
                    {wh.id === fromWarehouseId ? ' (Gudang Asal)' : ''}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Tanggal Transfer" required>
              <TextInput
                type="date"
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
              />
            </FormField>

            <FormField label="Kurir / PIC Pengiriman">
              <TextInput
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                placeholder="Contoh: Ahmad Fauzi / Armada Logistik"
              />
            </FormField>
          </BlockGrid>

          <FormField label="Catatan Transfer">
            <TextareaInput
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Pengiriman stok display untuk event cabang Bandung..."
            />
          </FormField>

          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-900">Daftar SKU yang Ditransfer</h4>
                <p className="text-[11px] text-slate-500">
                  Stok di gudang asal harus mencukupi jumlah transfer.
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
                    <th className="py-2 px-3 text-right whitespace-nowrap">Stok Asal</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Stok Tujuan</th>
                    <th className="py-2 px-3 w-28 text-right whitespace-nowrap">Qty Transfer</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Estimasi Nilai</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((line) => {
                    const overStock = line.productId && line.qty > line.fromQty;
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
                          {line.productId ? `${line.fromQty} ${line.unit}` : '-'}
                        </td>
                        <td className="p-2.5 text-right font-mono-tabular pt-4 text-slate-600">
                          {line.productId ? `${line.toQty} ${line.unit}` : '-'}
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
                Ringkasan: <strong className="text-slate-900">{formTotals.itemCount} SKU</strong>
              </span>
              <div className="flex items-center gap-4 font-mono-tabular">
                <span className="text-slate-600">
                  Total Qty: <strong className="text-[#0D5C7A]">{formTotals.totalQty}</strong>
                </span>
                <span className="text-slate-600">
                  Estimasi Nilai:{' '}
                  <strong className="text-slate-900">{formatRp(formTotals.totalValue)}</strong>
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
        title={detailTarget ? `Detail Transfer ${detailTarget.transferNo}` : 'Detail Transfer'}
        subtitle={
          detailTarget
            ? `${detailTarget.fromWarehouseName} → ${detailTarget.toWarehouseName}`
            : ''
        }
        maxWidth="max-w-3xl"
        footer={
          detailTarget && (
            <>
              <Button variant="outline" onClick={() => setDetailTarget(null)}>
                Tutup
              </Button>
              {detailTarget.status === 'DRAFT' && canUpdate && (
                <Button
                  variant="outline"
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                  onClick={() => setDispatchTarget(detailTarget)}
                >
                  Kirim (In-Transit)
                </Button>
              )}
              {(detailTarget.status === 'DRAFT' || detailTarget.status === 'IN_TRANSIT') && canUpdate && (
                <Button
                  variant="primary"
                  leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  onClick={() => setCompleteTarget(detailTarget)}
                >
                  {detailTarget.status === 'IN_TRANSIT'
                    ? 'Konfirmasi Terima di Gudang Tujuan'
                    : 'Selesaikan Transfer'}
                </Button>
              )}
            </>
          )
        }
      >
        {detailTarget && (
          <div className="space-y-4">
            <DetailGrid cols={3}>
              <DetailItem label="No. Transfer">
                <CodeBadge code={detailTarget.transferNo} />
              </DetailItem>
              <DetailItem label="Tanggal" value={detailTarget.transferDate} mono />
              <DetailItem label="Status">
                <StatusBadge
                  label={detailTarget.status === 'IN_TRANSIT' ? 'IN TRANSIT' : detailTarget.status}
                  tone={
                    detailTarget.status === 'COMPLETED'
                      ? 'success'
                      : detailTarget.status === 'IN_TRANSIT'
                      ? 'info'
                      : detailTarget.status === 'DRAFT'
                      ? 'warning'
                      : 'neutral'
                  }
                />
              </DetailItem>
              <DetailItem label="Gudang Asal" value={detailTarget.fromWarehouseName} />
              <DetailItem label="Gudang Tujuan" value={detailTarget.toWarehouseName} />
              <DetailItem label="PIC / Kurir" value={detailTarget.picName || '-'} />
              <DetailItem label="Dikirim Oleh" value={detailTarget.dispatchedBy || '-'} />
              <DetailItem label="Diterima Oleh" value={detailTarget.completedBy || '-'} />
              <DetailItem label="Estimasi Nilai" value={formatRp(detailTarget.totalValue)} mono />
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
                    <th className="py-2 px-3 text-right">Qty Transfer</th>
                    <th className="py-2 px-3 text-right">HPP Satuan</th>
                    <th className="py-2 px-3 text-right">Subtotal</th>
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
                        {it.itemNotes && <span className="text-[11px] text-slate-500">{it.itemNotes}</span>}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-bold text-[#0D5C7A]">
                        {it.qty} {it.unit}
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

      {/* Confirm from Form Modal */}
      <ConfirmDialog
        open={Boolean(pendingFormAction)}
        title={
          pendingFormAction === 'DISPATCH'
            ? 'Kirim Transfer Stok (In-Transit)'
            : 'Selesaikan Transfer Stok Antar Gudang'
        }
        subtitle={
          pendingFormAction === 'DISPATCH'
            ? 'Stok akan dikurangi dari gudang asal dan berstatus dalam perjalanan.'
            : 'Stok akan langsung dipindahkan dari gudang asal ke gudang tujuan.'
        }
        message={`Lanjutkan memproses ${formTotals.itemCount} SKU (${formTotals.totalQty} unit) senilai ${formatRp(
          formTotals.totalValue
        )}?`}
        confirmLabel={pendingFormAction === 'DISPATCH' ? 'Ya, Kirim Barang' : 'Ya, Selesaikan Transfer'}
        cancelLabel="Kembali"
        tone="primary"
        loading={submitting}
        onConfirm={() => submitTransfer(pendingFormAction || 'COMPLETE')}
        onClose={() => setPendingFormAction(null)}
      />

      {/* Confirm Dispatch Row */}
      <ConfirmDialog
        open={Boolean(dispatchTarget)}
        title="Kirim Transfer Stok (In-Transit)"
        subtitle="Saldo gudang asal akan langsung dikurangi saat barang dikirim."
        message={
          dispatchTarget
            ? `Kirim dokumen transfer "${dispatchTarget.transferNo}" dari ${dispatchTarget.fromWarehouseName} ke ${dispatchTarget.toWarehouseName}?`
            : ''
        }
        confirmLabel="Ya, Kirim Sekarang"
        cancelLabel="Batal"
        tone="primary"
        loading={submitting}
        onConfirm={() =>
          dispatchTarget && handleConfirmRowAction(dispatchTarget, 'dispatch', () => setDispatchTarget(null))
        }
        onClose={() => setDispatchTarget(null)}
      />

      {/* Confirm Complete Row */}
      <ConfirmDialog
        open={Boolean(completeTarget)}
        title="Konfirmasi Penerimaan Transfer"
        subtitle="Saldo stok akan ditambahkan ke gudang tujuan dan berstatus COMPLETED."
        message={
          completeTarget
            ? `Selesaikan transfer "${completeTarget.transferNo}" ke gudang "${completeTarget.toWarehouseName}" (${completeTarget.totalQty} unit)?`
            : ''
        }
        confirmLabel="Ya, Terima & Selesaikan"
        cancelLabel="Batal"
        tone="primary"
        loading={submitting}
        onConfirm={() =>
          completeTarget && handleConfirmRowAction(completeTarget, 'complete', () => setCompleteTarget(null))
        }
        onClose={() => setCompleteTarget(null)}
      />

      {/* Confirm Cancel Draft */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Batalkan Draft Transfer"
        subtitle="Status dokumen akan diubah menjadi CANCELLED."
        message={
          cancelTarget
            ? `Apakah Anda yakin ingin membatalkan draft transfer "${cancelTarget.transferNo}"?`
            : ''
        }
        confirmLabel="Ya, Batalkan"
        cancelLabel="Kembali"
        tone="warning"
        loading={submitting}
        onConfirm={() =>
          cancelTarget && handleConfirmRowAction(cancelTarget, 'cancel', () => setCancelTarget(null))
        }
        onClose={() => setCancelTarget(null)}
      />

      {/* Confirm Delete */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Dokumen Transfer"
        subtitle="Data dokumen akan dihapus permanen."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus dokumen transfer "${deleteTarget.transferNo}"?`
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
