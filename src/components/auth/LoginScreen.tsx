import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Hexagon,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { setInMemoryAuthToken, signIn, signUp } from '../../../lib/auth-client';
import type { DomainContextShell, PlatformBranding } from '../../types/erp';

export interface LoginScreenProps {
  hasUsers: boolean;
  allowSelfSignup?: boolean;
  platformBranding?: PlatformBranding;
  domainContext?: DomainContextShell | null;
  domainError?: string;
  onClearDomainSession?: () => Promise<void> | void;
  onAuthenticated: () => Promise<void> | void;
}

type AuthMode = 'login' | 'register';

const REMEMBERED_EMAIL_KEY = 'zyvora_last_login_email';

function mapAuthErrorMessage(rawMessage: string | undefined, mode: AuthMode): string {
  const msg = (rawMessage || '').toLowerCase();
  if (msg.includes('invalid email or password') || msg.includes('invalid credentials')) {
    return 'Email atau kata sandi tidak sesuai. Silakan periksa kembali.';
  }
  if (msg.includes('user already exists') || msg.includes('already exists')) {
    return 'Email ini sudah terdaftar. Silakan masuk melalui tab Masuk.';
  }
  if (msg.includes('password') && msg.includes('short')) {
    return 'Kata sandi minimal terdiri dari 6 karakter.';
  }
  if (msg.includes('invalid email')) {
    return 'Format alamat email tidak valid.';
  }
  return (
    rawMessage ||
    (mode === 'login'
      ? 'Gagal masuk ke sistem. Periksa kembali kredensial Anda.'
      : 'Gagal mendaftarkan akun baru. Silakan coba lagi.')
  );
}

export function LoginScreen({
  hasUsers,
  allowSelfSignup = true,
  platformBranding,
  domainContext,
  domainError,
  onClearDomainSession,
  onAuthenticated,
}: LoginScreenProps) {
  const canSelfRegister = !hasUsers || allowSelfSignup;
  const [mode, setMode] = useState<AuthMode>(hasUsers ? 'login' : 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberEmail, setRememberEmail] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBERED_EMAIL_KEY));
    } catch {
      return true;
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [logoLoadError, setLogoLoadError] = useState(false);

  const brandName = (platformBranding?.platformName || 'Zyvora Enterprise ERP').trim();
  const isDefaultBrand = brandName === 'Zyvora Enterprise ERP';
  const brandLogoUrl = (platformBranding?.platformLogoUrl || '').trim();
  const brandTagline = (platformBranding?.platformTagline || 'Grow Smarter. Operate Better.').trim();
  const brandFooter = (platformBranding?.footerCopyright || 'Zyvora Enterprise ERP').trim();
  const isDomainSuspended = Boolean(domainContext?.isCustomDomain && domainContext.status === 'SUSPENDED');

  useEffect(() => {
    setLogoLoadError(false);
  }, [brandLogoUrl]);

  useEffect(() => {
    if (!hasUsers) {
      setMode('register');
    } else if (!allowSelfSignup) {
      setMode('login');
    } else {
      setMode('login');
    }
  }, [hasUsers, allowSelfSignup]);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage('');
  }

  function handlePasswordKeyEvent(e: React.KeyboardEvent<HTMLInputElement>) {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage('');

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (mode === 'register' && trimmedName.length < 2) {
      setErrorMessage('Nama lengkap minimal terdiri dari 2 karakter.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Masukkan alamat email perusahaan yang valid.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Kata sandi minimal terdiri dari 6 karakter.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setErrorMessage('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    try {
      if (rememberEmail) {
        window.localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedEmail);
      } else {
        window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
    } catch {
      // ignore storage errors
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await signUp.email({
          name: trimmedName,
          email: trimmedEmail,
          password,
        });

        if (res.error) {
          setErrorMessage(mapAuthErrorMessage(res.error.message, 'register'));
          return;
        }
        const token = (res.data as { token?: string } | null)?.token;
        if (token) {
          setInMemoryAuthToken(token);
        }
      } else {
        const res = await signIn.email({
          email: trimmedEmail,
          password,
        });

        if (res.error) {
          setErrorMessage(mapAuthErrorMessage(res.error.message, 'login'));
          return;
        }
        const token = (res.data as { token?: string } | null)?.token;
        if (token) {
          setInMemoryAuthToken(token);
        }
      }

      await onAuthenticated();
    } catch {
      setErrorMessage('Terjadi gangguan koneksi ke server autentikasi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#F4F7FA] text-slate-900 flex flex-col">
      {/* Minimal Top Brand Bar */}
      <header className="w-full border-b border-slate-200/80 bg-white/80 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {brandLogoUrl && !logoLoadError ? (
              <img
                src={brandLogoUrl}
                alt={brandName}
                onError={() => setLogoLoadError(true)}
                className="h-8 sm:h-9 w-auto max-w-[120px] sm:max-w-[140px] rounded-lg object-contain shrink-0"
              />
            ) : (
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0D5C7A] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Hexagon className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            )}
            <div className="leading-tight flex items-center gap-2 min-w-0">
              {isDefaultBrand ? (
                <>
                  <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
                    Zyvora
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                    Enterprise ERP
                  </span>
                </>
              ) : (
                <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate">
                  {brandName}
                </span>
              )}
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500 shrink-0">
            <span>{brandTagline}</span>
          </div>
        </div>
      </header>

      {/* Main Centered Split Workspace */}
      <main className="flex-1 flex items-start lg:items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-9 lg:gap-14 items-center">
          {/* Left Editorial Overview (Centered cleanly on mobile/tablet, left-aligned on desktop) */}
          <section className="lg:col-span-6 space-y-5 sm:space-y-6 lg:space-y-8 order-2 lg:order-1 w-full max-w-[540px] mx-auto lg:max-w-none text-center lg:text-left">
            <div className="space-y-2.5 sm:space-y-3.5">
              <h1 className="text-xl sm:text-2xl lg:text-[32px] font-bold tracking-tight leading-[1.25] text-slate-900 text-balance">
                Kendali operasional, persediaan, dan keuangan dalam <span className="text-[#0D5C7A]">satu platform</span>.
              </h1>
              <p className="text-xs sm:text-sm lg:text-[15px] leading-relaxed text-slate-600 max-w-md mx-auto lg:mx-0">
                Solusi ERP modern untuk mengelola bisnis Anda secara lebih efisien dan terintegrasi.
              </p>
            </div>

            {/* Three Feature Highlight Cards (Horizontal list on mobile, 3-column grid on tablet/desktop) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-1 sm:pt-2">
              <div className="bg-white/85 border border-slate-200/80 rounded-xl px-3.5 py-2.5 sm:p-3.5 flex sm:flex-col items-center sm:justify-center gap-3 sm:gap-2 text-left sm:text-center shadow-xs">
                <div className="w-8 h-8 rounded-full bg-sky-50 text-[#0D5C7A] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <p className="text-xs sm:text-[11px] font-semibold text-slate-800 leading-snug">
                  Insight Bisnis Real-Time
                </p>
              </div>
              <div className="bg-white/85 border border-slate-200/80 rounded-xl px-3.5 py-2.5 sm:p-3.5 flex sm:flex-col items-center sm:justify-center gap-3 sm:gap-2 text-left sm:text-center shadow-xs">
                <div className="w-8 h-8 rounded-full bg-sky-50 text-[#0D5C7A] flex items-center justify-center shrink-0">
                  <Hexagon className="w-4 h-4" />
                </div>
                <p className="text-xs sm:text-[11px] font-semibold text-slate-800 leading-snug">
                  Proses Kerja Terintegrasi
                </p>
              </div>
              <div className="bg-white/85 border border-slate-200/80 rounded-xl px-3.5 py-2.5 sm:p-3.5 flex sm:flex-col items-center sm:justify-center gap-3 sm:gap-2 text-left sm:text-center shadow-xs">
                <div className="w-8 h-8 rounded-full bg-sky-50 text-[#0D5C7A] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <p className="text-xs sm:text-[11px] font-semibold text-slate-800 leading-snug">
                  Keamanan Data Terjamin
                </p>
              </div>
            </div>
          </section>

          {/* Right Primary Authentication Card */}
          <section className="lg:col-span-6 order-1 lg:order-2 w-full">
            <div className="w-full max-w-[440px] mx-auto bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">


              {/* Heading */}
              <div>
                {domainContext?.isCustomDomain && (
                  <p className="text-[11px] font-semibold text-[#0D5C7A] mb-1 truncate">
                    Portal Organisasi • {domainContext.host}
                  </p>
                )}
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  {mode === 'login' ? 'Masuk ke Akun Anda' : 'Buat Akun Baru'}
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-1 leading-relaxed">
                  {mode === 'login'
                    ? 'Masukkan email dan kata sandi untuk mengakses dashboard ERP.'
                    : hasUsers
                      ? 'Daftarkan akun pengguna baru untuk terhubung ke ruang kerja.'
                      : 'Buat akun administrator pertama untuk mulai mengonfigurasi sistem.'}
                </p>
              </div>

              {!hasUsers && mode === 'register' && (
                <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-lg text-xs text-[#0D5C7A] leading-relaxed">
                  Belum ada akun terdaftar pada sistem ini. Akun pertama yang dibuat akan otomatis
                  memiliki peran <strong className="font-semibold">SUPER_ADMIN</strong>.
                </div>
              )}

              {(domainError || isDomainSuspended) && (
                <div
                  role="alert"
                  className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs font-medium text-rose-700 leading-relaxed space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>
                      {domainError ||
                        `Akses untuk domain ${domainContext?.host || ''} sedang ditangguhkan oleh administrator platform.`}
                    </span>
                  </div>
                  {domainError && onClearDomainSession && (
                    <button
                      type="button"
                      onClick={() => void onClearDomainSession()}
                      className="text-[11px] font-semibold text-rose-800 underline hover:text-rose-900"
                    >
                      Keluar dari sesi sebelumnya
                    </button>
                  )}
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs font-medium text-rose-700 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Nama Lengkap
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Contoh: Budi Santoso"
                        className="w-full h-[38px] pl-9 pr-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:border-[#0D5C7A] focus:ring-2 focus:ring-[#0D5C7A]/15"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Alamat Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@perusahaan.com"
                      className="w-full h-[38px] pl-9 pr-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:border-[#0D5C7A] focus:ring-2 focus:ring-[#0D5C7A]/15"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Kata Sandi
                    </label>
                    {capsLockOn && (
                      <span className="text-[11px] font-medium text-amber-700">
                        Caps Lock aktif
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyUp={handlePasswordKeyEvent}
                      onKeyDown={handlePasswordKeyEvent}
                      placeholder="Minimal 6 karakter"
                      className="w-full h-[38px] pl-9 pr-10 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:border-[#0D5C7A] focus:ring-2 focus:ring-[#0D5C7A]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Konfirmasi Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="w-full h-[38px] pl-9 pr-3 text-xs bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:border-[#0D5C7A] focus:ring-2 focus:ring-[#0D5C7A]/15"
                      />
                    </div>
                  </div>
                )}

                {mode === 'login' && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={rememberEmail}
                      onChange={(e) => setRememberEmail(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 accent-[#0D5C7A]"
                    />
                    <span>Ingat alamat email saya di perangkat ini</span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-[38px] px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-[#0D5C7A] hover:bg-[#09465E] rounded-lg transition-all duration-150 shadow-sm hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C7A]/30 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {mode === 'login' ? 'Memverifikasi akun...' : 'Mendaftarkan akun...'}
                      </span>
                    </>
                  ) : mode === 'login' ? (
                    <>
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Masuk</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Daftar &amp; Masuk</span>
                    </>
                  )}
                </button>
              </form>

              {canSelfRegister && (
                <div className="pt-4 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between gap-2 mt-4">
                  <span>
                    {mode === 'login' ? 'Belum memiliki akun?' : 'Sudah memiliki akun?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                    className="font-semibold text-[#0D5C7A] hover:text-[#09465E] hover:underline whitespace-nowrap shrink-0"
                  >
                    {mode === 'login' ? 'Daftar akun baru' : 'Masuk di sini'}
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Quiet Legal Footer */}
      <footer className="w-full border-t border-slate-200/80 bg-white/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-4 text-[11px] sm:text-xs text-slate-500 text-center sm:text-left">
          <span>{brandFooter}</span>
          <span>Sesi terenkripsi &amp; akses fitur disesuaikan dengan peran pengguna.</span>
        </div>
      </footer>
    </div>
  );
}
