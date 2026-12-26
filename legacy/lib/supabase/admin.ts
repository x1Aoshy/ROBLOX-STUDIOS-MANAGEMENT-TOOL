import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Server-ONLY Supabase client backed by the SERVICE ROLE key.
 *
 * The service role bypasses Row-Level Security, so this client must NEVER be
 * imported from client components. It reads SUPABASE_SERVICE_ROLE_KEY, a
 * non-`NEXT_PUBLIC_` env var that is never bundled into client code; importing
 * this module from the client would therefore yield a null key and a non-working
 * client. Only import it from Route Handlers / server code.
 *
 * Returns `null` when SUPABASE_SERVICE_ROLE_KEY is not set, so callers can
 * degrade gracefully (e.g. respond 503 not_configured, or fall back to the
 * anon path pre-migration) instead of crashing. This is what keeps the build
 * green and the app working before the operator provisions the key.
 */
let cached: SupabaseClient | null = null

export function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) return null

  if (!cached) {
    cached = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  }
  return cached
}
