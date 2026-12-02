import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Package, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  Button,
  CheckboxField,
  CodeBadge,
  FormField,
  Modal,
  PageHeader,
  StatusBadge,
  TextareaInput,
  TextInput,
  ToastBanner,
} from '../ui';
import { createApiClient, formatRupiah } from '../../lib/api';
import type {
  PlatformModuleConfig,
  PlatformPackageRecord,
  UserRole,
} from '../../types/erp';

interface PlatformPackagesPageProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
}

interface PackageFormState {
  code: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxUsers: number;
  maxBusinesses: number;
  maxBranches: number;
  includedModules: string[];
  isActive: boolean;
}

const EMPTY_FORM: PackageFormState = {
  code: '',
  name: '',
  description: '',
  monthlyPrice: 499000,
  yearlyPrice: 4990000,
  maxUsers: 15,
  maxBusinesses: 2,
  maxBranches: 5,
  includedModules: ['business_management', 'products', 'crm', 'sales', 'finance'],
  isActive: true,
};

export function PlatformPackagesPage({
  tenantId,
  businessId,
  userRole,
}: PlatformPackagesPageProps) {
  const isSuperAdmin = userRole === 'SUPER_ADMIN';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [packages, setPackages] = useState<PlatformPackageRecord[]>([]);
  const [modules, setModules] = useState<PlatformModuleConfig[]>([]);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<PlatformPackageRecord | null>(null);
  const [form, setForm] = useState<PackageFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlatformPackageRecord | null>(null);

  const loadData = useCallback(async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const [pRes, mRes] = await Promise.all([
        api.get<{ data: PlatformPackageRecord[] }>('/api/platform/packages'),
        api.get<{ data: PlatformModuleConfig[] }>('/api/platform/modules'),
      ]);
      setPackages(Array.isArray(pRes?.data) ? pRes.data : []);
      setModules(Array.isArray(mRes?.data) ? mRes.data : []);
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal memuat daftar paket langganan.',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, isSuperAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreateModal() {
    setEditingPkg(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(pkg: PlatformPackageRecord) {
    setEditingPkg(pkg);
    setForm({
      code: pkg.code,
      name: pkg.name,
      description: pkg.description,
      monthlyPrice: pkg.monthlyPrice,
      yearlyPrice: pkg.yearlyPrice,
      maxUsers: pkg.maxUsers,
      maxBusinesses: pkg.maxBusinesses,
      maxBranches: pkg.maxBranches,
      includedModules: [...pkg.includedModules],
      isActive: pkg.isActive,
    });
    setFormError(null);
    setModalOpen(true);
  }

  function toggleModule(code: string, checked: boolean) {
    setForm((f) => {
      const next = new Set(f.includedModules);
      if (checked) next.add(code);
      else next.delete(code);
      return { ...f, includedModules: Array.from(next) };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!editingPkg && form.code.trim().length < 2) {
      setFormError('Kode paket minimal 2 karakter.');
      return;
    }
    if (!form.name.trim()) {
      setFormError('Nama paket wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      if (editingPkg) {
        await api.put(`/api/platform/packages/${editingPkg.code}`, {
          name: form.name.trim(),
          description: form.description.trim(),
          monthlyPrice: form.monthlyPrice,
          yearlyPrice: form.yearlyPrice,
          maxUsers: form.maxUsers,
          maxBusinesses: form.maxBusinesses,
          maxBranches: form.maxBranches,
          includedModules: form.includedModules,
          isActive: form.isActive,
        });
        setToast({ tone: 'success', message: `Paket ${form.name} berhasil diperbarui.` });
      } else {
        await api.post('/api/platform/packages', {
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          description: form.description.trim(),
          monthlyPrice: form.monthlyPrice,
          yearlyPrice: form.yearlyPrice,
          maxUsers: form.maxUsers,
          maxBusinesses: form.maxBusinesses,
          maxBranches: form.maxBranches,
          includedModules: form.includedModules,
          isActive: form.isActive,
        });
        setToast({ tone: 'success', message: `Paket ${form.name} berhasil dibuat.` });
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan paket langganan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.del(`/api/platform/packages/${deleteTarget.code}`);
      setToast({
        tone: 'success',
        message: `Paket ${deleteTarget.code} berhasil dihapus.`,
      });
      setDeleteTarget(null);
      await loadData();
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal menghapus paket.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (!isSuperAdmin) {
    return (
      <div className="space-y-5">
        <PageHeader
          breadcrumbs={['Platform', 'Manajemen Paket']}
          title="Manajemen Paket"
          subtitle="Kelola tier paket langganan, harga, kuota, dan daftar modul per paket."
        />
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">Khusus Super Admin</p>
          <p className="text-xs text-slate-500 mt-1">
            Menu Manajemen Paket hanya dapat diakses oleh role{' '}
            <span className="font-mono-tabular font-semibold">SUPER_ADMIN</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Platform', 'Manajemen Paket']}
        title="Manajemen Paket"
        subtitle="Atur paket langganan, batasan kuota tenant (pengguna, entitas bisnis, cabang), dan cakupan modul."
      />

      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'success'}
        onClose={() => setToast(null)}
      />

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        <Button
          variant="primary"
          onClick={openCreateModal}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          Tambah Paket
        </Button>
        <Button
          variant="outline"
          loading={loading}
          onClick={() => void loadData()}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Muat Ulang
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {packages.map((pkg) => (
            <div
              key={pkg.code}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#0D5C7A]" />
                    <CodeBadge code={pkg.code} />
                  </div>
                  <StatusBadge
                    label={pkg.isActive ? 'Aktif' : 'Nonaktif'}
                    tone={pkg.isActive ? 'success' : 'neutral'}
                  />
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{pkg.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {pkg.description || '-'}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xl font-bold text-[#0D5C7A] font-mono-tabular">
                    {formatRupiah(pkg.monthlyPrice)}
                    <span className="text-xs font-normal text-slate-500"> / bulan</span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                    Tahunan: {formatRupiah(pkg.yearlyPrice)}
                  </p>
                </div>

                <dl className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-100 text-center">
                  <div>
                    <dt className="text-[10px] text-slate-500">Maks User</dt>
                    <dd className="text-xs font-bold text-slate-900 font-mono-tabular">
                      {pkg.maxUsers}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">Maks Bisnis</dt>
                    <dd className="text-xs font-bold text-slate-900 font-mono-tabular">
                      {pkg.maxBusinesses}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] text-slate-500">Maks Cabang</dt>
                    <dd className="text-xs font-bold text-slate-900 font-mono-tabular">
                      {pkg.maxBranches}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-700">
                    Modul Termasuk ({pkg.includedModules.length})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {pkg.includedModules.map((mod) => (
                      <span
                        key={mod}
                        className="px-2 py-0.5 text-[10px] font-mono-tabular bg-slate-100 text-slate-700 rounded border border-slate-200"
                      >
                        {mod}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 font-mono-tabular">
                  {pkg.tenantCount} tenant menggunakan
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(pkg)}
                    leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                  >
                    Edit
                  </Button>
                  {!pkg.isSystem && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pkg.tenantCount > 0}
                      onClick={() => setDeleteTarget(pkg)}
                      className="text-rose-600 hover:text-rose-700 hover:border-rose-200"
                      aria-label={`Hapus ${pkg.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Package Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingPkg ? `Edit Paket — ${editingPkg.code}` : 'Tambah Paket Langganan Baru'}
        subtitle="Konfigurasi harga, kuota tenant, dan modul ERP yang disertakan."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" form="pkg-form" variant="primary" size="sm" loading={saving}>
              {editingPkg ? 'Simpan Paket' : 'Buat Paket'}
            </Button>
          </>
        }
      >
        <form id="pkg-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && <ToastBanner message={formError} tone="error" />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Kode Paket" required>
              <TextInput
                value={form.code}
                disabled={Boolean(editingPkg)}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
                  }))
                }
                placeholder="BUSINESS_PLUS"
                mono
                required
              />
            </FormField>

            <FormField label="Nama Paket" required>
              <TextInput
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Business Plus"
                required
              />
            </FormField>

            <FormField label="Harga Bulanan (IDR)" required>
              <TextInput
                type="number"
                min={0}
                value={form.monthlyPrice}
                onChange={(e) =>
                  setForm((f) => ({ ...f, monthlyPrice: Math.max(0, Number(e.target.value) || 0) }))
                }
                mono
                required
              />
            </FormField>

            <FormField label="Harga Tahunan (IDR)" required>
              <TextInput
                type="number"
                min={0}
                value={form.yearlyPrice}
                onChange={(e) =>
                  setForm((f) => ({ ...f, yearlyPrice: Math.max(0, Number(e.target.value) || 0) }))
                }
                mono
                required
              />
            </FormField>

            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <FormField label="Maks User">
                <TextInput
                  type="number"
                  min={1}
                  value={form.maxUsers}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxUsers: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  mono
                />
              </FormField>
              <FormField label="Maks Bisnis">
                <TextInput
                  type="number"
                  min={1}
                  value={form.maxBusinesses}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      maxBusinesses: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  mono
                />
              </FormField>
              <FormField label="Maks Cabang">
                <TextInput
                  type="number"
                  min={1}
                  value={form.maxBranches}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      maxBranches: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  mono
                />
              </FormField>
            </div>

            <FormField label="Deskripsi Paket" className="sm:col-span-2">
              <TextareaInput
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Penjelasan singkat target pengguna paket ini..."
              />
            </FormField>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Modul yang Disertakan</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/50">
              {modules.map((mod) => (
                <CheckboxField
                  key={mod.moduleCode}
                  checked={form.includedModules.includes(mod.moduleCode)}
                  onChange={(checked) => toggleModule(mod.moduleCode, checked)}
                  label={mod.moduleName}
                  description={mod.moduleCode}
                />
              ))}
            </div>
          </div>

          <CheckboxField
            checked={form.isActive}
            onChange={(checked) => setForm((f) => ({ ...f, isActive: checked }))}
            label="Paket Aktif (Tersedia untuk Tenant)"
          />
        </form>
      </Modal>

      {/* Delete Package Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !saving && setDeleteTarget(null)}
        title="Hapus Paket Kustom"
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button variant="danger" size="sm" loading={saving} onClick={handleDelete}>
              Hapus Paket
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600 leading-relaxed">
          Apakah Anda yakin ingin menghapus paket{' '}
          <span className="font-mono-tabular font-semibold text-slate-900">
            {deleteTarget?.code}
          </span>{' '}
          ({deleteTarget?.name})?
        </p>
      </Modal>
    </div>
  );
}
