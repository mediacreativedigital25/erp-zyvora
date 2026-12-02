import React, { useState } from 'react';
import { PageHeader, Button, StatusBadge, Card } from '../../ui';
import { ArrowLeft, Mail, Phone, Building, MapPin } from 'lucide-react';

interface CustomerDetailPageProps {
  customer: any;
  onBack: () => void;
  onEdit?: () => void;
}

export function CustomerDetailPage({ customer, onBack, onEdit }: CustomerDetailPageProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'events' | 'activity' | 'billing'>('overview');

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          'CRM',
          { label: 'Pelanggan', onClick: onBack },
          customer.name,
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 truncate">{customer.name}</h2>
            <StatusBadge
              label={customer.status || 'ACTIVE'}
              tone={customer.status === 'ACTIVE' ? 'success' : 'neutral'}
            />
          </div>
          <p className="text-xs text-slate-500">
            Kode Pelanggan: <span className="font-mono font-semibold text-[#0D5C7A]">{customer.code}</span> •{' '}
            {customer.company || 'Individu'} • Segmen {customer.segment || 'Corporate'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />} onClick={onBack}>
            Kembali
          </Button>
          {onEdit && (
            <Button variant="primary" onClick={onEdit}>
              Edit Pelanggan
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'overview' ? 'bg-[#E6F4FA] text-[#0D5C7A]' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Ringkasan & Profil
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('events')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'events' ? 'bg-[#E6F4FA] text-[#0D5C7A]' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Detail Event / Acara
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'activity' ? 'bg-[#E6F4FA] text-[#0D5C7A]' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Aktivitas & Follow-up
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('billing')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'billing' ? 'bg-[#E6F4FA] text-[#0D5C7A]' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Keuangan & Tagihan
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card title="Informasi Kontak & Komunikasi">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-500 flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-slate-400" /> Telepon Utama</span>
                <span className="font-medium text-slate-900">{customer.phone || '-'}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-500 flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-slate-400" /> Email</span>
                <span className="font-medium text-[#0D5C7A]">{customer.email || '-'}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-500 flex items-center gap-2"><Building className="w-3.5 h-3.5 text-slate-400" /> Perusahaan / Instansi</span>
                <span className="font-medium text-slate-900">{customer.company || '-'}</span>
              </div>
            </div>
          </Card>

          <Card title="Alamat & Domisili">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-800">
                <MapPin className="w-4 h-4 text-[#0D5C7A]" />
                <span>Alamat Utama Pelanggan</span>
              </div>
              <p className="text-slate-600">
                Jl. Jend. Sudirman Kav. 52-53, SCBD, Senayan, Kebayoran Baru, Jakarta Selatan, DKI Jakarta 12190
              </p>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'events' && (
        <Card title="Informasi & Rencana Event / Acara">
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-[#F4F7FA] rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <span className="text-slate-400 block text-[11px]">Jenis Event</span>
                <span className="font-bold text-slate-900 text-sm">Wedding / Pernikahan</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Tanggal Pelaksanaan</span>
                <span className="font-bold text-slate-900 text-sm">2026-12-15</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Estimasi Tamu</span>
                <span className="font-bold text-slate-900 text-sm">500 Pax</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-3 bg-white border border-slate-200 rounded-lg">
                <span className="text-slate-400 block text-[11px]">Venue Pilihan</span>
                <p className="font-semibold text-slate-800 mt-0.5">Grand Ballroom Hotel Mulia Jakarta</p>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-lg">
                <span className="text-slate-400 block text-[11px]">Tema Dekorasi</span>
                <p className="font-semibold text-slate-800 mt-0.5">Rustic Modern White & Gold</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {activeTab === 'activity' && (
        <Card title="Riwayat Aktivitas & Interaksi">
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-900">Meeting Konsultasi Konsep Dekorasi</p>
                <p className="text-slate-500 text-[11px] mt-0.5">26 Nov 2026 10:00 • Oleh Iklas Padli</p>
              </div>
              <StatusBadge label="COMPLETED" tone="success" />
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-900">Follow-up Penawaran Paket VIP</p>
                <p className="text-slate-500 text-[11px] mt-0.5">28 Nov 2026 (Pending) • Oleh Sarah</p>
              </div>
              <StatusBadge label="PENDING" tone="warning" />
            </div>
          </div>
        </Card>
      )}

      {activeTab === 'billing' && (
        <Card title="Informasi Keuangan & Tagihan">
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-400 block text-[11px]">Term Pembayaran</span>
                <span className="font-bold text-slate-900">Termin DP 50%</span>
              </div>
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-400 block text-[11px]">Batas Kredit (Credit Limit)</span>
                <span className="font-bold text-emerald-600">Rp 50.000.000</span>
              </div>
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-400 block text-[11px]">Status Pajak</span>
                <span className="font-bold text-slate-900">PKP (Pengusaha Kena Pajak)</span>
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
