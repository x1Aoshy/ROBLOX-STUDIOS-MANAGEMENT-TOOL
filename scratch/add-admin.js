const fs = require('fs');
const path = require('path');

// Read .env.local
const envPath = path.join(__dirname, '..', '.env.local');
if (!fs.existsSync(envPath)) {
  console.error("Error: .env.local file not found at " + envPath);
  process.exit(1);
}
const envContent = fs.readFileSync(envPath, 'utf8');

const getEnvVar = (name) => {
  const match = envContent.match(new RegExp(`${name}=(.*)`));
  return match ? match[1].trim() : null;
};

const supabaseUrl = getEnvVar('NEXT_PUBLIC_SUPABASE_URL');
const supabaseAnonKey = getEnvVar('NEXT_PUBLIC_SUPABASE_ANON_KEY');

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Error: Supabase URL or Anon Key not found in .env.local");
  process.exit(1);
}

// Dynamically import or require @supabase/supabase-js
let createClient;
try {
  createClient = require('@supabase/supabase-js').createClient;
} catch (e) {
  console.error("Error: @supabase/supabase-js is not installed in node_modules.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function run() {
  const newAdmin = {
    id: `admin_${Date.now()}`,
    username: 'Blaze',
    password: '1234',
    role: 'Admin',
    adminNotes: 'Created via script'
  };

  console.log("Connecting to Supabase at:", supabaseUrl);
  console.log("Attempting to insert admin: Blaze...");
  
  const { data, error } = await supabase
    .from('users')
    .insert([newAdmin])
    .select();

  if (error) {
    console.error("❌ Error inserting admin:", error.message);
  } else {
    console.log("✅ Success! Admin created:", data);
  }
}

run();
