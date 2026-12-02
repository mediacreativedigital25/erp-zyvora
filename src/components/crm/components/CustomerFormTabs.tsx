import React from 'react';

export type CustomerTabId = 'basic' | 'contact' | 'profile' | 'address' | 'business' | 'preference';

interface CustomerFormTabsProps {
  activeTab: CustomerTabId;
  onChangeTab: (tab: CustomerTabId) => void;
}

export const tabsList: { id: CustomerTabId; label: string; number: number }[] = [
  { id: 'basic', label: 'Informasi Utama', number: 1 },
  { id: 'contact', label: 'Informasi Kontak', number: 2 },
  { id: 'profile', label: 'Profil Individu / Perusahaan', number: 3 },
  { id: 'address', label: 'Alamat', number: 4 },
  { id: 'business', label: 'Informasi Bisnis', number: 5 },
  { id: 'preference', label: 'Preferensi & Catatan', number: 6 },
];

export function CustomerFormTabs({ activeTab, onChangeTab }: CustomerFormTabsProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1 overflow-x-auto shadow-xs">
      {tabsList.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              isActive
                ? 'bg-[#E6F4FA] text-[#0D5C7A] font-semibold'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                isActive ? 'bg-[#0D5C7A] text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {tab.number}
            </span>
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
