const fs = require('fs');

const files = [
  'c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/dashboard/page.tsx',
  'c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/tester/page.tsx'
];

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');

  // 1. Remove state and trigger function
  content = content.replace(/const \[reactionParticles, setReactionParticles\].*?;\n/g, '');
  content = content.replace(/const triggerReactionAnimation =.*?};\n/s, '');

  // 2. Remove calls to triggerReactionAnimation
  content = content.replace(/triggerReactionAnimation\(bug\.id, 'yes'\);\n/g, '');
  content = content.replace(/triggerReactionAnimation\(bug\.id, 'deny'\);\n/g, '');

  // 3. Remove the AnimatePresence blocks for yes
  const blockYesRegex = /<AnimatePresence>\s*\{reactionParticles\.filter.*?<\/AnimatePresence>/gs;
  content = content.replace(blockYesRegex, '');

  fs.writeFileSync(file, content);
  console.log(`Replaced particles in ${file}`);
});
