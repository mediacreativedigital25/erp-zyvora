import React, { useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  ArrowDownCircle,
  ArrowUpCircle,
} from 'lucide-react';
import {
  PageHeader,
  DataTable,
  Button,
  CodeBadge,
  StatusBadge,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import type { UserRole } from '../../types/erp';
import type { ProductItemRecord } from '../../../server/routes/products';
import { WarehousePage } from '../business-management/WarehousePage';
import { StockAdjustmentPanel } from './StockAdjustmentPanel';
import { StockReceiptIssuePanel } from './StockReceiptIssuePanel';
import { StockTransferPanel } from './StockTransferPanel';

interface InventoryPageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
}

interface InventoryStockItem extends ProductItemRecord {
  stockQty: number;
  valuation: number;
  stockStatus: 'Non Stock' | 'Habis' | 'Menipis' | 'Tersedia' | 'Berlebih';
}

interface InventoryTransaction {
  id: string;
  date: string;
  refNo: string;
  sourceType?: string;
  type: 'IN' | 'OUT';
  sku: string;
  productName: string;
  qty: number;
  balanceAfter?: number;
  warehouse: string;
  notes: string;
}

export function InventoryPage({
  pageId,
  tenantId,
  businessId,
  userRole,
  permissions,
}: InventoryPageProps) {
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<InventoryStockItem[]>([]);
  const [activeTab, setActiveTab] = useState<'stock' | 'transactions'>('stock');
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);

  const fetchInventorySummary = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/inventory/summary?tenantId=${tenantId}&businessId=${businessId}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTransactions(data.movements || []);
      } else {
        setToast({ message: 'Gagal memuat data persediaan.', tone: 'error' });
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server persediaan.', tone: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (
      pageId === 'inv-gudang' ||
      pageId === 'inv-penyesuaian' ||
      pageId === 'inv-penerimaan' ||
      pageId === 'inv-pengeluaran' ||
      pageId === 'inv-transfer'
    ) {
      return;
    }
    fetchInventorySummary();
  }, [tenantId, businessId, pageId]);

  // If pageId is inv-gudang, render the WarehousePage component
  if (pageId === 'inv-gudang') {
    return (
      <WarehousePage
        tenantId={tenantId}
        businessId={businessId}
        userRole={userRole}
        permissions={permissions}
        onSelectBusiness={() => {}}
      />
    );
  }

  // If pageId is inv-penyesuaian, render active StockAdjustmentPanel
  if (pageId === 'inv-penyesuaian') {
    return (
      <StockAdjustmentPanel
        tenantId={tenantId}
        businessId={businessId}
        userRole={userRole}
        permissions={permissions}
      />
    );
  }

  if (pageId === 'inv-penerimaan') {
    return (
      <StockReceiptIssuePanel
        key="RECEIPT"
        mode="RECEIPT"
        tenantId={tenantId}
        businessId={businessId}
        userRole={userRole}
        permissions={permissions}
      />
    );
  }

  if (pageId === 'inv-pengeluaran') {
    return (
      <StockReceiptIssuePanel
        key="ISSUE"
        mode="ISSUE"
        tenantId={tenantId}
        businessId={businessId}
        userRole={userRole}
        permissions={permissions}
      />
    );
  }

  if (pageId === 'inv-transfer') {
    return (
      <StockTransferPanel
        tenantId={tenantId}
        businessId={businessId}
        userRole={userRole}
        permissions={permissions}
      />
    );
  }

  const getPageTitleAndBreadcrumbs = () => {
    switch (pageId) {
      case 'inv-ringkasan':
        return { title: 'Ringkasan Stok', breadcrumbs: ['Persediaan', 'Ringkasan stok'] };
      case 'inv-penerimaan':
        return { title: 'Penerimaan Stok (Goods Receipt)', breadcrumbs: ['Persediaan', 'Penerimaan stok'] };
      case 'inv-pengeluaran':
        return { title: 'Pengeluaran Stok (Goods Issue)', breadcrumbs: ['Persediaan', 'Pengeluaran stok'] };
      case 'inv-transfer':
        return { title: 'Transfer Stok Antar Gudang', breadcrumbs: ['Persediaan', 'Transfer stok'] };
      case 'inv-opname':
        return { title: 'Stok Opname Fisik', breadcrumbs: ['Persediaan', 'Stok opname'] };
      case 'inv-valuation':
        return { title: 'Stock Valuation (Nilai Persediaan)', breadcrumbs: ['Persediaan', 'Stock valuation'] };
      default:
        return { title: 'Persediaan', breadcrumbs: ['Persediaan'] };
    }
  };

  const meta = getPageTitleAndBreadcrumbs();

  const filteredItems = items.filter((p) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.businessUnit && p.businessUnit.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredTransactions = transactions.filter((tx) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        tx.productName.toLowerCase().includes(q) ||
        tx.sku.toLowerCase().includes(q) ||
        tx.refNo.toLowerCase().includes(q) ||
        tx.warehouse.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const stockColumns: DataColumn<InventoryStockItem>[] = [
    {
      key: 'image',
      header: 'Foto',
      widthClass: 'w-16',
      render: (row) =>
        row.imageUrl ? (
          <img src={row.imageUrl} alt={row.name} className="w-10 h-10 object-cover rounded-lg border border-slate-200" />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 text-[10px]">
            No Img
          </div>
        ),
    },
    {
      key: 'code',
      header: 'SKU',
      render: (row) => <CodeBadge code={row.code} />,
    },
    {
      key: 'name',
      header: 'Nama Produk / Layanan',
      render: (row) => (
        <span className="font-semibold text-slate-900">{row.name}</span>
      ),
    },
    {
      key: 'productType',
      header: 'Tipe',
      render: (row) => (
        <span
          className={`uppercase text-[11px] font-semibold px-2.5 py-1 rounded border whitespace-nowrap ${
            row.productType === 'INVENTORY_INTERNAL'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : row.productType === 'SERVICE'
              ? 'bg-sky-50 text-[#0D5C7A] border-sky-200'
              : 'bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          {row.productType === 'PHYSICAL'
            ? 'Fisik'
            : row.productType === 'SERVICE'
            ? 'Jasa'
            : 'Inventaris Internal'}
        </span>
      ),
    },
    {
      key: 'businessUnit',
      header: 'Mapping Bisnis',
      render: (row) => (
        <span className="text-xs font-medium text-[#0D5C7A]">
          {row.businessUnit || 'Belum dipetakan'}
        </span>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      render: (row) => {
        if (row.productType === 'SERVICE') {
          return <span className="text-xs font-semibold text-slate-400 italic">(Non Stock)</span>;
        }
        return (
          <span className="font-mono-tabular font-bold text-slate-900">
            {row.stockQty} <span className="text-xs font-normal text-slate-500">{row.unit || 'PCS'}</span>
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        if (row.productType === 'SERVICE' || row.stockStatus === 'Non Stock') {
          return <StatusBadge label="Non Stock" tone="neutral" />;
        }
        const tone =
          row.stockStatus === 'Habis'
            ? 'danger'
            : row.stockStatus === 'Menipis'
            ? 'warning'
            : row.stockStatus === 'Berlebih'
            ? 'info'
            : 'success';
        return <StatusBadge label={row.stockStatus} tone={tone} />;
      },
    },
  ];

  const transactionColumns: DataColumn<InventoryTransaction>[] = [
    {
      key: 'date',
      header: 'Tanggal & Waktu',
      render: (row) => <span className="text-xs text-slate-600 font-mono-tabular">{row.date}</span>,
    },
    {
      key: 'refNo',
      header: 'No. Referensi',
      render: (row) => <CodeBadge code={row.refNo} />,
    },
    {
      key: 'type',
      header: 'Tipe (In / Out)',
      render: (row) => (
        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
          row.type === 'IN' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
        }`}>
          {row.type === 'IN' ? <ArrowDownCircle className="w-3.5 h-3.5" /> : <ArrowUpCircle className="w-3.5 h-3.5" />}
          {row.type === 'IN' ? 'IN (Masuk)' : 'OUT (Keluar)'}
        </span>
      ),
    },
    {
      key: 'product',
      header: 'SKU & Nama Produk',
      render: (row) => (
        <div>
          <span className="font-semibold text-slate-900 block">{row.productName}</span>
          <span className="font-mono-tabular text-xs text-[#0D5C7A]">{row.sku}</span>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Jumlah',
      render: (row) => (
        <span className={`font-mono-tabular font-bold ${row.type === 'IN' ? 'text-emerald-600' : 'text-amber-600'}`}>
          {row.type === 'IN' ? '+' : '-'}{row.qty}
        </span>
      ),
    },
    {
      key: 'warehouse',
      header: 'Gudang',
      render: (row) => <span className="text-xs text-slate-700">{row.warehouse}</span>,
    },
    {
      key: 'notes',
      header: 'Keterangan',
      render: (row) => <span className="text-xs text-slate-500">{row.notes || '-'}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader breadcrumbs={meta.breadcrumbs} />

      <ToastBanner
        message={toast?.message || null}
        tone={toast?.tone || 'success'}
        onClose={() => setToast(null)}
      />

      {/* Top Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="w-full md:w-80 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <TextInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'stock' ? 'Cari SKU, nama produk...' : 'Cari transaksi...'}
            className="pl-9 w-full"
          />
        </div>

        <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
          Total: {activeTab === 'stock' ? filteredItems.length : filteredTransactions.length} item
        </span>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={fetchInventorySummary}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Tabs placed on the left side right above the table header */}
      {pageId === 'inv-ringkasan' && (
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            <button
              onClick={() => setActiveTab('stock')}
              className={`px-5 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'stock'
                  ? 'bg-white text-[#0D5C7A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stock
            </button>
            <button
              onClick={() => setActiveTab('transactions')}
              className={`px-5 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'transactions'
                  ? 'bg-white text-[#0D5C7A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Transaksi (In Out)
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      {pageId === 'inv-ringkasan' && activeTab === 'transactions' ? (
        <DataTable
          data={filteredTransactions}
          columns={transactionColumns}
          loading={loading}
          rowKey={(r) => r.id}
          emptyTitle="Belum ada transaksi In / Out"
          emptyDescription="Catat pergerakan masuk dan keluar barang persediaan atau lakukan penyesuaian stok di sini."
        />
      ) : (
        <DataTable
          data={filteredItems}
          columns={stockColumns}
          loading={loading}
          rowKey={(r) => r.id}
          emptyTitle="Belum ada data produk"
          emptyDescription="Tambahkan produk melalui menu Produk & Layanan untuk melihat status stok di sini."
        />
      )}
    </div>
  );
}
