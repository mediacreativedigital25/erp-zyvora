import React from 'react';
import type { CustomerFormData } from '../types/customer.types';
import { FormField, TextInput, SelectInput } from '../../ui';

interface CustomerProfileInfoProps {
  data: CustomerFormData;
  onChange: (fields: Partial<CustomerFormData>) => void;
  errors?: Record<string, string>;
}

export function CustomerProfileInfo({ data, onChange, errors = {} }: CustomerProfileInfoProps) {
  const isIndividu = data.customerType === 'INDIVIDU';
  const isEvent = data.customerType === 'EVENT';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div>
        <h3 className="text-sm font-bold text-slate-900">
          {isEvent
            ? 'Informasi Keperluan Event / Acara'
            : isIndividu
            ? 'Informasi Detail Individu (Perorangan)'
            : 'Informasi Perusahaan / Korporasi'}
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          {isEvent
            ? 'Atribut khusus perencanaan event, tanggal pelaksanaan, estimasi tamu, dan preferensi venue.'
            : isIndividu
            ? 'Atribut khusus untuk pelanggan perorangan.'
            : 'Atribut legalitas dan profil korporasi pelanggan.'}
        </p>
      </div>

      {isEvent ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <FormField label="Jenis Event (Event Type)">
            <SelectInput
              value={data.eventType}
              onChange={(e) => onChange({ eventType: e.target.value })}
            >
              <option value="Wedding / Pernikahan">Wedding / Pernikahan</option>
              <option value="Gala Dinner">Gala Dinner</option>
              <option value="Corporate Gathering">Corporate Gathering</option>
              <option value="Birthday Party">Birthday Party</option>
              <option value="Exhibition / Launching">Exhibition / Launching</option>
              <option value="Seminar / Conference">Seminar / Conference</option>
            </SelectInput>
          </FormField>

          <FormField label="Estimasi Tanggal Event">
            <TextInput
              type="date"
              value={data.eventDate}
              onChange={(e) => onChange({ eventDate: e.target.value })}
            />
          </FormField>

          <FormField label="Estimasi Skala Tamu (Guest Scale)">
            <TextInput
              value={data.guestScale}
              onChange={(e) => onChange({ guestScale: e.target.value })}
              placeholder="cth: 500 Pax / 300 Undangan"
            />
          </FormField>

          <FormField label="Lokasi / Venue Pilihan">
            <TextInput
              value={data.eventVenue}
              onChange={(e) => onChange({ eventVenue: e.target.value })}
              placeholder="cth: Grand Ballroom Hotel Mulia / Garden Outdoor"
            />
          </FormField>

          <FormField label="Tema / Konsep Dekorasi">
            <TextInput
              value={data.decorationTheme}
              onChange={(e) => onChange({ decorationTheme: e.target.value })}
              placeholder="cth: Rustic Modern / Traditional Javanese Luxury"
            />
          </FormField>

          <FormField label="Estimasi Anggaran Event (Rp)">
            <TextInput
              type="number"
              value={data.eventBudget}
              onChange={(e) => onChange({ eventBudget: Number(e.target.value) })}
              placeholder="cth: 150000000"
            />
          </FormField>
        </div>
      ) : isIndividu ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <FormField label="Jenis Kelamin">
            <SelectInput
              value={data.gender}
              onChange={(e) => onChange({ gender: e.target.value as any })}
            >
              <option value="">-- Pilih Jenis Kelamin --</option>
              <option value="LAKI_LAKI">Laki-laki</option>
              <option value="PEREMPUAN">Perempuan</option>
            </SelectInput>
          </FormField>

          <FormField label="Tanggal Lahir">
            <TextInput
              type="date"
              value={data.dateOfBirth}
              onChange={(e) => onChange({ dateOfBirth: e.target.value })}
            />
          </FormField>

          <FormField label="Tipe Identitas">
            <SelectInput
              value={data.identityType}
              onChange={(e) => onChange({ identityType: e.target.value })}
            >
              <option value="KTP">KTP</option>
              <option value="PASPOR">Paspor</option>
              <option value="SIM">SIM</option>
            </SelectInput>
          </FormField>

          <FormField label="Nomor Identitas">
            <TextInput
              value={data.identityNumber}
              onChange={(e) => onChange({ identityNumber: e.target.value })}
              placeholder="cth: 3171234567890001"
            />
          </FormField>

          <FormField label="Pekerjaan / Profesi">
            <TextInput
              value={data.occupation}
              onChange={(e) => onChange({ occupation: e.target.value })}
              placeholder="cth: Dokter / Pengusaha / Karyawan Swasta"
            />
          </FormField>

          <FormField label="Perusahaan / Tempat Kerja">
            <TextInput
              value={data.companyWorkplace}
              onChange={(e) => onChange({ companyWorkplace: e.target.value })}
              placeholder="cth: RS Sentosa Medica"
            />
          </FormField>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <FormField label="Nama Perusahaan" required error={errors.companyName}>
            <TextInput
              value={data.companyName}
              onChange={(e) => onChange({ companyName: e.target.value })}
              placeholder="cth: PT Global Kreasi Mandiri"
            />
          </FormField>

          <FormField label="Bentuk Badan Usaha">
            <SelectInput
              value={data.businessType}
              onChange={(e) => onChange({ businessType: e.target.value })}
            >
              <option value="PT">PT (Perseroan Terbatas)</option>
              <option value="CV">CV (Commanditaire Vennootschap)</option>
              <option value="Firma">Firma</option>
              <option value="Yayasan">Yayasan</option>
              <option value="Koperasi">Koperasi</option>
            </SelectInput>
          </FormField>

          <FormField label="Industri / Sektor Bisnis">
            <TextInput
              value={data.industry}
              onChange={(e) => onChange({ industry: e.target.value })}
              placeholder="cth: Event Organizer & Hospitality"
            />
          </FormField>

          <FormField label="NPWP Perusahaan">
            <TextInput
              value={data.npwp}
              onChange={(e) => onChange({ npwp: e.target.value })}
              placeholder="cth: 01.234.567.8-901.000"
            />
          </FormField>

          <FormField label="Website Perusahaan">
            <TextInput
              value={data.companyWebsite}
              onChange={(e) => onChange({ companyWebsite: e.target.value })}
              placeholder="cth: https://www.company.co.id"
            />
          </FormField>

          <FormField label="Skala / Ukuran Perusahaan">
            <SelectInput
              value={data.companySize}
              onChange={(e) => onChange({ companySize: e.target.value })}
            >
              <option value="1-10 Karyawan">1 - 10 Karyawan</option>
              <option value="11-50 Karyawan">11 - 50 Karyawan</option>
              <option value="51-200 Karyawan">51 - 200 Karyawan</option>
              <option value="200+ Karyawan">200+ Karyawan</option>
            </SelectInput>
          </FormField>

          <FormField label="Nama Contact Person (PIC)">
            <TextInput
              value={data.contactPerson}
              onChange={(e) => onChange({ contactPerson: e.target.value })}
              placeholder="cth: Ibu Siti Rahmawati"
            />
          </FormField>

          <FormField label="Jabatan PIC">
            <TextInput
              value={data.position}
              onChange={(e) => onChange({ position: e.target.value })}
              placeholder="cth: Purchasing Manager"
            />
          </FormField>
        </div>
      )}
    </div>
  );
}
