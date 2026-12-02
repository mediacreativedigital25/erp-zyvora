export type CustomerType = 'INDIVIDU' | 'PERUSAHAAN' | 'EVENT';

export interface CustomerAddress {
  id: string;
  addressLabel: string;
  addressType: 'UTAMA' | 'PENGIRIMAN' | 'PENAGIHAN' | 'LAINNYA';
  address: string;
  province: string;
  city: string;
  district: string;
  village: string;
  postalCode: string;
  country: string;
  isPrimary: boolean;
}

export interface CustomerFormData {
  // Basic Info
  customerCode: string;
  customerType: CustomerType;
  customerName: string;
  displayName: string;
  customerGroup: string;
  customerSource: string;
  customerStatus: 'ACTIVE' | 'INACTIVE';
  assignedEmployeeId: string; // PIC Penanggung Jawab
  tags: string[];

  // Contact Info
  phoneNumber: string;
  whatsappNumber: string;
  email: string;
  alternativePhone: string;
  website: string;
  socialMedia: string;

  // Profile Info (Individu)
  gender: 'LAKI_LAKI' | 'PEREMPUAN' | '';
  dateOfBirth: string;
  identityType: string;
  identityNumber: string;
  occupation: string;
  companyWorkplace: string;

  // Profile Info (Perusahaan)
  companyName: string;
  businessType: string;
  industry: string;
  npwp: string;
  companyWebsite: string;
  companySize: string;
  contactPerson: string;
  position: string;

  // Event Specific Fields (When customerType === 'EVENT')
  eventType: string;
  eventDate: string;
  guestScale: string;
  eventVenue: string;
  decorationTheme: string;
  eventBudget: number;

  // Addresses
  addresses: CustomerAddress[];

  // Business Info
  paymentTerm: string;
  creditLimit: number;
  taxStatus: string;
  taxNumber: string;
  defaultCurrency: string;
  priceCategory: string;
  preferredPaymentMethod: string;

  // Preferences & Notes
  preferredContactMethod: string;
  preferredLanguage: string;
  preferredCommunicationTime: string;
  marketingConsent: boolean;
  specialInstructions: string;
  internalNotes: string;
}
