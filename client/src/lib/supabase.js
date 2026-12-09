import { createClient } from '@supabase/supabase-js';
const env = import.meta.env || (typeof process !== 'undefined' ? process.env : {}) || {};
export const normalizeSupabaseUrl = (rawUrl) => {
    if (!rawUrl)
        return '';
    let url = rawUrl.trim();
    // If user pasted dashboard URL: https://supabase.com/dashboard/project/<ref>
    const dashboardMatch = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9_-]+)/i);
    if (dashboardMatch) {
        return `https://${dashboardMatch[1]}.supabase.co`;
    }
    // Ensure scheme
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = `https://${url}`;
    }
    try {
        const parsed = new URL(url);
        if (parsed.hostname.endsWith('supabase.co')) {
            // Standard Supabase domain: must only have the host origin, without /rest/v1 or trailing slash
            return `https://${parsed.host}`;
        }
        // Self-hosted or proxy URL: preserve base path, strip /rest/v1 or /auth/v1 or /storage/v1
        const cleanPath = parsed.pathname.replace(/\/(rest|auth|storage)\/v1\/?$/i, '').replace(/\/+$/, '');
        return `${parsed.origin}${cleanPath}`;
    }
    catch {
        return url.replace(/\/+$/, '');
    }
};
let useProxyFallback = false;
let clientInstance = null;
let lastUrl = '';
let lastKey = '';
const DEFAULT_PUBLIC_SUPABASE_URL = 'https://qwgnhrotnkcewzwadptb.supabase.co';
const DEFAULT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_gY58x-Itf1YJS-Al5UCL0g_UHzNn8a-';
export const getDirectSupabaseConfig = () => {
    // Always authorize automatically from application environment config;
    // purge any legacy custom credentials stored in localStorage.
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.removeItem('custom_supabase_url');
            localStorage.removeItem('custom_supabase_key');
        }
    }
    catch { }
    const rawEnvUrl = (env.VITE_SUPABASE_URL || '').trim();
    const isStaleOrMissing = !rawEnvUrl ||
        rawEnvUrl.includes('yjkdrshmiswnocfhmshw.supabase.co') ||
        rawEnvUrl.includes('your-project.supabase.co');
    const supabaseUrl = normalizeSupabaseUrl(isStaleOrMissing ? DEFAULT_PUBLIC_SUPABASE_URL : rawEnvUrl);
    const envKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
    const supabaseAnonKey = isStaleOrMissing || !envKey ? DEFAULT_PUBLIC_SUPABASE_ANON_KEY : envKey;
    return { supabaseUrl, supabaseAnonKey };
};
export const getSupabaseConfig = () => {
    const direct = getDirectSupabaseConfig();
    if (useProxyFallback && typeof window !== 'undefined' && window.location?.origin) {
        return {
            supabaseUrl: `${window.location.origin}/api/supabase`,
            supabaseAnonKey: direct.supabaseAnonKey
        };
    }
    return direct;
};
export const enableSupabaseProxyFallback = () => {
    if (!useProxyFallback) {
        useProxyFallback = true;
        clientInstance = null;
    }
};
export const isUsingSupabaseProxy = () => useProxyFallback;
export const isSupabaseConfigured = () => {
    const { supabaseUrl, supabaseAnonKey } = getDirectSupabaseConfig();
    return Boolean(supabaseUrl &&
        supabaseAnonKey &&
        supabaseUrl !== 'https://your-project.supabase.co' &&
        supabaseUrl.startsWith('https://'));
};
const getProjectStorageKey = () => {
    const { supabaseUrl } = getDirectSupabaseConfig();
    try {
        const ref = new URL(supabaseUrl).hostname.split('.')[0];
        return `sb-${ref}-auth-token`;
    }
    catch {
        return 'sb-portal-auth-token';
    }
};
export const clearSupabaseAuthStorage = () => {
    try {
        if (typeof localStorage === 'undefined')
            return;
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && (k.startsWith('sb-') || k.includes('supabase.auth'))) {
                keysToRemove.push(k);
            }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
    }
    catch { }
};
export const getSupabaseClient = () => {
    const { supabaseUrl, supabaseAnonKey } = getSupabaseConfig();
    if (!isSupabaseConfigured())
        return null;
    if (!clientInstance || lastUrl !== supabaseUrl || lastKey !== supabaseAnonKey) {
        lastUrl = supabaseUrl;
        lastKey = supabaseAnonKey;
        clientInstance = createClient(supabaseUrl, supabaseAnonKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                storageKey: getProjectStorageKey()
            }
        });
    }
    return clientInstance;
};
export const setCustomSupabaseConfig = (url, key) => {
    const cleanUrl = normalizeSupabaseUrl(url);
    const cleanKey = key.trim();
    if (typeof localStorage !== 'undefined') {
        localStorage.setItem('custom_supabase_url', cleanUrl);
        localStorage.setItem('custom_supabase_key', cleanKey);
    }
    clientInstance = null; // force reload client
};
export const supabase = getSupabaseClient();
