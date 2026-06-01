import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hpcxrstbtzcckkmmscdm.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_AuW6HMKhmydBjshNmWKerA_Dyol52II";

console.log("Supabase URL:", supabaseUrl);
console.log("Supabase Anon Key length:", supabaseAnonKey ? supabaseAnonKey.length : 0);

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Missing credentials");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function test() {
  console.log("Testing connection...");
  const { data, error } = await supabase.from('users').select('*').limit(1);
  if (error) {
    console.error("Connection failed:", error);
  } else {
    console.log("Connection successful! Users:", data);
  }
}

test();
