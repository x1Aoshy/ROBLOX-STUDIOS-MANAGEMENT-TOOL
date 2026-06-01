const fs = require('fs');

function replaceTabs(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  // Dashboard specific
  content = content.replace(/setActiveTab\('active'\);/g, "setActiveTab('tasks'); setTaskSubTab('active');");
  
  // Both files
  content = content.replace(/setActiveTab\('bugs'\);/g, "setActiveTab('tester_center'); setTesterSubTab('bugs');");
  content = content.replace(/setActiveTab\('feedback'\);/g, "setActiveTab('tester_center'); setTesterSubTab('feedback');");

  fs.writeFileSync(filePath, content);
}

replaceTabs('c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/dashboard/page.tsx');
replaceTabs('c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/tester/page.tsx');
console.log("Replaced setActiveTab successfully!");
