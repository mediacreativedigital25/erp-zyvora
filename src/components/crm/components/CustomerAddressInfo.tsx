import React from 'react';
import type { CustomerAddress, CustomerFormData } from '../types/customer.types';
import { FormField, TextInput, SelectInput, Button } from '../../ui';
import { Plus, Trash2, MapPin } from 'lucide-react';

interface CustomerAddressInfoProps {
  data: CustomerFormData;
  onChange: (fields: Partial<CustomerFormData>) => void;
}

export function CustomerAddressInfo({ data, onChange }: CustomerAddressInfoProps) {
  function handleAddAddress() {
    const newAddr: CustomerAddress = {
      id: `addr-${Date.now()}`,
      addressLabel: `Alamat ${data.addresses.length + 1}`,
      addressType: 'PENGIRIMAN',
      address: '',
      province: 'DKI Jakarta',
      city: 'Jakarta Selatan',
      district: 'Kebayoran Baru',
      village: 'Senayan',
      postalCode: '',
      country: 'Indonesia',
      isPrimary: data.addresses.length === 0,
    };
    onChange({ addresses: [...data.addresses, newAddr] });
  }

  function handleUpdateAddress(index: number, updatedFields: Partial<CustomerAddress>) {
    const updated = [...data.addresses];
    updated[index] = { ...updated[index], ...updatedFields };
    onChange({ addresses: updated });
  }

  function handleRemoveAddress(index: number) {
    const updated = data.addresses.filter((_, i) => i !== index);
    onChange({ addresses: updated });
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Alamat Pelanggan</h3>
          <p className="text-xs text-slate-500 mt-0.5">Kelola alamat domisili, pengiriman, atau penagihan.</p>
        </div>
        <Button
          type="button"
          onClick={handleAddAddress}
          className="bg-[#0D5C7A] hover:bg-[#09485F] text-white text-xs"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Tambah Alamat
        </Button>
      </div>

      {data.addresses.length === 0 ? (
        <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50">
          <MapPin className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-600">Belum ada alamat ditambahkan.</p>
          <p className="text-[11px] text-slate-400 mt-1">Tekan tombol Tambah Alamat untuk memasukkan lokasi.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {data.addresses.map((addr, idx) => (
            <div key={addr.id} className="p-5 border border-slate-200 rounded-xl bg-slate-50/50 space-y-4 relative">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="text-xs font-bold text-[#0D5C7A] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  Alamat #{idx + 1}
                </span>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addr.isPrimary}
                      onChange={(e) => handleUpdateAddress(idx, { isPrimary: e.target.checked })}
                      className="rounded border-slate-300 text-[#0D5C7A] focus:ring-[#0D5C7A]"
                    />
                    <span>Alamat Utama</span>
                  </label>
                  {data.addresses.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAddress(idx)}
                      className="text-red-600 hover:text-red-700 p-1 rounded hover:bg-red-50"
                      title="Hapus Alamat"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField label="Label Alamat">
                  <TextInput
                    value={addr.addressLabel}
                    onChange={(e) => handleUpdateAddress(idx, { addressLabel: e.target.value })}
                    placeholder="cth: Gudang / Kantor Pusat"
                  />
                </FormField>

                <FormField label="Tipe Alamat">
                  <SelectInput
                    value={addr.addressType}
                    onChange={(e) => handleUpdateAddress(idx, { addressType: e.target.value as any })}
                  >
                    <option value="UTAMA">Utama</option>
                    <option value="PENGIRIMAN">Pengiriman</option>
                    <option value="PENAGIHAN">Penagihan</option>
                    <option value="LAINNYA">Lainnya</option>
                  </SelectInput>
                </FormField>

                <FormField label="Kode Pos">
                  <TextInput
                    value={addr.postalCode}
                    onChange={(e) => handleUpdateAddress(idx, { postalCode: e.target.value })}
                    placeholder="cth: 12190"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label="Provinsi">
                  <TextInput
                    value={addr.province}
                    onChange={(e) => handleUpdateAddress(idx, { province: e.target.value })}
                    placeholder="cth: DKI Jakarta"
                  />
                </FormField>
                <FormField label="Kota / Kabupaten">
                  <TextInput
                    value={addr.city}
                    onChange={(e) => handleUpdateAddress(idx, { city: e.target.value })}
                    placeholder="cth: Jakarta Selatan"
                  />
                </FormField>
                <FormField label="Kecamatan">
                  <TextInput
                    value={addr.district}
                    onChange={(e) => handleUpdateAddress(idx, { district: e.target.value })}
                    placeholder="cth: Kebayoran Baru"
                  />
                </FormField>
                <FormField label="Kelurahan / Desa">
                  <TextInput
                    value={addr.village}
                    onChange={(e) => handleUpdateAddress(idx, { village: e.target.value })}
                    placeholder="cth: Senayan"
                  />
                </FormField>
              </div>

              <FormField label="Alamat Lengkap (Jalan, Nomor Gedung, RT/RW)">
                <textarea
                  rows={2}
                  value={addr.address}
                  onChange={(e) => handleUpdateAddress(idx, { address: e.target.value })}
                  placeholder="cth: Jl. Jend. Sudirman Kav. 52-53, SCBD"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </FormField>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
