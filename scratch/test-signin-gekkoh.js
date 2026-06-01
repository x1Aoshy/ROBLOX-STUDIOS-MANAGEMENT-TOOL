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
  const attempts = [
    { email: 'gekkoh@gmail.com', password: 'nacatamalrico2202' },
    { email: 'gekkoh@zerodownhub.com', password: 'nacatamalrico2202' },
    { email: 'GekkoH@gmail.com', password: 'nacatamalrico2202' },
    { email: 'GekkoH@zerodownhub.com', password: 'nacatamalrico2202' }
  ];
  
  for (const attempt of attempts) {
    console.log(`Trying sign in: ${attempt.email}`);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: attempt.email,
      password: attempt.password
    });
    if (error) {
      console.log(` -> Failed: ${error.message} (${error.code})`);
    } else {
      console.log(` -> SUCCESS! Logged in as: ${data.user.id}`);
      console.log(`User metadata:`, data.user.user_metadata);
      return;
    }
  }
}

testSignIn();
