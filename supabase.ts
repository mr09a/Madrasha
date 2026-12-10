import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://jadiywmeimhsdthhsion.supabase.co';

// Publishable key only (safe for browser/frontend usage; service_role is strictly kept on Edge Functions)
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_hZ_P_7UmKqogTE-ABFkjiQ_nZytxiDc';

export const DEFAULT_ORG_ID = '11111111-1111-4111-8111-111111111111';

export const DEFAULT_LOGO_PATH = '/assets/aistudio/app-icon_2e0c2679.png';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
