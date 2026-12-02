import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { APIError } from 'better-auth/api';
import { getMigrations } from 'better-auth/db/migration';
import { bearer } from 'better-auth/plugins';
import { dash } from '@better-auth/infra';
import { Pool } from 'pg';
import { loadAppEnv } from '../server/utils/envLoader';
import {
  extractRawHostFromHeaders,
  normalizeDomainHost,
  resolveTenantByHost,
} from '../server/utils/domainResolver';

loadAppEnv();

const DEFAULT_TENANT_ID = '11111111-1111-4111-8111-111111111111';
const DEFAULT_BUSINESS_ID = '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getAuthSecret(): string {
  const configured = (process.env.BETTER_AUTH_SECRET || '').trim();
  if (configured.length >= 32) {
    return configured;
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

function resolveDatabaseConnectionString(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DB_URL ||
    ''
  ).trim();
}

function resolveConfiguredBaseUrl(): string | undefined {
  const candidates = [process.env.BETTER_AUTH_URL, process.env.APP_URL];
  for (const raw of candidates) {
    const val = (raw || '').trim();
    if (/^https?:\/\//i.test(val)) {
      return val.replace(/\/+$/, '');
    }
  }
  return undefined;
}

const configuredBaseUrl = resolveConfiguredBaseUrl();
const isHttpsDeployment =
  Boolean(configuredBaseUrl?.startsWith('https://')) ||
  process.env.NODE_ENV === 'production';

const BASELINE_ALLOWED_HOSTS: string[] = [
  'localhost:3000',
  'localhost',
  '127.0.0.1:3000',
  '127.0.0.1',
  '*.run.app',
];

if (configuredBaseUrl) {
  try {
    const parsedHost = new URL(configuredBaseUrl).host.toLowerCase();
    if (parsedHost && !BASELINE_ALLOWED_HOSTS.includes(parsedHost)) {
      BASELINE_ALLOWED_HOSTS.push(parsedHost);
    }
  } catch {
    // Ignore malformed configured URL
  }
}

const dynamicAllowedHosts: string[] = [...BASELINE_ALLOWED_HOSTS];

export function syncBetterAuthAllowedHosts(extraHosts: string[]): void {
  const nextSet = new Set<string>(BASELINE_ALLOWED_HOSTS);
  for (const raw of extraHosts) {
    const hostWithPort = String(raw || '').trim().toLowerCase();
    const normalized = normalizeDomainHost(hostWithPort);
    if (normalized) {
      nextSet.add(normalized);
    }
    if (hostWithPort && !hostWithPort.includes('/') && !hostWithPort.includes(' ')) {
      nextSet.add(hostWithPort);
    }
  }
  dynamicAllowedHosts.splice(0, dynamicAllowedHosts.length, ...Array.from(nextSet));
}

export function isAllowedMultiDomainHost(rawHost: string): boolean {
  const candidate = String(rawHost || '').trim().toLowerCase();
  const normalized = normalizeDomainHost(candidate);
  if (!candidate && !normalized) return false;
  for (const pattern of dynamicAllowedHosts) {
    const p = pattern.toLowerCase();
    if (p.startsWith('*.')) {
      const suffix = p.slice(1); // e.g. ".run.app"
      if (normalized.endsWith(suffix) && normalized.length > suffix.length) {
        return true;
      }
    } else if (candidate === p || normalized === p || normalizeDomainHost(p) === normalized) {
      return true;
    }
  }
  return false;
}

let pgPool: Pool | null = null;
let sqliteDb: Database.Database | null = null;

function openSqliteDatabase(): Database.Database {
  if (sqliteDb) return sqliteDb;
  const dataDir = path.resolve(process.cwd(), 'server/data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'auth.db');
  sqliteDb = new Database(dbPath);
  sqliteDb.pragma('journal_mode = WAL');
  sqliteDb.pragma('foreign_keys = ON');
  return sqliteDb;
}

async function isSelfSignupAllowed(): Promise<boolean> {
  try {
    if (pgPool) {
      const res = await pgPool.query(
        `SELECT allow_self_signup FROM public.platform_settings WHERE id = 'global' LIMIT 1`
      );
      if (res.rows[0] && typeof res.rows[0].allow_self_signup === 'boolean') {
        return res.rows[0].allow_self_signup;
      }
    } else {
      const db = openSqliteDatabase();
      const tbl = db
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'platform_settings'`)
        .get();
      if (tbl) {
        const row = db
          .prepare(`SELECT allow_self_signup FROM platform_settings WHERE id = 'global' LIMIT 1`)
          .get() as { allow_self_signup?: number } | undefined;
        if (row && row.allow_self_signup !== undefined) {
          return Boolean(row.allow_self_signup);
        }
      }
    }
  } catch {
    // Default open if settings table not ready yet
  }
  return true;
}

async function countUsersInTenant(tenantId: string): Promise<number> {
  try {
    if (pgPool) {
      const res = await pgPool.query(
        `SELECT COUNT(*)::int AS cnt FROM "user" WHERE "tenantId" = $1`,
        [tenantId]
      );
      return Number(res.rows[0]?.cnt ?? 0);
    }
    const db = openSqliteDatabase();
    const row = db
      .prepare(`SELECT COUNT(*) AS cnt FROM "user" WHERE tenantId = ?`)
      .get(tenantId) as { cnt: number } | undefined;
    return Number(row?.cnt ?? 0);
  } catch {
    return 0;
  }
}

async function getUserTenantAndRole(
  userId: string
): Promise<{ tenantId: string; role: string } | null> {
  try {
    if (pgPool) {
      const res = await pgPool.query(
        `SELECT "tenantId" AS tenant_id, role FROM "user" WHERE id = $1 LIMIT 1`,
        [userId]
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        tenantId: String(r.tenant_id || DEFAULT_TENANT_ID),
        role: String(r.role || 'STAFF').toUpperCase(),
      };
    }
    const db = openSqliteDatabase();
    const r = db
      .prepare(`SELECT tenantId AS tenant_id, role FROM "user" WHERE id = ? LIMIT 1`)
      .get(userId) as { tenant_id?: string; role?: string } | undefined;
    if (!r) return null;
    return {
      tenantId: String(r.tenant_id || DEFAULT_TENANT_ID),
      role: String(r.role || 'STAFF').toUpperCase(),
    };
  } catch {
    return null;
  }
}

function buildAuthOptions(database: Pool | Database.Database): BetterAuthOptions {
  return {
    appName: 'Zyvora Enterprise ERP',
    database,
    secret: getAuthSecret(),
    baseURL: {
      allowedHosts: dynamicAllowedHosts,
      fallback: configuredBaseUrl || 'http://localhost:3000',
      protocol: 'auto',
    },
    trustedOrigins: (request) => {
      const origins = new Set<string>([
        'http://localhost:3000',
        'http://127.0.0.1:3000',
      ]);
      if (configuredBaseUrl) {
        try {
          origins.add(new URL(configuredBaseUrl).origin);
        } catch {
          // Ignore malformed configured URL
        }
      }
      if (request) {
        const host = extractRawHostFromHeaders(request.headers);
        const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
        if (host && isAllowedMultiDomainHost(host)) {
          origins.add(`https://${host}`);
          if (!proto || proto === 'http') {
            origins.add(`http://${host}`);
          }
        }
      }
      return Array.from(origins);
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 6,
      maxPasswordLength: 128,
    },
    plugins: [
      bearer(),
      ...((process.env.BETTER_AUTH_API_KEY || '').trim()
        ? [dash({ apiKey: (process.env.BETTER_AUTH_API_KEY || '').trim() })]
        : []),
    ],
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: 'STAFF',
          input: false,
        },
        tenantId: {
          type: 'string',
          required: false,
          defaultValue: DEFAULT_TENANT_ID,
          input: false,
        },
        businessId: {
          type: 'string',
          required: false,
          defaultValue: DEFAULT_BUSINESS_ID,
          input: false,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            const anyUsers = await hasRegisteredUsers();
            if (!anyUsers) {
              return {
                data: {
                  ...user,
                  role: 'SUPER_ADMIN',
                  tenantId: DEFAULT_TENANT_ID,
                  businessId: DEFAULT_BUSINESS_ID,
                },
              };
            }

            let targetTenantId = DEFAULT_TENANT_ID;
            let targetBusinessId = DEFAULT_BUSINESS_ID;

            if (ctx?.request) {
              const selfSignupAllowed = await isSelfSignupAllowed();
              if (!selfSignupAllowed) {
                throw new APIError('FORBIDDEN', {
                  message: 'Pendaftaran mandiri dinonaktifkan oleh administrator platform.',
                });
              }

              const reqHost = extractRawHostFromHeaders(ctx.request.headers);
              const domainTenant = await resolveTenantByHost(reqHost);
              if (domainTenant) {
                if (domainTenant.status === 'SUSPENDED') {
                  throw new APIError('FORBIDDEN', {
                    message: 'Organisasi untuk domain ini sedang ditangguhkan.',
                  });
                }
                const currentCount = await countUsersInTenant(domainTenant.id);
                if (currentCount >= domainTenant.maxUsers) {
                  throw new APIError('FORBIDDEN', {
                    message: 'Kuota pengguna pada domain organisasi ini sudah penuh.',
                  });
                }
                targetTenantId = domainTenant.id;
                targetBusinessId = domainTenant.primaryBusinessId || DEFAULT_BUSINESS_ID;
              }
            }

            return {
              data: {
                ...user,
                role: 'STAFF',
                tenantId: targetTenantId,
                businessId: targetBusinessId,
              },
            };
          },
        },
      },
      session: {
        create: {
          before: async (session, ctx) => {
            if (!ctx?.request) return;
            const reqHost = extractRawHostFromHeaders(ctx.request.headers);
            const domainTenant = await resolveTenantByHost(reqHost);
            if (!domainTenant) return;

            const userInfo = await getUserTenantAndRole(String(session.userId));
            if (!userInfo) return;

            if (domainTenant.status === 'SUSPENDED' && userInfo.role !== 'SUPER_ADMIN') {
              throw new APIError('FORBIDDEN', {
                message: 'Organisasi untuk domain ini sedang ditangguhkan.',
              });
            }

            if (userInfo.role !== 'SUPER_ADMIN' && userInfo.tenantId !== domainTenant.id) {
              throw new APIError('FORBIDDEN', {
                message: `Akun Anda tidak terdaftar pada domain ${domainTenant.customDomain}.`,
              });
            }
          },
        },
      },
    },
    advanced: {
      trustedProxyHeaders: true,
      useSecureCookies: isHttpsDeployment,
      defaultCookieAttributes: isHttpsDeployment
        ? {
            httpOnly: true,
            sameSite: 'none',
            secure: true,
            partitioned: true,
            path: '/',
          }
        : {
            httpOnly: true,
            sameSite: 'lax',
            path: '/',
          },
    },
  };
}

let activeOptions: BetterAuthOptions = buildAuthOptions(openSqliteDatabase());
let activeAuth = betterAuth(activeOptions);
let initializedPromise: Promise<void> | null = null;

async function runMigrationsFor(options: BetterAuthOptions): Promise<void> {
  const { toBeCreated, toBeAdded, toBeAddedIndexes, runMigrations } =
    await getMigrations(options);
  if (toBeCreated.length > 0 || toBeAdded.length > 0 || toBeAddedIndexes.length > 0) {
    await runMigrations();
  }
}

export async function ensureAuthMigrated(): Promise<void> {
  if (!initializedPromise) {
    initializedPromise = (async () => {
      const connectionString = resolveDatabaseConnectionString();

      if (connectionString) {
        if (connectionString.includes('[YOUR-PASSWORD]')) {
          console.warn(
            '[Better Auth] DATABASE_URL masih berisi placeholder [YOUR-PASSWORD]. Beralih sementara ke SQLite lokal.'
          );
        } else {
          let candidatePool: Pool | null = null;
          try {
            candidatePool = new Pool({
              connectionString,
              connectionTimeoutMillis: 6000,
              ssl:
                connectionString.includes('localhost') ||
                connectionString.includes('127.0.0.1')
                  ? undefined
                  : { rejectUnauthorized: false },
            });
            await candidatePool.query('SELECT 1');
            const pgOptions = buildAuthOptions(candidatePool);
            await runMigrationsFor(pgOptions);

            pgPool = candidatePool;
            activeOptions = pgOptions;
            activeAuth = betterAuth(pgOptions);
            console.log('[Better Auth] Terhubung ke PostgreSQL (DATABASE_URL).');
            return;
          } catch (err: any) {
            const safeMsg = typeof err?.message === 'string' ? err.message : 'Unknown DB error';
            console.warn(
              `[Better Auth] Koneksi PostgreSQL gagal (${safeMsg}). Beralih sementara ke SQLite lokal.`
            );
            if (candidatePool) {
              await candidatePool.end().catch(() => {});
            }
            pgPool = null;
          }
        }
      }

      const sqlite = openSqliteDatabase();
      const sqliteOptions = buildAuthOptions(sqlite);
      await runMigrationsFor(sqliteOptions);
      activeOptions = sqliteOptions;
      activeAuth = betterAuth(sqliteOptions);
    })().catch((err) => {
      initializedPromise = null;
      throw err;
    });
  }

  return initializedPromise;
}

export function getAuth() {
  return activeAuth;
}

export const auth = {
  get api() {
    return activeAuth.api;
  },
  get handler() {
    return activeAuth.handler;
  },
};

export function getAuthDatabaseType(): 'postgresql' | 'sqlite' {
  return pgPool ? 'postgresql' : 'sqlite';
}

export function getAuthPgPool(): Pool | null {
  return pgPool;
}

export function getAuthSqliteDb(): Database.Database | null {
  if (pgPool) return null;
  return openSqliteDatabase();
}

export function isBetterAuthDashboardConnected(): boolean {
  return Boolean((process.env.BETTER_AUTH_API_KEY || '').trim());
}

export async function hasRegisteredUsers(): Promise<boolean> {
  try {
    if (pgPool) {
      const res = await pgPool.query('SELECT COUNT(*)::int AS cnt FROM "user"');
      return Number(res.rows[0]?.cnt ?? 0) > 0;
    }
    const db = openSqliteDatabase();
    const tableCheck = db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'user'`)
      .get();
    if (!tableCheck) return false;
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM "user"').get() as
      | { cnt: number }
      | undefined;
    return Number(row?.cnt ?? 0) > 0;
  } catch {
    return false;
  }
}
