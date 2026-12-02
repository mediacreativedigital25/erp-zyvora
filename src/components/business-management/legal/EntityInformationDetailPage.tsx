import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, FileText, Landmark, Pencil, ShieldCheck } from 'lucide-react';
import {
  BlockGrid,
  Button,
  Card,
  CodeBadge,
  DataTable,
  DetailGrid,
  DetailItem,
  FormField,
  PageHeader,
  SelectInput,
  StatusBadge,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../../ui';
import {
  getLabelFromOptions,
  getStatusLegalitasTone,
  getStatusVerifikasiTone,
  JENIS_ALAMAT_OPTIONS,
  JENIS_BADAN_USAHA_OPTIONS,
  JENIS_DOKUMEN_OPTIONS,
  NEGARA_OPTIONS,
  STATUS_LEGALITAS_OPTIONS,
  STATUS_VERIFIKASI_OPTIONS,
} from './legalOptions';
import type {
  FileAttachment,
  LegalEntityAddress,
  LegalEntityDocument,
  LegalEntityOfficer,
  LegalEntityRecord,
  StatusLegalitas,
  StatusVerifikasi,
} from '../../../types/erp';

function renderAttachmentLink(file: FileAttachment | null | undefined) {
  if (!file) return <span className="text-slate-400 font-normal">-</span>;
  const href =
    file.viewUrl ||
    (file.objectKey ? `/api/files/view?key=${encodeURIComponent(file.objectKey)}` : undefined);

  if (!href) {
    return (
      <span className="inline-flex items-center gap-1.5 text-slate-800">
        <FileText className="w-3.5 h-3.5 text-[#0D5C7A] shrink-0" />
        <span className="truncate">{file.fileName}</span>
      </span>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-[#0D5C7A] hover:underline font-medium"
      onClick={(e) => e.stopPropagation()}
    >
      <FileText className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate">{file.fileName}</span>
      <ExternalLink className="w-3 h-3 shrink-0" />
    </a>
  );
}

function formatDateTime(iso: string): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function EntityInformationDetailPage({
  businessId,
  entity,
  currentUserName,
  onBack,
  onEdit,
  onRefresh,
}: {
  businessId: string;
  entity: LegalEntityRecord | undefined;
  currentUserName: string;
  onBack: () => void;
  onEdit: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [statusLegalitas, setStatusLegalitas] = useState<StatusLegalitas>(
    entity?.statusLegalitas || 'DRAFT'
  );
  const [statusVerifikasi, setStatusVerifikasi] = useState<StatusVerifikasi>(
    entity?.statusVerifikasi || 'BELUM_DIVERIFIKASI'
  );
  const [catatanVerifikasi, setCatatanVerifikasi] = useState<string>(
    entity?.catatanVerifikasi || ''
  );
  const [savingVerification, setSavingVerification] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (entity) {
      setStatusLegalitas(entity.statusLegalitas);
      setStatusVerifikasi(entity.statusVerifikasi);
      setCatatanVerifikasi(entity.catatanVerifikasi || '');
    }
  }, [entity]);

  if (!entity) return null;

  const taxAddress = entity.addresses.find((a) => a.id === entity.alamatPajakId);

  async function handleSaveVerification(e: React.FormEvent) {
    e.preventDefault();
    if (!entity) return;

    setSavingVerification(true);
    setToast(null);
    try {
      const res = await fetch(`/api/legal-entities/${entity.id}/verification`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': businessId,
        },
        body: JSON.stringify({
          statusLegalitas,
          statusVerifikasi,
          catatanVerifikasi,
          verifiedBy: currentUserName,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || 'Gagal memperbarui verifikasi.');
      await onRefresh();
      setToast({
        tone: 'success',
        message: payload.message || 'Status Legalitas & Verifikasi berhasil dikonfirmasi.',
      });
    } catch (err) {
      setToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat verifikasi.',
      });
    } finally {
      setSavingVerification(false);
    }
  }

  const addressColumns: DataColumn<LegalEntityAddress>[] = [
    {
      key: 'jenis',
      header: 'Jenis & Label',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge
            label={getLabelFromOptions(JENIS_ALAMAT_OPTIONS, row.jenisAlamat)}
            tone={row.alamatUtama ? 'success' : 'info'}
          />
          {row.labelAlamat && <span className="text-slate-600">{row.labelAlamat}</span>}
        </div>
      ),
    },
    {
      key: 'wilayah',
      header: 'Wilayah',
      render: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium text-slate-900">
            {[row.kabupatenKota, row.provinsi].filter(Boolean).join(', ')}
          </p>
          <p className="text-[11px] text-slate-500">
            {[row.kecamatan, row.kelurahanDesa, row.kodePos].filter(Boolean).join(' • ') || '-'}
          </p>
        </div>
      ),
    },
    {
      key: 'alamat',
      header: 'Alamat Lengkap',
      render: (row) => <span className="text-slate-700">{row.alamatLengkap}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge
            label={row.statusAlamat === 'AKTIF' ? 'Aktif' : 'Tidak Aktif'}
            tone={row.statusAlamat === 'AKTIF' ? 'success' : 'neutral'}
          />
          {row.alamatUtama && <StatusBadge label="Utama" tone="info" />}
        </div>
      ),
    },
  ];

  const officerColumns: DataColumn<LegalEntityOfficer>[] = [
    {
      key: 'nama',
      header: 'Nama & Jabatan',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.namaLengkap}</p>
          <p className="text-[11px] text-slate-500">{row.jabatan}</p>
        </div>
      ),
    },
    {
      key: 'nik',
      header: 'NIK',
      mono: true,
      render: (row) => <span>{row.nik || '-'}</span>,
    },
    {
      key: 'kontak',
      header: 'Email & Telepon',
      render: (row) => (
        <div className="space-y-0.5">
          <p>{row.email || '-'}</p>
          <p className="text-[11px] font-mono-tabular text-slate-500">{row.nomorTelepon || '-'}</p>
        </div>
      ),
    },
    {
      key: 'periode',
      header: 'Masa Menjabat',
      mono: true,
      render: (row) => (
        <span>
          {row.tanggalMulaiMenjabat || '-'} s/d {row.tanggalSelesaiMenjabat || 'Sekarang'}
        </span>
      ),
    },
    {
      key: 'doc',
      header: 'Dokumen Pendukung',
      render: (row) => renderAttachmentLink(row.dokumenPendukung),
    },
  ];

  const documentColumns: DataColumn<LegalEntityDocument>[] = [
    {
      key: 'nama',
      header: 'Nama & Jenis Dokumen',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.namaDokumen}</p>
          <p className="text-[11px] text-slate-500">
            {getLabelFromOptions(JENIS_DOKUMEN_OPTIONS, row.jenisDokumen)}
          </p>
        </div>
      ),
    },
    {
      key: 'nomor',
      header: 'Nomor Dokumen',
      mono: true,
      render: (row) => <span>{row.nomorDokumen || '-'}</span>,
    },
    {
      key: 'tanggal',
      header: 'Terbit / Kedaluwarsa',
      mono: true,
      render: (row) => (
        <div className="space-y-0.5">
          <p>{row.tanggalTerbit || '-'}</p>
          <p className="text-[11px] text-slate-500">{row.tanggalKedaluwarsa || 'Tanpa batas'}</p>
        </div>
      ),
    },
    {
      key: 'file',
      header: 'File Dokumen',
      render: (row) => renderAttachmentLink(row.fileDokumen),
    },
    {
      key: 'status',
      header: 'Status Verifikasi',
      render: (row) => (
        <StatusBadge
          label={getLabelFromOptions(STATUS_VERIFIKASI_OPTIONS, row.statusVerifikasi)}
          tone={getStatusVerifikasiTone(row.statusVerifikasi)}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[
          'Zyvora',
          'Business Management',
          'Legal Entities',
          { label: 'Entity Information', onClick: onBack },
          entity.kodeBadanUsaha,
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
              onClick={onBack}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              leftIcon={<Pencil className="w-3.5 h-3.5" />}
              onClick={onEdit}
            >
              Edit Entity
            </Button>
          </div>
        }
      />

      <ToastBanner
        tone={toast?.tone}
        message={toast?.message ?? null}
        onClose={() => setToast(null)}
      />

      {/* Ringkasan Atas */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CodeBadge code={entity.kodeBadanUsaha} />
                <span className="text-sm font-bold text-slate-900 truncate">
                  {entity.namaLegalPerusahaan}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {entity.namaTampilan || '-'} •{' '}
                {getLabelFromOptions(JENIS_BADAN_USAHA_OPTIONS, entity.jenisBadanUsaha)} •{' '}
                {getLabelFromOptions(NEGARA_OPTIONS, entity.negara)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={entity.statusPerusahaan}
              tone={
                entity.statusPerusahaan === 'ACTIVE'
                  ? 'success'
                  : entity.statusPerusahaan === 'DORMANT'
                  ? 'warning'
                  : 'neutral'
              }
            />
            <StatusBadge
              label={getLabelFromOptions(STATUS_LEGALITAS_OPTIONS, entity.statusLegalitas)}
              tone={getStatusLegalitasTone(entity.statusLegalitas)}
            />
            <StatusBadge
              label={getLabelFromOptions(STATUS_VERIFIKASI_OPTIONS, entity.statusVerifikasi)}
              tone={getStatusVerifikasiTone(entity.statusVerifikasi)}
            />
          </div>
        </div>
      </Card>

      {/* Tambahan Detail: Status dan Verifikasi (Konfirmasi Super Admin) */}
      <Card
        title="Status dan Verifikasi (Konfirmasi Super Admin)"
        subtitle="Status legalitas serta hasil verifikasi resmi yang dikonfirmasi oleh Super Admin."
      >
        <form onSubmit={handleSaveVerification} className="space-y-4">
          <BlockGrid cols={12}>
            <FormField label="Status Legalitas" htmlFor="det-status-legalitas" required className="md:col-span-3">
              <SelectInput
                id="det-status-legalitas"
                value={statusLegalitas}
                onChange={(e) => setStatusLegalitas(e.target.value as StatusLegalitas)}
              >
                {STATUS_LEGALITAS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Status Verifikasi" htmlFor="det-status-verifikasi" required className="md:col-span-3">
              <SelectInput
                id="det-status-verifikasi"
                value={statusVerifikasi}
                onChange={(e) => setStatusVerifikasi(e.target.value as StatusVerifikasi)}
              >
                {STATUS_VERIFIKASI_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              label="Diverifikasi Oleh"
              htmlFor="det-verified-by"
              hint="Terisi otomatis dari akun verifikator"
              className="md:col-span-3"
            >
              <TextInput
                id="det-verified-by"
                value={entity.diverifikasiOleh || `Otomatis (${currentUserName})`}
                readOnly
                className="bg-slate-50 text-slate-600 cursor-default"
              />
            </FormField>

            <FormField
              label="Tanggal Verifikasi"
              htmlFor="det-verified-at"
              hint="Timestamp otomatis saat konfirmasi"
              className="md:col-span-3"
            >
              <TextInput
                id="det-verified-at"
                value={formatDateTime(entity.tanggalVerifikasi)}
                readOnly
                mono
                className="bg-slate-50 text-slate-600 cursor-default"
              />
            </FormField>

            <FormField label="Catatan Verifikasi" htmlFor="det-catatan" className="md:col-span-12">
              <TextareaInput
                id="det-catatan"
                value={catatanVerifikasi}
                onChange={(e) => setCatatanVerifikasi(e.target.value)}
                rows={2}
                placeholder="Catatan hasil pemeriksaan atau alasan perbaikan/penolakan dari Super Admin"
              />
            </FormField>
          </BlockGrid>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
              loading={savingVerification}
            >
              Konfirmasi Status &amp; Verifikasi
            </Button>
          </div>
        </form>
      </Card>

      {/* Blok 1: Identitas Badan Usaha */}
      <Card title="Identitas Badan Usaha">
        <DetailGrid cols={12}>
          <DetailItem label="Kode Badan Usaha" value={entity.kodeBadanUsaha} mono className="md:col-span-3" />
          <DetailItem label="Nama Legal Perusahaan" value={entity.namaLegalPerusahaan} className="md:col-span-5" />
          <DetailItem label="Nama Tampilan" value={entity.namaTampilan} className="md:col-span-4" />
          <DetailItem
            label="Jenis Badan Usaha"
            value={getLabelFromOptions(JENIS_BADAN_USAHA_OPTIONS, entity.jenisBadanUsaha)}
            className="md:col-span-4"
          />
          <DetailItem
            label="Negara"
            value={getLabelFromOptions(NEGARA_OPTIONS, entity.negara)}
            className="md:col-span-4"
          />
          <DetailItem label="Tanggal Pendirian" value={entity.tanggalPendirian} mono className="md:col-span-4" />
          <DetailItem label="Email Perusahaan" value={entity.emailPerusahaan} className="md:col-span-4" />
          <DetailItem label="Nomor Telepon" value={entity.nomorTelepon} mono className="md:col-span-4" />
          <DetailItem label="Website" value={entity.website} className="md:col-span-4" />
        </DetailGrid>
      </Card>

      {/* Blok 2: Data Akta dan Pengesahan */}
      <Card title="Data Akta dan Pengesahan">
        <DetailGrid cols={12}>
          <DetailItem label="Nomor Akta Pendirian" value={entity.nomorAktaPendirian} mono className="md:col-span-3" />
          <DetailItem label="Tanggal Akta Pendirian" value={entity.tanggalAktaPendirian} mono className="md:col-span-3" />
          <DetailItem label="Nama Notaris" value={entity.namaNotaris} className="md:col-span-3" />
          <DetailItem label="Kota Notaris" value={entity.kotaNotaris} className="md:col-span-3" />
          <DetailItem label="Nomor SK Kemenkumham" value={entity.nomorSkKemenkumham} mono className="md:col-span-4" />
          <DetailItem label="Tanggal SK Kemenkumham" value={entity.tanggalSkKemenkumham} mono className="md:col-span-2" />
          <DetailItem label="Nomor Akta Perubahan Terakhir" value={entity.nomorAktaPerubahanTerakhir} mono className="md:col-span-3" />
          <DetailItem label="Tanggal Akta Perubahan Terakhir" value={entity.tanggalAktaPerubahanTerakhir} mono className="md:col-span-3" />
          <DetailItem label="Dokumen Akta (PDF)" className="md:col-span-6">
            {renderAttachmentLink(entity.dokumenAkta)}
          </DetailItem>
          <DetailItem label="Dokumen SK (PDF)" className="md:col-span-6">
            {renderAttachmentLink(entity.dokumenSk)}
          </DetailItem>
        </DetailGrid>
      </Card>

      {/* Blok 3: Informasi Perpajakan */}
      <Card title="Informasi Perpajakan">
        <DetailGrid cols={12}>
          <DetailItem label="NPWP" value={entity.npwp} mono className="md:col-span-4" />
          <DetailItem label="Nama Wajib Pajak" value={entity.namaWajibPajak} className="md:col-span-4" />
          <DetailItem label="Status PKP" className="md:col-span-4">
            <StatusBadge
              label={entity.statusPkp === 'PKP' ? 'PKP' : 'Non-PKP'}
              tone={entity.statusPkp === 'PKP' ? 'info' : 'neutral'}
            />
          </DetailItem>
          <DetailItem label="Nomor Pengukuhan PKP" value={entity.nomorPengukuhanPkp} mono className="md:col-span-4" />
          <DetailItem label="Tanggal Pengukuhan PKP" value={entity.tanggalPengukuhanPkp} mono className="md:col-span-4" />
          <DetailItem label="KPP Terdaftar" value={entity.kppTerdaftar} className="md:col-span-4" />
          <DetailItem label="NITKU" value={entity.nitku} mono className="md:col-span-4" />
          <DetailItem label="Status Registrasi Pajak" value={entity.statusRegistrasiPajak} className="md:col-span-4" />
          <DetailItem
            label="Alamat Pajak"
            value={
              taxAddress
                ? `${taxAddress.labelAlamat ? `${taxAddress.labelAlamat} — ` : ''}${taxAddress.alamatLengkap}, ${taxAddress.kabupatenKota}`
                : ''
            }
            className="md:col-span-4"
          />
        </DetailGrid>
      </Card>

      {/* Blok 4: Nomor Perizinan dan Registrasi */}
      <Card title="Nomor Perizinan dan Registrasi">
        <DetailGrid cols={12}>
          <DetailItem label="Nomor Induk Berusaha (NIB)" value={entity.nomorNib} mono className="md:col-span-4" />
          <DetailItem label="Tanggal Terbit NIB" value={entity.tanggalTerbitNib} mono className="md:col-span-4" />
          <DetailItem label="Status NIB" value={entity.statusNib} className="md:col-span-4" />
          <DetailItem label="KBLI Utama" value={entity.kbliUtama} className="md:col-span-6" />
          <DetailItem
            label="KBLI Tambahan"
            value={entity.kbliTambahan.length > 0 ? entity.kbliTambahan.join('; ') : ''}
            className="md:col-span-6"
          />
          <DetailItem label="Nomor Izin Usaha" value={entity.nomorIzinUsaha} mono className="md:col-span-4" />
          <DetailItem label="Instansi Penerbit" value={entity.instansiPenerbit} className="md:col-span-4" />
          <DetailItem label="Dokumen Perizinan" className="md:col-span-4">
            {renderAttachmentLink(entity.dokumenPerizinan)}
          </DetailItem>
        </DetailGrid>
      </Card>

      {/* Blok 5: Alamat Perusahaan */}
      <Card title="Alamat Perusahaan" noPadding>
        <div className="p-4">
          <DataTable
            data={entity.addresses}
            columns={addressColumns}
            rowKey={(r) => r.id}
            emptyTitle="Belum ada alamat perusahaan"
            emptyDescription="Klik Edit Entity untuk menambahkan Alamat Terdaftar, Alamat Pajak, atau Kantor Operasional."
          />
        </div>
      </Card>

      {/* Blok 6: Pengurus dan Penanggung Jawab */}
      <Card title="Pengurus dan Penanggung Jawab" noPadding>
        <div className="p-4">
          <DataTable
            data={entity.officers}
            columns={officerColumns}
            rowKey={(r) => r.id}
            emptyTitle="Belum ada data pengurus"
            emptyDescription="Klik Edit Entity untuk menambahkan Direktur, Komisaris, atau Penanggung Jawab."
          />
        </div>
      </Card>

      {/* Blok 7: Dokumen Perusahaan */}
      <Card title="Dokumen Perusahaan" noPadding>
        <div className="p-4">
          <DataTable
            data={entity.documents}
            columns={documentColumns}
            rowKey={(r) => r.id}
            emptyTitle="Belum ada dokumen perusahaan"
            emptyDescription="Klik Edit Entity untuk mengunggah Akta, SK, NPWP, NIB, atau dokumen legal lainnya."
          />
        </div>
      </Card>
    </div>
  );
}
