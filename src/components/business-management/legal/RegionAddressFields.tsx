import React from 'react';
import { BlockGrid, FormField, SelectInput, TextInput, TextareaInput } from '../../ui';
import type { HeadquartersAddress } from '../../../types/erp';
import { getRegionDropdownOptions, MASTER_WILAYAH_COUNTRY_OPTIONS } from './legalOptions';

export const EMPTY_REGION_ADDRESS: HeadquartersAddress = {
  negara: 'ID',
  provinsi: '',
  kabupatenKota: '',
  kecamatan: '',
  kelurahanDesa: '',
  kodePos: '',
  alamatLengkap: '',
  koordinatPeta: '',
};

export function RegionAddressFields({
  value,
  onChange,
  errors = {},
  errorPrefix = 'branchAddress.',
  onClearError,
  disabled = false,
  idPrefix = 'region-address',
}: {
  value: HeadquartersAddress;
  onChange: (next: HeadquartersAddress) => void;
  errors?: Record<string, string>;
  errorPrefix?: string;
  onClearError?: (fieldKeys: string[]) => void;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const { provinces, cities, districts, villages } = getRegionDropdownOptions(value);

  const errFor = (key: keyof HeadquartersAddress) => errors[`${errorPrefix}${key}`] || errors[key];

  function clearKeys(keys: (keyof HeadquartersAddress)[]) {
    if (!onClearError) return;
    onClearError(keys.flatMap((k) => [`${errorPrefix}${k}`, k]));
  }

  return (
    <div className="space-y-4">
      <BlockGrid cols={3}>
        <FormField
          label="Negara"
          htmlFor={`${idPrefix}-negara`}
          required
          error={errFor('negara')}
        >
          <SelectInput
            id={`${idPrefix}-negara`}
            value={value.negara}
            disabled={disabled}
            hasError={Boolean(errFor('negara'))}
            onChange={(e) => {
              const nextCountry = e.target.value;
              onChange({
                ...value,
                negara: nextCountry,
                provinsi: '',
                kabupatenKota: '',
                kecamatan: '',
                kelurahanDesa: '',
              });
              clearKeys(['negara', 'provinsi', 'kabupatenKota', 'kecamatan', 'kelurahanDesa']);
            }}
          >
            <option value="">-- Pilih Negara --</option>
            {MASTER_WILAYAH_COUNTRY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          label="Provinsi"
          htmlFor={`${idPrefix}-provinsi`}
          required
          error={errFor('provinsi')}
        >
          <SelectInput
            id={`${idPrefix}-provinsi`}
            value={value.provinsi}
            disabled={disabled || !value.negara || provinces.length === 0}
            hasError={Boolean(errFor('provinsi'))}
            onChange={(e) => {
              const nextProv = e.target.value;
              onChange({
                ...value,
                provinsi: nextProv,
                kabupatenKota: '',
                kecamatan: '',
                kelurahanDesa: '',
              });
              clearKeys(['provinsi', 'kabupatenKota', 'kecamatan', 'kelurahanDesa']);
            }}
          >
            <option value="">-- Pilih Provinsi --</option>
            {provinces.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          label="Kabupaten / Kota"
          htmlFor={`${idPrefix}-kota`}
          required
          error={errFor('kabupatenKota')}
        >
          <SelectInput
            id={`${idPrefix}-kota`}
            value={value.kabupatenKota}
            disabled={disabled || !value.provinsi || cities.length === 0}
            hasError={Boolean(errFor('kabupatenKota'))}
            onChange={(e) => {
              const nextCity = e.target.value;
              onChange({
                ...value,
                kabupatenKota: nextCity,
                kecamatan: '',
                kelurahanDesa: '',
              });
              clearKeys(['kabupatenKota', 'kecamatan', 'kelurahanDesa']);
            }}
          >
            <option value="">-- Pilih Kabupaten / Kota --</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectInput>
        </FormField>
      </BlockGrid>

      <BlockGrid cols={3}>
        <FormField
          label="Kecamatan"
          htmlFor={`${idPrefix}-kecamatan`}
          required
          error={errFor('kecamatan')}
        >
          <SelectInput
            id={`${idPrefix}-kecamatan`}
            value={value.kecamatan}
            disabled={disabled || !value.kabupatenKota || districts.length === 0}
            hasError={Boolean(errFor('kecamatan'))}
            onChange={(e) => {
              const nextDistrict = e.target.value;
              onChange({
                ...value,
                kecamatan: nextDistrict,
                kelurahanDesa: '',
              });
              clearKeys(['kecamatan', 'kelurahanDesa']);
            }}
          >
            <option value="">-- Pilih Kecamatan --</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          label="Desa / Kelurahan"
          htmlFor={`${idPrefix}-kelurahan`}
          required
          error={errFor('kelurahanDesa')}
        >
          <SelectInput
            id={`${idPrefix}-kelurahan`}
            value={value.kelurahanDesa}
            disabled={disabled || !value.kecamatan || villages.length === 0}
            hasError={Boolean(errFor('kelurahanDesa'))}
            onChange={(e) => {
              onChange({
                ...value,
                kelurahanDesa: e.target.value,
              });
              clearKeys(['kelurahanDesa']);
            }}
          >
            <option value="">-- Pilih Desa / Kelurahan --</option>
            {villages.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </SelectInput>
        </FormField>

        <FormField
          label="Kode Pos"
          htmlFor={`${idPrefix}-kode-pos`}
          required
          hint={value.negara === 'ID' ? '5 digit angka kode pos' : '3–12 karakter kode pos'}
          error={errFor('kodePos')}
        >
          <TextInput
            id={`${idPrefix}-kode-pos`}
            value={value.kodePos}
            disabled={disabled}
            mono
            maxLength={12}
            placeholder={value.negara === 'ID' ? '60286' : 'Kode pos'}
            hasError={Boolean(errFor('kodePos'))}
            onChange={(e) => {
              onChange({
                ...value,
                kodePos: e.target.value,
              });
              clearKeys(['kodePos']);
            }}
          />
        </FormField>
      </BlockGrid>

      <FormField
        label="Alamat Jalan, Nomor, atau Detail Lokasi"
        htmlFor={`${idPrefix}-alamat`}
        required
        hint="Cantumkan nama jalan, nomor bangunan, gedung, lantai, atau RT/RW"
        error={errFor('alamatLengkap')}
      >
        <TextareaInput
          id={`${idPrefix}-alamat`}
          rows={2}
          value={value.alamatLengkap}
          disabled={disabled}
          placeholder="Contoh: Jl. Dharmawangsa No. 15, Lantai 2"
          hasError={Boolean(errFor('alamatLengkap'))}
          onChange={(e) => {
            onChange({
              ...value,
              alamatLengkap: e.target.value,
            });
            clearKeys(['alamatLengkap']);
          }}
        />
      </FormField>

      <FormField
        label="Titik Koordinat / Link Google Maps"
        htmlFor={`${idPrefix}-koordinat`}
        hint="Opsional — masukkan koordinat (mis. -7.2675, 112.7580) atau URL https://maps.google.com/..."
        error={errFor('koordinatPeta')}
      >
        <TextInput
          id={`${idPrefix}-koordinat`}
          value={value.koordinatPeta}
          disabled={disabled}
          mono
          placeholder="-7.2675, 112.7580 atau https://maps.app.goo.gl/..."
          hasError={Boolean(errFor('koordinatPeta'))}
          onChange={(e) => {
            onChange({
              ...value,
              koordinatPeta: e.target.value,
            });
            clearKeys(['koordinatPeta']);
          }}
        />
      </FormField>
    </div>
  );
}
