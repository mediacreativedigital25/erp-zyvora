import { Router, type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getBusinessIdentity } from './businessIdentity';
import { formatMasterCode, nextMasterCode } from '../utils/codeGenerator';
import { getCachedPgStore, hydratePgStore, persistPgStore } from '../utils/pgStoreSync';

export interface FileAttachment {
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  storageProvider?: 'R2' | 'LOCAL';
  objectKey?: string;
  bucket?: string;
  viewUrl?: string;
  previewUrl?: string;
}

export type JenisBadanUsaha =
  | 'PT'
  | 'CV'
  | 'FIRMA'
  | 'PERUSAHAAN_PERSEORANGAN'
  | 'PERSEROAN_PERORANGAN'
  | 'YAYASAN'
  | 'KOPERASI'
  | 'LAINNYA';

export type StatusPerusahaan = 'ACTIVE' | 'INACTIVE' | 'DORMANT';
export type StatusPkp = 'PKP' | 'NON_PKP';
export type StatusRegistrasiPajak = 'REGISTERED' | 'PENDING' | 'EXEMPT' | 'SUSPENDED';
export type StatusNib = 'AKTIF' | 'DALAM_PROSES' | 'DIBEKUKAN' | 'TIDAK_BERLAKU' | '';
export type JenisAlamat =
  | 'ALAMAT_TERDAFTAR'
  | 'ALAMAT_PAJAK'
  | 'KANTOR_PUSAT'
  | 'KANTOR_OPERASIONAL'
  | 'ALAMAT_KORESPONDENSI'
  | 'ALAMAT_CABANG';
export type StatusAlamat = 'AKTIF' | 'TIDAK_AKTIF';
export type StatusLegalitas =
  | 'DRAFT'
  | 'MENUNGGU_VERIFIKASI'
  | 'TERVERIFIKASI'
  | 'AKTIF'
  | 'DITANGGUHKAN'
  | 'DIARSIPKAN';
export type StatusVerifikasi =
  | 'BELUM_DIVERIFIKASI'
  | 'DALAM_PEMERIKSAAN'
  | 'VALID'
  | 'PERLU_PERBAIKAN'
  | 'DITOLAK';

export interface LegalEntityAddress {
  id: string;
  jenisAlamat: JenisAlamat;
  labelAlamat: string;
  negara: string;
  provinsi: string;
  kabupatenKota: string;
  kecamatan: string;
  kelurahanDesa: string;
  kodePos: string;
  alamatLengkap: string;
  statusAlamat: StatusAlamat;
  alamatUtama: boolean;
}

export interface LegalEntityOfficer {
  id: string;
  namaLengkap: string;
  jabatan: string;
  nik: string;
  email: string;
  nomorTelepon: string;
  tanggalMulaiMenjabat: string;
  tanggalSelesaiMenjabat: string;
  dokumenPendukung: FileAttachment | null;
}

export interface LegalEntityDocument {
  id: string;
  namaDokumen: string;
  jenisDokumen: string;
  nomorDokumen: string;
  tanggalTerbit: string;
  tanggalKedaluwarsa: string;
  fileDokumen: FileAttachment | null;
  keterangan: string;
  statusVerifikasi: StatusVerifikasi;
}

export interface LegalEntityRecord {
  id: string;
  businessId: string;
  kodeBadanUsaha: string;
  namaLegalPerusahaan: string;
  namaTampilan: string;
  jenisBadanUsaha: JenisBadanUsaha;
  negara: string;
  tanggalPendirian: string;
  statusPerusahaan: StatusPerusahaan;
  emailPerusahaan: string;
  nomorTelepon: string;
  website: string;
  nomorAktaPendirian: string;
  tanggalAktaPendirian: string;
  namaNotaris: string;
  kotaNotaris: string;
  nomorSkKemenkumham: string;
  tanggalSkKemenkumham: string;
  nomorAktaPerubahanTerakhir: string;
  tanggalAktaPerubahanTerakhir: string;
  dokumenAkta: FileAttachment | null;
  dokumenSk: FileAttachment | null;
  npwp: string;
  namaWajibPajak: string;
  statusPkp: StatusPkp;
  nomorPengukuhanPkp: string;
  tanggalPengukuhanPkp: string;
  kppTerdaftar: string;
  nitku: string;
  statusRegistrasiPajak: StatusRegistrasiPajak;
  alamatPajakId: string;
  nomorNib: string;
  tanggalTerbitNib: string;
  statusNib: StatusNib;
  kbliUtama: string;
  kbliTambahan: string[];
  nomorIzinUsaha: string;
  instansiPenerbit: string;
  dokumenPerizinan: FileAttachment | null;
  addresses: LegalEntityAddress[];
  officers: LegalEntityOfficer[];
  documents: LegalEntityDocument[];
  statusLegalitas: StatusLegalitas;
  statusVerifikasi: StatusVerifikasi;
  diverifikasiOleh: string;
  tanggalVerifikasi: string;
  catatanVerifikasi: string;
  updatedAt: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.resolve(__dirname, '../data');
const STORAGE_FILE = path.join(STORAGE_DIR, 'legal-entities.json');

function createDefaultEntities(): LegalEntityRecord[] {
  const business = getBusinessIdentity();
  const businessId = business.businessId;
  const bizCode = business.businessCode;
  const now = new Date().toISOString();

  return [
    {
      id: 'le-001-hizaki-kreasi',
      businessId,
      kodeBadanUsaha: formatMasterCode('LE', bizCode, 1, 2),
      namaLegalPerusahaan: 'PT Hizaki Kreasi Nusantara',
      namaTampilan: 'Hizaki Kreasi',
      jenisBadanUsaha: 'PT',
      negara: 'ID',
      tanggalPendirian: '2021-03-15',
      statusPerusahaan: 'ACTIVE',
      emailPerusahaan: 'finance@hizakiwedding.id',
      nomorTelepon: '+62 21-5550-1820',
      website: 'https://hizakiwedding.id',
      nomorAktaPendirian: 'No. 18',
      tanggalAktaPendirian: '2021-03-15',
      namaNotaris: 'Dr. Hendra Wijaya, S.H., M.Kn.',
      kotaNotaris: 'Jakarta Selatan',
      nomorSkKemenkumham: 'AHU-0019204.AH.01.01.2021',
      tanggalSkKemenkumham: '2021-03-18',
      nomorAktaPerubahanTerakhir: 'No. 14',
      tanggalAktaPerubahanTerakhir: '2024-06-10',
      dokumenAkta: {
        fileName: 'Akta_Pendirian_PT_Hizaki_Kreasi.pdf',
        fileSize: 1248000,
        mimeType: 'application/pdf',
        uploadedAt: now,
      },
      dokumenSk: {
        fileName: 'SK_Kemenkumham_PT_Hizaki_Kreasi.pdf',
        fileSize: 542000,
        mimeType: 'application/pdf',
        uploadedAt: now,
      },
      npwp: '0941285540012000',
      namaWajibPajak: 'PT HIZAKI KREASI NUSANTARA',
      statusPkp: 'PKP',
      nomorPengukuhanPkp: 'S-120PKP/WPJ.04/KP.0203/2022',
      tanggalPengukuhanPkp: '2022-02-14',
      kppTerdaftar: 'KPP Pratama Jakarta Selatan Satu',
      nitku: '0094128554001200000001',
      statusRegistrasiPajak: 'REGISTERED',
      alamatPajakId: 'addr-le1-pajak',
      nomorNib: '1245000389102',
      tanggalTerbitNib: '2021-04-05',
      statusNib: 'AKTIF',
      kbliUtama: '93291 - Aktivitas Event Organizer',
      kbliTambahan: ['74100 - Aktivitas Perancangan Khusus', '77299 - Penyewaan Peralatan Pesta'],
      nomorIzinUsaha: 'OSS-93291-2021-00412',
      instansiPenerbit: 'Lembaga OSS - BKPM RI',
      dokumenPerizinan: {
        fileName: 'NIB_OSS_PT_Hizaki_Kreasi.pdf',
        fileSize: 412000,
        mimeType: 'application/pdf',
        uploadedAt: now,
      },
      addresses: [
        {
          id: 'addr-le1-terdaftar',
          jenisAlamat: 'ALAMAT_TERDAFTAR',
          labelAlamat: 'Domisili Akta SCBD',
          negara: 'ID',
          provinsi: 'DKI Jakarta',
          kabupatenKota: 'Kota Jakarta Selatan',
          kecamatan: 'Kebayoran Baru',
          kelurahanDesa: 'Senayan',
          kodePos: '12190',
          alamatLengkap: 'Jl. Jend. Sudirman Kav. 52-53, Gedung SCBD Suite 12A',
          statusAlamat: 'AKTIF',
          alamatUtama: true,
        },
        {
          id: 'addr-le1-pajak',
          jenisAlamat: 'ALAMAT_PAJAK',
          labelAlamat: 'Alamat SKT & SPPKP',
          negara: 'ID',
          provinsi: 'DKI Jakarta',
          kabupatenKota: 'Kota Jakarta Selatan',
          kecamatan: 'Setiabudi',
          kelurahanDesa: 'Karet Semanggi',
          kodePos: '12930',
          alamatLengkap: 'Jl. Prof. Dr. Satrio Kav. 18, Menara Satrio Lt. 8',
          statusAlamat: 'AKTIF',
          alamatUtama: false,
        },
      ],
      officers: [
        {
          id: 'off-le1-1',
          namaLengkap: 'Iklas Padli',
          jabatan: 'Direktur Utama',
          nik: '3174011508900001',
          email: 'iklaspadli85@gmail.com',
          nomorTelepon: '+62 812-3456-7890',
          tanggalMulaiMenjabat: '2021-03-15',
          tanggalSelesaiMenjabat: '',
          dokumenPendukung: null,
        },
      ],
      documents: [
        {
          id: 'doc-le1-1',
          namaDokumen: 'Akta Pendirian & SK Kemenkumham',
          jenisDokumen: 'AKTA_PENDIRIAN',
          nomorDokumen: 'AHU-0019204.AH.01.01.2021',
          tanggalTerbit: '2021-03-18',
          tanggalKedaluwarsa: '',
          fileDokumen: {
            fileName: 'Bundel_Akta_SK_Hizaki_Kreasi.pdf',
            fileSize: 1620000,
            mimeType: 'application/pdf',
            uploadedAt: now,
          },
          keterangan: 'Dokumen legalitas utama sesuai akta notaris',
          statusVerifikasi: 'VALID',
        },
      ],
      statusLegalitas: 'TERVERIFIKASI',
      statusVerifikasi: 'VALID',
      diverifikasiOleh: 'Iklas Padli',
      tanggalVerifikasi: now,
      catatanVerifikasi: 'Seluruh dokumen akta, NPWP 16 digit, NITKU, dan NIB telah diverifikasi.',
      updatedAt: now,
    },
    {
      id: 'le-002-hizaki-dekor',
      businessId,
      kodeBadanUsaha: formatMasterCode('LE', bizCode, 2, 2),
      namaLegalPerusahaan: 'CV Hizaki Dekorasi Utama',
      namaTampilan: 'Hizaki Dekor',
      jenisBadanUsaha: 'CV',
      negara: 'ID',
      tanggalPendirian: '2023-08-20',
      statusPerusahaan: 'ACTIVE',
      emailPerusahaan: 'dekor@hizakiwedding.id',
      nomorTelepon: '+62 812-9001-3344',
      website: '',
      nomorAktaPendirian: 'No. 08',
      tanggalAktaPendirian: '2023-08-20',
      namaNotaris: 'Siti Rahmawati, S.H., M.Kn.',
      kotaNotaris: 'Kota Depok',
      nomorSkKemenkumham: 'AHU-0041299-AH.01.14 Tahun 2023',
      tanggalSkKemenkumham: '2023-08-24',
      nomorAktaPerubahanTerakhir: '',
      tanggalAktaPerubahanTerakhir: '',
      dokumenAkta: null,
      dokumenSk: null,
      npwp: '842901125014000',
      namaWajibPajak: 'CV HIZAKI DEKORASI UTAMA',
      statusPkp: 'NON_PKP',
      nomorPengukuhanPkp: '',
      tanggalPengukuhanPkp: '',
      kppTerdaftar: 'KPP Pratama Depok Cimanggis',
      nitku: '',
      statusRegistrasiPajak: 'REGISTERED',
      alamatPajakId: 'addr-le2-ops',
      nomorNib: '2008230091451',
      tanggalTerbitNib: '2023-08-28',
      statusNib: 'AKTIF',
      kbliUtama: '74100 - Aktivitas Perancangan Khusus',
      kbliTambahan: [],
      nomorIzinUsaha: 'OSS-74100-2023-01821',
      instansiPenerbit: 'Lembaga OSS - BKPM RI',
      dokumenPerizinan: null,
      addresses: [
        {
          id: 'addr-le2-ops',
          jenisAlamat: 'KANTOR_OPERASIONAL',
          labelAlamat: 'Workshop Depok',
          negara: 'ID',
          provinsi: 'Jawa Barat',
          kabupatenKota: 'Kota Depok',
          kecamatan: 'Beji',
          kelurahanDesa: 'Kemiri Muka',
          kodePos: '16423',
          alamatLengkap: 'Jl. Margonda Raya No. 210',
          statusAlamat: 'AKTIF',
          alamatUtama: true,
        },
      ],
      officers: [
        {
          id: 'off-le2-1',
          namaLengkap: 'Iklas Padli',
          jabatan: 'Sekutu Aktif',
          nik: '',
          email: 'dekor@hizakiwedding.id',
          nomorTelepon: '+62 812-9001-3344',
          tanggalMulaiMenjabat: '2023-08-20',
          tanggalSelesaiMenjabat: '',
          dokumenPendukung: null,
        },
      ],
      documents: [],
      statusLegalitas: 'MENUNGGU_VERIFIKASI',
      statusVerifikasi: 'BELUM_DIVERIFIKASI',
      diverifikasiOleh: '',
      tanggalVerifikasi: '',
      catatanVerifikasi: '',
      updatedAt: now,
    },
  ];
}

let memoryStore: LegalEntityRecord[] | null = null;

function readEntitiesLocalOrSeed(): LegalEntityRecord[] {
  const bizCode = getBusinessIdentity().businessCode;
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const raw = fs.readFileSync(STORAGE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.length > 0 &&
        typeof parsed[0].namaLegalPerusahaan === 'string' &&
        Array.isArray(parsed[0].addresses)
      ) {
        return parsed as LegalEntityRecord[];
      }
      void bizCode;
    }
  } catch {
    // Fallback to clean default seed
  }
  const seeded = createDefaultEntities();
  try {
    if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(seeded, null, 2), 'utf-8');
  } catch {
    // ignore
  }
  return seeded;
}

export async function hydrateLegalEntitiesStore(): Promise<void> {
  const data = await hydratePgStore<LegalEntityRecord[]>(
    'legal-entities',
    readEntitiesLocalOrSeed,
    (list) => {
      if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
      fs.writeFileSync(STORAGE_FILE, JSON.stringify(list, null, 2), 'utf-8');
    }
  );
  memoryStore = Array.isArray(data) ? data : createDefaultEntities();
}

function readEntities(): LegalEntityRecord[] {
  const cached = getCachedPgStore<LegalEntityRecord[]>('legal-entities');
  if (cached && Array.isArray(cached) && cached.length > 0) {
    memoryStore = cached;
    return cached;
  }
  if (memoryStore) return memoryStore;
  memoryStore = readEntitiesLocalOrSeed();
  return memoryStore;
}

function writeEntities(list: LegalEntityRecord[]): LegalEntityRecord[] {
  memoryStore = list;
  try {
    if (!fs.existsSync(STORAGE_DIR)) {
      fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(list, null, 2), 'utf-8');
  } catch {
    // Continue in memory if disk write is unavailable
  }
  void persistPgStore('legal-entities', list);
  return list;
}

const VALID_JENIS_BADAN_USAHA: JenisBadanUsaha[] = [
  'PT',
  'CV',
  'FIRMA',
  'PERUSAHAAN_PERSEORANGAN',
  'PERSEROAN_PERORANGAN',
  'YAYASAN',
  'KOPERASI',
  'LAINNYA',
];
const VALID_STATUS_PERUSAHAAN: StatusPerusahaan[] = ['ACTIVE', 'INACTIVE', 'DORMANT'];
const VALID_STATUS_PKP: StatusPkp[] = ['PKP', 'NON_PKP'];
const VALID_STATUS_PAJAK: StatusRegistrasiPajak[] = ['REGISTERED', 'PENDING', 'EXEMPT', 'SUSPENDED'];
const VALID_STATUS_LEGALITAS: StatusLegalitas[] = [
  'DRAFT',
  'MENUNGGU_VERIFIKASI',
  'TERVERIFIKASI',
  'AKTIF',
  'DITANGGUHKAN',
  'DIARSIPKAN',
];
const VALID_STATUS_VERIFIKASI: StatusVerifikasi[] = [
  'BELUM_DIVERIFIKASI',
  'DALAM_PEMERIKSAAN',
  'VALID',
  'PERLU_PERBAIKAN',
  'DITOLAK',
];

function sanitizePayload(
  body: Record<string, unknown>,
  existing?: LegalEntityRecord
): { fieldErrors: Record<string, string>; recordData?: Omit<LegalEntityRecord, 'id' | 'businessId' | 'kodeBadanUsaha' | 'updatedAt'> } {
  const fieldErrors: Record<string, string> = {};

  const namaLegalPerusahaan = String(body.namaLegalPerusahaan ?? '').trim();
  const namaTampilan = String(body.namaTampilan ?? '').trim();
  const jenisBadanUsaha = String(body.jenisBadanUsaha ?? '').trim().toUpperCase() as JenisBadanUsaha;
  const negara = String(body.negara ?? '').trim().toUpperCase();
  const tanggalPendirian = String(body.tanggalPendirian ?? '').trim();
  const statusPerusahaan = String(body.statusPerusahaan ?? '').trim().toUpperCase() as StatusPerusahaan;
  const emailPerusahaan = String(body.emailPerusahaan ?? '').trim();
  const nomorTelepon = String(body.nomorTelepon ?? '').trim();
  const website = String(body.website ?? '').trim();

  if (!namaLegalPerusahaan) fieldErrors.namaLegalPerusahaan = 'Nama Legal Perusahaan wajib diisi.';
  if (!VALID_JENIS_BADAN_USAHA.includes(jenisBadanUsaha)) {
    fieldErrors.jenisBadanUsaha = 'Pilih Jenis Badan Usaha yang valid.';
  }
  if (!negara) fieldErrors.negara = 'Negara wajib dipilih.';
  if (!VALID_STATUS_PERUSAHAAN.includes(statusPerusahaan)) {
    fieldErrors.statusPerusahaan = 'Status Perusahaan wajib dipilih.';
  }
  if (emailPerusahaan && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailPerusahaan)) {
    fieldErrors.emailPerusahaan = 'Format email perusahaan tidak valid.';
  }

  // Tab 2
  const nomorAktaPendirian = String(body.nomorAktaPendirian ?? '').trim();
  const tanggalAktaPendirian = String(body.tanggalAktaPendirian ?? '').trim();
  const namaNotaris = String(body.namaNotaris ?? '').trim();
  const kotaNotaris = String(body.kotaNotaris ?? '').trim();
  const nomorSkKemenkumham = String(body.nomorSkKemenkumham ?? '').trim();
  const tanggalSkKemenkumham = String(body.tanggalSkKemenkumham ?? '').trim();
  const nomorAktaPerubahanTerakhir = String(body.nomorAktaPerubahanTerakhir ?? '').trim();
  const tanggalAktaPerubahanTerakhir = String(body.tanggalAktaPerubahanTerakhir ?? '').trim();
  const dokumenAkta = (body.dokumenAkta as FileAttachment | null) ?? null;
  const dokumenSk = (body.dokumenSk as FileAttachment | null) ?? null;

  // Tab 3
  const npwpRaw = String(body.npwp ?? '').trim();
  const npwpDigits = npwpRaw.replace(/\D/g, '');
  const namaWajibPajak = String(body.namaWajibPajak ?? '').trim();
  const statusPkp = String(body.statusPkp ?? 'NON_PKP').trim().toUpperCase() as StatusPkp;
  const nomorPengukuhanPkp = String(body.nomorPengukuhanPkp ?? '').trim();
  const tanggalPengukuhanPkp = String(body.tanggalPengukuhanPkp ?? '').trim();
  const kppTerdaftar = String(body.kppTerdaftar ?? '').trim();
  const nitku = String(body.nitku ?? '').trim();
  const statusRegistrasiPajak = String(
    body.statusRegistrasiPajak ?? 'PENDING'
  )
    .trim()
    .toUpperCase() as StatusRegistrasiPajak;
  const alamatPajakId = String(body.alamatPajakId ?? '').trim();

  const isRegistered = statusRegistrasiPajak === 'REGISTERED';
  const requiresTaxId =
    isRegistered || ['PT', 'CV', 'FIRMA', 'KOPERASI'].includes(jenisBadanUsaha);

  if (!VALID_STATUS_PKP.includes(statusPkp)) {
    fieldErrors.statusPkp = 'Status PKP wajib dipilih.';
  }
  if (!VALID_STATUS_PAJAK.includes(statusRegistrasiPajak)) {
    fieldErrors.statusRegistrasiPajak = 'Status Registrasi Pajak wajib dipilih.';
  }

  if (negara === 'ID') {
    if (requiresTaxId && !npwpRaw) {
      fieldErrors.npwp = 'NPWP wajib diisi untuk badan usaha ini / status terdaftar.';
    } else if (npwpRaw && npwpDigits.length !== 15 && npwpDigits.length !== 16) {
      fieldErrors.npwp = 'NPWP Indonesia harus 16 digit (atau 15 digit format lama).';
    }
  } else if (requiresTaxId && !npwpRaw) {
    fieldErrors.npwp = 'Tax ID wajib diisi untuk status terdaftar.';
  }

  if (requiresTaxId && !namaWajibPajak) {
    fieldErrors.namaWajibPajak = 'Nama Wajib Pajak wajib diisi.';
  }

  if (statusPkp === 'PKP') {
    if (!nomorPengukuhanPkp) fieldErrors.nomorPengukuhanPkp = 'Nomor Pengukuhan PKP wajib untuk PKP.';
    if (!tanggalPengukuhanPkp) fieldErrors.tanggalPengukuhanPkp = 'Tanggal Pengukuhan PKP wajib untuk PKP.';
  }

  // Tab 4
  const nomorNib = String(body.nomorNib ?? '').trim();
  const tanggalTerbitNib = String(body.tanggalTerbitNib ?? '').trim();
  const statusNib = String(body.statusNib ?? '').trim().toUpperCase() as StatusNib;
  const kbliUtama = String(body.kbliUtama ?? '').trim();
  const kbliTambahan = Array.isArray(body.kbliTambahan)
    ? body.kbliTambahan.map((x) => String(x).trim()).filter(Boolean)
    : [];
  const nomorIzinUsaha = String(body.nomorIzinUsaha ?? '').trim();
  const instansiPenerbit = String(body.instansiPenerbit ?? '').trim();
  const dokumenPerizinan = (body.dokumenPerizinan as FileAttachment | null) ?? null;

  // Tab 5, 6, 7 arrays
  const addresses = Array.isArray(body.addresses) ? (body.addresses as LegalEntityAddress[]) : [];
  const officers = Array.isArray(body.officers) ? (body.officers as LegalEntityOfficer[]) : [];
  const documents = Array.isArray(body.documents) ? (body.documents as LegalEntityDocument[]) : [];

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  return {
    fieldErrors: {},
    recordData: {
      namaLegalPerusahaan,
      namaTampilan,
      jenisBadanUsaha,
      negara,
      tanggalPendirian,
      statusPerusahaan,
      emailPerusahaan,
      nomorTelepon,
      website,
      nomorAktaPendirian,
      tanggalAktaPendirian,
      namaNotaris,
      kotaNotaris,
      nomorSkKemenkumham,
      tanggalSkKemenkumham,
      nomorAktaPerubahanTerakhir,
      tanggalAktaPerubahanTerakhir,
      dokumenAkta,
      dokumenSk,
      npwp: negara === 'ID' ? npwpDigits : npwpRaw,
      namaWajibPajak,
      statusPkp,
      nomorPengukuhanPkp: statusPkp === 'PKP' ? nomorPengukuhanPkp : '',
      tanggalPengukuhanPkp: statusPkp === 'PKP' ? tanggalPengukuhanPkp : '',
      kppTerdaftar,
      nitku,
      statusRegistrasiPajak,
      alamatPajakId,
      nomorNib,
      tanggalTerbitNib,
      statusNib,
      kbliUtama,
      kbliTambahan,
      nomorIzinUsaha,
      instansiPenerbit,
      dokumenPerizinan,
      addresses,
      officers,
      documents,
      statusLegalitas: existing?.statusLegalitas || 'DRAFT',
      statusVerifikasi: existing?.statusVerifikasi || 'BELUM_DIVERIFIKASI',
      diverifikasiOleh: existing?.diverifikasiOleh || '',
      tanggalVerifikasi: existing?.tanggalVerifikasi || '',
      catatanVerifikasi: existing?.catatanVerifikasi || '',
    },
  };
}

export function createLegalEntitiesRouter(): Router {
  const router = Router();

  router.get('/', (req: Request, res: Response) => {
    const list = readEntities();
    const bizCode = getBusinessIdentity().businessCode;
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const jenis = String(req.query.jenis ?? '').trim().toUpperCase();
    const status = String(req.query.status ?? '').trim().toUpperCase();

    const filtered = list.filter((item) => {
      if (jenis && item.jenisBadanUsaha !== jenis) return false;
      if (status && item.statusPerusahaan !== status) return false;
      if (search) {
        return (
          item.kodeBadanUsaha.toLowerCase().includes(search) ||
          item.namaLegalPerusahaan.toLowerCase().includes(search) ||
          item.namaTampilan.toLowerCase().includes(search) ||
          item.npwp.toLowerCase().includes(search)
        );
      }
      return true;
    });

    const nextCode = nextMasterCode(
      'LE',
      bizCode,
      list.map((e) => e.kodeBadanUsaha),
      2
    );

    res.json({
      data: filtered,
      allEntities: list,
      nextCode,
    });
  });

  router.get('/next-code', (_req: Request, res: Response) => {
    const list = readEntities();
    const bizCode = getBusinessIdentity().businessCode;
    res.json({
      nextCode: nextMasterCode(
        'LE',
        bizCode,
        list.map((e) => e.kodeBadanUsaha),
        2
      ),
    });
  });

  router.post('/', (req: Request, res: Response) => {
    const list = readEntities();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { fieldErrors, recordData } = sanitizePayload(body);

    if (!recordData || Object.keys(fieldErrors).length > 0) {
      res.status(400).json({
        error: 'Periksa kembali field wajib pada form Legal Entity.',
        fieldErrors,
      });
      return;
    }

    const business = getBusinessIdentity();
    const generatedCode = nextMasterCode(
      'LE',
      business.businessCode,
      list.map((e) => e.kodeBadanUsaha),
      2
    );

    const created: LegalEntityRecord = {
      id: `le-${crypto.randomUUID().slice(0, 8)}`,
      businessId: business.businessId,
      kodeBadanUsaha: generatedCode,
      ...recordData,
      updatedAt: new Date().toISOString(),
    };

    writeEntities([created, ...list]);
    res.status(201).json({
      data: created,
      message: `Legal Entity "${created.namaLegalPerusahaan}" (${created.kodeBadanUsaha}) berhasil dibuat.`,
    });
  });

  router.put('/:id', (req: Request, res: Response) => {
    const list = readEntities();
    const idx = list.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Legal Entity tidak ditemukan.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const { fieldErrors, recordData } = sanitizePayload(body, list[idx]);

    if (!recordData || Object.keys(fieldErrors).length > 0) {
      res.status(400).json({
        error: 'Periksa kembali field wajib pada form Legal Entity.',
        fieldErrors,
      });
      return;
    }

    const updated: LegalEntityRecord = {
      ...list[idx],
      ...recordData,
      kodeBadanUsaha: list[idx].kodeBadanUsaha,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    writeEntities(list);

    res.json({
      data: updated,
      message: `Legal Entity "${updated.namaLegalPerusahaan}" berhasil diperbarui.`,
    });
  });

  // Super Admin verification confirmation endpoint on Detail view
  router.patch('/:id/verification', (req: Request, res: Response) => {
    const list = readEntities();
    const idx = list.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Legal Entity tidak ditemukan.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const statusLegalitas = String(body.statusLegalitas ?? '').trim().toUpperCase() as StatusLegalitas;
    const statusVerifikasi = String(body.statusVerifikasi ?? '').trim().toUpperCase() as StatusVerifikasi;
    const catatanVerifikasi = String(body.catatanVerifikasi ?? '').trim();
    const verifiedBy = String(body.verifiedBy ?? 'Iklas Padli').trim() || 'Iklas Padli';

    const fieldErrors: Record<string, string> = {};
    if (!VALID_STATUS_LEGALITAS.includes(statusLegalitas)) {
      fieldErrors.statusLegalitas = 'Status Legalitas tidak valid.';
    }
    if (!VALID_STATUS_VERIFIKASI.includes(statusVerifikasi)) {
      fieldErrors.statusVerifikasi = 'Status Verifikasi tidak valid.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      res.status(400).json({ error: 'Data verifikasi belum valid.', fieldErrors });
      return;
    }

    const now = new Date().toISOString();
    const updated: LegalEntityRecord = {
      ...list[idx],
      statusLegalitas,
      statusVerifikasi,
      catatanVerifikasi,
      diverifikasiOleh: verifiedBy,
      tanggalVerifikasi: now,
      updatedAt: now,
    };
    list[idx] = updated;
    writeEntities(list);

    res.json({
      data: updated,
      message: 'Status Legalitas & Verifikasi berhasil dikonfirmasi.',
    });
  });

  router.delete('/:id', (req: Request, res: Response) => {
    const list = readEntities();
    if (!list.some((e) => e.id === req.params.id)) {
      res.status(404).json({ error: 'Legal Entity tidak ditemukan.' });
      return;
    }
    if (list.length <= 1) {
      res.status(400).json({ error: 'Minimal harus ada 1 Legal Entity tersimpan.' });
      return;
    }
    writeEntities(list.filter((e) => e.id !== req.params.id));
    res.json({ message: 'Legal Entity berhasil dihapus.' });
  });

  return router;
}
