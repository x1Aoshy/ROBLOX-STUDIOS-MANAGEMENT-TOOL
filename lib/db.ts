// src/lib/db.ts

export const INITIAL_USERS = [
  { id: 'admin_1', username: 'Admin', password: 'admin123', role: 'Admin', adminNotes: 'System Administrator' },
  { id: 'dev_1', username: 'John Doe', password: 'dev123', role: 'Lead Programmer', adminNotes: '' },
  { id: 'dev_2', username: 'Jane Smith', password: 'dev123', role: 'Environment Artist', adminNotes: '' },
];

export const INITIAL_TASKS = [
  { 
    id: 101, devId: 'dev_2', title: 'Cyberpunk City Block', description: 'Model the main street with neon signs.', 
    priority: 'High', status: 'In Review', dueDate: '2026-06-15', feedback: '',
    adminFiles: [{ name: 'reference_art.png', type: 'image' }],
    devFiles: [{ name: 'city_block_v1.rbxm', type: 'file' }, { name: 'demo_walkthrough.mp4', type: 'video' }]
  },
  { 
    id: 102, devId: 'dev_1', title: 'Refactor DataStore', description: 'Fix the saving bug when players leave fast.', 
    priority: 'Critical', status: 'Needs Revision', dueDate: '2026-06-10', 
    feedback: 'The script works, but it causes lag spikes. Please optimize the loop and re-upload.',
    adminFiles: [{ name: 'lag_report.mp4', type: 'video' }],
    devFiles: [{ name: 'DataStore_V2.lua', type: 'file' }]
  },
  { 
    id: 103, devId: 'dev_1', title: 'Minor UI Tweaks', description: 'Change the font of the main menu to Inter.', 
    priority: 'Low', status: 'Todo', dueDate: '2026-06-25', feedback: '', adminFiles: [], devFiles: []
  },
];

export const getDB = (key: string, initialData: any) => {
  if (typeof window === 'undefined') return initialData;
  const data = localStorage.getItem(key);
  if (!data) {
    localStorage.setItem(key, JSON.stringify(initialData));
    return initialData;
  }
  return JSON.parse(data);
};

export const saveDB = (key: string, data: any) => {
  if (typeof window !== 'undefined') localStorage.setItem(key, JSON.stringify(data));
};