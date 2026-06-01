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

async function testSignIn() {
  const email = `test_user_1780354284399@gmail.com`; // The one that hit rate limit
  const password = "password123";
  
  console.log("Attempting to sign in test user:", email);
  
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });
  
  if (error) {
    console.error("SignIn Error:", error);
  } else {
    console.log("SignIn Success!");
    console.log("User:", JSON.stringify(data.user, null, 2));
    console.log("Session:", data.session ? "Active! ✅" : "No session ❌");
  }
}

testSignIn();
