import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.ts';

const RUNTIME_CONFIG_KEY = 'alexandria_supabase_runtime_v1';
const FORCE_DEMO_KEY = 'nalanda_force_demo_v1';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
}

export function isForcedDemoMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(FORCE_DEMO_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setForcedDemoMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(FORCE_DEMO_KEY, 'true');
    } else {
      window.localStorage.removeItem(FORCE_DEMO_KEY);
    }
    cachedClient = null;
    cachedKey = '';
  } catch {
    // ignore storage restriction
  }
}

function decodeJwtRole(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function assertSafePublicAnonKey(key: string): void {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) {
    throw new Error(
      'Security block: Never enter a Supabase secret key (sb_secret_*) in the browser. Only the publishable or anon key is permitted client-side.'
    );
  }
  const role = decodeJwtRole(trimmed);
  if (role === 'service_role') {
    throw new Error(
      'Security block: Never enter SUPABASE_SERVICE_ROLE_KEY in the browser. Only the public anon/publishable key is permitted client-side.'
    );
  }
}

export function getEnvSupabaseConfig(): SupabaseRuntimeConfig | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim() ?? '';
  const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!url || !anonKey || url.includes('your-project-ref')) {
    return null;
  }
  assertSafePublicAnonKey(anonKey);
  return { url, anonKey };
}

export function getRuntimeSupabaseConfig(): SupabaseRuntimeConfig | null {
  if (isForcedDemoMode()) return null;

  const envCfg = getEnvSupabaseConfig();
  if (envCfg) return envCfg;

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SupabaseRuntimeConfig>;
    if (!parsed.url || !parsed.anonKey) return null;
    assertSafePublicAnonKey(parsed.anonKey);
    return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim() };
  } catch {
    return null;
  }
}

let cachedClient: SupabaseClient<Database> | null = null;
let cachedKey = '';

export function saveRuntimeSupabaseConfig(config: SupabaseRuntimeConfig | null): void {
  if (typeof window === 'undefined') return;
  if (!config) {
    window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
    cachedClient = null;
    cachedKey = '';
    return;
  }
  assertSafePublicAnonKey(config.anonKey);
  setForcedDemoMode(false);
  window.localStorage.setItem(
    RUNTIME_CONFIG_KEY,
    JSON.stringify({ url: config.url.trim(), anonKey: config.anonKey.trim() })
  );
  cachedClient = null;
  cachedKey = '';
}

export function isSupabaseConfigured(): boolean {
  return getRuntimeSupabaseConfig() !== null;
}

export function getSupabaseClient(): SupabaseClient<Database> | null {
  const cfg = getRuntimeSupabaseConfig();
  if (!cfg) return null;
  const cacheSig = `${cfg.url}|${cfg.anonKey}`;
  if (!cachedClient || cachedKey !== cacheSig) {
    cachedClient = createClient<Database>(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cachedKey = cacheSig;
  }
  return cachedClient;
}
