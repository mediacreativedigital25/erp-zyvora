import React from 'react';
import type { CustomerFormData } from '../types/customer.types';
import { FormField, TextInput, SelectInput } from '../../ui';

interface CustomerPreferenceInfoProps {
  data: CustomerFormData;
  onChange: (fields: Partial<CustomerFormData>) => void;
}

export function CustomerPreferenceInfo({ data, onChange }: CustomerPreferenceInfoProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Preferensi & Catatan Internal</h3>
        <p className="text-xs text-slate-500 mt-0.5">Preferensi komunikasi, bahasa, izin marketing, dan instruksi khusus.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <FormField label="Metode Kontak Favorit">
          <SelectInput
            value={data.preferredContactMethod}
            onChange={(e) => onChange({ preferredContactMethod: e.target.value })}
          >
            <option value="WhatsApp">WhatsApp</option>
            <option value="Telepon">Telepon</option>
            <option value="Email">Email</option>
          </SelectInput>
        </FormField>

        <FormField label="Bahasa Pilihan">
          <SelectInput
            value={data.preferredLanguage}
            onChange={(e) => onChange({ preferredLanguage: e.target.value })}
          >
            <option value="Bahasa Indonesia">Bahasa Indonesia</option>
            <option value="English">English</option>
          </SelectInput>
        </FormField>

        <FormField label="Waktu Komunikasi Pilihan">
          <SelectInput
            value={data.preferredCommunicationTime}
            onChange={(e) => onChange({ preferredCommunicationTime: e.target.value })}
          >
            <option value="Jam Kerja (09:00 - 17:00)">Jam Kerja (09:00 - 17:00)</option>
            <option value="Pagi Hari">Pagi Hari</option>
            <option value="Sore / Malam">Sore / Malam</option>
            <option value="Kapan Saja">Kapan Saja</option>
          </SelectInput>
        </FormField>

        <FormField label="Persetujuan Marketing (Marketing Consent)">
          <div className="flex items-center h-10">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={data.marketingConsent}
                onChange={(e) => onChange({ marketingConsent: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-[#0D5C7A] focus:ring-[#0D5C7A]"
              />
              <span>Izinkan pengiriman promosi dan newsletter</span>
            </label>
          </div>
        </FormField>
      </div>

      <div className="space-y-4 pt-2">
        <FormField label="Instruksi Khusus (Special Instructions)">
          <textarea
            rows={3}
            value={data.specialInstructions}
            onChange={(e) => onChange({ specialInstructions: e.target.value })}
            placeholder="cth: Hubungi sekretaris terlebih dahulu sebelum meeting."
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
          />
        </FormField>

        <FormField label="Catatan Internal (Internal Notes)">
          <textarea
            rows={3}
            value={data.internalNotes}
            onChange={(e) => onChange({ internalNotes: e.target.value })}
            placeholder="cth: Klien VIP rekomendasi dari Direktur Utama."
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
          />
        </FormField>
      </div>
    </div>
  );
}
