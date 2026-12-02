import React, { useEffect, useState } from 'react';
import { Plus, Search, RefreshCw, Eye, Edit3, Trash2, Briefcase, Building } from 'lucide-react';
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

export interface PositionRecord {
  id: string;
  tenantId: string;
  businessId: string;
  code: string;
  name: string;
  department: string;
  level: 'MANAGER' | 'SUPERVISOR' | 'SENIOR' | 'STAFF' | 'INTERN';
  description: string;
  employeeCount: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentBasic {
  id: string;
  name: string;
}

export interface EmployeeBasic {
  id: string;
  fullName: string;
  department: string;
  position: string;
}

export function PositionPage({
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
    'hr-jabatan'
  );
  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentBasic[]>([]);
  const [employees, setEmployees] = useState<EmployeeBasic[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedPos, setSelectedPos] = useState<PositionRecord | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PositionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    department: '',
    level: 'STAFF' as 'MANAGER' | 'SUPERVISOR' | 'SENIOR' | 'STAFF' | 'INTERN',
    description: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [posRes, deptRes, empRes] = await Promise.all([
        fetch(`/api/positions?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/departments?tenantId=${tenantId}&businessId=${businessId}`),
        fetch(`/api/employees?tenantId=${tenantId}&businessId=${businessId}`),
      ]);

      let posList: PositionRecord[] = [];
      let deptList: DepartmentBasic[] = [];
      let empList: EmployeeBasic[] = [];

      if (posRes.ok) {
        const pData = await posRes.json();
        posList = pData.positions || [];
      }
      if (deptRes.ok) {
        const dData = await deptRes.json();
        deptList = dData.departments || [];
      }
      if (empRes.ok) {
        const eData = await empRes.json();
        empList = eData.employees || [];
      }

      setDepartments(deptList);
      setEmployees(empList);

      // Dynamically calculate employee count per position based on employee list position match
      const enrichedPositions = posList.map((p) => {
        const matchedCount = empList.filter(
          (e) => e.position && e.position.toLowerCase() === p.name.toLowerCase()
        ).length;
        return {
          ...p,
          employeeCount: matchedCount > 0 ? matchedCount : p.employeeCount,
        };
      });

      setPositions(enrichedPositions);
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
    setSelectedPos(null);

    const randomNum = Math.floor(100 + Math.random() * 900);
    setFormData({
      code: `POS-${randomNum}`,
      name: '',
      department: departments[0]?.name || 'Operasional & Dekorasi',
      level: 'STAFF',
      description: '',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEditModal = (pos: PositionRecord) => {
    setIsEditing(true);
    setSelectedPos(pos);
    setFormData({
      code: pos.code,
      name: pos.name,
      department: pos.department,
      level: pos.level,
      description: pos.description,
      status: pos.status,
    });
    setModalOpen(true);
  };

  const openViewModal = (pos: PositionRecord) => {
    setSelectedPos(pos);
    setViewModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.code.trim() || !formData.department.trim()) {
      setNotification({ type: 'error', message: 'Kode, Nama Jabatan, dan Departemen wajib diisi.' });
      return;
    }

    const computedCount = employees.filter(
      (e) => e.position && e.position.toLowerCase() === formData.name.toLowerCase()
    ).length;

    const payload = {
      tenantId,
      businessId,
      code: formData.code,
      name: formData.name,
      department: formData.department,
      level: formData.level,
      description: formData.description,
      employeeCount: computedCount,
      status: formData.status,
    };

    try {
      const url = isEditing && selectedPos ? `/api/positions/${selectedPos.id}` : '/api/positions';
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Gagal menyimpan data jabatan');
      }

      setNotification({
        type: 'success',
        message: isEditing ? 'Data jabatan berhasil diperbarui.' : 'Jabatan baru berhasil ditambahkan.',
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
      const res = await fetch(`/api/positions/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Gagal menghapus jabatan');
      }
      setNotification({
        type: 'success',
        message: `Jabatan ${deleteTarget.code} - ${deleteTarget.name} berhasil dihapus.`,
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

  const filteredPositions = positions.filter((p) => {
    const matchQuery =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchDept = departmentFilter === 'ALL' || p.department === departmentFilter;
    const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
    return matchQuery && matchDept && matchStatus;
  });

  const getLevelBadgeTone = (level: string) => {
    switch (level) {
      case 'MANAGER':
        return 'success';
      case 'SUPERVISOR':
        return 'info';
      case 'SENIOR':
        return 'warning';
      default:
        return 'neutral';
    }
  };

  const columns: DataColumn<PositionRecord>[] = [
    {
      key: 'code',
      header: 'Kode Jabatan',
      mono: true,
      render: (pos) => <CodeBadge code={pos.code} />,
    },
    {
      key: 'name',
      header: 'Nama Jabatan & Level',
      render: (pos) => (
        <div className="space-y-1">
          <div className="font-semibold text-slate-900">{pos.name}</div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500">{pos.department}</span>
            <StatusBadge label={pos.level} tone={getLevelBadgeTone(pos.level)} />
          </div>
        </div>
      ),
    },
    {
      key: 'employeeCount',
      header: 'Jumlah Karyawan',
      align: 'right',
      mono: true,
      render: (pos) => (
        <span className="font-semibold text-slate-900 font-mono-tabular">
          {pos.employeeCount} Orang
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (pos) => (
        <StatusBadge
          label={pos.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
          tone={pos.status === 'ACTIVE' ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (pos) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openViewModal(pos)}
            title="Lihat Detail"
            aria-label="Lihat Detail"
          >
            <Eye className="w-3.5 h-3.5" />
          </Button>
          {canUpdate && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(pos)}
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
              onClick={() => setDeleteTarget(pos)}
              title="Hapus Jabatan"
              aria-label="Hapus Jabatan"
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
      <Breadcrumb items={['HR & Payroll', 'Jabatan']} />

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
            placeholder="Cari kode jabatan, nama, atau deskripsi tugas..."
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
            {departments.map((d) => (
              <option key={d.id} value={d.name}>{d.name}</option>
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
            Tambah Jabatan Baru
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
        data={filteredPositions}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        emptyTitle="Belum ada data jabatan"
        emptyDescription="Tambahkan jabatan baru perusahaan melalui tombol di atas."
        emptyActionLabel={canCreate ? 'Tambah Jabatan Baru' : undefined}
        onEmptyAction={canCreate ? openCreateModal : undefined}
      />

      {/* Popup Modal for Add/Edit Position */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isEditing ? 'Ubah Data Jabatan' : 'Tambah Jabatan Baru'}
        subtitle="Kelola hierarki posisi, level jabatan, dan departemen terkait."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs text-slate-700">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kode Jabatan *</label>
              <input
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                className="w-full h-9 px-3 bg-slate-50 font-mono uppercase font-bold text-[#0D5C7A] border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="POS-FIN-01"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Jabatan *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
                placeholder="Misal: Finance Manager"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Departemen *</label>
              <select
                required
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Level Jabatan *</label>
              <select
                value={formData.level}
                onChange={(e) => setFormData({ ...formData, level: e.target.value as any })}
                className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              >
                <option value="MANAGER">Manager</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="SENIOR">Senior</option>
                <option value="STAFF">Staff</option>
                <option value="INTERN">Magang (Intern)</option>
              </select>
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
            <label className="block font-medium text-slate-700 mb-1">Deskripsi Tugas &amp; Tanggung Jawab</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0D5C7A]"
              placeholder="Jelaskan uraian tugas dari posisi jabatan ini..."
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" type="submit">
              Simpan Jabatan
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Details Modal */}
      {selectedPos && (
        <Modal
          open={viewModalOpen}
          onClose={() => setViewModalOpen(false)}
          title={`Detail Jabatan: ${selectedPos.name}`}
          subtitle={`Kode: ${selectedPos.code}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4 text-xs text-slate-700">
            <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="w-12 h-12 rounded-lg bg-[#0D5C7A]/10 text-[#0D5C7A] flex items-center justify-center flex-shrink-0">
                <Briefcase className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-sm">{selectedPos.name}</h3>
                <div className="flex items-center gap-2">
                  <CodeBadge code={selectedPos.code} />
                  <StatusBadge label={selectedPos.level} tone={getLevelBadgeTone(selectedPos.level)} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[11px]">Departemen</span>
                <span className="font-semibold text-slate-900">{selectedPos.department}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Total Karyawan di Jabatan Ini</span>
                <span className="font-mono font-bold text-[#0D5C7A]">{selectedPos.employeeCount} Orang</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Status</span>
                <StatusBadge
                  label={selectedPos.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                  tone={selectedPos.status === 'ACTIVE' ? 'success' : 'neutral'}
                />
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Terakhir Diperbarui</span>
                <span className="font-mono">{new Date(selectedPos.updatedAt).toLocaleDateString('id-ID')}</span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="font-bold text-slate-900 uppercase text-[11px]">Deskripsi &amp; Tanggung Jawab</span>
              <p className="p-3 bg-white border border-slate-200 rounded-xl text-slate-600 leading-relaxed">
                {selectedPos.description || 'Tidak ada deskripsi tambahan.'}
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
        title="Konfirmasi Hapus Jabatan"
        subtitle="Pastikan jabatan tidak sedang digunakan sebelum menghapus."
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus jabatan "${deleteTarget.code} - ${deleteTarget.name}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus Jabatan"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
