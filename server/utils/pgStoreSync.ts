import { Pool } from 'pg';
import { loadAppEnv } from './envLoader';

loadAppEnv();

function resolveDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DB_URL ||
    ''
  ).trim();
}

let sharedPool: Pool | null = null;
let initialized = false;
const storeCache = new Map<string, unknown>();
const writeQueues = new Map<string, Promise<void>>();

function getPool(): Pool | null {
  const connectionString = resolveDatabaseUrl();
  if (!connectionString || connectionString.includes('[YOUR-PASSWORD]')) {
    return null;
  }
  if (!sharedPool) {
    sharedPool = new Pool({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 8000,
      ssl:
        connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
          ? undefined
          : { rejectUnauthorized: false },
    });
  }
  return sharedPool;
}

export function isPgStoreEnabled(): boolean {
  return Boolean(getPool());
}

export async function initPgStoreSync(): Promise<void> {
  if (initialized) return;
  const pool = getPool();
  if (!pool) {
    initialized = true;
    return;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.erp_kv_stores (
        store_key TEXT PRIMARY KEY,
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const res = await pool.query<{ store_key: string; payload: unknown }>(
      'SELECT store_key, payload FROM public.erp_kv_stores'
    );
    for (const row of res.rows) {
      storeCache.set(row.store_key, row.payload);
    }
    initialized = true;
  } catch (err) {
    console.warn(
      '[pgStoreSync] Gagal menginisialisasi live DB store cache:',
      err instanceof Error ? err.message : err
    );
  }
}

export async function hydratePgStore<T>(
  storeKey: string,
  loadInitialOrLocal: () => T,
  writeLocalCache?: (data: T) => void
): Promise<T> {
  if (!initialized) {
    await initPgStoreSync();
  }

  if (storeCache.has(storeKey)) {
    const data = storeCache.get(storeKey) as T;
    if (writeLocalCache) {
      try {
        writeLocalCache(data);
      } catch {
        // Ignore non-fatal local cache write error
      }
    }
    return data;
  }

  const initial = loadInitialOrLocal();
  storeCache.set(storeKey, initial);

  const pool = getPool();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO public.erp_kv_stores (store_key, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (store_key) DO NOTHING`,
        [storeKey, JSON.stringify(initial)]
      );
      const fresh = await pool.query<{ payload: T }>(
        'SELECT payload FROM public.erp_kv_stores WHERE store_key = $1',
        [storeKey]
      );
      if (fresh.rows[0]?.payload !== undefined) {
        const dbData = fresh.rows[0].payload;
        storeCache.set(storeKey, dbData);
        if (writeLocalCache) {
          try {
            writeLocalCache(dbData);
          } catch {
            // ignore
          }
        }
        return dbData;
      }
    } catch (err) {
      console.warn(
        `[pgStoreSync] Gagal seed store "${storeKey}" ke PostgreSQL:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return initial;
}

export function getCachedPgStore<T>(storeKey: string): T | null {
  if (!storeCache.has(storeKey)) return null;
  return storeCache.get(storeKey) as T;
}

export function persistPgStore(storeKey: string, data: unknown): Promise<void> {
  storeCache.set(storeKey, data);

  const pool = getPool();
  if (!pool) return Promise.resolve();

  const prev = writeQueues.get(storeKey) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      await pool.query(
        `INSERT INTO public.erp_kv_stores (store_key, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (store_key) DO UPDATE
         SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [storeKey, JSON.stringify(data)]
      );
    })
    .catch((err) => {
      console.warn(
        `[pgStoreSync] Gagal menyimpan store "${storeKey}" ke PostgreSQL:`,
        err instanceof Error ? err.message : err
      );
    });

  writeQueues.set(storeKey, next);
  return next;
}

export async function flushAllPgStores(): Promise<void> {
  await Promise.all(Array.from(writeQueues.values()));
}
