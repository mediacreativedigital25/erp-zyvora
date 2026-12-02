import React from 'react';
import type { CustomerFormData } from '../types/customer.types';
import { FormField, TextInput, SelectInput } from '../../ui';

interface CustomerBusinessInfoProps {
  data: CustomerFormData;
  onChange: (fields: Partial<CustomerFormData>) => void;
}

export function CustomerBusinessInfo({ data, onChange }: CustomerBusinessInfoProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Informasi Bisnis & Keuangan</h3>
        <p className="text-xs text-slate-500 mt-0.5">Term pembayarn, batas kredit, pajak, dan kategori harga.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <FormField label="Term Pembayaran (Payment Term)">
          <SelectInput
            value={data.paymentTerm}
            onChange={(e) => onChange({ paymentTerm: e.target.value })}
          >
            <option value="COD">COD (Cash on Delivery)</option>
            <option value="NET 15">Net 15 Hari</option>
            <option value="NET 30">Net 30 Hari</option>
            <option value="NET 60">Net 60 Hari</option>
            <option value="Termin DP 50%">Termin DP 50%</option>
          </SelectInput>
        </FormField>

        <FormField label="Batas Kredit (Credit Limit - Rp)">
          <TextInput
            type="number"
            value={data.creditLimit}
            onChange={(e) => onChange({ creditLimit: Number(e.target.value) })}
            placeholder="cth: 50000000"
          />
        </FormField>

        <FormField label="Status Pajak (Tax Status)">
          <SelectInput
            value={data.taxStatus}
            onChange={(e) => onChange({ taxStatus: e.target.value })}
          >
            <option value="PKP">PKP (Pengusaha Kena Pajak)</option>
            <option value="Non-PKP">Non-PKP</option>
          </SelectInput>
        </FormField>

        <FormField label="Nomor NPWP / Pajak">
          <TextInput
            value={data.taxNumber}
            onChange={(e) => onChange({ taxNumber: e.target.value })}
            placeholder="cth: 01.234.567.8-901.000"
          />
        </FormField>

        <FormField label="Mata Uang Default">
          <SelectInput
            value={data.defaultCurrency}
            onChange={(e) => onChange({ defaultCurrency: e.target.value })}
          >
            <option value="IDR">IDR (Indonesian Rupiah)</option>
            <option value="USD">USD (US Dollar)</option>
          </SelectInput>
        </FormField>

        <FormField label="Kategori Harga (Price Category)">
          <SelectInput
            value={data.priceCategory}
            onChange={(e) => onChange({ priceCategory: e.target.value })}
          >
            <option value="Harga Umum">Harga Umum (Retail)</option>
            <option value="Harga Grosir">Harga Grosir / Partner</option>
            <option value="Harga VIP">Harga VIP / Enterprise</option>
          </SelectInput>
        </FormField>

        <FormField label="Metode Pembayaran Pilihan">
          <SelectInput
            value={data.preferredPaymentMethod}
            onChange={(e) => onChange({ preferredPaymentMethod: e.target.value })}
          >
            <option value="Transfer Bank">Transfer Bank (BCA/Mandiri)</option>
            <option value="Virtual Account">Virtual Account</option>
            <option value="Kartu Kredit">Kartu Kredit</option>
            <option value="Tunai">Tunai</option>
          </SelectInput>
        </FormField>
      </div>
    </div>
  );
}
