import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { loadAppEnv } from './envLoader';

loadAppEnv();

export interface ErpMigrationSummary {
  enabled: boolean;
  applied: string[];
  alreadyUpToDate: number;
  failed: { filename: string; error: string }[];
}

function resolveDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DB_URL ||
    ''
  ).trim();
}

let cachedSummary: ErpMigrationSummary = {
  enabled: false,
  applied: [],
  alreadyUpToDate: 0,
  failed: [],
};

export function getLastErpMigrationSummary(): ErpMigrationSummary {
  return cachedSummary;
}

export async function ensureErpSchemaMigrated(): Promise<ErpMigrationSummary> {
  const connectionString = resolveDatabaseUrl();
  if (!connectionString || connectionString.includes('[YOUR-PASSWORD]')) {
    cachedSummary = { enabled: false, applied: [], alreadyUpToDate: 0, failed: [] };
    return cachedSummary;
  }

  const sqlDir = path.resolve(process.cwd(), 'server/sql');
  if (!fs.existsSync(sqlDir)) {
    cachedSummary = { enabled: true, applied: [], alreadyUpToDate: 0, failed: [] };
    return cachedSummary;
  }

  const files = fs
    .readdirSync(sqlDir)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 8000,
    ssl:
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
        ? undefined
        : { rejectUnauthorized: false },
  });

  const applied: string[] = [];
  const failed: { filename: string; error: string }[] = [];
  let alreadyUpToDate = 0;

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public._zyvora_migrations (
        filename TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const existingRows = await pool.query<{ filename: string; checksum: string }>(
      'SELECT filename, checksum FROM public._zyvora_migrations'
    );
    const appliedMap = new Map<string, string>(
      existingRows.rows.map((r) => [r.filename, r.checksum])
    );

    for (const filename of files) {
      const fullPath = path.join(sqlDir, filename);
      const sqlContent = fs.readFileSync(fullPath, 'utf-8');
      const checksum = crypto.createHash('sha256').update(sqlContent).digest('hex');

      if (appliedMap.get(filename) === checksum) {
        alreadyUpToDate += 1;
        continue;
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(sqlContent);
        await client.query(
          `INSERT INTO public._zyvora_migrations (filename, checksum, applied_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (filename) DO UPDATE
           SET checksum = EXCLUDED.checksum, applied_at = NOW()`,
          [filename, checksum]
        );
        await client.query('COMMIT');
        applied.push(filename);
      } catch (err: any) {
        await client.query('ROLLBACK').catch(() => {});
        const message = typeof err?.message === 'string' ? err.message : 'Migration error';
        failed.push({ filename, error: message });
        console.warn(`[ERP Migrator] Migrasi ${filename} dilewati: ${message}`);
      } finally {
        client.release();
      }
    }

    // Ensure Supabase service_role and future tables always have schema/table grants
    await pool
      .query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
            EXECUTE 'GRANT USAGE ON SCHEMA public TO service_role';
            EXECUTE 'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role';
            EXECUTE 'GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role';
            EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role';
            EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role';
          END IF;
        END $$;
      `)
      .catch(() => {});

    if (applied.length > 0) {
      await pool.query(`NOTIFY pgrst, 'reload schema'`).catch(() => {});
    }

    console.log(
      `[ERP Migrator] Selesai: ${applied.length} migrasi diterapkan, ${alreadyUpToDate} sudah terbaru, ${failed.length} dilewati.`
    );

    cachedSummary = {
      enabled: true,
      applied,
      alreadyUpToDate,
      failed,
    };
    return cachedSummary;
  } catch (err: any) {
    const message = typeof err?.message === 'string' ? err.message : 'Unknown error';
    console.warn(`[ERP Migrator] Tidak dapat menjalankan migrasi otomatis: ${message}`);
    cachedSummary = {
      enabled: false,
      applied,
      alreadyUpToDate,
      failed: [{ filename: 'connection', error: message }],
    };
    return cachedSummary;
  } finally {
    await pool.end().catch(() => {});
  }
}
