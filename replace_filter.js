const fs = require('fs');
const files = [
  'c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/dashboard/page.tsx',
  'c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/tester/page.tsx'
];

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/const filteredList = users\.filter\(u => u\.id !== currentUser\.id\)\.filter\(u => {/g, 'const filteredList = users.filter(u => {');
  fs.writeFileSync(file, content);
  console.log(`Replaced in ${file}`);
});
