import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  
  if (!url || !key) {
    // Return a dummy client during static build phase to prevent compiler errors.
    // In actual runtime, the real client will be instantiated because variables are loaded.
    return createBrowserClient(
      "https://placeholder-project.supabase.co",
      "placeholder-anon-key"
    )
  }

  return createBrowserClient(url, key)
}
