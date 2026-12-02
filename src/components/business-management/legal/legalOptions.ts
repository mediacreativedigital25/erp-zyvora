import type {
  JenisAlamat,
  JenisBadanUsaha,
  StatusLegalitas,
  StatusVerifikasi,
} from '../../../types/erp';

export const JENIS_BADAN_USAHA_OPTIONS: { value: JenisBadanUsaha; label: string }[] = [
  { value: 'PT', label: 'PT (Perseroan Terbatas)' },
  { value: 'CV', label: 'CV (Commanditaire Vennootschap)' },
  { value: 'FIRMA', label: 'Firma' },
  { value: 'PERUSAHAAN_PERSEORANGAN', label: 'Perusahaan Perseorangan' },
  { value: 'PERSEROAN_PERORANGAN', label: 'Perseroan Perorangan' },
  { value: 'YAYASAN', label: 'Yayasan' },
  { value: 'KOPERASI', label: 'Koperasi' },
  { value: 'LAINNYA', label: 'Lainnya' },
];

export const NEGARA_OPTIONS = [
  { value: 'ID', label: 'Indonesia (ID)' },
  { value: 'SG', label: 'Singapore (SG)' },
  { value: 'MY', label: 'Malaysia (MY)' },
  { value: 'TH', label: 'Thailand (TH)' },
  { value: 'VN', label: 'Vietnam (VN)' },
  { value: 'US', label: 'United States (US)' },
  { value: 'AU', label: 'Australia (AU)' },
  { value: 'OTHER', label: 'Lainnya' },
];

export const JENIS_ALAMAT_OPTIONS: { value: JenisAlamat; label: string }[] = [
  { value: 'ALAMAT_TERDAFTAR', label: 'Alamat Terdaftar' },
  { value: 'ALAMAT_PAJAK', label: 'Alamat Pajak' },
  { value: 'KANTOR_PUSAT', label: 'Kantor Pusat' },
  { value: 'KANTOR_OPERASIONAL', label: 'Kantor Operasional' },
  { value: 'ALAMAT_KORESPONDENSI', label: 'Alamat Korespondensi' },
  { value: 'ALAMAT_CABANG', label: 'Alamat Cabang' },
];

export const JABATAN_OPTIONS = [
  'Direktur Utama',
  'Direktur',
  'Komisaris Utama',
  'Komisaris',
  'Sekutu Aktif',
  'Sekutu Pasif',
  'Ketua',
  'Penanggung Jawab',
];

export const JENIS_DOKUMEN_OPTIONS = [
  { value: 'AKTA_PENDIRIAN', label: 'Akta Pendirian' },
  { value: 'AKTA_PERUBAHAN', label: 'Akta Perubahan' },
  { value: 'SK_KEMENKUMHAM', label: 'SK Kemenkumham' },
  { value: 'NPWP', label: 'Kartu NPWP / SKT Pajak' },
  { value: 'SPPKP', label: 'Surat Pengukuhan PKP (SPPKP)' },
  { value: 'NIB', label: 'Nomor Induk Berusaha (NIB)' },
  { value: 'IZIN_USAHA', label: 'Izin Usaha / Operasional' },
  { value: 'KTP_PENGURUS', label: 'KTP Pengurus / Penanggung Jawab' },
  { value: 'SURAT_KUASA', label: 'Surat Kuasa / Penunjukan' },
  { value: 'LAINNYA', label: 'Dokumen Pendukung Lainnya' },
];

export const KBLI_PRESETS = [
  '93291 - Aktivitas Event Organizer',
  '74100 - Aktivitas Perancangan Khusus',
  '77299 - Penyewaan Peralatan Pesta & Acara',
  '56210 - Jasa Boga Untuk Suatu Event Tertentu (Event Catering)',
  '74201 - Aktivitas Fotografi',
  '47919 - Perdagangan Eceran Melalui Media Untuk Berbagai Macam Barang',
  '70209 - Aktivitas Konsultasi Manajemen Lainnya',
  '62019 - Aktivitas Pemrograman Komputer Lainnya',
];

export const STATUS_LEGALITAS_OPTIONS: { value: StatusLegalitas; label: string }[] = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'MENUNGGU_VERIFIKASI', label: 'Menunggu Verifikasi' },
  { value: 'TERVERIFIKASI', label: 'Terverifikasi' },
  { value: 'AKTIF', label: 'Aktif' },
  { value: 'DITANGGUHKAN', label: 'Ditangguhkan' },
  { value: 'DIARSIPKAN', label: 'Diarsipkan' },
];

export const STATUS_VERIFIKASI_OPTIONS: { value: StatusVerifikasi; label: string }[] = [
  { value: 'BELUM_DIVERIFIKASI', label: 'Belum Diverifikasi' },
  { value: 'DALAM_PEMERIKSAAN', label: 'Dalam Pemeriksaan' },
  { value: 'VALID', label: 'Valid' },
  { value: 'PERLU_PERBAIKAN', label: 'Perlu Perbaikan' },
  { value: 'DITOLAK', label: 'Ditolak' },
];

export const INDONESIA_REGIONS: Record<
  string,
  Record<string, Record<string, string[]>>
> = {
  'DKI Jakarta': {
    'Kota Jakarta Selatan': {
      'Kebayoran Baru': ['Senayan', 'Selong', 'Gunung', 'Melawai', 'Gandaria Utara'],
      'Setiabudi': ['Karet Semanggi', 'Karet Kuningan', 'Kuningan Timur', 'Menteng Atas'],
      'Cilandak': ['Cipete Selatan', 'Gandaria Selatan', 'Lebak Bulus', 'Pondok Labu'],
    },
    'Kota Jakarta Pusat': {
      'Menteng': ['Menteng', 'Pegangsaan', 'Cikini', 'Gondangdia'],
      'Tanah Abang': ['Bendungan Hilir', 'Karet Tengsin', 'Gelora', 'Kebon Melati'],
    },
    'Kota Jakarta Barat': {
      'Grogol Petamburan': ['Tomang', 'Grogol', 'Tanjung Duren Selatan', 'Jelambar'],
      'Kebon Jeruk': ['Kebon Jeruk', 'Duri Kepa', 'Kedoya Selatan'],
    },
  },
  'Jawa Barat': {
    'Kota Depok': {
      'Beji': ['Kemiri Muka', 'Beji', 'Pondok Cina', 'Kukusan'],
      'Sukmajaya': ['Mekarjaya', 'Abadijaya', 'Baktijaya'],
      'Cinere': ['Cinere', 'Gandul', 'Pangkalan Jati'],
    },
    'Kota Bandung': {
      'Coblong': ['Dago', 'Lebak Gede', 'Sadang Serang', 'Sekeloa'],
      'Bandung Wetan': ['Cihapit', 'Citarum', 'Tamansari'],
    },
    'Kota Bekasi': {
      'Bekasi Selatan': ['Pekayon Jaya', 'Kayuringin Jaya', 'Marga Jaya'],
      'Bekasi Barat': ['Kota Baru', 'Bintara', 'Kranji'],
    },
  },
  'Banten': {
    'Kota Tangerang Selatan': {
      'Serpong': ['BSD / Rawa Buntu', 'Lengkong Gudang', 'Ciater'],
      'Pondok Aren': ['Pondok Jaya', 'Jurang Mangu Barat', 'Bintaro'],
    },
    'Kota Tangerang': {
      'Tangerang': ['Sukarasa', 'Sukasari', 'Babakan'],
      'Karawaci': ['Karawaci', 'Cimone', 'Bojong Jaya'],
    },
  },
  'Jawa Tengah': {
    'Kota Semarang': {
      'Semarang Tengah': ['Pandansari', 'Sekayu', 'Pekunden'],
      'Banyumanik': ['Srondol Wetan', 'Padangsari', 'Ngesrep'],
    },
    'Kota Surakarta': {
      'Banjarsari': ['Manahan', 'Keprabon', 'Mangkubumen'],
    },
  },
  'Jawa Timur': {
    'Kota Surabaya': {
      'Gubeng': ['Airlangga', 'Kertajaya', 'Mojo'],
      'Tegalsari': ['Dr. Soetomo', 'Keputran', 'Tegalsari'],
    },
    'Kota Malang': {
      'Klojen': ['Oro-Oro Dowo', 'Kauman', 'Samaan'],
    },
  },
  'Bali': {
    'Kota Denpasar': {
      'Denpasar Selatan': ['Sanur', 'Renon', 'Panjer'],
      'Denpasar Barat': ['Dauh Puri', 'Padangsambian'],
    },
    'Kabupaten Badung': {
      'Kuta Utara': ['Canggu', 'Kerobokan', 'Tibubeneng'],
      'Kuta Selatan': ['Jimbaran', 'Ungasan', 'Benoa'],
    },
  },
  'DI Yogyakarta': {
    'Kabupaten Sleman': {
      'Depok': ['Caturtunggal', 'Condongcatur', 'Maguwoharjo'],
    },
  },
  'Sumatera Utara': {
    'Kota Medan': {
      'Medan Petisah': ['Petisah Tengah', 'Sei Sikambing D'],
      'Medan Polonia': ['Madras Hulu', 'Polonia'],
    },
  },
};

export const COUNTRY_REGIONS: Record<
  string,
  Record<string, Record<string, Record<string, string[]>>>
> = {
  ID: INDONESIA_REGIONS,
  SG: {
    'Central Region': {
      'Central Area': {
        Downtown: ['Marina Bay', 'Raffles Place', 'Tanjong Pagar'],
        Orchard: ['Tanglin', 'Somerset', 'Newton'],
      },
    },
    'East Region': {
      'Tampines': {
        'Tampines Central': ['Tampines East', 'Tampines West', 'Simei'],
      },
    },
  },
  MY: {
    'Wilayah Persekutuan': {
      'Kuala Lumpur': {
        'Bukit Bintang': ['KLCC', 'Imbi', 'Pavilion'],
        Bangsar: ['Bangsar Baru', 'Pantai Baru'],
      },
    },
    Selangor: {
      'Petaling Jaya': {
        Damansara: ['Damansara Utama', 'Mutiara Damansara', 'Bandar Utama'],
      },
    },
  },
  TH: {
    Bangkok: {
      PathumWan: {
        Lumphini: ['Siam', 'Ratchaprasong', 'Ploenchit'],
      },
    },
  },
  VN: {
    'Ho Chi Minh City': {
      'District 1': {
        'Ben Nghe': ['Dong Khoi', 'Nguyen Hue'],
      },
    },
  },
  US: {
    California: {
      'Los Angeles County': {
        'Los Angeles': ['Downtown LA', 'Hollywood', 'Beverly Grove'],
      },
    },
  },
  AU: {
    'New South Wales': {
      Sydney: {
        'City of Sydney': ['CBD', 'Surry Hills', 'Darlinghurst'],
      },
    },
  },
};

export const MASTER_WILAYAH_COUNTRY_OPTIONS = NEGARA_OPTIONS.filter(
  (opt) => opt.value !== 'OTHER' && Boolean(COUNTRY_REGIONS[opt.value])
);

export function getRegionDropdownOptions(region: {
  negara?: string;
  provinsi?: string;
  kabupatenKota?: string;
  kecamatan?: string;
}) {
  const countryCode = String(region.negara || '').trim().toUpperCase();
  const provinceMap = COUNTRY_REGIONS[countryCode] || {};
  const provinces = Object.keys(provinceMap);

  const prov = String(region.provinsi || '').trim();
  const cityMap = prov && provinceMap[prov] ? provinceMap[prov] : {};
  const cities = Object.keys(cityMap);

  const city = String(region.kabupatenKota || '').trim();
  const districtMap = city && cityMap[city] ? cityMap[city] : {};
  const districts = Object.keys(districtMap);

  const dist = String(region.kecamatan || '').trim();
  const villages = dist && Array.isArray(districtMap[dist]) ? districtMap[dist] : [];

  return { provinces, cities, districts, villages };
}

export function validateRegionHierarchy(region: {
  negara?: string;
  provinsi?: string;
  kabupatenKota?: string;
  kecamatan?: string;
  kelurahanDesa?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const negara = String(region.negara || '').trim().toUpperCase();
  const provinsi = String(region.provinsi || '').trim();
  const kabupatenKota = String(region.kabupatenKota || '').trim();
  const kecamatan = String(region.kecamatan || '').trim();
  const kelurahanDesa = String(region.kelurahanDesa || '').trim();

  if (!negara) {
    errors.negara = 'Negara wajib dipilih dari master wilayah.';
    return errors;
  }
  const provinceMap = COUNTRY_REGIONS[negara];
  if (!provinceMap) {
    errors.negara = 'Negara tidak terdaftar pada referensi master wilayah.';
    return errors;
  }

  if (!provinsi) {
    errors.provinsi = 'Provinsi wajib dipilih.';
    return errors;
  }
  const cityMap = provinceMap[provinsi];
  if (!cityMap) {
    errors.provinsi = 'Provinsi tidak sesuai dengan referensi master wilayah untuk negara ini.';
    return errors;
  }

  if (!kabupatenKota) {
    errors.kabupatenKota = 'Kabupaten / Kota wajib dipilih.';
    return errors;
  }
  const districtMap = cityMap[kabupatenKota];
  if (!districtMap) {
    errors.kabupatenKota = 'Kabupaten / Kota tidak sesuai dengan Provinsi yang dipilih.';
    return errors;
  }

  if (!kecamatan) {
    errors.kecamatan = 'Kecamatan wajib dipilih.';
    return errors;
  }
  const villages = districtMap[kecamatan];
  if (!villages) {
    errors.kecamatan = 'Kecamatan tidak sesuai dengan Kabupaten / Kota yang dipilih.';
    return errors;
  }

  if (!kelurahanDesa) {
    errors.kelurahanDesa = 'Desa / Kelurahan wajib dipilih.';
    return errors;
  }
  if (!villages.includes(kelurahanDesa)) {
    errors.kelurahanDesa = 'Desa / Kelurahan tidak sesuai dengan Kecamatan yang dipilih.';
  }

  return errors;
}

export function getLabelFromOptions<T extends string>(
  options: { value: T; label: string }[],
  value: string
): string {
  return options.find((o) => o.value === value)?.label || value || '-';
}

export function getStatusLegalitasTone(
  status: StatusLegalitas
): 'neutral' | 'warning' | 'info' | 'success' | 'danger' {
  switch (status) {
    case 'AKTIF':
    case 'TERVERIFIKASI':
      return 'success';
    case 'MENUNGGU_VERIFIKASI':
      return 'warning';
    case 'DITANGGUHKAN':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function getStatusVerifikasiTone(
  status: StatusVerifikasi
): 'neutral' | 'warning' | 'info' | 'success' | 'danger' {
  switch (status) {
    case 'VALID':
      return 'success';
    case 'DALAM_PEMERIKSAAN':
      return 'info';
    case 'PERLU_PERBAIKAN':
      return 'warning';
    case 'DITOLAK':
      return 'danger';
    default:
      return 'neutral';
  }
}
