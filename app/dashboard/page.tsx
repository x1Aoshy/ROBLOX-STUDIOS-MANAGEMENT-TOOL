"use client"

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { 
  ListTodo, Clock, CheckCircle, Send, LogOut, 
  Video, FileText, Download, UploadCloud, MessageSquare, 
  ChevronDown, ChevronUp, Search, Play, Bell, AlertTriangle, User, Settings, 
  MessageCircle, Hash, ImagePlus, Camera, Trash2, Smile, Bug, Lightbulb, 
  Home, Activity, Inbox, ThumbsUp, ThumbsDown, MessageSquareDashed, Plus,
  Menu, ArrowLeft, ShieldAlert
} from 'lucide-react';

import { 
  updateTaskDB, 
  updateUserDB, 
  uploadFileToStorage, 
  updateBugReport, 
  createBugReport 
} from "@/lib/db";
import { parseComments, appendComment } from "@/lib/comments";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// central hook & custom components
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { ChatSystem } from "@/components/features/ChatSystem";
import { TicketQueue } from "@/components/features/TicketQueue";
import { BugTicketQueue } from "@/components/features/BugTicketQueue";
import { OnboardingTutorial } from "@/components/features/OnboardingTutorial";
import { BackupPasswordPrompt } from "@/components/features/BackupPasswordPrompt";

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
  
  const [activeTab, setActiveTab] = useState('home');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  
  const [showRecentActivity, setShowRecentActivity] = useState(false);
  const [showWorkflowMetric, setShowWorkflowMetric] = useState(false);
  const [presenceFilter, setPresenceFilter] = useState<'devs' | 'testers'>('devs');

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Settings States
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [showTutorial, setShowTutorial] = useState(false);

  // 1. Initial Mount: Fetch Supabase Auth User Profile
  useEffect(() => {
    const supabase = createClient();
    const loadUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/');
        return;
      }
      
      let { data: profile } = await supabase
        .from('users')
        .select('*')
        .or(`auth_id.eq.${user.id},id.eq.${user.id}`)
        .maybeSingle();

      if (!profile) {
        // legacy fallback profile load using metadata custom_id
        const metadataId = user.user_metadata?.custom_id;
        const legacyRole = user.user_metadata?.role;
        if (legacyRole === 'Admin' || legacyRole === 'Tester') {
          await supabase.auth.signOut();
          router.push('/');
          return;
        }
        
        const { data: fallbackProfile } = await supabase
          .from('users')
          .select('*')
          .eq('id', metadataId)
          .maybeSingle();
          
        if (!fallbackProfile) {
          await supabase.auth.signOut();
          router.push('/');
          return;
        }
        profile = fallbackProfile;
      } else if (profile.role === 'Admin' || profile.role === 'Tester') {
        router.push('/');
        return;
      }

      setCurrentUser(profile);
      setEditName(profile.username);
      
      const tutorialDone = localStorage.getItem("tutorial_completed");
      if (!tutorialDone) {
        setShowTutorial(true);
      }
      setMounted(true);
    };
    loadUser();

    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, [router]);

  // 2. Load Unified WebSocket State Sync hook
  const sync = useRealtimeSync(currentUser);

  if (!mounted || !currentUser) return null;

  // 3. Handlers
  const handleLogout = async () => {
    const toastId = toast.loading("Logging out...");
    const supabase = createClient();
    await supabase.auth.signOut();
    setTimeout(() => {
      toast.success("Logged out successfully", { id: toastId });
      router.push('/');
    }, 600);
  };

  const handleSaveProfile = async () => {
    if (!editName) return toast.warning("Name cannot be empty.");
    toast.loading("Updating profile...");
    const updates: any = { username: editName };
    if (editPassword) updates.password = editPassword;
    
    await updateUserDB(currentUser.id, updates);
    const updatedUser = { ...currentUser, ...updates };
    setCurrentUser(updatedUser);
    
    toast.dismiss();
    toast.success("Profile updated successfully.");
    setEditPassword("");
  };

  const handleChangeAvatar = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (file) {
        if (file.size > 20 * 1024 * 1024) return toast.error("File is too large! Maximum size is 20MB.");
        const toastId = toast.loading("Uploading new avatar...");
        try {
          const url = await uploadFileToStorage(file, `avatars/${currentUser.id}`);
          if (url) {
            await updateUserDB(currentUser.id, { avatarUrl: url });
            const updatedUser = { ...currentUser, avatarUrl: url };
            setCurrentUser(updatedUser);
            toast.success("Avatar updated!", { id: toastId });
          } else {
            toast.error("Upload failed.", { id: toastId });
          }
        } catch (err) {
          toast.error("Upload error. Please refresh the page.", { id: toastId });
          console.error(err);
        }
      }
    };
    input.click();
  };

  const handleUploadProgress = (taskId: number, currentDevFiles: any[]) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (file) {
        if (file.size > 300 * 1024 * 1024) return toast.error("File is too large! Maximum size is 300MB.");
        toast.loading("Uploading file to Supabase...");
        try {
          const url = await uploadFileToStorage(file, `progress/${taskId}`);
          toast.dismiss();
          if (url) {
            toast.success("File uploaded successfully!");
            sync.setTasks(prev => prev.map(t => t.id === taskId ? {
              ...t,
              devFiles: [...(currentDevFiles || []), { name: file.name, type: file.type.includes('video') ? 'video' : 'file', url }]
            } : t));
            await updateTaskDB(taskId, { devFiles: [...(currentDevFiles || []), { name: file.name, type: file.type.includes('video') ? 'video' : 'file', url }] });
          } else {
            toast.error("Failed to upload file.");
          }
        } catch (err) {
          toast.dismiss();
          toast.error("Upload error. Please refresh the page.");
          console.error(err);
        }
      }
    };
    input.click();
  };

  const handleAttachReportFile = async (type: 'video' | 'file') => {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      if (type === 'video') input.accept = 'video/*,image/*';
      input.onchange = async (e: any) => {
        const file = e.target.files[0];
        if (file) {
          if (file.size > 100 * 1024 * 1024) {
            toast.error("Maximum file size is 100MB.");
            resolve(null);
            return;
          }
          try {
            const url = await uploadFileToStorage(file, `bugs/${currentUser.id}`);
            if (url) {
              resolve({ name: file.name, type: file.type.includes('video') ? 'video' : 'file', url });
            } else {
              toast.error("Upload failed.");
              resolve(null);
            }
          } catch (err) {
            toast.error("Upload error.");
            resolve(null);
          }
        } else {
          resolve(null);
        }
      };
      input.click();
    });
  };

  const myTasks = sync.tasks.filter(t => t.devId === currentUser.id);
  const activeTasksList = myTasks.filter(t => ['Todo', 'In Progress', 'Needs Revision'].includes(t.status));
  const activeTasksCount = activeTasksList.length;

  let workloadColor = "bg-[#7a9e7e] text-zinc-950 font-bold"; 
  if (activeTasksCount > 3 && activeTasksCount <= 5) workloadColor = "bg-[#b8956a] text-zinc-950 font-bold"; 
  else if (activeTasksCount >= 6) workloadColor = "bg-[#a05a50] text-white font-bold"; 

  const bugReportsCount = sync.bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'Fixed Pending to test'].includes(b.status)).length;

  return (
    <div className="min-h-screen flex bg-background text-foreground font-sans selection:bg-[#3a3530] relative w-full">
      <BackupPasswordPrompt currentUser={currentUser} onPasswordSet={(p) => setCurrentUser({ ...currentUser, password: p })} />
      {isProfileOpen && <div className="fixed inset-0 z-40" onClick={() => setIsProfileOpen(false)}></div>}
      
      {/* Mobile Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/60 z-50 md:hidden"
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed inset-y-0 left-0 w-64 bg-background border-r border-border z-50 md:hidden flex flex-col p-4"
            >
              <div className="h-16 flex items-center justify-between px-2 border-b border-border shrink-0 mb-4">
                <div className="flex items-center">
                  <div className="bg-foreground h-8 w-8 rounded-md flex items-center justify-center shrink-0">
                    <span className="text-background font-bold text-sm">ZD</span>
                  </div>
                  <span className="ml-3 font-bold text-foreground">ZeroDown Hub</span>
                </div>
              </div>
              <nav className="flex-1 flex flex-col gap-1">
                {[
                  { id: 'home', icon: Home, label: 'Overview' },
                  { id: 'tasks', icon: ListTodo, label: 'Task Management', badge: activeTasksCount, badgeColor: workloadColor },
                  { id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: bugReportsCount, badgeColor: 'bg-[#b8956a] text-zinc-950 font-bold' },
                  { id: 'chat', icon: MessageCircle, label: 'Team Chat' },
                ].map(item => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsMobileMenuOpen(false);
                    }}
                    className={`flex items-center h-11 px-3 rounded-md transition-all duration-200 ${
                      activeTab === item.id 
                        ? 'bg-card text-foreground' 
                        : 'text-muted-foreground hover:text-foreground/80 hover:bg-card'
                    }`}
                  >
                    <item.icon className="w-5 h-5 shrink-0 mr-3" />
                    <span className="text-sm font-medium flex-1 text-left">{item.label}</span>
                    {(item.badge ?? 0) > 0 ? (
                      <span className={`min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 shadow-sm ${item.badgeColor}`}>
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                ))}
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Desktop Sidebar (Hover Expandable) */}
      <aside className="fixed inset-y-0 left-0 z-50 bg-background border-r border-border w-16 hover:w-64 group overflow-hidden hidden md:flex flex-col transition-all duration-300">
        <div className="h-20 flex items-center px-4 border-b border-border shrink-0">
          <div className="bg-foreground h-8 w-8 rounded-md flex items-center justify-center shrink-0">
            <span className="text-background font-bold text-sm">ZD</span>
          </div>
          <span className="ml-3 font-bold text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-300">ZeroDown Hub</span>
        </div>
        <nav className="flex-1 py-6 flex flex-col gap-1 px-3">
          {[
            { id: 'home', icon: Home, label: 'Overview' },
            { id: 'tasks', icon: ListTodo, label: 'Task Management', badge: activeTasksCount, badgeColor: workloadColor },
            { id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: bugReportsCount, badgeColor: 'bg-[#b8956a] text-zinc-950 font-bold' },
            { id: 'chat', icon: MessageCircle, label: 'Team Chat' },
          ].map(item => (
            <button 
              key={item.id} 
              onClick={() => { setActiveTab(item.id); }} 
              className={`flex items-center h-11 px-2 rounded-md relative transition-all duration-200 ${
                activeTab === item.id ? 'bg-card text-foreground font-semibold shadow-sm' : 'text-muted-foreground hover:text-foreground/80 hover:bg-card'
              }`}
            >
              {activeTab === item.id && <div className="absolute left-0 w-0.5 h-5 bg-foreground rounded-r-sm" />}
              <div className="relative flex items-center justify-center ml-1 shrink-0">
                <item.icon className="w-5 h-5" />
                {(item.badge ?? 0) > 0 && (
                  <span className={`absolute -top-1.5 -right-2 flex items-center justify-center min-w-[16px] h-4 px-1 text-[9.5px] font-bold rounded-full z-10 transition-all duration-300 group-hover:opacity-0 group-hover:scale-50 shadow-sm ${item.badgeColor}`}>
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="ml-4 text-sm font-semibold whitespace-nowrap overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity duration-300">{item.label}</span>
              {(item.badge ?? 0) > 0 && (
                <span className={`absolute right-3 hidden group-hover:flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[9.5px] font-bold rounded-full shadow-sm ${item.badgeColor}`}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Container */}
      <div className="flex-1 ml-0 md:ml-16 flex flex-col min-w-0">
        <header className="h-16 md:h-20 flex items-center justify-between px-4 md:px-10 border-b border-border bg-background sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden p-2 -ml-2 text-muted-foreground hover:text-foreground">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
              {activeTab === 'home' ? 'Overview' : 
               activeTab === 'chat' ? 'Team Communication' : 
               activeTab === 'tester_center' ? 'Tester QA Center' : 
               activeTab === 'tasks' ? 'Task Board' : 
               activeTab === 'settings' ? 'Profile Settings' : 'Workspace'}
            </h1>
          </div>
          
          <div className="relative z-50 flex items-center gap-3">
            {/* Notifications Drawer */}
            <div className="relative">
              <button 
                onClick={() => { setIsNotificationsOpen(!isNotificationsOpen); setIsProfileOpen(false); }}
                className="w-9 h-9 rounded-full bg-[#3a3530]/50 hover:bg-[#3a3530] border border-border flex items-center justify-center text-foreground/80 hover:text-foreground focus:outline-none transition-colors relative"
              >
                <Bell className="w-4 h-4" />
                {sync.notifications.filter(n => !n.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#b8956a] text-black font-bold text-[9px] rounded-full flex items-center justify-center ring-1 ring-background">
                    {sync.notifications.filter(n => !n.read).length}
                  </span>
                )}
              </button>
              
              <AnimatePresence>
                {isNotificationsOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: 4 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    exit={{ opacity: 0, y: 4 }} 
                    transition={{ duration: 0.15 }} 
                    className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-md shadow-lg py-1 z-50"
                  >
                    <div className="px-4 py-3 border-b border-border flex justify-between items-center">
                      <span className="font-bold text-foreground text-sm">System Alerts</span>
                      {sync.notifications.some(n => !n.read) && (
                        <button 
                          onClick={() => {
                            const updated = sync.notifications.map(n => ({ ...n, read: true }));
                            sync.setNotifications(updated);
                            localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
                            toast.success("All notifications read");
                          }}
                          className="text-[10px] text-[#b8956a] hover:underline font-semibold bg-transparent cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    
                    <div className="max-h-72 overflow-y-auto divide-y divide-border/50">
                      {sync.notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-muted-foreground text-xs">
                          No recent alerts!
                        </div>
                      ) : (
                        sync.notifications.map(n => (
                          <div 
                            key={n.id} 
                            onClick={() => {
                              const updated = sync.notifications.map(notif => notif.id === n.id ? { ...notif, read: true } : notif);
                              sync.setNotifications(updated);
                              localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
                              setIsNotificationsOpen(false);
                            }}
                            className={`px-4 py-3 cursor-pointer transition-colors text-left ${n.read ? 'bg-transparent hover:bg-[#3a3530]/30' : 'bg-[#b8956a]/5 hover:bg-[#b8956a]/10'}`}
                          >
                            <div className="flex justify-between items-start gap-1">
                              <p className={`text-xs font-bold ${n.read ? 'text-foreground/80' : 'text-foreground'}`}>{n.title}</p>
                              {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#b8956a] shrink-0 mt-1" />}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{n.description}</p>
                            <span className="text-[9px] text-muted-foreground/60 block mt-1">{new Date(n.createdAt).toLocaleTimeString()}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Dropdown */}
            <button 
              onClick={() => { setIsProfileOpen(!isProfileOpen); setIsNotificationsOpen(false); }} 
              className="w-9 h-9 rounded-full bg-[#3a3530] border border-border flex items-center justify-center text-xs font-semibold text-foreground/90 focus:outline-none overflow-hidden shrink-0"
            >
              {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : getInitials(currentUser.username)}
            </button>
            <AnimatePresence>
              {isProfileOpen && (
                <motion.div 
                  initial={{ opacity: 0, y: 4 }} 
                  animate={{ opacity: 1, y: 0 }} 
                  exit={{ opacity: 0, y: 4 }} 
                  transition={{ duration: 0.15 }} 
                  className="absolute right-0 top-full mt-2 w-56 bg-card border border-border rounded-md py-1 z-50"
                >
                  <div className="px-4 py-3 border-b border-border mb-1">
                    <p className="font-bold text-foreground text-sm truncate">{currentUser.username}</p>
                    <p className="text-xs text-muted-foreground truncate capitalize">{currentUser.role}</p>
                  </div>

                  {/* Status switcher */}
                  <div className="px-4 py-2 border-b border-border mb-1">
                    <p className="text-[9px] font-bold uppercase text-muted-foreground/70 mb-1.5">Presence Status</p>
                    <div className="flex bg-[#3a3530]/50 border border-border rounded p-0.5 gap-0.5 w-full">
                      {(['online', 'dnd', 'snooze'] as const).map(s => {
                        const title = s === 'online' ? 'Online' : s === 'dnd' ? 'Do Not Disturb' : 'Snooze';
                        const dotColor = s === 'online' ? 'bg-[#7a9e7e]' : s === 'dnd' ? 'bg-[#a05a50]' : 'bg-[#b8956a]';
                        return (
                          <button
                            key={s}
                            onClick={(e) => { e.stopPropagation(); sync.handleUpdateStatus(s); }}
                            title={title}
                            className={`flex-1 py-1 flex items-center justify-center gap-1 rounded transition-all text-[10px] font-medium ${
                              sync.myStatus === s 
                                ? 'bg-card border border-border shadow-sm text-foreground' 
                                : 'text-muted-foreground opacity-60 hover:opacity-100'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                            <span className="capitalize">{s}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="px-1.5">
                    <button onClick={() => { setActiveTab('settings'); setIsProfileOpen(false); }} className="w-full flex items-center gap-2 px-2.5 py-2 text-sm text-foreground/80 hover:bg-[#3a3530] hover:text-foreground rounded-md transition-colors">
                      <Settings className="w-4 h-4" /> Settings
                    </button>
                  </div>
                  <div className="h-px bg-border my-1" />
                  <div className="px-1.5">
                    <button onClick={handleLogout} className="w-full flex items-center gap-2 px-2.5 py-2 text-sm text-[#a05a50] hover:bg-[#a05a50]/10 hover:text-[#a05a50] rounded-md transition-colors">
                      <LogOut className="w-4 h-4" /> Log Out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        <main className="p-4 sm:p-6 md:p-10 max-w-[1600px] mx-auto w-full min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22, ease: "easeInOut" }}
              className="w-full"
            >
              {/* TAB 1: Overview (Home) */}
              {activeTab === 'home' && (
                <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
                  
                  {/* Left Column Bento Grid */}
                  <div className="lg:col-span-3 space-y-8">
                    <div>
                      <h2 className="text-xl font-bold text-foreground mb-1">Welcome back, {currentUser.username}!</h2>
                      <p className="text-xs text-muted-foreground">
                        Today is {currentTime ? currentTime.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '...'} • {currentTime ? currentTime.toLocaleTimeString() : '...'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Card 1: My Activity */}
                      <div className="bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 h-56 flex flex-col justify-between hover:border-[#8c8279]/30 shadow-sm">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">My QA Contributions</h3>
                            <p className="text-[11px] text-muted-foreground">{showRecentActivity ? 'This Month' : 'Today'}</p>
                          </div>
                          <div className="flex bg-[#3a3530]/50 border border-border rounded p-0.5 gap-0.5 shrink-0 self-center">
                            {[
                              { val: false, label: "Today" },
                              { val: true, label: "Month" }
                            ].map(tab => (
                              <button
                                key={String(tab.val)}
                                onClick={() => setShowRecentActivity(tab.val)}
                                className={`px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded transition-all duration-300 ${
                                  showRecentActivity === tab.val 
                                    ? 'bg-card border border-border shadow-sm text-foreground' 
                                    : 'text-muted-foreground opacity-65 hover:opacity-100'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        
                        <div className="flex-1 flex flex-col justify-end relative overflow-hidden">
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={showRecentActivity ? "month" : "today"}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -8 }}
                              transition={{ duration: 0.2 }}
                              className="w-full"
                            >
                              <p className="text-[10px] font-bold text-muted-foreground mb-1 uppercase tracking-wide">Tasks Completed</p>
                              <p className="text-3xl font-bold text-foreground">
                                {showRecentActivity 
                                  ? myTasks.filter(t => t.status === 'Completed' && new Date(t.createdAt).getMonth() === new Date().getMonth()).length 
                                  : myTasks.filter(t => t.status === 'Completed' && new Date(t.createdAt).toDateString() === new Date().toDateString()).length}
                              </p>
                            </motion.div>
                          </AnimatePresence>
                        </div>
                      </div>

                      {/* Card 2: Workspace Tasks */}
                      <div className="bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 h-56 flex flex-col justify-between hover:border-[#8c8279]/30 shadow-sm">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">Active Workspace</h3>
                            <p className="text-[11px] text-muted-foreground">{showWorkflowMetric ? 'Assigned tasks' : 'Aggregated tasks'}</p>
                          </div>
                          <div className="flex bg-[#3a3530]/50 border border-border rounded p-0.5 gap-0.5 shrink-0 self-center">
                            {[
                              { val: false, label: "Total" },
                              { val: true, label: "Active" }
                            ].map(tab => (
                              <button
                                key={String(tab.val)}
                                onClick={() => setShowWorkflowMetric(tab.val)}
                                className={`px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded transition-all duration-300 ${
                                  showWorkflowMetric === tab.val 
                                    ? 'bg-card border border-border shadow-sm text-foreground' 
                                    : 'text-muted-foreground opacity-65 hover:opacity-100'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        
                        <div className="flex-1 flex flex-col justify-end relative overflow-hidden">
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={showWorkflowMetric ? "active" : "total"}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -8 }}
                              transition={{ duration: 0.2 }}
                              className="w-full"
                            >
                              {showWorkflowMetric ? (
                                <div className="space-y-2 mt-2 max-h-[120px] overflow-y-auto pr-1">
                                  {activeTasksList.slice(0, 2).map((task, i) => (
                                    <div key={i} className="flex items-center gap-2 p-2 rounded bg-background border border-border hover:border-[#b8956a]/30 transition-colors cursor-pointer" onClick={() => { setActiveTab('tasks'); }}>
                                      <Clock className="w-3.5 h-3.5 text-[#b8956a] shrink-0" />
                                      <div className="flex-1 min-w-0">
                                        <p className="text-[11px] font-bold text-foreground truncate">{task.title}</p>
                                        <p className="text-[9px] text-muted-foreground truncate">{task.status} • {task.priority}</p>
                                      </div>
                                    </div>
                                  ))}
                                  {activeTasksList.length === 0 && <p className="text-[10px] text-muted-foreground italic">No active tasks assigned.</p>}
                                </div>
                              ) : (
                                <div>
                                  <p className="text-[10px] font-bold text-muted-foreground mb-1 uppercase tracking-wide">Total Assigned</p>
                                  <p className="text-3xl font-bold text-foreground">{myTasks.length}</p>
                                </div>
                              )}
                            </motion.div>
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>

                    {/* Chart list */}
                    <div className="bg-card border border-border rounded-md p-6 shadow-sm">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-5 flex items-center gap-2">
                        <ListTodo className="w-4 h-4 text-[#b8956a]" /> Task Distribution
                      </h3>
                      <div className="space-y-4">
                        {['Completed', 'In Review', 'In Progress', 'Needs Revision'].map((status, idx) => {
                          const count = myTasks.filter(t => t.status === status).length;
                          const max = myTasks.length || 1;
                          const percentage = Math.round((count / max) * 100);
                          const colors = ['bg-[#7a9e7e]', 'bg-[#7a8da0]', 'bg-[#b8956a]', 'bg-[#a05a50]'];
                          return (
                            <div key={status} className="space-y-1.5">
                              <div className="flex justify-between text-xs font-semibold">
                                <span className="text-foreground/80">{status}</span>
                                <span className="text-muted-foreground">{count} tasks</span>
                              </div>
                              <div className="h-2 w-full bg-background rounded-full overflow-hidden border border-border/40">
                                <motion.div initial={{ width: 0 }} animate={{ width: `${percentage}%` }} transition={{ duration: 0.8, delay: idx * 0.1 }} className={`h-full ${colors[idx]} rounded-full`} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Right Column Team presence */}
                  <div className="lg:col-span-1">
                    <div className="bg-card border border-border rounded-md p-5 flex flex-col gap-4 w-full transition-all duration-300 hover:border-[#8c8279]/30 lg:sticky lg:top-24 shadow-sm">
                      <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                        <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-[#7a9e7e]" /> Studio Presence
                        </span>
                        <span className="text-[9px] font-bold bg-[#7a9e7e]/10 text-[#7a9e7e] px-2 py-0.5 rounded-full">
                          {Object.values(sync.userStatuses).filter(s => ['online', 'dnd', 'snooze'].includes(s)).length} Online
                        </span>
                      </div>
                      
                      <div className="flex bg-background border border-border rounded p-0.5 w-full">
                        <button
                          type="button"
                          onClick={() => setPresenceFilter('devs')}
                          className={`flex-1 py-1 rounded text-[9px] font-bold uppercase tracking-wider transition-all ${
                            presenceFilter === 'devs' ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:text-foreground/85'
                          }`}
                        >
                          Devs / Admins
                        </button>
                        <button
                          type="button"
                          onClick={() => setPresenceFilter('testers')}
                          className={`flex-1 py-1 rounded text-[9px] font-bold uppercase tracking-wider transition-all ${
                            presenceFilter === 'testers' ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:text-foreground/85'
                          }`}
                        >
                          Testers
                        </button>
                      </div>
                      
                      <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto pr-1">
                        {(() => {
                          const filteredList = sync.users.filter(u => {
                            const isQA = u.role.toLowerCase().includes('tester') || u.role.toLowerCase().includes('qa');
                            return presenceFilter === 'devs' ? !isQA : isQA;
                          });
                          
                          if (filteredList.length === 0) {
                            return <span className="text-xs text-muted-foreground italic py-4 text-center">No other members online.</span>;
                          }
                          
                          return filteredList.map(u => {
                            const isMe = u.id === currentUser.id;
                            const status = isMe ? sync.myStatus : (sync.userStatuses[u.id] || (u.auth_id ? sync.userStatuses[u.auth_id] : undefined) || 'offline');
                            const statusColor = 
                              status === 'online' ? 'bg-[#7a9e7e]' : 
                              status === 'dnd' ? 'bg-[#a05a50]' : 
                              status === 'snooze' ? 'bg-[#b8956a]' : 
                              'bg-zinc-500/40';
                              
                            return (
                              <div key={u.id} className="flex items-center justify-between bg-background border border-border/50 rounded p-2 hover:border-[#8c8279]/20 transition-all select-none">
                                <div className="flex items-center gap-2 truncate">
                                  <div className="relative shrink-0">
                                    <div className="w-7 h-7 rounded-full bg-[#3a3530] flex items-center justify-center text-[10px] font-bold overflow-hidden border border-border/50">
                                      {(u.avatarUrl || u.avatarurl) ? <img src={u.avatarUrl || u.avatarurl} alt="" className="w-full h-full object-cover" /> : getInitials(u.username)}
                                    </div>
                                    <span className={`absolute bottom-0 right-0 w-2 h-2 rounded-full border border-background ${statusColor}`} />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-[11px] text-foreground truncate max-w-[100px]">{u.username}</p>
                                    <p className="text-[9px] text-muted-foreground truncate capitalize">{u.role}</p>
                                  </div>
                                </div>
                                <span className={`text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                  status === 'online' ? 'bg-[#7a9e7e]/10 text-[#7a9e7e]' :
                                  status === 'dnd' ? 'bg-[#a05a50]/10 text-[#a05a50]' :
                                  status === 'snooze' ? 'bg-[#b8956a]/10 text-[#b8956a]' :
                                  'bg-zinc-500/10 text-zinc-500'
                                }`}>
                                  {status}
                                </span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Task Management */}
              {activeTab === 'tasks' && (
                <TicketQueue 
                  currentUser={currentUser}
                  users={sync.users}
                  tasks={sync.tasks}
                  setTasks={sync.setTasks}
                  updateSingleTask={updateTaskDB}
                  onNavigateToTab={(tab) => setActiveTab(tab)}
                  bugReports={sync.bugReports}
                  uploadFileToStorage={uploadFileToStorage}
                />
              )}

              {/* TAB 3: Bug Reports */}
              {activeTab === 'tester_center' && (
                <BugTicketQueue 
                  currentUser={currentUser}
                  users={sync.users}
                  bugReports={sync.bugReports}
                  setBugReports={sync.setBugReports}
                  updateBugReport={updateBugReport}
                  createBugReport={createBugReport}
                  handleAttachReportFile={handleAttachReportFile}
                  onNavigateToTab={(tab) => setActiveTab(tab)}
                  uploadFileToStorage={uploadFileToStorage}
                />
              )}

              {/* TAB 4: Team Chat */}
              {activeTab === 'chat' && (
                <ChatSystem 
                  currentUser={currentUser}
                  messages={sync.messages}
                  users={sync.users}
                  userStatuses={sync.userStatuses}
                  typingUsers={sync.typingUsers}
                  activeChat={sync.activeChat}
                  unreadMessages={sync.unreadMessages}
                  handleSendMessage={sync.handleSendMessage}
                  handleDeleteMessage={sync.handleDeleteMessage}
                  handleAddReaction={sync.handleAddReaction}
                  handleTyping={sync.handleTyping}
                  switchChat={sync.switchChat}
                />
              )}

              {/* TAB 5: Account Settings */}
              {activeTab === 'settings' && (
                <div className="bg-card border border-border p-6 rounded-md max-w-xl space-y-6 shadow-sm select-none">
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-2 border-b border-border pb-3">
                    <Settings className="w-4 h-4 text-[#b8956a]" />
                    <span>My Studio Account Profile</span>
                  </h3>
                  
                  <div className="flex flex-col sm:flex-row items-center gap-6">
                    <div className="relative shrink-0 select-none">
                      <div className="w-20 h-20 rounded-full bg-[#3a3530] border border-border flex items-center justify-center text-lg font-bold overflow-hidden shadow">
                        {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : getInitials(currentUser.username)}
                      </div>
                      <button onClick={handleChangeAvatar} className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground p-1.5 rounded-full hover:opacity-90 shadow border border-background">
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    
                    <div className="space-y-1 text-center sm:text-left">
                      <h4 className="font-bold text-base text-foreground">{currentUser.username}</h4>
                      <p className="text-xs text-muted-foreground capitalize">Role: {currentUser.role} • ZeroDown Hub Member</p>
                      {currentUser.adminNotes && (
                        <p className="text-[10px] text-muted-foreground italic mt-1">"{currentUser.adminNotes}"</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4 pt-2 border-t border-border/40">
                    <div className="space-y-1.5">
                      <Label htmlFor="set-name" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Workspace Username</Label>
                      <Input 
                        id="set-name"
                        type="text" 
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="bg-background border-border text-foreground text-xs h-10 rounded-md"
                      />
                    </div>
                    
                    <div className="space-y-1.5">
                      <Label htmlFor="set-pass" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Change Password</Label>
                      <Input 
                        id="set-pass"
                        type="password" 
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        className="bg-background border-border text-foreground text-xs h-10 rounded-md"
                        placeholder="Enter new password if changing"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/40">
                    <Button 
                      onClick={handleSaveProfile} 
                      className="bg-primary text-primary-foreground hover:bg-primary/95 active:scale-95 transition-all duration-200 h-10 px-5 text-xs font-bold rounded-md shadow-md shadow-primary/10"
                    >
                      Save Account Profile
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <AnimatePresence>
        {showTutorial && (
          <OnboardingTutorial role="Developer" onClose={() => setShowTutorial(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
