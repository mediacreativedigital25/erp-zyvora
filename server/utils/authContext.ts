import type { Request } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { getAuth } from '../../lib/auth';
import { getRoleByCode, getRolePermissions, getUserProfileAccessState } from './accessStore';
import { extractRawHostFromHeaders, resolveTenantByHost } from './domainResolver';
import { getSupabaseAdminClient } from './supabaseClient';

export type UserRole = 'SUPER_ADMIN' | 'OWNER' | 'ADMIN' | 'STAFF' | 'VIEWER' | (string & {});

export type BusinessPermission =
  | 'business_profile:read'
  | 'business_profile:update'
  | 'business_profile:manage_code'
  | 'business_profile:manage_status'
  | 'audit_log:read'
  | 'org_structure:read'
  | 'org_structure:create_business'
  | 'org_structure:manage_relations'
  | 'users:read'
  | 'users:manage'
  | 'roles:read'
  | 'roles:manage'
  | (string & {});

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  SUPER_ADMIN: [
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
  ],
  OWNER: [
    'business_profile:read',
    'business_profile:update',
    'business_profile:manage_code',
    'business_profile:manage_status',
    'audit_log:read',
    'org_structure:read',
    'org_structure:create_business',
    'org_structure:manage_relations',
  ],
  ADMIN: [
    'business_profile:read',
    'business_profile:update',
    'audit_log:read',
    'org_structure:read',
    'org_structure:manage_relations',
  ],
  STAFF: [
    'products:read',
    'inventory:read',
    'inventory:manage',
    'crm:read',
    'crm:manage',
    'sales:read',
    'sales:manage',
    'ops:read',
    'ops:manage',
    'menu:dashboard:access',
    'menu:inv-ringkasan:access',
    'menu:inv-gudang:access',
    'menu:inv-penerimaan:access',
    'menu:inv-pengeluaran:access',
    'menu:inv-transfer:access',
    'menu:inv-penyesuaian:access',
    'menu:inv-opname:access',
    'menu:inv-valuation:access',
    'menu:crm-pelanggan:access',
    'menu:crm-prospek:access',
    'menu:crm-supplier:access',
    'menu:crm-aktivitas:access',
    'menu:crm-followup:access',
    'menu:sales-penawaran:access',
    'menu:sales-pesanan:access',
    'menu:sales-faktur:access',
    'menu:sales-pengiriman:access',
    'menu:ops-kalender:access',
    'menu:ops-jadwal:access',
    'menu:ops-resource:access',
    'menu:ops-checkin:access',
    'menu:ops-penyelesaian:access',
  ],
  VIEWER: [
    'reports:read',
    'menu:dashboard:access',
    'menu:rep-penjualan:access',
    'menu:rep-pembelian:access',
    'menu:rep-persediaan:access',
    'menu:rep-booking:access',
    'menu:rep-keuangan:access',
    'menu:rep-pajak:access',
    'menu:rep-profitabilitas:access',
    'menu:rep-hr:access',
  ],
};

export const DEFAULT_TENANT_ID = '11111111-1111-4111-8111-111111111111';
export const DEFAULT_BUSINESS_ID = '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f';

export interface DomainRestriction {
  reason: 'WRONG_TENANT' | 'TENANT_SUSPENDED';
  host: string;
  domainTenantName: string;
}

export interface ActorContext {
  userId: string;
  name: string;
  email: string;
  initials: string;
  avatarUrl?: string;
  role: UserRole;
  permissions: string[];
  tenantId: string;
  businessId: string;
  sessionId?: string;
  domainRestriction?: DomainRestriction;
}

const sessionPreviewRoleOverrides = new Map<string, string>();

export function isValidRole(value: string): value is UserRole {
  return ['SUPER_ADMIN', 'OWNER', 'ADMIN', 'STAFF', 'VIEWER'].includes(value);
}

export async function isValidRoleAsync(value: string): Promise<boolean> {
  const normalized = value.trim().toUpperCase();
  if (isValidRole(normalized)) return true;
  const custom = await getRoleByCode(normalized);
  return Boolean(custom);
}

export function setPreviewRoleForSession(sessionId: string, role: string): string {
  const normalized = role.trim().toUpperCase();
  sessionPreviewRoleOverrides.set(sessionId, normalized);
  return normalized;
}

export function clearPreviewRoleForSession(sessionId?: string): void {
  if (sessionId) {
    sessionPreviewRoleOverrides.delete(sessionId);
  }
}

export function hasPermission(actor: ActorContext, permission: BusinessPermission): boolean {
  return actor.permissions.includes(permission);
}

export function hasMenuPermission(
  actor: ActorContext,
  menuId: string,
  action: 'create' | 'read' | 'update' | 'delete'
): boolean {
  if (actor.role === 'SUPER_ADMIN') return true;
  if (actor.role === 'OWNER' && !menuId.startsWith('platform-') && menuId !== 'ui-foundation') {
    return true;
  }
  const perms = actor.permissions;
  if (perms.includes(`menu:${menuId}:${action}`)) return true;
  if (action === 'read') {
    return (
      perms.includes(`menu:${menuId}:create`) ||
      perms.includes(`menu:${menuId}:update`) ||
      perms.includes(`menu:${menuId}:delete`) ||
      perms.includes(`menu:${menuId}:access`)
    );
  }
  return false;
}

function computeInitials(name: string, email: string): string {
  const source = (name || email || 'U').trim();
  const initials = source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  return initials || 'U';
}

export async function resolveAuthenticatedActor(req?: Request): Promise<ActorContext | null> {
  if (!req) return null;

  const cached = (req as Request & { __zyvoraActor?: ActorContext }).__zyvoraActor;
  if (cached) {
    return cached;
  }

  const reqHost = extractRawHostFromHeaders(req.headers);
  const domainTenant = reqHost ? await resolveTenantByHost(reqHost) : null;

  try {
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (session?.user) {
      const rawUser = session.user as Record<string, unknown>;
      const userId = String(rawUser.id);
      const profileState = await getUserProfileAccessState(userId);
      if (profileState.suspended) {
        return null;
      }

      const sessionId = session.session?.id;
      const baseRoleRaw = String(rawUser.role ?? 'STAFF').trim().toUpperCase();
      const baseRole = (await isValidRoleAsync(baseRoleRaw)) ? baseRoleRaw : 'STAFF';

      const previewOverride =
        process.env.NODE_ENV !== 'production' && sessionId
          ? sessionPreviewRoleOverrides.get(sessionId)
          : undefined;
      const effectiveRole = previewOverride ?? baseRole;

      const permissions = await getRolePermissions(effectiveRole);
      const name = String(rawUser.name || rawUser.email || 'Pengguna').trim();
      const email = String(rawUser.email || '').trim();
      const avatarUrl = profileState.avatarUrl || String(rawUser.image || '').trim();
      const userTenantId = String(rawUser.tenantId || DEFAULT_TENANT_ID).trim() || DEFAULT_TENANT_ID;
      const requestedTenantHeader = String(req.headers['x-tenant-id'] || '').trim();

      let tenantId = userTenantId;
      let businessId =
        String(req.headers['x-business-id'] || rawUser.businessId || DEFAULT_BUSINESS_ID).trim() ||
        DEFAULT_BUSINESS_ID;
      let domainRestriction: DomainRestriction | undefined;

      if (effectiveRole === 'SUPER_ADMIN') {
        if (requestedTenantHeader) {
          tenantId = requestedTenantHeader;
        } else if (domainTenant) {
          tenantId = domainTenant.id;
          if (!req.headers['x-business-id'] && domainTenant.primaryBusinessId) {
            businessId = domainTenant.primaryBusinessId;
          }
        }
      } else if (domainTenant) {
        if (domainTenant.status === 'SUSPENDED') {
          domainRestriction = {
            reason: 'TENANT_SUSPENDED',
            host: domainTenant.customDomain,
            domainTenantName: domainTenant.tenantName,
          };
        } else if (userTenantId !== domainTenant.id) {
          domainRestriction = {
            reason: 'WRONG_TENANT',
            host: domainTenant.customDomain,
            domainTenantName: domainTenant.tenantName,
          };
        }
      }

      const actor: ActorContext = {
        userId,
        name,
        email,
        initials: computeInitials(name, email),
        avatarUrl,
        role: effectiveRole,
        permissions,
        tenantId,
        businessId,
        sessionId,
        ...(domainRestriction ? { domainRestriction } : {}),
      };
      (req as Request & { __zyvoraActor?: ActorContext }).__zyvoraActor = actor;
      return actor;
    }
  } catch {
    // Fall through to Supabase JWT verification if Better Auth session is absent
  }

  const supabase = getSupabaseAdminClient();
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (supabase && bearerToken) {
    try {
      const { data: userData, error: authErr } = await supabase.auth.getUser(bearerToken);
      if (!authErr && userData?.user) {
        const userId = userData.user.id;
        const email = userData.user.email || '';
        const requestedTenant = String(req.headers['x-tenant-id'] || '').trim();

        let membershipQuery = supabase
          .from('tenant_memberships')
          .select('tenant_id, role, full_name, email')
          .eq('user_id', userId)
          .eq('is_active', true);

        if (requestedTenant) {
          membershipQuery = membershipQuery.eq('tenant_id', requestedTenant);
        }

        const { data: membership } = await membershipQuery.limit(1).maybeSingle();
        if (membership && isValidRole(String(membership.role))) {
          const role = String(membership.role);
          const permissions = await getRolePermissions(role);
          const name = String(membership.full_name || email || 'User');
          const actor: ActorContext = {
            userId,
            name,
            email: String(membership.email || email),
            initials: computeInitials(name, email),
            role,
            permissions,
            tenantId: String(membership.tenant_id),
            businessId: String(req.headers['x-business-id'] || DEFAULT_BUSINESS_ID),
          };
          (req as Request & { __zyvoraActor?: ActorContext }).__zyvoraActor = actor;
          return actor;
        }
      }
    } catch {
      // Ignore invalid Supabase JWT
    }
  }

  return null;
}

export async function resolveActorContext(req?: Request): Promise<ActorContext> {
  if (req) {
    const actor = await resolveAuthenticatedActor(req);
    if (actor) {
      return actor;
    }
  }

  return {
    userId: 'system-internal',
    name: 'System',
    email: '',
    initials: 'SY',
    role: 'VIEWER',
    permissions: ROLE_PERMISSIONS.VIEWER,
    tenantId: DEFAULT_TENANT_ID,
    businessId: DEFAULT_BUSINESS_ID,
  };
}
