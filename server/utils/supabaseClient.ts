import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadAppEnv } from './envLoader';

loadAppEnv();

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';
let supabaseDisabledDueToError = false;

export function disableSupabase(): void {
  supabaseDisabledDueToError = true;
}

export function isSupabaseConfigured(): boolean {
  if (supabaseDisabledDueToError) return false;
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return Boolean(url && key && /^https?:\/\//i.test(url));
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const signature = `${url}|${key}`;

  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedSignature = signature;
  return cachedClient;
}

export function getStorageMode(): 'SUPABASE' | 'LOCAL_FALLBACK' {
  return isSupabaseConfigured() ? 'SUPABASE' : 'LOCAL_FALLBACK';
}

export async function safeSupabaseQuery<T>(
  queryFn: (client: SupabaseClient) => Promise<{ data: T | null; error: any }>
): Promise<{ data: T | null; error: any }> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return { data: null, error: new Error('Supabase not configured or disabled') };
  }
  try {
    const result = await queryFn(client);
    if (result.error && typeof result.error.message === 'string') {
      const msg = result.error.message.toLowerCase();
      if (msg.includes('permission denied') || msg.includes('policy') || msg.includes('does not exist') || msg.includes('relation')) {
        disableSupabase();
      }
    }
    return result;
  } catch (err: any) {
    if (err && typeof err.message === 'string') {
      const msg = err.message.toLowerCase();
      if (msg.includes('permission denied') || msg.includes('policy') || msg.includes('does not exist') || msg.includes('relation')) {
        disableSupabase();
      }
    }
    return { data: null, error: err };
  }
}
