import React from 'react';

export function Card({
  title,
  subtitle,
  actions,
  noPadding = false,
  className = '',
  children,
}: {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  noPadding?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`bg-white border border-slate-200 rounded-xl ${className}`}
    >
      {(title || subtitle || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-bold text-slate-900 truncate">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </header>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

/**
 * Platform UI inspired 12-column responsive block container.
 * Ensures consistent gutter spacing across all form and dashboard modules.
 */
export function BlockGrid({
  cols = 2,
  className = '',
  children,
}: {
  cols?: 1 | 2 | 3 | 4 | 12;
  className?: string;
  children: React.ReactNode;
}) {
  const gridColsMap: Record<number, string> = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
    12: 'grid-cols-1 md:grid-cols-12',
  };
  return <div className={`grid gap-4 ${gridColsMap[cols]} ${className}`}>{children}</div>;
}

export function SectionDivider({ label }: { label?: string }) {
  if (!label) return <hr className="border-t border-slate-200 my-4" />;
  return (
    <div className="flex items-center gap-3 my-4">
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
        {label}
      </span>
      <div className="flex-1 h-px bg-slate-200" />
    </div>
  );
}
