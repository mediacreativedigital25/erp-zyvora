import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  MapPin,
  Package,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Button,
  FormField,
  Modal,
  SelectInput,
  StatusBadge,
  TextInput,
} from '../../ui';
import type { UserRole } from '../../../types/erp';
import { getMenuCrudPermissions } from '../../../lib/permissions';

export type ResourceCategory =
  | 'TIM_CREW'
  | 'PERALATAN'
  | 'KENDARAAN'
  | 'RUANGAN_VENUE';

export type ResourceStatus = 'PLANNED' | 'READY' | 'DEPLOYED' | 'COMPLETED';

export interface ResourceItemInput {
  id: string;
  category: ResourceCategory;
  referenceId?: string;
  referenceCode?: string;
  resourceName: string;
  roleOrSpec: string;
  quantity: number;
  unit: string;
  picName: string;
  picPhone: string;
  notes: string;
}

export interface ResourceAllocationRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  allocationDate: string;
  scheduleId: string;
  scheduleCode: string;
  scheduleDate: string;
  invoiceCode: string;
  orderCode: string;
  quotationCode: string;
  eventTitle: string;
  companyName: string;
  clientName: string;
  customerContactName: string;
  customerPhone: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime: string;
  eventEndTime: string;
  eventDuration: string;
  projectLocation: string;
  eventAddressSummary: string;
  eventParticipantCount: number | '';
  coordinatorName: string;
  coordinatorPhone: string;
  warehouseId: string;
  warehouseName: string;
  items: ResourceItemInput[];
  notes: string;
  status: ResourceStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleOptionForResource {
  id: string;
  code: string;
  scheduleDate: string;
  invoiceCode: string;
  orderCode: string;
  quotationCode: string;
  clientName: string;
  companyName: string;
  customerContactName: string;
  customerPhone: string;
  customerAddress: string;
  eventTitle: string;
  eventStartDate: string;
  eventEndDate: string;
  eventStartTime: string;
  eventEndTime: string;
  eventDuration: string;
  projectLocation: string;
  eventProvince: string;
  eventRegency: string;
  eventDistrict: string;
  eventVillage: string;
  eventPostalCode: string;
  eventAddressDetail: string;
  eventParticipantCount: number | '';
  items: Array<{
    id: string;
    productCode?: string;
    itemName: string;
    quantity: number;
    unit: string;
  }>;
  status: 'SCHEDULED' | 'ONGOING' | 'COMPLETED';
}

interface EmployeeOption {
  id: string;
  nik: string;
  fullName: string;
  phone: string;
  department: string;
  position: string;
  status: string;
}

interface ProductOption {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  productType: string;
  status: string;
}

interface WarehouseOption {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  status: string;
}

interface ResourcePanelProps {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
  schedules: ScheduleOptionForResource[];
  loadingSchedules: boolean;
  onRefreshSchedules: () => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error') => void;
  onViewScheduleDetail?: (scheduleId: string) => void;
}

const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  TIM_CREW: 'Tim / Crew',
  PERALATAN: 'Peralatan',
  KENDARAAN: 'Kendaraan / Armada',
  RUANGAN_VENUE: 'Ruangan / Venue',
};

const STATUS_META: Record<
  ResourceStatus,
  { label: string; tone: 'warning' | 'info' | 'success' | 'neutral' }
> = {
  PLANNED: { label: 'Direncanakan', tone: 'warning' },
  READY: { label: 'Siap Digunakan', tone: 'info' },
  DEPLOYED: { label: 'Sedang Bertugas', tone: 'info' },
  COMPLETED: { label: 'Selesai', tone: 'success' },
};

const makeEmptyItem = (category: ResourceCategory = 'TIM_CREW'): ResourceItemInput => ({
  id: `ri-${Math.random().toString(36).slice(2, 10)}`,
  category,
  resourceName: '',
  roleOrSpec: '',
  quantity: 1,
  unit: category === 'TIM_CREW' ? 'Orang' : category === 'KENDARAAN' ? 'Armada' : 'Unit',
  picName: '',
  picPhone: '',
  notes: '',
});

function formatScheduleAddress(sch: ScheduleOptionForResource): string {
  return (
    [
      sch.eventAddressDetail,
      sch.eventVillage ? `Desa/Kel. ${sch.eventVillage}` : '',
      sch.eventDistrict ? `Kec. ${sch.eventDistrict}` : '',
      sch.eventRegency,
      sch.eventProvince,
      sch.eventPostalCode,
    ]
      .filter(Boolean)
      .join(', ') ||
    sch.customerAddress ||
    '-'
  );
}

export function ResourcePanel({
  tenantId,
  businessId,
  userRole,
  permissions,
  schedules,
  loadingSchedules,
  onRefreshSchedules,
  onToast,
  onViewScheduleDetail,
}: ResourcePanelProps) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'ops-resource'
  );
  const scopeHeaders = useMemo(
    () => ({
      'x-tenant-id': tenantId,
      'x-business-id': businessId,
    }),
    [tenantId, businessId]
  );

  // List state
  const [resources, setResources] = useState<ResourceAllocationRecord[]>([]);
  const [loadingResources, setLoadingResources] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pageSize, setPageSize] = useState(10);

  // Master data lookups
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);

  // Mode & modals
  const [mode, setMode] = useState<'LIST' | 'CREATE' | 'EDIT'>('LIST');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailModal, setDetailModal] = useState<ResourceAllocationRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResourceAllocationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // Picker modals
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [employeePickerTarget, setEmployeePickerTarget] = useState<'COORDINATOR' | 'ITEM' | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  // Form state
  const [generatedCode, setGeneratedCode] = useState('');
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [allocationDate, setAllocationDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [coordinatorName, setCoordinatorName] = useState('');
  const [coordinatorPhone, setCoordinatorPhone] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [formStatus, setFormStatus] = useState<ResourceStatus>('PLANNED');
  const [formNotes, setFormNotes] = useState('');
  const [items, setItems] = useState<ResourceItemInput[]>([makeEmptyItem('TIM_CREW')]);

  const loadResources = useCallback(async () => {
    setLoadingResources(true);
    try {
      const res = await fetch(
        `/api/resources?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
          businessId
        )}`,
        { headers: scopeHeaders }
      );
      if (res.ok) {
        const json = await res.json();
        setResources(Array.isArray(json.resources) ? json.resources : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingResources(false);
    }
  }, [tenantId, businessId, scopeHeaders]);

  const loadMasterLookups = useCallback(async () => {
    try {
      const [empRes, prodRes, whRes] = await Promise.all([
        fetch(
          `/api/employees?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
            businessId
          )}`,
          { headers: scopeHeaders }
        ),
        fetch(
          `/api/products/items?tenantId=${encodeURIComponent(
            tenantId
          )}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        ),
        fetch(
          `/api/warehouses?tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(
            businessId
          )}`,
          { headers: scopeHeaders }
        ),
      ]);

      if (empRes.ok) {
        const ej = await empRes.json();
        const list = Array.isArray(ej.employees)
          ? (ej.employees as EmployeeOption[]).filter((e) => e.status !== 'TERMINATED')
          : [];
        setEmployees(list);
      }

      if (prodRes.ok) {
        const pj = await prodRes.json();
        const list = Array.isArray(pj.products)
          ? (pj.products as ProductOption[]).filter((p) => p.status === 'ACTIVE')
          : [];
        setProducts(list);
      }

      if (whRes.ok) {
        const wj = await whRes.json();
        const list = Array.isArray(wj.data?.warehouses)
          ? (wj.data.warehouses as WarehouseOption[]).filter((w) => w.status === 'ACTIVE')
          : [];
        setWarehouses(list);
      }
    } catch {
      // ignore transient error
    }
  }, [tenantId, businessId, scopeHeaders]);

  useEffect(() => {
    loadResources();
    loadMasterLookups();
  }, [loadResources, loadMasterLookups]);

  useEffect(() => {
    if (mode !== 'CREATE') return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/resources/number/generate?allocationDate=${encodeURIComponent(
            allocationDate
          )}&tenantId=${encodeURIComponent(tenantId)}&businessId=${encodeURIComponent(businessId)}`,
          { headers: scopeHeaders }
        );
        if (res.ok && active) {
          const json = await res.json();
          if (json.code) setGeneratedCode(String(json.code));
        }
      } catch {
        // handled on submit
      }
    })();
    return () => {
      active = false;
    };
  }, [mode, allocationDate, tenantId, businessId, scopeHeaders]);

  const scheduleByIdMap = useMemo(() => {
    const map = new Map<string, ScheduleOptionForResource>();
    for (const s of schedules) map.set(s.id, s);
    return map;
  }, [schedules]);

  const resourceCodesByScheduleMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const r of resources) {
      const existing = map.get(r.scheduleId) || [];
      existing.push(r.code);
      map.set(r.scheduleId, existing);
    }
    return map;
  }, [resources]);

  const selectedSchedule = useMemo(() => {
    if (!selectedScheduleId) return null;
    return scheduleByIdMap.get(selectedScheduleId) || null;
  }, [selectedScheduleId, scheduleByIdMap]);

  const editingRecord = useMemo(() => {
    if (!editingId) return null;
    return resources.find((r) => r.id === editingId) || null;
  }, [editingId, resources]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      const targetDate = r.eventStartDate || r.allocationDate;
      if (dateFrom && targetDate < dateFrom) return false;
      if (dateTo && targetDate > dateTo) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.scheduleCode.toLowerCase().includes(q) ||
        r.eventTitle.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.coordinatorName.toLowerCase().includes(q) ||
        r.projectLocation.toLowerCase().includes(q) ||
        r.items.some(
          (it) =>
            it.resourceName.toLowerCase().includes(q) ||
            it.roleOrSpec.toLowerCase().includes(q) ||
            it.picName.toLowerCase().includes(q)
        )
      );
    });
  }, [resources, searchQuery, statusFilter, dateFrom, dateTo]);

  const modalFilteredSchedules = useMemo(() => {
    const q = scheduleSearch.trim().toLowerCase();
    if (!q) return schedules;
    return schedules.filter(
      (sch) =>
        sch.code.toLowerCase().includes(q) ||
        sch.invoiceCode.toLowerCase().includes(q) ||
        sch.orderCode.toLowerCase().includes(q) ||
        sch.eventTitle.toLowerCase().includes(q) ||
        sch.companyName.toLowerCase().includes(q) ||
        sch.clientName.toLowerCase().includes(q) ||
        sch.projectLocation.toLowerCase().includes(q)
    );
  }, [schedules, scheduleSearch]);

  const modalFilteredEmployees = useMemo(() => {
    const q = employeeSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.nik.toLowerCase().includes(q) ||
        e.fullName.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        e.position.toLowerCase().includes(q)
    );
  }, [employees, employeeSearch]);

  const modalFilteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  async function handleStartCreate() {
    await onRefreshSchedules();
    setEditingId(null);
    setSelectedScheduleId('');
    setAllocationDate(new Date().toISOString().slice(0, 10));
    setCoordinatorName('');
    setCoordinatorPhone('');
    setWarehouseId(warehouses[0]?.id || '');
    setFormStatus('PLANNED');
    setFormNotes('');
    setItems([makeEmptyItem('TIM_CREW')]);
    setScheduleSearch('');
    setMode('CREATE');
    setSchedulePickerOpen(true);
  }

  function handleStartEdit(rec: ResourceAllocationRecord) {
    setEditingId(rec.id);
    setGeneratedCode(rec.code);
    setSelectedScheduleId(rec.scheduleId);
    setAllocationDate(rec.allocationDate || new Date().toISOString().slice(0, 10));
    setCoordinatorName(rec.coordinatorName || '');
    setCoordinatorPhone(rec.coordinatorPhone || '');
    setWarehouseId(rec.warehouseId || '');
    setFormStatus(rec.status || 'PLANNED');
    setFormNotes(rec.notes || '');
    setItems(
      Array.isArray(rec.items) && rec.items.length > 0
        ? rec.items.map((it) => ({ ...it }))
        : [makeEmptyItem('TIM_CREW')]
    );
    setMode('EDIT');
    setDetailModal(null);
  }

  function handlePickSchedule(sch: ScheduleOptionForResource) {
    setSelectedScheduleId(sch.id);
    if (sch.projectLocation) {
      setItems((prev) => {
        const hasOnlyBlank =
          prev.length === 1 && !prev[0].resourceName.trim() && !prev[0].roleOrSpec.trim();
        const venueItem: ResourceItemInput = {
          id: `ri-venue-${Date.now()}`,
          category: 'RUANGAN_VENUE',
          resourceName: sch.projectLocation,
          roleOrSpec: sch.eventParticipantCount
            ? `Kapasitas ${sch.eventParticipantCount} Peserta`
            : 'Lokasi Utama Acara',
          quantity: 1,
          unit: 'Venue',
          picName: sch.customerContactName || '',
          picPhone: sch.customerPhone || '',
          notes: '',
        };
        if (hasOnlyBlank) {
          return [venueItem];
        }
        const alreadyHasVenue = prev.some(
          (p) =>
            p.category === 'RUANGAN_VENUE' &&
            p.resourceName.toLowerCase() === sch.projectLocation.toLowerCase()
        );
        return alreadyHasVenue ? prev : [...prev, venueItem];
      });
    }
    setSchedulePickerOpen(false);
  }

  function handlePullTransactionItems() {
    if (!selectedSchedule || !Array.isArray(selectedSchedule.items)) return;
    const existingNames = new Set(items.map((it) => it.resourceName.trim().toLowerCase()));
    const toAdd: ResourceItemInput[] = [];

    for (const txItem of selectedSchedule.items) {
      const name = String(txItem.itemName || '').trim();
      if (!name || existingNames.has(name.toLowerCase())) continue;
      toAdd.push({
        id: `ri-tx-${Math.random().toString(36).slice(2, 9)}`,
        category: 'PERALATAN',
        referenceCode: txItem.productCode || undefined,
        resourceName: name,
        roleOrSpec: 'Kebutuhan Item Transaksi Event',
        quantity: Number(txItem.quantity) > 0 ? Number(txItem.quantity) : 1,
        unit: txItem.unit || 'Unit',
        picName: coordinatorName,
        picPhone: coordinatorPhone,
        notes: `Ref Jadwal ${selectedSchedule.code}`,
      });
    }

    if (toAdd.length === 0) {
      onToast('Seluruh item dari jadwal transaksi sudah masuk ke daftar resource.', 'error');
      return;
    }

    setItems((prev) => {
      const cleaned = prev.filter(
        (it) => it.resourceName.trim() !== '' || it.roleOrSpec.trim() !== ''
      );
      return [...cleaned, ...toAdd];
    });
    onToast(`${toAdd.length} item dari transaksi ${selectedSchedule.code} berhasil ditarik.`);
  }

  function handlePickEmployee(emp: EmployeeOption) {
    if (employeePickerTarget === 'COORDINATOR') {
      setCoordinatorName(emp.fullName);
      setCoordinatorPhone(emp.phone || '');
      setEmployeePickerTarget(null);
      return;
    }

    setItems((prev) => {
      const cleaned = prev.filter(
        (it) => it.resourceName.trim() !== '' || it.roleOrSpec.trim() !== ''
      );
      return [
        ...cleaned,
        {
          id: `ri-emp-${Math.random().toString(36).slice(2, 9)}`,
          category: 'TIM_CREW',
          referenceId: emp.id,
          referenceCode: emp.nik,
          resourceName: emp.fullName,
          roleOrSpec: [emp.position, emp.department].filter(Boolean).join(' · ') || 'Tim Operasional',
          quantity: 1,
          unit: 'Orang',
          picName: emp.fullName,
          picPhone: emp.phone || '',
          notes: '',
        },
      ];
    });
    setEmployeePickerTarget(null);
  }

  function handlePickProduct(prod: ProductOption) {
    setItems((prev) => {
      const cleaned = prev.filter(
        (it) => it.resourceName.trim() !== '' || it.roleOrSpec.trim() !== ''
      );
      return [
        ...cleaned,
        {
          id: `ri-prd-${Math.random().toString(36).slice(2, 9)}`,
          category: 'PERALATAN',
          referenceId: prod.id,
          referenceCode: prod.code,
          resourceName: prod.name,
          roleOrSpec: prod.category || 'Peralatan Event',
          quantity: 1,
          unit: prod.unit || 'Unit',
          picName: coordinatorName,
          picPhone: coordinatorPhone,
          notes: '',
        },
      ];
    });
    setProductPickerOpen(false);
  }

  function updateItemField(
    id: string,
    field: keyof ResourceItemInput,
    value: string | number
  ) {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        if (field === 'category') {
          const nextCat = value as ResourceCategory;
          const defaultUnit =
            nextCat === 'TIM_CREW'
              ? 'Orang'
              : nextCat === 'KENDARAAN'
              ? 'Armada'
              : nextCat === 'RUANGAN_VENUE'
              ? 'Venue'
              : 'Unit';
          return { ...it, category: nextCat, unit: defaultUnit };
        }
        return { ...it, [field]: value };
      })
    );
  }

  function removeItemRow(id: string) {
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== id);
      return next.length > 0 ? next : [makeEmptyItem('TIM_CREW')];
    });
  }

  async function handleSaveForm() {
    if (submitting) return;
    if (mode === 'CREATE' && !selectedScheduleId) {
      onToast('Pilih No. Jadwal (BK...) tersimpan terlebih dahulu.', 'error');
      setSchedulePickerOpen(true);
      return;
    }

    const validItems = items.filter((it) => it.resourceName.trim().length > 0);
    if (validItems.length === 0) {
      onToast('Minimal satu item resource wajib diisi namanya.', 'error');
      return;
    }

    const selectedWh = warehouses.find((w) => w.id === warehouseId);
    setSubmitting(true);

    try {
      const endpoint =
        mode === 'EDIT' && editingId ? `/api/resources/${editingId}` : '/api/resources';
      const method = mode === 'EDIT' && editingId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({
          scheduleId: selectedScheduleId,
          allocationDate,
          coordinatorName: coordinatorName.trim(),
          coordinatorPhone: coordinatorPhone.trim(),
          warehouseId: selectedWh?.id || '',
          warehouseName: selectedWh?.warehouseName || '',
          status: formStatus,
          notes: formNotes.trim(),
          items: validItems.map((it) => ({
            ...it,
            quantity: Number(it.quantity) > 0 ? Number(it.quantity) : 1,
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menyimpan alokasi resource.', 'error');
        return;
      }

      const savedCode = data.resource?.code || generatedCode || 'RSC...';
      onToast(
        mode === 'EDIT'
          ? `Alokasi Resource ${savedCode} berhasil diperbarui.`
          : `Alokasi Resource ${savedCode} berhasil disimpan untuk jadwal ${
              data.resource?.scheduleCode || ''
            }.`
      );
      await loadResources();
      setMode('LIST');
      setEditingId(null);
    } catch {
      onToast('Terjadi kesalahan jaringan saat menyimpan resource.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickStatusUpdate(rec: ResourceAllocationRecord, nextStatus: ResourceStatus) {
    if (updatingStatusId) return;
    setUpdatingStatusId(rec.id);
    try {
      const res = await fetch(`/api/resources/${rec.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...scopeHeaders,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal memperbarui status resource.', 'error');
        return;
      }
      if (data.resource) {
        setDetailModal(data.resource);
      }
      await loadResources();
      onToast(`Status ${rec.code} diperbarui menjadi "${STATUS_META[nextStatus].label}".`);
    } catch {
      onToast('Gagal menghubungi server saat memperbarui status.', 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/resources/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: scopeHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(data.error || 'Gagal menghapus data resource.', 'error');
        return;
      }
      onToast(`Alokasi Resource ${deleteTarget.code} berhasil dihapus.`);
      setDeleteTarget(null);
      await loadResources();
    } catch {
      onToast('Terjadi kesalahan jaringan saat menghapus resource.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  const summarizeCategories = (list: ResourceItemInput[]) => {
    const counts: Partial<Record<ResourceCategory, number>> = {};
    for (const item of list) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return (Object.entries(counts) as Array<[ResourceCategory, number]>)
      .map(([cat, count]) => `${count} ${CATEGORY_LABELS[cat]}`)
      .join(' · ');
  };

  // Active schedule details for CREATE/EDIT header summary
  const activeScheduleSummary = selectedSchedule
    ? {
        code: selectedSchedule.code,
        invoiceCode: selectedSchedule.invoiceCode,
        orderCode: selectedSchedule.orderCode,
        quotationCode: selectedSchedule.quotationCode,
        eventTitle: selectedSchedule.eventTitle,
        customerLabel: selectedSchedule.companyName || selectedSchedule.clientName,
        contactLabel: [
          selectedSchedule.customerContactName,
          selectedSchedule.customerPhone,
        ]
          .filter(Boolean)
          .join(' · '),
        dateRange: [
          selectedSchedule.eventStartDate || selectedSchedule.scheduleDate,
          selectedSchedule.eventEndDate &&
          selectedSchedule.eventEndDate !==
            (selectedSchedule.eventStartDate || selectedSchedule.scheduleDate)
            ? `s.d. ${selectedSchedule.eventEndDate}`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
        timeRange: [selectedSchedule.eventStartTime, selectedSchedule.eventEndTime]
          .filter(Boolean)
          .join(' - '),
        venue: selectedSchedule.projectLocation || '-',
        address: formatScheduleAddress(selectedSchedule),
        participants: selectedSchedule.eventParticipantCount,
      }
    : editingRecord
    ? {
        code: editingRecord.scheduleCode,
        invoiceCode: editingRecord.invoiceCode,
        orderCode: editingRecord.orderCode,
        quotationCode: editingRecord.quotationCode,
        eventTitle: editingRecord.eventTitle,
        customerLabel: editingRecord.companyName || editingRecord.clientName,
        contactLabel: [
          editingRecord.customerContactName,
          editingRecord.customerPhone,
        ]
          .filter(Boolean)
          .join(' · '),
        dateRange: [
          editingRecord.eventStartDate || editingRecord.scheduleDate,
          editingRecord.eventEndDate &&
          editingRecord.eventEndDate !==
            (editingRecord.eventStartDate || editingRecord.scheduleDate)
            ? `s.d. ${editingRecord.eventEndDate}`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
        timeRange: [editingRecord.eventStartTime, editingRecord.eventEndTime]
          .filter(Boolean)
          .join(' - '),
        venue: editingRecord.projectLocation || '-',
        address: editingRecord.eventAddressSummary || '-',
        participants: editingRecord.eventParticipantCount,
      }
    : null;

  return (
    <div className="space-y-6">
      {/* POPUP PILIH NO JADWAL (BK...) */}
      <Modal
        open={schedulePickerOpen}
        onClose={() => {
          setSchedulePickerOpen(false);
          if (mode === 'CREATE' && !selectedScheduleId) {
            setMode('LIST');
          }
        }}
        title="Pilih Nomor Jadwal Event Tersimpan"
        subtitle="Alokasi resource wajib terhubung ke Nomor Jadwal (BK...) yang sudah terbentuk dari konversi Faktur."
        maxWidth="max-w-3xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-xs text-slate-500">
              {modalFilteredSchedules.length} jadwal tersedia
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSchedulePickerOpen(false);
                if (mode === 'CREATE' && !selectedScheduleId) {
                  setMode('LIST');
                }
              }}
            >
              Tutup
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={scheduleSearch}
              onChange={(e) => setScheduleSearch(e.target.value)}
              placeholder="Cari No. Jadwal (BK...), Ref Faktur, Nama Event, Pelanggan, atau Venue..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          {loadingSchedules ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Memuat daftar No. Jadwal tersimpan...
            </div>
          ) : modalFilteredSchedules.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl space-y-1">
              <p className="font-semibold text-slate-700">
                {schedules.length === 0
                  ? 'Belum ada No. Jadwal (BK...) tersimpan'
                  : 'Tidak ada jadwal yang sesuai pencarian'}
              </p>
              <p>
                {schedules.length === 0
                  ? 'Konversikan faktur pelanggan Event yang sudah dicetak pada menu Print Faktur untuk membentuk jadwal terlebih dahulu.'
                  : 'Coba ubah kata kunci pencarian No. Jadwal atau nama acara.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
              {modalFilteredSchedules.map((sch) => {
                const isSelected = sch.id === selectedScheduleId;
                const existingResourceCodes = resourceCodesByScheduleMap.get(sch.id) || [];
                const targetDate = sch.eventStartDate || sch.scheduleDate;

                return (
                  <button
                    key={sch.id}
                    type="button"
                    onClick={() => handlePickSchedule(sch)}
                    className={`w-full text-left p-3.5 transition-colors flex items-start justify-between gap-4 cursor-pointer ${
                      isSelected ? 'bg-[#E6F4FA]' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-xs font-bold text-[#0D5C7A]">
                          {sch.code}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {sch.eventTitle}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {sch.companyName || sch.clientName}
                        <span className="mx-1.5 text-slate-300">·</span>
                        Faktur: <span className="font-mono-tabular">{sch.invoiceCode}</span>
                        {existingResourceCodes.length > 0 && (
                          <>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="text-emerald-700 font-medium">
                              Sudah memiliki alokasi: {existingResourceCodes.join(', ')}
                            </span>
                          </>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        <span className="font-mono-tabular">{targetDate || '-'}</span>
                        {(sch.eventStartTime || sch.eventEndTime) && (
                          <>
                            {' '}
                            ({sch.eventStartTime || '--:--'} - {sch.eventEndTime || '--:--'})
                          </>
                        )}
                        <span className="mx-1.5 text-slate-300">·</span>
                        Venue: {sch.projectLocation || '-'}
                      </p>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1.5">
                      <StatusBadge
                        label={
                          sch.status === 'COMPLETED'
                            ? 'Selesai'
                            : sch.status === 'ONGOING'
                            ? 'Berlangsung'
                            : 'Terjadwal'
                        }
                        tone={
                          sch.status === 'COMPLETED'
                            ? 'success'
                            : sch.status === 'ONGOING'
                            ? 'info'
                            : 'warning'
                        }
                      />
                      <span className="text-[11px] font-semibold text-[#0D5C7A]">
                        Pilih Jadwal →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* POPUP PILIH KARYAWAN / TIM */}
      <Modal
        open={Boolean(employeePickerTarget)}
        onClose={() => setEmployeePickerTarget(null)}
        title={
          employeePickerTarget === 'COORDINATOR'
            ? 'Pilih Koordinator Lapangan'
            : 'Pilih Tim / Karyawan Operasional'
        }
        subtitle="Ambil data personil dari master data Karyawan (HR & Payroll)."
        maxWidth="max-w-2xl"
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => setEmployeePickerTarget(null)}
          >
            Tutup
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={employeeSearch}
              onChange={(e) => setEmployeeSearch(e.target.value)}
              placeholder="Cari NIK, nama karyawan, departemen, atau jabatan..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          {modalFilteredEmployees.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Tidak ada data karyawan yang sesuai.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
              {modalFilteredEmployees.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => handlePickEmployee(emp)}
                  className="w-full text-left p-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#0D5C7A]">
                        {emp.nik}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">{emp.fullName}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {emp.position || '-'} · {emp.department || '-'}
                      {emp.phone ? ` · ${emp.phone}` : ''}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#0D5C7A] shrink-0">
                    Pilih +
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* POPUP PILIH PERALATAN / PRODUK */}
      <Modal
        open={productPickerOpen}
        onClose={() => setProductPickerOpen(false)}
        title="Pilih Peralatan / Perlengkapan Operasional"
        subtitle="Ambil item dari katalog Produk & Layanan untuk dialokasikan ke acara."
        maxWidth="max-w-2xl"
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => setProductPickerOpen(false)}
          >
            Tutup
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Cari SKU, nama produk/peralatan, atau kategori..."
              className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
            />
          </div>

          {modalFilteredProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Tidak ada peralatan / produk yang sesuai.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
              {modalFilteredProducts.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => handlePickProduct(prod)}
                  className="w-full text-left p-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#0D5C7A]">
                        {prod.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">{prod.name}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {prod.category} · Satuan: {prod.unit}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#0D5C7A] shrink-0">
                    Pilih +
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL DETAIL ALOKASI RESOURCE */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={
          detailModal
            ? `Detail Alokasi Resource — ${detailModal.code}`
            : 'Detail Alokasi Resource'
        }
        subtitle={
          detailModal
            ? `Terhubung ke No. Jadwal ${detailModal.scheduleCode} (${detailModal.eventTitle})`
            : undefined
        }
        maxWidth="max-w-3xl"
        footer={
          detailModal && (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex flex-wrap items-center gap-2">
                {canUpdate && detailModal.status === 'PLANNED' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={updatingStatusId === detailModal.id}
                    onClick={() => handleQuickStatusUpdate(detailModal, 'READY')}
                  >
                    Tandai Siap Digunakan
                  </Button>
                )}
                {canUpdate && (detailModal.status === 'PLANNED' || detailModal.status === 'READY') && (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    loading={updatingStatusId === detailModal.id}
                    onClick={() => handleQuickStatusUpdate(detailModal, 'DEPLOYED')}
                  >
                    Tugaskan (Deploy)
                  </Button>
                )}
                {canUpdate && detailModal.status === 'DEPLOYED' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    loading={updatingStatusId === detailModal.id}
                    onClick={() => handleQuickStatusUpdate(detailModal, 'COMPLETED')}
                  >
                    Tandai Selesai
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canUpdate && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                    onClick={() => handleStartEdit(detailModal)}
                  >
                    Edit Resource
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => setDetailModal(null)}>
                  Tutup
                </Button>
              </div>
            </div>
          )
        }
      >
        {detailModal && (
          <div className="space-y-5 text-xs text-slate-800">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular font-bold text-sm text-[#0D5C7A]">
                    {detailModal.code}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono-tabular font-semibold text-slate-700">
                    Jadwal: {detailModal.scheduleCode}
                  </span>
                  {detailModal.invoiceCode && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono-tabular text-slate-500">
                        Faktur: {detailModal.invoiceCode}
                      </span>
                    </>
                  )}
                </div>
                <p className="font-bold text-slate-900 text-sm">{detailModal.eventTitle}</p>
                <p className="text-slate-600">
                  Pelanggan:{' '}
                  <strong className="text-slate-900">
                    {detailModal.companyName || detailModal.clientName}
                  </strong>
                  {detailModal.customerContactName &&
                    ` · PIC: ${detailModal.customerContactName}`}
                </p>
              </div>
              <div className="text-right space-y-1.5">
                <StatusBadge
                  label={STATUS_META[detailModal.status].label}
                  tone={STATUS_META[detailModal.status].tone}
                />
                <p className="font-mono-tabular text-[11px] text-slate-500">
                  Tgl Alokasi: {detailModal.allocationDate}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
                <h4 className="text-[11px] font-bold text-slate-600">
                  Jadwal &amp; Lokasi Event
                </h4>
                <p>
                  <strong>Tanggal Acara:</strong>{' '}
                  <span className="font-mono-tabular">
                    {detailModal.eventStartDate || detailModal.scheduleDate}
                    {detailModal.eventEndDate &&
                    detailModal.eventEndDate !==
                      (detailModal.eventStartDate || detailModal.scheduleDate)
                      ? ` s.d. ${detailModal.eventEndDate}`
                      : ''}
                  </span>
                </p>
                {(detailModal.eventStartTime || detailModal.eventEndTime) && (
                  <p>
                    <strong>Waktu:</strong>{' '}
                    <span className="font-mono-tabular">
                      {detailModal.eventStartTime || '--:--'} -{' '}
                      {detailModal.eventEndTime || '--:--'}
                    </span>
                  </p>
                )}
                <p>
                  <strong>Venue:</strong> {detailModal.projectLocation || '-'}
                </p>
                <p className="text-slate-600">
                  <strong>Alamat:</strong> {detailModal.eventAddressSummary || '-'}
                </p>
              </div>

              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-1.5">
                <h4 className="text-[11px] font-bold text-slate-600">
                  Koordinator &amp; Gudang Asal
                </h4>
                <p>
                  <strong>Koordinator Lapangan:</strong> {detailModal.coordinatorName || '-'}
                </p>
                <p>
                  <strong>No. HP Koordinator:</strong>{' '}
                  <span className="font-mono-tabular">{detailModal.coordinatorPhone || '-'}</span>
                </p>
                <p>
                  <strong>Gudang / Basecamp:</strong> {detailModal.warehouseName || '-'}
                </p>
                {detailModal.notes && (
                  <p className="text-slate-600">
                    <strong>Catatan:</strong> {detailModal.notes}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-[11px] font-bold text-slate-600">
                Daftar Alokasi Resource ({detailModal.items.length} Item)
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-500">
                    <tr>
                      <th className="p-2.5 w-10">No</th>
                      <th className="p-2.5">Kategori</th>
                      <th className="p-2.5">Nama Resource</th>
                      <th className="p-2.5">Peran / Spesifikasi</th>
                      <th className="p-2.5 text-center">Qty</th>
                      <th className="p-2.5">PIC / Operator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailModal.items.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td className="p-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                        <td className="p-2.5 text-slate-700 whitespace-nowrap">
                          {CATEGORY_LABELS[it.category]}
                        </td>
                        <td className="p-2.5">
                          <span className="font-semibold text-slate-900 block">
                            {it.resourceName}
                          </span>
                          {it.referenceCode && (
                            <span className="font-mono-tabular text-[10px] text-slate-400">
                              {it.referenceCode}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-600">
                          <span>{it.roleOrSpec || '-'}</span>
                          {it.notes && (
                            <span className="block text-[11px] text-slate-400">{it.notes}</span>
                          )}
                        </td>
                        <td className="p-2.5 text-center font-mono-tabular whitespace-nowrap">
                          {it.quantity} {it.unit}
                        </td>
                        <td className="p-2.5 text-slate-700">
                          <span className="block">{it.picName || '-'}</span>
                          {it.picPhone && (
                            <span className="font-mono-tabular text-[11px] text-slate-500">
                              {it.picPhone}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL KONFIRMASI HAPUS */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Alokasi Resource"
        subtitle="Tindakan ini akan menghapus data alokasi resource dari daftar operasional."
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deleting}
              onClick={handleConfirmDelete}
            >
              Ya, Hapus Resource
            </Button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-xs text-slate-700 leading-relaxed">
            Apakah Anda yakin ingin menghapus alokasi resource{' '}
            <strong className="font-mono-tabular text-slate-900">{deleteTarget.code}</strong>{' '}
            untuk jadwal{' '}
            <strong className="font-mono-tabular text-[#0D5C7A]">
              {deleteTarget.scheduleCode}
            </strong>{' '}
            ({deleteTarget.eventTitle})?
          </p>
        )}
      </Modal>

      {/* VIEW: FORM TAMBAH / EDIT RESOURCE */}
      {mode !== 'LIST' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-xs">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                onClick={() => {
                  setMode('LIST');
                  setEditingId(null);
                }}
              >
                Kembali
              </Button>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {mode === 'EDIT'
                    ? `Edit Alokasi Resource — ${generatedCode}`
                    : 'Tambah Alokasi Resource Baru'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Sumber jadwal diambil dari Nomor Jadwal (BK...) yang sudah tersimpan.
                </p>
              </div>
            </div>
            {mode === 'CREATE' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Calendar className="w-3.5 h-3.5" />}
                onClick={() => setSchedulePickerOpen(true)}
              >
                {selectedSchedule ? 'Ganti No. Jadwal' : 'Pilih No. Jadwal'}
              </Button>
            )}
          </div>

          {/* Section 1: Referensi No Jadwal Tersimpan */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0D5C7A]" />
                <h3 className="text-xs font-bold text-slate-800">
                  1. Referensi Nomor Jadwal Event
                </h3>
              </div>
              {activeScheduleSummary && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono-tabular font-bold text-[#0D5C7A]">
                    {activeScheduleSummary.code}
                  </span>
                  {selectedSchedule && onViewScheduleDetail && (
                    <button
                      type="button"
                      onClick={() => onViewScheduleDetail(selectedSchedule.id)}
                      className="text-[11px] font-medium text-[#0D5C7A] hover:underline"
                    >
                      Lihat Detail Jadwal
                    </button>
                  )}
                </div>
              )}
            </div>

            {!activeScheduleSummary ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 px-4 text-center space-y-3">
                <p className="text-xs text-slate-600">
                  Belum ada Nomor Jadwal (BK...) yang dipilih untuk alokasi resource ini.
                </p>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setSchedulePickerOpen(true)}
                >
                  Pilih No. Jadwal Tersimpan
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 border-t border-slate-100 text-xs">
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 block">Acara &amp; Pelanggan</span>
                  <p className="font-semibold text-slate-900">{activeScheduleSummary.eventTitle}</p>
                  <p className="text-slate-600">
                    {activeScheduleSummary.customerLabel}
                    {activeScheduleSummary.contactLabel
                      ? ` · ${activeScheduleSummary.contactLabel}`
                      : ''}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 block">Waktu &amp; Ref Dokumen</span>
                  <p className="font-mono-tabular font-semibold text-slate-900">
                    {activeScheduleSummary.dateRange || '-'}
                    {activeScheduleSummary.timeRange
                      ? ` (${activeScheduleSummary.timeRange})`
                      : ''}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                    Faktur: {activeScheduleSummary.invoiceCode || '-'}
                    {activeScheduleSummary.orderCode
                      ? ` · Reserve: ${activeScheduleSummary.orderCode}`
                      : ''}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 block">Venue &amp; Lokasi</span>
                  <p className="font-semibold text-slate-900 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0D5C7A] shrink-0" />
                    <span>{activeScheduleSummary.venue}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-2">
                    {activeScheduleSummary.address}
                    {activeScheduleSummary.participants
                      ? ` · ${activeScheduleSummary.participants} Peserta`
                      : ''}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Section 2: Informasi Koordinator & Gudang */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
            <h3 className="text-xs font-bold text-slate-800">
              2. Informasi Alokasi &amp; Koordinator Lapangan
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <FormField label="Nomor Resource" required>
                <TextInput
                  value={generatedCode || 'RSC20261100001'}
                  readOnly
                  mono
                  className="font-bold text-[#0D5C7A] bg-slate-50"
                />
              </FormField>

              <FormField label="Tanggal Alokasi" required>
                <TextInput
                  type="date"
                  value={allocationDate}
                  onChange={(e) => setAllocationDate(e.target.value)}
                  mono
                />
              </FormField>

              <FormField label="Gudang / Basecamp Asal">
                <SelectInput
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                >
                  <option value="">-- Pilih Gudang / Basecamp --</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.warehouseCode} — {w.warehouseName}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField label="Status Alokasi">
                <SelectInput
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as ResourceStatus)}
                >
                  <option value="PLANNED">Direncanakan</option>
                  <option value="READY">Siap Digunakan</option>
                  <option value="DEPLOYED">Sedang Bertugas</option>
                  <option value="COMPLETED">Selesai</option>
                </SelectInput>
              </FormField>

              <FormField label="Koordinator Lapangan" className="sm:col-span-2">
                <div className="flex items-center gap-2">
                  <TextInput
                    value={coordinatorName}
                    onChange={(e) => setCoordinatorName(e.target.value)}
                    placeholder="Nama koordinator penanggung jawab resource..."
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEmployeeSearch('');
                      setEmployeePickerTarget('COORDINATOR');
                    }}
                  >
                    Cari Karyawan
                  </Button>
                </div>
              </FormField>

              <FormField label="No. HP Koordinator">
                <TextInput
                  value={coordinatorPhone}
                  onChange={(e) => setCoordinatorPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  mono
                />
              </FormField>

              <FormField label="Catatan Operasional">
                <TextInput
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Instruksi loading, briefing tim, dsb."
                />
              </FormField>
            </div>
          </section>

          {/* Section 3: Daftar Resource (Tim, Peralatan, Kendaraan, Venue) */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-slate-800">
                  3. Daftar Resource yang Dialokasikan
                </h3>
                <p className="text-[11px] text-slate-500">
                  Tambahkan Tim/Crew, Peralatan, Kendaraan, atau Ruangan Venue untuk jadwal{' '}
                  <span className="font-mono-tabular font-semibold text-[#0D5C7A]">
                    {activeScheduleSummary?.code || '-'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedSchedule && selectedSchedule.items.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                    onClick={handlePullTransactionItems}
                  >
                    Tarik Item dari Jadwal
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                  onClick={() => {
                    setEmployeeSearch('');
                    setEmployeePickerTarget('ITEM');
                  }}
                >
                  Pilih Tim / Karyawan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Package className="w-3.5 h-3.5" />}
                  onClick={() => {
                    setProductSearch('');
                    setProductPickerOpen(true);
                  }}
                >
                  Pilih Peralatan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setItems((prev) => [...prev, makeEmptyItem('PERALATAN')])}
                >
                  Tambah Baris
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 w-10">No</th>
                    <th className="px-3 py-2.5 min-w-[150px]">Kategori</th>
                    <th className="px-3 py-2.5 min-w-[200px]">Nama Resource / Aset</th>
                    <th className="px-3 py-2.5 min-w-[170px]">Peran / Spesifikasi</th>
                    <th className="px-3 py-2.5 w-24">Qty</th>
                    <th className="px-3 py-2.5 w-24">Satuan</th>
                    <th className="px-3 py-2.5 min-w-[150px]">PIC / Operator</th>
                    <th className="px-3 py-2.5 min-w-[130px]">No. HP PIC</th>
                    <th className="px-3 py-2.5 w-10 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <tr key={item.id} className="align-top">
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-500 pt-4">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <SelectInput
                          value={item.category}
                          onChange={(e) =>
                            updateItemField(item.id, 'category', e.target.value)
                          }
                        >
                          <option value="TIM_CREW">Tim / Crew</option>
                          <option value="PERALATAN">Peralatan</option>
                          <option value="KENDARAAN">Kendaraan / Armada</option>
                          <option value="RUANGAN_VENUE">Ruangan / Venue</option>
                        </SelectInput>
                      </td>
                      <td className="px-3 py-2.5 space-y-1">
                        <TextInput
                          value={item.resourceName}
                          onChange={(e) =>
                            updateItemField(item.id, 'resourceName', e.target.value)
                          }
                          placeholder="Nama kru, alat, armada, atau ruang..."
                        />
                        {item.referenceCode && (
                          <span className="block font-mono-tabular text-[10px] text-slate-400">
                            Ref: {item.referenceCode}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <TextInput
                          value={item.roleOrSpec}
                          onChange={(e) =>
                            updateItemField(item.id, 'roleOrSpec', e.target.value)
                          }
                          placeholder="Jabatan / spek / nopol..."
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <TextInput
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) =>
                            updateItemField(item.id, 'quantity', Number(e.target.value) || 1)
                          }
                          mono
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <TextInput
                          value={item.unit}
                          onChange={(e) => updateItemField(item.id, 'unit', e.target.value)}
                          placeholder="Unit"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <TextInput
                          value={item.picName}
                          onChange={(e) => updateItemField(item.id, 'picName', e.target.value)}
                          placeholder="Penanggung jawab..."
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <TextInput
                          value={item.picPhone}
                          onChange={(e) => updateItemField(item.id, 'picPhone', e.target.value)}
                          placeholder="08xxx"
                          mono
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right pt-3">
                        <button
                          type="button"
                          onClick={() => removeItemRow(item.id)}
                          className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                          title="Hapus baris"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => {
                setMode('LIST');
                setEditingId(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              disabled={submitting || (mode === 'CREATE' && !selectedScheduleId)}
              onClick={handleSaveForm}
            >
              {mode === 'EDIT' ? 'Simpan Perubahan Resource' : 'Simpan Alokasi Resource'}
            </Button>
          </div>
        </div>
      ) : (
        /* VIEW: DAFTAR ALOKASI RESOURCE */
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="inline-flex items-center gap-2 text-slate-500 font-medium">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Rentang Tgl Acara</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Dari</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono-tabular"
                  />
                </div>
                <span className="text-slate-400">-</span>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 h-[36px]">
                  <span className="text-[11px] text-slate-400">Sampai</span>
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="bg-transparent text-xs text-slate-800 focus:outline-none font-mono-tabular"
                  />
                </div>

                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                    }}
                    className="px-2.5 h-[36px] text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    Reset Tanggal
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100" />

            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari no resource (RSC...), no jadwal (BK...), event, pelanggan, koordinator, atau item..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-[38px] pl-9 pr-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#0D5C7A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <SelectInput
                  className="w-full sm:w-44"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">Semua Status</option>
                  <option value="PLANNED">Direncanakan</option>
                  <option value="READY">Siap Digunakan</option>
                  <option value="DEPLOYED">Sedang Bertugas</option>
                  <option value="COMPLETED">Selesai</option>
                </SelectInput>

                <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-lg px-2.5 h-[38px]">
                  <span className="text-xs text-slate-500">Tampilkan</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) || 10)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Standalone Tombol Tambah Resource (kiri, di antara Filter Card & Tabel) */}
          {canCreate && (
            <div className="flex items-center justify-start">
              <Button
                type="button"
                variant="primary"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={handleStartCreate}
              >
                Tambah Resource
              </Button>
            </div>
          )}

          {/* Card Tabel Alokasi Resource */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3 w-12">No</th>
                    <th className="px-4 py-3">No Resource</th>
                    <th className="px-4 py-3">No Jadwal &amp; Event</th>
                    <th className="px-4 py-3">Tanggal &amp; Venue</th>
                    <th className="px-4 py-3">Koordinator &amp; Basecamp</th>
                    <th className="px-4 py-3">Rincian Resource</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingResources ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Memuat daftar alokasi resource...
                      </td>
                    </tr>
                  ) : resources.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        {schedules.length === 0
                          ? 'Belum ada alokasi resource. Konversikan faktur pelanggan Event di menu Print Faktur untuk membentuk No. Jadwal (BK...) terlebih dahulu.'
                          : 'Belum ada alokasi resource. Klik Tambah Resource untuk menugaskan tim, peralatan, armada, atau venue dari No. Jadwal tersimpan.'}
                      </td>
                    </tr>
                  ) : filteredResources.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        Tidak ada alokasi resource yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                      filteredResources.slice(0, pageSize).map((rec, idx) => (
                        <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setDetailModal(rec)}
                              className="font-mono-tabular font-semibold text-[#0D5C7A] hover:underline"
                            >
                              {rec.code}
                            </button>
                            <span className="block text-[11px] font-mono-tabular text-slate-400">
                              {rec.allocationDate}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono-tabular font-semibold text-slate-800 block">
                              {rec.scheduleCode}
                            </span>
                            <span className="font-medium text-slate-900 block">
                              {rec.eventTitle}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {rec.companyName || rec.clientName}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono-tabular font-medium text-slate-800 block whitespace-nowrap">
                              {rec.eventStartDate || rec.scheduleDate}
                              {(rec.eventStartTime || rec.eventEndTime) &&
                                ` (${rec.eventStartTime || '--:--'})`}
                            </span>
                            <span className="text-[11px] text-slate-500 block">
                              {rec.projectLocation || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-800 block">
                              {rec.coordinatorName || '-'}
                            </span>
                            <span className="text-[11px] text-slate-500 block">
                              {rec.warehouseName || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono-tabular font-semibold text-slate-900 block">
                              {rec.items.length} Item
                            </span>
                            <span className="text-[11px] text-slate-500 block">
                              {summarizeCategories(rec.items)}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <StatusBadge
                              label={STATUS_META[rec.status].label}
                              tone={STATUS_META[rec.status].tone}
                            />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailModal(rec)}
                                className="px-2 py-1 bg-slate-50 hover:bg-sky-50 text-[#0D5C7A] border border-slate-200 hover:border-sky-200 rounded-md font-medium inline-flex items-center gap-1 transition-colors"
                                title="Lihat Detail Resource"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Detail
                              </button>
                              {canUpdate && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(rec)}
                                  className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-md transition-colors"
                                  title="Edit Alokasi Resource"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(rec)}
                                  className="p-1.5 bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-md transition-colors"
                                  title="Hapus Alokasi Resource"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-white text-xs text-slate-500">
              Menampilkan{' '}
              <strong className="text-slate-800">
                {filteredResources.length === 0 ? 0 : 1} –{' '}
                {Math.min(pageSize, filteredResources.length)}
              </strong>{' '}
              dari <strong className="text-slate-800">{filteredResources.length}</strong> alokasi
              resource
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
