const fs = require('fs');
const files = [
  'c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/admin/page.tsx',
  'c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/dashboard/page.tsx',
  'c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/tester/page.tsx'
];

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/'On Testing'/g, "'Fixed Pending to test'");
  content = content.replace(/"On Testing"/g, '"Fixed Pending to test"');
  fs.writeFileSync(file, content);
  console.log(`Replaced in ${file}`);
});
