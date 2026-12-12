import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = import.meta.env as Record<string, string | undefined>;

export const SUPABASE_URL = (
  env.VITE_SUPABASE_URL ||
  env.NEXT_PUBLIC_SUPABASE_URL ||
  ''
).trim();

export const SUPABASE_ANON_KEY = (
  env.VITE_SUPABASE_ANON_KEY ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim();

export const DEFAULT_OUTLET_SLUG = (env.VITE_OUTLET_SLUG || 'jagakarsa').trim() || 'jagakarsa';

const hasValidUrlFormat = /^https?:\/\/.+/i.test(SUPABASE_URL);

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    hasValidUrlFormat &&
    !SUPABASE_URL.includes('your-project-id') &&
    !SUPABASE_ANON_KEY.includes('your-supabase-anon-key')
);

let client: SupabaseClient | null = null;
let initError: string | null = null;

if (SUPABASE_URL && !hasValidUrlFormat) {
  initError = `Format VITE_SUPABASE_URL tidak valid ("${SUPABASE_URL}"). Harus diawali https://`;
} else if (isSupabaseConfigured) {
  try {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  } catch (err) {
    initError = err instanceof Error ? err.message : 'Gagal menginisialisasi Supabase client.';
  }
}

export const supabase = client;
export const supabaseInitError = initError;
