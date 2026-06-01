import { createClient } from '@supabase/supabase-js';

const supabaseUrl = "https://hpcxrstbtzcckkmmscdm.supabase.co";
const supabaseAnonKey = "sb_publishable_AuW6HMKhmydBjshNmWKerA_Dyol52II";

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function test() {
  const { data, error } = await supabase.from('bug_reports').select('*').limit(1);
  if (error) {
    console.error("Query failed:", error);
  } else {
    console.log("Bug report sample:", data);
  }
}

test();
