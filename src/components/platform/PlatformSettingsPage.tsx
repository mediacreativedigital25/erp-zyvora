import React, { useCallback, useEffect, useState } from 'react';
import { Globe, Image as ImageIcon, Layers, RefreshCw, Save, Settings } from 'lucide-react';
import {
  Button,
  CodeBadge,
  FormField,
  PageHeader,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  ToggleSwitch,
} from '../ui';
import { FileUploadField } from '../business-management/legal/FileUploadField';
import { createApiClient } from '../../lib/api';
import type {
  PlatformModuleConfig,
  PlatformPackageRecord,
  PlatformSettingsRecord,
  UserRole,
} from '../../types/erp';

interface PlatformSettingsPageProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  onSettingsUpdated?: () => void;
}

export function PlatformSettingsPage({
  tenantId,
  businessId,
  userRole,
  onSettingsUpdated,
}: PlatformSettingsPageProps) {
  const isSuperAdmin = userRole === 'SUPER_ADMIN';
  const [activeTab, setActiveTab] = useState<'modules' | 'platform'>('modules');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [modules, setModules] = useState<PlatformModuleConfig[]>([]);
  const [packages, setPackages] = useState<PlatformPackageRecord[]>([]);
  const [settings, setSettings] = useState<PlatformSettingsRecord | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const [mRes, sRes, pRes] = await Promise.all([
        api.get<{ data: PlatformModuleConfig[] }>('/api/platform/modules'),
        api.get<{ data: PlatformSettingsRecord }>('/api/platform/settings'),
        api.get<{ data: PlatformPackageRecord[] }>('/api/platform/packages'),
      ]);
      setModules(Array.isArray(mRes?.data) ? mRes.data : []);
      setSettings(sRes?.data ?? null);
      setPackages(Array.isArray(pRes?.data) ? pRes.data : []);
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal memuat pengaturan platform.',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, isSuperAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleModuleToggle(moduleCode: string, isEnabled: boolean) {
    setModules((prev) =>
      prev.map((m) => (m.moduleCode === moduleCode ? { ...m, isEnabled } : m))
    );
  }

  function handleModuleMinPackage(moduleCode: string, minPackage: string) {
    setModules((prev) =>
      prev.map((m) => (m.moduleCode === moduleCode ? { ...m, minPackage } : m))
    );
  }

  async function handleSaveModules() {
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const res = await api.put<{ data: PlatformModuleConfig[] }>('/api/platform/modules', {
        modules: modules.map((m) => ({
          moduleCode: m.moduleCode,
          isEnabled: m.isEnabled,
          minPackage: m.minPackage,
        })),
      });
      if (Array.isArray(res?.data)) setModules(res.data);
      setToast({
        tone: 'success',
        message: 'Pengaturan modul global berhasil disimpan ke Supabase.',
      });
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal menyimpan pengaturan modul.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const res = await api.put<{ data: PlatformSettingsRecord }>('/api/platform/settings', settings);
      if (res?.data) setSettings(res.data);
      onSettingsUpdated?.();
      setToast({
        tone: 'success',
        message: 'Konfigurasi platform berhasil diperbarui.',
      });
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal menyimpan pengaturan platform.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (!isSuperAdmin) {
    return (
      <div className="space-y-5">
        <PageHeader
          breadcrumbs={['Platform', 'Pengaturan Platform']}
          title="Pengaturan Platform & Modul"
          subtitle="Kelola ketersediaan modul global ERP dan konfigurasi platform lintas tenant."
        />
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">Khusus Super Admin</p>
          <p className="text-xs text-slate-500 mt-1">
            Menu Pengaturan Platform & Modul hanya dapat diakses oleh role{' '}
            <span className="font-mono-tabular font-semibold">SUPER_ADMIN</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Platform', 'Pengaturan Platform']}
        title="Pengaturan Platform & Modul"
        subtitle="Atur aktivasi modul global (Pengaturan Modul), kebijakan registrasi, keamanan sesi, dan mode pemeliharaan."
        actions={
          <Button
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadData()}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Muat Ulang
          </Button>
        }
      />

      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'success'}
        onClose={() => setToast(null)}
      />

      <Tabs
        activeTab={activeTab}
        onChange={(v) => setActiveTab(v as 'modules' | 'platform')}
        tabs={[
          { id: 'modules', label: 'Pengaturan Modul', count: modules.length },
          { id: 'platform', label: 'Konfigurasi Platform' },
        ]}
      />

      {activeTab === 'modules' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Pengaturan Modul Global</h2>
                <p className="text-xs text-slate-500">
                  Aktifkan atau nonaktifkan modul ERP serta tetapkan syarat paket minimum.
                </p>
              </div>
            </div>

            <Button
              variant="primary"
              size="sm"
              loading={saving}
              disabled={loading}
              onClick={handleSaveModules}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Simpan Pengaturan Modul
            </Button>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {modules.map((mod) => (
                <div
                  key={mod.moduleCode}
                  className="p-4 flex flex-wrap items-center justify-between gap-4 bg-white hover:bg-slate-50/60 transition-colors"
                >
                  <div className="space-y-1 min-w-[240px] flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{mod.moduleName}</span>
                      <CodeBadge code={mod.moduleCode} />
                      <StatusBadge
                        label={mod.isEnabled ? 'Aktif' : 'Nonaktif'}
                        tone={mod.isEnabled ? 'success' : 'neutral'}
                      />
                    </div>
                    <p className="text-xs text-slate-500">{mod.description}</p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="w-40">
                      <SelectInput
                        aria-label={`Paket minimum ${mod.moduleName}`}
                        value={mod.minPackage}
                        onChange={(e) => handleModuleMinPackage(mod.moduleCode, e.target.value)}
                      >
                        {(packages.length > 0
                          ? packages.map((p) => p.code)
                          : ['STARTER', 'PRO', 'ENTERPRISE']
                        ).map((code) => (
                          <option key={code} value={code}>
                            Min: {code}
                          </option>
                        ))}
                      </SelectInput>
                    </div>
                    <ToggleSwitch
                      checked={mod.isEnabled}
                      onChange={(val) => handleModuleToggle(mod.moduleCode, val)}
                      label={mod.isEnabled ? 'Aktif' : 'Nonaktif'}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'platform' && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center shrink-0">
                <Settings className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Konfigurasi Global Platform</h2>
                <p className="text-xs text-slate-500">
                  Pengaturan identitas platform, paket default, registrasi, dan keamanan sesi.
                </p>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={saving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Simpan Konfigurasi
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Platform" required>
              <TextInput
                value={settings.platformName}
                onChange={(e) =>
                  setSettings((s) => (s ? { ...s, platformName: e.target.value } : s))
                }
                required
              />
            </FormField>

            <FormField label="Email Support Platform" required>
              <TextInput
                type="email"
                value={settings.supportEmail}
                onChange={(e) =>
                  setSettings((s) => (s ? { ...s, supportEmail: e.target.value } : s))
                }
                required
              />
            </FormField>

            <FormField label="Paket Default Tenant Baru">
              <SelectInput
                value={settings.defaultPackageCode}
                onChange={(e) =>
                  setSettings((s) => (s ? { ...s, defaultPackageCode: e.target.value } : s))
                }
              >
                {(packages.length > 0
                  ? packages.map((p) => p.code)
                  : ['STARTER', 'PRO', 'ENTERPRISE']
                ).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Masa Berlaku Sesi (Jam)" hint="Rentang 1–720 jam.">
              <TextInput
                type="number"
                min={1}
                max={720}
                value={settings.sessionTimeoutHours}
                onChange={(e) =>
                  setSettings((s) =>
                    s ? { ...s, sessionTimeoutHours: Number(e.target.value) || 24 } : s
                  )
                }
                mono
              />
            </FormField>

            <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-4 flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {(() => {
                      const previewUrl =
                        settings.platformLogo?.viewUrl ||
                        (settings.platformLogo?.objectKey
                          ? `/api/files/view?key=${encodeURIComponent(settings.platformLogo.objectKey)}`
                          : settings.platformLogoUrl);
                      return previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={`Logo ${settings.platformName}`}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <ImageIcon className="w-6 h-6 text-slate-300" />
                      );
                    })()}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {settings.platformLogo ? 'Logo Platform Terpasang' : 'Logo Default Sistem'}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      PNG, JPG, atau WebP (otomatis dikonversi ke WebP, maks. 5 MB)
                    </p>
                  </div>
                </div>

                <FormField
                  label="Upload Logo Platform"
                  htmlFor="platform-logo-upload"
                  hint="Ditampilkan pada halaman login dan header sidebar seluruh aplikasi setelah disimpan."
                  className="md:col-span-8"
                >
                  <FileUploadField
                    id="platform-logo-upload"
                    value={settings.platformLogo ?? null}
                    onChange={(file) =>
                      setSettings((s) =>
                        s
                          ? {
                              ...s,
                              platformLogo: file,
                              platformLogoUrl: file ? file.viewUrl || '' : '',
                            }
                          : s
                      )
                    }
                    accept=".png,.jpg,.jpeg,.webp"
                    allowedExtensions={['.png', '.jpg', '.jpeg', '.webp']}
                    maxSizeMb={5}
                    helper="Pilih file logo platform (PNG / JPG / WebP, maks. 5 MB)"
                    businessId={tenantId}
                    businessScopeId={businessId}
                    moduleName="Platform"
                    entityCode="global"
                    category="logo"
                  />
                </FormField>
              </div>
            </div>

            <FormField label="Tagline Platform" hint="Slogan header kanan portal login.">
              <TextInput
                value={settings.platformTagline || ''}
                onChange={(e) =>
                  setSettings((s) => (s ? { ...s, platformTagline: e.target.value } : s))
                }
                placeholder="Grow Smarter. Operate Better."
              />
            </FormField>

            <FormField label="Footer Copyright" hint="Teks hak cipta footer halaman auth.">
              <TextInput
                value={settings.footerCopyright || ''}
                onChange={(e) =>
                  setSettings((s) => (s ? { ...s, footerCopyright: e.target.value } : s))
                }
                placeholder="Zyvora Enterprise ERP • Built for a Smarter Business"
              />
            </FormField>

            <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center shrink-0 mt-0.5">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Multi-Domain &amp; Integrasi Cloudflare</h3>
                  <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5">
                    Tetapkan domain utama platform dan target CNAME origin Cloudflare agar setiap tenant dapat menghubungkan custom domain masing-masing dengan SSL/TLS Full (Strict).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  label="Domain Utama Platform"
                  hint="Contoh: app.zyvora.id (tanpa https://)"
                >
                  <TextInput
                    value={settings.primaryDomain || ''}
                    onChange={(e) =>
                      setSettings((s) => (s ? { ...s, primaryDomain: e.target.value } : s))
                    }
                    placeholder="app.zyvora.id"
                    mono
                  />
                </FormField>

                <FormField
                  label="Target CNAME / Origin Cloudflare"
                  hint="Host tujuan CNAME tenant di Cloudflare (mis. proxy.zyvora.id atau domain server)."
                >
                  <TextInput
                    value={settings.cloudflareCnameTarget || ''}
                    onChange={(e) =>
                      setSettings((s) => (s ? { ...s, cloudflareCnameTarget: e.target.value } : s))
                    }
                    placeholder="proxy.zyvora.id"
                    mono
                  />
                </FormField>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <ToggleSwitch
              checked={settings.allowSelfSignup}
              onChange={(val) =>
                setSettings((s) => (s ? { ...s, allowSelfSignup: val } : s))
              }
              label="Izinkan Pendaftaran Mandiri (Self-Signup)"
              description="Mengizinkan pengguna baru mendaftar melalui halaman login jika diaktifkan."
            />
            <ToggleSwitch
              checked={settings.enforceStrongPassword}
              onChange={(val) =>
                setSettings((s) => (s ? { ...s, enforceStrongPassword: val } : s))
              }
              label="Wajibkan Kebijakan Kata Sandi Kuat"
              description="Mewajibkan kata sandi yang memenuhi standar keamanan Better Auth."
            />
            <ToggleSwitch
              checked={settings.maintenanceMode}
              onChange={(val) =>
                setSettings((s) => (s ? { ...s, maintenanceMode: val } : s))
              }
              label="Mode Pemeliharaan (Maintenance Mode)"
              description="Menandai status infrastruktur platform dalam pemeliharaan terjadwal."
            />
          </div>

          {settings.maintenanceMode && (
            <FormField label="Pesan Mode Pemeliharaan">
              <TextareaInput
                rows={2}
                value={settings.maintenanceMessage}
                onChange={(e) =>
                  setSettings((s) => (s ? { ...s, maintenanceMessage: e.target.value } : s))
                }
              />
            </FormField>
          )}
        </form>
      )}
    </div>
  );
}
