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

async function testInsert() {
  const testUser = {
    id: `dev_${Date.now()}`,
    username: `test_dev_${Math.floor(Math.random() * 1000)}`,
    password: '1234_password_test',
    role: 'Developer',
    adminNotes: ''
  };

  console.log("Attempting database insert for user:", testUser);
  const { data, error } = await supabase.from('users').insert([testUser]).select();

  if (error) {
    console.error("❌ Database Insert Error:", error);
  } else {
    console.log("✅ Database Insert Success! Saved user:", data);
  }
}

testInsert();
