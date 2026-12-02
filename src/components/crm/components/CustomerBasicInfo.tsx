import React, { useEffect, useState } from 'react';
import type { CustomerFormData, CustomerType } from '../types/customer.types';
import { FormField, TextInput, SelectInput } from '../../ui';
import type { EmployeeRecord } from '../../../../server/routes/employees';

interface CustomerBasicInfoProps {
  data: CustomerFormData;
  onChange: (fields: Partial<CustomerFormData>) => void;
  errors?: Record<string, string>;
  tenantId: string;
  businessId: string;
}

export function CustomerBasicInfo({ data, onChange, errors = {}, tenantId, businessId }: CustomerBasicInfoProps) {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [employeeSearch, setEmployeeSearch] = useState('');

  useEffect(() => {
    fetch(`/api/employees?tenantId=${tenantId}&businessId=${businessId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (payload?.employees) {
          const activeEmps = payload.employees.filter((e: EmployeeRecord) => e.status === 'ACTIVE');
          setEmployees(activeEmps);
        }
      })
      .catch(() => {});
  }, [tenantId, businessId]);

  const filteredEmployees = employees.filter(
    (e) =>
      e.fullName.toLowerCase().includes(employeeSearch.toLowerCase()) ||
      e.nik.toLowerCase().includes(employeeSearch.toLowerCase()) ||
      e.position.toLowerCase().includes(employeeSearch.toLowerCase())
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Informasi Utama Pelanggan</h3>
        <p className="text-xs text-slate-500 mt-0.5">Identitas dasar, klasifikasi akun, dan PIC penanggung jawab.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <FormField label="Customer Code (Auto Generated)" error={errors.customerCode}>
          <TextInput
            value={data.customerCode}
            readOnly
            className="bg-slate-50 text-slate-600 font-mono font-bold tracking-wider"
            placeholder="1A007"
          />
          <p className="text-[10px] text-slate-400 mt-1">Format tepat 5 karakter: [Angka][Huruf Kapital][3 Angka] (Unik per Tenant)</p>
        </FormField>

        <FormField label="Tipe Customer" required error={errors.customerType}>
          <SelectInput
            value={data.customerType}
            onChange={(e) => onChange({ customerType: e.target.value as CustomerType })}
          >
            <option value="INDIVIDU">Individu (Perorangan / Non-Event)</option>
            <option value="PERUSAHAAN">Perusahaan (Korporasi / Non-Event)</option>
            <option value="EVENT">Event / Wedding Organizer (Dengan Event)</option>
          </SelectInput>
        </FormField>

        <FormField label="Nama Pelanggan / PIC" required error={errors.customerName}>
          <TextInput
            value={data.customerName}
            onChange={(e) => onChange({ customerName: e.target.value })}
            placeholder="cth: Dr. Aris Nugraha atau Budi Santoso"
          />
        </FormField>

        <FormField label="PIC Penanggung Jawab (Assigned Employee)">
          <div className="space-y-1.5">
            <SelectInput
              value={data.assignedEmployeeId}
              onChange={(e) => onChange({ assignedEmployeeId: e.target.value })}
            >
              <option value="">-- Pilih PIC Karyawan Aktif --</option>
              {filteredEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.nik} - {emp.position})
                </option>
              ))}
            </SelectInput>
            <input
              type="text"
              placeholder="Cari nama atau NIK karyawan..."
              value={employeeSearch}
              onChange={(e) => setEmployeeSearch(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>
        </FormField>

        <FormField label="Display Name (Nama Tampilan)" error={errors.displayName}>
          <TextInput
            value={data.displayName}
            onChange={(e) => onChange({ displayName: e.target.value })}
            placeholder="cth: Dr. Aris (Sentosa)"
          />
        </FormField>

        <FormField label="Grup Customer">
          <SelectInput
            value={data.customerGroup}
            onChange={(e) => onChange({ customerGroup: e.target.value })}
          >
            <option value="VIP Enterprise">VIP Enterprise</option>
            <option value="Corporate">Corporate</option>
            <option value="Regular">Regular</option>
            <option value="Government">Government</option>
          </SelectInput>
        </FormField>

        <FormField label="Sumber Customer (Customer Source)">
          <SelectInput
            value={data.customerSource}
            onChange={(e) => onChange({ customerSource: e.target.value })}
          >
            <option value="Referral">Referral / Rekomendasi</option>
            <option value="Website">Website / Landing Page</option>
            <option value="Social Media">Social Media (IG/TikTok)</option>
            <option value="Exhibition">Pameran / Event</option>
            <option value="Direct Sales">Direct Sales</option>
          </SelectInput>
        </FormField>

        <FormField label="Status Customer">
          <SelectInput
            value={data.customerStatus}
            onChange={(e) => onChange({ customerStatus: e.target.value as 'ACTIVE' | 'INACTIVE' })}
          >
            <option value="ACTIVE">Active (Aktif)</option>
            <option value="INACTIVE">Inactive (Non-aktif)</option>
          </SelectInput>
        </FormField>

        <FormField label="Tags (Pisahkan dengan koma)">
          <TextInput
            value={data.tags.join(', ')}
            onChange={(e) => onChange({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })}
            placeholder="cth: wedding, priority, langganan"
          />
        </FormField>
      </div>
    </div>
  );
}
