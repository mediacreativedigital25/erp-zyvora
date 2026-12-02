import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  SelectInput,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { CashBankAccountRecord } from './CashBankPanel';
import type { ReceiptSourceType } from './ReceiptPanel';
import type { PayeeCategoryFilter, PayeeOption } from './ExpenseCreatePage';

export interface EnrichedInvoiceOption {
  id: string;
  code: string;
  orderCode: string;
  invoiceDate: string;
  dueDate: string;
  clientName: string;
  companyName?: string;
  eventTitle?: string;
  amount: number;
  paidAmount?: number;
  computedPaid: number;
  remaining: number;
  status: 'UNPAID' | 'PAID' | 'OVERDUE';
}

interface DraftReceiptItem {
  id: string;
  invoiceId?: string;
  invoiceCode?: string;
  category: string;
  description: string;
  amount: string;
  attachmentName: string;
}

interface ReceiptCreatePageProps {
  tenantId: string;
  businessId: string;
  accounts: CashBankAccountRecord[];
  invoices: EnrichedInvoiceOption[];
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

const INVOICE_CATEGORIES = [
  'Pembayaran Faktur',
  'Pembayaran Uang Muka (DP)',
  'Pelunasan Sisa Faktur',
  'Termin / Angsuran',
  'Biaya Tambahan / Adendum',
  'Lainnya',
];

const OTHER_INCOME_CATEGORIES = [
  'Pendapatan Lain-Lain',
  'Setoran Modal / Tambahan Dana',
  'Pengembalian Dana (Refund)',
  'Pengembalian Kasbon / Pinjaman',
  'Bunga Bank / Bagi Hasil',
  'Penjualan Aset / Sewa',
  'Lainnya',
];

const DEFAULT_CUSTOMERS: PayeeOption[] = [
  { id: 'cust-01', type: 'PELANGGAN', code: '1A007', name: 'Dr. Aris Nugraha', detail: 'RS Sentosa Medica', secondaryInfo: 'Klien VIP Enterprise', phone: '081234567890' },
  { id: 'cust-02', type: 'PELANGGAN', code: '2B015', name: 'PT Global Kreasi Mandiri', detail: 'Corporate Event & Entertainment', secondaryInfo: 'PIC: Siti Rahmawati, S.E.', phone: '081898765432' },
  { id: 'cust-03', type: 'PELANGGAN', code: '3C102', name: 'CV Berkah Jaya', detail: 'General Corporate', secondaryInfo: 'PIC: Budi Santoso', phone: '081322334455' },
  { id: 'cust-04', type: 'PELANGGAN', code: '4D205', name: 'Keluarga Wirawan', detail: 'Wedding Reception Client', secondaryInfo: 'Grand Ballroom Event', phone: '081777889900' },
];

const DEFAULT_EMPLOYEES: PayeeOption[] = [
  { id: 'emp-01', type: 'KARYAWAN', code: '20261128001', name: 'Siti Rahmawati, S.E.', detail: 'Finance Manager · Keuangan & Akuntansi', secondaryInfo: 'Status: Tetap', phone: '+62 812-3456-7890' },
  { id: 'emp-02', type: 'KARYAWAN', code: '20261128002', name: 'Budi Santoso', detail: 'Operations Supervisor · Operasional & Dekorasi', secondaryInfo: 'Status: Tetap', phone: '+62 813-9876-5432' },
  { id: 'emp-03', type: 'KARYAWAN', code: '20261128003', name: 'Iklas Padli', detail: 'Project Coordinator · Project Management', secondaryInfo: 'Status: Tetap', phone: '+62 812-1122-3344' },
];

const DEFAULT_SUPPLIERS: PayeeOption[] = [
  { id: 'sup-01', type: 'SUPPLIER', code: 'SUP-001', name: 'CV Sound & Lighting Pro', detail: 'Audio Visual & Lighting', secondaryInfo: 'PIC: Hendra Wijaya', phone: '0811223344' },
  { id: 'sup-02', type: 'SUPPLIER', code: 'SUP-002', name: 'Floral Garden Florist', detail: 'Dekorasi & Florist', secondaryInfo: 'PIC: Maya Indriana', phone: '0812998877' },
];

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const createEmptyRow = (defaultCategory: string): DraftReceiptItem => ({
  id: `rcp-row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  category: defaultCategory,
  description: '',
  amount: '',
  attachmentName: '',
});

export function ReceiptCreatePage({
  tenantId,
  businessId,
  accounts,
  invoices,
  onCancel,
  onCreated,
  onError,
}: ReceiptCreatePageProps) {
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  const defaultAcc = useMemo(
    () => accounts.find((a) => a.isDefault) || accounts[0] || null,
    [accounts]
  );

  const [generatedCode, setGeneratedCode] = useState('RCP20261100001');
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sourceType, setSourceType] = useState<ReceiptSourceType>('INVOICE_PAYMENT');
  const [payerName, setPayerName] = useState('');
  const [payerAutoFilled, setPayerAutoFilled] = useState(false);
  const [accountId, setAccountId] = useState(defaultAcc?.id || '');
  const [paymentMethod, setPaymentMethod] = useState(
    defaultAcc?.accountType === 'KAS' ? 'Tunai' : 'Transfer Bank'
  );
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');

  const [businesses, setBusinesses] = useState<any[]>([]);
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState(businessId);
  const [items, setItems] = useState<DraftReceiptItem[]>(() => [
    createEmptyRow('Pembayaran Faktur'),
  ]);

  // Contact Picker State (Pelanggan, Karyawan, Supplier)
  const [payers, setPayers] = useState<PayeeOption[]>(() => [
    ...DEFAULT_CUSTOMERS,
    ...DEFAULT_EMPLOYEES,
    ...DEFAULT_SUPPLIERS,
  ]);
  const [selectedPayer, setSelectedPayer] = useState<PayeeOption | null>(null);
  const [payerPickerOpen, setPayerPickerOpen] = useState(false);
  const [payerSearch, setPayerSearch] = useState('');
  const [payerCategory, setPayerCategory] = useState<PayeeCategoryFilter>('PELANGGAN');

  // Multi-Invoice Picker Modal
  const [invoicePickerOpen, setInvoicePickerOpen] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [draftInvoiceIds, setDraftInvoiceIds] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);

  // Fetch Businesses & Contacts
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [bizRes, custRes, empRes, supRes] = await Promise.all([
          fetch('/api/organization-structure/businesses', { headers: scopeHeaders }),
          fetch(
            `/api/customers?tenantId=${encodeURIComponent(
              tenantId
            )}&businessId=${encodeURIComponent(businessId)}`,
            { headers: scopeHeaders }
          ),
          fetch(
            `/api/employees?tenantId=${encodeURIComponent(
              tenantId
            )}&businessId=${encodeURIComponent(businessId)}`,
            { headers: scopeHeaders }
          ),
          fetch(
            `/api/finance/suppliers?tenantId=${encodeURIComponent(
              tenantId
            )}&businessId=${encodeURIComponent(businessId)}`,
            { headers: scopeHeaders }
          ),
        ]);

        if (bizRes.ok && active) {
          const json = await bizRes.json();
          if (json?.data?.businesses && Array.isArray(json.data.businesses)) {
            setBusinesses(json.data.businesses);
          }
        }

        let loadedCustomers = DEFAULT_CUSTOMERS;
        if (custRes.ok) {
          const json = await custRes.json().catch(() => ({}));
          if (Array.isArray(json?.customers) && json.customers.length > 0) {
            loadedCustomers = json.customers.map((c: any) => ({
              id: `cust-${c.id}`,
              type: 'PELANGGAN' as const,
              code: c.customerCode || 'CUST',
              name: c.companyName || c.displayName || c.customerName,
              detail:
                [c.customerType, c.companyWorkplace || c.companyName]
                  .filter(Boolean)
                  .join(' · ') || 'Pelanggan',
              secondaryInfo:
                c.customerName && c.customerName !== (c.companyName || c.displayName)
                  ? `Klien: ${c.customerName}`
                  : c.contactPerson
                  ? `PIC: ${c.contactPerson}`
                  : undefined,
              phone: c.phoneNumber || c.whatsappNumber,
            }));
          }
        }

        let loadedEmployees = DEFAULT_EMPLOYEES;
        if (empRes.ok) {
          const json = await empRes.json().catch(() => ({}));
          if (Array.isArray(json?.employees) && json.employees.length > 0) {
            loadedEmployees = json.employees.map((e: any) => ({
              id: `emp-${e.id}`,
              type: 'KARYAWAN' as const,
              code: e.nik || e.salesCode || 'NIK',
              name: e.fullName,
              detail:
                [e.position, e.department].filter(Boolean).join(' · ') || 'Karyawan Internal',
              secondaryInfo: e.employmentStatus ? `Status: ${e.employmentStatus}` : undefined,
              phone: e.phone,
            }));
          }
        }

        let loadedSuppliers = DEFAULT_SUPPLIERS;
        if (supRes.ok) {
          const json = await supRes.json().catch(() => ({}));
          if (Array.isArray(json?.suppliers) && json.suppliers.length > 0) {
            loadedSuppliers = json.suppliers.map((s: any) => ({
              id: `sup-${s.id}`,
              type: 'SUPPLIER' as const,
              code: s.code || 'SUP',
              name: s.name,
              detail: s.category || 'Vendor & Supplier',
              secondaryInfo: s.contactPerson ? `PIC: ${s.contactPerson}` : undefined,
              phone: s.phone,
            }));
          }
        }

        if (active) {
          setPayers([...loadedCustomers, ...loadedEmployees, ...loadedSuppliers]);
        }
      } catch {
        // fallback to initialized defaults
      }
    })();
    return () => {
      active = false;
    };
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    if (!accountId && defaultAcc) {
      setAccountId(defaultAcc.id);
      setPaymentMethod(defaultAcc.accountType === 'KAS' ? 'Tunai' : 'Transfer Bank');
    }
  }, [accountId, defaultAcc]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/finance/receipts/number/generate?receiptDate=${encodeURIComponent(
            receiptDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedCode(String(json.code));
        }
      } catch {
        // fallback code retained
      }
    })();
    return () => {
      active = false;
    };
  }, [receiptDate, tenantId, businessId, scopeHeaders]);

  const categoryOptions =
    sourceType === 'INVOICE_PAYMENT' ? INVOICE_CATEGORIES : OTHER_INCOME_CATEGORIES;

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  const unpaidInvoices = useMemo(
    () => invoices.filter((inv) => inv.remaining > 0),
    [invoices]
  );

  const invoiceMap = useMemo(() => {
    const map = new Map<string, EnrichedInvoiceOption>();
    for (const inv of invoices) {
      map.set(inv.id, inv);
    }
    return map;
  }, [invoices]);

  const linkedInvoices = useMemo(() => {
    if (sourceType !== 'INVOICE_PAYMENT') return [];
    const seen = new Set<string>();
    const list: EnrichedInvoiceOption[] = [];
    for (const row of items) {
      if (!row.invoiceId || seen.has(row.invoiceId)) continue;
      const inv = invoiceMap.get(row.invoiceId);
      if (inv) {
        seen.add(row.invoiceId);
        list.push(inv);
      }
    }
    return list;
  }, [sourceType, items, invoiceMap]);

  const allocationByInvId = useMemo(() => {
    const map = new Map<string, number>();
    if (sourceType !== 'INVOICE_PAYMENT') return map;
    for (const row of items) {
      if (!row.invoiceId) continue;
      const val = Number(row.amount);
      if (Number.isFinite(val) && val > 0) {
        map.set(row.invoiceId, (map.get(row.invoiceId) || 0) + Math.round(val));
      }
    }
    return map;
  }, [sourceType, items]);

  const overLimitInvoices = useMemo(() => {
    if (sourceType !== 'INVOICE_PAYMENT') return [];
    const violations: Array<{ invoice: EnrichedInvoiceOption; allocated: number }> = [];
    for (const inv of linkedInvoices) {
      const allocated = allocationByInvId.get(inv.id) || 0;
      if (allocated > inv.remaining) {
        violations.push({ invoice: inv, allocated });
      }
    }
    return violations;
  }, [sourceType, linkedInvoices, allocationByInvId]);

  const totalLinkedRemaining = useMemo(
    () => linkedInvoices.reduce((sum, inv) => sum + inv.remaining, 0),
    [linkedInvoices]
  );

  const totalRemainingAfterPayment = useMemo(
    () =>
      linkedInvoices.reduce((sum, inv) => {
        const allocated = allocationByInvId.get(inv.id) || 0;
        return sum + Math.max(0, inv.remaining - allocated);
      }, 0),
    [linkedInvoices, allocationByInvId]
  );

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return unpaidInvoices.filter((inv) => {
      if (!q) return true;
      return (
        inv.code.toLowerCase().includes(q) ||
        inv.orderCode.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        (inv.companyName || '').toLowerCase().includes(q) ||
        (inv.eventTitle || '').toLowerCase().includes(q)
      );
    });
  }, [unpaidInvoices, invoiceSearch]);

  const draftSelectedTotalRemaining = useMemo(
    () =>
      draftInvoiceIds.reduce((sum, invId) => {
        const inv = invoiceMap.get(invId);
        return sum + (inv ? inv.remaining : 0);
      }, 0),
    [draftInvoiceIds, invoiceMap]
  );

  const filteredPayers = useMemo(() => {
    const q = payerSearch.trim().toLowerCase();
    return payers.filter((p) => {
      if (payerCategory !== 'ALL' && p.type !== payerCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.detail.toLowerCase().includes(q) ||
        (p.secondaryInfo && p.secondaryInfo.toLowerCase().includes(q)) ||
        (p.phone && p.phone.toLowerCase().includes(q))
      );
    });
  }, [payers, payerCategory, payerSearch]);

  const payerCounts = useMemo(
    () => ({
      all: payers.length,
      pelanggan: payers.filter((p) => p.type === 'PELANGGAN').length,
      karyawan: payers.filter((p) => p.type === 'KARYAWAN').length,
      supplier: payers.filter((p) => p.type === 'SUPPLIER').length,
    }),
    [payers]
  );

  const grandTotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const val = Number(item.amount);
        return sum + (Number.isFinite(val) && val > 0 ? Math.round(val) : 0);
      }, 0),
    [items]
  );

  const exceedsInvoiceRemaining = overLimitInvoices.length > 0;

  function syncPayerFromInvoices(selectedList: EnrichedInvoiceOption[]) {
    if (selectedList.length === 0) {
      if (payerAutoFilled) {
        setPayerName('');
        setPayerAutoFilled(false);
      }
      return;
    }
    if (!payerName.trim() || payerAutoFilled) {
      const uniqueNames = Array.from(
        new Set(
          selectedList
            .map((inv) => (inv.companyName || inv.clientName || '').trim())
            .filter(Boolean)
        )
      );
      if (uniqueNames.length > 0) {
        setPayerName(uniqueNames.join(', ').slice(0, 140));
        setPayerAutoFilled(true);
        setSelectedPayer(null);
      }
    }
  }

  function handleSourceTypeChange(nextType: ReceiptSourceType) {
    setSourceType(nextType);
    const nextDefaultCat =
      nextType === 'INVOICE_PAYMENT' ? 'Pembayaran Faktur' : 'Pendapatan Lain-Lain';
    const allowedList =
      nextType === 'INVOICE_PAYMENT' ? INVOICE_CATEGORIES : OTHER_INCOME_CATEGORIES;
    if (nextType === 'OTHER_INCOME') {
      setPayerCategory('ALL');
      if (payerAutoFilled) {
        setPayerName('');
        setPayerAutoFilled(false);
      }
    } else {
      setPayerCategory('PELANGGAN');
    }
    setItems((prev) =>
      prev.map((row) => ({
        ...row,
        invoiceId: nextType === 'INVOICE_PAYMENT' ? row.invoiceId : undefined,
        invoiceCode: nextType === 'INVOICE_PAYMENT' ? row.invoiceCode : undefined,
        category: allowedList.includes(row.category) ? row.category : nextDefaultCat,
      }))
    );
  }

  function openInvoicePicker() {
    const activeIds = Array.from(
      new Set(items.map((r) => r.invoiceId).filter((id): id is string => Boolean(id)))
    );
    setDraftInvoiceIds(activeIds);
    setInvoiceSearch('');
    setInvoicePickerOpen(true);
  }

  function toggleDraftInvoice(invId: string) {
    setDraftInvoiceIds((prev) =>
      prev.includes(invId) ? prev.filter((id) => id !== invId) : [...prev, invId]
    );
  }

  function handleApplySelectedInvoices() {
    if (draftInvoiceIds.length === 0) {
      handleClearAllInvoices();
      setInvoicePickerOpen(false);
      return;
    }

    const selectedSet = new Set(draftInvoiceIds);
    const keptRows = items.filter((row) => row.invoiceId && selectedSet.has(row.invoiceId));
    const coveredIds = new Set(keptRows.map((row) => row.invoiceId!));

    const newRows: DraftReceiptItem[] = [];
    for (const invId of draftInvoiceIds) {
      if (coveredIds.has(invId)) continue;
      const inv = invoiceMap.get(invId);
      if (!inv) continue;
      newRows.push({
        id: `rcp-row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        invoiceId: inv.id,
        invoiceCode: inv.code,
        category: inv.computedPaid > 0 ? 'Pelunasan Sisa Faktur' : 'Pembayaran Faktur',
        description: `Pembayaran ${inv.code}${inv.eventTitle ? ` — ${inv.eventTitle}` : ''}`,
        amount: String(inv.remaining),
        attachmentName: '',
      });
    }

    const nextItems = [...keptRows, ...newRows];
    setItems(nextItems.length > 0 ? nextItems : [createEmptyRow('Pembayaran Faktur')]);

    const nextLinked = draftInvoiceIds
      .map((id) => invoiceMap.get(id))
      .filter((inv): inv is EnrichedInvoiceOption => Boolean(inv));
    syncPayerFromInvoices(nextLinked);
    setInvoicePickerOpen(false);
  }

  function handleClearAllInvoices() {
    setItems([createEmptyRow('Pembayaran Faktur')]);
    if (payerAutoFilled) {
      setPayerName('');
      setPayerAutoFilled(false);
    }
  }

  function handleRowInvoiceChange(rowId: string, nextInvId: string) {
    const inv = nextInvId ? invoiceMap.get(nextInvId) : undefined;
    const nextItems = items.map((row) => {
      if (row.id !== rowId) return row;
      if (!inv) {
        return {
          ...row,
          invoiceId: undefined,
          invoiceCode: undefined,
        };
      }
      const prevInv = row.invoiceId ? invoiceMap.get(row.invoiceId) : undefined;
      const shouldReplaceDesc =
        !row.description.trim() ||
        (prevInv && row.description.startsWith(`Pembayaran ${prevInv.code}`));
      const shouldReplaceAmt =
        !row.amount.trim() || (prevInv && row.amount === String(prevInv.remaining));

      return {
        ...row,
        invoiceId: inv.id,
        invoiceCode: inv.code,
        category: inv.computedPaid > 0 ? 'Pelunasan Sisa Faktur' : 'Pembayaran Faktur',
        description: shouldReplaceDesc
          ? `Pembayaran ${inv.code}${inv.eventTitle ? ` — ${inv.eventTitle}` : ''}`
          : row.description,
        amount: shouldReplaceAmt ? String(inv.remaining) : row.amount,
      };
    });
    setItems(nextItems);

    const nextLinkedIds = Array.from(
      new Set(nextItems.map((r) => r.invoiceId).filter((id): id is string => Boolean(id)))
    );
    const nextLinked = nextLinkedIds
      .map((id) => invoiceMap.get(id))
      .filter((item): item is EnrichedInvoiceOption => Boolean(item));
    syncPayerFromInvoices(nextLinked);
  }

  function handleUpdateRow(id: string, patch: Partial<DraftReceiptItem>) {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function handleAddRow() {
    const lastCat = items[items.length - 1]?.category || categoryOptions[0];
    setItems((prev) => [...prev, createEmptyRow(lastCat)]);
  }

  function handleRemoveRow(id: string) {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((row) => row.id !== id));
  }

  function handleFileUpload(rowId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    handleUpdateRow(rowId, { attachmentName: file.name });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    if (!accountId) {
      onError('Akun Kas & Bank tujuan wajib dipilih.');
      return;
    }
    if (items.length === 0) {
      onError('Minimal 1 baris rincian penerimaan harus diisi.');
      return;
    }

    if (sourceType === 'INVOICE_PAYMENT') {
      for (let i = 0; i < items.length; i++) {
        if (!items[i].invoiceId) {
          onError(`Faktur Penjualan pada baris ke-${i + 1} wajib dipilih.`);
          return;
        }
      }
    }

    if (!payerName.trim() || payerName.trim().length < 2) {
      onError('Nama Pembayar / Sumber Dana wajib diisi.');
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const row = items[i];
      if (!row.description.trim()) {
        onError(`Keterangan penerimaan baris ke-${i + 1} wajib diisi.`);
        return;
      }
      const val = Number(row.amount);
      if (!Number.isFinite(val) || val <= 0) {
        onError(`Nominal baris ke-${i + 1} harus lebih besar dari 0.`);
        return;
      }
    }

    if (grandTotal <= 0) {
      onError('Total penerimaan harus lebih besar dari 0.');
      return;
    }
    if (overLimitInvoices.length > 0) {
      const first = overLimitInvoices[0];
      onError(
        `Alokasi pembayaran faktur ${first.invoice.code} (${formatIdr(
          first.allocated
        )}) melebihi sisa tagihan (${formatIdr(first.invoice.remaining)}).`
      );
      return;
    }

    setSaving(true);
    try {
      const selectedBiz = businesses.find((b) => b.businessId === selectedBusinessUnitId);
      const firstLinkedId = items.find((row) => Boolean(row.invoiceId))?.invoiceId || '';
      const res = await fetch('/api/finance/receipts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          receiptDate,
          sourceType,
          businessUnitId: selectedBusinessUnitId,
          businessUnitName: selectedBiz?.businessName || 'Hizaki Wedding Planner',
          invoiceId: sourceType === 'INVOICE_PAYMENT' ? firstLinkedId : '',
          payerName: payerName.trim(),
          accountId,
          paymentMethod,
          referenceNumber: referenceNumber.trim(),
          category: items[0]?.category || categoryOptions[0],
          amount: grandTotal,
          items: items.map((row) => ({
            id: row.id,
            invoiceId: sourceType === 'INVOICE_PAYMENT' ? row.invoiceId : undefined,
            invoiceCode: sourceType === 'INVOICE_PAYMENT' ? row.invoiceCode : undefined,
            category: row.category,
            description: row.description.trim() || row.category,
            amount: Number(row.amount) || 0,
            attachmentName: row.attachmentName || undefined,
          })),
          notes: notes.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || 'Gagal mencatat penerimaan.');
        return;
      }

      const invoiceLabel =
        sourceType === 'INVOICE_PAYMENT' && linkedInvoices.length > 0
          ? `${linkedInvoices.length} faktur · `
          : `${items.length} item · `;

      await onCreated(
        `Penerimaan ${data.receipt?.code || generatedCode} (${invoiceLabel}${formatIdr(
          grandTotal
        )}) berhasil dicatat.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan penerimaan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Card 1: Informasi Transaksi & Akun Tujuan */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              1. Informasi Transaksi &amp; Akun Tujuan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tentukan rincian dokumen kas masuk, pembayar, dan akun Kas &amp; Bank penerima dana.
            </p>
          </div>
          {selectedAccount && (
            <div className="px-2.5 py-1 bg-emerald-50 border border-emerald-100 rounded-lg text-xs font-medium text-emerald-800">
              Saldo Akun Tujuan:{' '}
              <strong className="font-mono-tabular font-bold">
                {formatIdr(selectedAccount.currentBalance)}
              </strong>
            </div>
          )}
        </div>

        {/* Baris 1: Administrasi Transaksi (4 Kolom) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <FormField label="Nomor Penerimaan" required>
            <TextInput
              value={generatedCode}
              readOnly
              mono
              className="bg-slate-50 font-bold text-[#0D5C7A]"
            />
          </FormField>

          <FormField label="Tanggal Penerimaan" required>
            <TextInput
              type="date"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              mono
            />
          </FormField>

          <FormField label="Unit Bisnis (Order By)" required>
            <SelectInput
              value={selectedBusinessUnitId}
              onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
            >
              {businesses.length > 0 ? (
                businesses.map((b) => (
                  <option key={b.businessId} value={b.businessId}>
                    {b.businessCode} — {b.businessName}
                  </option>
                ))
              ) : (
                <option value={businessId}>Default Business</option>
              )}
            </SelectInput>
          </FormField>

          <FormField label="No. Referensi / Bukti Transfer">
            <TextInput
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Contoh: TRF-BCA-992817"
              mono
            />
          </FormField>
        </div>

        {/* Baris 2: Aliran Dana & Pembayaran (4 Kolom) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
          <FormField label="Sumber Penerimaan" required>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg h-[38px] items-center">
              <button
                type="button"
                onClick={() => handleSourceTypeChange('INVOICE_PAYMENT')}
                className={`h-full text-xs font-semibold rounded-md transition-all flex items-center justify-center truncate cursor-pointer px-1 ${
                  sourceType === 'INVOICE_PAYMENT'
                    ? 'bg-[#0D5C7A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bayar Faktur
              </button>
              <button
                type="button"
                onClick={() => handleSourceTypeChange('OTHER_INCOME')}
                className={`h-full text-xs font-semibold rounded-md transition-all flex items-center justify-center truncate cursor-pointer px-1 ${
                  sourceType === 'OTHER_INCOME'
                    ? 'bg-white text-[#0D5C7A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Lainnya
              </button>
            </div>
          </FormField>

          <FormField label="Pembayar / Sumber Dana" required>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <TextInput
                  value={payerName}
                  onChange={(e) => {
                    setPayerName(e.target.value);
                    setPayerAutoFilled(false);
                    if (selectedPayer && e.target.value !== selectedPayer.name) {
                      setSelectedPayer(null);
                    }
                  }}
                  placeholder="Ketik atau pilih pembayar..."
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPayerSearch('');
                  setPayerPickerOpen(true);
                }}
                className="h-[38px] px-3 shrink-0 whitespace-nowrap cursor-pointer text-xs flex items-center gap-1"
                title="Pilih pembayar dari Pelanggan, Karyawan, atau Supplier"
              >
                <Search className="w-3.5 h-3.5 text-slate-500" />
                <span>Pilih</span>
              </Button>
            </div>
            {selectedPayer && (
              <div className="flex items-center gap-1.5 mt-1 text-[11px] leading-tight">
                <span className="font-semibold text-[#0D5C7A]">{selectedPayer.type}</span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-600 truncate">
                  {selectedPayer.code} · {selectedPayer.detail}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPayer(null)}
                  className="text-slate-400 hover:text-rose-600 ml-auto font-medium"
                  title="Lepas tautan kontak"
                >
                  ✕
                </button>
              </div>
            )}
          </FormField>

          <FormField label="Masuk ke Akun (Kas & Bank)" required>
            <SelectInput
              value={accountId}
              onChange={(e) => {
                const nextId = e.target.value;
                setAccountId(nextId);
                const acc = accounts.find((a) => a.id === nextId);
                if (acc) {
                  setPaymentMethod(
                    acc.accountType === 'KAS'
                      ? 'Tunai'
                      : acc.accountType === 'E_WALLET'
                      ? 'QRIS / E-Wallet'
                      : 'Transfer Bank'
                  );
                }
              }}
            >
              <option value="">-- Pilih Akun Kas & Bank --</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} — {acc.accountName}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField label="Metode Pembayaran">
            <SelectInput value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="Tunai">Tunai</option>
              <option value="QRIS / E-Wallet">QRIS / E-Wallet</option>
              <option value="Cek / Giro">Cek / Giro</option>
            </SelectInput>
          </FormField>
        </div>

        {/* Baris Kondisional: Tautan Faktur Penjualan (hanya jika Sumber = Pembayaran Faktur) */}
        {sourceType === 'INVOICE_PAYMENT' && (
          <div className="pt-2 border-t border-slate-100">
            <FormField label="Faktur Penjualan (Dapat Pilih Banyak Faktur)" required>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[240px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  {linkedInvoices.length > 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        {linkedInvoices.length === 1 ? (
                          <>
                            <span className="font-mono-tabular font-bold text-[#0D5C7A]">
                              {linkedInvoices[0].code}
                            </span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-semibold text-slate-900">
                              {linkedInvoices[0].companyName || linkedInvoices[0].clientName}
                            </span>
                            {linkedInvoices[0].eventTitle && (
                              <>
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="text-slate-500">
                                  {linkedInvoices[0].eventTitle}
                                </span>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="font-bold text-[#0D5C7A]">
                              {linkedInvoices.length} Faktur Dipilih
                            </span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-mono-tabular font-semibold text-slate-800">
                              {linkedInvoices.map((inv) => inv.code).join(', ')}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular font-semibold text-amber-700">
                          Total Sisa Tagihan: {formatIdr(totalLinkedRemaining)}
                        </span>
                        <button
                          type="button"
                          onClick={handleClearAllInvoices}
                          className="text-[11px] text-rose-600 hover:underline font-medium cursor-pointer"
                        >
                          Lepas Semua
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-400">
                      Wajib — pilih 1 atau lebih faktur penjualan (INV...) yang pembayarannya diterima
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<FileText className="w-3.5 h-3.5" />}
                  onClick={openInvoicePicker}
                >
                  {linkedInvoices.length > 0 ? 'Ubah / Tambah Faktur' : 'Pilih Banyak Faktur'}
                </Button>
              </div>
            </FormField>
          </div>
        )}
      </div>

      {/* Card 2: Rincian Item Penerimaan */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              2. Rincian Item Penerimaan
            </h2>
          </div>
          <div className="flex items-center justify-start">
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={handleAddRow}
            >
              Tambah Baris
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-3 w-12">No</th>
                {sourceType === 'INVOICE_PAYMENT' && (
                  <th className="px-3 py-3 min-w-[230px]">Faktur Penjualan</th>
                )}
                <th className="px-3 py-3 min-w-[180px]">Kategori Penerimaan</th>
                <th className="px-3 py-3 min-w-[240px]">Keterangan / Uraian</th>
                <th className="px-3 py-3 min-w-[160px] text-right">Nominal Masuk</th>
                <th className="px-3 py-3 min-w-[120px]">Upload Bukti</th>
                <th className="px-3 py-3 w-14 text-center">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((row, idx) => {
                const rowAmt = Number(row.amount) || 0;
                const rowInv = row.invoiceId ? invoiceMap.get(row.invoiceId) : undefined;
                const totalAllocatedForInv = row.invoiceId
                  ? allocationByInvId.get(row.invoiceId) || 0
                  : 0;
                const rowOverLimit = Boolean(rowInv && totalAllocatedForInv > rowInv.remaining);

                return (
                  <tr key={row.id} className="align-top hover:bg-slate-50/40">
                    <td className="px-3 py-3 font-mono-tabular text-slate-500 pt-3.5">
                      {idx + 1}
                    </td>

                    {sourceType === 'INVOICE_PAYMENT' && (
                      <td className="px-3 py-2.5">
                        <select
                          value={row.invoiceId || ''}
                          onChange={(e) => handleRowInvoiceChange(row.id, e.target.value)}
                          className={`w-full h-[36px] px-2.5 bg-white border rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A] ${
                            rowOverLimit ? 'border-rose-400' : 'border-slate-200'
                          }`}
                        >
                          <option value="">-- Pilih Faktur --</option>
                          {unpaidInvoices.map((inv) => (
                            <option key={inv.id} value={inv.id}>
                              {inv.code} — {inv.companyName || inv.clientName} (Sisa:{' '}
                              {formatIdr(inv.remaining)})
                            </option>
                          ))}
                        </select>
                        {rowInv && (
                          <div
                            className={`text-[10px] font-mono-tabular mt-0.5 ${
                              rowOverLimit ? 'text-rose-600 font-semibold' : 'text-slate-500'
                            }`}
                          >
                            {rowOverLimit
                              ? `Alokasi ${formatIdr(totalAllocatedForInv)} melebihi sisa ${formatIdr(
                                  rowInv.remaining
                                )}`
                              : `Sisa tagihan: ${formatIdr(rowInv.remaining)}`}
                          </div>
                        )}
                      </td>
                    )}

                    <td className="px-3 py-2.5">
                      <select
                        value={row.category}
                        onChange={(e) => handleUpdateRow(row.id, { category: e.target.value })}
                        className="w-full h-[36px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        {row.category && !categoryOptions.includes(row.category) && (
                          <option value={row.category}>{row.category}</option>
                        )}
                      </select>
                    </td>

                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) => handleUpdateRow(row.id, { description: e.target.value })}
                        placeholder="Contoh: Pembayaran termin 1 / setoran tunai..."
                        className="w-full h-[36px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                      />
                    </td>

                    <td className="px-3 py-2.5">
                      <input
                        type="number"
                        min={1}
                        value={row.amount}
                        onChange={(e) => handleUpdateRow(row.id, { amount: e.target.value })}
                        placeholder="0"
                        className={`w-full h-[36px] px-2.5 bg-white border rounded-lg text-xs text-right font-mono-tabular text-slate-900 focus:outline-none focus:border-[#0D5C7A] ${
                          rowOverLimit ? 'border-rose-400 text-rose-700' : 'border-slate-200'
                        }`}
                      />
                      {rowAmt > 0 && (
                        <div
                          className={`text-[10px] text-right font-mono-tabular font-semibold mt-0.5 ${
                            rowOverLimit ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {formatIdr(rowAmt)}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-2.5">
                      <label
                        className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 h-[36px] bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 text-[#0D5C7A] rounded-lg text-[11px] font-medium transition-colors w-full justify-center truncate"
                        title={row.attachmentName || 'Upload Bukti Transfer / Kwitansi'}
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {row.attachmentName ? 'Terlampir' : 'Upload'}
                        </span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => handleFileUpload(row.id, e)}
                        />
                      </label>
                      {row.attachmentName && (
                        <span
                          className="text-[9px] text-slate-500 block truncate mt-0.5"
                          title={row.attachmentName}
                        >
                          {row.attachmentName}
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-center pt-3">
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.id)}
                        disabled={items.length <= 1}
                        className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                        title="Hapus Baris"
                        aria-label="Hapus Baris"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer Grand Total */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500 font-mono-tabular space-y-0.5">
            <span>Total {items.length} Baris Item Rincian Penerimaan</span>
            {linkedInvoices.length > 0 && !exceedsInvoiceRemaining && grandTotal > 0 && (
              <span className="block text-[11px] text-slate-600">
                {linkedInvoices.length} Faktur Terpilih · Sisa Tagihan Setelah Pembayaran:{' '}
                <strong className="text-[#0D5C7A]">
                  {formatIdr(totalRemainingAfterPayment)}
                </strong>
              </span>
            )}
          </div>

          <div className="text-right space-y-0.5">
            <span className="text-[11px] text-slate-500 block font-mono-tabular">
              Grand Total Penerimaan
            </span>
            <p
              className={`text-lg font-bold font-mono-tabular ${
                exceedsInvoiceRemaining ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {formatIdr(grandTotal)}
            </p>
            {overLimitInvoices.length > 0 && (
              <span className="text-[11px] font-semibold text-rose-600 block">
                Melebihi sisa tagihan faktur {overLimitInvoices[0].invoice.code} (
                {formatIdr(overLimitInvoices[0].invoice.remaining)})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card 3: Catatan & Simpan */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
        <FormField label="Catatan Transaksi (Opsional)">
          <TextareaInput
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Keterangan tambahan mengenai transaksi penerimaan dana ini..."
          />
        </FormField>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={exceedsInvoiceRemaining || grandTotal <= 0}
          >
            Simpan Penerimaan
          </Button>
        </div>
      </div>

      {/* Modal Pilih Banyak Faktur Penjualan */}
      <Modal
        open={invoicePickerOpen}
        onClose={() => setInvoicePickerOpen(false)}
        title="Pilih Faktur Penjualan"
        subtitle="Centang satu atau banyak faktur dengan sisa tagihan yang dibayarkan sekaligus."
        maxWidth="max-w-3xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="text-xs text-slate-600 font-mono-tabular">
              <strong className="text-[#0D5C7A]">{draftInvoiceIds.length}</strong> faktur dipilih
              {draftInvoiceIds.length > 0 && (
                <span>
                  {' '}
                  · Total Sisa:{' '}
                  <strong className="text-amber-700">
                    {formatIdr(draftSelectedTotalRemaining)}
                  </strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setInvoicePickerOpen(false)}>
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleApplySelectedInvoices}
                disabled={draftInvoiceIds.length === 0}
              >
                Terapkan ({draftInvoiceIds.length} Faktur)
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder="Cari No. Faktur (INV...), No. Reserve, pelanggan, atau event..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
              autoFocus
            />
          </div>

          {filteredInvoices.length > 0 && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>Menampilkan {filteredInvoices.length} faktur belum lunas</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const filteredIds = filteredInvoices.map((i) => i.id);
                    setDraftInvoiceIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
                  }}
                  className="font-semibold text-[#0D5C7A] hover:underline cursor-pointer"
                >
                  Pilih Semua
                </button>
                {draftInvoiceIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftInvoiceIds([])}
                    className="font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Bersihkan Pilihan
                  </button>
                )}
              </div>
            </div>
          )}

          {filteredInvoices.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Tidak ada faktur dengan sisa tagihan yang tersedia.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[360px] overflow-y-auto">
              {filteredInvoices.map((inv) => {
                const checked = draftInvoiceIds.includes(inv.id);
                return (
                  <label
                    key={inv.id}
                    className={`w-full text-left p-3.5 transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                      checked ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDraftInvoice(inv.id)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0D5C7A] focus:ring-[#0D5C7A] cursor-pointer shrink-0"
                      />
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-[#0D5C7A]">
                            {inv.code}
                          </span>
                          <span className="text-xs font-semibold text-slate-900">
                            {inv.companyName || inv.clientName}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {inv.eventTitle || `Ref Reserve: ${inv.orderCode || '-'}`} · Tgl:{' '}
                          <span className="font-mono-tabular">{inv.invoiceDate}</span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono-tabular text-xs font-bold text-amber-700 block">
                        Sisa: {formatIdr(inv.remaining)}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        Total: {formatIdr(inv.amount)}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Pilih Pembayar / Sumber Dana (Pelanggan, Karyawan, Supplier) */}
      <Modal
        open={payerPickerOpen}
        onClose={() => setPayerPickerOpen(false)}
        title="Pilih Pembayar / Sumber Dana"
        subtitle="Ambil data pihak pengirim dana dari database Pelanggan, Karyawan, atau Supplier."
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-slate-500">
              Menampilkan {filteredPayers.length} kontak
            </span>
            <Button type="button" variant="outline" onClick={() => setPayerPickerOpen(false)}>
              Tutup
            </Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={payerSearch}
              onChange={(e) => setPayerSearch(e.target.value)}
              placeholder="Cari nama, kode/NIK, perusahaan, atau kontak..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
              autoFocus
            />
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold overflow-x-auto">
            <button
              type="button"
              onClick={() => setPayerCategory('ALL')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 cursor-pointer ${
                payerCategory === 'ALL'
                  ? 'bg-white text-[#0D5C7A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({payerCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setPayerCategory('PELANGGAN')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 cursor-pointer ${
                payerCategory === 'PELANGGAN'
                  ? 'bg-white text-[#0D5C7A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pelanggan ({payerCounts.pelanggan})
            </button>
            <button
              type="button"
              onClick={() => setPayerCategory('KARYAWAN')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 cursor-pointer ${
                payerCategory === 'KARYAWAN'
                  ? 'bg-white text-[#0D5C7A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Karyawan ({payerCounts.karyawan})
            </button>
            <button
              type="button"
              onClick={() => setPayerCategory('SUPPLIER')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 cursor-pointer ${
                payerCategory === 'SUPPLIER'
                  ? 'bg-white text-[#0D5C7A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Supplier ({payerCounts.supplier})
            </button>
          </div>

          {filteredPayers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl space-y-3">
              <p>Tidak menemukan kontak yang cocok dengan &quot;{payerSearch}&quot;.</p>
              {payerSearch.trim() && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPayerName(payerSearch.trim());
                    setSelectedPayer(null);
                    setPayerPickerOpen(false);
                  }}
                >
                  Gunakan &quot;{payerSearch.trim()}&quot; sebagai Pembayar
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[350px] overflow-y-auto">
              {filteredPayers.map((p) => {
                const isSelected =
                  selectedPayer?.id === p.id ||
                  payerName.trim().toLowerCase() === p.name.toLowerCase();
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPayerName(p.name);
                      setSelectedPayer(p);
                      setPayerPickerOpen(false);
                    }}
                    className={`w-full text-left p-3.5 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-[#0D5C7A] uppercase">
                          {p.type}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                          {p.code}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {p.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{p.detail}</span>
                        {p.secondaryInfo && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-600">{p.secondaryInfo}</span>
                          </>
                        )}
                        {p.phone && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono-tabular text-slate-500">{p.phone}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'bg-[#0D5C7A] text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isSelected ? 'Terpilih' : 'Pilih'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </form>
  );
}
