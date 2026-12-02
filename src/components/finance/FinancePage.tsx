import React, { useEffect, useState } from 'react';
import { PageHeader, ToastBanner } from '../ui';
import type { UserRole } from '../../types/erp';
import { CashBankPanel } from './components/CashBankPanel';
import { ReceiptPanel } from './components/ReceiptPanel';
import { ReceivablesPanel } from './components/ReceivablesPanel';
import { ExpensePanel } from './components/ExpensePanel';
import { MasterKasPanel } from './components/MasterKasPanel';
import { PayablesPanel } from './components/PayablesPanel';
import { TransferDanaPanel } from './components/TransferDanaPanel';
import { ReportTransaksiPanel } from './components/ReportTransaksiPanel';

interface FinancePageProps {
  pageId: string;
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  onNavigate?: (pageId: string) => void;
}

export function FinancePage({
  pageId,
  tenantId,
  businessId,
  userRole,
  permissions,
}: FinancePageProps) {
  const [toast, setToast] = useState<{ message: string; tone?: 'success' | 'error' } | null>(
    null
  );
  const [expenseCreating, setExpenseCreating] = useState(false);
  const [receiptCreating, setReceiptCreating] = useState(false);
  const [transferCreating, setTransferCreating] = useState(false);

  useEffect(() => {
    setExpenseCreating(false);
    setReceiptCreating(false);
    setTransferCreating(false);
  }, [pageId]);

  const getPageMeta = () => {
    switch (pageId) {
      case 'fin-kas-bank':
        return {
          title: 'Kas & Bank',
          subtitle:
            'Pengelolaan akun kas tunai, rekening bank perusahaan, dompet digital, dan buku mutasi saldo',
        };
      case 'fin-penerimaan-pembayaran':
      case 'fin-penerimaan':
        return receiptCreating
          ? {
              title: 'Catat Penerimaan Pembayaran',
              subtitle:
                'Buat transaksi penerimaan pembayaran faktur penjualan dari pelanggan',
            }
          : {
              title: 'Penerimaan Pembayaran',
              subtitle: 'Pencatatan penerimaan pembayaran faktur penjualan dan piutang pelanggan',
            };
      case 'fin-pembayaran-hutang':
        return expenseCreating
          ? {
              title: 'Catat Pembayaran Hutang',
              subtitle:
                'Buat transaksi pembayaran tagihan supplier / utang usaha',
            }
          : {
              title: 'Pembayaran Hutang',
              subtitle:
                'Pencatatan pembayaran tagihan supplier dan pelunasan utang usaha',
            };
      case 'fin-pengeluaran-operasional':
      case 'fin-pengeluaran':
        return expenseCreating
          ? {
              title: 'Catat Pengeluaran Operasional',
              subtitle:
                'Buat transaksi pengeluaran operasional atau biaya vendor event',
            }
          : {
              title: 'Pengeluaran Operasional',
              subtitle:
                'Pencatatan pengeluaran biaya operasional kantor, kendaraan, dan vendor event',
            };
      case 'fin-piutang':
        return {
          title: 'Piutang',
          subtitle:
            'Monitoring faktur penjualan yang belum lunas beserta rincian riwayat pembayaran angsuran',
        };
      case 'fin-master-kas':
        return {
          title: 'Master Kas',
          subtitle:
            'Pengaturan kategori pengeluaran dan pemetaan pos induk kas untuk pencatatan di menu pengeluaran',
        };
      case 'fin-utang':
        return {
          title: 'Utang',
          subtitle:
            'Monitoring tagihan utang usaha yang belum lunas beserta rincian riwayat pembayaran angsuran',
        };
      case 'fin-transfer-dana':
        return transferCreating
          ? {
              title: 'Catat Transfer Dana',
              subtitle:
                'Buat pemindahan saldo internal antar akun Kas Tunai, Rekening Bank, atau Dompet Digital',
            }
          : {
              title: 'Transfer Dana',
              subtitle: 'Pemindahan saldo antar akun kas dan rekening bank perusahaan',
            };
      case 'fin-report-transaksi':
        return {
          title: 'Report Transaksi',
          subtitle:
            'Laporan seluruh transaksi pemasukan, pengeluaran, dan mutasi akun per Kas & Bank',
        };
      case 'fin-rekonsiliasi-bank':
        return {
          title: 'Rekonsiliasi Bank',
          subtitle: 'Pencocokan mutasi buku kas perusahaan dengan rekening koran bank',
        };
      default:
        return {
          title: 'Keuangan (Finance)',
          subtitle: 'Modul Manajemen Keuangan & Kas',
        };
    }
  };

  const meta = getPageMeta();

  const breadcrumbs =
    (pageId === 'fin-pengeluaran-operasional' || pageId === 'fin-pengeluaran') && expenseCreating
      ? [
          'Keuangan (Finance)',
          { label: 'Pengeluaran operasional', onClick: () => setExpenseCreating(false) },
          'Catat Pengeluaran Operasional',
        ]
      : pageId === 'fin-pembayaran-hutang' && expenseCreating
      ? [
          'Keuangan (Finance)',
          { label: 'Pembayaran hutang', onClick: () => setExpenseCreating(false) },
          'Catat Pembayaran Hutang',
        ]
      : (pageId === 'fin-penerimaan-pembayaran' || pageId === 'fin-penerimaan') && receiptCreating
      ? [
          'Keuangan (Finance)',
          { label: 'Penerimaan pembayaran', onClick: () => setReceiptCreating(false) },
          'Catat Penerimaan Pembayaran',
        ]
      : pageId === 'fin-transfer-dana' && transferCreating
      ? [
          'Keuangan (Finance)',
          { label: 'Transfer Dana', onClick: () => setTransferCreating(false) },
          'Catat Transfer Dana',
        ]
      : ['Keuangan (Finance)', meta.title];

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

      {pageId === 'fin-kas-bank' && (
        <CashBankPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {(pageId === 'fin-penerimaan-pembayaran' || pageId === 'fin-penerimaan') && (
        <ReceiptPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          isCreating={receiptCreating}
          onCreateModeChange={setReceiptCreating}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
          initialSourceFilter="INVOICE_PAYMENT"
        />
      )}

      {pageId === 'fin-pembayaran-hutang' && (
        <ExpensePanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          isCreating={expenseCreating}
          onCreateModeChange={setExpenseCreating}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
          mode="BILL_PAYMENT"
          initialSourceFilter="BILL_PAYMENT"
        />
      )}

      {(pageId === 'fin-pengeluaran-operasional' || pageId === 'fin-pengeluaran') && (
        <ExpensePanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          isCreating={expenseCreating}
          onCreateModeChange={setExpenseCreating}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
          mode="OPERATIONAL"
          initialSourceFilter="ALL"
        />
      )}

      {pageId === 'fin-piutang' && (
        <ReceivablesPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'fin-master-kas' && (
        <MasterKasPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'fin-utang' && (
        <PayablesPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'fin-transfer-dana' && (
        <TransferDanaPanel
          tenantId={tenantId}
          businessId={businessId}
          userRole={userRole}
          permissions={permissions}
          isCreating={transferCreating}
          onCreateModeChange={setTransferCreating}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}

      {pageId === 'fin-report-transaksi' && (
        <ReportTransaksiPanel
          tenantId={tenantId}
          businessId={businessId}
          onToast={(message, tone = 'success') => setToast({ message, tone })}
        />
      )}
    </div>
  );
}
