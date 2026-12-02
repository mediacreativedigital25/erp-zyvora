import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  Button,
  CodeBadge,
  DataTable,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
  type DataColumn,
} from '../ui';
import { createApiClient } from '../../lib/api';
import type {
  ErpRoleRecord,
  ErpUserRecord,
  PlatformTenantRecord,
  UserRole,
} from '../../types/erp';

interface UsersPageProps {
  tenantId: string;
  businessId: string;
  currentUserId?: string;
  userRole: UserRole;
  permissions: string[];
  onUserUpdated?: () => void;
}

interface UserFormState {
  name: string;
  email: string;
  password: string;
  tenantId: string;
  role: string;
  status: 'ACTIVE' | 'SUSPENDED';
  department: string;
  phone: string;
  notes: string;
}

const EMPTY_FORM: UserFormState = {
  name: '',
  email: '',
  password: '',
  tenantId: '',
  role: 'STAFF',
  status: 'ACTIVE',
  department: '',
  phone: '',
  notes: '',
};

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatShortDate(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function UsersPage({
  tenantId,
  businessId,
  currentUserId,
  userRole,
  onUserUpdated,
}: UsersPageProps) {
  const canRead = userRole === 'SUPER_ADMIN';
  const canManage = userRole === 'SUPER_ADMIN';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState<ErpUserRecord[]>([]);
  const [roles, setRoles] = useState<ErpRoleRecord[]>([]);
  const [tenants, setTenants] = useState<PlatformTenantRecord[]>([]);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  // Filters & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [tenantFilter, setTenantFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Create / Edit User Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ErpUserRecord | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<ErpUserRecord | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [revokeSessionsOnReset, setRevokeSessionsOnReset] = useState(true);
  const [resetError, setResetError] = useState<string | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<ErpUserRecord | null>(null);

  // Revoke Sessions Confirmation Modal
  const [revokeTarget, setRevokeTarget] = useState<ErpUserRecord | null>(null);

  const loadData = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const [usersRes, rolesRes, tenantsRes] = await Promise.all([
        api.get<{ data: ErpUserRecord[] }>('/api/access-control/users'),
        api.get<{ data: ErpRoleRecord[] }>('/api/access-control/roles'),
        api.get<{ data: PlatformTenantRecord[] }>('/api/platform/tenants'),
      ]);
      setUsers(Array.isArray(usersRes?.data) ? usersRes.data : []);
      setRoles(Array.isArray(rolesRes?.data) ? rolesRes.data : []);
      setTenants(Array.isArray(tenantsRes?.data) ? tenantsRes.data : []);
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal memuat data pengguna dari server.',
      });
    } finally {
      setLoading(false);
    }
  }, [tenantId, businessId, canRead]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of roles) {
      map.set(r.code, r.name);
    }
    return map;
  }, [roles]);

  const tenantMap = useMemo(() => {
    const map = new Map<string, PlatformTenantRecord>();
    for (const t of tenants) {
      map.set(t.id, t);
    }
    return map;
  }, [tenants]);

  const assignableRoles = useMemo(() => {
    if (userRole === 'SUPER_ADMIN') return roles;
    return roles.filter((r) => r.code !== 'SUPER_ADMIN');
  }, [roles, userRole]);

  const metrics = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status === 'ACTIVE').length;
    const suspended = users.filter((u) => u.status === 'SUSPENDED').length;
    const admins = users.filter((u) =>
      ['SUPER_ADMIN', 'OWNER', 'ADMIN'].includes(u.role)
    ).length;
    return { total, active, suspended, admins };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (tenantFilter !== 'ALL' && u.tenantId !== tenantFilter) return false;
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      const tInfo = tenantMap.get(u.tenantId);
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (tInfo?.tenantName.toLowerCase().includes(q) ?? false) ||
        (tInfo?.tenantCode.toLowerCase().includes(q) ?? false)
      );
    });
  }, [users, searchQuery, tenantFilter, roleFilter, statusFilter, tenantMap]);

  const pagedUsers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, page]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, tenantFilter, roleFilter, statusFilter]);

  function openCreateModal() {
    setEditingUser(null);
    const defaultRole =
      assignableRoles.find((r) => r.code === 'STAFF')?.code ||
      assignableRoles[0]?.code ||
      'STAFF';
    const defaultTenant =
      tenants.find((t) => t.id === tenantId)?.id || tenants[0]?.id || tenantId;
    setForm({
      ...EMPTY_FORM,
      tenantId: defaultTenant,
      role: defaultRole,
    });
    setShowCreatePassword(false);
    setFormError(null);
    setFormModalOpen(true);
  }

  function openEditModal(u: ErpUserRecord) {
    setEditingUser(u);
    const fallbackTenant =
      tenants.find((t) => t.id === u.tenantId)?.id || tenants[0]?.id || u.tenantId || tenantId;
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      tenantId: fallbackTenant,
      role: u.role,
      status: u.status,
      department: u.department || '',
      phone: u.phone || '',
      notes: u.notes || '',
    });
    setFormError(null);
    setFormModalOpen(true);
  }

  async function handleSubmitUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    if (name.length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.');
      return;
    }

    if (!editingUser) {
      if (!email || !email.includes('@')) {
        setFormError('Masukkan alamat email yang valid.');
        return;
      }
      if (form.password.length < 6) {
        setFormError('Kata sandi minimal 6 karakter.');
        return;
      }
    }

    if (!form.tenantId) {
      setFormError('Pilih Tenant tujuan terlebih dahulu.');
      return;
    }

    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      if (editingUser) {
        await api.put(`/api/access-control/users/${editingUser.id}`, {
          name,
          tenantId: form.tenantId,
          role: form.role,
          status: form.status,
          department: form.department.trim(),
          phone: form.phone.trim(),
          notes: form.notes.trim(),
        });
        setToast({ tone: 'success', message: `Data pengguna ${name} berhasil diperbarui.` });
      } else {
        await api.post('/api/access-control/users', {
          name,
          email,
          password: form.password,
          tenantId: form.tenantId,
          role: form.role,
          status: form.status,
          department: form.department.trim(),
          phone: form.phone.trim(),
          notes: form.notes.trim(),
        });
        setToast({ tone: 'success', message: `Akun pengguna ${name} berhasil dibuat.` });
      }
      setFormModalOpen(false);
      await loadData();
      onUserUpdated?.();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan data pengguna.');
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);

    if (newPassword.length < 6) {
      setResetError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.post(`/api/access-control/users/${resetTarget.id}/reset-password`, {
        newPassword,
        revokeSessions: revokeSessionsOnReset,
      });
      setToast({
        tone: 'success',
        message: `Kata sandi untuk ${resetTarget.name} berhasil direset.`,
      });
      setResetTarget(null);
      setNewPassword('');
      setConfirmPassword('');
      await loadData();
    } catch (err: any) {
      setResetError(err?.message || 'Gagal mereset kata sandi.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmRevokeSessions() {
    if (!revokeTarget) return;
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.post(`/api/access-control/users/${revokeTarget.id}/revoke-sessions`, {});
      setToast({
        tone: 'success',
        message: `Semua sesi aktif untuk ${revokeTarget.name} telah dicabut.`,
      });
      setRevokeTarget(null);
      await loadData();
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal mencabut sesi pengguna.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.del(`/api/access-control/users/${deleteTarget.id}`);
      setToast({
        tone: 'success',
        message: `Akun pengguna ${deleteTarget.name} berhasil dihapus.`,
      });
      setDeleteTarget(null);
      await loadData();
      onUserUpdated?.();
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal menghapus pengguna.',
      });
    } finally {
      setSaving(false);
    }
  }

  const columns: DataColumn<ErpUserRecord>[] = [
    {
      key: 'user',
      header: 'Pengguna',
      render: (row) => {
        const isSelf = Boolean(currentUserId && row.id === currentUserId);
        return (
          <div className="flex items-center gap-3 min-w-[210px]">
            <div className="w-8 h-8 rounded-full bg-[#E6F4FA] text-[#0D5C7A] border border-sky-200 text-[11px] font-bold flex items-center justify-center shrink-0">
              {getInitials(row.name)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-900 truncate">{row.name}</span>
                {isSelf && (
                  <span className="text-[10px] font-semibold text-[#0D5C7A] bg-[#E6F4FA] px-1.5 py-0.5 rounded border border-sky-200">
                    Anda
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">{row.email}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'tenant',
      header: 'Tenant Tujuan',
      render: (row) => {
        const t = tenantMap.get(row.tenantId);
        return t ? (
          <div className="space-y-0.5 min-w-[140px]">
            <CodeBadge code={t.tenantCode} />
            <p className="text-[11px] text-slate-600 truncate max-w-[170px]">{t.tenantName}</p>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400 font-mono-tabular">
            {row.tenantId || '-'}
          </span>
        );
      },
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <div className="space-y-0.5">
          <CodeBadge code={row.role} />
          {roleNameMap.get(row.role) && (
            <p className="text-[11px] text-slate-500 truncate max-w-[160px]">
              {roleNameMap.get(row.role)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Departemen & Kontak',
      render: (row) => (
        <div className="text-xs min-w-[140px]">
          <p className="font-medium text-slate-800">{row.department || '-'}</p>
          <p className="text-[11px] text-slate-500 font-mono-tabular">{row.phone || '-'}</p>
        </div>
      ),
    },
    {
      key: 'sessions',
      header: 'Sesi Aktif',
      align: 'center',
      mono: true,
      render: (row) => (
        <span className="font-mono-tabular font-semibold text-slate-700">
          {row.activeSessions}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) =>
        row.status === 'ACTIVE' ? (
          <StatusBadge label="Aktif" tone="success" />
        ) : (
          <StatusBadge label="Ditangguhkan" tone="danger" />
        ),
    },
    {
      key: 'createdAt',
      header: 'Terdaftar',
      mono: true,
      render: (row) => (
        <span className="text-[11px] text-slate-500 font-mono-tabular whitespace-nowrap">
          {formatShortDate(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => {
        const isSelf = Boolean(currentUserId && row.id === currentUserId);
        const restrictedSuperAdmin = row.role === 'SUPER_ADMIN' && userRole !== 'SUPER_ADMIN';

        if (!canManage) {
          return <span className="text-[11px] text-slate-400">Hanya Baca</span>;
        }

        return (
          <div className="inline-flex items-center justify-end gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={restrictedSuperAdmin}
              title={
                restrictedSuperAdmin
                  ? 'Hanya SUPER_ADMIN yang dapat mengubah akun ini'
                  : 'Edit Pengguna'
              }
              onClick={() => openEditModal(row)}
              leftIcon={<Edit3 className="w-3.5 h-3.5" />}
            >
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={restrictedSuperAdmin}
              title={
                restrictedSuperAdmin
                  ? 'Hanya SUPER_ADMIN yang dapat mereset sandi akun ini'
                  : 'Reset Kata Sandi'
              }
              onClick={() => {
                setResetTarget(row);
                setNewPassword('');
                setConfirmPassword('');
                setShowResetPassword(false);
                setRevokeSessionsOnReset(!isSelf);
                setResetError(null);
              }}
              leftIcon={<KeyRound className="w-3.5 h-3.5" />}
            >
              Sandi
            </Button>
            {row.activeSessions > 0 && !isSelf && (
              <Button
                variant="outline"
                size="sm"
                disabled={restrictedSuperAdmin}
                title="Cabut semua sesi aktif"
                onClick={() => setRevokeTarget(row)}
                leftIcon={<LogOut className="w-3.5 h-3.5" />}
              >
                Cabut Sesi
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={isSelf || restrictedSuperAdmin}
              title={
                isSelf
                  ? 'Tidak dapat menghapus akun yang sedang digunakan'
                  : restrictedSuperAdmin
                  ? 'Hanya SUPER_ADMIN yang dapat menghapus akun ini'
                  : 'Hapus Pengguna'
              }
              onClick={() => setDeleteTarget(row)}
              className="text-rose-600 hover:text-rose-700 hover:border-rose-200"
              aria-label={`Hapus ${row.name}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        );
      },
    },
  ];

  if (!canRead) {
    return (
      <div className="space-y-5">
        <PageHeader
          breadcrumbs={['Platform', 'Manajemen Pengguna']}
          title="Manajemen Pengguna"
          subtitle="Kelola akun pengguna, penugasan role, dan status akses ke sistem Zyvora Enterprise ERP."
        />
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">Khusus Super Admin</p>
          <p className="text-xs text-slate-500 mt-1">
            Menu Manajemen Pengguna hanya dapat diakses oleh pengguna dengan role{' '}
            <span className="font-mono-tabular font-semibold">SUPER_ADMIN</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Platform', 'Manajemen Pengguna']}
        title="Manajemen Pengguna"
        subtitle="Kelola akun login Better Auth lintas tenant, penugasan peran (role), status aktif, dan kontrol sesi pengguna."
      />

      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'success'}
        onClose={() => setToast(null)}
      />

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <Tabs
          activeTab={statusFilter}
          onChange={(val) => setStatusFilter(val as 'ALL' | 'ACTIVE' | 'SUSPENDED')}
          tabs={[
            { id: 'ALL', label: 'Semua', count: metrics.total },
            { id: 'ACTIVE', label: 'Aktif', count: metrics.active },
            { id: 'SUSPENDED', label: 'Ditangguhkan', count: metrics.suspended },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <TextInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, email, tenant..."
              className="pl-8"
            />
          </div>
          <div className="w-44">
            <SelectInput
              value={tenantFilter}
              onChange={(e) => setTenantFilter(e.target.value)}
              aria-label="Filter Tenant"
            >
              <option value="ALL">Semua Tenant</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tenantCode} — {t.tenantName}
                </option>
              ))}
            </SelectInput>
          </div>
          <div className="w-44">
            <SelectInput
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter Role"
            >
              <option value="ALL">Semua Role</option>
              {roles.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} — {r.name}
                </option>
              ))}
            </SelectInput>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canManage && (
          <Button
            variant="primary"
            onClick={openCreateModal}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Tambah Pengguna
          </Button>
        )}
        <Button
          variant="outline"
          loading={loading}
          onClick={() => void loadData()}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Muat Ulang
        </Button>
      </div>

      {/* Table */}
      <DataTable
        data={pagedUsers}
        columns={columns}
        rowKey={(row) => row.id}
        loading={loading}
        page={page}
        pageSize={pageSize}
        totalItems={filteredUsers.length}
        onPageChange={setPage}
        emptyTitle="Tidak ada pengguna yang cocok"
        emptyDescription="Ubah kata kunci pencarian atau tambahkan pengguna baru untuk memulai."
        emptyActionLabel={canManage ? 'Tambah Pengguna' : undefined}
        onEmptyAction={canManage ? openCreateModal : undefined}
      />

      {/* Create / Edit Modal */}
      <Modal
        open={formModalOpen}
        onClose={() => !saving && setFormModalOpen(false)}
        title={editingUser ? `Edit Pengguna — ${editingUser.name}` : 'Tambah Pengguna Baru'}
        subtitle={
          editingUser
            ? 'Perbarui peran akses, status aktif, dan informasi kontak pengguna.'
            : 'Akun baru akan didaftarkan langsung ke Better Auth & database Supabase.'
        }
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setFormModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="user-form"
              variant="primary"
              size="sm"
              loading={saving}
            >
              {editingUser ? 'Simpan Perubahan' : 'Buat Akun Pengguna'}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSubmitUser} className="space-y-4">
          {formError && <ToastBanner message={formError} tone="error" />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Nama Lengkap" required>
              <TextInput
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Contoh: Budi Santoso"
                required
              />
            </FormField>

            <FormField
              label="Email Login"
              required
              hint={editingUser ? 'Email login tidak dapat diubah.' : undefined}
            >
              <TextInput
                type="email"
                value={form.email}
                disabled={Boolean(editingUser)}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="nama@perusahaan.co.id"
                required
              />
            </FormField>

            {!editingUser && (
              <FormField
                label="Kata Sandi Awal"
                required
                hint="Minimal 6 karakter. Pengguna dapat menggantinya setelah login."
                className="sm:col-span-2"
              >
                <div className="relative">
                  <TextInput
                    type={showCreatePassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Masukkan kata sandi awal"
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showCreatePassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  >
                    {showCreatePassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </FormField>
            )}

            <FormField
              label="Tenant Tujuan"
              required
              hint="Menentukan organisasi tenant tempat akun pengguna ini bernaung."
              className="sm:col-span-2"
            >
              <SelectInput
                value={form.tenantId}
                onChange={(e) => setForm((f) => ({ ...f, tenantId: e.target.value }))}
                required
              >
                {tenants.length === 0 && (
                  <option value={tenantId}>Tenant Default</option>
                )}
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tenantCode} — {t.tenantName} ({t.packageCode})
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField label="Role Akses" required>
              <SelectInput
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              >
                {assignableRoles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              label="Status Akun"
              required
              hint={
                editingUser?.id === currentUserId
                  ? 'Anda tidak dapat menangguhkan akun Anda sendiri.'
                  : 'Akun ditangguhkan akan langsung ter-logout.'
              }
            >
              <SelectInput
                value={form.status}
                disabled={editingUser?.id === currentUserId}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as 'ACTIVE' | 'SUSPENDED',
                  }))
                }
              >
                <option value="ACTIVE">ACTIVE (Aktif)</option>
                <option value="SUSPENDED">SUSPENDED (Ditangguhkan)</option>
              </SelectInput>
            </FormField>

            <FormField label="Departemen">
              <TextInput
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                placeholder="Contoh: Keuangan, Operasional"
              />
            </FormField>

            <FormField label="No. Telepon / WhatsApp">
              <TextInput
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="0812xxxxxxxx"
                mono
              />
            </FormField>

            <FormField label="Catatan Internal" className="sm:col-span-2">
              <TextareaInput
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Catatan jabatan atau pembatasan akses tambahan..."
              />
            </FormField>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => !saving && setResetTarget(null)}
        title="Reset Kata Sandi Pengguna"
        subtitle={
          resetTarget
            ? `Tetapkan kata sandi baru untuk ${resetTarget.name} (${resetTarget.email}).`
            : undefined
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setResetTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="reset-password-form"
              variant="primary"
              size="sm"
              loading={saving}
            >
              Simpan Kata Sandi Baru
            </Button>
          </>
        }
      >
        <form id="reset-password-form" onSubmit={handleResetPassword} className="space-y-4">
          {resetError && <ToastBanner message={resetError} tone="error" />}

          <FormField label="Kata Sandi Baru" required hint="Minimal 6 karakter.">
            <div className="relative">
              <TextInput
                type={showResetPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Masukkan kata sandi baru"
                className="pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowResetPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                aria-label={showResetPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
              >
                {showResetPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </FormField>

          <FormField label="Konfirmasi Kata Sandi Baru" required>
            <TextInput
              type={showResetPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi baru"
              required
            />
          </FormField>

          {resetTarget?.id !== currentUserId && (
            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={revokeSessionsOnReset}
                onChange={(e) => setRevokeSessionsOnReset(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#0D5C7A]"
              />
              <span>Cabut semua sesi login aktif agar pengguna masuk ulang dengan sandi baru.</span>
            </label>
          )}
        </form>
      </Modal>

      {/* Revoke Sessions Modal */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => !saving && setRevokeTarget(null)}
        title="Cabut Semua Sesi Aktif"
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setRevokeTarget(null)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={saving}
              onClick={handleConfirmRevokeSessions}
            >
              Cabut Sesi Sekarang
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600 leading-relaxed">
          Semua perangkat yang sedang login menggunakan akun{' '}
          <span className="font-semibold text-slate-900">{revokeTarget?.name}</span> (
          <span className="font-mono-tabular">{revokeTarget?.email}</span>) akan langsung keluar
          dan diminta login ulang.
        </p>
      </Modal>

      {/* Delete User Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !saving && setDeleteTarget(null)}
        title="Hapus Akun Pengguna"
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={saving}
              onClick={handleConfirmDelete}
            >
              Hapus Permanen
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600 leading-relaxed">
          Apakah Anda yakin ingin menghapus akun{' '}
          <span className="font-semibold text-slate-900">{deleteTarget?.name}</span> (
          <span className="font-mono-tabular">{deleteTarget?.email}</span>)? Semua sesi dan
          kredensial login akun ini akan dihapus dari Better Auth & database.
        </p>
      </Modal>
    </div>
  );
}
