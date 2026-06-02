const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '../.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const envVars = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
  if (match) {
    envVars[match[1]] = match[2].trim();
  }
});

const supabaseUrl = envVars.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = envVars.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function checkRLS() {
  console.log("Querying RLS policies for 'users' table...");
  const { data, error } = await supabase.rpc('get_policies_for_table', { table_name: 'users' });
  
  if (error) {
    // Fallback: query via direct SQL if RPC doesn't exist
    console.log("RPC get_policies_for_table not found. Querying pg_policies info...");
    const { data: data2, error: error2 } = await supabase
      .from('users')
      .select('*')
      .limit(1);
    
    if (error2) {
      console.error("Error reading from users table:", error2);
    } else {
      console.log("Successfully read from users table, RLS is likely permissive or disabled. Data count:", data2.length);
    }
  } else {
    console.log("Policies:", data);
  }
}

checkRLS();
