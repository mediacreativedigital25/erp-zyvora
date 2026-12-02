import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import type { IncomingHttpHeaders } from 'node:http';
import { getAuthPgPool, getAuthSqliteDb } from '../../lib/auth';

export type DomainVerificationStatus = 'UNCONFIGURED' | 'PENDING' | 'VERIFIED';

export interface DomainTenantRecord {
  id: string;
  tenantCode: string;
  tenantName: string;
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  customDomain: string;
  domainStatus: DomainVerificationStatus;
  domainVerificationToken: string;
  domainVerifiedAt: string | null;
  domainBrandingName: string;
  domainBrandingTagline: string;
  domainLogoUrl: string;
  maxUsers: number;
  primaryBusinessId: string | null;
}

export interface DomainDnsVerificationResult {
  domain: string;
  verified: boolean;
  txtMatched: boolean;
  cnameMatched: boolean;
  dnsResolvable: boolean;
  cloudflareProxiedLikely: boolean;
  records: {
    cname: string[];
    ipv4: string[];
    txt: string[];
  };
  checkedAt: string;
  message: string;
}

const DOMAIN_REGEX =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;

// Common Cloudflare Anycast IPv4 prefixes for helpful proxy detection in diagnostics
const CLOUDFLARE_IPV4_PREFIXES = [
  '104.16.',
  '104.17.',
  '104.18.',
  '104.19.',
  '104.20.',
  '104.21.',
  '104.22.',
  '104.24.',
  '104.25.',
  '104.26.',
  '104.27.',
  '172.64.',
  '172.65.',
  '172.66.',
  '172.67.',
  '162.158.',
  '162.159.',
  '188.114.',
  '190.93.',
  '197.234.',
  '198.41.',
  '103.21.',
  '103.22.',
  '103.31.',
  '141.101.',
  '108.162.',
  '131.0.72.',
];

let domainCacheTimestamp = 0;
let cachedTenantsByDomain = new Map<string, DomainTenantRecord>();
let cachedAllCustomDomains: string[] = [];
const CACHE_TTL_MS = 15_000;

export function invalidateDomainCache(): void {
  domainCacheTimestamp = 0;
}

export function normalizeDomainHost(raw: string | undefined | null): string {
  if (!raw) return '';
  let val = String(raw).trim().toLowerCase();
  if (!val) return '';
  val = val.replace(/^https?:\/\//i, '');
  val = val.split('/')[0] || '';
  val = val.split('?')[0] || '';
  val = val.split('#')[0] || '';
  // Strip IPv6 brackets if any, or port suffix (:3000, :443)
  if (val.startsWith('[')) {
    const endIdx = val.indexOf(']');
    if (endIdx !== -1) {
      val = val.slice(0, endIdx + 1);
    }
  } else {
    val = val.replace(/:\d+$/, '');
  }
  val = val.replace(/\.+$/, '');
  return val.trim();
}

export function isValidCustomDomain(raw: string): boolean {
  const domain = normalizeDomainHost(raw);
  if (!domain) return false;
  if (domain === 'localhost' || domain === '127.0.0.1' || domain === '::1') return false;
  if (IPV4_REGEX.test(domain)) return false;
  if (domain.includes('*')) return false;
  return DOMAIN_REGEX.test(domain);
}

export function generateDomainVerificationToken(): string {
  return `zyvora-verify-${crypto.randomBytes(12).toString('hex')}`;
}

export function extractRawHostFromHeaders(
  headers: IncomingHttpHeaders | Headers | Record<string, string | string[] | undefined>
): string {
  const readHeader = (name: string): string => {
    if (headers instanceof Headers) {
      return headers.get(name) || '';
    }
    const raw = (headers as Record<string, string | string[] | undefined>)[name];
    if (Array.isArray(raw)) return raw[0] || '';
    return typeof raw === 'string' ? raw : '';
  };

  const zyvoraHost = readHeader('x-zyvora-host').split(',')[0]?.trim();
  const originalHost = readHeader('x-original-host').split(',')[0]?.trim();
  const forwardedHost = readHeader('x-forwarded-host').split(',')[0]?.trim();
  const host = readHeader('host').split(',')[0]?.trim();
  return (zyvoraHost || originalHost || forwardedHost || host || '').trim();
}

export function extractClientIpFromHeaders(
  headers: IncomingHttpHeaders | Headers | Record<string, string | string[] | undefined>,
  fallbackIp = ''
): string {
  const readHeader = (name: string): string => {
    if (headers instanceof Headers) {
      return headers.get(name) || '';
    }
    const raw = (headers as Record<string, string | string[] | undefined>)[name];
    if (Array.isArray(raw)) return raw[0] || '';
    return typeof raw === 'string' ? raw : '';
  };

  const cfIp = readHeader('cf-connecting-ip').trim();
  if (cfIp) return cfIp;

  const forwardedFor = readHeader('x-forwarded-for').split(',')[0]?.trim();
  if (forwardedFor) return forwardedFor;

  const realIp = readHeader('x-real-ip').trim();
  if (realIp) return realIp;

  return fallbackIp;
}

export function isHttpsProxyHeaders(
  headers: IncomingHttpHeaders | Headers | Record<string, string | string[] | undefined>,
  reqSecure = false
): boolean {
  if (reqSecure) return true;
  const readHeader = (name: string): string => {
    if (headers instanceof Headers) {
      return headers.get(name) || '';
    }
    const raw = (headers as Record<string, string | string[] | undefined>)[name];
    if (Array.isArray(raw)) return raw[0] || '';
    return typeof raw === 'string' ? raw : '';
  };

  const proto = readHeader('x-forwarded-proto').toLowerCase();
  if (proto.split(',').some((p) => p.trim() === 'https')) {
    return true;
  }

  const cfVisitor = readHeader('cf-visitor').trim();
  if (cfVisitor) {
    try {
      const parsed = JSON.parse(cfVisitor) as { scheme?: string };
      if (String(parsed?.scheme || '').toLowerCase() === 'https') {
        return true;
      }
    } catch {
      if (cfVisitor.toLowerCase().includes('"https"')) {
        return true;
      }
    }
  }

  return false;
}

async function refreshDomainCache(): Promise<void> {
  const now = Date.now();
  if (now - domainCacheTimestamp < CACHE_TTL_MS && domainCacheTimestamp > 0) {
    return;
  }

  const nextMap = new Map<string, DomainTenantRecord>();
  const nextDomains: string[] = [];

  try {
    const pg = getAuthPgPool();
    if (pg) {
      const res = await pg.query(`
        SELECT
          t.id::text AS id,
          t.tenant_code,
          t.tenant_name,
          t.status,
          COALESCE(t.custom_domain, '') AS custom_domain,
          COALESCE(t.domain_status, 'UNCONFIGURED') AS domain_status,
          COALESCE(t.domain_verification_token, '') AS domain_verification_token,
          t.domain_verified_at,
          COALESCE(t.domain_branding_name, '') AS domain_branding_name,
          COALESCE(t.domain_branding_tagline, '') AS domain_branding_tagline,
          COALESCE(t.domain_logo_url, '') AS domain_logo_url,
          COALESCE(t.max_users, 25) AS max_users,
          (
            SELECT b.id::text
            FROM public.businesses b
            WHERE b.tenant_id::text = t.id::text
            ORDER BY b.created_at ASC
            LIMIT 1
          ) AS primary_business_id
        FROM public.tenants t
        WHERE COALESCE(t.custom_domain, '') <> ''
      `);

      for (const r of res.rows) {
        const normalized = normalizeDomainHost(String(r.custom_domain || ''));
        if (!normalized) continue;
        const record: DomainTenantRecord = {
          id: String(r.id),
          tenantCode: String(r.tenant_code),
          tenantName: String(r.tenant_name),
          status:
            String(r.status).toUpperCase() === 'SUSPENDED'
              ? 'SUSPENDED'
              : String(r.status).toUpperCase() === 'TRIAL'
                ? 'TRIAL'
                : 'ACTIVE',
          customDomain: normalized,
          domainStatus:
            String(r.domain_status).toUpperCase() === 'VERIFIED'
              ? 'VERIFIED'
              : String(r.domain_status).toUpperCase() === 'PENDING'
                ? 'PENDING'
                : 'UNCONFIGURED',
          domainVerificationToken: String(r.domain_verification_token || ''),
          domainVerifiedAt: r.domain_verified_at ? new Date(r.domain_verified_at).toISOString() : null,
          domainBrandingName: String(r.domain_branding_name || ''),
          domainBrandingTagline: String(r.domain_branding_tagline || ''),
          domainLogoUrl: String(r.domain_logo_url || ''),
          maxUsers: Number(r.max_users || 25),
          primaryBusinessId: r.primary_business_id ? String(r.primary_business_id) : null,
        };
        nextMap.set(normalized, record);
        nextDomains.push(normalized);
      }
    } else {
      const sqlite = getAuthSqliteDb();
      if (sqlite) {
        const tableExists = sqlite
          .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'platform_tenants'`)
          .get();
        if (tableExists) {
          const cols = sqlite
            .prepare(`PRAGMA table_info(platform_tenants)`)
            .all() as Array<{ name: string }>;
          const colSet = new Set(cols.map((c) => c.name));
          if (colSet.has('custom_domain')) {
            const rows = sqlite
              .prepare(`SELECT * FROM platform_tenants WHERE COALESCE(custom_domain, '') <> ''`)
              .all() as Array<Record<string, any>>;
            for (const r of rows) {
              const normalized = normalizeDomainHost(String(r.custom_domain || ''));
              if (!normalized) continue;
              const record: DomainTenantRecord = {
                id: String(r.id),
                tenantCode: String(r.tenant_code),
                tenantName: String(r.tenant_name),
                status:
                  String(r.status).toUpperCase() === 'SUSPENDED'
                    ? 'SUSPENDED'
                    : String(r.status).toUpperCase() === 'TRIAL'
                      ? 'TRIAL'
                      : 'ACTIVE',
                customDomain: normalized,
                domainStatus:
                  String(r.domain_status || '').toUpperCase() === 'VERIFIED'
                    ? 'VERIFIED'
                    : String(r.domain_status || '').toUpperCase() === 'PENDING'
                      ? 'PENDING'
                      : 'UNCONFIGURED',
                domainVerificationToken: String(r.domain_verification_token || ''),
                domainVerifiedAt: r.domain_verified_at ? String(r.domain_verified_at) : null,
                domainBrandingName: String(r.domain_branding_name || ''),
                domainBrandingTagline: String(r.domain_branding_tagline || ''),
                domainLogoUrl: String(r.domain_logo_url || ''),
                maxUsers: Number(r.max_users || 25),
                primaryBusinessId: null,
              };
              nextMap.set(normalized, record);
              nextDomains.push(normalized);
            }
          }
        }
      }
    }
  } catch {
    // Keep prior cache or empty set if tables are not yet initialized
  }

  cachedTenantsByDomain = nextMap;
  cachedAllCustomDomains = nextDomains;
  domainCacheTimestamp = now;
}

export async function resolveTenantByHost(rawHost: string | undefined | null): Promise<DomainTenantRecord | null> {
  const normalized = normalizeDomainHost(rawHost);
  if (!normalized) return null;
  await refreshDomainCache();
  return cachedTenantsByDomain.get(normalized) ?? null;
}

export async function listRegisteredCustomDomains(): Promise<string[]> {
  await refreshDomainCache();
  return [...cachedAllCustomDomains];
}

function withDnsTimeout<T>(promise: Promise<T>, timeoutMs = 4000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DNS timeout')), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function cleanTxtRecordValue(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^"+|"+$/g, '')
    .replace(/\\"/g, '"')
    .trim();
}

interface DohAnswer {
  type?: number;
  data?: string;
}

interface DohResponse {
  Status?: number;
  Answer?: DohAnswer[];
}

async function queryDohRecords(name: string, type: 'TXT' | 'A' | 'CNAME'): Promise<string[]> {
  const endpoints = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
  ];
  const typeCode = type === 'TXT' ? 16 : type === 'CNAME' ? 5 : 1;
  const results = new Set<string>();

  await Promise.allSettled(
    endpoints.map(async (url) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(url, {
          headers: { accept: 'application/dns-json' },
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as DohResponse;
        const answers = Array.isArray(json?.Answer) ? json.Answer : [];
        for (const ans of answers) {
          if (ans.type !== undefined && ans.type !== typeCode) continue;
          const raw = String(ans.data || '').trim();
          if (!raw) continue;
          if (type === 'TXT') {
            const cleaned = cleanTxtRecordValue(raw);
            if (cleaned) results.add(cleaned);
          } else if (type === 'CNAME') {
            const normalized = normalizeDomainHost(raw);
            if (normalized) results.add(normalized);
          } else {
            results.add(raw);
          }
        }
      } catch {
        // Ignore individual DoH endpoint failure
      } finally {
        clearTimeout(timer);
      }
    })
  );

  return Array.from(results);
}

export async function verifyCustomDomainDns(
  rawDomain: string,
  verificationToken: string,
  expectedCnameTarget?: string
): Promise<DomainDnsVerificationResult> {
  const domain = normalizeDomainHost(rawDomain);
  const checkedAt = new Date().toISOString();
  const normalizedExpectedTarget = normalizeDomainHost(expectedCnameTarget);
  const normalizedToken = cleanTxtRecordValue(verificationToken);

  if (!domain || !isValidCustomDomain(domain)) {
    return {
      domain: domain || rawDomain,
      verified: false,
      txtMatched: false,
      cnameMatched: false,
      dnsResolvable: false,
      cloudflareProxiedLikely: false,
      records: { cname: [], ipv4: [], txt: [] },
      checkedAt,
      message: 'Format domain tidak valid.',
    };
  }

  const txtHost = `_zyvora-verify.${domain}`;

  const [
    cnameRes,
    ipv4Res,
    txtSubRes,
    txtApexRes,
    dohTxtSub,
    dohTxtApex,
    dohIpv4,
    dohCname,
  ] = await Promise.allSettled([
    withDnsTimeout(dns.resolveCname(domain)),
    withDnsTimeout(dns.resolve4(domain)),
    withDnsTimeout(dns.resolveTxt(txtHost)),
    withDnsTimeout(dns.resolveTxt(domain)),
    queryDohRecords(txtHost, 'TXT'),
    queryDohRecords(domain, 'TXT'),
    queryDohRecords(domain, 'A'),
    queryDohRecords(domain, 'CNAME'),
  ]);

  const sysCname =
    cnameRes.status === 'fulfilled' ? cnameRes.value.map((c) => normalizeDomainHost(c)) : [];
  const sysIpv4 = ipv4Res.status === 'fulfilled' ? ipv4Res.value : [];
  const sysTxtSub =
    txtSubRes.status === 'fulfilled'
      ? txtSubRes.value.map((chunks) => cleanTxtRecordValue(chunks.join('')))
      : [];
  const sysTxtApex =
    txtApexRes.status === 'fulfilled'
      ? txtApexRes.value.map((chunks) => cleanTxtRecordValue(chunks.join('')))
      : [];

  const cname = Array.from(
    new Set([...sysCname, ...(dohCname.status === 'fulfilled' ? dohCname.value : [])])
  ).filter(Boolean);
  const ipv4 = Array.from(
    new Set([...sysIpv4, ...(dohIpv4.status === 'fulfilled' ? dohIpv4.value : [])])
  ).filter(Boolean);
  const txt = Array.from(
    new Set([
      ...sysTxtSub,
      ...sysTxtApex,
      ...(dohTxtSub.status === 'fulfilled' ? dohTxtSub.value : []),
      ...(dohTxtApex.status === 'fulfilled' ? dohTxtApex.value : []),
    ])
  ).filter(Boolean);

  const txtMatched = Boolean(normalizedToken && txt.some((t) => cleanTxtRecordValue(t) === normalizedToken));
  const cnameMatched = Boolean(
    normalizedExpectedTarget &&
      cname.some((c) => c === normalizedExpectedTarget || c.endsWith(`.${normalizedExpectedTarget}`))
  );
  const dnsResolvable = cname.length > 0 || ipv4.length > 0;
  const cloudflareProxiedLikely = ipv4.some((ip) =>
    CLOUDFLARE_IPV4_PREFIXES.some((prefix) => ip.startsWith(prefix))
  );

  // Domain is verified when ownership TXT matches OR CNAME matches target
  const verified = txtMatched || cnameMatched;

  let message = '';
  if (verified && cloudflareProxiedLikely) {
    message = 'Domain terverifikasi dan terdeteksi berjalan di balik proxy Cloudflare.';
  } else if (verified) {
    message = 'Kepemilikan DNS domain berhasil diverifikasi.';
  } else if (dnsResolvable && cloudflareProxiedLikely) {
    message = `Domain sudah mengarah ke Cloudflare, namun record TXT verifikasi (${txtHost}) belum cocok atau masih propagasi.`;
  } else if (dnsResolvable) {
    message = `DNS A/CNAME terdeteksi, tambahkan TXT record pada ${txtHost} agar kepemilikan domain terverifikasi.`;
  } else {
    message = `Belum ada record DNS CNAME, A, atau TXT yang terdeteksi untuk ${domain}.`;
  }

  return {
    domain,
    verified,
    txtMatched,
    cnameMatched,
    dnsResolvable,
    cloudflareProxiedLikely,
    records: { cname, ipv4, txt },
    checkedAt,
    message,
  };
}
