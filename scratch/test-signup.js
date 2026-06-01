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

async function testSignUp() {
  const email = `test_user_${Math.floor(Math.random() * 1000000)}@gmail.com`;
  const password = "password123";
  
  console.log("Attempting to sign up test user:", email);
  
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        role: 'Tester',
        username: 'TestUser',
        custom_id: 'dev_test'
      }
    }
  });
  
  if (error) {
    console.error("SignUp Error:", error);
  } else {
    console.log("SignUp Success!");
    console.log("User ID:", data.user ? data.user.id : "NO USER");
    console.log("Session:", data.session ? "Active (Auto-confirmed) ✅" : "Pending confirmation ❌");
  }
}

testSignUp();
