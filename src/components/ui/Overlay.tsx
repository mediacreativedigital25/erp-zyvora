import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { Button } from './Button';
import type { ToastStyleOption, ToastPositionOption } from '../../types/erp';

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 overflow-y-auto animate-in fade-in duration-150 print:static print:inset-auto print:block print:bg-transparent print:p-0 print:overflow-visible"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidth} bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden my-auto animate-in zoom-in-95 duration-150 print:max-w-none print:border-none print:shadow-none print:rounded-none print:overflow-visible print:my-0`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 bg-slate-50/70 no-print">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 max-h-[75vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2 no-print">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  widthClass = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${widthClass} bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col animate-in slide-in-from-right duration-250`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 bg-slate-50/70 shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Tutup panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}

export interface GlobalToastConfig {
  style: ToastStyleOption;
  position: ToastPositionOption;
  duration: number;
}

const DEFAULT_TOAST_CONFIG: GlobalToastConfig = {
  style: 'MODERN_CARD',
  position: 'bottom-right',
  duration: 4,
};

let currentToastConfig: GlobalToastConfig = DEFAULT_TOAST_CONFIG;

export function getGlobalToastConfig(): GlobalToastConfig {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('zyvora_toast_config');
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          style: parsed.style || DEFAULT_TOAST_CONFIG.style,
          position: parsed.position || DEFAULT_TOAST_CONFIG.position,
          duration: parsed.duration !== undefined ? Number(parsed.duration) : DEFAULT_TOAST_CONFIG.duration,
        };
      }
    } catch {
      // ignore
    }
  }
  return currentToastConfig;
}

export function setGlobalToastConfig(next: Partial<GlobalToastConfig>) {
  currentToastConfig = { ...getGlobalToastConfig(), ...next };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('zyvora_toast_config', JSON.stringify(currentToastConfig));
      window.dispatchEvent(new CustomEvent('zyvora:toast-config-changed', { detail: currentToastConfig }));
    } catch {
      // ignore
    }
  }
}

export interface ToastBannerProps {
  message: string | null;
  tone?: 'success' | 'error' | 'warning' | 'info';
  title?: string;
  onClose?: () => void;
  inline?: boolean;
  style?: ToastStyleOption;
  position?: ToastPositionOption;
  duration?: number;
}

export function ToastBanner({
  message,
  tone = 'success',
  title,
  onClose,
  inline = false,
  style: overrideStyle,
  position: overridePosition,
  duration: overrideDuration,
}: ToastBannerProps) {
  const [config, setConfig] = useState<GlobalToastConfig>(() => getGlobalToastConfig());
  const [isPaused, setIsPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleConfigChange = () => {
      setConfig(getGlobalToastConfig());
    };
    window.addEventListener('zyvora:toast-config-changed', handleConfigChange);
    return () => window.removeEventListener('zyvora:toast-config-changed', handleConfigChange);
  }, []);

  const activeStyle = overrideStyle || config.style || 'MODERN_CARD';
  const activePosition = overridePosition || config.position || 'bottom-right';
  const activeDuration = overrideDuration !== undefined ? overrideDuration : config.duration;

  // Auto-dismiss countdown
  useEffect(() => {
    if (!message || isPaused || activeDuration <= 0) return;

    timerRef.current = setTimeout(() => {
      setVisible(false);
      onClose?.();
    }, activeDuration * 1000);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [message, isPaused, activeDuration, onClose]);

  // Reset visibility when message changes
  useEffect(() => {
    if (message) {
      setVisible(true);
    }
  }, [message]);

  if (!message || !visible) return null;

  const isError = tone === 'error';
  const isWarning = tone === 'warning';
  const isInfo = tone === 'info';
  const Icon = isError ? AlertCircle : isWarning ? AlertTriangle : isInfo ? Info : CheckCircle2;

  const defaultTitle = isError
    ? 'Terjadi Kesalahan'
    : isWarning
    ? 'Perhatian'
    : isInfo
    ? 'Informasi'
    : 'Berhasil';

  // If inline is explicitly set or style is INLINE_BANNER, render inline
  if (inline || activeStyle === 'INLINE_BANNER') {
    return (
      <div
        className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs font-semibold transition-all ${
          isError
            ? 'bg-rose-50 border-rose-200 text-rose-800'
            : isWarning
            ? 'bg-amber-50 border-amber-200 text-amber-800'
            : isInfo
            ? 'bg-sky-50 border-sky-200 text-[#0D5C7A]'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}
      >
        <span className="flex items-center gap-2">
          <Icon className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </span>
        {onClose && (
          <button type="button" onClick={onClose} className="p-0.5 hover:opacity-75 transition-opacity" aria-label="Tutup">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  // Floating Toast Content
  const positionClasses: Record<ToastPositionOption, string> = {
    'bottom-right': 'fixed bottom-5 right-5 z-[9999] flex flex-col items-end gap-2.5 max-w-sm sm:max-w-md pointer-events-none',
    'top-right': 'fixed top-16 right-5 z-[9999] flex flex-col items-end gap-2.5 max-w-sm sm:max-w-md pointer-events-none',
    'top-center': 'fixed top-16 left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center gap-2.5 max-w-sm sm:max-w-md pointer-events-none',
    'bottom-center': 'fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center gap-2.5 max-w-sm sm:max-w-md pointer-events-none',
  };

  const toastCard = (
    <div className={positionClasses[activePosition]} aria-live="polite">
      {activeStyle === 'COMPACT_PILL' ? (
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="pointer-events-auto inline-flex items-center gap-2.5 bg-white/95 backdrop-blur-md rounded-full border border-slate-200 shadow-xl shadow-slate-900/10 px-4 py-2 transition-all duration-300 animate-in fade-in slide-in-from-bottom-2"
        >
          <div
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
              isError
                ? 'bg-rose-100 text-rose-600'
                : isWarning
                ? 'bg-amber-100 text-amber-600'
                : isInfo
                ? 'bg-sky-100 text-[#0D5C7A]'
                : 'bg-emerald-100 text-emerald-600'
            }`}
          >
            <Icon className="w-3 h-3" />
          </div>
          <span className="text-xs font-semibold text-slate-800 truncate max-w-xs">{message}</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-0.5 hover:bg-slate-100 rounded-full transition-colors ml-1"
              aria-label="Tutup"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      ) : activeStyle === 'LEFT_ACCENT' ? (
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className={`pointer-events-auto w-full bg-white rounded-xl border border-slate-200 shadow-xl shadow-slate-900/10 p-3.5 flex items-start gap-3 border-l-4 transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
            isError
              ? 'border-l-rose-500'
              : isWarning
              ? 'border-l-amber-500'
              : isInfo
              ? 'border-l-[#0D5C7A]'
              : 'border-l-emerald-500'
          }`}
        >
          <div
            className={`p-1 rounded-md shrink-0 ${
              isError
                ? 'text-rose-600'
                : isWarning
                ? 'text-amber-600'
                : isInfo
                ? 'text-[#0D5C7A]'
                : 'text-emerald-600'
            }`}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0 pr-1">
            <div className="text-xs font-bold text-slate-900 leading-tight">
              {title || defaultTitle}
            </div>
            <div className="text-xs text-slate-600 mt-0.5 leading-relaxed break-words font-normal">
              {message}
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1 rounded-md transition-colors shrink-0"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        /* MODERN_CARD (Default & Recommended) */
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="pointer-events-auto w-full bg-white rounded-xl border border-slate-200/90 shadow-xl shadow-slate-900/10 p-3.5 flex items-start gap-3 transition-all duration-300 animate-in fade-in slide-in-from-bottom-3"
        >
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              isError
                ? 'bg-rose-50 text-rose-600 border border-rose-100'
                : isWarning
                ? 'bg-amber-50 text-amber-600 border border-amber-100'
                : isInfo
                ? 'bg-sky-50 text-[#0D5C7A] border border-sky-100'
                : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
            }`}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0 pr-1">
            <div className="text-xs font-bold text-slate-900 leading-tight">
              {title || defaultTitle}
            </div>
            <div className="text-xs text-slate-600 mt-0.5 leading-relaxed break-words font-normal">
              {message}
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1 rounded-md transition-colors shrink-0"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(toastCard, document.body);
  }
  return toastCard;
}

export function ConfirmDialog({
  open,
  title,
  subtitle,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  tone = 'danger',
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open) return null;

  const badgeStyle =
    tone === 'danger'
      ? 'bg-rose-50 text-rose-600 border-rose-200'
      : tone === 'warning'
      ? 'bg-amber-50 text-amber-600 border-amber-200'
      : 'bg-sky-50 text-[#0D5C7A] border-sky-200';

  const Icon = tone === 'primary' ? AlertCircle : AlertTriangle;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={title}
      subtitle={subtitle}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3.5 text-xs text-slate-700 leading-relaxed">
        <div
          className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${badgeStyle}`}
        >
          <Icon className="w-5 h-5" />
        </div>
        <div className="space-y-1.5 flex-1 pt-0.5">
          {typeof message === 'string' ? <p>{message}</p> : message}
        </div>
      </div>
    </Modal>
  );
}

