import React, { useEffect, useState } from 'react';
import {
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Modal,
  PageHeader,
  Button,
  CodeBadge,
  StatusBadge,
  TextInput,
  SelectInput,
  FormField,
  ToastBanner,
  ConfirmDialog,
} from '../ui';
import type { UserRole } from '../../types/erp';
import { CustomerFormTabs, type CustomerTabId } from './components/CustomerFormTabs';
import { CustomerBasicInfo } from './components/CustomerBasicInfo';
import { CustomerContactInfo } from './components/CustomerContactInfo';
import { CustomerProfileInfo } from './components/CustomerProfileInfo';
import { CustomerAddressInfo } from './components/CustomerAddressInfo';
import { CustomerBusinessInfo } from './components/CustomerBusinessInfo';
import { CustomerPreferenceInfo } from './components/CustomerPreferenceInfo';
import { CustomerDetailPage } from './components/CustomerDetailPage';
import type { CustomerFormData } from './types/customer.types';
import { getMenuCrudPermissions } from '../../lib/permissions';

interface CrmPageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onNavigate?: (page: string) => void;
}

interface CustomerRecord {
  id: string;
  code: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  segment: string;
  status: 'ACTIVE' | 'INACTIVE';
  raw?: any;
}

interface ProspectRecord {
  id: string;
  code: string;
  prospectName: string;
  company: string;
  potentialValue: number;
  stage: 'NEW' | 'CONTACTED' | 'PROPOSAL' | 'WON' | 'LOST';
  probability: number;
  pic: string;
}

interface SupplierRecord {
  id: string;
  code: string;
  name: string;
  category: string;
  contactPerson: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
}

interface ActivityRecord {
  id: string;
  date: string;
  title: string;
  type: 'MEETING' | 'CALL' | 'EMAIL' | 'SITE_VISIT';
  targetName: string;
  status: 'PLANNED' | 'COMPLETED' | 'CANCELLED';
  notes: string;
}

interface FollowUpRecord {
  id: string;
  dueDate: string;
  clientName: string;
  topic: string;
  assignedTo: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'PENDING' | 'DONE';
}

const initialCustomerFormData: CustomerFormData = {
  customerCode: '1A007',
  customerType: 'INDIVIDU',
  customerName: '',
  displayName: '',
  customerGroup: 'Corporate',
  customerSource: 'Referral',
  customerStatus: 'ACTIVE',
  assignedEmployeeId: '',
  tags: [],

  phoneNumber: '',
  whatsappNumber: '',
  email: '',
  alternativePhone: '',
  website: '',
  socialMedia: '',

  gender: '',
  dateOfBirth: '',
  identityType: 'KTP',
  identityNumber: '',
  occupation: '',
  companyWorkplace: '',

  companyName: '',
  businessType: 'PT',
  industry: '',
  npwp: '',
  companyWebsite: '',
  companySize: '1-10 Karyawan',
  contactPerson: '',
  position: '',

  eventType: 'Wedding / Pernikahan',
  eventDate: '',
  guestScale: '',
  eventVenue: '',
  decorationTheme: '',
  eventBudget: 0,

  addresses: [],

  paymentTerm: 'NET 30',
  creditLimit: 50000000,
  taxStatus: 'PKP',
  taxNumber: '',
  defaultCurrency: 'IDR',
  priceCategory: 'Harga Umum',
  preferredPaymentMethod: 'Transfer Bank',

  preferredContactMethod: 'WhatsApp',
  preferredLanguage: 'Bahasa Indonesia',
  preferredCommunicationTime: 'Jam Kerja (09:00 - 17:00)',
  marketingConsent: true,
  specialInstructions: '',
  internalNotes: '',
};

const tabOrder: CustomerTabId[] = ['basic', 'contact', 'profile', 'address', 'business', 'preference'];

export function CrmPage({
  pageId,
  tenantId,
  businessId,
  userRole,
  permissions,
  onNavigate,
}: CrmPageProps) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(permissions, userRole, pageId);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [employees, setEmployees] = useState<any[]>([]);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'customer' | 'prospect' | 'supplier' | 'activity' | 'followup';
    id: string;
    label: string;
  } | null>(null);

  // Create / Edit Customer full-page multi-tab state
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [selectedCustomerDetail, setSelectedCustomerDetail] = useState<CustomerRecord | null>(null);
  const [activeCustomerTab, setActiveCustomerTab] = useState<CustomerTabId>('basic');
  const [formData, setFormData] = useState<CustomerFormData>(initialCustomerFormData);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);

  // Live Database State
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [prospects, setProspects] = useState<ProspectRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([]);

  // Form States for adding other items (prospect, supplier, etc.)
  const [formProspect, setFormProspect] = useState({ prospectName: '', company: '', potentialValue: 50000000, stage: 'NEW', probability: 20 });
  const [formSupplier, setFormSupplier] = useState({ name: '', category: '', contactPerson: '', phone: '' });
  const [formActivity, setFormActivity] = useState({ title: '', type: 'MEETING', targetName: '', notes: '' });
  const [formFollowUp, setFormFollowUp] = useState({ clientName: '', topic: '', assignedTo: '', priority: 'MEDIUM' });

  function mapApiCustomer(c: any): CustomerRecord {
    return {
      id: String(c.id),
      code: String(c.customerCode || ''),
      name: String(c.customerName || ''),
      company:
        c.customerType === 'PERUSAHAAN'
          ? String(c.companyName || c.customerName || '')
          : String(c.companyWorkplace || c.companyName || 'Individu'),
      email: String(c.email || ''),
      phone: String(c.phoneNumber || ''),
      segment: String(c.customerGroup || 'Corporate'),
      status: c.customerStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      raw: c,
    };
  }

  async function loadCrmData() {
    setIsLoadingData(true);
    try {
      const qs = `tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`;
      const [custRes, crmRes] = await Promise.all([
        fetch(`/api/customers?${qs}`),
        fetch(`/api/crm/overview?${qs}`),
      ]);

      if (custRes.ok) {
        const custPayload = await custRes.json();
        const list = Array.isArray(custPayload?.customers)
          ? custPayload.customers.map(mapApiCustomer)
          : [];
        setCustomers(list);
      } else {
        const err = await custRes.json().catch(() => ({}));
        setToast({ message: err.error || 'Gagal memuat data pelanggan dari database.', tone: 'error' });
      }

      if (crmRes.ok) {
        const crmPayload = await crmRes.json();
        setProspects(Array.isArray(crmPayload?.prospects) ? crmPayload.prospects : []);
        setSuppliers(Array.isArray(crmPayload?.suppliers) ? crmPayload.suppliers : []);
        setActivities(Array.isArray(crmPayload?.activities) ? crmPayload.activities : []);
        setFollowUps(Array.isArray(crmPayload?.followUps) ? crmPayload.followUps : []);
      } else {
        const err = await crmRes.json().catch(() => ({}));
        setToast({ message: err.error || 'Gagal memuat data CRM dari database.', tone: 'error' });
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server database CRM.', tone: 'error' });
    } finally {
      setIsLoadingData(false);
    }
  }

  useEffect(() => {
    void loadCrmData();
  }, [tenantId, businessId]);

  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('ALL');
  }, [pageId]);

  useEffect(() => {
    if (pageId === 'crm-pelanggan' && isCreatingCustomer && !editingCustomerId) {
      fetch(`/api/customers/code/generate?tenantId=${tenantId}&businessId=${businessId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((payload) => {
          if (payload?.customerCode) {
            setFormData((prev) => ({ ...prev, customerCode: payload.customerCode }));
          }
        })
        .catch(() => {});
    }
  }, [pageId, isCreatingCustomer, editingCustomerId, tenantId, businessId]);

  const currentIndex = tabOrder.indexOf(activeCustomerTab);
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === tabOrder.length - 1;

  function handleNext() {
    const errors: Record<string, string> = {};
    if (activeCustomerTab === 'basic') {
      if (!formData.customerName.trim()) {
        errors.customerName = 'Nama pelanggan wajib diisi';
        setFormErrors(errors);
        setToast({ message: 'Mohon lengkapi Nama Pelanggan pada tab Informasi Utama.', tone: 'error' });
        return;
      }
    } else if (activeCustomerTab === 'contact') {
      if (!formData.phoneNumber.trim() || !formData.email.trim()) {
        if (!formData.phoneNumber.trim()) errors.phoneNumber = 'Nomor telepon wajib diisi';
        if (!formData.email.trim()) errors.email = 'Email wajib diisi';
        setFormErrors(errors);
        setToast({ message: 'Mohon lengkapi Nomor Telepon dan Email pada tab Informasi Kontak.', tone: 'error' });
        return;
      }
    } else if (activeCustomerTab === 'profile') {
      if (formData.customerType === 'PERUSAHAAN' && !formData.companyName.trim()) {
        errors.companyName = 'Nama perusahaan wajib diisi';
        setFormErrors(errors);
        setToast({ message: 'Mohon lengkapi Nama Perusahaan pada tab Profil.', tone: 'error' });
        return;
      }
    }

    setFormErrors({});
    if (currentIndex < tabOrder.length - 1) {
      setActiveCustomerTab(tabOrder[currentIndex + 1]);
    }
  }

  function handlePrev() {
    if (currentIndex > 0) {
      setFormErrors({});
      setActiveCustomerTab(tabOrder[currentIndex - 1]);
    }
  }

  async function handleSaveCustomer() {
    const errors: Record<string, string> = {};
    if (!formData.customerName.trim()) {
      errors.customerName = 'Nama pelanggan wajib diisi';
      setActiveCustomerTab('basic');
      setFormErrors(errors);
      setToast({ message: 'Mohon lengkapi informasi yang wajib diisi pada tab Informasi Utama.', tone: 'error' });
      return;
    }
    if (!formData.phoneNumber.trim()) {
      errors.phoneNumber = 'Nomor telepon wajib diisi';
      setActiveCustomerTab('contact');
      setFormErrors(errors);
      setToast({ message: 'Mohon lengkapi informasi yang wajib diisi pada tab Informasi Kontak.', tone: 'error' });
      return;
    }
    if (!formData.email.trim()) {
      errors.email = 'Email wajib diisi';
      setActiveCustomerTab('contact');
      setFormErrors(errors);
      setToast({ message: 'Mohon lengkapi informasi yang wajib diisi pada tab Informasi Kontak.', tone: 'error' });
      return;
    }
    if (formData.customerType === 'PERUSAHAAN' && !formData.companyName.trim()) {
      errors.companyName = 'Nama perusahaan wajib diisi';
      setActiveCustomerTab('profile');
      setFormErrors(errors);
      setToast({ message: 'Mohon lengkapi informasi perusahaan pada tab Profil.', tone: 'error' });
      return;
    }

    setFormErrors({});
    setIsSubmitting(true);

    try {
      const isEdit = Boolean(editingCustomerId);
      const url = isEdit ? `/api/customers/${encodeURIComponent(editingCustomerId!)}` : '/api/customers';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          tenantId,
          businessId,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.customer) {
        setToast({
          message: payload?.error || 'Gagal menyimpan data pelanggan ke database.',
          tone: 'error',
        });
        setIsSubmitting(false);
        return;
      }

      const savedRecord = mapApiCustomer(payload.customer);
      setCustomers((prev) => {
        if (isEdit) {
          return prev.map((x) => (x.id === savedRecord.id ? savedRecord : x));
        }
        return [savedRecord, ...prev];
      });
      setIsSubmitting(false);
      setIsCreatingCustomer(false);
      setEditingCustomerId(null);
      setFormData(initialCustomerFormData);
      setSelectedCustomerDetail(savedRecord);
      setToast({
        message: isEdit
          ? 'Perubahan data pelanggan berhasil disimpan ke database.'
          : 'Data pelanggan berhasil disimpan ke database.',
        tone: 'success',
      });
    } catch {
      setIsSubmitting(false);
      setToast({ message: 'Koneksi ke server database gagal saat menyimpan pelanggan.', tone: 'error' });
    }
  }

  async function confirmDeleteItem() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const qs = `tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`;
    let endpoint = '';
    if (target.type === 'customer') {
      endpoint = `/api/customers/${encodeURIComponent(target.id)}`;
    } else if (target.type === 'prospect') {
      endpoint = `/api/crm/prospects/${encodeURIComponent(target.id)}?${qs}`;
    } else if (target.type === 'supplier') {
      endpoint = `/api/crm/suppliers/${encodeURIComponent(target.id)}?${qs}`;
    } else if (target.type === 'activity') {
      endpoint = `/api/crm/activities/${encodeURIComponent(target.id)}?${qs}`;
    } else if (target.type === 'followup') {
      endpoint = `/api/crm/followups/${encodeURIComponent(target.id)}?${qs}`;
    }

    try {
      const res = await fetch(endpoint, { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setToast({ message: err.error || 'Gagal menghapus data dari database.', tone: 'error' });
        return;
      }

      if (target.type === 'customer') {
        setCustomers((prev) => prev.filter((x) => x.id !== target.id));
        setToast({ message: `Pelanggan "${target.label}" berhasil dihapus.`, tone: 'success' });
      } else if (target.type === 'prospect') {
        setProspects((prev) => prev.filter((x) => x.id !== target.id));
        setToast({ message: `Prospek "${target.label}" berhasil dihapus.`, tone: 'success' });
      } else if (target.type === 'supplier') {
        setSuppliers((prev) => prev.filter((x) => x.id !== target.id));
        setToast({ message: `Supplier "${target.label}" berhasil dihapus.`, tone: 'success' });
      } else if (target.type === 'activity') {
        setActivities((prev) => prev.filter((x) => x.id !== target.id));
        setToast({ message: `Aktivitas "${target.label}" berhasil dihapus.`, tone: 'success' });
      } else if (target.type === 'followup') {
        setFollowUps((prev) => prev.filter((x) => x.id !== target.id));
        setToast({ message: `Jadwal follow-up "${target.label}" berhasil dihapus.`, tone: 'success' });
      }
    } catch {
      setToast({ message: 'Gagal terhubung ke server database saat menghapus data.', tone: 'error' });
    }
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (pageId === 'crm-prospek') {
        const res = await fetch('/api/crm/prospects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...formProspect, tenantId, businessId }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.prospect) {
          setToast({ message: payload?.error || 'Gagal menyimpan prospek.', tone: 'error' });
          return;
        }
        setProspects((prev) => [payload.prospect, ...prev]);
        setFormProspect({ prospectName: '', company: '', potentialValue: 50000000, stage: 'NEW', probability: 20 });
        setToast({ message: 'Prospek baru berhasil disimpan ke database.', tone: 'success' });
      } else if (pageId === 'crm-supplier') {
        const res = await fetch('/api/crm/suppliers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...formSupplier, tenantId, businessId }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.supplier) {
          setToast({ message: payload?.error || 'Gagal menyimpan supplier.', tone: 'error' });
          return;
        }
        setSuppliers((prev) => [payload.supplier, ...prev]);
        setFormSupplier({ name: '', category: '', contactPerson: '', phone: '' });
        setToast({ message: 'Supplier baru berhasil disimpan ke database.', tone: 'success' });
      } else if (pageId === 'crm-aktivitas') {
        const res = await fetch('/api/crm/activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...formActivity, tenantId, businessId }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.activity) {
          setToast({ message: payload?.error || 'Gagal menyimpan aktivitas.', tone: 'error' });
          return;
        }
        setActivities((prev) => [payload.activity, ...prev]);
        setFormActivity({ title: '', type: 'MEETING', targetName: '', notes: '' });
        setToast({ message: 'Aktivitas baru berhasil disimpan ke database.', tone: 'success' });
      } else if (pageId === 'crm-followup') {
        const res = await fetch('/api/crm/followups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...formFollowUp, tenantId, businessId }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.followUp) {
          setToast({ message: payload?.error || 'Gagal menyimpan jadwal follow-up.', tone: 'error' });
          return;
        }
        setFollowUps((prev) => [payload.followUp, ...prev]);
        setFormFollowUp({ clientName: '', topic: '', assignedTo: '', priority: 'MEDIUM' });
        setToast({ message: 'Jadwal follow-up berhasil disimpan ke database.', tone: 'success' });
      }
      setModalOpen(false);
    } catch {
      setToast({ message: 'Gagal terhubung ke server database saat menyimpan data.', tone: 'error' });
    }
  }

  // Render helpers based on pageId
  const getPageConfig = () => {
    switch (pageId) {
      case 'crm-pelanggan':
        return {
          title: 'Pelanggan',
          subtitle: 'Kelola data database pelanggan / klien terpusat',
          btnLabel: 'Tambah Pelanggan',
        };
      case 'crm-prospek':
        return {
          title: 'Prospek',
          subtitle: 'Pipeline peluang bisnis, nilai potensi, dan tahap deal',
          btnLabel: 'Tambah Prospek',
        };
      case 'crm-supplier':
        return {
          title: 'Supplier',
          subtitle: 'Daftar vendor, mitra rekanan, dan penyedia barang/jasa',
          btnLabel: 'Tambah Supplier',
        };
      case 'crm-aktivitas':
        return {
          title: 'Aktivitas',
          subtitle: 'Catatan meeting, panggilan, kunjungan, dan interaksi klien',
          btnLabel: 'Catat Aktivitas',
        };
      case 'crm-followup':
        return {
          title: 'Follow-up',
          subtitle: 'Jadwal tindak lanjut dan prioritas penugasan interaksi',
          btnLabel: 'Tambah Follow-up',
        };
      default:
        return {
          title: 'CRM',
          subtitle: 'Customer Relationship Management',
          btnLabel: 'Tambah',
        };
    }
  };

  const config = getPageConfig();

  // If pageId is crm-pelanggan and viewing detail, render CustomerDetailPage
  if (pageId === 'crm-pelanggan' && selectedCustomerDetail) {
    return (
      <CustomerDetailPage
        customer={selectedCustomerDetail}
        onBack={() => setSelectedCustomerDetail(null)}
        onEdit={
          canUpdate
            ? () => {
                const raw = selectedCustomerDetail.raw;
                if (raw) {
                  setFormData({
                    ...initialCustomerFormData,
                    ...raw,
                    customerCode: raw.customerCode || selectedCustomerDetail.code,
                    customerName: raw.customerName || selectedCustomerDetail.name,
                    email: raw.email || selectedCustomerDetail.email,
                    phoneNumber: raw.phoneNumber || selectedCustomerDetail.phone,
                    addresses: Array.isArray(raw.addresses) ? raw.addresses : [],
                    tags: Array.isArray(raw.tags) ? raw.tags : [],
                  });
                } else {
                  setFormData({
                    ...initialCustomerFormData,
                    customerCode: selectedCustomerDetail.code,
                    customerName: selectedCustomerDetail.name,
                    email: selectedCustomerDetail.email,
                    phoneNumber: selectedCustomerDetail.phone,
                    customerGroup: selectedCustomerDetail.segment,
                    customerStatus: selectedCustomerDetail.status,
                  });
                }
                setEditingCustomerId(selectedCustomerDetail.id);
                setActiveCustomerTab('basic');
                setSelectedCustomerDetail(null);
                setIsCreatingCustomer(true);
              }
            : undefined
        }
      />
    );
  }

  // If pageId is crm-pelanggan and creating a customer, render multi-tab Create Customer Page
  if (pageId === 'crm-pelanggan' && isCreatingCustomer) {
    return (
      <div className="space-y-6 pb-28">
        <ToastBanner
          message={toast?.message || null}
          tone={toast?.tone || 'success'}
          onClose={() => setToast(null)}
        />

        <PageHeader
          breadcrumbs={['CRM', 'Pelanggan', editingCustomerId ? 'Edit Pelanggan' : 'Tambah Pelanggan']}
          title={editingCustomerId ? 'Edit Data Pelanggan' : 'Tambah Pelanggan Baru'}
          subtitle={
            editingCustomerId
              ? 'Perbarui data pelanggan yang tersimpan pada database.'
              : 'Daftarkan database klien / pelanggan korporasi atau individu ke dalam sistem.'
          }
        />

        <CustomerFormTabs activeTab={activeCustomerTab} onChangeTab={setActiveCustomerTab} />

        <div className="space-y-6">
          {activeCustomerTab === 'basic' && (
            <CustomerBasicInfo
              data={formData}
              onChange={(fields) => setFormData((prev) => ({ ...prev, ...fields }))}
              errors={formErrors}
              tenantId={tenantId}
              businessId={businessId}
            />
          )}
          {activeCustomerTab === 'contact' && (
            <CustomerContactInfo
              data={formData}
              onChange={(fields) => setFormData((prev) => ({ ...prev, ...fields }))}
              errors={formErrors}
            />
          )}
          {activeCustomerTab === 'profile' && (
            <CustomerProfileInfo
              data={formData}
              onChange={(fields) => setFormData((prev) => ({ ...prev, ...fields }))}
              errors={formErrors}
            />
          )}
          {activeCustomerTab === 'address' && (
            <CustomerAddressInfo
              data={formData}
              onChange={(fields) => setFormData((prev) => ({ ...prev, ...fields }))}
            />
          )}
          {activeCustomerTab === 'business' && (
            <CustomerBusinessInfo
              data={formData}
              onChange={(fields) => setFormData((prev) => ({ ...prev, ...fields }))}
            />
          )}
          {activeCustomerTab === 'preference' && (
            <CustomerPreferenceInfo
              data={formData}
              onChange={(fields) => setFormData((prev) => ({ ...prev, ...fields }))}
            />
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="fixed bottom-0 left-0 right-0 lg:left-[272px] bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-between z-30 shadow-lg">
          <Button
            variant="outline"
            onClick={() => {
              if (isFirst) {
                if (formData.customerName || formData.email || formData.phoneNumber) {
                  setConfirmExitOpen(true);
                } else {
                  setIsCreatingCustomer(false);
                  setEditingCustomerId(null);
                  setFormData(initialCustomerFormData);
                  setFormErrors({});
                }
              } else {
                handlePrev();
              }
            }}
          >
            {isFirst ? 'Batal' : 'Sebelumnya'}
          </Button>

          {isLast ? (
            <Button
              variant="primary"
              loading={isSubmitting}
              onClick={handleSaveCustomer}
            >
              {editingCustomerId ? 'Simpan Perubahan' : 'Simpan Data Pelanggan'}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleNext}
            >
              Selanjutnya
            </Button>
          )}
        </div>

        <ConfirmDialog
          open={confirmExitOpen}
          title="Batalkan Pengisian Data Pelanggan?"
          subtitle="Perubahan yang sudah Anda ketik belum tersimpan."
          message="Apakah Anda yakin ingin keluar dari halaman ini? Semua perubahan pada formulir pelanggan yang belum disimpan akan hilang."
          confirmLabel="Ya, Keluar"
          cancelLabel="Lanjutkan Mengisi"
          tone="warning"
          onConfirm={() => {
            setConfirmExitOpen(false);
            setIsCreatingCustomer(false);
            setEditingCustomerId(null);
            setFormData(initialCustomerFormData);
            setFormErrors({});
          }}
          onClose={() => setConfirmExitOpen(false)}
        />
      </div>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCustomers = customers.filter((c) => {
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    if (!normalizedQuery) return true;
    return (
      c.code.toLowerCase().includes(normalizedQuery) ||
      c.name.toLowerCase().includes(normalizedQuery) ||
      c.company.toLowerCase().includes(normalizedQuery) ||
      c.email.toLowerCase().includes(normalizedQuery) ||
      c.phone.toLowerCase().includes(normalizedQuery)
    );
  });

  const filteredProspects = prospects.filter((p) => {
    if (statusFilter !== 'ALL' && p.stage !== statusFilter) return false;
    if (!normalizedQuery) return true;
    return (
      p.code.toLowerCase().includes(normalizedQuery) ||
      p.prospectName.toLowerCase().includes(normalizedQuery) ||
      p.company.toLowerCase().includes(normalizedQuery) ||
      p.pic.toLowerCase().includes(normalizedQuery)
    );
  });

  const filteredSuppliers = suppliers.filter((s) => {
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    if (!normalizedQuery) return true;
    return (
      s.code.toLowerCase().includes(normalizedQuery) ||
      s.name.toLowerCase().includes(normalizedQuery) ||
      s.category.toLowerCase().includes(normalizedQuery) ||
      s.contactPerson.toLowerCase().includes(normalizedQuery)
    );
  });

  const filteredActivities = activities.filter((a) => {
    if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
    if (!normalizedQuery) return true;
    return (
      a.title.toLowerCase().includes(normalizedQuery) ||
      a.targetName.toLowerCase().includes(normalizedQuery) ||
      a.notes.toLowerCase().includes(normalizedQuery)
    );
  });

  const filteredFollowUps = followUps.filter((f) => {
    if (statusFilter !== 'ALL' && f.status !== statusFilter) return false;
    if (!normalizedQuery) return true;
    return (
      f.clientName.toLowerCase().includes(normalizedQuery) ||
      f.topic.toLowerCase().includes(normalizedQuery) ||
      f.assignedTo.toLowerCase().includes(normalizedQuery)
    );
  });

  const activeTotalCount =
    pageId === 'crm-pelanggan'
      ? filteredCustomers.length
      : pageId === 'crm-prospek'
        ? filteredProspects.length
        : pageId === 'crm-supplier'
          ? filteredSuppliers.length
          : pageId === 'crm-aktivitas'
            ? filteredActivities.length
            : filteredFollowUps.length;

  return (
    <div className="space-y-5">
      <ToastBanner
        message={toast?.message || null}
        tone={toast?.tone || 'success'}
        onClose={() => setToast(null)}
      />

      <PageHeader breadcrumbs={['CRM', config.title]} />

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={`Cari ${config.title.toLowerCase()}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-44"
          >
            <option value="ALL">Semua Status</option>
            {(pageId === 'crm-pelanggan' || pageId === 'crm-supplier') && (
              <>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </>
            )}
            {pageId === 'crm-prospek' && (
              <>
                <option value="NEW">NEW</option>
                <option value="CONTACTED">CONTACTED</option>
                <option value="PROPOSAL">PROPOSAL</option>
                <option value="WON">WON</option>
                <option value="LOST">LOST</option>
              </>
            )}
            {pageId === 'crm-aktivitas' && (
              <>
                <option value="PLANNED">PLANNED</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
              </>
            )}
            {pageId === 'crm-followup' && (
              <>
                <option value="PENDING">PENDING</option>
                <option value="DONE">DONE</option>
              </>
            )}
          </SelectInput>
        </div>

        <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
          {isLoadingData
            ? 'Memuat data...'
            : `Total: ${activeTotalCount} ${config.title.toLowerCase()}`}
        </span>
      </div>

      {/* Standalone Action Button Row (kiri, di antara Filter Card & Tabel) */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => {
              if (pageId === 'crm-pelanggan') {
                setEditingCustomerId(null);
                setFormData(initialCustomerFormData);
                setActiveCustomerTab('basic');
                setIsCreatingCustomer(true);
              } else {
                setModalOpen(true);
              }
            }}
          >
            {config.btnLabel}
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoadingData ? 'animate-spin' : ''}`} />}
          onClick={() => void loadCrmData()}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Content Table Container */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Tables */}
        {pageId === 'crm-pelanggan' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Pelanggan</th>
                  <th className="px-4 py-3">Perusahaan</th>
                  <th className="px-4 py-3">Kontak Email / Telp</th>
                  <th className="px-4 py-3">Segmen</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingData ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Memuat daftar pelanggan...
                    </td>
                  </tr>
                ) : filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada data pelanggan yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-[#0D5C7A] whitespace-nowrap">{c.code}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                      <td className="px-4 py-3 text-slate-600">{c.company}</td>
                      <td className="px-4 py-3 text-slate-500">
                        <div>{c.email || '-'}</div>
                        <div className="text-[11px] text-slate-400">{c.phone || '-'}</div>
                      </td>
                      <td className="px-4 py-3"><CodeBadge code={c.segment} /></td>
                      <td className="px-4 py-3"><StatusBadge label={c.status} tone={c.status === 'ACTIVE' ? 'success' : 'neutral'} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerDetail(c)}
                            className="p-1.5 hover:bg-slate-100 rounded text-slate-600"
                            title="Lihat Detail"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'customer', id: c.id, label: `${c.code} - ${c.name}` })}
                              className="p-1.5 hover:bg-red-50 rounded text-red-600"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {pageId === 'crm-prospek' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Prospek / Event</th>
                  <th className="px-4 py-3">Klien / Perusahaan</th>
                  <th className="px-4 py-3">Potensi Nilai</th>
                  <th className="px-4 py-3">Tahap (Stage)</th>
                  <th className="px-4 py-3">Probabilitas</th>
                  <th className="px-4 py-3">PIC</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingData ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Memuat daftar prospek...
                    </td>
                  </tr>
                ) : filteredProspects.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Belum ada data prospek yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredProspects.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-[#0D5C7A] whitespace-nowrap">{p.code}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{p.prospectName}</td>
                      <td className="px-4 py-3 text-slate-600">{p.company}</td>
                      <td className="px-4 py-3 font-semibold text-emerald-600 whitespace-nowrap">Rp {p.potentialValue.toLocaleString('id-ID')}</td>
                      <td className="px-4 py-3"><CodeBadge code={p.stage} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                            <div className="bg-[#0D5C7A] h-full" style={{ width: `${p.probability}%` }}></div>
                          </div>
                          <span className="text-[11px] text-slate-600">{p.probability}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.pic}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'prospect', id: p.id, label: `${p.code} - ${p.prospectName}` })}
                              className="p-1.5 hover:bg-red-50 rounded text-red-600"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {pageId === 'crm-supplier' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Supplier / Vendor</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Kontak Person</th>
                  <th className="px-4 py-3">Telepon</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingData ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Memuat daftar supplier...
                    </td>
                  </tr>
                ) : filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada data supplier yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-medium text-[#0D5C7A] whitespace-nowrap">{s.code}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                      <td className="px-4 py-3"><CodeBadge code={s.category} /></td>
                      <td className="px-4 py-3 text-slate-600">{s.contactPerson}</td>
                      <td className="px-4 py-3 text-slate-500">{s.phone}</td>
                      <td className="px-4 py-3"><StatusBadge label={s.status} tone={s.status === 'ACTIVE' ? 'success' : 'neutral'} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'supplier', id: s.id, label: `${s.code} - ${s.name}` })}
                              className="p-1.5 hover:bg-red-50 rounded text-red-600"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {pageId === 'crm-aktivitas' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Judul Aktivitas</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Klien / Target</th>
                  <th className="px-4 py-3">Catatan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingData ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Memuat daftar aktivitas...
                    </td>
                  </tr>
                ) : filteredActivities.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada catatan aktivitas yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredActivities.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{a.date}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{a.title}</td>
                      <td className="px-4 py-3"><CodeBadge code={a.type} /></td>
                      <td className="px-4 py-3 text-slate-700">{a.targetName}</td>
                      <td className="px-4 py-3 text-slate-500 truncate max-w-xs">{a.notes}</td>
                      <td className="px-4 py-3">
                        <StatusBadge label={a.status} tone={a.status === 'COMPLETED' ? 'success' : 'info'} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'activity', id: a.id, label: a.title })}
                              className="p-1.5 hover:bg-red-50 rounded text-red-600"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {pageId === 'crm-followup' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Jatuh Tempo</th>
                  <th className="px-4 py-3">Klien</th>
                  <th className="px-4 py-3">Topik Tindak Lanjut</th>
                  <th className="px-4 py-3">Ditugaskan Kepada</th>
                  <th className="px-4 py-3">Prioritas</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingData ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Memuat daftar follow-up...
                    </td>
                  </tr>
                ) : filteredFollowUps.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Belum ada jadwal follow-up yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredFollowUps.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">{f.dueDate}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{f.clientName}</td>
                      <td className="px-4 py-3 text-slate-700">{f.topic}</td>
                      <td className="px-4 py-3 text-slate-600">{f.assignedTo}</td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={f.priority}
                          tone={f.priority === 'HIGH' ? 'danger' : f.priority === 'MEDIUM' ? 'warning' : 'neutral'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        {canUpdate ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const nextStatus = f.status === 'PENDING' ? 'DONE' : 'PENDING';
                              try {
                                const qs = `tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`;
                                const res = await fetch(`/api/crm/followups/${encodeURIComponent(f.id)}?${qs}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ status: nextStatus }),
                                });
                                if (!res.ok) {
                                  const err = await res.json().catch(() => ({}));
                                  setToast({ message: err.error || 'Gagal memperbarui status follow-up.', tone: 'error' });
                                  return;
                                }
                                setFollowUps((prev) => prev.map((x) => (x.id === f.id ? { ...x, status: nextStatus } : x)));
                                setToast({
                                  message: `Status follow-up "${f.topic}" diubah menjadi ${nextStatus === 'DONE' ? 'Selesai' : 'Pending'}.`,
                                  tone: 'success',
                                });
                              } catch {
                                setToast({ message: 'Gagal terhubung ke server database.', tone: 'error' });
                              }
                            }}
                          >
                            <StatusBadge
                              label={f.status === 'DONE' ? 'Selesai (Done)' : 'Pending (Klik selesai)'}
                              tone={f.status === 'DONE' ? 'success' : 'warning'}
                            />
                          </button>
                        ) : (
                          <StatusBadge
                            label={f.status === 'DONE' ? 'Selesai (Done)' : 'Pending'}
                            tone={f.status === 'DONE' ? 'success' : 'warning'}
                          />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: 'followup', id: f.id, label: `${f.clientName} — ${f.topic}` })}
                              className="p-1.5 hover:bg-red-50 rounded text-red-600"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Add for other CRM tabs */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`Tambah ${config.title}`} maxWidth="max-w-xl">
        <form onSubmit={handleAddSubmit} className="space-y-4">
          {pageId === 'crm-prospek' && (
            <>
              <FormField label="Nama Prospek / Event">
                <TextInput value={formProspect.prospectName} onChange={(e) => setFormProspect({ ...formProspect, prospectName: e.target.value })} placeholder="cth: Event Wedding Expo" required />
              </FormField>
              <FormField label="Perusahaan / Klien">
                <TextInput value={formProspect.company} onChange={(e) => setFormProspect({ ...formProspect, company: e.target.value })} placeholder="cth: PT ABC" required />
              </FormField>
              <FormField label="Potensi Nilai (Rp)">
                <TextInput type="number" value={formProspect.potentialValue} onChange={(e) => setFormProspect({ ...formProspect, potentialValue: Number(e.target.value) })} required />
              </FormField>
              <FormField label="Tahap (Stage)">
                <SelectInput value={formProspect.stage} onChange={(e) => setFormProspect({ ...formProspect, stage: e.target.value })}>
                  <option value="NEW">NEW</option>
                  <option value="CONTACTED">CONTACTED</option>
                  <option value="PROPOSAL">PROPOSAL</option>
                  <option value="WON">WON</option>
                  <option value="LOST">LOST</option>
                </SelectInput>
              </FormField>
              <FormField label="Probabilitas (%)">
                <TextInput type="number" min="0" max="100" value={formProspect.probability} onChange={(e) => setFormProspect({ ...formProspect, probability: Number(e.target.value) })} />
              </FormField>
            </>
          )}

          {pageId === 'crm-supplier' && (
            <>
              <FormField label="Nama Supplier / Vendor">
                <TextInput value={formSupplier.name} onChange={(e) => setFormSupplier({ ...formSupplier, name: e.target.value })} placeholder="cth: CV Audio Pro" required />
              </FormField>
              <FormField label="Kategori">
                <TextInput value={formSupplier.category} onChange={(e) => setFormSupplier({ ...formSupplier, category: e.target.value })} placeholder="cth: Audio Visual" required />
              </FormField>
              <FormField label="Kontak Person">
                <TextInput value={formSupplier.contactPerson} onChange={(e) => setFormSupplier({ ...formSupplier, contactPerson: e.target.value })} placeholder="Nama PIC" />
              </FormField>
              <FormField label="Telepon">
                <TextInput value={formSupplier.phone} onChange={(e) => setFormSupplier({ ...formSupplier, phone: e.target.value })} placeholder="08123456" />
              </FormField>
            </>
          )}

          {pageId === 'crm-aktivitas' && (
            <>
              <FormField label="Judul Aktivitas">
                <TextInput value={formActivity.title} onChange={(e) => setFormActivity({ ...formActivity, title: e.target.value })} placeholder="cth: Meeting Negosiasi Harga" required />
              </FormField>
              <FormField label="Tipe">
                <SelectInput value={formActivity.type} onChange={(e) => setFormActivity({ ...formActivity, type: e.target.value })}>
                  <option value="MEETING">MEETING</option>
                  <option value="CALL">CALL</option>
                  <option value="EMAIL">EMAIL</option>
                  <option value="SITE_VISIT">SITE_VISIT</option>
                </SelectInput>
              </FormField>
              <FormField label="Klien / Target">
                <TextInput value={formActivity.targetName} onChange={(e) => setFormActivity({ ...formActivity, targetName: e.target.value })} placeholder="Nama Klien" required />
              </FormField>
              <FormField label="Catatan">
                <TextInput value={formActivity.notes} onChange={(e) => setFormActivity({ ...formActivity, notes: e.target.value })} placeholder="Hasil atau catatan penting" />
              </FormField>
            </>
          )}

          {pageId === 'crm-followup' && (
            <>
              <FormField label="Nama Klien">
                <TextInput value={formFollowUp.clientName} onChange={(e) => setFormFollowUp({ ...formFollowUp, clientName: e.target.value })} placeholder="Nama Klien" required />
              </FormField>
              <FormField label="Topik Tindak Lanjut">
                <TextInput value={formFollowUp.topic} onChange={(e) => setFormFollowUp({ ...formFollowUp, topic: e.target.value })} placeholder="cth: Kirim penawaran revisi" required />
              </FormField>
              <FormField label="Ditugaskan Kepada">
                <TextInput value={formFollowUp.assignedTo} onChange={(e) => setFormFollowUp({ ...formFollowUp, assignedTo: e.target.value })} placeholder="Nama Staf" />
              </FormField>
              <FormField label="Prioritas">
                <SelectInput value={formFollowUp.priority} onChange={(e) => setFormFollowUp({ ...formFollowUp, priority: e.target.value })}>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </SelectInput>
              </FormField>
            </>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Konfirmasi Hapus ${config.title}`}
        subtitle="Data yang dihapus akan hilang dari daftar aktif."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus data "${deleteTarget.label}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus Data"
        cancelLabel="Batal"
        tone="danger"
        onConfirm={confirmDeleteItem}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
