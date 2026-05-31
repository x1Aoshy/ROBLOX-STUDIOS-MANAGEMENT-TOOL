"use client"

import React, { useState, useEffect } from 'react';
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, Variants } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue 
} from "@/components/ui/select";
import { 
  Users, CheckCircle, XCircle, AlertCircle, ListTodo, 
  ClipboardCheck, LogOut, Plus, Video, FileText, 
  Download, MessageSquare, History, Archive, ChevronDown, ChevronUp, Search, Filter, Bell, User, Settings, Award
} from 'lucide-react';
import { getDB, saveDB, INITIAL_USERS, INITIAL_TASKS } from "@/lib/db";

// SOLUCIÓN: Agregamos el tipo "Variants" explícito
const staggerContainer: Variants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const staggerItem: Variants = { hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } } };

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

export default function AdminPanel() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [activeTab, setActiveTab] = useState('review');
  const [selectedDevId, setSelectedDevId] = useState<string>("none");
  
  const [users, setUsers] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);

  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', devId: 'none', priority: 'Medium', dueDate: '', adminFiles: [] as any[] });
  
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [expandedActiveTaskId, setExpandedActiveTaskId] = useState<number | null>(null);

  const [searchActive, setSearchActive] = useState("");
  const [statusFilterActive, setStatusFilterActive] = useState("All");
  const [searchHistory, setSearchHistory] = useState("");
  const [devFilterHistory, setDevFilterHistory] = useState("All");
  const [pingMessage, setPingMessage] = useState("Please upload any progress so far (video or .rbxm).");

  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem('currentUser');
    if (!userStr || JSON.parse(userStr).role !== 'Admin') { router.push('/'); return; }
    
    setCurrentUser(JSON.parse(userStr));
    setUsers(getDB('users', INITIAL_USERS));
    setTasks(getDB('tasks', INITIAL_TASKS));
    setMounted(true);
  }, [router]);

  const saveTasksToDB = (updatedTasks: any[]) => {
    setTasks(updatedTasks);
    saveDB('tasks', updatedTasks);
  };

  const devTasks = tasks.filter(t => t.devId === selectedDevId);
  const completedTasks = tasks.filter(t => t.status === 'Completed');

  const filteredActiveTasks = tasks.filter(t => {
    if (t.status === 'Completed') return false;
    const matchesSearch = t.title.toLowerCase().includes(searchActive.toLowerCase()) || 
                          (users.find(u => u.id === t.devId)?.username || '').toLowerCase().includes(searchActive.toLowerCase());
    const matchesStatus = statusFilterActive === 'All' || t.status === statusFilterActive;
    return matchesSearch && matchesStatus;
  });

  const filteredHistoryTasks = completedTasks.filter(t => {
    const matchesSearch = t.title.toLowerCase().includes(searchHistory.toLowerCase()) || 
                          (users.find(u => u.id === t.devId)?.username || '').toLowerCase().includes(searchHistory.toLowerCase());
    const matchesDev = devFilterHistory === 'All' || t.devId === devFilterHistory;
    return matchesSearch && matchesDev;
  });

  const handleApprove = (taskId: number) => {
    saveTasksToDB(tasks.map(t => t.id === taskId ? { ...t, status: 'Completed', feedback: '', progressMessage: '' } : t));
    toast.success("Task approved successfully.");
  };

  const handleReject = (taskId: number, feedbackMsg: string) => {
    if (!feedbackMsg) return toast.warning("Provide feedback for the developer.");
    saveTasksToDB(tasks.map(t => t.id === taskId ? { ...t, status: 'Needs Revision', feedback: feedbackMsg, progressMessage: '' } : t));
    toast.error("Task returned to developer.");
  };

  const handleCreateTask = () => {
    if (!newTask.title || newTask.devId === 'none' || !newTask.dueDate) return toast.warning("Title, Dev, and Due Date required.");
    const newTaskObj = { id: Date.now(), ...newTask, status: 'Todo', feedback: '', devFiles: [], progressMessage: '' };
    saveTasksToDB([newTaskObj, ...tasks]);
    setIsAddingTask(false);
    setNewTask({ title: '', description: '', devId: 'none', priority: 'Medium', dueDate: '', adminFiles: [] });
    toast.success("Task assigned successfully.");
  };

  const simulateAttachFile = (type: 'video'|'file') => {
    toast.loading(`Attaching ${type}...`);
    setTimeout(() => {
      toast.dismiss();
      const ext = type === 'video' ? '.mp4' : '.png';
      setNewTask({ ...newTask, adminFiles: [...newTask.adminFiles, { name: `reference_${Math.floor(Math.random()*100)}${ext}`, type }] });
      toast.success("File attached.");
    }, 800);
  };

  const handleDownload = (fileName: string) => toast.success(`Downloading ${fileName}...`);

  const handlePingDev = (taskId: number) => {
    if (!pingMessage) return toast.warning("Please enter a message to ping the dev.");
    saveTasksToDB(tasks.map(t => t.id === taskId ? { ...t, progressMessage: pingMessage } : t));
    toast.success("Progress request sent to developer.");
    setPingMessage("Please upload any progress so far (video or .rbxm).");
  };

  const renderPriorityBadge = (p: string) => {
    const pStr = p || 'Medium';
    return (
      <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ml-2
        ${pStr === 'Critical' ? 'bg-red-950/50 text-red-400 border-red-900/50 shadow-[0_0_8px_rgba(239,68,68,0.2)]' :
          pStr === 'High' ? 'bg-orange-950/30 text-orange-400 border-orange-900/30' :
          pStr === 'Low' ? 'bg-zinc-900 text-zinc-500 border-zinc-800' :
          'bg-blue-950/20 text-blue-400 border-blue-900/20'}
      `}>{pStr} Priority</span>
    );
  };

  if (!mounted || !currentUser) return null;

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
          {[
            {id:'review', icon:ClipboardCheck, label:'Review Center'}, 
            {id:'tasks', icon:ListTodo, label:'Assign Tasks'},
            {id:'history', icon:History, label:'Task History'}
          ].map(item => (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex items-center h-10 px-2 rounded-lg relative transition-all duration-200 ${activeTab === item.id ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/50'}`}>
              {activeTab === item.id && <motion.div layoutId="sidebar-indicator" className="absolute left-0 w-1 h-6 bg-white rounded-r-full" />}
              <item.icon className="w-4 h-4 shrink-0 ml-1" />
              <span className="ml-3 text-sm font-medium opacity-0 group-hover:opacity-100 whitespace-nowrap">{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex-1 ml-16 flex flex-col">
        <header className="h-20 flex items-center justify-between px-10 border-b border-zinc-900/50 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40">
          <h1 className="text-xl font-bold tracking-tight text-white">
            {activeTab === 'review' ? 'Review Center' : activeTab === 'history' ? 'Task History' : 'Task Management'}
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
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">System Administrator</p>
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
                    <button onClick={() => { localStorage.removeItem('currentUser'); router.push('/'); }} className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-md transition-colors">
                      <LogOut className="w-4 h-4" /> Log Out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        <main className="p-10 max-w-5xl mx-auto w-full">
          
          {activeTab === 'review' && (
            <div className="space-y-8">
              <div className="max-w-sm">
                <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2 block">Select Developer to Review</label>
                <Select value={selectedDevId} onValueChange={setSelectedDevId}>
                  <SelectTrigger className="w-full h-11 bg-zinc-900/50 border-zinc-800 text-white focus:ring-1 focus:ring-zinc-700 transition-all rounded-xl">
                    <SelectValue placeholder="Choose a team member..." />
                  </SelectTrigger>
                  <SelectContent className="bg-zinc-900 border-zinc-800 text-white rounded-xl shadow-2xl">
                    <SelectItem value="none" className="hidden">Choose a team member...</SelectItem>
                    {users.filter(u => u.role !== 'Admin').map(u => (
                      <SelectItem key={u.id} value={u.id} className="cursor-pointer focus:bg-zinc-800">{u.username} — <span className="text-zinc-500">{u.role}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <AnimatePresence mode="wait">
                {selectedDevId === 'none' ? (
                  <motion.div key="empty" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="py-24 flex flex-col items-center justify-center text-center border border-dashed border-zinc-800/50 rounded-3xl bg-zinc-900/20">
                    <div className="w-16 h-16 bg-zinc-900 rounded-2xl flex items-center justify-center mb-4 border border-zinc-800 shadow-inner"><Users className="w-6 h-6 text-zinc-500" /></div>
                    <h3 className="text-lg font-medium text-zinc-300">Awaiting Selection</h3>
                    <p className="text-zinc-600 text-sm mt-2 max-w-xs">Select a developer from the dropdown above to review their pending work.</p>
                  </motion.div>
                ) : (
                  <motion.div key="dev-view" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="h-px bg-zinc-800 flex-1"></div>
                      <span className="text-xs font-bold uppercase tracking-widest text-zinc-500">Pending Review for {users.find(u=>u.id===selectedDevId)?.username}</span>
                      <div className="h-px bg-zinc-800 flex-1"></div>
                    </div>

                    {devTasks.filter(t => t.status === 'In Review').length === 0 && (
                      <p className="text-zinc-500 text-center py-10">No tasks currently pending review for this developer.</p>
                    )}
                    
                    <motion.div variants={staggerContainer} initial="hidden" animate="show" className="grid gap-6">
                      {devTasks.filter(t => t.status === 'In Review').map(task => (
                        <motion.div variants={staggerItem} key={task.id}>
                          <ReviewCard task={task} onApprove={() => handleApprove(task.id)} onReject={(msg) => handleReject(task.id, msg)} onDownload={handleDownload} renderPriorityBadge={renderPriorityBadge}/>
                        </motion.div>
                      ))}
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {activeTab === 'tasks' && (
            <div className="space-y-8">
              <div className="flex justify-between items-end border-b border-zinc-900/50 pb-6">
                <div>
                  <h2 className="text-2xl font-bold text-white tracking-tight">Active Workflow</h2>
                  <p className="text-sm text-zinc-500 mt-1">Assign new tasks and monitor active assignments.</p>
                </div>
                <Button onClick={() => setIsAddingTask(!isAddingTask)} className="bg-white text-zinc-950 hover:bg-zinc-200 rounded-xl px-5 h-10 font-semibold shadow-xl shadow-white/5 transition-all active:scale-95">
                  {isAddingTask ? 'Cancel Assignment' : <><Plus className="w-4 h-4 mr-2" /> Assign New Task</>}
                </Button>
              </div>

              <AnimatePresence>
                {isAddingTask && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="p-8 bg-zinc-900/40 border border-zinc-800/80 rounded-2xl space-y-6 mb-8 backdrop-blur-sm">
                      <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Task Title</label>
                          <Input value={newTask.title} onChange={e => setNewTask({...newTask, title: e.target.value})} placeholder="e.g. Animate Walk Cycle" className="bg-zinc-950/50 border-zinc-800 text-white rounded-lg h-11" />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Deadline</label>
                          <Input type="date" value={newTask.dueDate} onChange={e => setNewTask({...newTask, dueDate: e.target.value})} className="bg-zinc-950/50 border-zinc-800 text-zinc-300 rounded-lg h-11" />
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Priority Level</label>
                          <Select value={newTask.priority} onValueChange={(val) => setNewTask({...newTask, priority: val})}>
                            <SelectTrigger className="w-full h-11 bg-zinc-950/50 border-zinc-800 text-white rounded-lg">
                              <SelectValue placeholder="Priority" />
                            </SelectTrigger>
                            <SelectContent className="bg-zinc-900 border-zinc-800 text-white rounded-xl">
                              <SelectItem value="Low">Low Priority</SelectItem>
                              <SelectItem value="Medium">Medium Priority</SelectItem>
                              <SelectItem value="High">High Priority</SelectItem>
                              <SelectItem value="Critical" className="text-red-400 font-bold focus:bg-red-950/30">Critical (Urgent)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Assign To</label>
                          <Select value={newTask.devId} onValueChange={(val) => setNewTask({...newTask, devId: val})}>
                            <SelectTrigger className="w-full h-11 bg-zinc-950/50 border-zinc-800 text-white rounded-lg">
                              <SelectValue placeholder="Select team member" />
                            </SelectTrigger>
                            <SelectContent className="bg-zinc-900 border-zinc-800 text-white rounded-xl">
                              <SelectItem value="none" className="hidden">Select team member</SelectItem>
                              {users.filter(u => u.role !== 'Admin').map(u => <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Instructions</label>
                        <Input value={newTask.description} onChange={e => setNewTask({...newTask, description: e.target.value})} placeholder="Provide clear details for the developer..." className="bg-zinc-950/50 border-zinc-800 text-white rounded-lg h-11" />
                      </div>
                      
                      <div className="space-y-2 pt-2">
                        <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Attachments</label>
                        <div className="flex gap-2">
                          <Button onClick={() => simulateAttachFile('video')} variant="outline" className="border-zinc-800 bg-zinc-950/50 hover:bg-zinc-800 h-11 px-6 rounded-lg"><Video className="w-4 h-4 mr-2 text-zinc-400" /> Attach Video</Button>
                          <Button onClick={() => simulateAttachFile('file')} variant="outline" className="border-zinc-800 bg-zinc-950/50 hover:bg-zinc-800 h-11 px-6 rounded-lg"><FileText className="w-4 h-4 mr-2 text-zinc-400" /> Attach File</Button>
                        </div>
                        {newTask.adminFiles.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-3">
                            {newTask.adminFiles.map((f, i) => (
                              <span key={i} className="text-[11px] font-medium text-zinc-300 bg-zinc-800 px-3 py-1.5 rounded-full flex items-center border border-zinc-700">
                                {f.type === 'video' ? <Video className="w-3 h-3 mr-1.5 text-zinc-400"/> : <FileText className="w-3 h-3 mr-1.5 text-zinc-400"/>} {f.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      
                      <div className="pt-6 border-t border-zinc-800/50 flex justify-end">
                        <Button onClick={handleCreateTask} className="bg-white text-zinc-950 rounded-lg px-8 h-10 font-bold hover:bg-zinc-200 transition-all">Dispatch Task</Button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-col sm:flex-row gap-4 bg-zinc-900/30 p-2 rounded-xl border border-zinc-800/50">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <Input placeholder="Search tasks by title or dev name..." value={searchActive} onChange={(e) => setSearchActive(e.target.value)} className="w-full pl-9 bg-transparent border-none focus-visible:ring-0 text-white placeholder:text-zinc-600 h-10" />
                </div>
                <div className="w-px bg-zinc-800 hidden sm:block"></div>
                <div className="w-full sm:w-48 flex items-center gap-2 px-2">
                  <Filter className="w-4 h-4 text-zinc-500 shrink-0" />
                  <Select value={statusFilterActive} onValueChange={setStatusFilterActive}>
                    <SelectTrigger className="w-full border-none bg-transparent focus:ring-0 text-zinc-300 h-10">
                      <SelectValue placeholder="Filter by Status" />
                    </SelectTrigger>
                    <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-200 rounded-xl">
                      <SelectItem value="All">All Statuses</SelectItem>
                      <SelectItem value="Todo">Todo</SelectItem>
                      <SelectItem value="In Progress">In Progress</SelectItem>
                      <SelectItem value="Needs Revision">Needs Revision</SelectItem>
                      <SelectItem value="In Review">In Review</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {filteredActiveTasks.length === 0 ? (
                <div className="text-center py-12 text-zinc-500 border border-dashed border-zinc-800/50 rounded-2xl">
                  No active tasks match your filters.
                </div>
              ) : (
                <motion.div variants={staggerContainer} initial="hidden" animate="show" className="space-y-3">
                  {filteredActiveTasks.map(task => {
                    const isExpanded = expandedActiveTaskId === task.id;
                    return (
                      <motion.div variants={staggerItem} layout key={task.id} className={`rounded-2xl border transition-colors duration-300 overflow-hidden ${isExpanded ? 'bg-zinc-900/80 border-zinc-700' : 'bg-zinc-900/30 border-zinc-800/50 hover:bg-zinc-900/50'}`}>
                        
                        <div onClick={() => setExpandedActiveTaskId(isExpanded ? null : task.id)} className="group relative p-4 flex justify-between items-center transition-all duration-300 cursor-pointer select-none">
                          <div>
                            <p className="font-semibold text-zinc-100 group-hover:text-white transition-colors flex items-center">
                              {task.title}
                              {renderPriorityBadge(task.priority)}
                            </p>
                            <p className="text-xs text-zinc-500 mt-1 flex items-center gap-3">
                              <span><span className="text-zinc-600">Dev:</span> {users.find(u => u.id === task.devId)?.username}</span>
                              <span><span className="text-zinc-600">Due:</span> {task.dueDate}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-widest border
                              ${task.status === 'Needs Revision' ? 'bg-red-950/30 text-red-400 border-red-900/30' : 
                                task.status === 'In Progress' ? 'bg-blue-950/30 text-blue-400 border-blue-900/30' : 
                                task.status === 'In Review' ? 'bg-purple-950/30 text-purple-400 border-purple-900/30' : 
                                'bg-zinc-900 text-zinc-400 border-zinc-800'}
                            `}>{task.status}</span>
                            {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-500" /> : <ChevronDown className="w-4 h-4 text-zinc-500 group-hover:text-white transition-colors" />}
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="border-t border-zinc-800/50 bg-zinc-950/30">
                              <div className="p-6 space-y-6">
                                <div>
                                  <h4 className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider mb-2">Instructions Given</h4>
                                  <p className="text-sm text-zinc-300 leading-relaxed">{task.description}</p>
                                </div>

                                {['Todo', 'In Progress', 'Needs Revision'].includes(task.status) && (
                                  <div className="bg-blue-950/10 border border-blue-900/30 rounded-xl p-4 mt-4">
                                    <h4 className="text-[10px] font-bold uppercase text-blue-400 tracking-wider mb-3 flex items-center gap-2"><Bell className="w-3 h-3"/> Ping Developer for Progress</h4>
                                    <div className="flex gap-3">
                                      <Input 
                                        value={pingMessage} 
                                        onChange={e => setPingMessage(e.target.value)} 
                                        placeholder="e.g. Please upload any progress so far..." 
                                        className="flex-1 bg-zinc-900/50 border-blue-900/30 text-zinc-200 h-10 focus-visible:ring-1 focus-visible:ring-blue-900/50" 
                                      />
                                      <Button onClick={() => handlePingDev(task.id)} className="bg-blue-900/60 text-white hover:bg-blue-800 h-10 px-6 font-semibold shadow-lg shadow-blue-900/10">Send Request</Button>
                                    </div>
                                    {task.progressMessage && (
                                      <p className="text-xs text-blue-400/80 mt-3 italic flex items-center gap-2">✓ Ping currently active: "{task.progressMessage}"</p>
                                    )}
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                      </motion.div>
                    );
                  })}
                </motion.div>
              )}
            </div>
          )}

          {/* TAB 3: TASK HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-6">
               <div className="border-b border-zinc-900/50 pb-6 mb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-white tracking-tight">Task Archive</h2>
                  <p className="text-sm text-zinc-500 mt-1">Review and download assets from completed assignments.</p>
                </div>
                <Archive className="w-8 h-8 text-zinc-800" />
              </div>

              <div className="flex flex-col sm:flex-row gap-4 bg-zinc-900/30 p-2 rounded-xl border border-zinc-800/50 mb-8">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <Input placeholder="Search history by task or dev..." value={searchHistory} onChange={(e) => setSearchHistory(e.target.value)} className="w-full pl-9 bg-transparent border-none focus-visible:ring-0 text-white placeholder:text-zinc-600 h-10" />
                </div>
                <div className="w-px bg-zinc-800 hidden sm:block"></div>
                <div className="w-full sm:w-56 flex items-center gap-2 px-2">
                  <Users className="w-4 h-4 text-zinc-500 shrink-0" />
                  <Select value={devFilterHistory} onValueChange={setDevFilterHistory}>
                    <SelectTrigger className="w-full border-none bg-transparent focus:ring-0 text-zinc-300 h-10">
                      <SelectValue placeholder="All Developers" />
                    </SelectTrigger>
                    <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-200 rounded-xl">
                      <SelectItem value="All">All Developers</SelectItem>
                      {users.filter(u => u.role !== 'Admin').map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {filteredHistoryTasks.length === 0 ? (
                <div className="text-center py-20 text-zinc-600 border border-dashed border-zinc-800/50 rounded-2xl">
                  No completed tasks match your search criteria.
                </div>
              ) : (
                <motion.div variants={staggerContainer} initial="hidden" animate="show" className="space-y-3">
                  {filteredHistoryTasks.map(task => {
                    const isExpanded = expandedTaskId === task.id;
                    return (
                      <motion.div variants={staggerItem} layout key={task.id} className={`rounded-2xl border transition-colors duration-300 overflow-hidden ${isExpanded ? 'bg-zinc-900/80 border-zinc-700' : 'bg-zinc-900/30 border-zinc-800/50 hover:bg-zinc-900/50'}`}>
                        
                        <div onClick={() => setExpandedTaskId(isExpanded ? null : task.id)} className="p-5 flex justify-between items-center cursor-pointer select-none group">
                          <div>
                            <p className="font-bold text-zinc-100 group-hover:text-white transition-colors flex items-center">
                              {task.title}
                              {renderPriorityBadge(task.priority)}
                            </p>
                            <p className="text-xs text-zinc-500 mt-1 flex gap-4"><span>Completed by: <span className="text-zinc-400">{users.find(u => u.id === task.devId)?.username}</span></span></p>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-widest bg-emerald-950/30 text-emerald-500 border border-emerald-900/30">Completed</span>
                            {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-500" /> : <ChevronDown className="w-4 h-4 text-zinc-500 group-hover:text-white transition-colors" />}
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="px-5 pb-5 border-t border-zinc-800/50 mt-2 pt-4">
                              <p className="text-sm text-zinc-400 mb-6 leading-relaxed max-w-3xl">{task.description}</p>
                              
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                  <span className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider mb-3 block">Your Reference Files</span>
                                  <div className="space-y-2">
                                    {task.adminFiles && task.adminFiles.length > 0 ? task.adminFiles.map((f:any, i:number) => (
                                      <div key={i} onClick={() => handleDownload(f.name)} className="flex items-center justify-between bg-zinc-950/50 border border-zinc-800/50 p-2.5 rounded-lg cursor-pointer hover:border-zinc-600 hover:bg-zinc-900 transition-all group">
                                        <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                                          {f.type === 'video' ? <Video className="w-4 h-4 text-zinc-500" /> : <FileText className="w-4 h-4 text-zinc-500" />} {f.name}
                                        </div>
                                        <Download className="w-4 h-4 text-zinc-600 group-hover:text-white transition-colors" />
                                      </div>
                                    )) : <span className="text-xs text-zinc-600 italic">No references attached.</span>}
                                  </div>
                                </div>

                                <div>
                                  <span className="text-[10px] font-bold uppercase text-emerald-500/70 tracking-wider mb-3 block">Final Delivered Assets</span>
                                  <div className="space-y-2">
                                    {task.devFiles && task.devFiles.length > 0 ? task.devFiles.map((f:any, i:number) => (
                                      <div key={i} onClick={() => handleDownload(f.name)} className="flex items-center justify-between bg-emerald-950/10 border border-emerald-900/20 p-2.5 rounded-lg cursor-pointer hover:border-emerald-700/50 hover:bg-emerald-950/30 transition-all group">
                                        <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                                          <FileText className="w-4 h-4 text-emerald-600" /> {f.name}
                                        </div>
                                        <Download className="w-4 h-4 text-emerald-700 group-hover:text-emerald-400 transition-colors" />
                                      </div>
                                    )) : <span className="text-xs text-zinc-600 italic">Dev didn't upload files (External link used).</span>}
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    );
                  })}
                </motion.div>
              )}
            </div>
          )}

        </main>
      </div>
    </div>
  );
}

function ReviewCard({ task, onApprove, onReject, onDownload, renderPriorityBadge }: { task: any, onApprove: () => void, onReject: (msg: string) => void, onDownload: (name: string) => void, renderPriorityBadge: any }) {
  const [feedback, setFeedback] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  return (
    <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl shadow-black/20 backdrop-blur-md">
      <div className="p-7">
        <div className="flex justify-between items-start mb-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400 bg-purple-950/50 px-2 py-1 rounded inline-block">Ready for Review</span>
              {renderPriorityBadge(task.priority)}
            </div>
            <h3 className="text-xl font-bold text-white tracking-tight">{task.title}</h3>
            <p className="text-sm text-zinc-400 mt-2 leading-relaxed max-w-2xl">{task.description}</p>
          </div>
        </div>

        <div className="bg-zinc-950/50 rounded-xl p-4 border border-zinc-800/50">
          <span className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider mb-3 block">Assets to Review</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {task.devFiles && task.devFiles.map((f: any, i: number) => (
              <div key={i} onClick={() => onDownload(f.name)} className="flex items-center justify-between bg-zinc-900 border border-zinc-800 p-3 rounded-lg cursor-pointer hover:border-zinc-600 hover:bg-zinc-800 transition-all group">
                <div className="flex items-center gap-3 text-xs font-medium text-zinc-300">
                  <div className="w-8 h-8 rounded bg-zinc-950 flex items-center justify-center border border-zinc-800">
                    {f.type === 'video' ? <Video className="w-4 h-4 text-zinc-500" /> : <FileText className="w-4 h-4 text-zinc-500" />}
                  </div>
                  {f.name}
                </div>
                <Download className="w-4 h-4 text-zinc-600 group-hover:text-white transition-colors" />
              </div>
            ))}
            {(!task.devFiles || task.devFiles.length === 0) && <p className="text-xs text-zinc-600 col-span-2 py-2">No files were uploaded with this submission.</p>}
          </div>
        </div>
      </div>

      <div className="bg-zinc-950/80 p-5 border-t border-zinc-800/80">
        <AnimatePresence mode="wait">
          {!isRejecting ? (
            <motion.div key="buttons" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex gap-4">
              <Button onClick={onApprove} className="bg-white text-zinc-950 hover:bg-zinc-200 h-11 font-bold rounded-xl px-8 shadow-lg shadow-white/5 transition-all active:scale-95">
                <CheckCircle className="w-4 h-4 mr-2" /> Approve & Complete
              </Button>
              <Button onClick={() => setIsRejecting(true)} variant="outline" className="border-red-900/30 text-red-400 hover:bg-red-950/50 h-11 font-semibold rounded-xl px-6 transition-all">
                <XCircle className="w-4 h-4 mr-2" /> Request Revisions
              </Button>
            </motion.div>
          ) : (
            <motion.div key="reject-form" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <label className="text-xs font-bold uppercase tracking-wider text-red-400 mb-2 flex items-center gap-2"><MessageSquare className="w-3 h-3"/> What needs fixing?</label>
              <div className="flex gap-3">
                <Input autoFocus placeholder="e.g. The animation looks stiff..." value={feedback} onChange={(e) => setFeedback(e.target.value)} className="flex-1 bg-zinc-900 border-red-900/30 text-white h-11 rounded-xl focus:ring-1 focus:ring-red-900/50" />
                <Button onClick={() => { onReject(feedback); setIsRejecting(false); }} className="bg-red-900/80 text-white hover:bg-red-800 h-11 rounded-xl font-bold px-6 transition-all active:scale-95">Return to Dev</Button>
                <Button onClick={() => setIsRejecting(false)} variant="ghost" className="text-zinc-500 hover:text-white h-11 rounded-xl px-4">Cancel</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}