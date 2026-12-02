import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { QuotationTabId } from '../types/quotation.types';

export interface QuotationTabMeta {
  id: QuotationTabId;
  number: number;
  label: string;
}

export const QUOTATION_TABS: QuotationTabMeta[] = [
  { id: 'info', number: 1, label: 'Informasi Penawaran' },
  { id: 'customer', number: 2, label: 'Pelanggan & Proyek' },
  { id: 'items', number: 3, label: 'Produk & Layanan' },
  { id: 'summary', number: 4, label: 'Ringkasan Harga' },
  { id: 'terms', number: 5, label: 'Ketentuan Penawaran' },
];

interface QuotationFormTabsProps {
  activeTab: QuotationTabId;
  onChange: (tab: QuotationTabId) => void;
  tabCompletion: Record<QuotationTabId, boolean>;
  tabErrors: Record<QuotationTabId, string[]>;
}

export function QuotationFormTabs({
  activeTab,
  onChange,
  tabCompletion,
  tabErrors,
}: QuotationFormTabsProps) {
  return (
    <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-4 pt-3 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {QUOTATION_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const hasError = (tabErrors[tab.id] || []).length > 0;
            const isComplete = Boolean(tabCompletion[tab.id]) && !hasError;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChange(tab.id)}
                className={`group relative pb-3 px-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                  isActive
                    ? 'border-[#0D5C7A] text-[#0D5C7A]'
                    : hasError
                    ? 'border-transparent text-rose-600 hover:text-rose-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-md text-[11px] font-mono font-bold inline-flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-[#0D5C7A] text-white'
                      : hasError
                      ? 'bg-rose-100 text-rose-700'
                      : isComplete
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.number}
                </span>
                <span>{tab.label}</span>
                {hasError ? (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                ) : isComplete ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
