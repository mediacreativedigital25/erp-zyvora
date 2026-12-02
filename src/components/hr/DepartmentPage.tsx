import React, { useEffect, useState } from 'react';
import { Plus, Search, RefreshCw, Eye, Edit3, Trash2, Users, Building } from 'lucide-react';
import {
  Modal,
  Breadcrumb,
  DataTable,
  Button,
  StatusBadge,
  CodeBadge,
  ToastBanner,
  ConfirmDialog,
  type DataColumn,
} from '../ui';
import type { UserRole } from '../../types/erp';
import { getMenuCrudPermissions } from '../../lib/permissions';

export interface DepartmentRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  description: string;
  headName: string;
  employeeCount: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeBasic {
  id: string;
  fullName: string;
  department: string;
  position: string;
}

export function DepartmentPage({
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
    'hr-departemen'
  );
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeBasic[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedDept, setSelectedDept] = useState<DepartmentRecord | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DepartmentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    headName: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [deptRes, empRes] = await Promise.all([
        fetch(`/api/departments?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/employees?tenantId=${tenantId}&businessId=${businessId}`),
      ]);

      let deptList: DepartmentRecord[] = [];
      let empList: EmployeeBasic[] = [];

      if (deptRes.ok) {
        const dData = await deptRes.json();
        deptList = dData.departments || [];
      }
      if (empRes.ok) {
        const eData = await empRes.json();
        empList = eData.employees || [];
      }

      setEmployees(empList);

      // Automatically calculate employee count for each department based on active employee list
      const enrichedDepts = deptList.map((d) => {
        const matchedCount = empList.filter(
          (e) => e.department && e.department.toLowerCase() === d.name.toLowerCase()
        ).length;
        return {
          ...d,
          employeeCount: matchedCount > 0 ? matchedCount : d.employeeCount,
        };
      });

      setDepartments(enrichedDepts);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [tenantId, businessId]);

  const openCreateModal = () => {
    setIsEditing(false);
    setSelectedDept(null);

    const randomNum = Math.floor(100 + Math.random() * 900);
    setFormData({
      code: `DEPT-${randomNum}`,
      name: '',
      description: '',
      headName: employees[0]?.fullName || '',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEditModal = (dept: DepartmentRecord) => {
    setIsEditing(true);
    setSelectedDept(dept);
    setFormData({
      code: dept.code,
      name: dept.name,
      description: dept.description,
      headName: dept.headName,
      status: dept.status,
    });
    setModalOpen(true);
  };

  const openViewModal = (dept: DepartmentRecord) => {
    setSelectedDept(dept);
    setViewModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.code.trim()) {
      setNotification({ type: 'error', message: 'Kode dan Nama Departemen wajib diisi.' });
      return;
    }

    // Compute employee count dynamically from employee list
    const computedCount = employees.filter(
      (e) => e.department && e.department.toLowerCase() === formData.name.toLowerCase()
    ).length;

    const payload = {
      tenantId,
      businessId,
      code: formData.code,
      name: formData.name,
      description: formData.description,
      headName: formData.headName,
      employeeCount: computedCount,
      status: formData.status,
    };

    try {
      const url = isEditing && selectedDept ? `/api/departments/${selectedDept.id}` : '/api/departments';
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Gagal menyimpan data departemen');
      }

      setNotification({
        type: 'success',
        message: isEditing ? 'Data departemen berhasil diperbarui.' : 'Departemen baru berhasil ditambahkan.',
      });
      setModalOpen(false);
      fetchData();
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/departments/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Gagal menghapus departemen');
      }
      setNotification({
        type: 'success',
        message: `Departemen ${deleteTarget.code} - ${deleteTarget.name} berhasil dihapus.`,
      });
      setDeleteTarget(null);
      fetchData();
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message });
    } finally {
      setDeleting(false);
    }
  };

  const filteredDepartments = departments.filter((d) => {
    const matchQuery =
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.headName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === 'ALL' || d.status === statusFilter;
    return matchQuery && matchStatus;
  });

  const columns: DataColumn<DepartmentRecord>[] = [
    {
      key: 'code',
      header: 'Kode Dept',
      mono: true,
      render: (dept) => <CodeBadge code={dept.code} />,
    },
    {
      key: 'name',
      header: 'Nama Departemen',
      render: (dept) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-slate-900">{dept.name}</div>
          <div className="text-[11px] text-slate-500 truncate max-w-xs">{dept.description || '-'}</div>
        </div>
      ),
    },
    {
      key: 'headName',
      header: 'Kepala Departemen (Manager)',
      render: (dept) => (
        <span className="font-medium text-slate-800">{dept.headName || 'Belum ditentukan'}</span>
      ),
    },
    {
      key: 'employeeCount',
      header: 'Jumlah Karyawan',
      align: 'right',
      mono: true,
      render: (dept) => (
        <span className="font-semibold text-slate-900 font-mono-tabular">
          {dept.employeeCount} Orang
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (dept) => (
        <StatusBadge
          label={dept.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
          tone={dept.status === 'ACTIVE' ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (dept) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openViewModal(dept)}
            title="Lihat Detail"
            aria-label="Lihat Detail"
          >
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(dept)}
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
              onClick={() => setDeleteTarget(dept)}
              title="Hapus Departemen"
              aria-label="Hapus Departemen"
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
      <Breadcrumb items={['HR & Payroll', 'Departemen']} />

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
            placeholder="Cari kode departemen, nama, kepala divisi, atau deskripsi..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
          >
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">Aktif (Active)</option>
            <option value="INACTIVE">Nonaktif</option>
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
            Tambah Departemen Baru
          </Button>
        )}
        <Button
          variant="outline"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={fetchData}
          loading={loading}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Standard Zyvora DataTable */}
      <DataTable
        data={filteredDepartments}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        emptyTitle="Belum ada data departemen"
        emptyDescription="Tambahkan departemen baru perusahaan melalui tombol di atas."
        emptyActionLabel={canCreate ? 'Tambah Departemen Baru' : undefined}
        onEmptyAction={canCreate ? openCreateModal : undefined}
      />

      {/* Popup Modal for Add/Edit Department */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEditing ? 'Ubah Data Departemen' : 'Tambah Departemen Baru'}
        subtitle="Kelola struktur divisi, pilih kepala departemen dari list karyawan, dan alokasi personil."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs text-slate-700">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kode Departemen *</label>
              <input
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                className="w-full h-9 px-3 bg-slate-50 font-mono uppercase font-bold text-[#0D5C7A] border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="DEPT-FIN"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Departemen *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="Misal: Keuangan & Akuntansi"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kepala Departemen (Manager) *</label>
              <select
                required
                value={formData.headName}
                onChange={(e) => setFormData({ ...formData, headName: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                <option value="">-- Pilih dari List Karyawan --</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.fullName}>
                    {emp.fullName} ({emp.position || emp.department || 'Staff'})
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Sumber data diambil otomatis dari Menu Karyawan.
              </span>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status Operasional *</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                <option value="ACTIVE">Aktif (Active)</option>
                <option value="INACTIVE">Nonaktif</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Deskripsi &amp; Tanggung Jawab Divisi</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              placeholder="Jelaskan ruang lingkup tugas departemen ini..."
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit">
              Simpan Departemen
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Details Modal */}
      {selectedDept && (
        <Modal
          open={viewModalOpen}
          onClose={() => setViewModalOpen(false)}
          title={`Detail Departemen: ${selectedDept.name}`}
          subtitle={`Kode: ${selectedDept.code}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="w-12 h-12 rounded-lg bg-[#0D5C7A]/10 text-[#0D5C7A] flex items-center justify-center flex-shrink-0">
                <Building className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-sm">{selectedDept.name}</h3>
                <CodeBadge code={selectedDept.code} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[11px]">Kepala Departemen</span>
                <span className="font-semibold text-slate-900">{selectedDept.headName || 'Belum ditentukan'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Total Personil</span>
                <span className="font-mono font-bold text-[#0D5C7A]">{selectedDept.employeeCount} Orang</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Status</span>
                <StatusBadge
                  label={selectedDept.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                  tone={selectedDept.status === 'ACTIVE' ? 'success' : 'neutral'}
                />
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Terakhir Diperbarui</span>
                <span className="font-mono">{new Date(selectedDept.updatedAt).toLocaleDateString('id-ID')}</span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="font-bold text-slate-900 uppercase text-[11px]">Deskripsi Divisi</span>
              <p className="p-3 bg-white border border-slate-200 rounded-xl text-slate-600 leading-relaxed">
                {selectedDept.description || 'Tidak ada deskripsi tambahan.'}
              </p>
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
        title="Konfirmasi Hapus Departemen"
        subtitle="Pastikan tidak ada keterkaitan data aktif sebelum menghapus."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus departemen "${deleteTarget.code} - ${deleteTarget.name}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus Departemen"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
