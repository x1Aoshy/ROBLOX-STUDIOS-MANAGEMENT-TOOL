"use client"

import React, { useState, useEffect } from 'react';
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, Variants } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  ListTodo, Clock, CheckCircle, Send, LogOut, 
  Video, FileText, Download, UploadCloud, MessageSquare, 
  ChevronDown, ChevronUp, Search, Play, Bell, AlertTriangle, User, Settings
} from 'lucide-react';
import { getDB, saveDB, INITIAL_TASKS } from "@/lib/db";

// SOLUCIÓN: Agregamos el tipo "Variants" para que TypeScript lo valide en producción
const staggerContainer: Variants = { 
  hidden: { opacity: 0 }, 
  show: { opacity: 1, transition: { staggerChildren: 0.05 } } 
};
const staggerItem: Variants = { 
  hidden: { opacity: 0, y: 15 }, 
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } } 
};

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

export default function DeveloperDashboard() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [activeTab, setActiveTab] = useState('active');
  const [tasks, setTasks] = useState<any[]>([]);
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem('currentUser');
    if (!userStr || JSON.parse(userStr).role === 'Admin') { router.push('/'); return; }
    
    setCurrentUser(JSON.parse(userStr));
    setTasks(getDB('tasks', INITIAL_TASKS));
    setMounted(true);
  }, [router]);

  const updateTask = (id: number, updates: any) => {
    const updated = tasks.map(t => t.id === id ? { ...t, ...updates } : t);
    setTasks(updated);
    saveDB('tasks', updated);
  };

  const handleLogout = () => {
    localStorage.removeItem('currentUser');
    router.push('/');
  };

  if (!mounted || !currentUser) return null;

  const myTasks = tasks.filter(t => t.devId === currentUser.id);
  const activeTasksList = myTasks.filter(t => ['Todo', 'In Progress', 'Needs Revision'].includes(t.status));
  const priorityWeight: any = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
  activeTasksList.sort((a, b) => priorityWeight[b.priority || 'Medium'] - priorityWeight[a.priority || 'Medium']);

  const activeTasksCount = activeTasksList.length;
  let workloadColor = "bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.4)]"; 
  if (activeTasksCount > 3 && activeTasksCount <= 5) workloadColor = "bg-orange-500 text-white shadow-[0_0_10px_rgba(249,115,22,0.4)]"; 
  else if (activeTasksCount >= 6) workloadColor = "bg-red-500 text-white shadow-[0_0_10px_rgba(239,68,68,0.5)]"; 

  let currentTasks = [];
  if (activeTab === 'active') currentTasks = activeTasksList;
  if (activeTab === 'review') currentTasks = myTasks.filter(t => t.status === 'In Review');
  if (activeTab === 'completed') currentTasks = myTasks.filter(t => t.status === 'Completed');

  currentTasks = currentTasks.filter(t => t.title.toLowerCase().includes(searchQuery.toLowerCase()));

  const navItems = [
    { id: 'active', icon: ListTodo, label: 'Active Tasks' },
    { id: 'review', icon: Clock, label: 'Sent for Review' },
    { id: 'completed', icon: CheckCircle, label: 'Completed' },
  ];

  return (
    <div className="min-h-screen flex bg-zinc-950 text-zinc-100 font-sans selection:bg-zinc-800 relative">
      
      {isProfileOpen && <div className="fixed inset-0 z-40" onClick={() => setIsProfileOpen(false)}></div>}
      
      <aside className="fixed inset-y-0 left-0 z-50 bg-zinc-950 border-r border-zinc-900 w-16 hover:w-64 group overflow-hidden flex flex-col transition-all duration-300 ease-in-out">
        <div className="h-20 flex items-center px-4 border-b border-zinc-900/50 shrink-0">
          <div className="bg-zinc-100 h-8 w-8 rounded-lg flex items-center justify-center shrink-0">
            <span className="text-zinc-950 font-black text-sm tracking-tighter">ZD</span>
          </div>
          <span className="ml-3 font-bold text-zinc-100 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap tracking-tight">ZeroDown Hub</span>
        </div>
        <nav className="flex-1 py-6 flex flex-col gap-1 px-3">
          {navItems.map(item => {
            const hasPings = item.id === 'active' && myTasks.some(t => ['Todo', 'In Progress'].includes(t.status) && t.progressMessage);
            const needsFix = item.id === 'active' && myTasks.some(t => t.status === 'Needs Revision');

            return (
              <button key={item.id} onClick={() => { setActiveTab(item.id); setExpandedTaskId(null); setSearchQuery(""); }} className={`flex items-center h-11 px-2 rounded-xl relative transition-all duration-200 ${activeTab === item.id ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/50'}`}>
                {activeTab === item.id && <motion.div layoutId="dev-sidebar-indicator" className="absolute left-0 w-1 h-6 bg-white rounded-r-full" />}
                
                <div className="relative flex items-center justify-center ml-1 shrink-0">
                  <item.icon className="w-5 h-5" />
                  {item.id === 'active' && activeTasksCount > 0 && (
                    <span className={`absolute -top-2.5 -right-3.5 flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[9px] font-bold rounded-full transition-opacity duration-200 opacity-100 group-hover:opacity-0 border border-zinc-950 z-10 ${workloadColor}`}>
                      {activeTasksCount}
                    </span>
                  )}
                </div>

                <span className="ml-4 text-sm font-medium opacity-0 group-hover:opacity-100 whitespace-nowrap overflow-hidden transition-opacity duration-300">{item.label}</span>
                
                {item.id === 'active' && (
                  <div className="absolute right-3 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-100">
                    {hasPings && <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]"></span>}
                    {!hasPings && needsFix && <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"></span>}
                    {activeTasksCount > 0 && <span className={`flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[10px] font-bold rounded-full ${workloadColor}`}>{activeTasksCount}</span>}
                  </div>
                )}
              </button>
            )
          })}
        </nav>
      </aside>

      <div className="flex-1 ml-16 flex flex-col">
        <header className="h-20 flex items-center justify-between px-10 border-b border-zinc-900/50 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40">
          <h1 className="text-xl font-bold tracking-tight text-white">
            {navItems.find(i => i.id === activeTab)?.label}
          </h1>
          
          <div className="relative z-50">
            <button 
              onClick={() => setIsProfileOpen(!isProfileOpen)} 
              className="w-9 h-9 rounded-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 flex items-center justify-center text-xs font-semibold text-zinc-200 transition-colors focus:outline-none"
            >
              {getInitials(currentUser.username)}
            </button>

            <AnimatePresence>
              {isProfileOpen && (
                <motion.div 
                  initial={{ opacity: 0, y: 8, scale: 0.96 }} 
                  animate={{ opacity: 1, y: 0, scale: 1 }} 
                  exit={{ opacity: 0, y: 8, scale: 0.96 }} 
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="absolute right-0 top-full mt-2 w-56 bg-zinc-950 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden py-1 z-50"
                >
                  <div className="px-3 py-2.5 border-b border-zinc-800/80 mb-1">
                    <p className="font-medium text-zinc-100 text-sm truncate">{currentUser.username}</p>
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">{currentUser.role}</p>
                  </div>

                  <div className="px-1">
                    <button className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100 rounded-md transition-colors">
                      <User className="w-4 h-4 text-zinc-500" /> Profile
                    </button>
                    <button className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100 rounded-md transition-colors">
                      <Settings className="w-4 h-4 text-zinc-500" /> Settings
                    </button>
                  </div>

                  <div className="h-px bg-zinc-800/80 my-1"></div>

                  <div className="px-1">
                    <button onClick={handleLogout} className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-md transition-colors">
                      <LogOut className="w-4 h-4" /> Log Out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        <main className="p-10 max-w-4xl mx-auto w-full">
          <div className="mb-8">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <Input placeholder="Search tasks..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full pl-11 bg-zinc-900/40 border-zinc-800/80 focus-visible:ring-1 focus-visible:ring-zinc-700 text-white placeholder:text-zinc-600 h-12 rounded-xl transition-all" />
            </div>
          </div>

          {currentTasks.length === 0 ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-24 border border-dashed border-zinc-800/50 rounded-3xl bg-zinc-900/20">
              <div className="w-16 h-16 bg-zinc-900 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-zinc-800 shadow-inner">
                <CheckCircle className="w-6 h-6 text-zinc-600" />
              </div>
              <h3 className="text-lg font-medium text-zinc-300">All clear</h3>
              <p className="text-zinc-600 text-sm mt-2 max-w-xs mx-auto">You don't have any tasks in this category right now.</p>
            </motion.div>
          ) : (
            <motion.div variants={staggerContainer} initial="hidden" animate="show" className="space-y-4">
              {currentTasks.map(task => {
                const isExpanded = expandedTaskId === task.id;
                const hasPing = !!task.progressMessage;
                const p = task.priority || 'Medium';

                return (
                  <motion.div variants={staggerItem} layout key={task.id} className={`rounded-2xl border transition-colors duration-300 overflow-hidden ${isExpanded ? 'bg-zinc-900/60 shadow-2xl' : 'bg-zinc-900/20 hover:bg-zinc-900/40'} ${hasPing && !isExpanded ? 'border-blue-900/50' : isExpanded ? 'border-zinc-700' : 'border-zinc-800/60 hover:border-zinc-700'}`}>
                    
                    <div onClick={() => setExpandedTaskId(isExpanded ? null : task.id)} className="p-5 flex justify-between items-center cursor-pointer select-none group">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-xl bg-zinc-900 border flex items-center justify-center transition-colors ${hasPing ? 'border-blue-900/50 shadow-[0_0_15px_rgba(30,58,138,0.3)]' : 'border-zinc-800'}`}>
                          {hasPing ? <Bell className="w-4 h-4 text-blue-400" /> : 
                            task.status === 'Todo' ? <ListTodo className="w-4 h-4 text-zinc-400" /> :
                            task.status === 'In Progress' ? <Play className="w-4 h-4 text-blue-400" /> :
                            task.status === 'Needs Revision' ? <AlertTriangle className="w-4 h-4 text-red-400" /> :
                            task.status === 'In Review' ? <Clock className="w-4 h-4 text-purple-400" /> :
                            <CheckCircle className="w-4 h-4 text-emerald-400" />
                          }
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-zinc-100 group-hover:text-white transition-colors text-base">{task.title}</h3>
                            <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border
                              ${p === 'Critical' ? 'bg-red-950/50 text-red-400 border-red-900/50 shadow-[0_0_8px_rgba(239,68,68,0.2)]' :
                                p === 'High' ? 'bg-orange-950/30 text-orange-400 border-orange-900/30' :
                                p === 'Low' ? 'bg-zinc-900 text-zinc-500 border-zinc-800' :
                                'bg-blue-950/20 text-blue-400 border-blue-900/20'}
                            `}>{p} Priority</span>
                          </div>
                          <p className="text-xs text-zinc-500 mt-1">Due: {task.dueDate}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        {hasPing && !isExpanded && <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400 hidden sm:block">Update Requested</span>}
                        <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-widest border
                          ${task.status === 'Needs Revision' ? 'bg-red-950/30 text-red-400 border-red-900/30' : 
                            task.status === 'In Progress' ? 'bg-blue-950/30 text-blue-400 border-blue-900/30' : 
                            task.status === 'In Review' ? 'bg-purple-950/30 text-purple-400 border-purple-900/30' : 
                            task.status === 'Completed' ? 'bg-emerald-950/30 text-emerald-400 border-emerald-900/30' : 
                            'bg-zinc-900 text-zinc-400 border-zinc-800'}
                        `}>{task.status}</span>
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-500" /> : <ChevronDown className="w-4 h-4 text-zinc-500 group-hover:text-white transition-colors" />}
                      </div>
                    </div>

                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="border-t border-zinc-800/50 bg-zinc-950/30">
                          <div className="p-6 space-y-6">
                            
                            {task.progressMessage && (
                              <div className="bg-blue-950/20 border border-blue-900/50 p-4 rounded-xl shadow-[0_0_20px_rgba(30,58,138,0.1)]">
                                <h4 className="text-[10px] font-bold uppercase text-blue-400 tracking-wider mb-2 flex items-center gap-2"><Bell className="w-3 h-3"/> Update Requested by Admin</h4>
                                <p className="text-sm text-blue-200 leading-relaxed">"{task.progressMessage}"</p>
                              </div>
                            )}

                            {task.status === 'Needs Revision' && task.feedback && (
                              <div className="bg-red-950/20 border border-red-900/50 p-4 rounded-xl">
                                <h4 className="text-[10px] font-bold uppercase text-red-400 tracking-wider mb-2 flex items-center gap-2"><MessageSquare className="w-3 h-3"/> Admin Feedback</h4>
                                <p className="text-sm text-red-200 leading-relaxed">{task.feedback}</p>
                              </div>
                            )}

                            <div>
                              <h4 className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider mb-2">Instructions</h4>
                              <p className="text-sm text-zinc-300 leading-relaxed">{task.description}</p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              <div>
                                <h4 className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider mb-3">Admin References</h4>
                                <div className="space-y-2">
                                  {task.adminFiles && task.adminFiles.length > 0 ? task.adminFiles.map((f:any, i:number) => (
                                    <div key={i} onClick={() => toast.success(`Downloading ${f.name}`)} className="flex items-center justify-between bg-zinc-900 border border-zinc-800 p-2.5 rounded-lg cursor-pointer hover:border-zinc-700 transition-colors group">
                                      <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                                        {f.type === 'video' ? <Video className="w-4 h-4 text-zinc-500" /> : <FileText className="w-4 h-4 text-zinc-500" />} {f.name}
                                      </div>
                                      <Download className="w-4 h-4 text-zinc-600 group-hover:text-white transition-colors" />
                                    </div>
                                  )) : <p className="text-xs text-zinc-600">No references attached.</p>}
                                </div>
                              </div>

                              <div>
                                <h4 className="text-[10px] font-bold uppercase text-emerald-500/70 tracking-wider mb-3">Your Progress / Uploads</h4>
                                <div className="space-y-2 mb-3">
                                  {task.devFiles && task.devFiles.length > 0 ? task.devFiles.map((f:any, i:number) => (
                                    <div key={i} className="flex items-center justify-between bg-zinc-900 border border-zinc-800 p-2.5 rounded-lg">
                                      <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                                        <FileText className="w-4 h-4 text-emerald-600" /> {f.name}
                                      </div>
                                    </div>
                                  )) : <p className="text-xs text-zinc-600">No files uploaded yet.</p>}
                                </div>

                                {['Todo', 'In Progress', 'Needs Revision'].includes(task.status) && (
                                  <Button onClick={() => {
                                      toast.loading("Uploading work...");
                                      setTimeout(() => {
                                        toast.dismiss(); toast.success("File added successfully!");
                                        updateTask(task.id, { devFiles: [...(task.devFiles || []), { name: `progress_v${(task.devFiles?.length || 0) + 1}.rbxm`, type: 'file' }], progressMessage: '' });
                                      }, 1500);
                                    }} variant="outline" className="w-full border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs h-9 text-zinc-300 transition-colors">
                                    <UploadCloud className="w-3.5 h-3.5 mr-2 text-zinc-500" /> Upload Progress
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>

                          {['Todo', 'In Progress', 'Needs Revision'].includes(task.status) && (
                            <div className="p-4 bg-zinc-900/50 border-t border-zinc-800/50 flex justify-end gap-3">
                              {task.status === 'Todo' && (
                                <Button onClick={() => updateTask(task.id, { status: 'In Progress' })} className="bg-white text-zinc-950 hover:bg-zinc-200 h-10 px-6 font-bold shadow-xl shadow-white/5 transition-all">
                                  <Play className="w-4 h-4 mr-2" /> Start Working
                                </Button>
                              )}
                              {['In Progress', 'Needs Revision'].includes(task.status) && (
                                <Button onClick={() => updateTask(task.id, { status: 'In Review' })} className="bg-white text-zinc-950 hover:bg-zinc-200 h-10 px-6 font-bold shadow-xl shadow-white/5 transition-all">
                                  <Send className="w-4 h-4 mr-2" /> Submit for Review
                                </Button>
                              )}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </motion.div>
          )}

        </main>
      </div>
    </div>
  );
}