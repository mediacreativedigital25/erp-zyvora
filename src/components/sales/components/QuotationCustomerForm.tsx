import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Clock,
  CreditCard,
  Lock,
  Mail,
  MapPin,
  Phone,
  User,
  Users,
} from 'lucide-react';
import {
  Card,
  FormField,
  SelectInput,
  TextInput,
  TextareaInput,
} from '../../ui';
import { formatIDR } from '../../../utils/quotationCalculator';
import {
  fetchDistricts,
  fetchProvinces,
  fetchRegencies,
  fetchVillages,
  getStaticDistricts,
  getStaticRegencies,
  getStaticVillages,
  type RegionItem,
} from '../../../utils/wilayahService';
import type {
  CustomerOption,
  QuotationFormData,
  QuotationPaymentTerm,
} from '../types/quotation.types';
import { SearchableSelect } from './SearchableSelect';

interface QuotationCustomerFormProps {
  data: QuotationFormData;
  customers: CustomerOption[];
  grandTotal?: number;
  errors: Record<string, string>;
  onChange: (patch: Partial<QuotationFormData>) => void;
}

function formatCustomerAddress(customer: CustomerOption): string {
  const addr =
    customer.addresses?.find((a) => a.isPrimary) || customer.addresses?.[0];
  if (!addr) return '';
  return [addr.address, addr.city, addr.province, addr.postalCode]
    .filter(Boolean)
    .join(', ');
}

function buildPaymentTermsFromCustomer(paymentTerm?: string): QuotationPaymentTerm[] {
  const raw = (paymentTerm || '').trim();
  if (!raw) return [];
  if (raw.toLowerCase().includes('50%')) {
    return [
      {
        id: 'pt-cust-1',
        label: 'DP 50%',
        type: 'PERCENT',
        value: 50,
        dueCondition: `Sesuai profil customer (${raw})`,
      },
      {
        id: 'pt-cust-2',
        label: 'Pelunasan 50%',
        type: 'PERCENT',
        value: 50,
        dueCondition: 'Sebelum serah terima / selesai',
      },
    ];
  }
  return [
    {
      id: 'pt-cust-1',
      label: raw,
      type: 'PERCENT',
      value: 100,
      dueCondition: `Sesuai ketentuan customer (${raw})`,
    },
  ];
}

function computeEventDuration(
  startDate: string,
  endDate: string,
  startTime: string,
  endTime: string
): string {
  const hasDates = Boolean(startDate);
  const effectiveEndDate = endDate || startDate;
  const hasTimes = Boolean(startTime && endTime);

  if (hasDates && hasTimes) {
    const startMs = new Date(`${startDate}T${startTime}:00`).getTime();
    const endMs = new Date(`${effectiveEndDate}T${endTime}:00`).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
      const totalMinutes = Math.round((endMs - startMs) / 60000);
      const days = Math.floor(totalMinutes / (24 * 60));
      const remMinutesAfterDays = totalMinutes % (24 * 60);
      const hours = Math.floor(remMinutesAfterDays / 60);
      const mins = remMinutesAfterDays % 60;
      const parts: string[] = [];
      if (days > 0) parts.push(`${days} Hari`);
      if (hours > 0) parts.push(`${hours} Jam`);
      if (mins > 0) parts.push(`${mins} Menit`);
      return parts.join(' ') || '0 Jam';
    }
  }

  if (hasTimes && (!hasDates || startDate === effectiveEndDate)) {
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    if ([sh, sm, eh, em].every((n) => Number.isFinite(n))) {
      const diffMins = eh * 60 + em - (sh * 60 + sm);
      if (diffMins > 0) {
        const h = Math.floor(diffMins / 60);
        const m = diffMins % 60;
        if (h > 0 && m > 0) return `${h} Jam ${m} Menit`;
        if (h > 0) return `${h} Jam`;
        return `${m} Menit`;
      }
    }
  }

  if (startDate && endDate && endDate >= startDate) {
    const startMs = new Date(`${startDate}T00:00:00`).getTime();
    const endMs = new Date(`${endDate}T00:00:00`).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
      const dayCount = Math.round((endMs - startMs) / (24 * 3600 * 1000)) + 1;
      return `${dayCount} Hari`;
    }
  }

  return '';
}

export function QuotationCustomerForm({
  data,
  customers,
  grandTotal = 0,
  errors,
  onChange,
}: QuotationCustomerFormProps) {
  const [infoTab, setInfoTab] = useState<'profile' | 'payment'>('profile');
  const [provinces, setProvinces] = useState<RegionItem[]>([]);
  const [regencies, setRegencies] = useState<RegionItem[]>([]);
  const [districts, setDistricts] = useState<RegionItem[]>([]);
  const [villages, setVillages] = useState<RegionItem[]>([]);

  const activeCustomers = useMemo(
    () => customers.filter((c) => c.customerStatus === 'ACTIVE'),
    [customers]
  );

  const selectedCustomer = useMemo(
    () => activeCustomers.find((c) => c.id === data.customerId) || null,
    [activeCustomers, data.customerId]
  );

  const customerContacts = useMemo(() => {
    if (!selectedCustomer) return [];
    if (Array.isArray(selectedCustomer.contacts) && selectedCustomer.contacts.length > 0) {
      return selectedCustomer.contacts;
    }
    const fallbackName = selectedCustomer.contactPerson || selectedCustomer.customerName;
    return [
      {
        id: `pic-default-${selectedCustomer.id}`,
        name: fallbackName,
        position: '',
        email: selectedCustomer.email,
        phone: selectedCustomer.phoneNumber,
        isPrimary: true,
      },
    ];
  }, [selectedCustomer]);

  const effectiveCustomerType = selectedCustomer?.customerType || data.customerType;
  const isEventCustomer = effectiveCustomerType === 'EVENT';

  useEffect(() => {
    if (!isEventCustomer) return;
    let active = true;
    fetchProvinces().then((provs) => {
      if (active) setProvinces(Array.isArray(provs) ? provs : []);
    });
    return () => {
      active = false;
    };
  }, [isEventCustomer]);

  // Hydrate cascading region dropdowns when editing existing quotation or prefilled address
  useEffect(() => {
    if (!isEventCustomer || !data.eventProvince || provinces.length === 0) return;
    let active = true;
    (async () => {
      const prov = provinces.find((p) => p.name === data.eventProvince);
      const regs = prov
        ? await fetchRegencies(prov.id)
        : getStaticRegencies(data.eventProvince || '');
      const safeRegs =
        Array.isArray(regs) && regs.length > 0
          ? regs
          : getStaticRegencies(data.eventProvince || '');
      if (!active) return;
      setRegencies(safeRegs);

      if (data.eventRegency) {
        const reg = safeRegs.find((r) => r.name === data.eventRegency);
        const dists = reg
          ? await fetchDistricts(reg.id)
          : getStaticDistricts(data.eventProvince || '', data.eventRegency);
        const safeDists =
          Array.isArray(dists) && dists.length > 0
            ? dists
            : getStaticDistricts(data.eventProvince || '', data.eventRegency);
        if (!active) return;
        setDistricts(safeDists);

        if (data.eventDistrict) {
          const dist = safeDists.find((d) => d.name === data.eventDistrict);
          const vills = dist
            ? await fetchVillages(dist.id)
            : getStaticVillages(
                data.eventProvince || '',
                data.eventRegency,
                data.eventDistrict
              );
          const safeVills =
            Array.isArray(vills) && vills.length > 0
              ? vills
              : getStaticVillages(
                  data.eventProvince || '',
                  data.eventRegency,
                  data.eventDistrict
                );
          if (!active) return;
          setVillages(safeVills);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isEventCustomer, data.eventProvince, data.eventRegency, data.eventDistrict, provinces]);

  async function handleEventProvinceChange(provName: string) {
    onChange({
      eventProvince: provName,
      eventRegency: '',
      eventDistrict: '',
      eventVillage: '',
      eventPostalCode: '',
    });
    setRegencies([]);
    setDistricts([]);
    setVillages([]);
    if (!provName) return;
    const prov = provinces.find((p) => p.name === provName);
    const regs = prov ? await fetchRegencies(prov.id) : getStaticRegencies(provName);
    setRegencies(Array.isArray(regs) && regs.length > 0 ? regs : getStaticRegencies(provName));
  }

  async function handleEventRegencyChange(regName: string) {
    onChange({
      eventRegency: regName,
      eventDistrict: '',
      eventVillage: '',
      eventPostalCode: '',
    });
    setDistricts([]);
    setVillages([]);
    if (!regName) return;
    const reg = regencies.find((r) => r.name === regName);
    const dists = reg
      ? await fetchDistricts(reg.id)
      : getStaticDistricts(data.eventProvince || '', regName);
    setDistricts(
      Array.isArray(dists) && dists.length > 0
        ? dists
        : getStaticDistricts(data.eventProvince || '', regName)
    );
  }

  async function handleEventDistrictChange(distName: string) {
    onChange({
      eventDistrict: distName,
      eventVillage: '',
      eventPostalCode: '',
    });
    setVillages([]);
    if (!distName) return;
    const dist = districts.find((d) => d.name === distName);
    const vills = dist
      ? await fetchVillages(dist.id)
      : getStaticVillages(data.eventProvince || '', data.eventRegency || '', distName);
    setVillages(
      Array.isArray(vills) && vills.length > 0
        ? vills
        : getStaticVillages(data.eventProvince || '', data.eventRegency || '', distName)
    );
  }

  function handleEventVillageChange(villName: string) {
    const vill = villages.find((v) => v.name === villName);
    onChange({
      eventVillage: villName,
      eventPostalCode: vill?.postal_code || data.eventPostalCode || '',
    });
  }

  function handleScheduleFieldChange(
    patch: Partial<
      Pick<
        QuotationFormData,
        'eventStartDate' | 'eventEndDate' | 'eventStartTime' | 'eventEndTime'
      >
    >
  ) {
    const nextStartDate = patch.eventStartDate ?? data.eventStartDate;
    const nextEndDate = patch.eventEndDate ?? data.eventEndDate;
    const nextStartTime = patch.eventStartTime ?? (data.eventStartTime || '');
    const nextEndTime = patch.eventEndTime ?? (data.eventEndTime || '');
    const computed = computeEventDuration(
      nextStartDate,
      nextEndDate,
      nextStartTime,
      nextEndTime
    );
    onChange({
      ...patch,
      ...(computed ? { eventDuration: computed } : {}),
    });
  }

  function getCustomerTypeLabel(type?: string): string {
    if (type === 'EVENT') return 'Event';
    if (type === 'PERUSAHAAN') return 'Perusahaan';
    return 'Individu';
  }

  function handleSelectCustomer(customerId: string) {
    const cust = activeCustomers.find((c) => c.id === customerId);
    if (!cust) {
      onChange({
        customerId: '',
        customerCode: '',
        customerType: undefined,
        customerName: '',
        companyName: '',
        customerContactId: '',
        customerContactName: '',
        customerEmail: '',
        customerPhone: '',
        customerAddress: '',
        customerNpwp: '',
        projectTitle: '',
        eventStartDate: '',
        eventEndDate: '',
        eventStartTime: '',
        eventEndTime: '',
        eventDuration: '',
        projectLocation: '',
        eventProvince: '',
        eventRegency: '',
        eventDistrict: '',
        eventVillage: '',
        eventPostalCode: '',
        eventAddressDetail: '',
        eventParticipantCount: '',
        eventLocationNotes: '',
        paymentTerms: [],
        paymentMethod: 'Transfer Bank',
        scheduleNotes: '',
        customerNotes: '',
        internalNotes: '',
      });
      return;
    }

    const contacts =
      Array.isArray(cust.contacts) && cust.contacts.length > 0
        ? cust.contacts
        : [
            {
              id: `pic-default-${cust.id}`,
              name: cust.contactPerson || cust.customerName,
              email: cust.email,
              phone: cust.phoneNumber,
              isPrimary: true,
            },
          ];
    const primaryPic = contacts.find((p) => p.isPrimary) || contacts[0];
    const isEvent = cust.customerType === 'EVENT';

    onChange({
      customerId: cust.id,
      customerCode: cust.customerCode,
      customerType: cust.customerType,
      customerName: cust.customerName,
      companyName: cust.companyName || cust.displayName || cust.customerName,
      customerContactId: primaryPic?.id || '',
      customerContactName: primaryPic?.name || cust.contactPerson || cust.customerName,
      customerEmail: primaryPic?.email || cust.email || '',
      customerPhone: primaryPic?.phone || cust.phoneNumber || cust.whatsappNumber || '',
      customerAddress: formatCustomerAddress(cust),
      customerNpwp: cust.npwp || cust.taxNumber || '',
      paymentTerms: buildPaymentTermsFromCustomer(cust.paymentTerm),
      paymentMethod: cust.preferredPaymentMethod || 'Transfer Bank',
      scheduleNotes: '',
      customerNotes: cust.specialInstructions || '',
      internalNotes: cust.internalNotes || '',
      ...(isEvent
        ? {}
        : {
            projectTitle: '',
            eventStartDate: '',
            eventEndDate: '',
            eventStartTime: '',
            eventEndTime: '',
            eventDuration: '',
            projectLocation: '',
            eventProvince: '',
            eventRegency: '',
            eventDistrict: '',
            eventVillage: '',
            eventPostalCode: '',
            eventAddressDetail: '',
            eventParticipantCount: '',
            eventLocationNotes: '',
          }),
    });
  }

  function handleSelectPic(picId: string) {
    const pic = customerContacts.find((p) => p.id === picId);
    if (!pic) return;
    onChange({
      customerContactId: pic.id,
      customerContactName: pic.name,
      customerEmail: pic.email || selectedCustomer?.email || data.customerEmail,
      customerPhone: pic.phone || selectedCustomer?.phoneNumber || data.customerPhone,
    });
  }

  return (
    <div className="space-y-5">
      <Card
        title="Data Pelanggan (CRM)"
        subtitle="Pilih pelanggan aktif dari master Customer. Informasi detail akan terisi otomatis."
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <FormField
              label="Pilih Pelanggan"
              required
              error={errors.customerId}
              hint="Hanya menampilkan pelanggan dengan status Aktif."
            >
              <SearchableSelect
                value={data.customerId}
                hasError={Boolean(errors.customerId)}
                placeholder="Cari kode atau nama pelanggan..."
                searchPlaceholder="Ketik kode customer atau nama..."
                emptyText="Pelanggan aktif tidak ditemukan."
                options={activeCustomers.map((c) => ({
                  value: c.id,
                  code: c.customerCode,
                  label: c.customerName,
                  subtitle: [getCustomerTypeLabel(c.customerType), c.companyName, c.email]
                    .filter(Boolean)
                    .join(' • '),
                }))}
                onChange={handleSelectCustomer}
              />
            </FormField>

            <FormField
              label="PIC Tujuan Penawaran"
              hint={
                customerContacts.length > 1
                  ? 'Pelanggan memiliki beberapa PIC — pilih kontak tujuan penawaran.'
                  : 'Terisi otomatis dari profil PIC pelanggan.'
              }
            >
              {customerContacts.length > 1 ? (
                <SelectInput
                  value={data.customerContactId}
                  onChange={(e) => handleSelectPic(e.target.value)}
                >
                  {customerContacts.map((pic) => (
                    <option key={pic.id} value={pic.id}>
                      {pic.name}
                      {pic.position ? ` (${pic.position})` : ''}
                    </option>
                  ))}
                </SelectInput>
              ) : (
                <TextInput
                  value={data.customerContactName || '-'}
                  readOnly
                  disabled
                  className="bg-slate-50"
                />
              )}
            </FormField>
          </div>

          {data.customerId ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0D5C7A]" />
                  <span className="text-xs font-bold text-slate-900">
                    Informasi Pelanggan Otomatis
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 rounded">
                    Tipe: {getCustomerTypeLabel(effectiveCustomerType)}
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-sky-50 text-[#0D5C7A] border border-sky-200 rounded">
                    {data.customerCode}
                  </span>
                </div>
              </div>

              {/* Sub-tab navigasi Informasi Pelanggan Otomatis */}
              <div className="flex items-center gap-5 border-b border-slate-200 mb-4 -mx-4 px-4 bg-white/60">
                <button
                  type="button"
                  onClick={() => setInfoTab('profile')}
                  className={`inline-flex items-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                    infoTab === 'profile'
                      ? 'border-[#0D5C7A] text-[#0D5C7A]'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  Data Pelanggan
                </button>
                <button
                  type="button"
                  onClick={() => setInfoTab('payment')}
                  className={`inline-flex items-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                    infoTab === 'payment'
                      ? 'border-[#0D5C7A] text-[#0D5C7A]'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Ketentuan Pembayaran
                </button>
              </div>

              {infoTab === 'profile' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block">
                      Nama Perusahaan / Pelanggan
                    </span>
                    <span className="font-semibold text-slate-900">
                      {data.companyName || data.customerName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block flex items-center gap-1">
                      <User className="w-3 h-3" /> Nama PIC Customer
                    </span>
                    <span className="font-semibold text-slate-900">
                      {data.customerContactName || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">NPWP</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {data.customerNpwp || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block flex items-center gap-1">
                      <Mail className="w-3 h-3" /> Email
                    </span>
                    <span className="font-medium text-slate-800">
                      {data.customerEmail || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block flex items-center gap-1">
                      <Phone className="w-3 h-3" /> Nomor Telepon
                    </span>
                    <span className="font-mono font-medium text-slate-800">
                      {data.customerPhone || '-'}
                    </span>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-1">
                    <span className="text-[11px] text-slate-500 block flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> Alamat
                    </span>
                    <span className="font-medium text-slate-700">
                      {data.customerAddress || '-'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Syarat / Term Pembayaran
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedCustomer?.paymentTerm ||
                          (data.paymentTerms?.length
                            ? data.paymentTerms.map((t) => t.label).join(' • ')
                            : '-')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Metode Pembayaran
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedCustomer?.preferredPaymentMethod ||
                          data.paymentMethod ||
                          '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Batas Kredit (Credit Limit)
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {selectedCustomer?.creditLimit !== undefined
                          ? formatIDR(selectedCustomer.creditLimit)
                          : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Kategori Harga &amp; Pajak
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedCustomer?.priceCategory || '-'}
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        {[
                          selectedCustomer?.taxStatus || '-',
                          selectedCustomer?.defaultCurrency || 'IDR',
                        ].join(' • ')}
                      </span>
                    </div>
                  </div>

                  {data.paymentTerms && data.paymentTerms.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                      <div className="px-3 py-1.5 bg-slate-100/70 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        Rincian Termin Pembayaran Customer
                      </div>
                      <div className="divide-y divide-slate-100">
                        {data.paymentTerms.map((term) => {
                          const nominal =
                            term.type === 'PERCENT'
                              ? Math.round(
                                  (grandTotal * (Number(term.value) || 0)) / 100
                                )
                              : Number(term.value) || 0;
                          return (
                            <div
                              key={term.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                            >
                              <div>
                                <span className="font-semibold text-slate-900">
                                  {term.label}
                                </span>
                                {term.dueCondition && (
                                  <span className="text-[11px] text-slate-500 ml-2">
                                    ({term.dueCondition})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 font-mono">
                                <span className="text-slate-500">
                                  {term.type === 'PERCENT'
                                    ? `${term.value}%`
                                    : formatIDR(term.value)}
                                </span>
                                <span className="font-semibold text-[#0D5C7A]">
                                  {formatIDR(nominal)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(selectedCustomer?.specialInstructions ||
                    data.customerNotes ||
                    selectedCustomer?.internalNotes ||
                    data.internalNotes) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                        <span className="text-[11px] font-semibold text-slate-600 block mb-1">
                          Instruksi Khusus Customer
                        </span>
                        <span className="text-slate-700 whitespace-pre-line">
                          {selectedCustomer?.specialInstructions ||
                            data.customerNotes ||
                            '-'}
                        </span>
                      </div>
                      <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-2.5">
                        <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 mb-1">
                          <Lock className="w-3 h-3 text-amber-700" />
                          Catatan Internal Customer
                        </span>
                        <span className="text-slate-700 block whitespace-pre-line">
                          {selectedCustomer?.internalNotes ||
                            data.internalNotes ||
                            '-'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-6 px-4 text-center text-xs text-slate-500">
              Pilih pelanggan di atas untuk menampilkan detail perusahaan, PIC, kontak, alamat, dan NPWP secara otomatis.
            </div>
          )}
        </div>
      </Card>

      {isEventCustomer && (
        <Card
          title="Identitas Event / Proyek"
          subtitle="Tentukan nama proyek, jadwal lengkap, jumlah peserta, venue, dan alamat lokasi dari provinsi hingga desa/kelurahan."
        >
          <div className="space-y-6">
            {/* Judul Event / Proyek */}
            <FormField
              label="Judul Event / Proyek"
              required
              error={errors.projectTitle}
            >
              <TextInput
                value={data.projectTitle}
                hasError={Boolean(errors.projectTitle)}
                placeholder="cth: Wedding Package Grand Ballroom / Corporate Gala Dinner 2026"
                onChange={(e) => onChange({ projectTitle: e.target.value })}
              />
            </FormField>

            {/* Jadwal, Jam, Durasi & Jumlah Peserta */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Clock className="w-3.5 h-3.5 text-[#0D5C7A]" />
                <span>Jadwal Pelaksanaan &amp; Kapasitas</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <FormField label="Tanggal Mulai">
                  <TextInput
                    type="date"
                    value={data.eventStartDate}
                    onChange={(e) =>
                      handleScheduleFieldChange({ eventStartDate: e.target.value })
                    }
                    className="font-mono"
                  />
                </FormField>

                <FormField label="Tanggal Selesai" error={errors.eventEndDate}>
                  <TextInput
                    type="date"
                    value={data.eventEndDate}
                    min={data.eventStartDate || undefined}
                    hasError={Boolean(errors.eventEndDate)}
                    onChange={(e) =>
                      handleScheduleFieldChange({ eventEndDate: e.target.value })
                    }
                    className="font-mono"
                  />
                </FormField>

                <FormField label="Jumlah Peserta">
                  <div className="relative">
                    <TextInput
                      type="number"
                      min={0}
                      value={data.eventParticipantCount ?? ''}
                      hasError={Boolean(errors.eventParticipantCount)}
                      placeholder="cth: 500"
                      mono
                      onChange={(e) => {
                        const raw = e.target.value;
                        onChange({
                          eventParticipantCount: raw === '' ? '' : Math.max(0, Number(raw)),
                        });
                      }}
                    />
                  </div>
                </FormField>

                <FormField label="Jam Mulai">
                  <TextInput
                    type="time"
                    value={data.eventStartTime || ''}
                    onChange={(e) =>
                      handleScheduleFieldChange({ eventStartTime: e.target.value })
                    }
                    className="font-mono"
                  />
                </FormField>

                <FormField label="Jam Selesai" error={errors.eventEndTime}>
                  <TextInput
                    type="time"
                    value={data.eventEndTime || ''}
                    hasError={Boolean(errors.eventEndTime)}
                    onChange={(e) =>
                      handleScheduleFieldChange({ eventEndTime: e.target.value })
                    }
                    className="font-mono"
                  />
                </FormField>

                <FormField
                  label="Durasi"
                  hint="Terhitung otomatis dari tanggal & jam, dapat disesuaikan."
                >
                  <TextInput
                    value={data.eventDuration || ''}
                    placeholder="cth: 8 Jam / 2 Hari"
                    onChange={(e) => onChange({ eventDuration: e.target.value })}
                  />
                </FormField>
              </div>
            </div>

            {/* Venue & Alamat Lokasi Lengkap (Provinsi hingga Desa/Kelurahan) */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <MapPin className="w-3.5 h-3.5 text-[#0D5C7A]" />
                <span>Lokasi / Venue &amp; Alamat Lengkap (Provinsi s.d. Desa/Kelurahan)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <FormField
                  label="Nama Lokasi / Venue"
                  className="sm:col-span-2 lg:col-span-3"
                >
                  <TextInput
                    value={data.projectLocation}
                    placeholder="cth: Grand Ballroom Hotel Mulia Senayan / Gedung Sabuga"
                    onChange={(e) => onChange({ projectLocation: e.target.value })}
                  />
                </FormField>

                <FormField label="Provinsi">
                  <SelectInput
                    value={data.eventProvince || ''}
                    onChange={(e) => handleEventProvinceChange(e.target.value)}
                  >
                    <option value="">-- Pilih Provinsi --</option>
                    {provinces.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Kabupaten / Kota">
                  <SelectInput
                    value={data.eventRegency || ''}
                    disabled={!data.eventProvince}
                    onChange={(e) => handleEventRegencyChange(e.target.value)}
                  >
                    <option value="">-- Pilih Kabupaten / Kota --</option>
                    {regencies.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Kecamatan">
                  <SelectInput
                    value={data.eventDistrict || ''}
                    disabled={!data.eventRegency}
                    onChange={(e) => handleEventDistrictChange(e.target.value)}
                  >
                    <option value="">-- Pilih Kecamatan --</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Desa / Kelurahan">
                  <SelectInput
                    value={data.eventVillage || ''}
                    disabled={!data.eventDistrict}
                    onChange={(e) => handleEventVillageChange(e.target.value)}
                  >
                    <option value="">-- Pilih Desa / Kelurahan --</option>
                    {villages.map((v) => (
                      <option key={v.id} value={v.name}>
                        {v.name} {v.postal_code ? `(${v.postal_code})` : ''}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>

                <FormField label="Kode Pos">
                  <TextInput
                    value={data.eventPostalCode || ''}
                    maxLength={10}
                    mono
                    placeholder="cth: 10270"
                    onChange={(e) => onChange({ eventPostalCode: e.target.value })}
                  />
                </FormField>

                <div className="hidden lg:block" />

                <FormField
                  label="Alamat Lokasi (Jalan, Nomor, Gedung, RT/RW)"
                  className="sm:col-span-2 lg:col-span-3"
                >
                  <TextareaInput
                    rows={2}
                    value={data.eventAddressDetail || ''}
                    placeholder="cth: Jl. Asia Afrika No. 8, Gelora, RT 001 / RW 003 (Belakang Pintu Timur)"
                    onChange={(e) => onChange({ eventAddressDetail: e.target.value })}
                  />
                </FormField>

                <FormField
                  label="Catatan Lokasi"
                  className="sm:col-span-2 lg:col-span-3"
                >
                  <TextareaInput
                    rows={2}
                    value={data.eventLocationNotes || ''}
                    placeholder="cth: Akses loading barang melalui basement B1, maksimal tinggi kendaraan 3.2m, izin parkir kru..."
                    onChange={(e) => onChange({ eventLocationNotes: e.target.value })}
                  />
                </FormField>
              </div>
            </div>

            {(data.eventStartDate ||
              data.eventEndDate ||
              data.eventStartTime ||
              data.eventEndTime ||
              data.eventDuration ||
              data.eventParticipantCount ||
              data.projectLocation ||
              data.eventProvince) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#0D5C7A] bg-[#E6F4FA]/70 border border-sky-200/70 rounded-lg px-3.5 py-2.5">
                {(data.eventStartDate || data.eventEndDate) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Jadwal:{' '}
                      <strong>
                        {data.eventStartDate || '-'}
                        {data.eventEndDate && data.eventEndDate !== data.eventStartDate
                          ? ` s.d. ${data.eventEndDate}`
                          : ''}
                      </strong>
                    </span>
                  </span>
                )}
                {(data.eventStartTime || data.eventEndTime || data.eventDuration) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Waktu:{' '}
                      <strong className="font-mono">
                        {data.eventStartTime || '--:--'} - {data.eventEndTime || '--:--'}
                      </strong>
                      {data.eventDuration ? ` (${data.eventDuration})` : ''}
                    </span>
                  </span>
                )}
                {data.eventParticipantCount !== undefined &&
                  data.eventParticipantCount !== '' && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Peserta: <strong>{data.eventParticipantCount} Orang</strong>
                      </span>
                    </span>
                  )}
                {(data.projectLocation ||
                  data.eventVillage ||
                  data.eventDistrict ||
                  data.eventRegency ||
                  data.eventProvince) && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Lokasi:{' '}
                      <strong>
                        {[
                          data.projectLocation,
                          data.eventAddressDetail,
                          data.eventVillage ? `Desa/Kel. ${data.eventVillage}` : '',
                          data.eventDistrict ? `Kec. ${data.eventDistrict}` : '',
                          data.eventRegency,
                          data.eventProvince,
                          data.eventPostalCode,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </strong>
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
