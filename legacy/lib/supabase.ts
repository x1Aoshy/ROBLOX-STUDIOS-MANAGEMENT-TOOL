import { createClient } from '@supabase/supabase-js'

let memoizedClient: any = null;

// Use a JavaScript Proxy to lazily initialize the Supabase client.
// This prevents 'supabaseUrl is required' errors during build/compilation time,
// while ensuring it perfectly connects to your real Supabase instance at runtime
// when environment variables are fully loaded.
export const supabase = new Proxy({} as any, {
  get(target, prop) {
    if (!memoizedClient) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      
      console.log("[Supabase Lazy Connection Check]");
      console.log(" -> NEXT_PUBLIC_SUPABASE_URL:", supabaseUrl || "UNDEFINED/MISSING ❌");
      console.log(" -> NEXT_PUBLIC_SUPABASE_ANON_KEY Length:", supabaseAnonKey ? `${supabaseAnonKey.length} chars` : "0 (MISSING ❌)");
      
      if (!supabaseUrl || !supabaseAnonKey) {
        console.error("❌ ERROR: Supabase connection failed because environment variables are not loaded!");
        console.error("👉 Please RESTART your Next.js development server (run 'npm run dev' again) to load .env.local changes!");
        throw new Error("Supabase URL and Anon Key are missing from environment variables.");
      }
      
      memoizedClient = createClient(supabaseUrl, supabaseAnonKey);
      console.log("✅ Supabase Client initialized successfully!");
    }
    return memoizedClient[prop];
  }
});