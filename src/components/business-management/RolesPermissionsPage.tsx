import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Eye,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Square,
  Trash2,
} from 'lucide-react';
import {
  Button,
  CheckboxField,
  CodeBadge,
  FormField,
  Modal,
  PageHeader,
  SelectInput,
  StatusBadge,
  Tabs,
  TextareaInput,
  TextInput,
  ToastBanner,
} from '../ui';
import { createApiClient } from '../../lib/api';
import { navSectionManifest } from '../../config/navigationManifest';
import type {
  ErpRoleRecord,
  PermissionCatalogGroup,
  PermissionCatalogItem,
  UserRole,
} from '../../types/erp';

type CrudAction = 'create' | 'read' | 'update' | 'delete';

const CRUD_ACTIONS: CrudAction[] = ['create', 'read', 'update', 'delete'];

const SUPER_ADMIN_CORE_SET = new Set([
  'business_profile:read',
  'business_profile:update',
  'business_profile:manage_code',
  'business_profile:manage_status',
  'audit_log:read',
  'org_structure:read',
  'org_structure:create_business',
  'org_structure:manage_relations',
  'users:read',
  'users:manage',
  'roles:read',
  'roles:manage',
  'platform:dashboard',
  'platform:tenants',
  'platform:packages',
  'platform:settings',
]);

function isCoreSuperAdminPermission(code: string): boolean {
  return SUPER_ADMIN_CORE_SET.has(code) || code.startsWith('menu:platform-');
}

interface MenuCrudRow {
  menuId: string;
  menuLabel: string;
  actions: Partial<Record<CrudAction, PermissionCatalogItem>>;
}

interface MenuCrudModuleGroup {
  moduleId: string;
  moduleLabel: string;
  rows: MenuCrudRow[];
}

const MENU_LABEL_MAP = (() => {
  const map = new Map<string, string>();
  for (const sec of navSectionManifest) {
    for (const grp of sec.groups) {
      if (grp.page) {
        map.set(grp.page, grp.label);
      }
      if (grp.children) {
        for (const child of grp.children) {
          map.set(child.id, child.label);
        }
      }
    }
  }
  return map;
})();

function deriveMenuLabel(menuId: string, item?: PermissionCatalogItem): string {
  const fromManifest = MENU_LABEL_MAP.get(menuId);
  if (fromManifest) return fromManifest;
  if (item?.label) {
    const idx = item.label.indexOf(' — ');
    if (idx > 0) return item.label.slice(0, idx);
    return item.label;
  }
  return menuId;
}

interface RolesPermissionsPageProps {
  tenantId: string;
  businessId: string;
  currentUserRole: UserRole;
  permissions: string[];
  onPermissionsChanged?: () => void;
}

export function RolesPermissionsPage({
  tenantId,
  businessId,
  currentUserRole,
  onPermissionsChanged,
}: RolesPermissionsPageProps) {
  const canRead = currentUserRole === 'SUPER_ADMIN';
  const canManage = currentUserRole === 'SUPER_ADMIN';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [roles, setRoles] = useState<ErpRoleRecord[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogGroup[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  // Editable draft for selected role
  const [draftName, setDraftName] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftPermissions, setDraftPermissions] = useState<Set<string>>(new Set());
  const [permSearch, setPermSearch] = useState('');
  const [matrixTab, setMatrixTab] = useState<'matrix' | 'system'>('matrix');

  // Create Role Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [copyFromRole, setCopyFromRole] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Delete Role Modal
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const loadData = useCallback(
    async (preferCode?: string) => {
      if (!canRead) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const api = createApiClient(tenantId, businessId);
        const [rolesRes, catalogRes] = await Promise.all([
          api.get<{ data: ErpRoleRecord[] }>('/api/access-control/roles'),
          api.get<{ data: PermissionCatalogGroup[] }>('/api/access-control/permissions-catalog'),
        ]);
        const nextRoles = Array.isArray(rolesRes?.data) ? rolesRes.data : [];
        const nextCatalog = Array.isArray(catalogRes?.data) ? catalogRes.data : [];
        setRoles(nextRoles);
        setCatalog(nextCatalog);

        const targetCode =
          preferCode && nextRoles.some((r) => r.code === preferCode)
            ? preferCode
            : selectedCode && nextRoles.some((r) => r.code === selectedCode)
            ? selectedCode
            : nextRoles[0]?.code || '';
        setSelectedCode(targetCode);
      } catch (err: any) {
        setToast({
          tone: 'error',
          message: err?.message || 'Gagal memuat data role dan permission.',
        });
      } finally {
        setLoading(false);
      }
    },
    [tenantId, businessId, canRead, selectedCode]
  );

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, businessId, canRead]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.code === selectedCode) ?? null,
    [roles, selectedCode]
  );

  useEffect(() => {
    if (!selectedRole) return;
    setDraftName(selectedRole.name);
    setDraftDescription(selectedRole.description);
    setDraftPermissions(new Set(selectedRole.permissions));
  }, [selectedRole]);

  const allPermissionCount = useMemo(
    () => catalog.reduce((sum, g) => sum + g.permissions.length, 0),
    [catalog]
  );

  const isEditingSuperAdmin = selectedRole?.code === 'SUPER_ADMIN';
  const isLockedForActor =
    !canManage || (isEditingSuperAdmin && currentUserRole !== 'SUPER_ADMIN');

  const isDirty = useMemo(() => {
    if (!selectedRole) return false;
    if (draftName.trim() !== selectedRole.name) return true;
    if (draftDescription.trim() !== selectedRole.description) return true;
    if (draftPermissions.size !== selectedRole.permissions.length) return true;
    for (const p of selectedRole.permissions) {
      if (!draftPermissions.has(p)) return true;
    }
    return false;
  }, [selectedRole, draftName, draftDescription, draftPermissions]);

  const { menuGroups, systemGroups, menuActiveCount, systemActiveCount, menuTotalCount, systemTotalCount } =
    useMemo(() => {
      const mGroups: MenuCrudModuleGroup[] = [];
      const sGroups: PermissionCatalogGroup[] = [];
      let mActive = 0;
      let mTotal = 0;
      let sActive = 0;
      let sTotal = 0;

      for (const group of catalog) {
        const menuRowMap = new Map<string, MenuCrudRow>();
        const sysItems: PermissionCatalogItem[] = [];

        for (const perm of group.permissions) {
          const isAutoMenu = perm.source === 'AUTO_MENU' || perm.code.startsWith('menu:');
          if (isAutoMenu) {
            const match = /^menu:(.+):(create|read|update|delete)$/.exec(perm.code);
            const menuId = perm.menuId || match?.[1] || '';
            const action = (perm.crudAction || match?.[2]) as CrudAction | undefined;
            if (menuId && action) {
              mTotal += 1;
              if (draftPermissions.has(perm.code)) mActive += 1;
              let row = menuRowMap.get(menuId);
              if (!row) {
                row = {
                  menuId,
                  menuLabel: deriveMenuLabel(menuId, perm),
                  actions: {},
                };
                menuRowMap.set(menuId, row);
              }
              row.actions[action] = perm;
              continue;
            }
          }
          sTotal += 1;
          if (draftPermissions.has(perm.code)) sActive += 1;
          sysItems.push(perm);
        }

        if (menuRowMap.size > 0) {
          mGroups.push({
            moduleId: group.moduleId,
            moduleLabel: group.moduleLabel,
            rows: Array.from(menuRowMap.values()),
          });
        }
        if (sysItems.length > 0) {
          sGroups.push({
            moduleId: group.moduleId,
            moduleLabel: group.moduleLabel,
            permissions: sysItems,
          });
        }
      }

      return {
        menuGroups: mGroups,
        systemGroups: sGroups,
        menuActiveCount: mActive,
        systemActiveCount: sActive,
        menuTotalCount: mTotal,
        systemTotalCount: sTotal,
      };
    }, [catalog, draftPermissions]);

  const filteredMenuGroups = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    if (!q) return menuGroups;
    return menuGroups
      .map((group) => {
        if (group.moduleLabel.toLowerCase().includes(q)) return group;
        const rows = group.rows.filter(
          (r) =>
            r.menuLabel.toLowerCase().includes(q) ||
            r.menuId.toLowerCase().includes(q)
        );
        return { ...group, rows };
      })
      .filter((g) => g.rows.length > 0);
  }, [menuGroups, permSearch]);

  const filteredSystemGroups = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    if (!q) return systemGroups;
    return systemGroups
      .map((group) => {
        if (group.moduleLabel.toLowerCase().includes(q)) return group;
        const items = group.permissions.filter(
          (p) =>
            p.label.toLowerCase().includes(q) ||
            p.code.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q)
        );
        return { ...group, permissions: items };
      })
      .filter((g) => g.permissions.length > 0);
  }, [systemGroups, permSearch]);

  function toggleMenuCrudAction(row: MenuCrudRow, action: CrudAction, checked: boolean) {
    if (isLockedForActor) return;
    const targetPerm = row.actions[action];
    if (!targetPerm) return;
    if (isEditingSuperAdmin && isCoreSuperAdminPermission(targetPerm.code) && !checked) {
      return;
    }

    setDraftPermissions((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(targetPerm.code);
        // Auto-rule: checking C, U, or D automatically enables R (Read)
        if (action !== 'read' && row.actions.read) {
          next.add(row.actions.read.code);
        }
      } else {
        next.delete(targetPerm.code);
        // Auto-rule: unchecking R (Read) clears C, U, and D on that menu
        if (action === 'read') {
          for (const act of ['create', 'update', 'delete'] as const) {
            const p = row.actions[act];
            if (p && !(isEditingSuperAdmin && isCoreSuperAdminPermission(p.code))) {
              next.delete(p.code);
            }
          }
        }
      }
      return next;
    });
  }

  function applyRowPreset(row: MenuCrudRow, preset: 'all' | 'read_only' | 'clear') {
    if (isLockedForActor) return;
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      for (const act of CRUD_ACTIONS) {
        const perm = row.actions[act];
        if (!perm) continue;
        const locked = isEditingSuperAdmin && isCoreSuperAdminPermission(perm.code);
        if (preset === 'all') {
          next.add(perm.code);
        } else if (preset === 'read_only') {
          if (act === 'read') {
            next.add(perm.code);
          } else if (!locked) {
            next.delete(perm.code);
          }
        } else {
          if (!locked) next.delete(perm.code);
        }
      }
      return next;
    });
  }

  function applyModuleMenuPreset(
    group: MenuCrudModuleGroup,
    preset: 'all' | 'read_only' | 'clear'
  ) {
    if (isLockedForActor) return;
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      for (const row of group.rows) {
        for (const act of CRUD_ACTIONS) {
          const perm = row.actions[act];
          if (!perm) continue;
          const locked = isEditingSuperAdmin && isCoreSuperAdminPermission(perm.code);
          if (preset === 'all') {
            next.add(perm.code);
          } else if (preset === 'read_only') {
            if (act === 'read') {
              next.add(perm.code);
            } else if (!locked) {
              next.delete(perm.code);
            }
          } else {
            if (!locked) next.delete(perm.code);
          }
        }
      }
      return next;
    });
  }

  function togglePermission(code: string, checked: boolean) {
    if (isLockedForActor) return;
    if (isEditingSuperAdmin && isCoreSuperAdminPermission(code) && !checked) {
      return;
    }
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(code);
      } else {
        next.delete(code);
      }
      return next;
    });
  }

  function selectAllInSystemGroup(group: PermissionCatalogGroup) {
    if (isLockedForActor) return;
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      for (const item of group.permissions) {
        next.add(item.code);
      }
      return next;
    });
  }

  function clearSystemGroup(group: PermissionCatalogGroup) {
    if (isLockedForActor) return;
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      for (const item of group.permissions) {
        if (isEditingSuperAdmin && isCoreSuperAdminPermission(item.code)) continue;
        next.delete(item.code);
      }
      return next;
    });
  }

  async function handleSaveRole() {
    if (!selectedRole || isLockedForActor) return;
    const name = draftName.trim();
    if (!name) {
      setToast({ tone: 'error', message: 'Nama role tidak boleh kosong.' });
      return;
    }

    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.put(`/api/access-control/roles/${selectedRole.code}`, {
        name,
        description: draftDescription.trim(),
        permissions: Array.from(draftPermissions),
      });
      setToast({
        tone: 'success',
        message: `Role ${selectedRole.code} (${name}) berhasil diperbarui.`,
      });
      await loadData(selectedRole.code);
      onPermissionsChanged?.();
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal menyimpan perubahan role.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    const sanitizedCode = newCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    const name = newName.trim();
    if (sanitizedCode.length < 2 || sanitizedCode.length > 40) {
      setCreateError('Kode role wajib 2–40 karakter huruf/angka.');
      return;
    }
    if (!name) {
      setCreateError('Nama role wajib diisi.');
      return;
    }

    const template = copyFromRole ? roles.find((r) => r.code === copyFromRole) : null;
    const initialPermissions = template ? [...template.permissions] : ['menu:dashboard:read'];

    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      const res = await api.post<{ data: ErpRoleRecord }>('/api/access-control/roles', {
        code: sanitizedCode,
        name,
        description: newDescription.trim(),
        permissions: initialPermissions,
      });
      const createdCode = res?.data?.code || sanitizedCode;
      setToast({
        tone: 'success',
        message: `Role kustom ${createdCode} berhasil dibuat.`,
      });
      setCreateModalOpen(false);
      setNewCode('');
      setNewName('');
      setNewDescription('');
      setCopyFromRole('');
      await loadData(createdCode);
      onPermissionsChanged?.();
    } catch (err: any) {
      setCreateError(err?.message || 'Gagal membuat role baru.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRole() {
    if (!selectedRole || selectedRole.isSystem || selectedRole.userCount > 0) return;
    setSaving(true);
    try {
      const api = createApiClient(tenantId, businessId);
      await api.del(`/api/access-control/roles/${selectedRole.code}`);
      setToast({
        tone: 'success',
        message: `Role ${selectedRole.code} berhasil dihapus.`,
      });
      setDeleteConfirmOpen(false);
      await loadData();
      onPermissionsChanged?.();
    } catch (err: any) {
      setToast({
        tone: 'error',
        message: err?.message || 'Gagal menghapus role.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (!canRead) {
    return (
      <div className="space-y-5">
        <PageHeader
          breadcrumbs={['Platform', 'Manajemen Akses']}
          title="Manajemen Akses"
          subtitle="Konfigurasi peran pengguna dan matriks hak akses CRUD setiap menu Zyvora ERP."
        />
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">Khusus Super Admin</p>
          <p className="text-xs text-slate-500 mt-1">
            Menu Manajemen Akses hanya dapat diakses oleh pengguna dengan role{' '}
            <span className="font-mono-tabular font-semibold">SUPER_ADMIN</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader breadcrumbs={['Platform', 'Manajemen Akses']} />

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-start gap-2">
        {canManage && (
          <Button
            variant="primary"
            onClick={() => {
              setCreateError(null);
              setCreateModalOpen(true);
            }}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Tambah Role
          </Button>
        )}
        <Button
          variant="outline"
          loading={loading}
          onClick={() => void loadData(selectedCode)}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Muat Ulang
        </Button>
      </div>

      <ToastBanner
        message={toast?.message ?? null}
        tone={toast?.tone ?? 'success'}
        onClose={() => setToast(null)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Role List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Daftar Role ({roles.length})
            </h2>
            <span className="text-[11px] text-slate-400 font-mono-tabular">
              {allPermissionCount} Izin
            </span>
          </div>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {roles.map((r) => {
                const active = r.code === selectedCode;
                return (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => setSelectedCode(r.code)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors space-y-1.5 ${
                      active
                        ? 'bg-[#EFF8FC] border-[#0D5C7A]/40'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <CodeBadge code={r.code} />
                      <StatusBadge
                        label={r.isSystem ? 'Sistem' : 'Kustom'}
                        tone={r.isSystem ? 'info' : 'neutral'}
                      />
                    </div>
                    <p className="text-xs font-bold text-slate-900 truncate">{r.name}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono-tabular">
                      <span>{r.userCount} pengguna</span>
                      <span>{r.permissions.length} izin</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Role Details & Permission Matrix */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedRole ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              Pilih salah satu role di sebelah kiri untuk melihat atau mengubah hak aksesnya.
            </div>
          ) : (
            <>
              {/* Role Header & Metadata */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#0D5C7A]" />
                      <CodeBadge code={selectedRole.code} />
                      <StatusBadge
                        label={selectedRole.isSystem ? 'Role Bawaan Sistem' : 'Role Kustom'}
                        tone={selectedRole.isSystem ? 'info' : 'neutral'}
                      />
                    </div>
                    <p className="text-xs text-slate-500">
                      Digunakan oleh{' '}
                      <span className="font-mono-tabular font-semibold text-slate-700">
                        {selectedRole.userCount}
                      </span>{' '}
                      pengguna &middot;{' '}
                      <span className="font-mono-tabular font-semibold text-slate-700">
                        {draftPermissions.size} / {allPermissionCount}
                      </span>{' '}
                      izin aktif
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {!selectedRole.isSystem && canManage && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={selectedRole.userCount > 0 || saving}
                        title={
                          selectedRole.userCount > 0
                            ? 'Pindahkan semua pengguna dari role ini sebelum menghapus'
                            : 'Hapus Role Kustom'
                        }
                        onClick={() => setDeleteConfirmOpen(true)}
                        className="text-rose-600 hover:text-rose-700 hover:border-rose-200"
                        leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                      >
                        Hapus Role
                      </Button>
                    )}
                    {canManage && (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isLockedForActor || !isDirty}
                        loading={saving}
                        onClick={handleSaveRole}
                        leftIcon={<Save className="w-3.5 h-3.5" />}
                      >
                        Simpan Perubahan
                      </Button>
                    )}
                  </div>
                </div>

                {isEditingSuperAdmin && currentUserRole !== 'SUPER_ADMIN' && (
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      Hanya pengguna dengan role <strong>SUPER_ADMIN</strong> yang dapat mengubah
                      detail dan hak akses role SUPER_ADMIN.
                    </span>
                  </div>
                )}

                {isEditingSuperAdmin && currentUserRole === 'SUPER_ADMIN' && (
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-[#0D5C7A]">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      Izin inti sistem (Profil Bisnis, Struktur Organisasi, Pengguna, dan Role)
                      dikunci agar administrator tidak terkunci dari sistem.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField label="Nama Role" required>
                    <TextInput
                      value={draftName}
                      disabled={isLockedForActor}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="Nama role..."
                    />
                  </FormField>
                  <FormField label="Deskripsi Singkat">
                    <TextInput
                      value={draftDescription}
                      disabled={isLockedForActor}
                      onChange={(e) => setDraftDescription(e.target.value)}
                      placeholder="Ringkasan tanggung jawab role ini..."
                    />
                  </FormField>
                </div>
              </div>

              {/* Permission Matrix */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Matriks Hak Akses Menu &amp; Sistem</h3>
                    <p className="text-xs text-slate-500">
                      Atur izin C (Tambah), R (Lihat), U (Ubah), D (Hapus) per menu untuk role{' '}
                      <span className="font-mono-tabular font-semibold">{selectedRole.code}</span>.
                      Mengaktifkan C/U/D otomatis menyertakan R.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <TextInput
                      value={permSearch}
                      onChange={(e) => setPermSearch(e.target.value)}
                      placeholder="Cari modul atau nama menu..."
                      className="pl-8"
                    />
                  </div>
                </div>

                <Tabs
                  variant="underline"
                  activeTab={matrixTab}
                  onChange={(id) => setMatrixTab(id as 'matrix' | 'system')}
                  tabs={[
                    {
                      id: 'matrix',
                      label: 'Matriks Menu (CRUD)',
                      count: menuActiveCount,
                    },
                    {
                      id: 'system',
                      label: 'Izin Khusus & Sistem',
                      count: systemActiveCount,
                    },
                  ]}
                />

                {matrixTab === 'matrix' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        Aktif: <strong className="font-mono-tabular text-slate-700">{menuActiveCount}</strong> /{' '}
                        <span className="font-mono-tabular">{menuTotalCount}</span> hak CRUD menu
                      </span>
                      <span>
                        C = Tambah &middot; R = Lihat (buka menu) &middot; U = Ubah/Proses &middot; D = Hapus/Void
                      </span>
                    </div>

                    {filteredMenuGroups.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                        Tidak ada menu yang cocok dengan pencarian &ldquo;{permSearch}&rdquo;.
                      </div>
                    ) : (
                      filteredMenuGroups.map((group) => {
                        const groupTotal = group.rows.reduce(
                          (acc, row) => acc + CRUD_ACTIONS.filter((a) => Boolean(row.actions[a])).length,
                          0
                        );
                        const groupSelected = group.rows.reduce(
                          (acc, row) =>
                            acc +
                            CRUD_ACTIONS.filter(
                              (a) => row.actions[a] && draftPermissions.has(row.actions[a]!.code)
                            ).length,
                          0
                        );

                        return (
                          <div
                            key={group.moduleId}
                            className="border border-slate-200 rounded-lg overflow-hidden"
                          >
                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  {group.moduleLabel}
                                </span>
                                <span className="text-[11px] font-mono-tabular text-slate-500">
                                  ({groupSelected}/{groupTotal})
                                </span>
                              </div>
                              {!isLockedForActor && (
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                  <button
                                    type="button"
                                    onClick={() => applyModuleMenuPreset(group, 'all')}
                                    className="inline-flex items-center gap-1 text-[#0D5C7A] hover:underline whitespace-nowrap"
                                  >
                                    <CheckSquare className="w-3 h-3" />
                                    Semua CRUD
                                  </button>
                                  <span className="text-slate-300">&middot;</span>
                                  <button
                                    type="button"
                                    onClick={() => applyModuleMenuPreset(group, 'read_only')}
                                    className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0D5C7A] hover:underline whitespace-nowrap"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Hanya Read
                                  </button>
                                  <span className="text-slate-300">&middot;</span>
                                  <button
                                    type="button"
                                    onClick={() => applyModuleMenuPreset(group, 'clear')}
                                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 hover:underline whitespace-nowrap"
                                  >
                                    <Square className="w-3 h-3" />
                                    Kosongkan
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="overflow-x-auto bg-white">
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-semibold text-slate-500">
                                    <th className="py-2 px-4 min-w-[200px]">Menu</th>
                                    <th className="py-2 px-2 text-center w-14">C</th>
                                    <th className="py-2 px-2 text-center w-14">R</th>
                                    <th className="py-2 px-2 text-center w-14">U</th>
                                    <th className="py-2 px-2 text-center w-14">D</th>
                                    {!isLockedForActor && (
                                      <th className="py-2 px-4 text-right whitespace-nowrap">Preset Cepat</th>
                                    )}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                  {group.rows.map((row) => {
                                    const hasR = row.actions.read
                                      ? draftPermissions.has(row.actions.read.code)
                                      : false;
                                    const hasC = row.actions.create
                                      ? draftPermissions.has(row.actions.create.code)
                                      : false;
                                    const hasU = row.actions.update
                                      ? draftPermissions.has(row.actions.update.code)
                                      : false;
                                    const hasD = row.actions.delete
                                      ? draftPermissions.has(row.actions.delete.code)
                                      : false;
                                    const rowReadOnly = hasR && !hasC && !hasU && !hasD;

                                    return (
                                      <tr
                                        key={row.menuId}
                                        className="hover:bg-slate-50/70 transition-colors"
                                      >
                                        <td className="py-2.5 px-4">
                                          <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                              <p className="font-semibold text-slate-800 truncate">
                                                {row.menuLabel}
                                              </p>
                                              <p className="text-[11px] font-mono-tabular text-slate-400 truncate">
                                                {row.menuId}
                                                {rowReadOnly ? ' · Hanya Baca (R)' : ''}
                                              </p>
                                            </div>
                                          </div>
                                        </td>
                                        {CRUD_ACTIONS.map((action) => {
                                          const perm = row.actions[action];
                                          if (!perm) {
                                            return (
                                              <td key={action} className="py-2.5 px-2 text-center text-slate-300">
                                                —
                                              </td>
                                            );
                                          }
                                          const checked = draftPermissions.has(perm.code);
                                          const coreLocked =
                                            isEditingSuperAdmin && isCoreSuperAdminPermission(perm.code);
                                          const disabled = isLockedForActor || coreLocked;

                                          return (
                                            <td key={action} className="py-2.5 px-2 text-center">
                                              <button
                                                type="button"
                                                role="checkbox"
                                                aria-checked={checked}
                                                aria-label={`${row.menuLabel} ${action.toUpperCase()}`}
                                                disabled={disabled}
                                                onClick={() =>
                                                  toggleMenuCrudAction(row, action, !checked)
                                                }
                                                className={`inline-flex items-center justify-center w-6 h-6 rounded-md border transition-colors ${
                                                  checked
                                                    ? 'bg-[#0D5C7A] border-[#0D5C7A] text-white'
                                                    : 'bg-white border-slate-300 text-transparent hover:border-[#0D5C7A]/60'
                                                } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                              >
                                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                              </button>
                                            </td>
                                          );
                                        })}
                                        {!isLockedForActor && (
                                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                                              <button
                                                type="button"
                                                onClick={() => applyRowPreset(row, 'all')}
                                                className="text-[#0D5C7A] hover:underline"
                                              >
                                                Semua
                                              </button>
                                              <span className="text-slate-300">&middot;</span>
                                              <button
                                                type="button"
                                                onClick={() => applyRowPreset(row, 'read_only')}
                                                className="text-slate-600 hover:text-[#0D5C7A] hover:underline"
                                              >
                                                Hanya R
                                              </button>
                                              <span className="text-slate-300">&middot;</span>
                                              <button
                                                type="button"
                                                onClick={() => applyRowPreset(row, 'clear')}
                                                className="text-slate-400 hover:text-slate-700 hover:underline"
                                              >
                                                Kosong
                                              </button>
                                            </div>
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-[11px] text-slate-500">
                      Izin khusus non-menu (audit log, pengelolaan kode/status bisnis, administrasi
                      pengguna &amp; platform). Aktif:{' '}
                      <strong className="font-mono-tabular text-slate-700">{systemActiveCount}</strong> /{' '}
                      <span className="font-mono-tabular">{systemTotalCount}</span>.
                    </p>
                    {filteredSystemGroups.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                        Tidak ada izin sistem yang cocok dengan pencarian &ldquo;{permSearch}&rdquo;.
                      </div>
                    ) : (
                      filteredSystemGroups.map((group) => {
                        const selectedInGroup = group.permissions.filter((p) =>
                          draftPermissions.has(p.code)
                        ).length;

                        return (
                          <div
                            key={group.moduleId}
                            className="border border-slate-200 rounded-lg overflow-hidden"
                          >
                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  {group.moduleLabel}
                                </span>
                                <span className="text-[11px] font-mono-tabular text-slate-500">
                                  ({selectedInGroup}/{group.permissions.length})
                                </span>
                              </div>
                              {!isLockedForActor && (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => selectAllInSystemGroup(group)}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D5C7A] hover:underline"
                                  >
                                    <CheckSquare className="w-3 h-3" />
                                    Pilih Semua
                                  </button>
                                  <span className="text-slate-300">|</span>
                                  <button
                                    type="button"
                                    onClick={() => clearSystemGroup(group)}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                                  >
                                    <Square className="w-3 h-3" />
                                    Kosongkan
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 bg-white">
                              {group.permissions.map((perm) => {
                                const checked = draftPermissions.has(perm.code);
                                const coreLocked =
                                  isEditingSuperAdmin && isCoreSuperAdminPermission(perm.code);
                                return (
                                  <div
                                    key={perm.code}
                                    className={`p-2.5 rounded-lg border transition-colors ${
                                      checked
                                        ? 'border-[#0D5C7A]/25 bg-[#F7FBFD]'
                                        : 'border-slate-100 bg-white'
                                    }`}
                                  >
                                    <CheckboxField
                                      checked={checked}
                                      disabled={isLockedForActor || coreLocked}
                                      onChange={(val) => togglePermission(perm.code, val)}
                                      label={
                                        coreLocked ? `${perm.label} (Inti Sistem)` : perm.label
                                      }
                                      description={`${perm.code} — ${perm.description}`}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Role Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => !saving && setCreateModalOpen(false)}
        title="Tambah Role Kustom Baru"
        subtitle="Buat peran baru dengan kombinasi hak akses CRUD menu sesuai kebutuhan operasional."
        maxWidth="max-w-lg"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setCreateModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="create-role-form"
              variant="primary"
              size="sm"
              loading={saving}
            >
              Buat Role
            </Button>
          </>
        }
      >
        <form id="create-role-form" onSubmit={handleCreateRole} className="space-y-4">
          {createError && <ToastBanner message={createError} tone="error" />}

          <FormField
            label="Kode Role"
            required
            hint="Huruf kapital & garis bawah (contoh: FINANCE_MANAGER, KASIR)."
          >
            <TextInput
              value={newCode}
              onChange={(e) =>
                setNewCode(
                  e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_')
                )
              }
              placeholder="CONTOH: FINANCE_MANAGER"
              mono
              required
            />
          </FormField>

          <FormField label="Nama Role" required>
            <TextInput
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Manajer Keuangan"
              required
            />
          </FormField>

          <FormField label="Deskripsi">
            <TextareaInput
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Deskripsi singkat kewenangan role ini..."
            />
          </FormField>

          <FormField
            label="Salin Izin Dari Role (Opsional)"
            hint="Anda tetap dapat menyesuaikan detail matriks CRUD setelah role dibuat."
          >
            <SelectInput
              value={copyFromRole}
              onChange={(e) => setCopyFromRole(e.target.value)}
            >
              <option value="">Default Minimal (Dashboard Baca Saja)</option>
              {roles.map((r) => (
                <option key={r.code} value={r.code}>
                  Salin dari {r.code} ({r.permissions.length} izin)
                </option>
              ))}
            </SelectInput>
          </FormField>
        </form>
      </Modal>

      {/* Delete Role Modal */}
      <Modal
        open={deleteConfirmOpen}
        onClose={() => !saving && setDeleteConfirmOpen(false)}
        title="Hapus Role Kustom"
        maxWidth="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={saving}
              onClick={handleDeleteRole}
            >
              Hapus Role
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600 leading-relaxed">
          Apakah Anda yakin ingin menghapus role{' '}
          <span className="font-mono-tabular font-semibold text-slate-900">
            {selectedRole?.code}
          </span>{' '}
          ({selectedRole?.name})? Tindakan ini tidak dapat dibatalkan.
        </p>
      </Modal>
    </div>
  );
}
