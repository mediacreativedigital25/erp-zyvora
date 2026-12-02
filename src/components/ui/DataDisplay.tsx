import React from 'react';
import { ChevronLeft, ChevronRight, Home } from 'lucide-react';
import { Button } from './Button';

export type BreadcrumbItem = string | { label: string; onClick?: () => void };

export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500">
      <Home className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      {items.map((item, idx) => {
        const label = typeof item === 'string' ? item : item.label;
        const onClick = typeof item === 'string' ? undefined : item.onClick;
        const isLast = idx === items.length - 1;

        return (
          <React.Fragment key={label + idx}>
            {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
            {onClick && !isLast ? (
              <button
                type="button"
                onClick={onClick}
                className="text-slate-500 hover:text-[#0D5C7A] transition-colors whitespace-nowrap"
              >
                {label}
              </button>
            ) : (
              <span
                className={
                  isLast
                    ? 'font-semibold text-slate-800 whitespace-nowrap'
                    : 'text-slate-500 whitespace-nowrap'
                }
              >
                {label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export function PageHeader({
  breadcrumbs,
  title,
  subtitle,
  actions,
}: {
  breadcrumbs: BreadcrumbItem[];
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1.5 min-w-0">
        <Breadcrumb items={breadcrumbs} />
        {title && <h1 className="text-lg font-bold text-slate-900 tracking-tight">{title}</h1>}
        {subtitle && <p className="text-xs text-slate-500 max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
  variant = 'segmented',
}: {
  tabs: { id: string; label: string; count?: number }[];
  activeTab: string;
  onChange: (id: string) => void;
  variant?: 'segmented' | 'underline';
}) {
  if (variant === 'underline') {
    return (
      <div className="flex items-center gap-4 border-b border-slate-200 overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#0D5C7A] text-[#0D5C7A]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className="ml-1.5 font-mono-tabular text-[11px] text-slate-400">
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="ml-1.5 font-mono-tabular text-[11px] text-slate-400">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const styles: Record<string, string> = {
    info: 'bg-sky-50 text-sky-700 border-sky-200',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    danger: 'bg-rose-50 text-rose-700 border-rose-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${styles[tone]}`}
    >
      {label}
    </span>
  );
}

export function CodeBadge({ code }: { code: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold font-mono-tabular rounded-md bg-sky-50 text-[#0D5C7A] border border-sky-200 whitespace-nowrap">
      {code}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-12 px-6 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-4">
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  mono?: boolean;
  widthClass?: string;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  loading = false,
  emptyTitle = 'Belum ada data',
  emptyDescription = 'Data akan tampil di sini setelah ditambahkan atau disesuaikan dengan filter.',
  emptyActionLabel,
  onEmptyAction,
  onRowClick,
  page = 1,
  pageSize = 10,
  totalItems,
  onPageChange,
}: {
  data: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onRowClick?: (row: T) => void;
  page?: number;
  pageSize?: number;
  totalItems?: number;
  onPageChange?: (nextPage: number) => void;
}) {
  if (loading) {
    return (
      <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
        <div className="bg-slate-50 h-10 border-b border-slate-200" />
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-11 px-4 flex items-center gap-4">
              <div className="h-3 bg-slate-200 rounded w-1/5 animate-pulse" />
              <div className="h-3 bg-slate-100 rounded w-2/5 animate-pulse" />
              <div className="h-3 bg-slate-100 rounded w-1/5 animate-pulse ml-auto" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={emptyActionLabel}
        onAction={onEmptyAction}
      />
    );
  }

  const count = totalItems ?? data.length;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const startIdx = (page - 1) * pageSize + 1;
  const endIdx = Math.min(count, page * pageSize);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-2.5 px-3.5 whitespace-nowrap ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                  } ${col.widthClass ?? ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`h-[42px] transition-colors ${
                  onRowClick ? 'cursor-pointer hover:bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-2.5 px-3.5 ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    } ${col.mono ? 'font-mono-tabular' : ''}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-mono-tabular">
            Menampilkan {startIdx}–{endIdx} dari {count} data
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
            >
              Prev
            </Button>
            <span className="px-2 font-mono-tabular text-slate-700 font-semibold">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DetailGrid({
  cols = 12,
  className = '',
  children,
}: {
  cols?: 2 | 3 | 4 | 12;
  className?: string;
  children: React.ReactNode;
}) {
  const map: Record<number, string> = {
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
    12: 'grid-cols-1 md:grid-cols-12',
  };
  return <dl className={`grid gap-x-6 gap-y-4 ${map[cols]} ${className}`}>{children}</dl>;
}

export function DetailItem({
  label,
  value,
  mono = false,
  className = '',
  children,
}: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const content = children ?? value;
  const isEmpty = content === undefined || content === null || content === '';

  return (
    <div className={`space-y-1 min-w-0 ${className}`}>
      <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
      <dd
        className={`text-xs font-semibold text-slate-900 break-words ${
          mono ? 'font-mono-tabular' : ''
        }`}
      >
        {isEmpty ? <span className="font-normal text-slate-400">-</span> : content}
      </dd>
    </div>
  );
}

