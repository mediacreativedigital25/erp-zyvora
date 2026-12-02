import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
  Trash2,
  User,
} from 'lucide-react';
import {
  Button,
  CheckboxField,
  CodeBadge,
  EmptyState,
  FormField,
  Modal,
  SectionDivider,
  StatusBadge,
  Tabs,
  TextInput,
  ToastBanner,
} from './ui';
import { FileUploadField } from './business-management/legal/FileUploadField';
import type { FileAttachment, UserShell } from '../types/erp';

type ProfileTabId = 'profile' | 'security' | 'sessions';

interface ActiveSessionItem {
  id: string;
  isCurrent: boolean;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  device: {
    deviceType: 'Desktop' | 'Mobile' | 'Tablet' | 'Unknown';
    browser: string;
    os: string;
    label: string;
  };
}

export interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
  user: UserShell;
  tenantId: string;
  businessId: string;
  onProfileUpdated: (updatedUser: UserShell) => void;
  onNotify?: (message: string) => void;
}

function formatDateTimeId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function shortenSessionId(id: string): string {
  if (!id) return '-';
  if (id.length <= 14) return id;
  return `${id.slice(0, 6)}...${id.slice(-6)}`;
}

function renderDeviceIcon(deviceType: ActiveSessionItem['device']['deviceType']) {
  if (deviceType === 'Mobile') return <Smartphone className="w-4 h-4" />;
  if (deviceType === 'Tablet') return <Tablet className="w-4 h-4" />;
  return <Monitor className="w-4 h-4" />;
}

export function ProfileSettingsModal({
  open,
  onClose,
  user,
  tenantId,
  businessId,
  onProfileUpdated,
  onNotify,
}: ProfileSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<ProfileTabId>('profile');
  const [inlineNotice, setInlineNotice] = useState<{
    tone: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Profile tab states
  const [name, setName] = useState(user.name || '');
  const [avatarFile, setAvatarFile] = useState<FileAttachment | null>(user.avatarFile ?? null);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [previewError, setPreviewError] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Security (change password) tab states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [revokeOtherSessionsOnPwdChange, setRevokeOtherSessionsOnPwdChange] = useState(true);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // Sessions & device tab states
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingAllOthers, setRevokingAllOthers] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await fetch('/api/shell/profile/sessions', { credentials: 'include' });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || 'Gagal memuat daftar sesi aktif.');
      }
      setSessions(Array.isArray(payload?.sessions) ? payload.sessions : []);
      setSessionsLoaded(true);
    } catch (err) {
      setInlineNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal memuat daftar sesi aktif.',
      });
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setActiveTab('profile');
    setInlineNotice(null);
    setName(user.name || '');
    setAvatarUrl(user.avatarUrl || '');
    setAvatarFile(user.avatarFile ?? null);
    setPreviewError(false);
    setProfileError('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setRevokeOtherSessionsOnPwdChange(true);
    setPasswordError('');

    let active = true;
    setLoadingProfile(true);
    fetch('/api/shell/profile', { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((payload) => {
        if (!active || !payload?.user) return;
        setName(payload.user.name || user.name || '');
        setAvatarUrl(payload.user.avatarUrl || '');
        setAvatarFile(payload.user.avatarFile ?? null);
        setPreviewError(false);
      })
      .catch(() => {
        // Keep current shell context values on transient error
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    void loadSessions();

    return () => {
      active = false;
    };
  }, [open, user.name, user.avatarUrl, user.avatarFile, loadSessions]);

  const effectivePreviewUrl =
    avatarFile?.viewUrl ||
    (avatarFile?.objectKey ? `/api/files/view?key=${encodeURIComponent(avatarFile.objectKey)}` : '') ||
    avatarUrl;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setProfileError('Nama lengkap minimal terdiri dari 2 karakter.');
      return;
    }

    setSavingProfile(true);
    setProfileError('');
    setInlineNotice(null);
    try {
      const res = await fetch('/api/shell/profile', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          avatarFile,
          avatarUrl: effectivePreviewUrl,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || 'Gagal menyimpan pengaturan profil.');
      }
      if (payload?.user) {
        onProfileUpdated(payload.user as UserShell);
      }
      onClose();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan profil.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError('');
    setInlineNotice(null);

    if (!currentPassword) {
      setPasswordError('Kata sandi saat ini wajib diisi.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Kata sandi baru minimal terdiri dari 6 karakter.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('Kata sandi baru harus berbeda dari kata sandi saat ini.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch('/api/shell/profile/password', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          revokeOtherSessions: revokeOtherSessionsOnPwdChange,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || 'Gagal memperbarui kata sandi.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const msg = payload?.message || 'Kata sandi berhasil diperbarui.';
      setInlineNotice({ tone: 'success', message: msg });
      onNotify?.(msg);
      if (revokeOtherSessionsOnPwdChange) {
        void loadSessions();
      }
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setRevokingSessionId(sessionId);
    setInlineNotice(null);
    try {
      const res = await fetch(`/api/shell/profile/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || 'Gagal mencabut sesi.');
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      const msg = payload?.message || 'Sesi perangkat berhasil dicabut.';
      setInlineNotice({ tone: 'success', message: msg });
      onNotify?.(msg);
    } catch (err) {
      setInlineNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal mencabut sesi.',
      });
    } finally {
      setRevokingSessionId(null);
    }
  }

  async function handleRevokeAllOthers() {
    setRevokingAllOthers(true);
    setInlineNotice(null);
    try {
      const res = await fetch('/api/shell/profile/sessions/revoke-others', {
        method: 'POST',
        credentials: 'include',
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || 'Gagal mengeluarkan perangkat lain.');
      }
      const msg = payload?.message || 'Seluruh sesi perangkat lain berhasil dikeluarkan.';
      setInlineNotice({ tone: 'success', message: msg });
      onNotify?.(msg);
      await loadSessions();
    } catch (err) {
      setInlineNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal mengeluarkan perangkat lain.',
      });
    } finally {
      setRevokingAllOthers(false);
    }
  }

  const currentSession = sessions.find((s) => s.isCurrent) ?? null;
  const otherSessions = sessions.filter((s) => !s.isCurrent);
  const busy = savingProfile || savingPassword || revokingAllOthers;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title="Pengaturan Profil & Keamanan"
      subtitle="Kelola foto profil, kata sandi akun, serta pantau perangkat dan sesi aktif Anda."
      maxWidth="max-w-2xl"
      footer={
        activeTab === 'profile' ? (
          <>
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Batal
            </Button>
            <Button
              type="submit"
              form="profile-settings-form"
              variant="primary"
              loading={savingProfile}
              leftIcon={<Check className="w-3.5 h-3.5" />}
            >
              Simpan Pengaturan
            </Button>
          </>
        ) : activeTab === 'security' ? (
          <>
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Tutup
            </Button>
            <Button
              type="submit"
              form="profile-password-form"
              variant="primary"
              loading={savingPassword}
              leftIcon={<KeyRound className="w-3.5 h-3.5" />}
            >
              Simpan Kata Sandi
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose} disabled={busy}>
            Tutup
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <Tabs
          variant="underline"
          activeTab={activeTab}
          onChange={(tab) => {
            setActiveTab(tab as ProfileTabId);
            setInlineNotice(null);
            if (tab === 'sessions') {
              void loadSessions();
            }
          }}
          tabs={[
            { id: 'profile', label: 'Profil' },
            { id: 'security', label: 'Keamanan' },
            {
              id: 'sessions',
              label: 'Perangkat & Sesi',
              count: sessionsLoaded ? sessions.length : undefined,
            },
          ]}
        />

        {inlineNotice && (
          <ToastBanner
            inline
            tone={inlineNotice.tone}
            message={inlineNotice.message}
            onClose={() => setInlineNotice(null)}
          />
        )}

        {activeTab === 'profile' && (
          <form id="profile-settings-form" onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="w-16 h-16 rounded-full border border-slate-200 bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center overflow-hidden shrink-0">
                {effectivePreviewUrl && !previewError ? (
                  <img
                    src={effectivePreviewUrl}
                    alt={name || user.name}
                    onError={() => setPreviewError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-7 h-7" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 truncate">{name || user.name}</p>
                  <StatusBadge label={user.role} tone="info" />
                </div>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
                {effectivePreviewUrl && (
                  <div className="pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={savingProfile || loadingProfile}
                      leftIcon={<Trash2 className="w-3.5 h-3.5 text-rose-600" />}
                      onClick={() => {
                        setAvatarFile(null);
                        setAvatarUrl('');
                        setPreviewError(false);
                      }}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 px-2 py-1"
                    >
                      Hapus Foto
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <FormField
              label="Foto Profil"
              htmlFor="user-profile-photo-upload"
              hint="Format PNG, JPG, atau WebP (maks. 5 MB). Menggantikan ikon profil pada Top Bar."
            >
              <FileUploadField
                id="user-profile-photo-upload"
                value={avatarFile}
                onChange={(file) => {
                  setAvatarFile(file);
                  setAvatarUrl(
                    file
                      ? file.viewUrl ||
                          (file.objectKey
                            ? `/api/files/view?key=${encodeURIComponent(file.objectKey)}`
                            : '')
                      : ''
                  );
                  setPreviewError(false);
                }}
                accept=".png,.jpg,.jpeg,.webp"
                allowedExtensions={['.png', '.jpg', '.jpeg', '.webp']}
                maxSizeMb={5}
                helper="Pilih foto profil (PNG / JPG / WebP, maks. 5 MB)"
                businessId={tenantId}
                businessScopeId={businessId}
                moduleName="User Profile"
                entityCode={user.id || 'me'}
                category="profile-photo"
                disabled={savingProfile || loadingProfile}
              />
            </FormField>

            <SectionDivider label="Informasi Akun" />

            <FormField
              label="Nama Pengguna"
              htmlFor="profile-settings-name"
              required
              error={profileError || undefined}
            >
              <TextInput
                id="profile-settings-name"
                value={name}
                hasError={Boolean(profileError)}
                disabled={savingProfile || loadingProfile}
                onChange={(e) => {
                  setName(e.target.value);
                  if (profileError) setProfileError('');
                }}
                placeholder="Masukkan nama lengkap Anda..."
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Email Login" htmlFor="profile-settings-email">
                <TextInput id="profile-settings-email" value={user.email} disabled />
              </FormField>
              <FormField label="Role Aktif" htmlFor="profile-settings-role">
                <TextInput id="profile-settings-role" value={user.role} mono disabled />
              </FormField>
            </div>
          </form>
        )}

        {activeTab === 'security' && (
          <form id="profile-password-form" onSubmit={handleSavePassword} className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 leading-relaxed">
              Gunakan kata sandi yang kuat minimal 6 karakter dan berbeda dari kata sandi sebelumnya
              untuk menjaga keamanan akses akun <span className="font-semibold text-slate-800">{user.email}</span>.
            </div>

            {passwordError && (
              <ToastBanner
                inline
                tone="error"
                message={passwordError}
                onClose={() => setPasswordError('')}
              />
            )}

            <FormField
              label="Kata Sandi Saat Ini"
              htmlFor="profile-current-password"
              required
            >
              <div className="relative">
                <TextInput
                  id="profile-current-password"
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  disabled={savingPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  placeholder="Masukkan kata sandi saat ini..."
                  className="pr-9"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label={showCurrentPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                >
                  {showCurrentPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="Kata Sandi Baru"
                htmlFor="profile-new-password"
                required
                hint="Minimal 6 karakter."
              >
                <div className="relative">
                  <TextInput
                    id="profile-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    disabled={savingPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    placeholder="Masukkan kata sandi baru..."
                    className="pr-9"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    aria-label={showNewPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </FormField>

              <FormField
                label="Konfirmasi Kata Sandi Baru"
                htmlFor="profile-confirm-password"
                required
              >
                <div className="relative">
                  <TextInput
                    id="profile-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    disabled={savingPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    placeholder="Ulangi kata sandi baru..."
                    className="pr-9"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    aria-label={showConfirmPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </FormField>
            </div>

            <SectionDivider label="Keamanan Sesi" />

            <CheckboxField
              label="Keluar dari perangkat lain setelah kata sandi diubah"
              description="Sesi yang sedang aktif pada perangkat ini tetap dipertahankan."
              checked={revokeOtherSessionsOnPwdChange}
              onChange={setRevokeOtherSessionsOnPwdChange}
              disabled={savingPassword}
            />
          </form>
        )}

        {activeTab === 'sessions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Pantau perangkat dan sesi login yang masih aktif pada akun Anda.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  loading={loadingSessions}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                  onClick={() => void loadSessions()}
                >
                  Muat Ulang
                </Button>
                {otherSessions.length > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    loading={revokingAllOthers}
                    leftIcon={<LogOut className="w-3.5 h-3.5" />}
                    onClick={() => void handleRevokeAllOthers()}
                  >
                    Keluar Perangkat Lain
                  </Button>
                )}
              </div>
            </div>

            {loadingSessions && !sessionsLoaded ? (
              <div className="space-y-3">
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-20 rounded-xl border border-slate-200 bg-slate-50 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <>
                <SectionDivider label="Perangkat Saat Ini" />

                {currentSession ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-lg bg-[#E6F4FA] text-[#0D5C7A] border border-sky-200 flex items-center justify-center shrink-0">
                      {renderDeviceIcon(currentSession.device.deviceType)}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-slate-900">
                          {currentSession.device.browser} di {currentSession.device.os}
                        </p>
                        <StatusBadge label="Sesi Ini" tone="success" />
                        <CodeBadge code={shortenSessionId(currentSession.id)} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600">
                        <span>{currentSession.device.deviceType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          IP: {currentSession.ipAddress || 'Tidak tercatat'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 font-mono-tabular">
                        <span>Masuk: {formatDateTimeId(currentSession.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Berlaku s/d: {formatDateTimeId(currentSession.expiresAt)}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    title="Informasi sesi saat ini belum tersedia"
                    description="Tekan Muat Ulang untuk mengambil detail perangkat dan sesi aktif Anda."
                    actionLabel="Muat Ulang"
                    onAction={() => void loadSessions()}
                  />
                )}

                <SectionDivider label={`Sesi Perangkat Lain (${otherSessions.length})`} />

                {otherSessions.length === 0 ? (
                  <EmptyState
                    title="Tidak ada sesi aktif di perangkat lain"
                    description="Akun Anda saat ini hanya login pada perangkat dan browser ini."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {otherSessions.map((session) => (
                      <div
                        key={session.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center shrink-0">
                            {renderDeviceIcon(session.device.deviceType)}
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-bold text-slate-900">
                                {session.device.browser} di {session.device.os}
                              </p>
                              <CodeBadge code={shortenSessionId(session.id)} />
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                              <span>{session.device.deviceType}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                IP: {session.ipAddress || 'Tidak tercatat'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 font-mono-tabular">
                              <span>Masuk: {formatDateTimeId(session.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span>Berlaku s/d: {formatDateTimeId(session.expiresAt)}</span>
                            </div>
                          </div>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          loading={revokingSessionId === session.id}
                          disabled={revokingAllOthers}
                          leftIcon={<LogOut className="w-3.5 h-3.5 text-rose-600" />}
                          onClick={() => void handleRevokeSession(session.id)}
                          className="text-rose-600 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700"
                        >
                          Cabut Sesi
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
