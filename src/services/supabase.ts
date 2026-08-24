import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_STORAGE_KEY_URL = 'event_ticket_pro_supabase_url';
const SUPABASE_STORAGE_KEY_KEY = 'event_ticket_pro_supabase_key';

export interface SupabaseConfig {
  url: string | null;
  anonKey: string | null;
  projectRef: string | null;
  isValid: boolean;
  source: 'env' | 'localStorage' | 'auto-detected' | 'none';
  errorDetail?: string;
}

/**
 * Safely parse a JWT payload without external dependencies
 */
function decodeJwtPayload(jwt: string): any | null {
  try {
    const parts = jwt.trim().split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (_e) {
    return null;
  }
}

/**
 * Clean and format a potential Supabase URL
 */
function cleanUrl(urlStr: string): string {
  if (!urlStr) return '';
  return urlStr
    .trim()
    .replace(/^["']|["']$/g, '') // remove surrounding quotes
    .replace(/\/+$/, ''); // remove trailing slashes
}

/**
 * Clean and format a potential Supabase Anon Key
 */
function cleanKey(keyStr: string): string {
  if (!keyStr) return '';
  return keyStr
    .trim()
    .replace(/^["']|["']$/g, ''); // remove surrounding quotes
}

/**
 * Safari-safe persistent storage adapter for Supabase Auth (prevents crashes in Safari Private Browsing & maintains session)
 */
const memoryStore = new Map<string, string>();

export const safeStorage = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const val = window.localStorage.getItem(key);
        if (val !== null) return val;
      }
    } catch (_e) {}
    return memoryStore.get(key) || null;
  },
  setItem: (key: string, value: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch (_e) {}
    memoryStore.set(key, value);
  },
  removeItem: (key: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (_e) {}
    memoryStore.delete(key);
  },
};

export function createSafeStorage() {
  return safeStorage;
}

/**
 * Resolve and clean Supabase URL and Key, auto-fixing swapped keys or JWT in URL
 * Crucial: Prioritizes verified production environment variables over stale localStorage from past sessions!
 */
export function resolveSupabaseConfig(): SupabaseConfig {
  const DEFAULT_PROD_URL = 'https://iuatrbjdarcnzfwdvddf.supabase.co';
  const DEFAULT_PROD_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1YXRyYmpkYXJjbnpmd2R2ZGRmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY5NjY4MTcsImV4cCI6MjEwMjU0MjgxN30.t4N5yAKjjsrDWWLR-1iHfRmGngwLL0lgAjyqff5wy7w';

  let envUrl = cleanUrl((import.meta as any).env?.VITE_SUPABASE_URL || '');
  let envKey = cleanKey((import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '');

  const hasLocalStorage = typeof window !== 'undefined' && typeof localStorage !== 'undefined';
  let localUrl = '';
  let localKey = '';

  if (hasLocalStorage) {
    try {
      localUrl = cleanUrl(localStorage.getItem(SUPABASE_STORAGE_KEY_URL) || '');
      localKey = cleanKey(localStorage.getItem(SUPABASE_STORAGE_KEY_KEY) || '');
    } catch (_e) {}
  }

  // If environment variables are provided and valid, prioritize them and clear outdated local cache
  let rawUrl = '';
  let rawKey = '';
  let source: SupabaseConfig['source'] = 'none';

  if (envUrl && envKey && !envUrl.includes('TON-PROJECT-ID') && envKey !== 'TON_ANON_KEY') {
    rawUrl = envUrl;
    rawKey = envKey;
    source = 'env';
    // If localStorage has an old divergent project, purge it to avoid stale Safari cache issues
    if (hasLocalStorage && (localUrl && localUrl !== envUrl)) {
      try {
        localStorage.removeItem(SUPABASE_STORAGE_KEY_URL);
        localStorage.removeItem(SUPABASE_STORAGE_KEY_KEY);
      } catch (_e) {}
    }
  } else if (localUrl && localKey) {
    rawUrl = localUrl;
    rawKey = localKey;
    source = 'localStorage';
  } else {
    rawUrl = envUrl || localUrl || DEFAULT_PROD_URL;
    rawKey = envKey || localKey || DEFAULT_PROD_ANON_KEY;
    source = envUrl ? 'env' : (localUrl ? 'localStorage' : 'auto-detected');
  }

  // Case 1: Inverted variables (rawUrl is a JWT, or rawKey is an URL)
  const isUrlJwt = rawUrl.startsWith('eyJ') || (rawUrl.split('.').length === 3 && !rawUrl.startsWith('http'));
  const isKeyUrl = rawKey.startsWith('http://') || rawKey.startsWith('https://') || rawKey.includes('.supabase.co');

  if (isUrlJwt && isKeyUrl) {
    const temp = rawUrl;
    rawUrl = rawKey;
    rawKey = temp;
    source = 'auto-detected';
  }

  // Case 2: rawUrl is a JWT (e.g. user pasted anon key in VITE_SUPABASE_URL)
  if (rawUrl.startsWith('eyJ') || (rawUrl.split('.').length === 3 && !rawUrl.startsWith('http'))) {
    const payload = decodeJwtPayload(rawUrl);
    if (payload && payload.ref) {
      if (!rawKey || rawKey === 'TON_ANON_KEY') {
        rawKey = rawUrl; // The JWT itself is the anon key
      }
      rawUrl = `https://${payload.ref}.supabase.co`;
      source = 'auto-detected';
    }
  }

  // Case 3: rawKey is a JWT, and rawUrl is empty or placeholder -> auto extract project ref from JWT!
  if ((!rawUrl || rawUrl.includes('TON-PROJECT-ID') || rawUrl === '') && rawKey.startsWith('eyJ')) {
    const payload = decodeJwtPayload(rawKey);
    if (payload && payload.ref) {
      rawUrl = `https://${payload.ref}.supabase.co`;
      source = 'auto-detected';
    }
  }

  // Case 4: rawUrl is only the project ref (e.g. "abcdefghijklmnopqrst")
  if (rawUrl && !rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
    if (/^[a-z0-9]{15,30}$/.test(rawUrl)) {
      rawUrl = `https://${rawUrl}.supabase.co`;
    } else if (rawUrl.includes('.supabase.co')) {
      rawUrl = `https://${rawUrl}`;
    }
  }

  // Validate URL structure
  let validUrl: string | null = null;
  let projectRef: string | null = null;

  if (rawUrl && !rawUrl.includes('TON-PROJECT-ID')) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        validUrl = parsed.origin;
        // Extract project ref if it's a *.supabase.co domain
        if (parsed.hostname.endsWith('.supabase.co')) {
          projectRef = parsed.hostname.split('.')[0];
        }
      }
    } catch (_e) {
      validUrl = null;
    }
  }

  const validKey = rawKey && rawKey !== 'TON_ANON_KEY' && rawKey.length > 20 ? rawKey : null;
  const isValid = Boolean(validUrl && validKey);

  return {
    url: validUrl,
    anonKey: validKey,
    projectRef,
    isValid,
    source: isValid ? source : 'none',
  };
}

let cachedClient: SupabaseClient | null = null;
let lastClientKey = '';

/**
 * Get or initialize the Supabase client safely with Safari-compatible storage
 */
export function getSupabaseClient(): SupabaseClient | null {
  const config = resolveSupabaseConfig();
  if (!config.isValid || !config.url || !config.anonKey) {
    return null;
  }

  const currentKey = `${config.url}::${config.anonKey}`;
  if (cachedClient && lastClientKey === currentKey) {
    return cachedClient;
  }

  try {
    cachedClient = createClient(config.url, config.anonKey, {
      auth: {
        storage: typeof window !== 'undefined' && window.localStorage ? window.localStorage : createSafeStorage(),
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
    lastClientKey = currentKey;
    return cachedClient;
  } catch (err) {
    console.warn('[SUPABASE_INIT] Notice instanciation Supabase:', err);
    return null;
  }
}

/**
 * Update custom Supabase credentials in local storage
 */
export function saveCustomSupabaseCredentials(url: string, anonKey: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SUPABASE_STORAGE_KEY_URL, cleanUrl(url));
      localStorage.setItem(SUPABASE_STORAGE_KEY_KEY, cleanKey(anonKey));
    }
  } catch (_e) {}
  cachedClient = null;
  lastClientKey = '';
}

/**
 * Reset credentials to environment variables
 */
export function resetSupabaseCredentials(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SUPABASE_STORAGE_KEY_URL);
      localStorage.removeItem(SUPABASE_STORAGE_KEY_KEY);
    }
  } catch (_e) {}
  cachedClient = null;
  lastClientKey = '';
}
