import React, { useMemo, useState } from 'react';
import { Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  BlockGrid,
  Button,
  Card,
  CodeBadge,
  DataTable,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../../ui';
import {
  getLabelFromOptions,
  getStatusLegalitasTone,
  getStatusVerifikasiTone,
  JENIS_BADAN_USAHA_OPTIONS,
  NEGARA_OPTIONS,
  STATUS_LEGALITAS_OPTIONS,
  STATUS_VERIFIKASI_OPTIONS,
} from './legalOptions';
import type { LegalEntityRecord } from '../../../types/erp';

export function EntityInformationListPage({
  businessId,
  entities,
  loading,
  onCreateNew,
  onViewDetail,
  onEditEntity,
  onRefresh,
}: {
  businessId: string;
  entities: LegalEntityRecord[];
  loading: boolean;
  onCreateNew: () => void;
  onViewDetail: (id: string) => void;
  onEditEntity: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState<LegalEntityRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const filtered = useMemo(() => {
    return entities.filter((item) => {
      if (filterJenis && item.jenisBadanUsaha !== filterJenis) return false;
      if (filterStatus && item.statusPerusahaan !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.kodeBadanUsaha.toLowerCase().includes(q) ||
          item.namaLegalPerusahaan.toLowerCase().includes(q) ||
          item.namaTampilan.toLowerCase().includes(q) ||
          item.npwp.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entities, filterJenis, filterStatus, search]);

  const pageSize = 10;
  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/legal-entities/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { 'x-tenant-id': businessId },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Gagal menghapus Legal Entity.');
      await onRefresh();
      setDeleteTarget(null);
      setToast({ tone: 'success', message: payload.message || 'Legal Entity dihapus.' });
    } catch (err) {
      setToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghapus.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns: DataColumn<LegalEntityRecord>[] = [
    {
      key: 'actions',
      header: 'Aksi',
      widthClass: 'w-32',
      render: (row) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Lihat Detail"
            onClick={() => onViewDetail(row.id)}
          >
            <Eye className="w-3.5 h-3.5 text-[#0D5C7A]" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Edit Legal Entity"
            onClick={() => onEditEntity(row.id)}
          >
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title="Hapus Legal Entity"
            onClick={() => setDeleteTarget(row)}
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
          </Button>
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Kode Badan Usaha',
      mono: true,
      render: (row) => <CodeBadge code={row.kodeBadanUsaha} />,
    },
    {
      key: 'name',
      header: 'Nama Legal & Tampilan',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.namaLegalPerusahaan}</p>
          <p className="text-[11px] text-slate-500">{row.namaTampilan || '-'}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Jenis & Negara',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium text-slate-800">
            {getLabelFromOptions(JENIS_BADAN_USAHA_OPTIONS, row.jenisBadanUsaha)}
          </p>
          <p className="text-[11px] text-slate-500">
            {getLabelFromOptions(NEGARA_OPTIONS, row.negara)}
          </p>
        </div>
      ),
    },
    {
      key: 'tax',
      header: 'NPWP & PKP',
      mono: true,
      render: (row) => (
        <div className="space-y-0.5">
          <p className="text-slate-800">{row.npwp || '-'}</p>
          <p className="text-[11px] font-sans text-slate-500">
            {row.statusPkp === 'PKP' ? 'PKP' : 'Non-PKP'} • {row.addresses.length} Alamat
          </p>
        </div>
      ),
    },
    {
      key: 'verification',
      header: 'Legalitas & Verifikasi',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge
            label={getLabelFromOptions(STATUS_LEGALITAS_OPTIONS, row.statusLegalitas)}
            tone={getStatusLegalitasTone(row.statusLegalitas)}
          />
          <StatusBadge
            label={getLabelFromOptions(STATUS_VERIFIKASI_OPTIONS, row.statusVerifikasi)}
            tone={getStatusVerifikasiTone(row.statusVerifikasi)}
          />
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status Perusahaan',
      render: (row) => (
        <StatusBadge
          label={row.statusPerusahaan}
          tone={
            row.statusPerusahaan === 'ACTIVE'
              ? 'success'
              : row.statusPerusahaan === 'DORMANT'
              ? 'warning'
              : 'neutral'
          }
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={['Zyvora', 'Business Management', 'Legal Entities', 'Entity Information']}
      />

      <ToastBanner
        tone={toast?.tone}
        message={toast?.message ?? null}
        onClose={() => setToast(null)}
      />

      <Card>
        <BlockGrid cols={12}>
          <FormField label="Pencarian" htmlFor="le-list-search" className="md:col-span-5">
            <TextInput
              id="le-list-search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari kode badan usaha, nama perusahaan, NPWP..."
            />
          </FormField>

          <FormField label="Jenis Badan Usaha" htmlFor="le-list-jenis" className="md:col-span-4">
            <SelectInput
              id="le-list-jenis"
              value={filterJenis}
              onChange={(e) => {
                setFilterJenis(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Jenis</option>
              {JENIS_BADAN_USAHA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Status Perusahaan" htmlFor="le-list-status" className="md:col-span-3">
            <SelectInput
              id="le-list-status"
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="DORMANT">Dormant</option>
            </SelectInput>
          </FormField>
        </BlockGrid>

        {(search || filterJenis || filterStatus) && (
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={() => {
                setSearch('');
                setFilterJenis('');
                setFilterStatus('');
                setPage(1);
              }}
            >
              Reset Filter
            </Button>
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-start gap-2">
        <Button
          type="button"
          variant="primary"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={onCreateNew}
        >
          Add Legal Entity
        </Button>
      </div>

      <Card noPadding>
        <div className="p-4">
          <DataTable
            data={pagedRows}
            columns={columns}
            rowKey={(row) => row.id}
            loading={loading}
            onRowClick={(row) => onViewDetail(row.id)}
            emptyTitle="Belum ada Legal Entity"
            emptyDescription="Tambahkan badan usaha baru untuk mulai mengelola identitas legal, akta, pajak, perizinan, alamat, pengurus, dan dokumen."
            emptyActionLabel="Add Legal Entity"
            onEmptyAction={onCreateNew}
            page={page}
            pageSize={pageSize}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </div>
      </Card>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Legal Entity"
        maxWidth="max-w-md"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button type="button" variant="danger" loading={deleting} onClick={confirmDelete}>
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600 leading-relaxed">
          Anda yakin ingin menghapus{' '}
          <strong className="text-slate-900">{deleteTarget?.namaLegalPerusahaan}</strong> (
          {deleteTarget?.kodeBadanUsaha})?
        </p>
      </Modal>
    </div>
  );
}
