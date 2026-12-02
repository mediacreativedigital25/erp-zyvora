import React, { useEffect, useState } from 'react';
import { Search, Eye, RefreshCw, Layers } from 'lucide-react';
import {
  Modal,
  PageHeader,
  DataTable,
  Button,
  CodeBadge,
  TextInput,
  SelectInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import type { UserRole } from '../../types/erp';
import type { ProductItemRecord } from '../../../server/routes/products';

export function PriceListPage({
  tenantId,
  businessId,
  userRole,
  permissions,
}: {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
}) {
  const [products, setProducts] = useState<ProductItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [toast, setToast] = useState<string | null>(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductItemRecord | null>(null);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/products/items?tenantId=${tenantId}&businessId=${businessId}`);
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
      }
    } catch {
      setToast('Gagal memuat daftar harga.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [tenantId, businessId]);

  const filtered = products.filter((p) => {
    if (p.productType === 'INVENTORY_INTERNAL') return false;
    if (typeFilter !== 'ALL' && p.productType !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const formatIDR = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const openDetail = (row: ProductItemRecord) => {
    setSelectedProduct(row);
    setDetailModalOpen(true);
  };

  // Exact requested columns: Foto | SKU | Nama Produk / Layanan | Tipe Produk | Harga Jual | Aksi Detail
  const columns: DataColumn<ProductItemRecord>[] = [
    {
      key: 'image',
      header: 'Foto',
      widthClass: 'w-16',
      render: (row) =>
        row.imageUrl ? (
          <img
            src={row.imageUrl}
            alt={row.name}
            className="w-10 h-10 object-cover rounded-lg border border-slate-200"
          />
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
        <div>
          <span className="font-semibold text-slate-900 block">{row.name}</span>
          <span className="text-xs text-slate-500">Kategori: {row.category}</span>
        </div>
      ),
    },
    {
      key: 'productType',
      header: 'Tipe Produk',
      render: (row) => (
        <span className="uppercase text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded">
          {row.productType === 'PHYSICAL' ? 'Fisik (Barang)' : row.productType === 'SERVICE' ? 'Jasa (Layanan)' : '-'}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Harga Jual',
      render: (row) => (
        <span className="font-bold text-[#0D5C7A] text-sm">
          {formatIDR(row.price)}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Aksi Detail',
      align: 'right',
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Eye className="w-3.5 h-3.5" />}
          onClick={() => openDetail(row)}
        >
          Detail
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader breadcrumbs={['Produk & Layanan', 'Daftar Harga']} />

      <ToastBanner message={toast} onClose={() => setToast(null)} />

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[260px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <TextInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari SKU atau nama produk/layanan..."
              className="pl-9 w-full"
            />
          </div>
          <SelectInput
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-40"
          >
            <option value="ALL">Semua Tipe</option>
            <option value="PHYSICAL">Fisik (Barang)</option>
            <option value="SERVICE">Jasa (Layanan)</option>
          </SelectInput>
        </div>
        <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
          Total: {filtered.length} item
        </span>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          onClick={fetchProducts}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Table */}
      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        emptyTitle="Belum ada daftar harga"
        emptyDescription="Tambahkan produk atau layanan melalui menu Produk terlebih dahulu."
      />

      {/* Detail Modal */}
      <Modal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="Detail Harga Produk / Layanan"
        subtitle="Informasi lengkap spesifikasi dan harga jual."
        footer={
          <Button variant="primary" onClick={() => setDetailModalOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedProduct && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
              {selectedProduct.imageUrl ? (
                <img
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  className="w-16 h-16 object-cover rounded-lg border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 text-xs shrink-0">
                  No Photo
                </div>
              )}
              <div>
                <CodeBadge code={selectedProduct.code} />
                <h4 className="font-bold text-slate-900 text-base mt-1">{selectedProduct.name}</h4>
                <p className="text-xs text-slate-500">Kategori: {selectedProduct.category}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-white rounded-lg border border-slate-200">
                <span className="text-[11px] text-slate-500 uppercase font-semibold">Tipe Produk</span>
                <p className="text-sm font-bold text-slate-800 mt-0.5">
                  {selectedProduct.productType === 'PHYSICAL' ? 'Fisik (Barang)' : 'Jasa (Layanan)'}
                </p>
              </div>
              <div className="p-3 bg-white rounded-lg border border-slate-200">
                <span className="text-[11px] text-slate-500 uppercase font-semibold">Harga Jual</span>
                <p className="text-sm font-bold text-[#0D5C7A] mt-0.5">{formatIDR(selectedProduct.price)}</p>
              </div>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200">
              <span className="text-[11px] text-slate-500 uppercase font-semibold">Deskripsi / Spesifikasi</span>
              <p className="text-xs text-slate-700 mt-1 whitespace-pre-wrap leading-relaxed">
                {selectedProduct.description || 'Tidak ada deskripsi tambahan.'}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
