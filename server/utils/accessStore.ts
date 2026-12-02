import crypto from 'node:crypto';
import { getAuthPgPool, getAuthSqliteDb } from '../../lib/auth';
import {
  ALL_PERMISSION_CODES,
  DEFAULT_ROLE_DEFINITIONS,
  getFlatPermissionDefinitions,
  getMenuModuleMap,
  SUPER_ADMIN_CORE_PERMISSIONS,
  type RoleDefinition,
} from './permissionsCatalog';

export interface ErpRoleRecord extends RoleDefinition {
  userCount: number;
  createdAt: string;
  updatedAt: string;
}

export type UserAccountStatus = 'ACTIVE' | 'SUSPENDED';

export interface ErpUserRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  tenantId: string;
  businessId: string;
  status: UserAccountStatus;
  department: string;
  phone: string;
  notes: string;
  activeSessions: number;
  createdAt: string;
  updatedAt: string;
}

const VALID_PERMISSION_SET = new Set(ALL_PERMISSION_CODES);

export function sanitizePermissionList(codes: string[], roleCode?: string): string[] {
  const unique = new Set<string>();
  const menuModuleMap = getMenuModuleMap();

  for (const raw of codes) {
    const clean = String(raw || '').trim();
    if (VALID_PERMISSION_SET.has(clean)) {
      unique.add(clean);
    }
  }

  // If a role has C, U, or D for a menu, ensure R (read) is also present
  const extraReads: string[] = [];
  for (const code of unique) {
    const match = /^menu:(.+):(create|update|delete)$/.exec(code);
    if (match) {
      const readCode = `menu:${match[1]}:read`;
      if (VALID_PERMISSION_SET.has(readCode)) {
        extraReads.push(readCode);
      }
    }
  }
  for (const rc of extraReads) {
    unique.add(rc);
  }

  // Keep module-level :read and :manage flags synchronized with granular menu CRUD selections
  const moduleHasRead = new Set<string>();
  const moduleHasWrite = new Set<string>();
  for (const code of unique) {
    const mod = menuModuleMap.get(code);
    if (!mod) continue;
    if (code.endsWith(':read')) moduleHasRead.add(mod);
    if (code.endsWith(':create') || code.endsWith(':update') || code.endsWith(':delete')) {
      moduleHasRead.add(mod);
      moduleHasWrite.add(mod);
    }
  }
  for (const mod of moduleHasRead) {
    if (mod === 'business_profile') {
      if (VALID_PERMISSION_SET.has('business_profile:read')) unique.add('business_profile:read');
      if (VALID_PERMISSION_SET.has('org_structure:read')) unique.add('org_structure:read');
    } else if (VALID_PERMISSION_SET.has(`${mod}:read`)) {
      unique.add(`${mod}:read`);
    }
  }
  for (const mod of moduleHasWrite) {
    if (mod === 'business_profile') {
      if (VALID_PERMISSION_SET.has('business_profile:update')) unique.add('business_profile:update');
      if (VALID_PERMISSION_SET.has('org_structure:manage_relations')) unique.add('org_structure:manage_relations');
    } else if (VALID_PERMISSION_SET.has(`${mod}:manage`)) {
      unique.add(`${mod}:manage`);
    }
  }

  if (roleCode === 'SUPER_ADMIN') {
    for (const core of SUPER_ADMIN_CORE_PERMISSIONS) {
      unique.add(core);
    }
  }
  return Array.from(unique);
}

let sqliteInitialized = false;
let pgInitialized = false;

function shouldAutoGrantNewMenuToRole(roleCode: string, currentPerms: string[], moduleId: string, permCode: string): boolean {
  if (moduleId === 'platform') return roleCode === 'SUPER_ADMIN';
  if (permCode.startsWith('menu:ui-foundation:')) return roleCode === 'SUPER_ADMIN';
  if (roleCode === 'SUPER_ADMIN' || roleCode === 'OWNER') return true;
  const isReadAction = permCode.endsWith(':read');
  if (moduleId === 'general') return isReadAction;
  if (moduleId === 'reports') {
    return isReadAction && (roleCode === 'VIEWER' || roleCode === 'ADMIN' || currentPerms.includes('reports:read'));
  }
  if (moduleId === 'business_profile') {
    const canWrite =
      currentPerms.includes('business_profile:update') ||
      currentPerms.includes('org_structure:manage_relations');
    const canRead =
      canWrite ||
      currentPerms.includes('business_profile:read') ||
      currentPerms.includes('org_structure:read');
    return isReadAction ? canRead : canWrite;
  }
  const canWrite = currentPerms.includes(`${moduleId}:manage`);
  const canRead = canWrite || currentPerms.includes(`${moduleId}:read`);
  return isReadAction ? canRead : canWrite;
}

function migrateLegacyRolePermissions(
  roleCode: string,
  current: string[],
  menuModuleMap: Map<string, string>
): { nextSet: Set<string>; changed: boolean } {
  const nextSet = new Set<string>();
  let changed = false;

  const hasAnyGranularCrud = current.some((c) => /^menu:.+:(create|read|update|delete)$/.test(c));

  for (const code of current) {
    if (code.endsWith(':access')) {
      const menuId = code.slice('menu:'.length, -':access'.length);
      const readCode = `menu:${menuId}:read`;
      const mod = menuModuleMap.get(readCode);
      if (VALID_PERMISSION_SET.has(readCode)) {
        nextSet.add(readCode);
        changed = true;
      }
      if (!hasAnyGranularCrud && mod) {
        const hasWrite =
          roleCode === 'OWNER' ||
          (mod === 'business_profile'
            ? current.includes('business_profile:update') || current.includes('org_structure:manage_relations')
            : current.includes(`${mod}:manage`));
        if (hasWrite) {
          for (const act of ['create', 'update', 'delete'] as const) {
            const actCode = `menu:${menuId}:${act}`;
            if (VALID_PERMISSION_SET.has(actCode)) {
              nextSet.add(actCode);
            }
          }
        }
      }
    } else if (VALID_PERMISSION_SET.has(code)) {
      nextSet.add(code);
    } else {
      changed = true;
    }
  }

  return { nextSet, changed };
}

async function ensureTablesReady(): Promise<void> {
  const flatPerms = getFlatPermissionDefinitions();
  const menuModuleMap = getMenuModuleMap();

  const pg = getAuthPgPool();
  if (pg) {
    if (pgInitialized) return;
    await pg.query(`
      CREATE TABLE IF NOT EXISTS public.erp_roles (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        is_system BOOLEAN NOT NULL DEFAULT FALSE,
        permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS public.erp_user_profiles (
        user_id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        department TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        avatar_url TEXT NOT NULL DEFAULT '',
        avatar_file JSONB,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE public.erp_user_profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';
      ALTER TABLE public.erp_user_profiles ADD COLUMN IF NOT EXISTS avatar_file JSONB;
      CREATE TABLE IF NOT EXISTS public.erp_permissions (
        code TEXT PRIMARY KEY,
        module_id TEXT NOT NULL,
        module_label TEXT NOT NULL,
        label TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'SYSTEM',
        menu_id TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const def of DEFAULT_ROLE_DEFINITIONS) {
      if (def.isSystem) {
        await pg.query(
          `INSERT INTO public.erp_roles (code, name, description, is_system, permissions)
           VALUES ($1, $2, $3, $4, $5::jsonb)
           ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description,
               permissions = EXCLUDED.permissions,
               updated_at = NOW()`,
          [def.code, def.name, def.description, def.isSystem, JSON.stringify(def.permissions)]
        );
      } else {
        await pg.query(
          `INSERT INTO public.erp_roles (code, name, description, is_system, permissions)
           VALUES ($1, $2, $3, $4, $5::jsonb)
           ON CONFLICT (code) DO NOTHING`,
          [def.code, def.name, def.description, def.isSystem, JSON.stringify(def.permissions)]
        );
      }
    }

    const existingPermRes = await pg.query(`SELECT code FROM public.erp_permissions`);
    const knownCodes = new Set(existingPermRes.rows.map((r) => String(r.code)));
    const newlyDiscoveredCodes: string[] = [];

    for (const p of flatPerms) {
      if (!knownCodes.has(p.code)) {
        newlyDiscoveredCodes.push(p.code);
      }
      await pg.query(
        `INSERT INTO public.erp_permissions (code, module_id, module_label, label, description, source, menu_id, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         ON CONFLICT (code) DO UPDATE
         SET module_id = EXCLUDED.module_id,
             module_label = EXCLUDED.module_label,
             label = EXCLUDED.label,
             description = EXCLUDED.description,
             source = EXCLUDED.source,
             menu_id = EXCLUDED.menu_id,
             updated_at = NOW()`,
        [p.code, p.moduleId, p.moduleLabel, p.label, p.description, p.source, p.menuId]
      );
    }

    // Ensure SUPER_ADMIN always includes all current & newly added permissions,
    // and auto-grant newly discovered non-platform menu permissions to roles holding that module's read permission.
    const rolesRes = await pg.query(`SELECT code, permissions FROM public.erp_roles`);
    for (const row of rolesRes.rows) {
      const code = String(row.code);
      const current = parsePermissionsField(row.permissions);
      const { nextSet, changed: migrated } = migrateLegacyRolePermissions(code, current, menuModuleMap);
      let changed = migrated;

      if (code === 'SUPER_ADMIN') {
        for (const permCode of ALL_PERMISSION_CODES) {
          if (!nextSet.has(permCode)) {
            nextSet.add(permCode);
            changed = true;
          }
        }
      } else if (newlyDiscoveredCodes.length > 0) {
        for (const newCode of newlyDiscoveredCodes) {
          const moduleId = menuModuleMap.get(newCode);
          if (!moduleId) continue;
          if (shouldAutoGrantNewMenuToRole(code, current, moduleId, newCode) && !nextSet.has(newCode)) {
            nextSet.add(newCode);
            changed = true;
          }
        }
      }

      if (changed) {
        await pg.query(
          `UPDATE public.erp_roles SET permissions = $2::jsonb, updated_at = NOW() WHERE code = $1`,
          [code, JSON.stringify(Array.from(nextSet))]
        );
      }
    }

    pgInitialized = true;
    return;
  }

  const sqlite = getAuthSqliteDb();
  if (sqlite && !sqliteInitialized) {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS erp_roles (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        is_system INTEGER NOT NULL DEFAULT 0,
        permissions TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS erp_user_profiles (
        user_id TEXT PRIMARY KEY,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        department TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        avatar_url TEXT NOT NULL DEFAULT '',
        avatar_file TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS erp_permissions (
        code TEXT PRIMARY KEY,
        module_id TEXT NOT NULL,
        module_label TEXT NOT NULL,
        label TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'SYSTEM',
        menu_id TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    const profileCols = sqlite.prepare(`PRAGMA table_info(erp_user_profiles)`).all() as Array<{ name: string }>;
    const profileColNames = new Set(profileCols.map((c) => c.name));
    if (!profileColNames.has('avatar_url')) {
      sqlite.exec(`ALTER TABLE erp_user_profiles ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''`);
    }
    if (!profileColNames.has('avatar_file')) {
      sqlite.exec(`ALTER TABLE erp_user_profiles ADD COLUMN avatar_file TEXT NOT NULL DEFAULT ''`);
    }
    const upsertRole = sqlite.prepare(`
      INSERT INTO erp_roles (code, name, description, is_system, permissions)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        permissions = excluded.permissions,
        updated_at = datetime('now')
    `);
    for (const def of DEFAULT_ROLE_DEFINITIONS) {
      upsertRole.run(
        def.code,
        def.name,
        def.description,
        def.isSystem ? 1 : 0,
        JSON.stringify(def.permissions)
      );
    }

    const existingPermRows = sqlite.prepare(`SELECT code FROM erp_permissions`).all() as Array<{ code: string }>;
    const knownCodes = new Set(existingPermRows.map((r) => String(r.code)));
    const newlyDiscoveredCodes: string[] = [];

    const upsertPerm = sqlite.prepare(`
      INSERT INTO erp_permissions (code, module_id, module_label, label, description, source, menu_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(code) DO UPDATE SET
        module_id = excluded.module_id,
        module_label = excluded.module_label,
        label = excluded.label,
        description = excluded.description,
        source = excluded.source,
        menu_id = excluded.menu_id,
        updated_at = datetime('now')
    `);
    for (const p of flatPerms) {
      if (!knownCodes.has(p.code)) {
        newlyDiscoveredCodes.push(p.code);
      }
      upsertPerm.run(p.code, p.moduleId, p.moduleLabel, p.label, p.description, p.source, p.menuId);
    }

    const roleRows = sqlite.prepare(`SELECT code, permissions FROM erp_roles`).all() as Array<{
      code: string;
      permissions: string;
    }>;
    const updateRolePerms = sqlite.prepare(
      `UPDATE erp_roles SET permissions = ?, updated_at = datetime('now') WHERE code = ?`
    );
    for (const row of roleRows) {
      const code = String(row.code);
      const current = parsePermissionsField(row.permissions);
      const { nextSet, changed: migrated } = migrateLegacyRolePermissions(code, current, menuModuleMap);
      let changed = migrated;

      if (code === 'SUPER_ADMIN') {
        for (const permCode of ALL_PERMISSION_CODES) {
          if (!nextSet.has(permCode)) {
            nextSet.add(permCode);
            changed = true;
          }
        }
      } else if (newlyDiscoveredCodes.length > 0) {
        for (const newCode of newlyDiscoveredCodes) {
          const moduleId = menuModuleMap.get(newCode);
          if (!moduleId) continue;
          if (shouldAutoGrantNewMenuToRole(code, current, moduleId, newCode) && !nextSet.has(newCode)) {
            nextSet.add(newCode);
            changed = true;
          }
        }
      }

      if (changed) {
        updateRolePerms.run(JSON.stringify(Array.from(nextSet)), code);
      }
    }

    sqliteInitialized = true;
  }
}

export async function syncAccessControlPermissions(): Promise<void> {
  await ensureTablesReady();
}

function parsePermissionsField(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x));
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function listRoles(): Promise<ErpRoleRecord[]> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(`
      SELECT
        r.code,
        r.name,
        r.description,
        r.is_system,
        r.permissions,
        r.created_at,
        r.updated_at,
        COALESCE(u.cnt, 0)::int AS user_count
      FROM public.erp_roles r
      LEFT JOIN (
        SELECT UPPER(COALESCE(role, 'STAFF')) AS role_code, COUNT(*)::int AS cnt
        FROM "user"
        GROUP BY UPPER(COALESCE(role, 'STAFF'))
      ) u ON u.role_code = r.code
      ORDER BY r.is_system DESC, r.code ASC
    `);
    return res.rows.map((row) => ({
      code: String(row.code),
      name: String(row.name),
      description: String(row.description ?? ''),
      isSystem: Boolean(row.is_system),
      permissions: parsePermissionsField(row.permissions),
      userCount: Number(row.user_count ?? 0),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    }));
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite) return [];
  const rows = sqlite
    .prepare(
      `
      SELECT
        r.code,
        r.name,
        r.description,
        r.is_system,
        r.permissions,
        r.created_at,
        r.updated_at,
        COALESCE(u.cnt, 0) AS user_count
      FROM erp_roles r
      LEFT JOIN (
        SELECT UPPER(COALESCE(role, 'STAFF')) AS role_code, COUNT(*) AS cnt
        FROM "user"
        GROUP BY UPPER(COALESCE(role, 'STAFF'))
      ) u ON u.role_code = r.code
      ORDER BY r.is_system DESC, r.code ASC
    `
    )
    .all() as Record<string, unknown>[];

  return rows.map((row) => ({
    code: String(row.code),
    name: String(row.name),
    description: String(row.description ?? ''),
    isSystem: Boolean(row.is_system),
    permissions: parsePermissionsField(row.permissions),
    userCount: Number(row.user_count ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  }));
}

export async function getRoleByCode(code: string): Promise<ErpRoleRecord | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const roles = await listRoles();
  return roles.find((r) => r.code === normalized) ?? null;
}

export async function getRolePermissions(code: string): Promise<string[]> {
  const normalized = code.trim().toUpperCase();
  const role = await getRoleByCode(normalized);
  if (role) {
    return sanitizePermissionList(role.permissions, normalized);
  }
  const fallback = DEFAULT_ROLE_DEFINITIONS.find((d) => d.code === normalized);
  if (fallback) {
    return fallback.permissions;
  }
  return ['business_profile:read', 'org_structure:read'];
}

export async function createRole(input: {
  code: string;
  name: string;
  description: string;
  permissions: string[];
}): Promise<ErpRoleRecord> {
  await ensureTablesReady();
  const code = input.code.trim().toUpperCase();
  const permissions = sanitizePermissionList(input.permissions, code);
  const pg = getAuthPgPool();

  if (pg) {
    await pg.query(
      `INSERT INTO public.erp_roles (code, name, description, is_system, permissions, created_at, updated_at)
       VALUES ($1, $2, $3, FALSE, $4::jsonb, NOW(), NOW())`,
      [code, input.name.trim(), input.description.trim(), JSON.stringify(permissions)]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite?.prepare(
      `INSERT INTO erp_roles (code, name, description, is_system, permissions, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, datetime('now'), datetime('now'))`
    ).run(code, input.name.trim(), input.description.trim(), JSON.stringify(permissions));
  }

  const created = await getRoleByCode(code);
  if (!created) throw new Error('Gagal membaca role setelah disimpan.');
  return created;
}

export async function updateRole(
  code: string,
  input: { name: string; description: string; permissions: string[] }
): Promise<ErpRoleRecord | null> {
  await ensureTablesReady();
  const normalized = code.trim().toUpperCase();
  const permissions = sanitizePermissionList(input.permissions, normalized);
  const pg = getAuthPgPool();

  if (pg) {
    const res = await pg.query(
      `UPDATE public.erp_roles
       SET name = $2, description = $3, permissions = $4::jsonb, updated_at = NOW()
       WHERE code = $1`,
      [normalized, input.name.trim(), input.description.trim(), JSON.stringify(permissions)]
    );
    if ((res.rowCount ?? 0) === 0) return null;
  } else {
    const sqlite = getAuthSqliteDb();
    const res = sqlite
      ?.prepare(
        `UPDATE erp_roles
         SET name = ?, description = ?, permissions = ?, updated_at = datetime('now')
         WHERE code = ?`
      )
      .run(input.name.trim(), input.description.trim(), JSON.stringify(permissions), normalized);
    if (!res || res.changes === 0) return null;
  }

  return getRoleByCode(normalized);
}

export async function deleteRole(code: string): Promise<boolean> {
  await ensureTablesReady();
  const normalized = code.trim().toUpperCase();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `DELETE FROM public.erp_roles WHERE code = $1 AND is_system = FALSE`,
      [normalized]
    );
    return (res.rowCount ?? 0) > 0;
  }
  const sqlite = getAuthSqliteDb();
  const res = sqlite
    ?.prepare(`DELETE FROM erp_roles WHERE code = ? AND is_system = 0`)
    .run(normalized);
  return Boolean(res && res.changes > 0);
}

export async function listUsers(): Promise<ErpUserRecord[]> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(`
      SELECT
        u.id,
        u.name,
        u.email,
        u."emailVerified" AS email_verified,
        COALESCE(u.role, 'STAFF') AS role,
        COALESCE(u."tenantId", '') AS tenant_id,
        COALESCE(u."businessId", '') AS business_id,
        u."createdAt" AS created_at,
        u."updatedAt" AS updated_at,
        COALESCE(p.status, 'ACTIVE') AS status,
        COALESCE(p.department, '') AS department,
        COALESCE(p.phone, '') AS phone,
        COALESCE(p.notes, '') AS notes,
        COALESCE(s.active_sessions, 0)::int AS active_sessions
      FROM "user" u
      LEFT JOIN public.erp_user_profiles p ON p.user_id = u.id
      LEFT JOIN (
        SELECT "userId", COUNT(*)::int AS active_sessions
        FROM "session"
        WHERE "expiresAt" > NOW()
        GROUP BY "userId"
      ) s ON s."userId" = u.id
      ORDER BY u."createdAt" ASC
    `);

    return res.rows.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ''),
      email: String(row.email ?? ''),
      emailVerified: Boolean(row.email_verified),
      role: String(row.role ?? 'STAFF').toUpperCase(),
      tenantId: String(row.tenant_id ?? ''),
      businessId: String(row.business_id ?? ''),
      status: String(row.status ?? 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      department: String(row.department ?? ''),
      phone: String(row.phone ?? ''),
      notes: String(row.notes ?? ''),
      activeSessions: Number(row.active_sessions ?? 0),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    }));
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite) return [];
  const rows = sqlite
    .prepare(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        u.emailVerified AS email_verified,
        COALESCE(u.role, 'STAFF') AS role,
        COALESCE(u.tenantId, '') AS tenant_id,
        COALESCE(u.businessId, '') AS business_id,
        u.createdAt AS created_at,
        u.updatedAt AS updated_at,
        COALESCE(p.status, 'ACTIVE') AS status,
        COALESCE(p.department, '') AS department,
        COALESCE(p.phone, '') AS phone,
        COALESCE(p.notes, '') AS notes,
        COALESCE(s.active_sessions, 0) AS active_sessions
      FROM "user" u
      LEFT JOIN erp_user_profiles p ON p.user_id = u.id
      LEFT JOIN (
        SELECT userId, COUNT(*) AS active_sessions
        FROM "session"
        GROUP BY userId
      ) s ON s.userId = u.id
      ORDER BY u.createdAt ASC
    `
    )
    .all() as Record<string, unknown>[];

  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name ?? ''),
    email: String(row.email ?? ''),
    emailVerified: Boolean(row.email_verified),
    role: String(row.role ?? 'STAFF').toUpperCase(),
    tenantId: String(row.tenant_id ?? ''),
    businessId: String(row.business_id ?? ''),
    status: String(row.status ?? 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    department: String(row.department ?? ''),
    phone: String(row.phone ?? ''),
    notes: String(row.notes ?? ''),
    activeSessions: Number(row.active_sessions ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  }));
}

export async function getUserById(userId: string): Promise<ErpUserRecord | null> {
  const users = await listUsers();
  return users.find((u) => u.id === userId) ?? null;
}

export interface UserProfileAvatarFile {
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  storageProvider: 'R2' | 'LOCAL';
  objectKey: string;
  bucket?: string;
  viewUrl?: string;
}

function parseAvatarFile(raw: unknown): UserProfileAvatarFile | null {
  if (!raw) return null;
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (obj.objectKey && obj.fileName) return raw as UserProfileAvatarFile;
    return null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && parsed.objectKey && parsed.fileName) {
        return parsed as unknown as UserProfileAvatarFile;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function getUserProfileAccessState(userId: string): Promise<{
  suspended: boolean;
  avatarUrl: string;
  avatarFile: UserProfileAvatarFile | null;
}> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `SELECT status, COALESCE(avatar_url, '') AS avatar_url, avatar_file FROM public.erp_user_profiles WHERE user_id = $1 LIMIT 1`,
      [userId]
    );
    const row = res.rows[0];
    const avatarFile = parseAvatarFile(row?.avatar_file);
    const avatarUrl =
      String(row?.avatar_url ?? '').trim() ||
      avatarFile?.viewUrl ||
      (avatarFile?.objectKey ? `/api/files/view?key=${encodeURIComponent(avatarFile.objectKey)}` : '');
    return {
      suspended: String(row?.status ?? 'ACTIVE').toUpperCase() === 'SUSPENDED',
      avatarUrl,
      avatarFile,
    };
  }
  const sqlite = getAuthSqliteDb();
  if (!sqlite) return { suspended: false, avatarUrl: '', avatarFile: null };
  const row = sqlite
    .prepare(`SELECT status, COALESCE(avatar_url, '') AS avatar_url, avatar_file FROM erp_user_profiles WHERE user_id = ? LIMIT 1`)
    .get(userId) as { status?: string; avatar_url?: string; avatar_file?: string } | undefined;
  const avatarFile = parseAvatarFile(row?.avatar_file);
  const avatarUrl =
    String(row?.avatar_url ?? '').trim() ||
    avatarFile?.viewUrl ||
    (avatarFile?.objectKey ? `/api/files/view?key=${encodeURIComponent(avatarFile.objectKey)}` : '');
  return {
    suspended: String(row?.status ?? 'ACTIVE').toUpperCase() === 'SUSPENDED',
    avatarUrl,
    avatarFile,
  };
}

export async function isUserSuspended(userId: string): Promise<boolean> {
  const state = await getUserProfileAccessState(userId);
  return state.suspended;
}

export async function updateMyProfile(
  userId: string,
  input: {
    name?: string;
    avatarUrl?: string;
    avatarFile?: UserProfileAvatarFile | null;
  }
): Promise<{ name: string; avatarUrl: string; avatarFile: UserProfileAvatarFile | null } | null> {
  await ensureTablesReady();
  const existing = await getUserById(userId);
  if (!existing) return null;

  const currentProfile = await getUserProfileAccessState(userId);
  const nextName =
    input.name !== undefined && input.name.trim() ? input.name.trim() : existing.name;
  const nextAvatarFile =
    input.avatarFile !== undefined ? input.avatarFile : currentProfile.avatarFile;
  const nextAvatarUrl =
    input.avatarUrl !== undefined
      ? input.avatarUrl.trim()
      : nextAvatarFile
      ? nextAvatarFile.viewUrl || `/api/files/view?key=${encodeURIComponent(nextAvatarFile.objectKey)}`
      : '';

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `UPDATE "user" SET name = $2, image = $3, "updatedAt" = NOW() WHERE id = $1`,
      [userId, nextName, nextAvatarUrl || null]
    );
    await pg.query(
      `INSERT INTO public.erp_user_profiles (user_id, avatar_url, avatar_file, updated_at)
       VALUES ($1, $2, ($3::text)::jsonb, NOW())
       ON CONFLICT (user_id) DO UPDATE
       SET avatar_url = EXCLUDED.avatar_url,
           avatar_file = EXCLUDED.avatar_file,
           updated_at = NOW()`,
      [userId, nextAvatarUrl, nextAvatarFile ? JSON.stringify(nextAvatarFile) : null]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `UPDATE "user" SET name = ?, image = ?, updatedAt = datetime('now') WHERE id = ?`
      )
      .run(nextName, nextAvatarUrl || null, userId);
    sqlite
      ?.prepare(
        `INSERT INTO erp_user_profiles (user_id, avatar_url, avatar_file, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT (user_id) DO UPDATE
         SET avatar_url = excluded.avatar_url,
             avatar_file = excluded.avatar_file,
             updated_at = datetime('now')`
      )
      .run(userId, nextAvatarUrl, nextAvatarFile ? JSON.stringify(nextAvatarFile) : '');
  }

  return {
    name: nextName,
    avatarUrl: nextAvatarUrl,
    avatarFile: nextAvatarFile,
  };
}

export async function updateUserAccount(
  userId: string,
  input: {
    name?: string;
    role?: string;
    tenantId?: string;
    businessId?: string;
    status?: UserAccountStatus;
    department?: string;
    phone?: string;
    notes?: string;
  }
): Promise<ErpUserRecord | null> {
  await ensureTablesReady();
  const existing = await getUserById(userId);
  if (!existing) return null;

  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  const nextRole = input.role !== undefined ? input.role.trim().toUpperCase() : existing.role;
  const nextTenantId = input.tenantId !== undefined ? input.tenantId.trim() : existing.tenantId;
  const nextBusinessId =
    input.businessId !== undefined ? input.businessId.trim() : existing.businessId;
  const nextStatus: UserAccountStatus = input.status ?? existing.status;
  const nextDept = input.department !== undefined ? input.department.trim() : existing.department;
  const nextPhone = input.phone !== undefined ? input.phone.trim() : existing.phone;
  const nextNotes = input.notes !== undefined ? input.notes.trim() : existing.notes;

  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(
      `UPDATE "user"
       SET name = $2, role = $3, "tenantId" = $4, "businessId" = $5, "updatedAt" = NOW()
       WHERE id = $1`,
      [userId, nextName, nextRole, nextTenantId, nextBusinessId]
    );
    await pg.query(
      `INSERT INTO public.erp_user_profiles (user_id, status, department, phone, notes, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (user_id) DO UPDATE
       SET status = EXCLUDED.status,
           department = EXCLUDED.department,
           phone = EXCLUDED.phone,
           notes = EXCLUDED.notes,
           updated_at = NOW()`,
      [userId, nextStatus, nextDept, nextPhone, nextNotes]
    );
  } else {
    const sqlite = getAuthSqliteDb();
    sqlite
      ?.prepare(
        `UPDATE "user"
         SET name = ?, role = ?, tenantId = ?, businessId = ?, updatedAt = datetime('now')
         WHERE id = ?`
      )
      .run(nextName, nextRole, nextTenantId, nextBusinessId, userId);
    sqlite
      ?.prepare(
        `INSERT INTO erp_user_profiles (user_id, status, department, phone, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT (user_id) DO UPDATE
         SET status = excluded.status,
             department = excluded.department,
             phone = excluded.phone,
             notes = excluded.notes,
             updated_at = datetime('now')`
      )
      .run(userId, nextStatus, nextDept, nextPhone, nextNotes);
  }

  if (nextStatus === 'SUSPENDED') {
    await revokeUserSessions(userId);
  }

  return getUserById(userId);
}

export interface UserSessionRecord {
  id: string;
  isCurrent: boolean;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

function normalizeDbTimestamp(raw: unknown): Date {
  if (raw instanceof Date) return raw;
  if (typeof raw === 'number') return new Date(raw);
  const str = String(raw ?? '').trim();
  if (!str) return new Date(NaN);
  if (/^\d+$/.test(str)) return new Date(Number(str));
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(str) && !str.endsWith('Z')) {
    return new Date(str.replace(' ', 'T') + 'Z');
  }
  return new Date(str);
}

export async function getUserCredentialPasswordHash(userId: string): Promise<string | null> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `SELECT password FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential' LIMIT 1`,
      [userId]
    );
    const pwd = res.rows[0]?.password;
    return typeof pwd === 'string' && pwd.length > 0 ? pwd : null;
  }
  const sqlite = getAuthSqliteDb();
  const row = sqlite
    ?.prepare(
      `SELECT password FROM "account" WHERE userId = ? AND providerId = 'credential' LIMIT 1`
    )
    .get(userId) as { password?: string | null } | undefined;
  return typeof row?.password === 'string' && row.password.length > 0 ? row.password : null;
}

export async function setUserPasswordHash(userId: string, passwordHash: string): Promise<void> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `UPDATE "account"
       SET password = $2, "updatedAt" = NOW()
       WHERE "userId" = $1 AND "providerId" = 'credential'`,
      [userId, passwordHash]
    );
    if ((res.rowCount ?? 0) === 0) {
      await pg.query(
        `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
         VALUES ($1, $2, 'credential', $2, $3, NOW(), NOW())`,
        [`acc_${cryptoRandomHex(12)}`, userId, passwordHash]
      );
    }
    return;
  }

  const sqlite = getAuthSqliteDb();
  const res = sqlite
    ?.prepare(
      `UPDATE "account"
       SET password = ?, updatedAt = datetime('now')
       WHERE userId = ? AND providerId = 'credential'`
    )
    .run(passwordHash, userId);
  if (!res || res.changes === 0) {
    sqlite
      ?.prepare(
        `INSERT INTO "account" (id, accountId, providerId, userId, password, createdAt, updatedAt)
         VALUES (?, ?, 'credential', ?, ?, datetime('now'), datetime('now'))`
      )
      .run(`acc_${cryptoRandomHex(12)}`, userId, userId, passwordHash);
  }
}

export async function listUserActiveSessions(
  userId: string,
  currentSessionId?: string
): Promise<UserSessionRecord[]> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(
      `SELECT id, COALESCE("ipAddress", '') AS ip_address, COALESCE("userAgent", '') AS user_agent,
              "createdAt" AS created_at, "updatedAt" AS updated_at, "expiresAt" AS expires_at
       FROM "session"
       WHERE "userId" = $1 AND "expiresAt" > NOW()
       ORDER BY "updatedAt" DESC`,
      [userId]
    );
    return res.rows
      .map((row) => ({
        id: String(row.id),
        isCurrent: Boolean(currentSessionId && String(row.id) === currentSessionId),
        ipAddress: String(row.ip_address ?? '').trim(),
        userAgent: String(row.user_agent ?? '').trim(),
        createdAt: normalizeDbTimestamp(row.created_at).toISOString(),
        updatedAt: normalizeDbTimestamp(row.updated_at).toISOString(),
        expiresAt: normalizeDbTimestamp(row.expires_at).toISOString(),
      }))
      .sort((a, b) => (a.isCurrent === b.isCurrent ? 0 : a.isCurrent ? -1 : 1));
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite) return [];
  const rows = sqlite
    .prepare(
      `SELECT id, COALESCE(ipAddress, '') AS ip_address, COALESCE(userAgent, '') AS user_agent,
              createdAt AS created_at, updatedAt AS updated_at, expiresAt AS expires_at
       FROM "session"
       WHERE userId = ?
       ORDER BY updatedAt DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const now = Date.now();
  return rows
    .map((row) => {
      const expiresDate = normalizeDbTimestamp(row.expires_at);
      if (Number.isNaN(expiresDate.getTime()) || expiresDate.getTime() <= now) {
        return null;
      }
      const createdDate = normalizeDbTimestamp(row.created_at);
      const updatedDate = normalizeDbTimestamp(row.updated_at);
      return {
        id: String(row.id),
        isCurrent: Boolean(currentSessionId && String(row.id) === currentSessionId),
        ipAddress: String(row.ip_address ?? '').trim(),
        userAgent: String(row.user_agent ?? '').trim(),
        createdAt: Number.isNaN(createdDate.getTime()) ? new Date().toISOString() : createdDate.toISOString(),
        updatedAt: Number.isNaN(updatedDate.getTime()) ? new Date().toISOString() : updatedDate.toISOString(),
        expiresAt: expiresDate.toISOString(),
      };
    })
    .filter((item): item is UserSessionRecord => item !== null)
    .sort((a, b) => (a.isCurrent === b.isCurrent ? 0 : a.isCurrent ? -1 : 1));
}

export async function revokeSingleUserSession(userId: string, sessionId: string): Promise<boolean> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(`DELETE FROM "session" WHERE "userId" = $1 AND id = $2`, [
      userId,
      sessionId,
    ]);
    return (res.rowCount ?? 0) > 0;
  }
  const sqlite = getAuthSqliteDb();
  const res = sqlite
    ?.prepare(`DELETE FROM "session" WHERE userId = ? AND id = ?`)
    .run(userId, sessionId);
  return Boolean(res && res.changes > 0);
}

export async function revokeOtherUserSessions(
  userId: string,
  currentSessionId?: string
): Promise<number> {
  await ensureTablesReady();
  if (!currentSessionId) {
    const pg = getAuthPgPool();
    if (pg) {
      const res = await pg.query(`DELETE FROM "session" WHERE "userId" = $1`, [userId]);
      return res.rowCount ?? 0;
    }
    const sqlite = getAuthSqliteDb();
    const res = sqlite?.prepare(`DELETE FROM "session" WHERE userId = ?`).run(userId);
    return res?.changes ?? 0;
  }
  const pg = getAuthPgPool();
  if (pg) {
    const res = await pg.query(`DELETE FROM "session" WHERE "userId" = $1 AND id <> $2`, [
      userId,
      currentSessionId,
    ]);
    return res.rowCount ?? 0;
  }
  const sqlite = getAuthSqliteDb();
  const res = sqlite
    ?.prepare(`DELETE FROM "session" WHERE userId = ? AND id <> ?`)
    .run(userId, currentSessionId);
  return res?.changes ?? 0;
}

export async function revokeUserSessions(userId: string): Promise<void> {
  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(`DELETE FROM "session" WHERE "userId" = $1`, [userId]);
    return;
  }
  const sqlite = getAuthSqliteDb();
  sqlite?.prepare(`DELETE FROM "session" WHERE userId = ?`).run(userId);
}

export async function deleteUserAccount(userId: string): Promise<boolean> {
  await ensureTablesReady();
  const pg = getAuthPgPool();
  if (pg) {
    await pg.query(`DELETE FROM "session" WHERE "userId" = $1`, [userId]);
    await pg.query(`DELETE FROM "account" WHERE "userId" = $1`, [userId]);
    await pg.query(`DELETE FROM public.erp_user_profiles WHERE user_id = $1`, [userId]);
    const res = await pg.query(`DELETE FROM "user" WHERE id = $1`, [userId]);
    return (res.rowCount ?? 0) > 0;
  }

  const sqlite = getAuthSqliteDb();
  if (!sqlite) return false;
  sqlite.prepare(`DELETE FROM "session" WHERE userId = ?`).run(userId);
  sqlite.prepare(`DELETE FROM "account" WHERE userId = ?`).run(userId);
  sqlite.prepare(`DELETE FROM erp_user_profiles WHERE user_id = ?`).run(userId);
  const res = sqlite.prepare(`DELETE FROM "user" WHERE id = ?`).run(userId);
  return res.changes > 0;
}

export async function countSuperAdmins(): Promise<number> {
  const users = await listUsers();
  return users.filter((u) => u.role === 'SUPER_ADMIN' && u.status === 'ACTIVE').length;
}

function cryptoRandomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString('hex');
}
