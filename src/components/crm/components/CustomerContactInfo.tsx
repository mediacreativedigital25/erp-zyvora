import React from 'react';
import type { CustomerFormData } from '../types/customer.types';
import { FormField, TextInput } from '../../ui';

interface CustomerContactInfoProps {
  data: CustomerFormData;
  onChange: (fields: Partial<CustomerFormData>) => void;
  errors?: Record<string, string>;
}

export function CustomerContactInfo({ data, onChange, errors = {} }: CustomerContactInfoProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Informasi Kontak & Komunikasi</h3>
        <p className="text-xs text-slate-500 mt-0.5">Nomor telepon, email, website, dan saluran komunikasi pelanggan.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <FormField label="Nomor Telepon Utama" required error={errors.phoneNumber}>
          <TextInput
            value={data.phoneNumber}
            onChange={(e) => onChange({ phoneNumber: e.target.value })}
            placeholder="cth: 081234567890"
          />
        </FormField>

        <FormField label="Nomor WhatsApp">
          <TextInput
            value={data.whatsappNumber}
            onChange={(e) => onChange({ whatsappNumber: e.target.value })}
            placeholder="cth: 081234567890"
          />
        </FormField>

        <FormField label="Alamat Email" required error={errors.email}>
          <TextInput
            type="email"
            value={data.email}
            onChange={(e) => onChange({ email: e.target.value })}
            placeholder="cth: client@domain.com"
          />
        </FormField>

        <FormField label="Nomor Telepon Alternatif">
          <TextInput
            value={data.alternativePhone}
            onChange={(e) => onChange({ alternativePhone: e.target.value })}
            placeholder="cth: 021-5551234"
          />
        </FormField>

        <FormField label="Website">
          <TextInput
            value={data.website}
            onChange={(e) => onChange({ website: e.target.value })}
            placeholder="cth: https://www.clientwebsite.com"
          />
        </FormField>

        <FormField label="Social Media (IG / TikTok / LinkedIn)">
          <TextInput
            value={data.socialMedia}
            onChange={(e) => onChange({ socialMedia: e.target.value })}
            placeholder="cth: @clientusername"
          />
        </FormField>
      </div>
    </div>
  );
}
