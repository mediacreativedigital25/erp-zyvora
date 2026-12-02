import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calendar, FileText, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextareaInput,
  TextInput,
} from '../../ui';
import type { CashBankAccountRecord } from './CashBankPanel';
import type { ExpenseSourceType, PayableBillOption } from './ExpensePanel';
import type { CashCategoryRecord } from './MasterKasPanel';

interface ScheduleLookupOption {
  id: string;
  code: string;
  eventTitle: string;
  clientName: string;
  companyName?: string;
  eventStartDate: string;
  status: string;
}

export interface VehicleRecord {
  id: string;
  policeNumber: string;
  vehicleName: string;
  driverName?: string;
  status: string;
}

export type PayeeCategoryFilter = 'ALL' | 'SUPPLIER' | 'KARYAWAN' | 'PELANGGAN';

export interface PayeeOption {
  id: string;
  type: 'SUPPLIER' | 'KARYAWAN' | 'PELANGGAN';
  code: string;
  name: string;
  detail: string;
  secondaryInfo?: string;
  phone?: string;
}

const DEFAULT_SUPPLIERS: PayeeOption[] = [
  { id: 'sup-01', type: 'SUPPLIER', code: 'SUP-001', name: 'CV Sound & Lighting Pro', detail: 'Audio Visual & Lighting', secondaryInfo: 'PIC: Hendra Wijaya', phone: '0811223344' },
  { id: 'sup-02', type: 'SUPPLIER', code: 'SUP-002', name: 'Floral Garden Florist', detail: 'Dekorasi & Florist', secondaryInfo: 'PIC: Maya Indriana', phone: '0812998877' },
  { id: 'sup-03', type: 'SUPPLIER', code: 'SUP-003', name: 'Catering Rasa Nusantara', detail: 'Konsumsi & F&B', secondaryInfo: 'PIC: Chef Junaedi', phone: '081566778899' },
  { id: 'sup-04', type: 'SUPPLIER', code: 'SUP-004', name: 'PT Sumber Berkah Tenda', detail: 'Tenda & Rigging Panggung', secondaryInfo: 'PIC: H. Ridwan', phone: '081377889900' },
  { id: 'sup-05', type: 'SUPPLIER', code: 'SUP-005', name: 'Prima Printing & Digital', detail: 'Percetakan & Backdrop', secondaryInfo: 'PIC: Andre Kurniawan', phone: '081822334455' },
  { id: 'sup-06', type: 'SUPPLIER', code: 'SUP-006', name: 'Studio Foto Cahaya Abadi', detail: 'Foto & Video Dokumentasi', secondaryInfo: 'PIC: Dimas Setiawan', phone: '081933445566' },
  { id: 'sup-07', type: 'SUPPLIER', code: 'SUP-007', name: 'SPBU Pertamina 31.12902', detail: 'Bahan Bakar & Pelumas', secondaryInfo: 'Petugas SPBU', phone: '021-5250011' },
];

const DEFAULT_EMPLOYEES: PayeeOption[] = [
  { id: 'emp-01', type: 'KARYAWAN', code: '20261128001', name: 'Siti Rahmawati, S.E.', detail: 'Finance Manager · Keuangan & Akuntansi', secondaryInfo: 'Status: Tetap', phone: '+62 812-3456-7890' },
  { id: 'emp-02', type: 'KARYAWAN', code: '20261128002', name: 'Budi Santoso', detail: 'Operations Supervisor · Operasional & Dekorasi', secondaryInfo: 'Status: Tetap', phone: '+62 813-9876-5432' },
  { id: 'emp-03', type: 'KARYAWAN', code: '20261128003', name: 'Iklas Padli', detail: 'Project Coordinator · Project Management', secondaryInfo: 'Status: Tetap', phone: '+62 812-1122-3344' },
  { id: 'emp-04', type: 'KARYAWAN', code: '20261128004', name: 'Sarah Azzahra', detail: 'Senior Wedding Consultant · Sales & Marketing', secondaryInfo: 'Status: Tetap', phone: '+62 815-5566-7788' },
  { id: 'emp-05', type: 'KARYAWAN', code: '20261128005', name: 'Hendra Setiawan', detail: 'Driver Armada · Logistik Lapangan', secondaryInfo: 'Status: Kontrak', phone: '+62 817-9988-1122' },
];

const DEFAULT_CUSTOMERS: PayeeOption[] = [
  { id: 'cust-01', type: 'PELANGGAN', code: '1A007', name: 'Dr. Aris Nugraha', detail: 'RS Sentosa Medica', secondaryInfo: 'Klien VIP Enterprise', phone: '081234567890' },
  { id: 'cust-02', type: 'PELANGGAN', code: '2B015', name: 'PT Global Kreasi Mandiri', detail: 'Corporate Event & Entertainment', secondaryInfo: 'PIC: Siti Rahmawati, S.E.', phone: '081898765432' },
  { id: 'cust-03', type: 'PELANGGAN', code: '3C102', name: 'CV Berkah Jaya', detail: 'General Corporate', secondaryInfo: 'PIC: Budi Santoso', phone: '081322334455' },
  { id: 'cust-04', type: 'PELANGGAN', code: '4D205', name: 'Keluarga Wirawan', detail: 'Wedding Reception Client', secondaryInfo: 'Grand Ballroom Event', phone: '081777889900' },
];

interface DraftExpenseItem {
  id: string;
  payableId?: string;
  payableCode?: string;
  billId?: string;
  billCode?: string;
  category: string;
  licensePlate: string;   // No Polisi (aktif jika POS Kendaraan)
  km: string;             // KM
  liters: string;         // L
  purchaseDate: string;   // Tanggal Pembelian
  quantity: string;
  unit: string;
  unitPrice: string;      // Nominal
  description: string;    // Keterangan
  attachmentName: string; // Upload
}

interface ExpenseCreatePageProps {
  tenantId: string;
  businessId: string;
  accounts: CashBankAccountRecord[];
  schedules: ScheduleLookupOption[];
  payableBills: PayableBillOption[];
  mode?: 'ALL' | 'BILL_PAYMENT' | 'OPERATIONAL';
  onCancel: () => void;
  onCreated: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}

const OPERATIONAL_CATEGORIES = [
  'Operasional Kantor',
  'Listrik, Air & Internet',
  'BBM',
  'Tol & Parkir Operasional',
  'Perawatan & Servis Kendaraan',
  'Gaji & Fee Tim',
  'Konsumsi & Perlengkapan',
  'Sewa & Pemeliharaan',
  'Pajak & Administrasi Bank',
  'Lainnya',
];

const VENDOR_EVENT_CATEGORIES = [
  'Biaya Vendor & Dekorasi',
  'Sewa Peralatan & Sound System',
  'Katering & Konsumsi Event',
  'Dokumentasi & Talent',
  'Logistik & Pengiriman Event',
  'Lainnya',
];

const BILL_PAYMENT_CATEGORIES = [
  'Pelunasan Tagihan Supplier',
  'Pembayaran Uang Muka (DP)',
  'Pelunasan Sisa Tagihan',
  'Termin / Angsuran Tagihan',
  'Lainnya',
];

const formatIdr = (value: number) =>
  `Rp ${Number(value || 0).toLocaleString('id-ID')}`;

const createEmptyRow = (defaultCategory: string, unit = 'Unit'): DraftExpenseItem => ({
  id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  category: defaultCategory,
  licensePlate: '',
  km: '',
  liters: '',
  purchaseDate: new Date().toISOString().slice(0, 10),
  quantity: '1',
  unit,
  unitPrice: '',
  description: '',
  attachmentName: '',
});

export function ExpenseCreatePage({
  tenantId,
  businessId,
  accounts,
  schedules,
  payableBills,
  mode = 'ALL',
  onCancel,
  onCreated,
  onError,
}: ExpenseCreatePageProps) {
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

  const [generatedCode, setGeneratedCode] = useState('EXP20261100001');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sourceType, setSourceType] = useState<ExpenseSourceType>(
    mode === 'BILL_PAYMENT' ? 'BILL_PAYMENT' : 'OPERATIONAL'
  );
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [payeeAutoFilled, setPayeeAutoFilled] = useState(false);
  const [accountId, setAccountId] = useState(defaultAcc?.id || '');
  const [paymentMethod, setPaymentMethod] = useState(
    defaultAcc?.accountType === 'KAS' ? 'Tunai' : 'Transfer Bank'
  );
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');

  const [masterCategories, setMasterCategories] = useState<CashCategoryRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState(businessId);
  const [items, setItems] = useState<DraftExpenseItem[]>(() => [
    mode === 'BILL_PAYMENT'
      ? createEmptyRow('Pelunasan Tagihan Supplier', 'Tagihan')
      : createEmptyRow('BBM'),
  ]);

  // Payee contacts state (Pelanggan, Supplier, Karyawan)
  const [payees, setPayees] = useState<PayeeOption[]>(() => [
    ...DEFAULT_SUPPLIERS,
    ...DEFAULT_EMPLOYEES,
    ...DEFAULT_CUSTOMERS,
  ]);
  const [selectedPayee, setSelectedPayee] = useState<PayeeOption | null>(null);
  const [payeePickerOpen, setPayeePickerOpen] = useState(false);
  const [payeeSearch, setPayeeSearch] = useState('');
  const [payeeCategory, setPayeeCategory] = useState<PayeeCategoryFilter>(
    mode === 'BILL_PAYMENT' ? 'SUPPLIER' : 'ALL'
  );

  // Multi-Bill Picker Modal (BILL_PAYMENT)
  const [billPickerOpen, setBillPickerOpen] = useState(false);
  const [billSearch, setBillSearch] = useState('');
  const [draftPayableIds, setDraftPayableIds] = useState<string[]>([]);

  // Modal Popups
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);
  const [scheduleSearch, setScheduleSearch] = useState('');

  const [nopolModalRowId, setNopolModalRowId] = useState<string | null>(null);
  const [nopolSearch, setNopolSearch] = useState('');

  const [kmLModalRowId, setKmLModalRowId] = useState<string | null>(null);
  const [tempKm, setTempKm] = useState('');
  const [tempLiters, setTempLiters] = useState('');
  const [tempPurchaseDate, setTempPurchaseDate] = useState('');

  const [saving, setSaving] = useState(false);

  // Fetch Master Categories, Vehicles, Businesses, Suppliers, Employees, and Customers
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [catRes, vehRes, bizRes, supRes, empRes, custRes] = await Promise.all([
          fetch(
            `/api/finance/categories?tenantId=${encodeURIComponent(
              tenantId
            )}&businessId=${encodeURIComponent(businessId)}&status=ACTIVE`,
            { headers: scopeHeaders }
          ),
          fetch(
            `/api/finance/vehicles?tenantId=${encodeURIComponent(
              tenantId
            )}&businessId=${encodeURIComponent(businessId)}`,
            { headers: scopeHeaders }
          ),
          fetch(`/api/organization-structure/businesses`, {
            headers: scopeHeaders,
          }),
          fetch(
            `/api/finance/suppliers?tenantId=${encodeURIComponent(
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
            `/api/customers?tenantId=${encodeURIComponent(
              tenantId
            )}&businessId=${encodeURIComponent(businessId)}`,
            { headers: scopeHeaders }
          ),
        ]);

        if (catRes.ok && active) {
          const json = await catRes.json();
          if (Array.isArray(json.categories) && json.categories.length > 0) {
            setMasterCategories(json.categories);
          }
        }

        if (vehRes.ok && active) {
          const json = await vehRes.json();
          if (Array.isArray(json.vehicles)) {
            setVehicles(json.vehicles);
          }
        }

        if (bizRes.ok && active) {
          const json = await bizRes.json();
          if (json?.data?.businesses && Array.isArray(json.data.businesses)) {
            setBusinesses(json.data.businesses);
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

        let loadedEmployees = DEFAULT_EMPLOYEES;
        if (empRes.ok) {
          const json = await empRes.json().catch(() => ({}));
          if (Array.isArray(json?.employees) && json.employees.length > 0) {
            loadedEmployees = json.employees.map((e: any) => ({
              id: `emp-${e.id}`,
              type: 'KARYAWAN' as const,
              code: e.nik || e.salesCode || 'NIK',
              name: e.fullName,
              detail: [e.position, e.department].filter(Boolean).join(' · ') || 'Karyawan Internal',
              secondaryInfo: e.employmentStatus ? `Status: ${e.employmentStatus}` : undefined,
              phone: e.phone,
            }));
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
              detail: [c.customerType, c.companyWorkplace || c.companyName].filter(Boolean).join(' · ') || 'Pelanggan',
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

        if (active) {
          setPayees([...loadedSuppliers, ...loadedEmployees, ...loadedCustomers]);
        }
      } catch {
        // fallback to defaults already initialized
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
          `/api/finance/expenses/number/generate?expenseDate=${encodeURIComponent(
            expenseDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedCode(String(json.code));
        }
      } catch {
        // ignore fallback
      }
    })();
    return () => {
      active = false;
    };
  }, [expenseDate, tenantId, businessId, scopeHeaders]);

  // Group master categories by Pos Induk (groupName)
  const groupedCategories = useMemo(() => {
    const map = new Map<string, CashCategoryRecord[]>();
    const activeList =
      masterCategories.length > 0
        ? masterCategories.filter((c) => {
            if (sourceType === 'VENDOR_EVENT') {
              return c.sourceType === 'VENDOR_EVENT' || c.sourceType === 'GENERAL';
            }
            return c.sourceType === 'OPERATIONAL' || c.sourceType === 'GENERAL';
          })
        : [];

    const listToGroup = activeList.length > 0 ? activeList : masterCategories;
    listToGroup.forEach((c) => {
      const grp = c.groupName || 'Lainnya';
      if (!map.has(grp)) map.set(grp, []);
      map.get(grp)!.push(c);
    });

    return Array.from(map.entries());
  }, [masterCategories, sourceType]);

  const categoryGroupMap = useMemo(() => {
    const map = new Map<string, string>();
    masterCategories.forEach((c) => {
      map.set(c.name, c.groupName);
    });
    map.set('BBM', 'Kendaraan');
    map.set('Tol & Parkir Operasional', 'Kendaraan');
    map.set('Perawatan & Servis Kendaraan', 'Kendaraan');
    map.set('Operasional Kantor', 'Operasional');
    map.set('Listrik, Air & Internet', 'Operasional');
    map.set('Konsumsi & Perlengkapan', 'Operasional');
    map.set('Biaya Vendor & Dekorasi', 'Vendor & Event');
    map.set('Sewa Peralatan & Sound System', 'Vendor & Event');
    return map;
  }, [masterCategories]);

  const categoryOptions =
    sourceType === 'BILL_PAYMENT'
      ? BILL_PAYMENT_CATEGORIES
      : sourceType === 'VENDOR_EVENT'
      ? VENDOR_EVENT_CATEGORIES
      : OPERATIONAL_CATEGORIES;

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  const openPayableBills = useMemo(
    () => payableBills.filter((b) => b.remainingAmount > 0 && b.status !== 'VOID'),
    [payableBills]
  );

  const payableBillMap = useMemo(() => {
    const map = new Map<string, PayableBillOption>();
    for (const b of payableBills) {
      map.set(b.payableId, b);
    }
    return map;
  }, [payableBills]);

  const linkedBills = useMemo(() => {
    if (sourceType !== 'BILL_PAYMENT') return [];
    const seen = new Set<string>();
    const list: PayableBillOption[] = [];
    for (const row of items) {
      if (!row.payableId || seen.has(row.payableId)) continue;
      const bill = payableBillMap.get(row.payableId);
      if (bill) {
        seen.add(row.payableId);
        list.push(bill);
      }
    }
    return list;
  }, [sourceType, items, payableBillMap]);

  const allocationByPayableId = useMemo(() => {
    const map = new Map<string, number>();
    if (sourceType !== 'BILL_PAYMENT') return map;
    for (const row of items) {
      if (!row.payableId) continue;
      const qty = Number(row.quantity) || 1;
      const price = Number(row.unitPrice);
      if (Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price > 0) {
        map.set(row.payableId, (map.get(row.payableId) || 0) + Math.round(qty * price));
      }
    }
    return map;
  }, [sourceType, items]);

  const overLimitBills = useMemo(() => {
    if (sourceType !== 'BILL_PAYMENT') return [];
    const violations: Array<{ bill: PayableBillOption; allocated: number }> = [];
    for (const bill of linkedBills) {
      const allocated = allocationByPayableId.get(bill.payableId) || 0;
      if (allocated > bill.remainingAmount) {
        violations.push({ bill, allocated });
      }
    }
    return violations;
  }, [sourceType, linkedBills, allocationByPayableId]);

  const totalLinkedRemaining = useMemo(
    () => linkedBills.reduce((sum, bill) => sum + bill.remainingAmount, 0),
    [linkedBills]
  );

  const totalRemainingAfterPayment = useMemo(
    () =>
      linkedBills.reduce((sum, bill) => {
        const allocated = allocationByPayableId.get(bill.payableId) || 0;
        return sum + Math.max(0, bill.remainingAmount - allocated);
      }, 0),
    [linkedBills, allocationByPayableId]
  );

  const filteredBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    return openPayableBills.filter((b) => {
      if (!q) return true;
      return (
        b.payableCode.toLowerCase().includes(q) ||
        (b.billCode || '').toLowerCase().includes(q) ||
        (b.purchaseOrderCode || '').toLowerCase().includes(q) ||
        (b.goodsReceiptCode || '').toLowerCase().includes(q) ||
        b.vendorName.toLowerCase().includes(q) ||
        (b.vendorInvoiceNumber || '').toLowerCase().includes(q) ||
        (b.description || '').toLowerCase().includes(q)
      );
    });
  }, [openPayableBills, billSearch]);

  const draftSelectedTotalRemaining = useMemo(
    () =>
      draftPayableIds.reduce((sum, pId) => {
        const bill = payableBillMap.get(pId);
        return sum + (bill ? bill.remainingAmount : 0);
      }, 0),
    [draftPayableIds, payableBillMap]
  );

  const selectedSchedule = useMemo(
    () => schedules.find((s) => s.id === selectedScheduleId) || null,
    [schedules, selectedScheduleId]
  );

  const filteredSchedules = useMemo(() => {
    const q = scheduleSearch.trim().toLowerCase();
    return schedules.filter((s) => {
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        (s.eventTitle || '').toLowerCase().includes(q) ||
        (s.companyName || s.clientName || '').toLowerCase().includes(q)
      );
    });
  }, [schedules, scheduleSearch]);

  const filteredVehicles = useMemo(() => {
    const q = nopolSearch.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (!q) return true;
      return (
        v.policeNumber.toLowerCase().includes(q) ||
        v.vehicleName.toLowerCase().includes(q) ||
        (v.driverName || '').toLowerCase().includes(q)
      );
    });
  }, [vehicles, nopolSearch]);

  const filteredPayees = useMemo(() => {
    const q = payeeSearch.trim().toLowerCase();
    return payees.filter((p) => {
      if (payeeCategory !== 'ALL' && p.type !== payeeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.detail.toLowerCase().includes(q) ||
        (p.secondaryInfo && p.secondaryInfo.toLowerCase().includes(q)) ||
        (p.phone && p.phone.toLowerCase().includes(q))
      );
    });
  }, [payees, payeeCategory, payeeSearch]);

  const payeeCounts = useMemo(() => {
    return {
      all: payees.length,
      supplier: payees.filter((p) => p.type === 'SUPPLIER').length,
      karyawan: payees.filter((p) => p.type === 'KARYAWAN').length,
      pelanggan: payees.filter((p) => p.type === 'PELANGGAN').length,
    };
  }, [payees]);

  const rowSubtotals = useMemo(
    () =>
      items.map((item) => {
        const qty = sourceType === 'BILL_PAYMENT' ? 1 : Number(item.quantity);
        const price = Number(item.unitPrice);
        if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
          return 0;
        }
        return Math.round(qty * price);
      }),
    [items, sourceType]
  );

  const grandTotal = useMemo(
    () => rowSubtotals.reduce((sum, val) => sum + val, 0),
    [rowSubtotals]
  );

  const exceedsBalance = Boolean(selectedAccount && grandTotal > selectedAccount.currentBalance);
  const exceedsBillRemaining = overLimitBills.length > 0;

  function syncPayeeFromBills(selectedList: PayableBillOption[]) {
    if (selectedList.length === 0) {
      if (payeeAutoFilled) {
        setPayeeName('');
        setPayeeAutoFilled(false);
      }
      return;
    }
    if (!payeeName.trim() || payeeAutoFilled) {
      const uniqueNames = Array.from(
        new Set(selectedList.map((b) => (b.vendorName || '').trim()).filter(Boolean))
      );
      if (uniqueNames.length > 0) {
        setPayeeName(uniqueNames.join(', ').slice(0, 140));
        setPayeeAutoFilled(true);
        setSelectedPayee(null);
      }
    }
  }

  function handleSourceTypeChange(nextType: ExpenseSourceType) {
    setSourceType(nextType);
    setSelectedScheduleId('');

    if (nextType === 'BILL_PAYMENT') {
      setPayeeCategory('SUPPLIER');
      setItems((prev) =>
        prev.map((row) => ({
          ...row,
          quantity: '1',
          unit: 'Tagihan',
          category: BILL_PAYMENT_CATEGORIES.includes(row.category)
            ? row.category
            : 'Pelunasan Tagihan Supplier',
        }))
      );
      return;
    }

    setPayeeCategory('ALL');
    if (payeeAutoFilled) {
      setPayeeName('');
      setPayeeAutoFilled(false);
    }

    const matchingMaster = masterCategories.filter((c) =>
      nextType === 'VENDOR_EVENT'
        ? c.sourceType === 'VENDOR_EVENT' || c.sourceType === 'GENERAL'
        : c.sourceType === 'OPERATIONAL' || c.sourceType === 'GENERAL'
    );
    const defaultCat =
      matchingMaster[0]?.name ||
      (nextType === 'VENDOR_EVENT' ? 'Biaya Vendor & Dekorasi' : 'BBM');
    setItems((prev) =>
      prev.map((row) => ({
        ...row,
        payableId: undefined,
        payableCode: undefined,
        billId: undefined,
        billCode: undefined,
        unit: row.unit === 'Tagihan' ? 'Unit' : row.unit,
        category: matchingMaster.some((c) => c.name === row.category) ? row.category : defaultCat,
      }))
    );
  }

  function openBillPicker() {
    const activeIds = Array.from(
      new Set(items.map((r) => r.payableId).filter((id): id is string => Boolean(id)))
    );
    setDraftPayableIds(activeIds);
    setBillSearch('');
    setBillPickerOpen(true);
  }

  function toggleDraftBill(payableId: string) {
    setDraftPayableIds((prev) =>
      prev.includes(payableId) ? prev.filter((id) => id !== payableId) : [...prev, payableId]
    );
  }

  function handleApplySelectedBills() {
    if (draftPayableIds.length === 0) {
      handleClearAllBills();
      setBillPickerOpen(false);
      return;
    }

    const selectedSet = new Set(draftPayableIds);
    const keptRows = items.filter((row) => row.payableId && selectedSet.has(row.payableId));
    const coveredIds = new Set(keptRows.map((row) => row.payableId!));

    const newRows: DraftExpenseItem[] = [];
    for (const pId of draftPayableIds) {
      if (coveredIds.has(pId)) continue;
      const bill = payableBillMap.get(pId);
      if (!bill) continue;
      const refLabel = bill.billCode ? `${bill.billCode} (${bill.payableCode})` : bill.payableCode;
      newRows.push({
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        payableId: bill.payableId,
        payableCode: bill.payableCode,
        billId: bill.billId,
        billCode: bill.billCode,
        category: bill.paidAmount > 0 ? 'Pelunasan Sisa Tagihan' : 'Pelunasan Tagihan Supplier',
        licensePlate: '',
        km: '',
        liters: '',
        purchaseDate: new Date().toISOString().slice(0, 10),
        quantity: '1',
        unit: 'Tagihan',
        unitPrice: String(bill.remainingAmount),
        description: `Pembayaran ${refLabel} — ${bill.vendorName}`,
        attachmentName: '',
      });
    }

    const nextItems = [...keptRows, ...newRows];
    setItems(
      nextItems.length > 0
        ? nextItems
        : [createEmptyRow('Pelunasan Tagihan Supplier', 'Tagihan')]
    );

    const nextLinked = draftPayableIds
      .map((id) => payableBillMap.get(id))
      .filter((b): b is PayableBillOption => Boolean(b));
    syncPayeeFromBills(nextLinked);
    setBillPickerOpen(false);
  }

  function handleClearAllBills() {
    setItems([createEmptyRow('Pelunasan Tagihan Supplier', 'Tagihan')]);
    if (payeeAutoFilled) {
      setPayeeName('');
      setPayeeAutoFilled(false);
    }
  }

  function handleRowBillChange(rowId: string, nextPayableId: string) {
    const bill = nextPayableId ? payableBillMap.get(nextPayableId) : undefined;
    const nextItems = items.map((row) => {
      if (row.id !== rowId) return row;
      if (!bill) {
        return {
          ...row,
          payableId: undefined,
          payableCode: undefined,
          billId: undefined,
          billCode: undefined,
        };
      }
      const prevBill = row.payableId ? payableBillMap.get(row.payableId) : undefined;
      const prevRef = prevBill
        ? prevBill.billCode
          ? `${prevBill.billCode} (${prevBill.payableCode})`
          : prevBill.payableCode
        : '';
      const nextRef = bill.billCode ? `${bill.billCode} (${bill.payableCode})` : bill.payableCode;
      const shouldReplaceDesc =
        !row.description.trim() ||
        (prevBill && row.description.startsWith(`Pembayaran ${prevRef}`));
      const shouldReplaceAmt =
        !row.unitPrice.trim() ||
        (prevBill && row.unitPrice === String(prevBill.remainingAmount));

      return {
        ...row,
        payableId: bill.payableId,
        payableCode: bill.payableCode,
        billId: bill.billId,
        billCode: bill.billCode,
        quantity: '1',
        unit: 'Tagihan',
        category: bill.paidAmount > 0 ? 'Pelunasan Sisa Tagihan' : 'Pelunasan Tagihan Supplier',
        description: shouldReplaceDesc
          ? `Pembayaran ${nextRef} — ${bill.vendorName}`
          : row.description,
        unitPrice: shouldReplaceAmt ? String(bill.remainingAmount) : row.unitPrice,
      };
    });
    setItems(nextItems);

    const nextLinkedIds = Array.from(
      new Set(nextItems.map((r) => r.payableId).filter((id): id is string => Boolean(id)))
    );
    const nextLinked = nextLinkedIds
      .map((id) => payableBillMap.get(id))
      .filter((item): item is PayableBillOption => Boolean(item));
    syncPayeeFromBills(nextLinked);
  }

  function handleUpdateRow(id: string, patch: Partial<DraftExpenseItem>) {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function handleAddRow() {
    if (sourceType === 'BILL_PAYMENT') {
      const lastCat = items[items.length - 1]?.category || 'Pelunasan Tagihan Supplier';
      setItems((prev) => [...prev, createEmptyRow(lastCat, 'Tagihan')]);
      return;
    }
    const firstCat =
      groupedCategories[0]?.[1]?.[0]?.name ||
      categoryOptions[0] ||
      'BBM';
    const lastCat = items[items.length - 1]?.category || firstCat;
    setItems((prev) => [...prev, createEmptyRow(lastCat)]);
  }

  function handleRemoveRow(id: string) {
    if (items.length <= 1) return;
    const nextItems = items.filter((row) => row.id !== id);
    setItems(nextItems);
    if (sourceType === 'BILL_PAYMENT') {
      const nextLinkedIds = Array.from(
        new Set(nextItems.map((r) => r.payableId).filter((pid): pid is string => Boolean(pid)))
      );
      const nextLinked = nextLinkedIds
        .map((pid) => payableBillMap.get(pid))
        .filter((item): item is PayableBillOption => Boolean(item));
      syncPayeeFromBills(nextLinked);
    }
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
      onError('Akun Kas & Bank sumber dana wajib dipilih.');
      return;
    }
    if (items.length === 0) {
      onError('Minimal 1 baris item pengeluaran harus diisi.');
      return;
    }

    if (sourceType === 'BILL_PAYMENT') {
      for (let i = 0; i < items.length; i++) {
        if (!items[i].payableId) {
          onError(`Tagihan / Utang pada baris ke-${i + 1} wajib dipilih.`);
          return;
        }
      }
    }

    if (!payeeName.trim() || payeeName.trim().length < 2) {
      onError('Nama penerima dana / vendor wajib diisi (min. 2 karakter).');
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const row = items[i];
      if (!row.description.trim()) {
        onError(`Keterangan pengeluaran baris ke-${i + 1} wajib diisi.`);
        return;
      }
      const qty = sourceType === 'BILL_PAYMENT' ? 1 : Number(row.quantity);
      const price = Number(row.unitPrice);
      if (!Number.isFinite(qty) || qty <= 0) {
        onError(`Qty baris ke-${i + 1} harus lebih besar dari 0.`);
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        onError(`Nominal / harga satuan baris ke-${i + 1} harus lebih besar dari 0.`);
        return;
      }
    }

    if (grandTotal <= 0) {
      onError('Total pengeluaran harus lebih besar dari 0.');
      return;
    }
    if (overLimitBills.length > 0) {
      const first = overLimitBills[0];
      const billLabel = first.bill.billCode || first.bill.payableCode;
      onError(
        `Alokasi pembayaran tagihan ${billLabel} (${formatIdr(
          first.allocated
        )}) melebihi sisa tagihan (${formatIdr(first.bill.remainingAmount)}).`
      );
      return;
    }
    if (selectedAccount && grandTotal > selectedAccount.currentBalance) {
      onError(
        `Total pengeluaran (${formatIdr(grandTotal)}) melebihi saldo akun ${
          selectedAccount.accountName
        } (${formatIdr(selectedAccount.currentBalance)}).`
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/finance/expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          expenseDate,
          sourceType,
          businessUnitId: selectedBusinessUnitId,
          businessUnitName:
            businesses.find((b) => b.businessId === selectedBusinessUnitId)?.businessName ||
            'Hizaki Wedding Planner',
          scheduleId: sourceType === 'VENDOR_EVENT' && selectedSchedule ? selectedSchedule.id : '',
          scheduleCode:
            sourceType === 'VENDOR_EVENT' && selectedSchedule ? selectedSchedule.code : '',
          eventTitle:
            sourceType === 'VENDOR_EVENT' && selectedSchedule ? selectedSchedule.eventTitle : '',
          payeeName: payeeName.trim(),
          accountId,
          paymentMethod,
          referenceNumber: referenceNumber.trim(),
          notes: notes.trim(),
          items: items.map((row) => {
            if (sourceType === 'BILL_PAYMENT') {
              return {
                payableId: row.payableId,
                payableCode: row.payableCode,
                billId: row.billId,
                billCode: row.billCode,
                category: row.category,
                activity: 'Pembayaran Tagihan',
                description: row.description.trim() || row.category,
                quantity: 1,
                unit: 'Tagihan',
                unitPrice: Number(row.unitPrice) || 0,
                attachmentName: row.attachmentName || undefined,
              };
            }

            const posName = categoryGroupMap.get(row.category) || 'Operasional';
            const isVehiclePos =
              posName.toLowerCase() === 'kendaraan' ||
              row.category.toLowerCase().includes('bbm') ||
              row.category.toLowerCase().includes('kendaraan');

            return {
              category: row.category,
              activity: posName, // Aktivitas sama dengan POS
              licensePlate: isVehiclePos ? row.licensePlate.trim() : '',
              km: isVehiclePos && row.km ? Number(row.km) : undefined,
              liters: isVehiclePos && row.liters ? Number(row.liters) : undefined,
              purchaseDate: isVehiclePos && row.purchaseDate ? row.purchaseDate : undefined,
              description: row.description.trim() || row.category,
              quantity: Number(row.quantity) || 1,
              unit: row.unit || 'Unit',
              unitPrice: Number(row.unitPrice) || 0,
              attachmentName: row.attachmentName || undefined,
            };
          }),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || 'Gagal menyimpan pengeluaran keuangan.');
        return;
      }

      const billLabel =
        sourceType === 'BILL_PAYMENT' && linkedBills.length > 0
          ? `${linkedBills.length} tagihan · `
          : `${items.length} item · `;

      await onCreated(
        `Pengeluaran ${data.expense?.code || generatedCode} (${billLabel}${formatIdr(
          grandTotal
        )}) berhasil dicatat.`
      );
    } catch {
      onError('Terjadi kesalahan jaringan saat menyimpan pengeluaran.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">


      {/* Card 1: Informasi Transaksi & Sumber Dana */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              1. Informasi Transaksi &amp; Sumber Dana
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tentukan rincian dokumen transaksi dan akun Kas &amp; Bank sumber dana.
            </p>
          </div>
          {selectedAccount && (
            <div className="px-2.5 py-1 bg-sky-50 border border-sky-100 rounded-lg text-xs font-medium text-[#0D5C7A]">
              Saldo Tersedia:{' '}
              <strong className="font-mono-tabular font-bold">{formatIdr(selectedAccount.currentBalance)}</strong>
            </div>
          )}
        </div>

        {/* Baris 1: Administrasi Transaksi (4 Kolom Rapi) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <FormField label="Nomor Pengeluaran" required>
            <TextInput
              value={generatedCode}
              readOnly
              mono
              className="bg-slate-50 font-bold text-[#0D5C7A]"
            />
          </FormField>

          <FormField label="Tanggal Pengeluaran" required>
            <TextInput
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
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

          <FormField label="No. Referensi / Nota">
            <TextInput
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="Contoh: NOTA-00412 / TRF-8812"
              mono
            />
          </FormField>
        </div>

        {/* Baris 2: Aliran Dana & Pembayaran */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            mode === 'ALL' ? 'lg:grid-cols-12' : 'lg:grid-cols-4'
          } gap-3.5 pt-1`}
        >
          <div className={mode === 'ALL' ? 'lg:col-span-4' : ''}>
            <FormField label="Jenis Pengeluaran" required>
              {mode === 'BILL_PAYMENT' ? (
                <div className="h-[38px] px-3 bg-[#0D5C7A] text-white rounded-lg text-xs font-semibold flex items-center justify-center shadow-xs">
                  Pembayaran Tagihan / Utang
                </div>
              ) : mode === 'OPERATIONAL' ? (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg h-[38px] items-center">
                  <button
                    type="button"
                    onClick={() => handleSourceTypeChange('OPERATIONAL')}
                    className={`h-full text-xs font-semibold rounded-md transition-all flex items-center justify-center truncate cursor-pointer px-1 ${
                      sourceType === 'OPERATIONAL'
                        ? 'bg-white text-[#0D5C7A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Operasional
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSourceTypeChange('VENDOR_EVENT')}
                    className={`h-full text-xs font-semibold rounded-md transition-all flex items-center justify-center truncate cursor-pointer px-1 ${
                      sourceType === 'VENDOR_EVENT'
                        ? 'bg-[#0D5C7A] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Vendor / Event
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg h-[38px] items-center">
                  <button
                    type="button"
                    onClick={() => handleSourceTypeChange('BILL_PAYMENT')}
                    className={`h-full text-[11px] font-semibold rounded-md transition-all flex items-center justify-center truncate cursor-pointer px-1 ${
                      sourceType === 'BILL_PAYMENT'
                        ? 'bg-[#0D5C7A] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bayar Tagihan
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSourceTypeChange('OPERATIONAL')}
                    className={`h-full text-[11px] font-semibold rounded-md transition-all flex items-center justify-center truncate cursor-pointer px-1 ${
                      sourceType === 'OPERATIONAL'
                        ? 'bg-white text-[#0D5C7A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Operasional
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSourceTypeChange('VENDOR_EVENT')}
                    className={`h-full text-[11px] font-semibold rounded-md transition-all flex items-center justify-center truncate cursor-pointer px-1 ${
                      sourceType === 'VENDOR_EVENT'
                        ? 'bg-white text-[#0D5C7A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Vendor / Event
                  </button>
                </div>
              )}
            </FormField>
          </div>

          <div className={mode === 'ALL' ? 'lg:col-span-3' : ''}>
            <FormField label="Penerima Dana / Vendor" required>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <TextInput
                    value={payeeName}
                    onChange={(e) => {
                      setPayeeName(e.target.value);
                      setPayeeAutoFilled(false);
                      if (selectedPayee && e.target.value !== selectedPayee.name) {
                        setSelectedPayee(null);
                      }
                    }}
                    placeholder="Ketik atau pilih kontak..."
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPayeeSearch('');
                    setPayeePickerOpen(true);
                  }}
                  className="h-[38px] px-3 shrink-0 whitespace-nowrap cursor-pointer text-xs flex items-center gap-1"
                  title="Pilih kontak dari database Pelanggan, Supplier, atau Karyawan"
                >
                  <Search className="w-3.5 h-3.5 text-slate-500" />
                  <span>Pilih</span>
                </Button>
              </div>
              {selectedPayee && (
                <div className="flex items-center gap-1.5 mt-1 text-[11px] leading-tight">
                  <span
                    className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold tracking-wide uppercase border ${
                      selectedPayee.type === 'SUPPLIER'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : selectedPayee.type === 'KARYAWAN'
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    {selectedPayee.type}
                  </span>
                  <span className="text-slate-600 truncate">
                    {selectedPayee.code} · {selectedPayee.detail}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPayee(null)}
                    className="text-slate-400 hover:text-rose-600 ml-auto font-medium"
                    title="Lepas tautan kontak"
                  >
                    ✕
                  </button>
                </div>
              )}
            </FormField>
          </div>

          <div className={mode === 'ALL' ? 'lg:col-span-3' : ''}>
            <FormField label="Sumber Dana (Kas & Bank)" required>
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
          </div>

          <div className={mode === 'ALL' ? 'lg:col-span-2' : ''}>
            <FormField label="Metode Pembayaran">
              <SelectInput value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="Tunai">Tunai</option>
                <option value="QRIS / E-Wallet">QRIS / E-Wallet</option>
                <option value="Cek / Giro">Cek / Giro</option>
              </SelectInput>
            </FormField>
          </div>
        </div>

        {/* Baris Kondisional: Tautan Tagihan / Utang Terbentuk (hanya jika jenis = Bayar Tagihan) */}
        {sourceType === 'BILL_PAYMENT' && (
          <div className="pt-2 border-t border-slate-100">
            <FormField label="Tagihan / Utang Terbentuk (Dapat Pilih Banyak Tagihan)" required>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[240px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  {linkedBills.length > 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        {linkedBills.length === 1 ? (
                          <>
                            <span className="font-mono-tabular font-bold text-[#0D5C7A]">
                              {linkedBills[0].billCode
                                ? `${linkedBills[0].billCode} (${linkedBills[0].payableCode})`
                                : linkedBills[0].payableCode}
                            </span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-semibold text-slate-900">
                              {linkedBills[0].vendorName}
                            </span>
                            {linkedBills[0].vendorInvoiceNumber && (
                              <>
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="text-slate-500">
                                  No. Inv: {linkedBills[0].vendorInvoiceNumber}
                                </span>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="font-bold text-[#0D5C7A]">
                              {linkedBills.length} Tagihan Dipilih
                            </span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-mono-tabular font-semibold text-slate-800">
                              {linkedBills
                                .map((b) => b.billCode || b.payableCode)
                                .join(', ')}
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
                          onClick={handleClearAllBills}
                          className="text-[11px] text-rose-600 hover:underline font-medium cursor-pointer"
                        >
                          Lepas Semua
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-400">
                      Wajib — pilih 1 atau lebih tagihan supplier / utang (BILL... / UTG...) yang akan dibayar
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<FileText className="w-3.5 h-3.5" />}
                  onClick={openBillPicker}
                >
                  {linkedBills.length > 0 ? 'Ubah / Tambah Tagihan' : 'Pilih Banyak Tagihan'}
                </Button>
              </div>
            </FormField>
          </div>
        )}

        {/* Baris Kondisional: Tautan Jadwal Event (hanya jika jenis = Vendor / Event) */}
        {sourceType === 'VENDOR_EVENT' && (
          <div className="pt-2 border-t border-slate-100">
            <FormField label="Tautkan Jadwal Event (Opsional)">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[240px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  {selectedSchedule ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono-tabular font-bold text-[#0D5C7A]">
                          {selectedSchedule.code}
                        </span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="font-semibold text-slate-900">
                          {selectedSchedule.eventTitle}
                        </span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="text-slate-500">
                          {selectedSchedule.companyName || selectedSchedule.clientName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedScheduleId('')}
                        className="text-[11px] text-rose-600 hover:underline font-medium"
                      >
                        Lepas Tautan
                      </button>
                    </div>
                  ) : (
                    <span className="text-slate-400">
                      Opsional — pilih jadwal event (BK...) jika pengeluaran ditujukan untuk event tertentu
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setScheduleSearch('');
                    setSchedulePickerOpen(true);
                  }}
                >
                  {selectedSchedule ? 'Ganti Jadwal' : 'Pilih Jadwal'}
                </Button>
              </div>
            </FormField>
          </div>
        )}
      </div>

      {/* Card 2: Daftar Rincian Item Pengeluaran */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {sourceType === 'BILL_PAYMENT'
                ? '2. Rincian Pembayaran Tagihan / Utang'
                : '2. Rincian Item Pengeluaran'}
            </h2>
          </div>
          {/* |Tambah Baris | posisi diatas tabel dan sebelah kiri */}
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
                <th className="px-3 py-3 w-10">No</th>
                {sourceType === 'BILL_PAYMENT' ? (
                  <>
                    <th className="px-3 py-3 min-w-[230px]">Tagihan / Utang</th>
                    <th className="px-3 py-3 min-w-[180px]">Kategori Pengeluaran</th>
                    <th className="px-3 py-3 min-w-[240px]">Keterangan / Uraian</th>
                    <th className="px-3 py-3 min-w-[160px] text-right">Nominal Bayar</th>
                  </>
                ) : (
                  <>
                    <th className="px-3 py-3 min-w-[160px]">Kategori</th>
                    <th className="px-3 py-3 min-w-[150px]">Aktivitas (POS)</th>
                    <th className="px-3 py-3 min-w-[130px]">No Polisi</th>
                    <th className="px-3 py-3 min-w-[130px]">KM/L</th>
                    <th className="px-3 py-3 min-w-[130px] text-right">Nominal</th>
                    <th className="px-3 py-3 min-w-[180px]">Keterangan</th>
                  </>
                )}
                <th className="px-3 py-3 min-w-[110px]">Upload</th>
                <th className="px-3 py-3 w-12 text-center">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((row, idx) => {
                const subtotal = rowSubtotals[idx] || 0;
                const posName = categoryGroupMap.get(row.category) || 'Operasional';
                const isVehiclePos =
                  posName.toLowerCase() === 'kendaraan' ||
                  row.category.toLowerCase().includes('bbm') ||
                  row.category.toLowerCase().includes('kendaraan');

                const rowBill =
                  sourceType === 'BILL_PAYMENT' && row.payableId
                    ? payableBillMap.get(row.payableId)
                    : undefined;
                const totalAllocatedForBill =
                  sourceType === 'BILL_PAYMENT' && row.payableId
                    ? allocationByPayableId.get(row.payableId) || 0
                    : 0;
                const rowOverLimit = Boolean(
                  rowBill && totalAllocatedForBill > rowBill.remainingAmount
                );

                return (
                  <tr key={row.id} className="align-top hover:bg-slate-50/40">
                    {/* No */}
                    <td className="px-3 py-3 font-mono-tabular text-slate-500 pt-3.5">
                      {idx + 1}
                    </td>

                    {sourceType === 'BILL_PAYMENT' ? (
                      <>
                        {/* Tagihan / Utang */}
                        <td className="px-3 py-2.5">
                          <select
                            value={row.payableId || ''}
                            onChange={(e) => handleRowBillChange(row.id, e.target.value)}
                            className={`w-full h-[36px] px-2.5 bg-white border rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A] ${
                              rowOverLimit ? 'border-rose-400' : 'border-slate-200'
                            }`}
                          >
                            <option value="">-- Pilih Tagihan / Utang --</option>
                            {openPayableBills.map((b) => (
                              <option key={b.payableId} value={b.payableId}>
                                {b.billCode ? `${b.billCode} (${b.payableCode})` : b.payableCode} —{' '}
                                {b.vendorName} (Sisa: {formatIdr(b.remainingAmount)})
                              </option>
                            ))}
                          </select>
                          {rowBill && (
                            <div
                              className={`text-[10px] font-mono-tabular mt-0.5 ${
                                rowOverLimit ? 'text-rose-600 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              {rowOverLimit
                                ? `Alokasi ${formatIdr(totalAllocatedForBill)} melebihi sisa ${formatIdr(
                                    rowBill.remainingAmount
                                  )}`
                                : `Sisa tagihan: ${formatIdr(rowBill.remainingAmount)}`}
                            </div>
                          )}
                        </td>

                        {/* Kategori Pengeluaran */}
                        <td className="px-3 py-2.5">
                          <select
                            value={row.category}
                            onChange={(e) => handleUpdateRow(row.id, { category: e.target.value })}
                            className="w-full h-[36px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                          >
                            {BILL_PAYMENT_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                            {row.category && !BILL_PAYMENT_CATEGORIES.includes(row.category) && (
                              <option value={row.category}>{row.category}</option>
                            )}
                          </select>
                        </td>

                        {/* Keterangan */}
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={row.description}
                            onChange={(e) =>
                              handleUpdateRow(row.id, { description: e.target.value })
                            }
                            placeholder="Contoh: Pelunasan tagihan supplier..."
                            className="w-full h-[36px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                          />
                        </td>

                        {/* Nominal Bayar */}
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={1}
                            value={row.unitPrice}
                            onChange={(e) => handleUpdateRow(row.id, { unitPrice: e.target.value })}
                            placeholder="0"
                            className={`w-full h-[36px] px-2.5 bg-white border rounded-lg text-xs text-right font-mono-tabular text-slate-900 focus:outline-none focus:border-[#0D5C7A] ${
                              rowOverLimit ? 'border-rose-400 text-rose-700' : 'border-slate-200'
                            }`}
                          />
                          {subtotal > 0 && (
                            <div
                              className={`text-[10px] text-right font-mono-tabular font-semibold mt-0.5 ${
                                rowOverLimit ? 'text-rose-600' : 'text-rose-700'
                              }`}
                            >
                              {formatIdr(subtotal)}
                            </div>
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        {/* Kategori */}
                        <td className="px-3 py-2.5">
                          <select
                            value={row.category}
                            onChange={(e) => handleUpdateRow(row.id, { category: e.target.value })}
                            className="w-full h-[36px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                          >
                            {groupedCategories.length > 0 ? (
                              groupedCategories.map(([group, cats]) => (
                                <optgroup key={group} label={`📁 Pos: ${group}`}>
                                  {cats.map((c) => (
                                    <option key={c.id} value={c.name}>
                                      {c.name}
                                    </option>
                                  ))}
                                </optgroup>
                              ))
                            ) : (
                              categoryOptions.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))
                            )}
                            {row.category &&
                              !masterCategories.some((c) => c.name === row.category) &&
                              !categoryOptions.includes(row.category) && (
                                <option value={row.category}>{row.category}</option>
                              )}
                          </select>
                        </td>

                        {/* Aktivitas (Read-Only = POS) */}
                        <td className="px-3 py-2.5">
                          <div className="w-full h-[36px] px-2.5 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700 font-semibold flex items-center select-none" title="Aktivitas otomatis mengikuti Pos (Read-Only)">
                            <span className="truncate">{posName}</span>
                          </div>
                        </td>

                        {/* No Polisi (Aktif jika POS Kendaraan) */}
                        <td className="px-3 py-2.5">
                          {isVehiclePos ? (
                            <button
                              type="button"
                              onClick={() => {
                                setNopolSearch('');
                                setNopolModalRowId(row.id);
                              }}
                              className={`w-full h-[36px] px-2.5 rounded-lg border text-xs text-left truncate flex items-center justify-between transition-colors ${
                                row.licensePlate
                                  ? 'bg-sky-50 border-sky-200 text-[#0D5C7A] font-semibold'
                                  : 'bg-white border-slate-200 text-slate-400 hover:border-[#0D5C7A]'
                              }`}
                              title="Klik untuk memilih No Polisi kendaraan"
                            >
                              <span className="truncate">{row.licensePlate || 'Pilih Nopol...'}</span>
                              <Search className="w-3 h-3 text-slate-400 shrink-0 ml-1" />
                            </button>
                          ) : (
                            <div
                              className="w-full h-[36px] px-2.5 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-400 flex items-center justify-between cursor-not-allowed select-none opacity-60"
                              title="Tidak aktif (bukan POS Kendaraan)"
                            >
                              <span className="truncate">-</span>
                            </div>
                          )}
                        </td>

                        {/* KM/L (Aktif jika POS Kendaraan) */}
                        <td className="px-3 py-2.5">
                          {isVehiclePos ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTempKm(row.km);
                                setTempLiters(row.liters);
                                setTempPurchaseDate(row.purchaseDate || new Date().toISOString().slice(0, 10));
                                setKmLModalRowId(row.id);
                              }}
                              className={`w-full h-[36px] px-2 rounded-lg border text-xs text-left truncate flex items-center justify-between transition-colors font-mono-tabular ${
                                row.km || row.liters
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                                  : 'bg-white border-slate-200 text-slate-400 hover:border-[#0D5C7A]'
                              }`}
                              title="Klik untuk input KM, L, dan Tanggal Pembelian"
                            >
                              <span className="truncate">
                                {row.km || row.liters ? `${row.km || 0} KM · ${row.liters || 0} L` : 'Input KM/L'}
                              </span>
                              <Calendar className="w-3 h-3 text-slate-400 shrink-0 ml-1" />
                            </button>
                          ) : (
                            <div
                              className="w-full h-[36px] px-2.5 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-400 flex items-center justify-between cursor-not-allowed select-none opacity-60"
                              title="Tidak aktif (bukan POS Kendaraan)"
                            >
                              <span className="truncate">-</span>
                            </div>
                          )}
                        </td>

                        {/* Nominal */}
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            min={1}
                            value={row.unitPrice}
                            onChange={(e) => handleUpdateRow(row.id, { unitPrice: e.target.value })}
                            placeholder="0"
                            className="w-full h-[36px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-right font-mono-tabular text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                          />
                          {subtotal > 0 && (
                            <div className="text-[10px] text-right text-rose-700 font-mono-tabular font-semibold mt-0.5">
                              Sub: {formatIdr(subtotal)}
                            </div>
                          )}
                        </td>

                        {/* Keterangan */}
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={row.description}
                            onChange={(e) => handleUpdateRow(row.id, { description: e.target.value })}
                            placeholder="Keterangan..."
                            className="w-full h-[36px] px-2.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                          />
                        </td>
                      </>
                    )}

                    {/* Upload */}
                    <td className="px-3 py-2.5">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 h-[36px] bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 text-[#0D5C7A] rounded-lg text-[11px] font-medium transition-colors w-full justify-center truncate" title={row.attachmentName || 'Upload Nota/Dokumen'}>
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{row.attachmentName ? 'Terlampir' : 'Upload'}</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => handleFileUpload(row.id, e)}
                        />
                      </label>
                      {row.attachmentName && (
                        <span className="text-[9px] text-slate-500 block truncate mt-0.5" title={row.attachmentName}>
                          {row.attachmentName}
                        </span>
                      )}
                    </td>

                    {/* Hapus */}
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
            <span>Total {items.length} Baris Item Rincian Pengeluaran</span>
            {linkedBills.length > 0 && !exceedsBillRemaining && grandTotal > 0 && (
              <span className="block text-[11px] text-slate-600">
                {linkedBills.length} Tagihan Terpilih · Sisa Tagihan Setelah Pembayaran:{' '}
                <strong className="text-[#0D5C7A]">
                  {formatIdr(totalRemainingAfterPayment)}
                </strong>
              </span>
            )}
          </div>

          <div className="text-right space-y-0.5">
            <span className="text-[11px] text-slate-500 block font-mono-tabular">
              Grand Total Pengeluaran
            </span>
            <p
              className={`text-lg font-bold font-mono-tabular ${
                exceedsBalance || exceedsBillRemaining ? 'text-rose-600' : 'text-rose-700'
              }`}
            >
              {formatIdr(grandTotal)}
            </p>
            {exceedsBalance && selectedAccount && (
              <span className="text-[11px] font-semibold text-rose-600 block">
                Melebihi saldo akun {selectedAccount.accountName} (
                {formatIdr(selectedAccount.currentBalance)})
              </span>
            )}
            {overLimitBills.length > 0 && (
              <span className="text-[11px] font-semibold text-rose-600 block">
                Melebihi sisa tagihan {overLimitBills[0].bill.billCode || overLimitBills[0].bill.payableCode} (
                {formatIdr(overLimitBills[0].bill.remainingAmount)})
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
            placeholder="Keterangan tambahan mengenai transaksi pengeluaran ini..."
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
            disabled={exceedsBalance || exceedsBillRemaining || grandTotal <= 0}
          >
            {mode === 'BILL_PAYMENT' ? 'Simpan Pembayaran Hutang' : 'Simpan Pengeluaran'}
          </Button>
        </div>
      </div>

      {/* POPUP 1: Pilih No Polisi (Nopol) */}
      <Modal
        open={Boolean(nopolModalRowId)}
        onClose={() => setNopolModalRowId(null)}
        title="Pilih Nomor Polisi Kendaraan (POS Kendaraan)"
        subtitle="Pilih armada yang terdaftar atau masukkan nomor polisi kendaraan terkait."
        maxWidth="max-w-lg"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (nopolModalRowId) {
                  handleUpdateRow(nopolModalRowId, { licensePlate: '' });
                }
                setNopolModalRowId(null);
              }}
            >
              Kosongkan Nopol
            </Button>
            <Button type="button" variant="outline" onClick={() => setNopolModalRowId(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={nopolSearch}
              onChange={(e) => setNopolSearch(e.target.value)}
              placeholder="Cari nomor polisi, nama kendaraan, atau supir..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[300px] overflow-y-auto">
            {filteredVehicles.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Tidak ada data kendaraan ditemukan.
              </div>
            ) : (
              filteredVehicles.map((veh) => (
                <button
                  key={veh.id}
                  type="button"
                  onClick={() => {
                    if (nopolModalRowId) {
                      handleUpdateRow(nopolModalRowId, { licensePlate: veh.policeNumber });
                    }
                    setNopolModalRowId(null);
                  }}
                  className="w-full text-left p-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <span className="font-mono-tabular text-xs font-bold text-[#0D5C7A] block">
                      {veh.policeNumber}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {veh.vehicleName}
                    </span>
                    {veh.driverName && (
                      <span className="text-[11px] text-slate-500 block">
                        Driver: {veh.driverName}
                      </span>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {veh.status}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* POPUP 2: Input KM / L & Tanggal Pembelian */}
      <Modal
        open={Boolean(kmLModalRowId)}
        onClose={() => setKmLModalRowId(null)}
        title="Input Data KM, Liter & Tanggal Pembelian"
        subtitle="Pencatatan konsumsi BBM dan odometer kendaraan operasional."
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setKmLModalRowId(null)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                if (kmLModalRowId) {
                  handleUpdateRow(kmLModalRowId, {
                    km: tempKm,
                    liters: tempLiters,
                    purchaseDate: tempPurchaseDate,
                  });
                }
                setKmLModalRowId(null);
              }}
            >
              Simpan KM/L
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField label="Kilometer (KM / Odometer)">
            <TextInput
              type="number"
              value={tempKm}
              onChange={(e) => setTempKm(e.target.value)}
              placeholder="Contoh: 45200"
              mono
            />
          </FormField>

          <FormField label="Jumlah Liter (L)">
            <TextInput
              type="number"
              step="any"
              value={tempLiters}
              onChange={(e) => setTempLiters(e.target.value)}
              placeholder="Contoh: 35.5"
              mono
            />
          </FormField>

          <FormField label="Tanggal Pembelian">
            <TextInput
              type="date"
              value={tempPurchaseDate}
              onChange={(e) => setTempPurchaseDate(e.target.value)}
              mono
            />
          </FormField>

          {tempKm && tempLiters && Number(tempLiters) > 0 && (
            <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-xs text-[#0D5C7A] font-mono-tabular">
              Efisiensi / Konsumsi: {(Number(tempKm) / Number(tempLiters)).toFixed(1)} KM/L (Estimasi)
            </div>
          )}
        </div>
      </Modal>

      {/* Popup Pilih Jadwal Event */}
      <Modal
        open={schedulePickerOpen}
        onClose={() => setSchedulePickerOpen(false)}
        title="Pilih Jadwal Event"
        subtitle="Tautkan pengeluaran vendor/operasional lapangan dengan nomor jadwal tersimpan."
        maxWidth="max-w-2xl"
        footer={
          <Button type="button" variant="outline" onClick={() => setSchedulePickerOpen(false)}>
            Tutup
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={scheduleSearch}
              onChange={(e) => setScheduleSearch(e.target.value)}
              placeholder="Cari No. Jadwal (BK...), judul event, atau klien..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          {filteredSchedules.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Belum ada jadwal event yang tersedia.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
              {filteredSchedules.map((sch) => (
                <button
                  key={sch.id}
                  type="button"
                  onClick={() => {
                    setSelectedScheduleId(sch.id);
                    setSchedulePickerOpen(false);
                  }}
                  className="w-full text-left p-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-[#0D5C7A]">
                        {sch.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">
                        {sch.eventTitle}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Klien: {sch.companyName || sch.clientName} · Tgl Event:{' '}
                      <span className="font-mono-tabular">{sch.eventStartDate || '-'}</span>
                    </p>
                  </div>
                  <StatusBadge label={sch.status} tone="info" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* POPUP 3: Pilih Penerima Dana / Vendor (Pelanggan, Supplier, Karyawan) */}
      <Modal
        open={payeePickerOpen}
        onClose={() => setPayeePickerOpen(false)}
        title="Pilih Penerima Dana / Vendor"
        subtitle="Ambil data pihak penerima dari database Pelanggan, Supplier, atau Karyawan."
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-slate-500">
              Menampilkan {filteredPayees.length} kontak
            </span>
            <Button type="button" variant="outline" onClick={() => setPayeePickerOpen(false)}>
              Tutup
            </Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={payeeSearch}
              onChange={(e) => setPayeeSearch(e.target.value)}
              placeholder="Cari nama, NIK/kode, kategori, jabatan, atau kontak..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
              autoFocus
            />
          </div>

          {/* Filter Tabs: Semua, Supplier, Karyawan, Pelanggan */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold overflow-x-auto">
            <button
              type="button"
              onClick={() => setPayeeCategory('ALL')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 cursor-pointer ${
                payeeCategory === 'ALL'
                  ? 'bg-white text-[#0D5C7A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({payeeCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setPayeeCategory('SUPPLIER')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                payeeCategory === 'SUPPLIER'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              Supplier ({payeeCounts.supplier})
            </button>
            <button
              type="button"
              onClick={() => setPayeeCategory('KARYAWAN')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                payeeCategory === 'KARYAWAN'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-sky-400"></span>
              Karyawan ({payeeCounts.karyawan})
            </button>
            <button
              type="button"
              onClick={() => setPayeeCategory('PELANGGAN')}
              className={`px-3 py-1.5 rounded-md transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                payeeCategory === 'PELANGGAN'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
              Pelanggan ({payeeCounts.pelanggan})
            </button>
          </div>

          {/* Contact List */}
          {filteredPayees.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl space-y-3">
              <p>Tidak menemukan kontak yang cocok dengan &quot;{payeeSearch}&quot;.</p>
              {payeeSearch.trim() && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPayeeName(payeeSearch.trim());
                    setSelectedPayee(null);
                    setPayeePickerOpen(false);
                  }}
                >
                  Gunakan &quot;{payeeSearch.trim()}&quot; sebagai Penerima
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[350px] overflow-y-auto">
              {filteredPayees.map((p) => {
                const isSelected =
                  selectedPayee?.id === p.id ||
                  payeeName.trim().toLowerCase() === p.name.toLowerCase();
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPayeeName(p.name);
                      setSelectedPayee(p);
                      setPayeePickerOpen(false);
                    }}
                    className={`w-full text-left p-3.5 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase border ${
                            p.type === 'SUPPLIER'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : p.type === 'KARYAWAN'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          }`}
                        >
                          {p.type}
                        </span>
                        <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                          {p.code}
                        </span>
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

      {/* POPUP 4: Pilih Tagihan / Utang Terbentuk (Multi-Bill Picker) */}
      <Modal
        open={billPickerOpen}
        onClose={() => setBillPickerOpen(false)}
        title="Pilih Tagihan / Utang Terbentuk"
        subtitle="Centang satu atau banyak tagihan supplier / utang dengan sisa tagihan yang akan dibayar sekaligus."
        maxWidth="max-w-3xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="text-xs text-slate-600 font-mono-tabular">
              <strong className="text-[#0D5C7A]">{draftPayableIds.length}</strong> tagihan dipilih
              {draftPayableIds.length > 0 && (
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
              <Button type="button" variant="outline" onClick={() => setBillPickerOpen(false)}>
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleApplySelectedBills}
                disabled={draftPayableIds.length === 0}
              >
                Terapkan ({draftPayableIds.length} Tagihan)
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
              value={billSearch}
              onChange={(e) => setBillSearch(e.target.value)}
              placeholder="Cari No. Tagihan (BILL...), Kode Utang (UTG...), PO/GR, atau nama supplier..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
              autoFocus
            />
          </div>

          {filteredBills.length > 0 && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>Menampilkan {filteredBills.length} tagihan belum lunas</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const filteredIds = filteredBills.map((b) => b.payableId);
                    setDraftPayableIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
                  }}
                  className="font-semibold text-[#0D5C7A] hover:underline cursor-pointer"
                >
                  Pilih Semua
                </button>
                {draftPayableIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftPayableIds([])}
                    className="font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Bersihkan Pilihan
                  </button>
                )}
              </div>
            </div>
          )}

          {filteredBills.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Tidak ada tagihan atau utang dengan sisa saldo yang tersedia.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[360px] overflow-y-auto">
              {filteredBills.map((bill) => {
                const checked = draftPayableIds.includes(bill.payableId);
                return (
                  <label
                    key={bill.payableId}
                    className={`w-full text-left p-3.5 transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                      checked ? 'bg-sky-50/70 hover:bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDraftBill(bill.payableId)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0D5C7A] focus:ring-[#0D5C7A] cursor-pointer shrink-0"
                      />
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {bill.billCode && (
                            <span className="font-mono-tabular text-xs font-bold text-[#0D5C7A]">
                              {bill.billCode}
                            </span>
                          )}
                          <span className="font-mono-tabular text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                            {bill.payableCode}
                          </span>
                          <span className="text-xs font-semibold text-slate-900">
                            {bill.vendorName}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {bill.vendorInvoiceNumber ? `Inv: ${bill.vendorInvoiceNumber}` : bill.category}
                          {bill.purchaseOrderCode ? ` · PO: ${bill.purchaseOrderCode}` : ''}
                          {bill.dueDate ? (
                            <>
                              {' '}
                              · Jatuh Tempo:{' '}
                              <span
                                className={`font-mono-tabular ${
                                  bill.isOverdue ? 'text-rose-600 font-semibold' : ''
                                }`}
                              >
                                {bill.dueDate}
                              </span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono-tabular text-xs font-bold text-amber-700 block">
                        Sisa: {formatIdr(bill.remainingAmount)}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">
                        Total: {formatIdr(bill.totalAmount)}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </form>
  );
}
