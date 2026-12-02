import type { BusinessStatus, BusinessType } from '../../types/erp';

export const BUSINESS_TYPE_OPTIONS: { value: BusinessType; label: string }[] = [
  { value: 'COMPANY', label: 'Company (Perusahaan)' },
  { value: 'PT', label: 'PT (Perseroan Terbatas)' },
  { value: 'CV', label: 'CV (Commanditaire Vennootschap)' },
  { value: 'FIRMA', label: 'Firma' },
  { value: 'GROUP', label: 'Group (Grup Usaha)' },
  { value: 'ORGANIZATION', label: 'Organization / Yayasan' },
  { value: 'UMKM', label: 'UMKM' },
  { value: 'INDIVIDUAL', label: 'Perorangan' },
];

export const BUSINESS_CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: 'EVENT_WEDDING', label: 'Event Organizer & Wedding' },
  { value: 'FNB_CULINARY', label: 'Kuliner & Food Beverage' },
  { value: 'RETAIL_TRADING', label: 'Ritel & Perdagangan' },
  { value: 'PROFESSIONAL_SERVICES', label: 'Jasa Profesional & Konsultansi' },
  { value: 'TECHNOLOGY_DIGITAL', label: 'Teknologi & Layanan Digital' },
  { value: 'MANUFACTURING', label: 'Manufaktur & Produksi' },
  { value: 'LOGISTICS_TRANSPORT', label: 'Logistik & Transportasi' },
  { value: 'PROPERTY_CONSTRUCTION', label: 'Properti & Konstruksi' },
  { value: 'HEALTH_BEAUTY', label: 'Kesehatan & Kecantikan' },
  { value: 'OTHER', label: 'Lainnya' },
];

export const BUSINESS_STATUS_LABELS: Record<BusinessStatus, string> = {
  ACTIVE: 'Aktif',
  INACTIVE: 'Nonaktif',
  SUSPENDED: 'Ditangguhkan',
};

export function getBusinessTypeLabel(value: string): string {
  return BUSINESS_TYPE_OPTIONS.find((o) => o.value === value)?.label || value || '-';
}

export function getBusinessCategoryLabel(value: string): string {
  return BUSINESS_CATEGORY_OPTIONS.find((o) => o.value === value)?.label || value || '-';
}

export function getBusinessStatusTone(
  status: BusinessStatus | string
): 'success' | 'neutral' | 'danger' {
  if (status === 'ACTIVE') return 'success';
  if (status === 'SUSPENDED') return 'danger';
  return 'neutral';
}
