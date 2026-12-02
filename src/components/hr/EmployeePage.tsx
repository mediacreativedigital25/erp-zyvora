import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  Edit3,
  Trash2,
  Mail,
  Phone,
  MapPin,
  User,
  Tag,
  KeyRound,
  ShieldCheck,
  UserX,
} from 'lucide-react';
import {
  Modal,
  Breadcrumb,
  DataTable,
  Button,
  StatusBadge,
  CodeBadge,
  CheckboxField,
  FormField,
  TextInput,
  SelectInput,
  ToastBanner,
  ConfirmDialog,
  type DataColumn,
} from '../ui';
import {
  fetchProvinces,
  fetchRegencies,
  fetchDistricts,
  fetchVillages,
  getStaticRegencies,
  getStaticDistricts,
  getStaticVillages,
} from '../../utils/wilayahService';
import { FileUploadField } from '../business-management/legal/FileUploadField';
import type { FileAttachment, UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';

export interface EmployeeAddress {
  negara: string;
  provinsi: string;
  kabupatenKota: string;
  kecamatan: string;
  kelurahanDesa: string;
  kodePos: string;
  alamatLengkap: string;
  koordinatPeta?: string;
}

export interface EmployeeRecord {
  id: string;
  tenantId: string;
  businessId: string;
  branchId: string;
  nik: string;
  salesCode: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  employmentStatus: 'TETAP' | 'KONTRAK' | 'FREELANCE' | 'MAGANG';
  status: 'ACTIVE' | 'INACTIVE' | 'TERMINATED';
  joinDate: string;
  employeeAddress: EmployeeAddress;
  salaryBase: number;
  photo?: FileAttachment | null;
  hasSystemAccess?: boolean;
  userId?: string | null;
  userRole?: string | null;
  userStatus?: 'ACTIVE' | 'SUSPENDED' | null;
  createdAt: string;
  updatedAt: string;
}

const FALLBACK_DEPARTMENTS = [
  'Keuangan & Akuntansi',
  'Operasional & Dekorasi',
  'Wedding Planner & Event',
  'Human Resources (HR)',
  'Marketing & Sales',
  'IT & Teknologi',
];

const FALLBACK_POSITIONS_MAP: Record<string, string[]> = {
  'Keuangan & Akuntansi': ['Finance Manager', 'Senior Accountant', 'Staff Kasir & Billing'],
  'Operasional & Dekorasi': ['Operations Supervisor', 'Dekorator Kepala', 'Logistik Staff'],
  'Wedding Planner & Event': ['Senior Event Consultant', 'Wedding Coordinator', 'Guest Relations'],
  'Human Resources (HR)': ['HR Manager', 'HR Recruitment Specialist', 'Admin HR & Payroll'],
  'Marketing & Sales': ['Marketing Director', 'Sales Executive', 'Social Media Specialist'],
  'IT & Teknologi': ['IT Manager', 'Fullstack Developer', 'IT Support'],
};

function resolvePhotoUrl(file: FileAttachment | null | undefined): string {
  if (!file) return '';
  return file.viewUrl || (file.objectKey ? `/api/files/view?key=${encodeURIComponent(file.objectKey)}` : '');
}

export function EmployeePage({
  tenantId,
  businessId,
  userRole,
  permissions,
}: {
  tenantId: string;
  businessId: string;
  userRole: UserRole;
  permissions: string[];
}) {
  const { canCreate, canUpdate, canDelete } = getMenuCrudPermissions(
    permissions,
    userRole,
    'hr-karyawan'
  );
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [departmentsList, setDepartmentsList] = useState<{ id: string; name: string }[]>([]);
  const [positionsList, setPositionsList] = useState<{ id: string; name: string; department: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeRecord | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Emsifa Wilayah API state with robust fallback
  const [provinces, setProvinces] = useState<{ id: string; name: string }[]>([]);
  const [regencies, setRegencies] = useState<{ id: string; name: string }[]>([]);
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [villages, setVillages] = useState<{ id: string; name: string; postal_code?: string }[]>([]);

  // Form state
  const [formData, setFormData] = useState({
    nik: '',
    salesCode: '',
    fullName: '',
    email: '',
    phone: '',
    department: '',
    position: '',
    employmentStatus: 'TETAP' as 'TETAP' | 'KONTRAK' | 'FREELANCE' | 'MAGANG',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE' | 'TERMINATED',
    joinDate: new Date().toISOString().split('T')[0],
    salaryBase: 7500000,
    photo: null as FileAttachment | null,
    negara: 'Indonesia (ID)',
    provinsi: '',
    kabupatenKota: '',
    kecamatan: '',
    kelurahanDesa: '',
    kodePos: '',
    alamatLengkap: '',
    koordinatPeta: '',
    hasSystemAccess: false,
    userRole: 'STAFF',
    password: '',
    userStatus: 'ACTIVE' as 'ACTIVE' | 'SUSPENDED',
  });

  const [rolesList, setRolesList] = useState<{ code: string; name: string }[]>([
    { code: 'STAFF', name: 'Staff' },
    { code: 'ADMIN', name: 'Admin' },
    { code: 'VIEWER', name: 'Viewer' },
    { code: 'OWNER', name: 'Owner' },
  ]);

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [empRes, deptRes, posRes] = await Promise.all([
        fetch(`/api/employees?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/departments?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/positions?tenantId=${tenantId}&businessId=${businessId}`),
      ]);

      if (empRes.ok) {
        const data = await empRes.json();
        setEmployees(data.employees || []);
      }
      if (deptRes.ok) {
        const dData = await deptRes.json();
        if (dData.departments && dData.departments.length > 0) {
          setDepartmentsList(dData.departments);
        }
      }
      if (posRes.ok) {
        const pData = await posRes.json();
        if (pData.positions && pData.positions.length > 0) {
          setPositionsList(pData.positions);
        }
      }

      try {
        const rolesRes = await fetch('/api/access-control/roles');
        if (rolesRes.ok) {
          const rData = await rolesRes.json();
          if (Array.isArray(rData?.data) && rData.data.length > 0) {
            setRolesList(rData.data.map((r: any) => ({ code: r.code, name: r.name })));
          }
        }
      } catch {
        // use fallback roles
      }
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
    fetchProvinces().then((provs) => {
      setProvinces(Array.isArray(provs) ? provs : []);
    });
  }, [tenantId, businessId]);

  const activeDepartments = departmentsList.length > 0 ? departmentsList.map((d) => d.name) : FALLBACK_DEPARTMENTS;

  const handleDepartmentChange = (dept: string) => {
    const filteredPos = positionsList.filter((p) => p.department === dept);
    const defaultPos =
      filteredPos.length > 0
        ? filteredPos[0].name
        : FALLBACK_POSITIONS_MAP[dept]?.[0] || 'Staff';

    setFormData((prev) => ({
      ...prev,
      department: dept,
      position: defaultPos,
    }));
  };

  const handleProvinceChange = async (provName: string) => {
    const prov = provinces.find((p) => p.name === provName);
    setFormData((prev) => ({
      ...prev,
      provinsi: provName,
      kabupatenKota: '',
      kecamatan: '',
      kelurahanDesa: '',
      kodePos: '',
    }));
    setRegencies([]);
    setDistricts([]);
    setVillages([]);
    if (prov) {
      const regs = await fetchRegencies(prov.id);
      if (Array.isArray(regs) && regs.length > 0) {
        setRegencies(regs);
      } else {
        setRegencies(getStaticRegencies(provName));
      }
    } else {
      setRegencies(getStaticRegencies(provName));
    }
  };

  const handleRegencyChange = async (regName: string) => {
    const reg = regencies.find((r) => r.name === regName);
    setFormData((prev) => ({
      ...prev,
      kabupatenKota: regName,
      kecamatan: '',
      kelurahanDesa: '',
      kodePos: '',
    }));
    setDistricts([]);
    setVillages([]);
    if (reg) {
      const dists = await fetchDistricts(reg.id);
      if (Array.isArray(dists) && dists.length > 0) {
        setDistricts(dists);
      } else {
        setDistricts(getStaticDistricts(formData.provinsi, regName));
      }
    } else {
      setDistricts(getStaticDistricts(formData.provinsi, regName));
    }
  };

  const handleDistrictChange = async (distName: string) => {
    const dist = districts.find((d) => d.name === distName);
    setFormData((prev) => ({
      ...prev,
      kecamatan: distName,
      kelurahanDesa: '',
      kodePos: '',
    }));
    setVillages([]);
    if (dist) {
      const vills = await fetchVillages(dist.id);
      if (Array.isArray(vills) && vills.length > 0) {
        setVillages(vills);
      } else {
        setVillages(getStaticVillages(formData.provinsi, formData.kabupatenKota, distName));
      }
    } else {
      setVillages(getStaticVillages(formData.provinsi, formData.kabupatenKota, distName));
    }
  };

  const handleVillageChange = (villName: string) => {
    const vill = villages.find((v) => v.name === villName);
    setFormData((prev) => ({
      ...prev,
      kelurahanDesa: villName,
      kodePos: vill?.postal_code || prev.kodePos || '12190',
    }));
  };

  const openCreateModal = async () => {
    setIsEditing(false);
    setSelectedEmp(null);
    setRegencies([]);
    setDistricts([]);
    setVillages([]);

    const defaultDept = activeDepartments[0];
    const filteredPos = positionsList.filter((p) => p.department === defaultDept);
    const defaultPos =
      filteredPos.length > 0
        ? filteredPos[0].name
        : FALLBACK_POSITIONS_MAP[defaultDept]?.[0] || 'Staff';

    // Generate date-based NIK: YYYYMMDDNNN
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const datePrefix = `${yyyy}${mm}${dd}`;
    const todayCount = employees.filter((e) => e.nik && e.nik.startsWith(datePrefix)).length + 1;
    const generatedNik = `${datePrefix}${String(todayCount).padStart(3, '0')}`;

    // Generate random 4-char sales code
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let randSales = '';
    for (let i = 0; i < 4; i++) {
      randSales += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    setFormData({
      nik: generatedNik,
      salesCode: randSales,
      fullName: '',
      email: '',
      phone: '',
      department: defaultDept,
      position: defaultPos,
      employmentStatus: 'TETAP',
      status: 'ACTIVE',
      joinDate: new Date().toISOString().split('T')[0],
      salaryBase: 7500000,
      photo: null,
      negara: 'Indonesia (ID)',
      provinsi: '',
      kabupatenKota: '',
      kecamatan: '',
      kelurahanDesa: '',
      kodePos: '',
      alamatLengkap: '',
      koordinatPeta: '',
      hasSystemAccess: false,
      userRole: 'STAFF',
      password: '',
      userStatus: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEditModal = async (emp: EmployeeRecord) => {
    setIsEditing(true);
    setSelectedEmp(emp);

    let currentRegs: { id: string; name: string }[] = [];
    let currentDists: { id: string; name: string }[] = [];
    let currentVills: { id: string; name: string; postal_code?: string }[] = [];

    const prov = provinces.find((p) => p.name === emp.employeeAddress.provinsi);
    if (prov) {
      currentRegs = await fetchRegencies(prov.id);
      if (!Array.isArray(currentRegs) || currentRegs.length === 0) {
        currentRegs = getStaticRegencies(emp.employeeAddress.provinsi);
      }
      setRegencies(currentRegs);

      const reg = currentRegs.find((r) => r.name === emp.employeeAddress.kabupatenKota);
      if (reg) {
        currentDists = await fetchDistricts(reg.id);
        if (!Array.isArray(currentDists) || currentDists.length === 0) {
          currentDists = getStaticDistricts(emp.employeeAddress.provinsi, emp.employeeAddress.kabupatenKota);
        }
        setDistricts(currentDists);

        const dist = currentDists.find((d) => d.name === emp.employeeAddress.kecamatan);
        if (dist) {
          currentVills = await fetchVillages(dist.id);
          if (!Array.isArray(currentVills) || currentVills.length === 0) {
            currentVills = getStaticVillages(emp.employeeAddress.provinsi, emp.employeeAddress.kabupatenKota, emp.employeeAddress.kecamatan);
          }
          setVillages(currentVills);
        }
      }
    } else {
      currentRegs = getStaticRegencies(emp.employeeAddress.provinsi);
      setRegencies(currentRegs);
      currentDists = getStaticDistricts(emp.employeeAddress.provinsi, emp.employeeAddress.kabupatenKota);
      setDistricts(currentDists);
      currentVills = getStaticVillages(emp.employeeAddress.provinsi, emp.employeeAddress.kabupatenKota, emp.employeeAddress.kecamatan);
      setVillages(currentVills);
    }

    setFormData({
      nik: emp.nik,
      salesCode: emp.salesCode || '8ADE',
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone,
      department: emp.department || activeDepartments[0],
      position: emp.position || 'Staff',
      employmentStatus: emp.employmentStatus,
      status: emp.status,
      joinDate: emp.joinDate,
      salaryBase: emp.salaryBase,
      photo: emp.photo || null,
      negara: emp.employeeAddress.negara === 'ID' ? 'Indonesia (ID)' : emp.employeeAddress.negara,
      provinsi: emp.employeeAddress.provinsi,
      kabupatenKota: emp.employeeAddress.kabupatenKota,
      kecamatan: emp.employeeAddress.kecamatan,
      kelurahanDesa: emp.employeeAddress.kelurahanDesa,
      kodePos: emp.employeeAddress.kodePos,
      alamatLengkap: emp.employeeAddress.alamatLengkap,
      koordinatPeta: emp.employeeAddress.koordinatPeta || '',
      hasSystemAccess: Boolean(emp.hasSystemAccess),
      userRole: emp.userRole || 'STAFF',
      password: '',
      userStatus: emp.userStatus || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openViewModal = (emp: EmployeeRecord) => {
    setSelectedEmp(emp);
    setViewModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName.trim()) {
      setNotification({ type: 'error', message: 'Nama lengkap karyawan wajib diisi.' });
      return;
    }

    const payload = {
      tenantId,
      businessId,
      nik: formData.nik,
      salesCode: formData.salesCode,
      fullName: formData.fullName,
      email: formData.email,
      phone: formData.phone,
      department: formData.department,
      position: formData.position,
      employmentStatus: formData.employmentStatus,
      status: formData.status,
      joinDate: formData.joinDate,
      salaryBase: Number(formData.salaryBase),
      photo: formData.photo,
      employeeAddress: {
        negara: 'ID',
        provinsi: formData.provinsi,
        kabupatenKota: formData.kabupatenKota,
        kecamatan: formData.kecamatan,
        kelurahanDesa: formData.kelurahanDesa,
        kodePos: formData.kodePos,
        alamatLengkap: formData.alamatLengkap,
        koordinatPeta: formData.koordinatPeta,
      },
      hasSystemAccess: formData.hasSystemAccess,
      userRole: formData.userRole,
      password: formData.password,
      userStatus: formData.userStatus,
    };

    try {
      const url = isEditing && selectedEmp ? `/api/employees/${selectedEmp.id}` : '/api/employees';
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Gagal menyimpan data karyawan');
      }

      setNotification({
        type: 'success',
        message: isEditing ? 'Data karyawan berhasil diperbarui.' : 'Karyawan baru berhasil ditambahkan.',
      });
      setModalOpen(false);
      fetchAllData();
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/employees/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Gagal menghapus karyawan');
      }
      setNotification({
        type: 'success',
        message: `Data karyawan ${deleteTarget.nik} - ${deleteTarget.fullName} berhasil dihapus.`,
      });
      setDeleteTarget(null);
      fetchAllData();
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message });
    } finally {
      setDeleting(false);
    }
  };

  const filteredEmployees = employees.filter((emp) => {
    const matchQuery =
      emp.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.nik.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.phone.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (emp.salesCode && emp.salesCode.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchDept = departmentFilter === 'ALL' || emp.department === departmentFilter;
    const matchStatus = statusFilter === 'ALL' || emp.status === statusFilter;
    return matchQuery && matchDept && matchStatus;
  });

  const columns: DataColumn<EmployeeRecord>[] = [
    {
      key: 'nik',
      header: 'NIK',
      mono: true,
      render: (emp) => (
        <div className="space-y-0.5">
          <CodeBadge code={emp.nik} />
          {emp.salesCode && (
            <div className="text-[10px] font-mono font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 inline-block">
              Sales: {emp.salesCode}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'fullName',
      header: 'Nama',
      render: (emp) => {
        const photoUrl = resolvePhotoUrl(emp.photo);
        return (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden flex-shrink-0">
              {photoUrl ? (
                <img src={photoUrl} alt={emp.fullName} className="w-full h-full object-cover" />
              ) : (
                <User className="w-3.5 h-3.5 text-slate-400" />
              )}
            </div>
            <div>
              <div className="font-semibold text-slate-900">{emp.fullName}</div>
              <div className="text-[11px] text-slate-500">{emp.email || emp.phone || '-'}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'department',
      header: 'Departemen',
      render: (emp) => <span className="font-medium text-slate-800">{emp.department}</span>,
    },
    {
      key: 'position',
      header: 'Jabatan',
      render: (emp) => <span className="text-slate-700">{emp.position}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (emp) => (
        <StatusBadge
          label={emp.status === 'ACTIVE' ? 'Aktif' : emp.status === 'INACTIVE' ? 'Nonaktif' : 'Diberhentikan'}
          tone={emp.status === 'ACTIVE' ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'hasSystemAccess' as any,
      header: 'Akses Login',
      render: (emp) => {
        if (emp.hasSystemAccess) {
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <KeyRound className="w-3 h-3 text-emerald-600 shrink-0" />
              {emp.userRole || 'STAFF'}
            </span>
          );
        }
        if (emp.userStatus === 'SUSPENDED') {
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
              <UserX className="w-3 h-3 text-rose-500 shrink-0" />
              Suspended
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
            Tidak Ada
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (emp) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openViewModal(emp)}
            title="Lihat Detail"
            aria-label="Lihat Detail"
          >
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(emp)}
              title="Ubah Data"
              aria-label="Ubah Data"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleteTarget(emp)}
              title="Hapus Karyawan"
              aria-label="Hapus Karyawan"
              className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb Only Header per Styleguide */}
      <Breadcrumb items={['HR & Payroll', 'Karyawan']} />

      <ToastBanner
        message={notification?.message || null}
        tone={notification?.type || 'success'}
        onClose={() => setNotification(null)}
      />

      {/* Adaptive Top Control Box (Search & Filters) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIK, kode sales, nama karyawan, email, atau no. WhatsApp..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
          >
            <option value="ALL">Semua Departemen</option>
            {activeDepartments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
          >
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">Aktif (Active)</option>
            <option value="INACTIVE">Nonaktif</option>
            <option value="TERMINATED">Diberhentikan</option>
          </select>
        </div>
      </div>

      {/* Left-Aligned Action Button Row (Consistent with Styleguide) */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canCreate && (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={openCreateModal}
          >
            Tambah Karyawan Baru
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={fetchAllData}
          loading={loading}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Standard Zyvora DataTable */}
      <DataTable
        data={filteredEmployees}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        emptyTitle="Belum ada data karyawan"
        emptyDescription="Tambahkan data karyawan baru melalui tombol di atas."
        emptyActionLabel={canCreate ? 'Tambah Karyawan Baru' : undefined}
        onEmptyAction={canCreate ? openCreateModal : undefined}
      />

      {/* Popup Modal for Add/Edit Employee */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEditing ? 'Ubah Data Karyawan' : 'Tambah Karyawan Baru'}
        subtitle="Kelola NIK otomatis, kode sales (4 karakter), foto, departemen, dan jabatan."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-5 text-xs text-slate-700">
          {/* Photo Upload Section */}
          <div>
            <label className="block font-medium text-slate-700 mb-1.5">Foto Profil Karyawan (Opsional)</label>
            <FileUploadField
              id="employee-photo-upload"
              value={formData.photo}
              onChange={(file) => setFormData({ ...formData, photo: file })}
              allowedExtensions={['.png', '.jpg', '.jpeg', '.webp']}
              maxSizeMb={5}
              helper="Format PNG, JPG, atau WebP (maks. 5 MB)"
              category="profile-photo"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">NIK (Nomor Induk Karyawan) *</label>
              <input
                type="text"
                required
                value={formData.nik}
                onChange={(e) => setFormData({ ...formData, nik: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="20261128001"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Format: YYYYMMDDNNN (otomatis per hari)</span>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kode Sales (4 Karakter) *</label>
              <input
                type="text"
                required
                maxLength={4}
                value={formData.salesCode}
                onChange={(e) => setFormData({ ...formData, salesCode: e.target.value.toUpperCase() })}
                className="w-full h-9 px-3 bg-slate-50 font-mono uppercase font-bold text-amber-700 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="8ADE"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Kode unik acak per personil</span>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Lengkap & Gelar *</label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="Misal: Siti Rahmawati, S.E."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Email Perusahaan / Pribadi</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="siti.rahma@hizaki.co.id"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nomor WhatsApp / Telepon</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="+62 812-3456-7890"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Departemen *</label>
              <select
                value={formData.department}
                onChange={(e) => handleDepartmentChange(e.target.value)}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                {activeDepartments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jabatan (Position) *</label>
              <select
                value={formData.position}
                onChange={(e) => setFormData({ ...formData, position: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                {(() => {
                  const filteredPos = positionsList.filter((p) => p.department === formData.department);
                  const posNames =
                    filteredPos.length > 0
                      ? filteredPos.map((p) => p.name)
                      : FALLBACK_POSITIONS_MAP[formData.department] || ['Staff'];
                  return posNames.map((pos) => (
                    <option key={pos} value={pos}>{pos}</option>
                  ));
                })()}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status Kepegawaian *</label>
              <select
                value={formData.employmentStatus}
                onChange={(e) => setFormData({ ...formData, employmentStatus: e.target.value as any })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                <option value="TETAP">Tetap (Permanent)</option>
                <option value="KONTRAK">Kontrak (Contract)</option>
                <option value="FREELANCE">Freelance</option>
                <option value="MAGANG">Magang (Intern)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status Akun Karyawan *</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                <option value="ACTIVE">Aktif (Active)</option>
                <option value="INACTIVE">Nonaktif</option>
                <option value="TERMINATED">Diberhentikan</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tanggal Bergabung *</label>
              <input
                type="date"
                required
                value={formData.joinDate}
                onChange={(e) => setFormData({ ...formData, joinDate: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Gaji Pokok (Rp) *</label>
              <input
                type="number"
                required
                min={0}
                step={50000}
                value={formData.salaryBase}
                onChange={(e) => setFormData({ ...formData, salaryBase: Number(e.target.value) })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              />
            </div>
          </div>

          {/* System Login Access Section */}
          <div className="border-t border-slate-200 pt-4 mt-2">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
              <CheckboxField
                label="Apakah Bisa Akses? (Berikan Akses Login Sistem ERP)"
                description="Centang opsi ini untuk membuatkan akun login ke Zyvora ERP menggunakan email dan kata sandi."
                checked={formData.hasSystemAccess}
                onChange={(checked) => setFormData((prev) => ({ ...prev, hasSystemAccess: checked }))}
              />

              {formData.hasSystemAccess && (
                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 text-xs text-sky-800 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
                    <div>
                      Kredensial login akan menggunakan email:{' '}
                      <span className="font-semibold">{formData.email || '(Isi email karyawan di atas)'}</span>.
                      {!formData.email && (
                        <div className="text-rose-600 font-semibold mt-0.5">
                          * Wajib mengisi kolom email karyawan di atas untuk login ke sistem.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField label="Role Akses Sistem" required>
                      <SelectInput
                        value={formData.userRole}
                        onChange={(e) => setFormData((prev) => ({ ...prev, userRole: e.target.value }))}
                      >
                        {rolesList.map((r) => (
                          <option key={r.code} value={r.code}>
                            {r.code} — {r.name}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>

                    <FormField label="Status Akun Login" required>
                      <SelectInput
                        value={formData.userStatus}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            userStatus: e.target.value as 'ACTIVE' | 'SUSPENDED',
                          }))
                        }
                      >
                        <option value="ACTIVE">ACTIVE (Dapat Login)</option>
                        <option value="SUSPENDED">SUSPENDED (Ditangguhkan)</option>
                      </SelectInput>
                    </FormField>

                    <FormField
                      label={isEditing ? 'Kata Sandi Baru (Opsional)' : 'Kata Sandi Awal Akun Login'}
                      required={!isEditing}
                      hint={isEditing ? 'Kosongkan jika tidak ingin mengubah kata sandi' : 'Minimal 6 karakter'}
                      className="sm:col-span-2"
                    >
                      <TextInput
                        type="password"
                        value={formData.password}
                        onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
                        placeholder={
                          isEditing
                            ? 'Biarkan kosong untuk mempertahankan kata sandi lama'
                            : 'Masukkan kata sandi awal (min. 6 karakter)'
                        }
                      />
                    </FormField>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Wilayah Indonesia API Address Fields */}
          <div className="border-t border-slate-200 pt-4 mt-2 space-y-3">
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
              Alamat Domisili / Operasional (API Wilayah Indonesia &amp; Fallback)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Negara *</label>
                <input
                  type="text"
                  disabled
                  value={formData.negara}
                  className="w-full h-9 px-3 bg-slate-100 text-slate-500 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Provinsi *</label>
                <select
                  value={formData.provinsi}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                >
                  <option value="">-- Pilih Provinsi --</option>
                  {Array.isArray(provinces) && provinces.map((p) => (
                    <option key={p.id} value={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kabupaten / Kota *</label>
                <select
                  value={formData.kabupatenKota}
                  onChange={(e) => handleRegencyChange(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                >
                  <option value="">-- Pilih Kabupaten/Kota --</option>
                  {Array.isArray(regencies) && regencies.map((r) => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kecamatan *</label>
                <select
                  value={formData.kecamatan}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                >
                  <option value="">-- Pilih Kecamatan --</option>
                  {Array.isArray(districts) && districts.map((d) => (
                    <option key={d.id} value={d.name}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Desa / Kelurahan *</label>
                <select
                  value={formData.kelurahanDesa}
                  onChange={(e) => handleVillageChange(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                >
                  <option value="">-- Pilih Desa/Kelurahan --</option>
                  {Array.isArray(villages) && villages.map((v) => (
                    <option key={v.id} value={v.name}>
                      {v.name} {v.postal_code ? `(${v.postal_code})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kode Pos *</label>
                <input
                  type="text"
                  required
                  maxLength={5}
                  value={formData.kodePos}
                  onChange={(e) => setFormData({ ...formData, kodePos: e.target.value })}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                  placeholder="12190"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Alamat Jalan, Nomor, atau Detail Lokasi *</label>
              <textarea
                required
                rows={2}
                value={formData.alamatLengkap}
                onChange={(e) => setFormData({ ...formData, alamatLengkap: e.target.value })}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="Contoh: Jl. Dharmawangsa No. 15, Lantai 2"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit">
              Simpan Karyawan
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Details Modal */}
      {selectedEmp && (
        <Modal
          open={viewModalOpen}
          onClose={() => setViewModalOpen(false)}
          title={`Detail Karyawan: ${selectedEmp.fullName}`}
          subtitle={`NIK: ${selectedEmp.nik} • Sales Code: ${selectedEmp.salesCode || '-'}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="w-16 h-16 rounded-full bg-slate-200 border border-slate-300 overflow-hidden flex items-center justify-center flex-shrink-0">
                {resolvePhotoUrl(selectedEmp.photo) ? (
                  <img src={resolvePhotoUrl(selectedEmp.photo)} alt={selectedEmp.fullName} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-8 h-8 text-slate-400" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-sm">{selectedEmp.fullName}</h3>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#0D5C7A]">NIK: {selectedEmp.nik}</span>
                  {selectedEmp.salesCode && (
                    <span className="font-mono text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Sales: {selectedEmp.salesCode}
                    </span>
                  )}
                </div>
                <div className="text-slate-500">{selectedEmp.department} • {selectedEmp.position}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[11px]">Status Kepegawaian</span>
                <span className="font-semibold">{selectedEmp.employmentStatus}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Gaji Pokok (Base Salary)</span>
                <span className="font-mono font-bold text-emerald-700">Rp {selectedEmp.salaryBase.toLocaleString('id-ID')}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Tanggal Bergabung</span>
                <span className="font-semibold">{selectedEmp.joinDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Status Akun</span>
                <span className="font-semibold">{selectedEmp.status}</span>
              </div>
              <div className="col-span-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <span className="text-slate-400 block text-[11px]">Akses Login Sistem ERP</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {selectedEmp.hasSystemAccess ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                        <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                        Aktif — Role: {selectedEmp.userRole || 'STAFF'}
                      </span>
                    ) : selectedEmp.userStatus === 'SUSPENDED' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-rose-100 text-rose-800">
                        <UserX className="w-3.5 h-3.5 text-rose-600" />
                        Ditangguhkan (Suspended)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs text-slate-500 bg-slate-100">
                        Tidak Diberi Akses Login
                      </span>
                    )}
                  </div>
                </div>
                {selectedEmp.hasSystemAccess && (
                  <div className="text-right text-[11px] text-slate-500">
                    Login via: <span className="font-mono text-slate-700 font-semibold">{selectedEmp.email}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h5 className="font-bold text-slate-900 uppercase text-[11px]">Kontak & Alamat</h5>
              <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{selectedEmp.phone || '-'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{selectedEmp.email || '-'}</span>
                </div>
                <div className="flex items-start gap-2 pt-1 border-t border-slate-100">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5" />
                  <div>
                    <div>{selectedEmp.employeeAddress.alamatLengkap}</div>
                    <div className="text-slate-500 text-[11px]">
                      Kel. {selectedEmp.employeeAddress.kelurahanDesa}, Kec. {selectedEmp.employeeAddress.kecamatan}, {selectedEmp.employeeAddress.kabupatenKota}, {selectedEmp.employeeAddress.provinsi} {selectedEmp.employeeAddress.kodePos}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="primary" onClick={() => setViewModalOpen(false)}>
                Tutup
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Konfirmasi Hapus Karyawan"
        subtitle="Data karyawan beserta keterkaitan akses sistem akan dihapus."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus data karyawan "${deleteTarget.nik} - ${deleteTarget.fullName}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus Karyawan"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
