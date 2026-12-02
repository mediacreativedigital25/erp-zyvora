import React from 'react';

export function FormField({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  className = '',
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-slate-700"
      >
        {label}
        {required && <span className="text-rose-600 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] font-medium text-rose-600">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

const baseInputClass =
  'w-full h-[38px] px-3 text-xs bg-white text-slate-900 border border-slate-200 rounded-lg placeholder:text-slate-400 transition-colors focus:outline-none focus:border-[#0D5C7A] focus:ring-2 focus:ring-[#0D5C7A]/15 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed';

export function TextInput({
  hasError = false,
  mono = false,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  hasError?: boolean;
  mono?: boolean;
}) {
  return (
    <input
      className={`${baseInputClass} ${
        hasError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : ''
      } ${mono ? 'font-mono-tabular' : ''} ${className}`}
      {...props}
    />
  );
}

export function SelectInput({
  hasError = false,
  className = '',
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean }) {
  return (
    <select
      className={`${baseInputClass} ${
        hasError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function TextareaInput({
  hasError = false,
  className = '',
  rows = 3,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }) {
  return (
    <textarea
      rows={rows}
      className={`w-full px-3 py-2 text-xs bg-white text-slate-900 border border-slate-200 rounded-lg placeholder:text-slate-400 transition-colors focus:outline-none focus:border-[#0D5C7A] focus:ring-2 focus:ring-[#0D5C7A]/15 disabled:bg-slate-100 ${
        hasError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : ''
      } ${className}`}
      {...props}
    />
  );
}

export function CheckboxField({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-start gap-2.5 text-xs select-none ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#0D5C7A] shrink-0"
      />
      <span>
        <span className="font-medium text-slate-800 block">{label}</span>
        {description && <span className="text-[11px] text-slate-500 block">{description}</span>}
      </span>
    </label>
  );
}

export function RadioGroup({
  name,
  value,
  onChange,
  options,
  direction = 'row',
  disabled = false,
}: {
  name: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string; hint?: string }[];
  direction?: 'row' | 'col';
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex ${direction === 'col' ? 'flex-col gap-2' : 'flex-wrap items-center gap-4'}`}
    >
      {options.map((opt) => (
        <label
          key={opt.value}
          className={`inline-flex items-start gap-2 text-xs select-none ${
            disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <input
            type="radio"
            name={name}
            value={opt.value}
            checked={value === opt.value}
            disabled={disabled}
            onChange={() => !disabled && onChange(opt.value)}
            className="mt-0.5 w-4 h-4 accent-[#0D5C7A] shrink-0"
          />
          <span>
            <span className="font-medium text-slate-800">{opt.label}</span>
            {opt.hint && <span className="block text-[11px] text-slate-500">{opt.hint}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={`inline-flex items-center gap-2.5 select-none ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[#0D5C7A]/20 ${
          checked ? 'bg-[#0D5C7A] border-[#0D5C7A]' : 'bg-slate-200 border-slate-300'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
      {(label || description) && (
        <span className="text-xs">
          {label && <span className="font-medium text-slate-800 block">{label}</span>}
          {description && <span className="text-[11px] text-slate-500 block">{description}</span>}
        </span>
      )}
    </label>
  );
}
