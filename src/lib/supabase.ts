import { createClient } from '@supabase/supabase-js';

const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : (typeof process !== 'undefined' && process.env ? process.env : {});
const supabaseUrl = env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  console.warn(
    '⚠️ Supabase: As variáveis de ambiente VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY estão ausentes. A sincronização na nuvem estará desativada.'
  );
}

const SUPABASE_FETCH_TIMEOUT_MS = 15000;

const fetchWithTimeout: typeof fetch = async (input, init) => {
  if (init?.signal) {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SUPABASE_FETCH_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
};

// Inicializa o cliente Supabase com valores reais ou fallbacks seguros para evitar travamento do bundle de produção
export const supabase = createClient(
  supabaseUrl || 'https://placeholder-project.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    global: { fetch: fetchWithTimeout }
  }
);

/**
 * Cria um cliente Supabase com token de autorização Bearer explícito.
 * Usa o callback oficial `accessToken` do supabase-js v2 para evitar múltiplos GoTrueClients
 * e garantir que operações PostgREST sempre usem auth.uid() do usuário sem race condition.
 */
export const getAuthenticatedClient = (accessToken: string) => {
  const token = (accessToken || '').trim();
  return createClient(
    supabaseUrl || 'https://placeholder-project.supabase.co',
    supabaseAnonKey || 'placeholder-anon-key',
    {
      accessToken: async () => token,
      global: { fetch: fetchWithTimeout }
    }
  );
};
