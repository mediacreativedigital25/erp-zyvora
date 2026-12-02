import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadAppEnv } from '../utils/envLoader';
import { getSupabaseAdminClient } from '../utils/supabaseClient';
import {
  DEFAULT_TENANT_ID,
} from '../utils/authContext';
import type {
  AuditLogEntry,
  BusinessIdentityRecord,
} from '../routes/businessIdentity';

loadAppEnv();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const BUSINESS_FILE = path.join(DATA_DIR, 'business-identity.json');
const AUDIT_FILE = path.join(DATA_DIR, 'business-audit-logs.json');

async function syncProfilBisnisToSupabase() {
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    console.error(
      'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server environment.'
    );
    process.exit(1);
  }

  // 1. Pastikan Tenant default ada
  const { error: tenantErr } = await supabase.from('tenants').upsert(
    {
      id: DEFAULT_TENANT_ID,
      tenant_code: 'TNT-001',
      tenant_name: 'Hizaki Enterprise Group',
      tier: 'ENTERPRISE',
      status: 'ACTIVE',
    },
    { onConflict: 'id' }
  );
  if (tenantErr) {
    throw new Error(`Gagal sinkronisasi tabel tenants: ${tenantErr.message}`);
  }

  // 2. Migrasi data lokal business-identity.json jika ada
  let syncedBusinesses = 0;
  if (fs.existsSync(BUSINESS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(BUSINESS_FILE, 'utf-8'));
    const list: BusinessIdentityRecord[] = Array.isArray(raw) ? raw : [raw];
    for (const item of list) {
      if (!item?.businessId) continue;
      const { error } = await supabase.from('businesses').upsert(
        {
          id: item.businessId,
          tenant_id: item.tenantId || DEFAULT_TENANT_ID,
          business_code: item.businessCode,
          business_name: item.businessName,
          commercial_name: item.commercialName || item.displayName || item.businessName,
          business_type: item.businessType,
          business_category: item.businessCategory || 'EVENT_WEDDING',
          description: item.description || '',
          established_date: item.establishedDate || null,
          business_status: item.businessStatus || 'ACTIVE',
          logo: item.logo || null,
          headquarters_address: item.headquartersAddress || {},
          tax_info: item.taxInfo || {},
          tax_version: item.taxVersion || 1,
          tax_updated_at: item.taxUpdatedAt || item.updatedAt || new Date().toISOString(),
          branding: item.branding || {},
          branding_updated_at: item.brandingUpdatedAt || item.updatedAt || new Date().toISOString(),
          primary_contact: item.primaryContact || '',
          contact_email: item.contactEmail || '',
          contact_phone: item.contactPhone || '',
          website: item.website || '',
          updated_at: item.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error) {
        throw new Error(`Gagal sinkronisasi business ${item.businessCode}: ${error.message}`);
      }
      syncedBusinesses += 1;
    }
  }

  // 3. Migrasi Audit Log lokal jika ada
  let syncedLogs = 0;
  if (fs.existsSync(AUDIT_FILE)) {
    const logs = JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf-8')) as AuditLogEntry[];
    if (Array.isArray(logs) && logs.length > 0) {
      for (const log of logs) {
        const { error } = await supabase.from('audit_logs').upsert(
          {
            id: log.id,
            tenant_id: log.tenantId || DEFAULT_TENANT_ID,
            business_id: log.businessId,
            module: log.module || 'PROFIL_BISNIS',
            entity_type: log.entityType || 'BUSINESS_GENERAL_INFO',
            entity_id: log.entityId,
            action: log.action,
            actor_id: log.actorId,
            actor_name: log.actorName,
            actor_email: log.actorEmail,
            actor_role: log.actorRole,
            before_data: log.beforeData || {},
            after_data: log.afterData || {},
            changed_fields: log.changedFields || [],
            created_at: log.createdAt,
          },
          { onConflict: 'id' }
        );
        if (error) {
          throw new Error(`Gagal sinkronisasi audit log ${log.id}: ${error.message}`);
        }
        syncedLogs += 1;
      }
    }
  }

  console.log(
    `Migrasi Modul Profil Bisnis selesai: ${syncedBusinesses} bisnis dan ${syncedLogs} audit log disinkronkan ke Supabase.`
  );
}

syncProfilBisnisToSupabase().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
