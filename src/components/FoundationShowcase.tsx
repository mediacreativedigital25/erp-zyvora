import React, { useMemo, useState } from 'react';
import { Filter, Plus, RotateCcw, Eye, Check, Layers } from 'lucide-react';
import {
  BlockGrid,
  Button,
  Card,
  CheckboxField,
  CodeBadge,
  DataTable,
  Drawer,
  FormField,
  Modal,
  PageHeader,
  RadioGroup,
  SectionDivider,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from './ui';

interface SampleRow {
  id: string;
  code: string;
  title: string;
  category: string;
  amount: number;
  status: 'ACTIVE' | 'DRAFT' | 'REVIEW';
}

const SAMPLE_ROWS: SampleRow[] = [
  { id: '1', code: 'STD-001', title: 'Pola Halaman Daftar Data (List View)', category: 'Archetype', amount: 12500000, status: 'ACTIVE' },
  { id: '2', code: 'STD-002', title: 'Pola Form 12-Kolom & Validasi Inline', category: 'Forms', amount: 8400000, status: 'ACTIVE' },
  { id: '3', code: 'STD-003', title: 'Pola Slide-Over Drawer untuk Create/Edit', category: 'Overlay', amount: 4200000, status: 'REVIEW' },
  { id: '4', code: 'STD-004', title: 'Pola Kartu Ringkasan & KPI Grid', category: 'Analytics', amount: 19750000, status: 'DRAFT' },
];

export function FoundationShowcase() {
  const [activeTab, setActiveTab] = useState('archetype');
  const [underlineTab, setUnderlineTab] = useState('all');

  // Button states
  const [simLoading, setSimLoading] = useState(false);

  // Form states
  const [formCode, setFormCode] = useState('ZVR-01');
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState('SERVICE');
  const [formScheme, setFormScheme] = useState('TOP');
  const [formNotes, setFormNotes] = useState('');
  const [formAgree, setFormAgree] = useState(true);
  const [formError, setFormError] = useState('');

  // Operational Archetype states
  const [filterCat, setFilterCat] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [page, setPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState<SampleRow | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    return SAMPLE_ROWS.filter((r) => {
      if (filterCat && r.category !== filterCat) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      if (tableSearch.trim()) {
        const q = tableSearch.toLowerCase();
        return r.title.toLowerCase().includes(q) || r.code.toLowerCase().includes(q);
      }
      return true;
    });
  }, [filterCat, filterStatus, tableSearch]);

  const columns: DataColumn<SampleRow>[] = [
    {
      key: 'action',
      header: 'Aksi',
      widthClass: 'w-20',
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedRow(row);
            setModalOpen(true);
          }}
          aria-label={`Lihat ${row.code}`}
        >
          <Eye className="w-3.5 h-3.5" />
        </Button>
      ),
    },
    {
      key: 'code',
      header: 'Kode Baku',
      mono: true,
      render: (row) => <CodeBadge code={row.code} />,
    },
    {
      key: 'title',
      header: 'Komponen / Pola Standar',
      render: (row) => <span className="font-semibold text-slate-900">{row.title}</span>,
    },
    {
      key: 'category',
      header: 'Kategori',
      render: (row) => <span className="text-slate-600">{row.category}</span>,
    },
    {
      key: 'amount',
      header: 'Contoh Angka Tabular',
      align: 'right',
      mono: true,
      render: (row) => (
        <span className="font-semibold text-slate-900">
          Rp {new Intl.NumberFormat('id-ID').format(row.amount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={row.status === 'ACTIVE' ? 'success' : row.status === 'REVIEW' ? 'warning' : 'neutral'}
        />
      ),
    },
  ];

  function handleValidateForm(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError('Nama entitas wajib diisi sebelum menyimpan.');
      return;
    }
    setFormError('');
    setToast(`Validasi form "${formName}" sukses menggunakan komponen baku Zyvora UI Kit.`);
    setDrawerOpen(false);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Zyvora', 'Fondasi UI', 'UI Foundation (Styleguide)']}
        actions={
          <Button
            variant="primary"
            leftIcon={<Layers className="w-3.5 h-3.5" />}
            onClick={() => setDrawerOpen(true)}
          >
            Uji Slide-Over Drawer
          </Button>
        }
      />

      <ToastBanner message={toast} onClose={() => setToast(null)} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'archetype', label: 'Pola Halaman Baku' },
            { id: 'forms', label: 'Form & 12-Col Grid' },
            { id: 'controls', label: 'Buttons, Tabs & Badges' },
            { id: 'tokens', label: 'Tokens & Tipografi' },
          ]}
        />
      </div>

      {activeTab === 'archetype' && (
        <div className="space-y-4">
          <Card
            title="Panel Filter Standar (BlockGrid)"
            subtitle="Setiap halaman tabel memiliki panel filter yang konsisten dengan tombol Filter & Reset."
          >
            <BlockGrid cols={3}>
              <FormField label="Kategori Pola">
                <SelectInput value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
                  <option value="">-- Semua Kategori --</option>
                  <option value="Archetype">Archetype</option>
                  <option value="Forms">Forms</option>
                  <option value="Overlay">Overlay</option>
                  <option value="Analytics">Analytics</option>
                </SelectInput>
              </FormField>
              <FormField label="Status Standar">
                <SelectInput value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                  <option value="">-- Semua Status --</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="REVIEW">REVIEW</option>
                  <option value="DRAFT">DRAFT</option>
                </SelectInput>
              </FormField>
              <div className="flex items-end gap-2">
                <Button
                  variant="primary"
                  leftIcon={<Filter className="w-3.5 h-3.5" />}
                  onClick={() => setToast('Filter diterapkan.')}
                >
                  Filter
                </Button>
                <Button
                  variant="outline"
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={() => {
                    setFilterCat('');
                    setFilterStatus('');
                    setTableSearch('');
                  }}
                >
                  Reset
                </Button>
              </div>
            </BlockGrid>
          </Card>

          <div className="flex flex-wrap items-center justify-start gap-2">
            <Button
              variant="primary"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setDrawerOpen(true)}
            >
              Tambah Data
            </Button>
          </div>

          <Card
            title="DataTable Terstandar"
            subtitle="Tinggi baris seragam (42px), angka rata kanan tabular, paginasi, serta klik baris untuk detail."
            actions={
              <TextInput
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Cari dalam tabel..."
                className="w-48"
              />
            }
          >
            <DataTable
              data={filteredRows}
              columns={columns}
              rowKey={(r) => r.id}
              page={page}
              pageSize={10}
              totalItems={filteredRows.length}
              onPageChange={setPage}
              onRowClick={(row) => {
                setSelectedRow(row);
                setModalOpen(true);
              }}
              emptyTitle="Tidak ada pola yang cocok"
              emptyDescription="Coba atur ulang filter di atas untuk menampilkan kembali seluruh data."
              emptyActionLabel="Reset Filter"
              onEmptyAction={() => {
                setFilterCat('');
                setFilterStatus('');
                setTableSearch('');
              }}
            />
          </Card>
        </div>
      )}

      {activeTab === 'forms' && (
        <Card
          title="Pola Form 12-Kolom (.form__field & .form__option-group)"
          subtitle="Setiap input memiliki tinggi konsisten 38px, label tegas, hint, dan validasi error inline."
        >
          <form onSubmit={handleValidateForm} className="space-y-4">
            <BlockGrid cols={12}>
              <FormField label="Kode Referensi" hint="Monospace tabular" className="md:col-span-4">
                <TextInput mono value={formCode} onChange={(e) => setFormCode(e.target.value)} />
              </FormField>
              <FormField
                label="Nama Entitas / Pelanggan"
                required
                error={formError}
                className="md:col-span-8"
              >
                <TextInput
                  hasError={Boolean(formError)}
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Ketik nama atau kosongkan untuk menguji pesan error..."
                />
              </FormField>
              <FormField label="Lini Bisnis" className="md:col-span-6">
                <SelectInput value={formType} onChange={(e) => setFormType(e.target.value)}>
                  <option value="SERVICE">Jasa (Service)</option>
                  <option value="BOOKING">Booking Acara</option>
                  <option value="GOODS">Produk Fisik (Goods)</option>
                </SelectInput>
              </FormField>
              <FormField label="Skema Pembayaran" className="md:col-span-6">
                <div className="pt-2">
                  <RadioGroup
                    name="scheme"
                    value={formScheme}
                    onChange={setFormScheme}
                    options={[
                      { value: 'DP', label: 'DP (Down Payment)' },
                      { value: 'TOP', label: 'TOP (Termin)' },
                      { value: 'FULL', label: 'Lunas Penuh' },
                    ]}
                  />
                </div>
              </FormField>
              <FormField label="Catatan Tambahan" className="md:col-span-12">
                <TextareaInput
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Instruksi operasional atau alamat lengkap..."
                />
              </FormField>
            </BlockGrid>

            <SectionDivider label="Konfirmasi" />

            <div className="flex flex-wrap items-center justify-between gap-4">
              <CheckboxField
                label="Aktifkan sinkronisasi antar-cabang"
                description="Opsi checkbox standar dengan deskripsi pendukung."
                checked={formAgree}
                onChange={setFormAgree}
              />
              <Button type="submit" variant="primary" leftIcon={<Check className="w-3.5 h-3.5" />}>
                Validasi &amp; Simpan Form
              </Button>
            </div>
          </form>
        </Card>
      )}

      {activeTab === 'controls' && (
        <BlockGrid cols={2}>
          <Card title="Varian Tombol (Base + Modifier)">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary Action</Button>
                <Button variant="secondary">Secondary Soft</Button>
                <Button variant="outline">Outline Neutral</Button>
                <Button variant="ghost">Ghost Action</Button>
                <Button variant="danger">Danger / Delete</Button>
              </div>
              <SectionDivider label="Standar Ukuran (8px × 12px) & Loading State" />
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary">Standar Baku (8px × 12px)</Button>
                <Button variant="outline">Aksi Sekunder (8px × 12px)</Button>
                <Button
                  variant="primary"
                  loading={simLoading}
                  onClick={() => {
                    setSimLoading(true);
                    setTimeout(() => setSimLoading(false), 1200);
                  }}
                >
                  {simLoading ? 'Memproses...' : 'Klik Uji Loading'}
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Status Badges, Code Badges & Tabs">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <CodeBadge code="SO00420261100001" />
                <CodeBadge code="QPMR9" />
                <StatusBadge label="OPEN / SERVICE" tone="info" />
                <StatusBadge label="PAID / APPROVED" tone="success" />
                <StatusBadge label="PARTIAL DP" tone="warning" />
                <StatusBadge label="OVERDUE" tone="danger" />
              </div>
              <SectionDivider label="Variasi Underline Tabs" />
              <Tabs
                variant="underline"
                activeTab={underlineTab}
                onChange={setUnderlineTab}
                tabs={[
                  { id: 'all', label: 'Semua', count: 24 },
                  { id: 'open', label: 'Terbuka', count: 8 },
                  { id: 'done', label: 'Selesai', count: 16 },
                ]}
              />
            </div>
          </Card>
        </BlockGrid>
      )}

      {activeTab === 'tokens' && (
        <BlockGrid cols={2}>
          <Card title="Palet Warna 60-30-10">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-lg bg-[#F4F7FA] border border-slate-200">
                <span className="font-semibold">60% Canvas Netral</span>
                <span className="font-mono-tabular">#F4F7FA</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-white border border-slate-200">
                <span className="font-semibold">30% Surface &amp; Hairline Border</span>
                <span className="font-mono-tabular">#FFFFFF / #E2E8F0</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-[#0D5C7A] text-white">
                <span className="font-semibold">10% Primary Accent (Zyvora Teal)</span>
                <span className="font-mono-tabular">#0D5C7A</span>
              </div>
            </div>
          </Card>

          <Card title="Hierarki Tipografi & Angka Tabular">
            <div className="space-y-3">
              <div>
                <span className="text-[11px] text-slate-400 block">Display / Page Title (Plus Jakarta Sans Bold)</span>
                <p className="text-lg font-bold text-slate-900">Zyvora Enterprise Resource Planning</p>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Body &amp; Table Text (12px–14px)</span>
                <p className="text-xs text-slate-600">
                  Seluruh teks isi tabel dan formulir memakai ukuran standar yang nyaman dibaca dalam durasi kerja panjang.
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">Monospace Tabular (JetBrains Mono)</span>
                <p className="text-sm font-mono-tabular font-semibold text-[#0D5C7A]">
                  INV/2026/11/001 &middot; Rp 49.561.500 &middot; 42.8%
                </p>
              </div>
            </div>
          </Card>
        </BlockGrid>
      )}

      {/* Slide-over Drawer Demo */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Contoh Slide-Over Drawer (Create / Edit)"
        subtitle="Dipakai oleh semua modul agar user tetap melihat konteks tabel di belakang."
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setDrawerOpen(false);
                setToast('Simulasi simpan dari Slide-Over Drawer berhasil.');
              }}
            >
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField label="Nama Item / Dokumen" required>
            <TextInput placeholder="Masukkan nama item..." />
          </FormField>
          <FormField label="Tipe">
            <SelectInput>
              <option>Jasa (Service)</option>
              <option>Booking</option>
              <option>Produk Fisik (Goods)</option>
            </SelectInput>
          </FormField>
          <FormField label="Keterangan">
            <TextareaInput placeholder="Catatan opsional..." />
          </FormField>
        </div>
      </Drawer>

      {/* Modal Demo */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Detail Pola — ${selectedRow?.code ?? ''}`}
        subtitle={selectedRow?.title}
        footer={
          <Button variant="primary" onClick={() => setModalOpen(false)}>
            Tutup
          </Button>
        }
      >
        {selectedRow && (
          <div className="space-y-2 text-xs">
            <p>
              Kategori: <strong>{selectedRow.category}</strong>
            </p>
            <p>
              Status: <StatusBadge label={selectedRow.status} tone="info" />
            </p>
            <p className="text-slate-600 pt-2">
              Modal terstandar ini otomatis mendukung tombol Escape dan klik area luar untuk menutup.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
