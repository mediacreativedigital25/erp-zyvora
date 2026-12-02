import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  BlockGrid,
  Button,
  Card,
  CheckboxField,
  DataTable,
  FormField,
  PageHeader,
  SectionDivider,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  ToggleSwitch,
  type DataColumn,
} from '../../ui';
import { FileUploadField } from './FileUploadField';
import {
  getLabelFromOptions,
  getStatusVerifikasiTone,
  INDONESIA_REGIONS,
  JABATAN_OPTIONS,
  JENIS_ALAMAT_OPTIONS,
  JENIS_BADAN_USAHA_OPTIONS,
  JENIS_DOKUMEN_OPTIONS,
  KBLI_PRESETS,
  NEGARA_OPTIONS,
  STATUS_VERIFIKASI_OPTIONS,
} from './legalOptions';
import type {
  FileAttachment,
  JenisAlamat,
  JenisBadanUsaha,
  LegalEntityAddress,
  LegalEntityDocument,
  LegalEntityOfficer,
  LegalEntityRecord,
  StatusAlamat,
  StatusNib,
  StatusPerusahaan,
  StatusPkp,
  StatusRegistrasiPajak,
  StatusVerifikasi,
} from '../../../types/erp';

type FormTabId = 'tab1' | 'tab2' | 'tab3' | 'tab4' | 'tab5' | 'tab6' | 'tab7';

const FORM_TABS: { id: FormTabId; label: string }[] = [
  { id: 'tab1', label: 'Identitas Badan Usaha' },
  { id: 'tab2', label: 'Data Akta & Pengesahan' },
  { id: 'tab3', label: 'Informasi Perpajakan' },
  { id: 'tab4', label: 'Perizinan & Registrasi' },
  { id: 'tab5', label: 'Alamat Perusahaan' },
  { id: 'tab6', label: 'Pengurus & PJ' },
  { id: 'tab7', label: 'Dokumen Perusahaan' },
];

interface EntityFormState {
  // Tab 1
  namaLegalPerusahaan: string;
  namaTampilan: string;
  jenisBadanUsaha: JenisBadanUsaha;
  negara: string;
  tanggalPendirian: string;
  statusPerusahaan: StatusPerusahaan;
  emailPerusahaan: string;
  nomorTelepon: string;
  website: string;
  // Tab 2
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
  // Tab 3
  npwp: string;
  namaWajibPajak: string;
  statusPkp: StatusPkp;
  nomorPengukuhanPkp: string;
  tanggalPengukuhanPkp: string;
  kppTerdaftar: string;
  nitku: string;
  statusRegistrasiPajak: StatusRegistrasiPajak;
  alamatPajakId: string;
  // Tab 4
  nomorNib: string;
  tanggalTerbitNib: string;
  statusNib: StatusNib;
  kbliUtama: string;
  kbliTambahan: string[];
  nomorIzinUsaha: string;
  instansiPenerbit: string;
  dokumenPerizinan: FileAttachment | null;
  // Tab 5, 6, 7
  addresses: LegalEntityAddress[];
  officers: LegalEntityOfficer[];
  documents: LegalEntityDocument[];
}

function buildInitialForm(entity?: LegalEntityRecord): EntityFormState {
  if (entity) {
    return {
      namaLegalPerusahaan: entity.namaLegalPerusahaan || '',
      namaTampilan: entity.namaTampilan || '',
      jenisBadanUsaha: entity.jenisBadanUsaha || 'PT',
      negara: entity.negara || 'ID',
      tanggalPendirian: entity.tanggalPendirian || '',
      statusPerusahaan: entity.statusPerusahaan || 'ACTIVE',
      emailPerusahaan: entity.emailPerusahaan || '',
      nomorTelepon: entity.nomorTelepon || '',
      website: entity.website || '',
      nomorAktaPendirian: entity.nomorAktaPendirian || '',
      tanggalAktaPendirian: entity.tanggalAktaPendirian || '',
      namaNotaris: entity.namaNotaris || '',
      kotaNotaris: entity.kotaNotaris || '',
      nomorSkKemenkumham: entity.nomorSkKemenkumham || '',
      tanggalSkKemenkumham: entity.tanggalSkKemenkumham || '',
      nomorAktaPerubahanTerakhir: entity.nomorAktaPerubahanTerakhir || '',
      tanggalAktaPerubahanTerakhir: entity.tanggalAktaPerubahanTerakhir || '',
      dokumenAkta: entity.dokumenAkta || null,
      dokumenSk: entity.dokumenSk || null,
      npwp: entity.npwp || '',
      namaWajibPajak: entity.namaWajibPajak || '',
      statusPkp: entity.statusPkp || 'NON_PKP',
      nomorPengukuhanPkp: entity.nomorPengukuhanPkp || '',
      tanggalPengukuhanPkp: entity.tanggalPengukuhanPkp || '',
      kppTerdaftar: entity.kppTerdaftar || '',
      nitku: entity.nitku || '',
      statusRegistrasiPajak: entity.statusRegistrasiPajak || 'REGISTERED',
      alamatPajakId: entity.alamatPajakId || '',
      nomorNib: entity.nomorNib || '',
      tanggalTerbitNib: entity.tanggalTerbitNib || '',
      statusNib: entity.statusNib || '',
      kbliUtama: entity.kbliUtama || '',
      kbliTambahan: entity.kbliTambahan || [],
      nomorIzinUsaha: entity.nomorIzinUsaha || '',
      instansiPenerbit: entity.instansiPenerbit || '',
      dokumenPerizinan: entity.dokumenPerizinan || null,
      addresses: entity.addresses || [],
      officers: entity.officers || [],
      documents: entity.documents || [],
    };
  }
  return {
    namaLegalPerusahaan: '',
    namaTampilan: '',
    jenisBadanUsaha: 'PT',
    negara: 'ID',
    tanggalPendirian: '',
    statusPerusahaan: 'ACTIVE',
    emailPerusahaan: '',
    nomorTelepon: '',
    website: '',
    nomorAktaPendirian: '',
    tanggalAktaPendirian: '',
    namaNotaris: '',
    kotaNotaris: '',
    nomorSkKemenkumham: '',
    tanggalSkKemenkumham: '',
    nomorAktaPerubahanTerakhir: '',
    tanggalAktaPerubahanTerakhir: '',
    dokumenAkta: null,
    dokumenSk: null,
    npwp: '',
    namaWajibPajak: '',
    statusPkp: 'NON_PKP',
    nomorPengukuhanPkp: '',
    tanggalPengukuhanPkp: '',
    kppTerdaftar: '',
    nitku: '',
    statusRegistrasiPajak: 'REGISTERED',
    alamatPajakId: '',
    nomorNib: '',
    tanggalTerbitNib: '',
    statusNib: '',
    kbliUtama: '',
    kbliTambahan: [],
    nomorIzinUsaha: '',
    instansiPenerbit: '',
    dokumenPerizinan: null,
    addresses: [],
    officers: [],
    documents: [],
  };
}

function emptyAddressDraft(): Omit<LegalEntityAddress, 'id'> {
  return {
    jenisAlamat: 'ALAMAT_TERDAFTAR',
    labelAlamat: '',
    negara: 'ID',
    provinsi: '',
    kabupatenKota: '',
    kecamatan: '',
    kelurahanDesa: '',
    kodePos: '',
    alamatLengkap: '',
    statusAlamat: 'AKTIF',
    alamatUtama: false,
  };
}

function emptyOfficerDraft(): Omit<LegalEntityOfficer, 'id'> {
  return {
    namaLengkap: '',
    jabatan: 'Direktur Utama',
    nik: '',
    email: '',
    nomorTelepon: '',
    tanggalMulaiMenjabat: '',
    tanggalSelesaiMenjabat: '',
    dokumenPendukung: null,
  };
}

function emptyDocumentDraft(): Omit<LegalEntityDocument, 'id'> {
  return {
    namaDokumen: '',
    jenisDokumen: 'AKTA_PENDIRIAN',
    nomorDokumen: '',
    tanggalTerbit: '',
    tanggalKedaluwarsa: '',
    fileDokumen: null,
    keterangan: '',
    statusVerifikasi: 'BELUM_DIVERIFIKASI',
  };
}

function detectTabForField(field: string): FormTabId {
  if (
    [
      'npwp',
      'namaWajibPajak',
      'statusPkp',
      'nomorPengukuhanPkp',
      'tanggalPengukuhanPkp',
      'kppTerdaftar',
      'nitku',
      'statusRegistrasiPajak',
      'alamatPajakId',
    ].includes(field)
  ) {
    return 'tab3';
  }
  if (
    [
      'nomorAktaPendirian',
      'tanggalAktaPendirian',
      'namaNotaris',
      'kotaNotaris',
      'nomorSkKemenkumham',
      'tanggalSkKemenkumham',
      'nomorAktaPerubahanTerakhir',
      'tanggalAktaPerubahanTerakhir',
    ].includes(field)
  ) {
    return 'tab2';
  }
  if (
    ['nomorNib', 'tanggalTerbitNib', 'statusNib', 'kbliUtama', 'nomorIzinUsaha', 'instansiPenerbit'].includes(
      field
    )
  ) {
    return 'tab4';
  }
  return 'tab1';
}

export function EntityInformationFormPage({
  businessId,
  businessCode,
  nextCode,
  editingEntity,
  onBack,
  onSaved,
}: {
  businessId: string;
  businessCode: string;
  nextCode: string;
  editingEntity?: LegalEntityRecord;
  onBack: () => void;
  onSaved: (saved: LegalEntityRecord) => Promise<void>;
}) {
  const isEdit = Boolean(editingEntity);
  const displayCode = editingEntity ? editingEntity.kodeBadanUsaha : nextCode;

  const [activeTab, setActiveTab] = useState<FormTabId>('tab1');
  const [form, setForm] = useState<EntityFormState>(() => buildInitialForm(editingEntity));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  // Tab 4 custom KBLI
  const [customKbliInput, setCustomKbliInput] = useState('');

  // Tab 5 address draft state
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrDraft, setAddrDraft] = useState<Omit<LegalEntityAddress, 'id'>>(emptyAddressDraft);
  const [addrErrors, setAddrErrors] = useState<Record<string, string>>({});
  const [manualRegionMode, setManualRegionMode] = useState({
    provinsi: false,
    kabupatenKota: false,
    kecamatan: false,
    kelurahanDesa: false,
  });

  // Tab 6 officer draft state
  const [showOfficerForm, setShowOfficerForm] = useState(false);
  const [editingOfficerId, setEditingOfficerId] = useState<string | null>(null);
  const [officerDraft, setOfficerDraft] = useState<Omit<LegalEntityOfficer, 'id'>>(emptyOfficerDraft);
  const [officerCustomJabatan, setOfficerCustomJabatan] = useState(false);
  const [officerErrors, setOfficerErrors] = useState<Record<string, string>>({});

  // Tab 7 document draft state
  const [showDocForm, setShowDocForm] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [docDraft, setDocDraft] = useState<Omit<LegalEntityDocument, 'id'>>(emptyDocumentDraft);
  const [docErrors, setDocErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setForm(buildInitialForm(editingEntity));
    setErrors({});
    setActiveTab('tab1');
    setShowAddressForm(false);
    setShowOfficerForm(false);
    setShowDocForm(false);
  }, [editingEntity]);

  const requiresTaxId =
    form.statusRegistrasiPajak === 'REGISTERED' ||
    ['PT', 'CV', 'FIRMA', 'KOPERASI'].includes(form.jenisBadanUsaha);

  // Cascading region options for Tab 5
  const provinsiOptions = useMemo(() => Object.keys(INDONESIA_REGIONS), []);
  const kotaOptions = useMemo(() => {
    if (addrDraft.negara !== 'ID' || !addrDraft.provinsi || !INDONESIA_REGIONS[addrDraft.provinsi]) {
      return [];
    }
    return Object.keys(INDONESIA_REGIONS[addrDraft.provinsi]);
  }, [addrDraft.negara, addrDraft.provinsi]);

  const kecamatanOptions = useMemo(() => {
    if (
      addrDraft.negara !== 'ID' ||
      !addrDraft.provinsi ||
      !addrDraft.kabupatenKota ||
      !INDONESIA_REGIONS[addrDraft.provinsi]?.[addrDraft.kabupatenKota]
    ) {
      return [];
    }
    return Object.keys(INDONESIA_REGIONS[addrDraft.provinsi][addrDraft.kabupatenKota]);
  }, [addrDraft.negara, addrDraft.provinsi, addrDraft.kabupatenKota]);

  const kelurahanOptions = useMemo(() => {
    if (
      addrDraft.negara !== 'ID' ||
      !addrDraft.provinsi ||
      !addrDraft.kabupatenKota ||
      !addrDraft.kecamatan ||
      !INDONESIA_REGIONS[addrDraft.provinsi]?.[addrDraft.kabupatenKota]?.[addrDraft.kecamatan]
    ) {
      return [];
    }
    return INDONESIA_REGIONS[addrDraft.provinsi][addrDraft.kabupatenKota][addrDraft.kecamatan];
  }, [addrDraft.negara, addrDraft.provinsi, addrDraft.kabupatenKota, addrDraft.kecamatan]);

  function updateField<K extends keyof EntityFormState>(key: K, val: EntityFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: val }));
    setErrors((prev) => {
      if (!prev[key as string]) return prev;
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  }

  // --- KBLI Tambahan helpers ---
  function toggleKbliTambahan(kbli: string, checked: boolean) {
    setForm((prev) => {
      const exists = prev.kbliTambahan.includes(kbli);
      if (checked && !exists) {
        return { ...prev, kbliTambahan: [...prev.kbliTambahan, kbli] };
      }
      if (!checked && exists) {
        return { ...prev, kbliTambahan: prev.kbliTambahan.filter((item) => item !== kbli) };
      }
      return prev;
    });
  }

  function addCustomKbli() {
    const val = customKbliInput.trim();
    if (!val) return;
    if (!form.kbliTambahan.includes(val)) {
      updateField('kbliTambahan', [...form.kbliTambahan, val]);
    }
    setCustomKbliInput('');
  }

  // --- Tab 5: Alamat Perusahaan CRUD ---
  function openCreateAddress() {
    setEditingAddressId(null);
    const hasMain = form.addresses.some((a) => a.alamatUtama);
    setAddrDraft({
      ...emptyAddressDraft(),
      negara: form.negara || 'ID',
      alamatUtama: !hasMain && form.addresses.length === 0,
    });
    setManualRegionMode({
      provinsi: form.negara !== 'ID',
      kabupatenKota: form.negara !== 'ID',
      kecamatan: form.negara !== 'ID',
      kelurahanDesa: form.negara !== 'ID',
    });
    setAddrErrors({});
    setShowAddressForm(true);
  }

  function openEditAddress(row: LegalEntityAddress) {
    setEditingAddressId(row.id);
    setAddrDraft({
      jenisAlamat: row.jenisAlamat,
      labelAlamat: row.labelAlamat,
      negara: row.negara,
      provinsi: row.provinsi,
      kabupatenKota: row.kabupatenKota,
      kecamatan: row.kecamatan,
      kelurahanDesa: row.kelurahanDesa,
      kodePos: row.kodePos,
      alamatLengkap: row.alamatLengkap,
      statusAlamat: row.statusAlamat,
      alamatUtama: row.alamatUtama,
    });
    const isId = row.negara === 'ID';
    const hasProv = isId && Boolean(INDONESIA_REGIONS[row.provinsi]);
    const hasKota = hasProv && Boolean(INDONESIA_REGIONS[row.provinsi]?.[row.kabupatenKota]);
    const hasKec =
      hasKota && Boolean(INDONESIA_REGIONS[row.provinsi]?.[row.kabupatenKota]?.[row.kecamatan]);
    const hasKel =
      hasKec &&
      INDONESIA_REGIONS[row.provinsi][row.kabupatenKota][row.kecamatan].includes(row.kelurahanDesa);

    setManualRegionMode({
      provinsi: !isId || (Boolean(row.provinsi) && !hasProv),
      kabupatenKota: !isId || (Boolean(row.kabupatenKota) && !hasKota),
      kecamatan: !isId || (Boolean(row.kecamatan) && !hasKec),
      kelurahanDesa: !isId || (Boolean(row.kelurahanDesa) && !hasKel),
    });
    setAddrErrors({});
    setShowAddressForm(true);
  }

  function saveAddressDraft() {
    const nextErr: Record<string, string> = {};
    if (!addrDraft.jenisAlamat) nextErr.jenisAlamat = 'Jenis Alamat wajib dipilih.';
    if (!addrDraft.negara) nextErr.negara = 'Negara wajib dipilih.';
    if (!addrDraft.provinsi.trim()) nextErr.provinsi = 'Provinsi wajib diisi/dipilih.';
    if (!addrDraft.kabupatenKota.trim()) nextErr.kabupatenKota = 'Kabupaten/Kota wajib diisi/dipilih.';
    if (!addrDraft.alamatLengkap.trim()) nextErr.alamatLengkap = 'Alamat Lengkap wajib diisi.';
    if (Object.keys(nextErr).length > 0) {
      setAddrErrors(nextErr);
      return;
    }

    const recordId = editingAddressId || `addr-${Date.now().toString(36)}`;
    const newItem: LegalEntityAddress = { id: recordId, ...addrDraft };

    setForm((prev) => {
      let nextList = editingAddressId
        ? prev.addresses.map((a) => (a.id === editingAddressId ? newItem : a))
        : [...prev.addresses, newItem];

      if (newItem.alamatUtama) {
        nextList = nextList.map((a) => ({
          ...a,
          alamatUtama: a.id === recordId,
        }));
      }

      const nextAlamatPajakId =
        !prev.alamatPajakId && newItem.jenisAlamat === 'ALAMAT_PAJAK' ? recordId : prev.alamatPajakId;

      return { ...prev, addresses: nextList, alamatPajakId: nextAlamatPajakId };
    });

    setShowAddressForm(false);
    setEditingAddressId(null);
  }

  function removeAddress(id: string) {
    setForm((prev) => ({
      ...prev,
      addresses: prev.addresses.filter((a) => a.id !== id),
      alamatPajakId: prev.alamatPajakId === id ? '' : prev.alamatPajakId,
    }));
  }

  // --- Tab 6: Pengurus & Penanggung Jawab CRUD ---
  function openCreateOfficer() {
    setEditingOfficerId(null);
    setOfficerDraft(emptyOfficerDraft());
    setOfficerCustomJabatan(false);
    setOfficerErrors({});
    setShowOfficerForm(true);
  }

  function openEditOfficer(row: LegalEntityOfficer) {
    setEditingOfficerId(row.id);
    setOfficerDraft({
      namaLengkap: row.namaLengkap,
      jabatan: row.jabatan,
      nik: row.nik,
      email: row.email,
      nomorTelepon: row.nomorTelepon,
      tanggalMulaiMenjabat: row.tanggalMulaiMenjabat,
      tanggalSelesaiMenjabat: row.tanggalSelesaiMenjabat,
      dokumenPendukung: row.dokumenPendukung,
    });
    setOfficerCustomJabatan(Boolean(row.jabatan) && !JABATAN_OPTIONS.includes(row.jabatan));
    setOfficerErrors({});
    setShowOfficerForm(true);
  }

  function saveOfficerDraft() {
    const nextErr: Record<string, string> = {};
    if (!officerDraft.namaLengkap.trim()) nextErr.namaLengkap = 'Nama Lengkap wajib diisi.';
    if (!officerDraft.jabatan.trim()) nextErr.jabatan = 'Jabatan wajib diisi/dipilih.';
    if (officerDraft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officerDraft.email)) {
      nextErr.email = 'Format email tidak valid.';
    }
    if (Object.keys(nextErr).length > 0) {
      setOfficerErrors(nextErr);
      return;
    }

    const recordId = editingOfficerId || `off-${Date.now().toString(36)}`;
    const newItem: LegalEntityOfficer = { id: recordId, ...officerDraft };

    setForm((prev) => ({
      ...prev,
      officers: editingOfficerId
        ? prev.officers.map((o) => (o.id === editingOfficerId ? newItem : o))
        : [...prev.officers, newItem],
    }));

    setShowOfficerForm(false);
    setEditingOfficerId(null);
  }

  function removeOfficer(id: string) {
    setForm((prev) => ({
      ...prev,
      officers: prev.officers.filter((o) => o.id !== id),
    }));
  }

  // --- Tab 7: Dokumen Perusahaan CRUD ---
  function openCreateDocument() {
    setEditingDocId(null);
    setDocDraft(emptyDocumentDraft());
    setDocErrors({});
    setShowDocForm(true);
  }

  function openEditDocument(row: LegalEntityDocument) {
    setEditingDocId(row.id);
    setDocDraft({
      namaDokumen: row.namaDokumen,
      jenisDokumen: row.jenisDokumen,
      nomorDokumen: row.nomorDokumen,
      tanggalTerbit: row.tanggalTerbit,
      tanggalKedaluwarsa: row.tanggalKedaluwarsa,
      fileDokumen: row.fileDokumen,
      keterangan: row.keterangan,
      statusVerifikasi: row.statusVerifikasi,
    });
    setDocErrors({});
    setShowDocForm(true);
  }

  function saveDocumentDraft() {
    const nextErr: Record<string, string> = {};
    if (!docDraft.namaDokumen.trim()) nextErr.namaDokumen = 'Nama Dokumen wajib diisi.';
    if (!docDraft.jenisDokumen) nextErr.jenisDokumen = 'Jenis Dokumen wajib dipilih.';
    if (!docDraft.fileDokumen) nextErr.fileDokumen = 'File Dokumen wajib diunggah.';
    if (!docDraft.statusVerifikasi) nextErr.statusVerifikasi = 'Status Verifikasi wajib dipilih.';
    if (Object.keys(nextErr).length > 0) {
      setDocErrors(nextErr);
      return;
    }

    const recordId = editingDocId || `doc-${Date.now().toString(36)}`;
    const newItem: LegalEntityDocument = { id: recordId, ...docDraft };

    setForm((prev) => ({
      ...prev,
      documents: editingDocId
        ? prev.documents.map((d) => (d.id === editingDocId ? newItem : d))
        : [...prev.documents, newItem],
    }));

    setShowDocForm(false);
    setEditingDocId(null);
  }

  function removeDocument(id: string) {
    setForm((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
    }));
  }

  // --- Client Validation + Final Save ---
  function validateBeforeSubmit(): Record<string, string> {
    const nextErr: Record<string, string> = {};
    if (!form.namaLegalPerusahaan.trim()) {
      nextErr.namaLegalPerusahaan = 'Nama Legal Perusahaan wajib diisi.';
    }
    if (!form.jenisBadanUsaha) {
      nextErr.jenisBadanUsaha = 'Jenis Badan Usaha wajib dipilih.';
    }
    if (!form.negara) {
      nextErr.negara = 'Negara wajib dipilih.';
    }
    if (!form.statusPerusahaan) {
      nextErr.statusPerusahaan = 'Status Perusahaan wajib dipilih.';
    }
    if (form.emailPerusahaan && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.emailPerusahaan)) {
      nextErr.emailPerusahaan = 'Format email perusahaan tidak valid.';
    }

    const npwpDigits = form.npwp.replace(/\D/g, '');
    if (form.negara === 'ID') {
      if (requiresTaxId && !form.npwp.trim()) {
        nextErr.npwp = 'NPWP wajib diisi untuk jenis badan usaha ini / status terdaftar.';
      } else if (form.npwp.trim() && npwpDigits.length !== 15 && npwpDigits.length !== 16) {
        nextErr.npwp = 'NPWP Indonesia harus 16 digit (atau 15 digit format lama).';
      }
    } else if (requiresTaxId && !form.npwp.trim()) {
      nextErr.npwp = 'Tax ID / NPWP wajib diisi.';
    }

    if (requiresTaxId && !form.namaWajibPajak.trim()) {
      nextErr.namaWajibPajak = 'Nama Wajib Pajak wajib diisi.';
    }

    if (form.statusPkp === 'PKP') {
      if (!form.nomorPengukuhanPkp.trim()) {
        nextErr.nomorPengukuhanPkp = 'Nomor Pengukuhan PKP wajib diisi untuk PKP.';
      }
      if (!form.tanggalPengukuhanPkp.trim()) {
        nextErr.tanggalPengukuhanPkp = 'Tanggal Pengukuhan PKP wajib diisi untuk PKP.';
      }
    }

    return nextErr;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);

    const clientErrors = validateBeforeSubmit();
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      const firstKey = Object.keys(clientErrors)[0];
      setActiveTab(detectTabForField(firstKey));
      setToast({
        tone: 'error',
        message: 'Lengkapi field wajib yang ditandai merah sebelum menyimpan.',
      });
      return;
    }

    setSaving(true);
    try {
      const url = isEdit ? `/api/legal-entities/${editingEntity!.id}` : '/api/legal-entities';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': businessId,
        },
        body: JSON.stringify(form),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (payload.fieldErrors && typeof payload.fieldErrors === 'object') {
          setErrors(payload.fieldErrors);
          const firstKey = Object.keys(payload.fieldErrors)[0];
          if (firstKey) setActiveTab(detectTabForField(firstKey));
        }
        throw new Error(payload.error || 'Gagal menyimpan Legal Entity.');
      }

      await onSaved(payload.data as LegalEntityRecord);
    } catch (err) {
      setToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan data.',
      });
    } finally {
      setSaving(false);
    }
  }

  const currentTabIndex = FORM_TABS.findIndex((t) => t.id === activeTab);
  const tabListWithCounts = FORM_TABS.map((t) => {
    if (t.id === 'tab5') return { ...t, count: form.addresses.length };
    if (t.id === 'tab6') return { ...t, count: form.officers.length };
    if (t.id === 'tab7') return { ...t, count: form.documents.length };
    return t;
  });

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
      render: (row) => <span className="text-slate-700 line-clamp-2">{row.alamatLengkap}</span>,
    },
    {
      key: 'utama',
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
    {
      key: 'actions',
      header: 'Aksi',
      widthClass: 'w-24',
      render: (row) => (
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => openEditAddress(row)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => removeAddress(row.id)}>
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
          </Button>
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
      key: 'masa',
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
      header: 'Dokumen',
      render: (row) =>
        row.dokumenPendukung ? (
          <span className="inline-flex items-center gap-1 text-[#0D5C7A]">
            <FileText className="w-3.5 h-3.5" />
            {row.dokumenPendukung.fileName}
          </span>
        ) : (
          <span className="text-slate-400">-</span>
        ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      widthClass: 'w-24',
      render: (row) => (
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => openEditOfficer(row)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => removeOfficer(row.id)}>
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
          </Button>
        </div>
      ),
    },
  ];

  const docColumns: DataColumn<LegalEntityDocument>[] = [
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
      key: 'dates',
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
      render: (row) =>
        row.fileDokumen ? (
          <span className="inline-flex items-center gap-1 text-[#0D5C7A]">
            <FileText className="w-3.5 h-3.5" />
            {row.fileDokumen.fileName}
          </span>
        ) : (
          <span className="text-slate-400">-</span>
        ),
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
    {
      key: 'actions',
      header: 'Aksi',
      widthClass: 'w-24',
      render: (row) => (
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => openEditDocument(row)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => removeDocument(row.id)}>
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
          </Button>
        </div>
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
          isEdit ? `Edit ${editingEntity?.kodeBadanUsaha}` : 'Create Legal Entity',
        ]}
      />

      <ToastBanner
        tone={toast?.tone}
        message={toast?.message ?? null}
        onClose={() => setToast(null)}
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card noPadding>
          <div className="px-5 pt-4">
            <Tabs
              variant="underline"
              tabs={tabListWithCounts}
              activeTab={activeTab}
              onChange={(id) => setActiveTab(id as FormTabId)}
            />
          </div>

          <div className="p-5 min-h-[430px]">
            {/* TAB 1: IDENTITAS BADAN USAHA */}
            {activeTab === 'tab1' && (
              <div className="space-y-5">
                <SectionDivider label="Identitas Utama" />
                <BlockGrid cols={12}>
                  <FormField
                    label="Kode Badan Usaha"
                    htmlFor="f-kode"
                    required
                    hint={`Auto Generate dari Business Code ${businessCode} (Read-only)`}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-kode"
                      value={displayCode}
                      readOnly
                      mono
                      className="bg-slate-50 font-semibold text-[#0D5C7A] cursor-default"
                    />
                  </FormField>

                  <FormField
                    label="Nama Legal Perusahaan"
                    htmlFor="f-nama-legal"
                    required
                    error={errors.namaLegalPerusahaan}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-nama-legal"
                      value={form.namaLegalPerusahaan}
                      hasError={Boolean(errors.namaLegalPerusahaan)}
                      onChange={(e) => updateField('namaLegalPerusahaan', e.target.value)}
                      placeholder="Contoh: PT Hizaki Kreasi Nusantara"
                    />
                  </FormField>

                  <FormField label="Nama Tampilan" htmlFor="f-nama-tampilan" className="md:col-span-6">
                    <TextInput
                      id="f-nama-tampilan"
                      value={form.namaTampilan}
                      onChange={(e) => updateField('namaTampilan', e.target.value)}
                      placeholder="Contoh: Hizaki Kreasi"
                    />
                  </FormField>

                  <FormField
                    label="Jenis Badan Usaha"
                    htmlFor="f-jenis"
                    required
                    error={errors.jenisBadanUsaha}
                    className="md:col-span-6"
                  >
                    <SelectInput
                      id="f-jenis"
                      value={form.jenisBadanUsaha}
                      hasError={Boolean(errors.jenisBadanUsaha)}
                      onChange={(e) => updateField('jenisBadanUsaha', e.target.value as JenisBadanUsaha)}
                    >
                      {JENIS_BADAN_USAHA_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>

                  <FormField
                    label="Negara"
                    htmlFor="f-negara"
                    required
                    error={errors.negara}
                    className="md:col-span-6"
                  >
                    <SelectInput
                      id="f-negara"
                      value={form.negara}
                      hasError={Boolean(errors.negara)}
                      onChange={(e) => updateField('negara', e.target.value)}
                    >
                      {NEGARA_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>

                  <FormField label="Tanggal Pendirian" htmlFor="f-tgl-pendirian" className="md:col-span-6">
                    <TextInput
                      id="f-tgl-pendirian"
                      type="date"
                      mono
                      value={form.tanggalPendirian}
                      onChange={(e) => updateField('tanggalPendirian', e.target.value)}
                    />
                  </FormField>
                </BlockGrid>

                <SectionDivider label="Status & Kontak Perusahaan" />
                <BlockGrid cols={12}>
                  <FormField
                    label="Status Perusahaan"
                    htmlFor="f-status-perusahaan"
                    required
                    error={errors.statusPerusahaan}
                    className="md:col-span-6"
                  >
                    <SelectInput
                      id="f-status-perusahaan"
                      value={form.statusPerusahaan}
                      hasError={Boolean(errors.statusPerusahaan)}
                      onChange={(e) =>
                        updateField('statusPerusahaan', e.target.value as StatusPerusahaan)
                      }
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                      <option value="DORMANT">Dormant</option>
                    </SelectInput>
                  </FormField>

                  <FormField
                    label="Email Perusahaan"
                    htmlFor="f-email"
                    error={errors.emailPerusahaan}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-email"
                      type="email"
                      value={form.emailPerusahaan}
                      hasError={Boolean(errors.emailPerusahaan)}
                      onChange={(e) => updateField('emailPerusahaan', e.target.value)}
                      placeholder="finance@perusahaan.id"
                    />
                  </FormField>

                  <FormField label="Nomor Telepon" htmlFor="f-telp" className="md:col-span-6">
                    <TextInput
                      id="f-telp"
                      type="tel"
                      mono
                      value={form.nomorTelepon}
                      onChange={(e) => updateField('nomorTelepon', e.target.value)}
                      placeholder="+62 21-5550-0000"
                    />
                  </FormField>

                  <FormField label="Website" htmlFor="f-website" className="md:col-span-6">
                    <TextInput
                      id="f-website"
                      type="url"
                      value={form.website}
                      onChange={(e) => updateField('website', e.target.value)}
                      placeholder="https://perusahaan.id"
                    />
                  </FormField>
                </BlockGrid>
              </div>
            )}

            {/* TAB 2: DATA AKTA DAN PENGESAHAN */}
            {activeTab === 'tab2' && (
              <div className="space-y-5">
                <SectionDivider label="Akta Pendirian & Notaris" />
                <BlockGrid cols={12}>
                  <FormField label="Nomor Akta Pendirian" htmlFor="f-akta-no" className="md:col-span-6">
                    <TextInput
                      id="f-akta-no"
                      mono
                      value={form.nomorAktaPendirian}
                      onChange={(e) => updateField('nomorAktaPendirian', e.target.value)}
                      placeholder="Contoh: No. 18"
                    />
                  </FormField>

                  <FormField label="Tanggal Akta Pendirian" htmlFor="f-akta-tgl" className="md:col-span-6">
                    <TextInput
                      id="f-akta-tgl"
                      type="date"
                      mono
                      value={form.tanggalAktaPendirian}
                      onChange={(e) => updateField('tanggalAktaPendirian', e.target.value)}
                    />
                  </FormField>

                  <FormField label="Nama Notaris" htmlFor="f-notaris-nama" className="md:col-span-6">
                    <TextInput
                      id="f-notaris-nama"
                      value={form.namaNotaris}
                      onChange={(e) => updateField('namaNotaris', e.target.value)}
                      placeholder="Nama lengkap notaris & gelar"
                    />
                  </FormField>

                  <FormField label="Kota Notaris" htmlFor="f-notaris-kota" className="md:col-span-6">
                    <TextInput
                      id="f-notaris-kota"
                      value={form.kotaNotaris}
                      onChange={(e) => updateField('kotaNotaris', e.target.value)}
                      placeholder="Contoh: Jakarta Selatan"
                    />
                  </FormField>
                </BlockGrid>

                <SectionDivider label="Pengesahan & Perubahan Terakhir" />
                <BlockGrid cols={12}>
                  <FormField label="Nomor SK Kemenkumham" htmlFor="f-sk-no" className="md:col-span-6">
                    <TextInput
                      id="f-sk-no"
                      mono
                      value={form.nomorSkKemenkumham}
                      onChange={(e) => updateField('nomorSkKemenkumham', e.target.value)}
                      placeholder="AHU-0019204.AH.01.01.2024"
                    />
                  </FormField>

                  <FormField label="Tanggal SK Kemenkumham" htmlFor="f-sk-tgl" className="md:col-span-6">
                    <TextInput
                      id="f-sk-tgl"
                      type="date"
                      mono
                      value={form.tanggalSkKemenkumham}
                      onChange={(e) => updateField('tanggalSkKemenkumham', e.target.value)}
                    />
                  </FormField>

                  <FormField
                    label="Nomor Akta Perubahan Terakhir"
                    htmlFor="f-perubahan-no"
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-perubahan-no"
                      mono
                      value={form.nomorAktaPerubahanTerakhir}
                      onChange={(e) => updateField('nomorAktaPerubahanTerakhir', e.target.value)}
                      placeholder="Contoh: No. 14"
                    />
                  </FormField>

                  <FormField
                    label="Tanggal Akta Perubahan Terakhir"
                    htmlFor="f-perubahan-tgl"
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-perubahan-tgl"
                      type="date"
                      mono
                      value={form.tanggalAktaPerubahanTerakhir}
                      onChange={(e) => updateField('tanggalAktaPerubahanTerakhir', e.target.value)}
                    />
                  </FormField>
                </BlockGrid>

                <SectionDivider label="Lampiran Dokumen Akta & SK" />
                <BlockGrid cols={12}>
                  <FormField label="Dokumen Akta (Upload PDF)" htmlFor="f-doc-akta" className="md:col-span-6">
                    <FileUploadField
                      id="f-doc-akta"
                      accept=".pdf"
                      helper="Format PDF"
                      businessId={businessId}
                      entityCode={displayCode}
                      category="akta"
                      value={form.dokumenAkta}
                      onChange={(file) => updateField('dokumenAkta', file)}
                    />
                  </FormField>

                  <FormField label="Dokumen SK (Upload PDF)" htmlFor="f-doc-sk" className="md:col-span-6">
                    <FileUploadField
                      id="f-doc-sk"
                      accept=".pdf"
                      helper="Format PDF"
                      businessId={businessId}
                      entityCode={displayCode}
                      category="sk"
                      value={form.dokumenSk}
                      onChange={(file) => updateField('dokumenSk', file)}
                    />
                  </FormField>
                </BlockGrid>
              </div>
            )}

            {/* TAB 3: INFORMASI PERPAJAKAN */}
            {activeTab === 'tab3' && (
              <div className="space-y-5">
                <SectionDivider label="Identitas Wajib Pajak & Status PKP" />
                <BlockGrid cols={12}>
                  <FormField
                    label="NPWP"
                    htmlFor="f-npwp"
                    required={requiresTaxId}
                    error={errors.npwp}
                    hint={
                      form.negara === 'ID'
                        ? 'Mendukung format NPWP 16 digit (atau 15 digit lama)'
                        : 'Tax Identification Number sesuai regulasi negara'
                    }
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-npwp"
                      mono
                      value={form.npwp}
                      hasError={Boolean(errors.npwp)}
                      onChange={(e) => updateField('npwp', e.target.value)}
                      placeholder={form.negara === 'ID' ? '16 digit NPWP' : 'Tax ID'}
                    />
                  </FormField>

                  <FormField
                    label="Nama Wajib Pajak"
                    htmlFor="f-nama-wp"
                    required={requiresTaxId}
                    error={errors.namaWajibPajak}
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-nama-wp"
                      value={form.namaWajibPajak}
                      hasError={Boolean(errors.namaWajibPajak)}
                      onChange={(e) => updateField('namaWajibPajak', e.target.value)}
                      placeholder="Sesuai kartu NPWP / SKT"
                    />
                  </FormField>

                  <FormField
                    label="Status Registrasi Pajak"
                    htmlFor="f-status-pajak"
                    required
                    error={errors.statusRegistrasiPajak}
                    className="md:col-span-6"
                  >
                    <SelectInput
                      id="f-status-pajak"
                      value={form.statusRegistrasiPajak}
                      hasError={Boolean(errors.statusRegistrasiPajak)}
                      onChange={(e) =>
                        updateField(
                          'statusRegistrasiPajak',
                          e.target.value as StatusRegistrasiPajak
                        )
                      }
                    >
                      <option value="REGISTERED">Registered</option>
                      <option value="PENDING">Pending</option>
                      <option value="EXEMPT">Exempt</option>
                      <option value="SUSPENDED">Suspended</option>
                    </SelectInput>
                  </FormField>

                  <FormField
                    label="Status PKP"
                    htmlFor="f-status-pkp"
                    required
                    error={errors.statusPkp}
                    className="md:col-span-6"
                  >
                    <SelectInput
                      id="f-status-pkp"
                      value={form.statusPkp}
                      hasError={Boolean(errors.statusPkp)}
                      onChange={(e) => updateField('statusPkp', e.target.value as StatusPkp)}
                    >
                      <option value="NON_PKP">Non-PKP</option>
                      <option value="PKP">PKP (Pengusaha Kena Pajak)</option>
                    </SelectInput>
                  </FormField>

                  {form.statusPkp === 'PKP' && (
                    <>
                      <FormField
                        label="Nomor Pengukuhan PKP"
                        htmlFor="f-no-pkp"
                        required
                        error={errors.nomorPengukuhanPkp}
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="f-no-pkp"
                          mono
                          value={form.nomorPengukuhanPkp}
                          hasError={Boolean(errors.nomorPengukuhanPkp)}
                          onChange={(e) => updateField('nomorPengukuhanPkp', e.target.value)}
                          placeholder="S-120PKP/WPJ.04/KP.0203/2024"
                        />
                      </FormField>

                      <FormField
                        label="Tanggal Pengukuhan PKP"
                        htmlFor="f-tgl-pkp"
                        required
                        error={errors.tanggalPengukuhanPkp}
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="f-tgl-pkp"
                          type="date"
                          mono
                          value={form.tanggalPengukuhanPkp}
                          hasError={Boolean(errors.tanggalPengukuhanPkp)}
                          onChange={(e) => updateField('tanggalPengukuhanPkp', e.target.value)}
                        />
                      </FormField>
                    </>
                  )}
                </BlockGrid>

                <SectionDivider label="Administrasi & Alamat Pajak" />
                <BlockGrid cols={12}>
                  <FormField label="KPP Terdaftar" htmlFor="f-kpp" className="md:col-span-6">
                    <TextInput
                      id="f-kpp"
                      value={form.kppTerdaftar}
                      onChange={(e) => updateField('kppTerdaftar', e.target.value)}
                      placeholder="Contoh: KPP Pratama Jakarta Selatan Satu"
                    />
                  </FormField>

                  <FormField
                    label="NITKU"
                    htmlFor="f-nitku"
                    hint="Nomor Identitas Tempat Kegiatan Usaha (22 digit)"
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-nitku"
                      mono
                      value={form.nitku}
                      onChange={(e) => updateField('nitku', e.target.value)}
                      placeholder="0094128554001200000001"
                    />
                  </FormField>

                  <FormField
                    label="Alamat Pajak"
                    htmlFor="f-alamat-pajak"
                    hint="Pilih dari daftar alamat yang ditambahkan pada tab Alamat Perusahaan"
                    className="md:col-span-12"
                  >
                    <SelectInput
                      id="f-alamat-pajak"
                      value={form.alamatPajakId}
                      onChange={(e) => updateField('alamatPajakId', e.target.value)}
                    >
                      <option value="">-- Pilih Alamat Perusahaan --</option>
                      {form.addresses.map((addr) => (
                        <option key={addr.id} value={addr.id}>
                          [{getLabelFromOptions(JENIS_ALAMAT_OPTIONS, addr.jenisAlamat)}]
                          {addr.labelAlamat ? ` ${addr.labelAlamat} — ` : ' '}
                          {addr.alamatLengkap}, {addr.kabupatenKota}
                        </option>
                      ))}
                    </SelectInput>
                  </FormField>
                </BlockGrid>
              </div>
            )}

            {/* TAB 4: NOMOR PERIZINAN DAN REGISTRASI */}
            {activeTab === 'tab4' && (
              <div className="space-y-5">
                <SectionDivider label="Nomor Induk Berusaha (NIB) & Izin Usaha" />
                <BlockGrid cols={12}>
                  <FormField
                    label="Nomor Induk Berusaha (NIB)"
                    htmlFor="f-nib"
                    className="md:col-span-6"
                  >
                    <TextInput
                      id="f-nib"
                      mono
                      value={form.nomorNib}
                      onChange={(e) => updateField('nomorNib', e.target.value)}
                      placeholder="13 digit NIB OSS"
                    />
                  </FormField>

                  <FormField label="Tanggal Terbit NIB" htmlFor="f-tgl-nib" className="md:col-span-6">
                    <TextInput
                      id="f-tgl-nib"
                      type="date"
                      mono
                      value={form.tanggalTerbitNib}
                      onChange={(e) => updateField('tanggalTerbitNib', e.target.value)}
                    />
                  </FormField>

                  <FormField label="Status NIB" htmlFor="f-status-nib" className="md:col-span-6">
                    <SelectInput
                      id="f-status-nib"
                      value={form.statusNib}
                      onChange={(e) => updateField('statusNib', e.target.value as StatusNib)}
                    >
                      <option value="">-- Pilih Status NIB --</option>
                      <option value="AKTIF">Aktif</option>
                      <option value="DALAM_PROSES">Dalam Proses</option>
                      <option value="DIBEKUKAN">Dibekukan</option>
                      <option value="TIDAK_BERLAKU">Tidak Berlaku</option>
                    </SelectInput>
                  </FormField>

                  <FormField label="Nomor Izin Usaha" htmlFor="f-no-izin" className="md:col-span-6">
                    <TextInput
                      id="f-no-izin"
                      mono
                      value={form.nomorIzinUsaha}
                      onChange={(e) => updateField('nomorIzinUsaha', e.target.value)}
                      placeholder="Contoh: OSS-93291-2024-0011"
                    />
                  </FormField>

                  <FormField label="Instansi Penerbit" htmlFor="f-instansi" className="md:col-span-6">
                    <TextInput
                      id="f-instansi"
                      value={form.instansiPenerbit}
                      onChange={(e) => updateField('instansiPenerbit', e.target.value)}
                      placeholder="Contoh: Lembaga OSS - BKPM RI"
                    />
                  </FormField>

                  <FormField label="KBLI Utama" htmlFor="f-kbli-utama" className="md:col-span-6">
                    <TextInput
                      id="f-kbli-utama"
                      list="kbli-preset-list"
                      value={form.kbliUtama}
                      onChange={(e) => updateField('kbliUtama', e.target.value)}
                      placeholder="Contoh: 93291 - Aktivitas Event Organizer"
                    />
                    <datalist id="kbli-preset-list">
                      {KBLI_PRESETS.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </FormField>
                </BlockGrid>

                <SectionDivider label="Klasifikasi Tambahan & Dokumen Perizinan" />
                <BlockGrid cols={12}>
                  <FormField label="KBLI Tambahan (Multi-select)" className="md:col-span-12">
                    <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {KBLI_PRESETS.map((kbli) => (
                          <CheckboxField
                            key={kbli}
                            label={kbli}
                            checked={form.kbliTambahan.includes(kbli)}
                            onChange={(checked) => toggleKbliTambahan(kbli, checked)}
                          />
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                        <TextInput
                          value={customKbliInput}
                          onChange={(e) => setCustomKbliInput(e.target.value)}
                          placeholder="Tambah KBLI tambahan lainnya (mis. 74209 - Aktivitas Fotografi Lainnya)"
                          className="flex-1 min-w-[240px]"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          leftIcon={<Plus className="w-3.5 h-3.5" />}
                          onClick={addCustomKbli}
                        >
                          Tambah KBLI
                        </Button>
                      </div>

                      {form.kbliTambahan.filter((k) => !KBLI_PRESETS.includes(k)).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {form.kbliTambahan
                            .filter((k) => !KBLI_PRESETS.includes(k))
                            .map((k) => (
                              <span
                                key={k}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white border border-slate-200 text-slate-700"
                              >
                                {k}
                                <button
                                  type="button"
                                  onClick={() => toggleKbliTambahan(k, false)}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                        </div>
                      )}
                    </div>
                  </FormField>

                  <FormField
                    label="Dokumen Perizinan (Upload)"
                    htmlFor="f-doc-izin"
                    className="md:col-span-12"
                  >
                    <FileUploadField
                      id="f-doc-izin"
                      helper="PDF atau gambar (NIB / Izin Usaha)"
                      businessId={businessId}
                      entityCode={displayCode}
                      category="perizinan"
                      value={form.dokumenPerizinan}
                      onChange={(file) => updateField('dokumenPerizinan', file)}
                    />
                  </FormField>
                </BlockGrid>
              </div>
            )}

            {/* TAB 5: ALAMAT PERUSAHAAN */}
            {activeTab === 'tab5' && (
              <div className="space-y-4">
                <p className="text-xs text-slate-500">
                  Satu badan usaha dapat memiliki beberapa alamat dengan jenis berbeda.
                </p>
                {!showAddressForm && (
                  <div className="flex items-center justify-start gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={openCreateAddress}
                    >
                      Tambah Alamat
                    </Button>
                  </div>
                )}

                {showAddressForm && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {editingAddressId ? 'Edit Alamat Perusahaan' : 'Tambah Alamat Baru'}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowAddressForm(false)}
                      >
                        Tutup
                      </Button>
                    </div>

                    <SectionDivider label="Kategori Alamat" />
                    <BlockGrid cols={12}>
                      <FormField
                        label="Jenis Alamat"
                        htmlFor="a-jenis"
                        required
                        error={addrErrors.jenisAlamat}
                        className="md:col-span-6"
                      >
                        <SelectInput
                          id="a-jenis"
                          value={addrDraft.jenisAlamat}
                          hasError={Boolean(addrErrors.jenisAlamat)}
                          onChange={(e) =>
                            setAddrDraft((p) => ({
                              ...p,
                              jenisAlamat: e.target.value as JenisAlamat,
                            }))
                          }
                        >
                          {JENIS_ALAMAT_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>

                      <FormField label="Label Alamat" htmlFor="a-label" className="md:col-span-6">
                        <TextInput
                          id="a-label"
                          value={addrDraft.labelAlamat}
                          onChange={(e) =>
                            setAddrDraft((p) => ({ ...p, labelAlamat: e.target.value }))
                          }
                          placeholder="Contoh: Kantor Pusat SCBD"
                        />
                      </FormField>
                    </BlockGrid>

                    <SectionDivider label="Wilayah Administratif" />
                    <BlockGrid cols={12}>
                      <FormField
                        label="Negara"
                        htmlFor="a-negara"
                        required
                        error={addrErrors.negara}
                        className="md:col-span-6"
                      >
                        <SelectInput
                          id="a-negara"
                          value={addrDraft.negara}
                          hasError={Boolean(addrErrors.negara)}
                          onChange={(e) => {
                            const val = e.target.value;
                            const isId = val === 'ID';
                            setAddrDraft((p) => ({
                              ...p,
                              negara: val,
                              provinsi: '',
                              kabupatenKota: '',
                              kecamatan: '',
                              kelurahanDesa: '',
                            }));
                            setManualRegionMode({
                              provinsi: !isId,
                              kabupatenKota: !isId,
                              kecamatan: !isId,
                              kelurahanDesa: !isId,
                            });
                          }}
                        >
                          {NEGARA_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>

                      <FormField
                        label="Provinsi"
                        htmlFor="a-provinsi"
                        required
                        error={addrErrors.provinsi}
                        className="md:col-span-6"
                      >
                        {!manualRegionMode.provinsi && addrDraft.negara === 'ID' ? (
                          <SelectInput
                            id="a-provinsi"
                            value={addrDraft.provinsi}
                            hasError={Boolean(addrErrors.provinsi)}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__MANUAL__') {
                                setManualRegionMode({
                                  provinsi: true,
                                  kabupatenKota: true,
                                  kecamatan: true,
                                  kelurahanDesa: true,
                                });
                                setAddrDraft((p) => ({
                                  ...p,
                                  provinsi: '',
                                  kabupatenKota: '',
                                  kecamatan: '',
                                  kelurahanDesa: '',
                                }));
                              } else {
                                setAddrDraft((p) => ({
                                  ...p,
                                  provinsi: val,
                                  kabupatenKota: '',
                                  kecamatan: '',
                                  kelurahanDesa: '',
                                }));
                              }
                            }}
                          >
                            <option value="">-- Pilih Provinsi --</option>
                            {provinsiOptions.map((prov) => (
                              <option key={prov} value={prov}>
                                {prov}
                              </option>
                            ))}
                            <option value="__MANUAL__">Lainnya (Input Manual)</option>
                          </SelectInput>
                        ) : (
                          <TextInput
                            id="a-provinsi"
                            value={addrDraft.provinsi}
                            hasError={Boolean(addrErrors.provinsi)}
                            onChange={(e) =>
                              setAddrDraft((p) => ({ ...p, provinsi: e.target.value }))
                            }
                            placeholder="Nama Provinsi / State"
                          />
                        )}
                      </FormField>

                      <FormField
                        label="Kabupaten/Kota"
                        htmlFor="a-kota"
                        required
                        error={addrErrors.kabupatenKota}
                        className="md:col-span-6"
                      >
                        {!manualRegionMode.kabupatenKota && kotaOptions.length > 0 ? (
                          <SelectInput
                            id="a-kota"
                            value={addrDraft.kabupatenKota}
                            hasError={Boolean(addrErrors.kabupatenKota)}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__MANUAL__') {
                                setManualRegionMode((m) => ({
                                  ...m,
                                  kabupatenKota: true,
                                  kecamatan: true,
                                  kelurahanDesa: true,
                                }));
                                setAddrDraft((p) => ({
                                  ...p,
                                  kabupatenKota: '',
                                  kecamatan: '',
                                  kelurahanDesa: '',
                                }));
                              } else {
                                setAddrDraft((p) => ({
                                  ...p,
                                  kabupatenKota: val,
                                  kecamatan: '',
                                  kelurahanDesa: '',
                                }));
                              }
                            }}
                          >
                            <option value="">-- Pilih Kab/Kota --</option>
                            {kotaOptions.map((kota) => (
                              <option key={kota} value={kota}>
                                {kota}
                              </option>
                            ))}
                            <option value="__MANUAL__">Lainnya (Input Manual)</option>
                          </SelectInput>
                        ) : (
                          <TextInput
                            id="a-kota"
                            value={addrDraft.kabupatenKota}
                            hasError={Boolean(addrErrors.kabupatenKota)}
                            onChange={(e) =>
                              setAddrDraft((p) => ({ ...p, kabupatenKota: e.target.value }))
                            }
                            placeholder="Nama Kabupaten/Kota"
                          />
                        )}
                      </FormField>

                      <FormField label="Kecamatan" htmlFor="a-kec" className="md:col-span-6">
                        {!manualRegionMode.kecamatan && kecamatanOptions.length > 0 ? (
                          <SelectInput
                            id="a-kec"
                            value={addrDraft.kecamatan}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__MANUAL__') {
                                setManualRegionMode((m) => ({
                                  ...m,
                                  kecamatan: true,
                                  kelurahanDesa: true,
                                }));
                                setAddrDraft((p) => ({
                                  ...p,
                                  kecamatan: '',
                                  kelurahanDesa: '',
                                }));
                              } else {
                                setAddrDraft((p) => ({
                                  ...p,
                                  kecamatan: val,
                                  kelurahanDesa: '',
                                }));
                              }
                            }}
                          >
                            <option value="">-- Pilih Kecamatan --</option>
                            {kecamatanOptions.map((kec) => (
                              <option key={kec} value={kec}>
                                {kec}
                              </option>
                            ))}
                            <option value="__MANUAL__">Lainnya (Input Manual)</option>
                          </SelectInput>
                        ) : (
                          <TextInput
                            id="a-kec"
                            value={addrDraft.kecamatan}
                            onChange={(e) =>
                              setAddrDraft((p) => ({ ...p, kecamatan: e.target.value }))
                            }
                            placeholder="Kecamatan"
                          />
                        )}
                      </FormField>

                      <FormField label="Kelurahan/Desa" htmlFor="a-kel" className="md:col-span-6">
                        {!manualRegionMode.kelurahanDesa && kelurahanOptions.length > 0 ? (
                          <SelectInput
                            id="a-kel"
                            value={addrDraft.kelurahanDesa}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__MANUAL__') {
                                setManualRegionMode((m) => ({ ...m, kelurahanDesa: true }));
                                setAddrDraft((p) => ({ ...p, kelurahanDesa: '' }));
                              } else {
                                setAddrDraft((p) => ({ ...p, kelurahanDesa: val }));
                              }
                            }}
                          >
                            <option value="">-- Pilih Kel/Desa --</option>
                            {kelurahanOptions.map((kel) => (
                              <option key={kel} value={kel}>
                                {kel}
                              </option>
                            ))}
                            <option value="__MANUAL__">Lainnya (Input Manual)</option>
                          </SelectInput>
                        ) : (
                          <TextInput
                            id="a-kel"
                            value={addrDraft.kelurahanDesa}
                            onChange={(e) =>
                              setAddrDraft((p) => ({ ...p, kelurahanDesa: e.target.value }))
                            }
                            placeholder="Kelurahan/Desa"
                          />
                        )}
                      </FormField>

                      <FormField label="Kode Pos" htmlFor="a-pos" className="md:col-span-6">
                        <TextInput
                          id="a-pos"
                          mono
                          value={addrDraft.kodePos}
                          onChange={(e) => setAddrDraft((p) => ({ ...p, kodePos: e.target.value }))}
                          placeholder="12190"
                        />
                      </FormField>
                    </BlockGrid>

                    <SectionDivider label="Detail & Status Alamat" />
                    <BlockGrid cols={12}>
                      <FormField
                        label="Alamat Lengkap"
                        htmlFor="a-lengkap"
                        required
                        error={addrErrors.alamatLengkap}
                        className="md:col-span-12"
                      >
                        <TextareaInput
                          id="a-lengkap"
                          rows={2}
                          value={addrDraft.alamatLengkap}
                          hasError={Boolean(addrErrors.alamatLengkap)}
                          onChange={(e) =>
                            setAddrDraft((p) => ({ ...p, alamatLengkap: e.target.value }))
                          }
                          placeholder="Nama jalan, nomor gedung, lantai, RT/RW"
                        />
                      </FormField>

                      <FormField
                        label="Status Alamat"
                        htmlFor="a-status"
                        required
                        className="md:col-span-6"
                      >
                        <SelectInput
                          id="a-status"
                          value={addrDraft.statusAlamat}
                          onChange={(e) =>
                            setAddrDraft((p) => ({
                              ...p,
                              statusAlamat: e.target.value as StatusAlamat,
                            }))
                          }
                        >
                          <option value="AKTIF">Aktif</option>
                          <option value="TIDAK_AKTIF">Tidak Aktif</option>
                        </SelectInput>
                      </FormField>

                      <FormField label="Alamat Utama" required className="md:col-span-6">
                        <div className="pt-1.5">
                          <ToggleSwitch
                            checked={addrDraft.alamatUtama}
                            onChange={(checked) =>
                              setAddrDraft((p) => ({ ...p, alamatUtama: checked }))
                            }
                            label={addrDraft.alamatUtama ? 'Ya (Utama)' : 'Tidak'}
                          />
                        </div>
                      </FormField>
                    </BlockGrid>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowAddressForm(false)}
                      >
                        Batal
                      </Button>
                      <Button type="button" variant="primary" size="sm" onClick={saveAddressDraft}>
                        {editingAddressId ? 'Simpan Perubahan Alamat' : 'Tambahkan ke Daftar'}
                      </Button>
                    </div>
                  </div>
                )}

                <DataTable
                  data={form.addresses}
                  columns={addressColumns}
                  rowKey={(r) => r.id}
                  emptyTitle="Belum ada alamat perusahaan"
                  emptyDescription="Tambahkan Alamat Terdaftar, Alamat Pajak, Kantor Pusat, atau Cabang menggunakan tombol di atas."
                />
              </div>
            )}

            {/* TAB 6: PENGURUS DAN PENANGGUNG JAWAB */}
            {activeTab === 'tab6' && (
              <div className="space-y-4">
                <p className="text-xs text-slate-500">
                  Daftar pengurus, direksi, komisaris, sekutu, atau penanggung jawab perusahaan.
                </p>
                {!showOfficerForm && (
                  <div className="flex items-center justify-start gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={openCreateOfficer}
                    >
                      Tambah Pengurus
                    </Button>
                  </div>
                )}

                {showOfficerForm && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {editingOfficerId ? 'Edit Pengurus / PJ' : 'Tambah Pengurus / PJ Baru'}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowOfficerForm(false)}
                      >
                        Tutup
                      </Button>
                    </div>

                    <SectionDivider label="Identitas & Jabatan" />
                    <BlockGrid cols={12}>
                      <FormField
                        label="Nama Lengkap"
                        htmlFor="o-nama"
                        required
                        error={officerErrors.namaLengkap}
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="o-nama"
                          value={officerDraft.namaLengkap}
                          hasError={Boolean(officerErrors.namaLengkap)}
                          onChange={(e) =>
                            setOfficerDraft((p) => ({ ...p, namaLengkap: e.target.value }))
                          }
                          placeholder="Nama lengkap sesuai KTP"
                        />
                      </FormField>

                      <FormField
                        label="Jabatan"
                        htmlFor="o-jabatan"
                        required
                        error={officerErrors.jabatan}
                        className="md:col-span-6"
                      >
                        {!officerCustomJabatan ? (
                          <SelectInput
                            id="o-jabatan"
                            value={officerDraft.jabatan}
                            hasError={Boolean(officerErrors.jabatan)}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__CUSTOM__') {
                                setOfficerCustomJabatan(true);
                                setOfficerDraft((p) => ({ ...p, jabatan: '' }));
                              } else {
                                setOfficerDraft((p) => ({ ...p, jabatan: val }));
                              }
                            }}
                          >
                            {JABATAN_OPTIONS.map((j) => (
                              <option key={j} value={j}>
                                {j}
                              </option>
                            ))}
                            <option value="__CUSTOM__">Lainnya (Tulis Jabatan)</option>
                          </SelectInput>
                        ) : (
                          <div className="flex gap-1.5">
                            <TextInput
                              id="o-jabatan"
                              value={officerDraft.jabatan}
                              hasError={Boolean(officerErrors.jabatan)}
                              onChange={(e) =>
                                setOfficerDraft((p) => ({ ...p, jabatan: e.target.value }))
                              }
                              placeholder="Tulis jabatan"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setOfficerCustomJabatan(false);
                                setOfficerDraft((p) => ({ ...p, jabatan: JABATAN_OPTIONS[0] }));
                              }}
                            >
                              Preset
                            </Button>
                          </div>
                        )}
                      </FormField>

                      <FormField label="NIK" htmlFor="o-nik" className="md:col-span-6">
                        <TextInput
                          id="o-nik"
                          mono
                          value={officerDraft.nik}
                          onChange={(e) =>
                            setOfficerDraft((p) => ({ ...p, nik: e.target.value }))
                          }
                          placeholder="16 digit NIK"
                        />
                      </FormField>

                      <FormField
                        label="Email"
                        htmlFor="o-email"
                        error={officerErrors.email}
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="o-email"
                          type="email"
                          value={officerDraft.email}
                          hasError={Boolean(officerErrors.email)}
                          onChange={(e) =>
                            setOfficerDraft((p) => ({ ...p, email: e.target.value }))
                          }
                          placeholder="nama@perusahaan.id"
                        />
                      </FormField>
                    </BlockGrid>

                    <SectionDivider label="Kontak, Masa Menjabat & Lampiran" />
                    <BlockGrid cols={12}>
                      <FormField label="Nomor Telepon" htmlFor="o-telp" className="md:col-span-6">
                        <TextInput
                          id="o-telp"
                          type="tel"
                          mono
                          value={officerDraft.nomorTelepon}
                          onChange={(e) =>
                            setOfficerDraft((p) => ({ ...p, nomorTelepon: e.target.value }))
                          }
                          placeholder="+62 812-0000-0000"
                        />
                      </FormField>

                      <FormField
                        label="Tanggal Mulai Menjabat"
                        htmlFor="o-mulai"
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="o-mulai"
                          type="date"
                          mono
                          value={officerDraft.tanggalMulaiMenjabat}
                          onChange={(e) =>
                            setOfficerDraft((p) => ({
                              ...p,
                              tanggalMulaiMenjabat: e.target.value,
                            }))
                          }
                        />
                      </FormField>

                      <FormField
                        label="Tanggal Selesai Menjabat"
                        htmlFor="o-selesai"
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="o-selesai"
                          type="date"
                          mono
                          value={officerDraft.tanggalSelesaiMenjabat}
                          onChange={(e) =>
                            setOfficerDraft((p) => ({
                              ...p,
                              tanggalSelesaiMenjabat: e.target.value,
                            }))
                          }
                        />
                      </FormField>

                      <FormField
                        label="Dokumen Pendukung (Upload)"
                        htmlFor="o-doc"
                        className="md:col-span-6"
                      >
                        <FileUploadField
                          id="o-doc"
                          helper="KTP / Surat Pengangkatan / Akta Pengurus"
                          businessId={businessId}
                          entityCode={displayCode}
                          category="pengurus"
                          value={officerDraft.dokumenPendukung}
                          onChange={(file) =>
                            setOfficerDraft((p) => ({ ...p, dokumenPendukung: file }))
                          }
                        />
                      </FormField>
                    </BlockGrid>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowOfficerForm(false)}
                      >
                        Batal
                      </Button>
                      <Button type="button" variant="primary" size="sm" onClick={saveOfficerDraft}>
                        {editingOfficerId ? 'Simpan Perubahan Pengurus' : 'Tambahkan Pengurus'}
                      </Button>
                    </div>
                  </div>
                )}

                <DataTable
                  data={form.officers}
                  columns={officerColumns}
                  rowKey={(r) => r.id}
                  emptyTitle="Belum ada pengurus / penanggung jawab"
                  emptyDescription="Tambahkan Direktur Utama, Direktur, Komisaris, Sekutu, Ketua, atau Penanggung Jawab menggunakan tombol di atas."
                />
              </div>
            )}

            {/* TAB 7: DOKUMEN PERUSAHAAN */}
            {activeTab === 'tab7' && (
              <div className="space-y-4">
                <p className="text-xs text-slate-500">
                  Arsip dokumen legal perusahaan beserta nomor, masa berlaku, dan status verifikasi.
                </p>
                {!showDocForm && (
                  <div className="flex items-center justify-start gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={openCreateDocument}
                    >
                      Tambah Dokumen
                    </Button>
                  </div>
                )}

                {showDocForm && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {editingDocId ? 'Edit Dokumen Perusahaan' : 'Tambah Dokumen Baru'}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowDocForm(false)}
                      >
                        Tutup
                      </Button>
                    </div>

                    <SectionDivider label="Informasi & Masa Berlaku Dokumen" />
                    <BlockGrid cols={12}>
                      <FormField
                        label="Nama Dokumen"
                        htmlFor="d-nama"
                        required
                        error={docErrors.namaDokumen}
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="d-nama"
                          value={docDraft.namaDokumen}
                          hasError={Boolean(docErrors.namaDokumen)}
                          onChange={(e) =>
                            setDocDraft((p) => ({ ...p, namaDokumen: e.target.value }))
                          }
                          placeholder="Contoh: Kartu NPWP Perusahaan"
                        />
                      </FormField>

                      <FormField
                        label="Jenis Dokumen"
                        htmlFor="d-jenis"
                        required
                        error={docErrors.jenisDokumen}
                        className="md:col-span-6"
                      >
                        <SelectInput
                          id="d-jenis"
                          value={docDraft.jenisDokumen}
                          hasError={Boolean(docErrors.jenisDokumen)}
                          onChange={(e) =>
                            setDocDraft((p) => ({ ...p, jenisDokumen: e.target.value }))
                          }
                        >
                          {JENIS_DOKUMEN_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>

                      <FormField label="Nomor Dokumen" htmlFor="d-nomor" className="md:col-span-6">
                        <TextInput
                          id="d-nomor"
                          mono
                          value={docDraft.nomorDokumen}
                          onChange={(e) =>
                            setDocDraft((p) => ({ ...p, nomorDokumen: e.target.value }))
                          }
                          placeholder="Nomor registrasi dokumen"
                        />
                      </FormField>

                      <FormField
                        label="Status Verifikasi"
                        htmlFor="d-status"
                        required
                        error={docErrors.statusVerifikasi}
                        className="md:col-span-6"
                      >
                        <SelectInput
                          id="d-status"
                          value={docDraft.statusVerifikasi}
                          hasError={Boolean(docErrors.statusVerifikasi)}
                          onChange={(e) =>
                            setDocDraft((p) => ({
                              ...p,
                              statusVerifikasi: e.target.value as StatusVerifikasi,
                            }))
                          }
                        >
                          {STATUS_VERIFIKASI_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>

                      <FormField label="Tanggal Terbit" htmlFor="d-terbit" className="md:col-span-6">
                        <TextInput
                          id="d-terbit"
                          type="date"
                          mono
                          value={docDraft.tanggalTerbit}
                          onChange={(e) =>
                            setDocDraft((p) => ({ ...p, tanggalTerbit: e.target.value }))
                          }
                        />
                      </FormField>

                      <FormField
                        label="Tanggal Kedaluwarsa"
                        htmlFor="d-exp"
                        className="md:col-span-6"
                      >
                        <TextInput
                          id="d-exp"
                          type="date"
                          mono
                          value={docDraft.tanggalKedaluwarsa}
                          onChange={(e) =>
                            setDocDraft((p) => ({ ...p, tanggalKedaluwarsa: e.target.value }))
                          }
                        />
                      </FormField>
                    </BlockGrid>

                    <SectionDivider label="Berkas & Keterangan" />
                    <BlockGrid cols={12}>
                      <FormField
                        label="File Dokumen"
                        htmlFor="d-file"
                        required
                        error={docErrors.fileDokumen}
                        className="md:col-span-12"
                      >
                        <FileUploadField
                          id="d-file"
                          hasError={Boolean(docErrors.fileDokumen)}
                          helper="PDF, JPG, atau PNG"
                          businessId={businessId}
                          entityCode={displayCode}
                          category="dokumen"
                          value={docDraft.fileDokumen}
                          onChange={(file) =>
                            setDocDraft((p) => ({ ...p, fileDokumen: file }))
                          }
                        />
                      </FormField>

                      <FormField label="Keterangan" htmlFor="d-ket" className="md:col-span-12">
                        <TextareaInput
                          id="d-ket"
                          rows={2}
                          value={docDraft.keterangan}
                          onChange={(e) =>
                            setDocDraft((p) => ({ ...p, keterangan: e.target.value }))
                          }
                          placeholder="Catatan tambahan terkait dokumen"
                        />
                      </FormField>
                    </BlockGrid>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowDocForm(false)}
                      >
                        Batal
                      </Button>
                      <Button type="button" variant="primary" size="sm" onClick={saveDocumentDraft}>
                        {editingDocId ? 'Simpan Perubahan Dokumen' : 'Tambahkan Dokumen'}
                      </Button>
                    </div>
                  </div>
                )}

                <DataTable
                  data={form.documents}
                  columns={docColumns}
                  rowKey={(r) => r.id}
                  emptyTitle="Belum ada dokumen perusahaan"
                  emptyDescription="Unggah dokumen legal perusahaan seperti Akta, SK, NPWP, SPPKP, atau NIB menggunakan tombol di atas."
                />
              </div>
            )}
          </div>

          {/* Sticky Bottom Stepper & Save Bar */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={currentTabIndex <= 0}
                leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
                onClick={() => setActiveTab(FORM_TABS[currentTabIndex - 1].id)}
              >
                Sebelumnya
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={currentTabIndex >= FORM_TABS.length - 1}
                rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
                onClick={() => setActiveTab(FORM_TABS[currentTabIndex + 1].id)}
              >
                Berikutnya
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={onBack}>
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                leftIcon={<Save className="w-3.5 h-3.5" />}
                loading={saving}
              >
                {isEdit ? 'Simpan Perubahan' : 'Simpan Legal Entity'}
              </Button>
            </div>
          </div>
        </Card>
      </form>
    </div>
  );
}
