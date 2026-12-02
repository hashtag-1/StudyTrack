import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && anon && !url.includes('YOUR-PROJECT'))
/** Null when environment variables are missing; the UI shows a setup screen instead of fake data. */
export const supabase: SupabaseClient | null = isConfigured
  ? createClient(url!, anon!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null
export const db = () => {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}
