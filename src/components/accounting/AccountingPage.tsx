import React, { useEffect, useState } from 'react';
import { PageHeader, ToastBanner } from '../ui';
import type { UserRole } from '../../types/erp';
import { DaftarAkunPanel } from './components/DaftarAkunPanel';
import { JurnalUmumPanel } from './components/JurnalUmumPanel';
import { BukuBesarPanel } from './components/BukuBesarPanel';
import { NeracaSaldoPanel } from './components/NeracaSaldoPanel';
import { AsetTetapPanel } from './components/AsetTetapPanel';
import { PenyusutanPanel } from './components/PenyusutanPanel';
import { TutupBukuPanel } from './components/TutupBukuPanel';

interface AccountingPageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onNavigate?: (pageId: string) => void;
}

export function AccountingPage({
  pageId,
  tenantId,
  businessId,
  userRole,
  permissions,
}: AccountingPageProps) {
  const [toast, setToast] = useState<{ message: string; tone?: 'success' | 'error' } | null>(
    null
  );
  const [journalCreating, setJournalCreating] = useState(false);

  useEffect(() => {
    setJournalCreating(false);
  }, [pageId]);

  const getPageMeta = () => {
    switch (pageId) {
      case 'acc-daftar-akun':
        return {
          title: 'Daftar Akun',
          subtitle:
            'Pengelolaan bagan akun akuntansi (Chart of Accounts) untuk aset, liabilitas, ekuitas, pendapatan, HPP, dan beban',
        };
      case 'acc-jurnal-umum':
        return journalCreating
          ? {
              title: 'Buat Jurnal Umum',
              subtitle:
                'Buat entri jurnal akuntansi berpasangan (Debit = Kredit) untuk penyesuaian atau pencatatan manual',
            }
          : {
              title: 'Jurnal Umum',
              subtitle:
                'Pencatatan entri Debit & Kredit akuntansi serta sinkronisasi otomatis dari modul Keuangan & Penjualan',
            };
      case 'acc-buku-besar':
        return {
          title: 'Buku Besar (General Ledger)',
          subtitle:
            'Mutasi transaksi debit, kredit, dan saldo berjalan (running balance) per akun akuntansi',
        };
      case 'acc-neraca-saldo':
        return {
          title: 'Neraca Saldo (Trial Balance)',
          subtitle:
            'Daftar saldo akhir seluruh akun buku besar untuk memastikan kesetimbangan Debit dan Kredit',
        };
      case 'acc-aset-tetap':
        return {
          title: 'Aset Tetap (Fixed Assets)',
          subtitle:
            'Inventaris dan registrasi aset tetap berwujud, nilai perolehan, umur manfaat, serta nilai buku bersih',
        };
      case 'acc-penyusutan':
        return {
          title: 'Penyusutan Aset Tetap',
          subtitle:
            'Perhitungan jadwal penyusutan bulanan aset tetap dan posting otomatis ke Jurnal Umum',
        };
      case 'acc-tutup-buku':
        return {
          title: 'Tutup Buku (Period Closing)',
          subtitle:
            'Pembuatan jurnal penutup akun nominal ke Laba Ditahan serta penguncian periode pembukuan',
        };
      default:
        return {
          title: 'Akuntansi (Accounting)',
          subtitle: 'Modul Pembukuan & Laporan Keuangan Akuntansi',
        };
    }
  };

  const meta = getPageMeta();

  const breadcrumbs =
    pageId === 'acc-jurnal-umum' && journalCreating
      ? [
          'Akuntansi (Accounting)',
          { label: 'Jurnal Umum', onClick: () => setJournalCreating(false) },
          'Buat Jurnal Umum',
        ]
      : ['Akuntansi (Accounting)', meta.title];

  return (
    <div className="space-y-6">
      {toast && (
        <ToastBanner
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}

      <PageHeader breadcrumbs={breadcrumbs} />

      {pageId === 'acc-daftar-akun' && (
        <DaftarAkunPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'acc-jurnal-umum' && (
        <JurnalUmumPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          isCreating={journalCreating}
          onCreateModeChange={setJournalCreating}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'acc-buku-besar' && (
        <BukuBesarPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'acc-neraca-saldo' && (
        <NeracaSaldoPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'acc-aset-tetap' && (
        <AsetTetapPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'acc-penyusutan' && (
        <PenyusutanPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'acc-tutup-buku' && (
        <TutupBukuPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}
    </div>
  );
}
