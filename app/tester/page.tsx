"use client"

export const dynamic = 'force-dynamic';

import React, { useState, useEffect } from 'react';
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { 
  LogOut, Settings, MessageSquare, Bug, 
  Bell, User, Camera, ShieldAlert,
  Home, Activity, Menu, X
} from 'lucide-react';

import { 
  updateUserDB, 
  uploadFileToStorage, 
  updateBugReport, 
  createBugReport,
  deleteBugReport 
} from "@/lib/db";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ThemeToggle";

// central hook & custom components
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { ChatSystem } from "@/components/features/ChatSystem";
import { BugTicketQueue } from "@/components/features/BugTicketQueue";
import { OnboardingTutorial } from "@/components/features/OnboardingTutorial";
import { BackupPasswordPrompt } from "@/components/features/BackupPasswordPrompt";

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

export default function TesterDashboard() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [activeTab, setActiveTab] = useState<'home' | 'tester_center' | 'chat' | 'settings'>('home');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Settings States
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);

  // 1. Initial Mount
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
        const metadataId = user.user_metadata?.custom_id;
        const legacyRole = user.user_metadata?.role;
        if (legacyRole !== 'Tester') {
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
      } else if (profile.role !== 'Tester') {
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
    
    if (avatarFile) {
      try {
        const url = await uploadFileToStorage(avatarFile, `avatars/${currentUser.id}`);
        if (url) updates.avatarUrl = url;
      } catch (err) {
        console.error("Failed to upload avatar", err);
      }
    }
    
    await updateUserDB(currentUser.id, updates);
    const updatedUser = { ...currentUser, ...updates };
    setCurrentUser(updatedUser);
    
    toast.dismiss();
    toast.success("Profile updated.");
    setEditPassword("");
    setAvatarFile(null);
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

  const handleChangeAvatar = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (file) {
        toast.loading("Uploading avatar...");
        try {
          const url = await uploadFileToStorage(file, `avatars/${currentUser.id}`);
          if (url) {
            await updateUserDB(currentUser.id, { avatarUrl: url });
            setCurrentUser((prev: any) => ({ ...prev, avatarUrl: url }));
            toast.dismiss();
            toast.success("Avatar updated.");
          }
        } catch {
          toast.dismiss();
          toast.error("Upload failed.");
        }
      }
    };
    input.click();
  };

  const myBugs = sync.bugReports.filter(b => b.reporterId === currentUser.id);
  const pendingConfirmCount = sync.bugReports.filter(b => b.type !== 'Feedback' && b.status === 'Fixed Pending to test').length;
  const activeBugCount = sync.bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'In Progress', 'Fixed Pending to test'].includes(b.status)).length;

  // Nav items
  const navItems = [
    { id: 'home', icon: Home, label: 'Overview' },
    { id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: activeBugCount },
    { id: 'chat', icon: MessageSquare, label: 'Chat' },
  ];

  return (
    <div className="min-h-screen flex bg-background text-foreground font-sans relative w-full">
      <BackupPasswordPrompt currentUser={currentUser} onPasswordSet={(p) => setCurrentUser({ ...currentUser, password: p })} />
      {isProfileOpen && <div className="fixed inset-0 z-40" onClick={() => setIsProfileOpen(false)}></div>}
      
      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <>
          <div
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/50 z-50 md:hidden"
          />
          <div className="fixed inset-y-0 left-0 w-56 bg-background border-r border-border z-50 md:hidden flex flex-col">
            <div className="h-14 flex items-center justify-between px-4 border-b border-border shrink-0">
              <div className="flex items-center gap-2">
                <div className="bg-foreground h-7 w-7 rounded flex items-center justify-center">
                  <span className="text-background font-bold text-xs">ZD</span>
                </div>
                <span className="font-semibold text-sm text-foreground">ZeroDown</span>
              </div>
              <button onClick={() => setIsMobileMenuOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 py-2 px-2 flex flex-col gap-0.5">
              {navItems.map(item => (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id as any);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`flex items-center h-9 px-3 rounded text-xs transition-colors ${
                    activeTab === item.id 
                      ? 'bg-accent text-foreground font-medium' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
                  }`}
                >
                  <item.icon className="w-4 h-4 shrink-0 mr-2.5" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {(item.badge ?? 0) > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-semibold rounded bg-foreground/10 text-foreground">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        </>
      )}

      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-50 bg-background border-r border-border w-14 hover:w-52 group overflow-hidden hidden md:flex flex-col transition-all duration-200">
        <div className="h-14 flex items-center px-3.5 border-b border-border shrink-0">
          <div className="bg-foreground h-7 w-7 rounded flex items-center justify-center shrink-0">
            <span className="text-background font-bold text-xs">ZD</span>
          </div>
          <span className="ml-2.5 font-semibold text-sm text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200">ZeroDown</span>
        </div>
        <nav className="flex-1 py-3 flex flex-col gap-0.5 px-2">
          {navItems.map(item => (
            <button 
              key={item.id} 
              onClick={() => setActiveTab(item.id as any)} 
              className={`flex items-center w-full overflow-hidden h-9 px-2 rounded relative transition-colors ${
                activeTab === item.id ? 'bg-accent text-foreground font-medium' : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
              }`}
            >
              {activeTab === item.id && <div className="absolute left-0 w-0.5 h-4 bg-foreground rounded-r-sm" />}
              <div className="relative flex items-center justify-center ml-0.5 shrink-0">
                <item.icon className="w-4 h-4" />
                {(item.badge ?? 0) > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center min-w-[14px] h-[14px] px-0.5 text-[8px] font-bold rounded-full bg-foreground/10 text-foreground z-10 group-hover:opacity-0 transition-opacity duration-200">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="ml-3 text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200">{item.label}</span>
              {(item.badge ?? 0) > 0 && (
                <span className="absolute right-2 hidden group-hover:flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold rounded bg-foreground/10 text-foreground">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Container */}
      <div className="flex-1 ml-0 md:ml-14 flex flex-col min-w-0">
        <header className="h-12 flex items-center justify-between px-4 md:px-6 border-b border-border bg-background sticky top-0 z-40">
          <div className="flex items-center gap-2">
            <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden p-1.5 -ml-1 text-muted-foreground hover:text-foreground">
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm font-semibold text-foreground">
              {activeTab === 'home' ? 'Overview' : 
               activeTab === 'chat' ? 'Chat' : 
               activeTab === 'tester_center' ? 'Tester Center' : 
               activeTab === 'settings' ? 'Settings' : ''}
            </h1>
          </div>
          
          <div className="relative z-50 flex items-center gap-2">
            {/* Notifications */}
            <div className="relative">
              <button 
                onClick={() => { setIsNotificationsOpen(!isNotificationsOpen); setIsProfileOpen(false); }}
                className="w-8 h-8 rounded bg-card border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors relative"
              >
                <Bell className="w-3.5 h-3.5" />
                {sync.notifications.filter(n => !n.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 text-white font-bold text-[8px] rounded-full flex items-center justify-center">
                    {sync.notifications.filter(n => !n.read).length}
                  </span>
                )}
              </button>
              
              {isNotificationsOpen && (
                <div className="absolute right-0 top-full mt-1 w-72 bg-card border border-border rounded shadow-lg z-50">
                  <div className="px-3 py-2.5 border-b border-border flex justify-between items-center">
                    <span className="font-semibold text-foreground text-xs">Alerts</span>
                    {sync.notifications.some(n => !n.read) && (
                      <button 
                        onClick={() => {
                          const updated = sync.notifications.map(n => ({ ...n, read: true }));
                          sync.setNotifications(updated);
                          localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
                        }}
                        className="text-[10px] text-muted-foreground hover:text-foreground"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  
                  <div className="max-h-64 overflow-y-auto">
                    {sync.notifications.length === 0 ? (
                      <div className="px-3 py-6 text-center text-muted-foreground text-xs">No alerts</div>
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
                          className={`px-3 py-2.5 cursor-pointer border-b border-border/50 transition-colors ${n.read ? 'hover:bg-accent/50' : 'bg-accent/30 hover:bg-accent/50'}`}
                        >
                          <div className="flex justify-between items-start gap-1">
                            <p className={`text-xs font-medium ${n.read ? 'text-foreground/80' : 'text-foreground'}`}>{n.title}</p>
                            {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 mt-1" />}
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">{n.description}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <button 
              onClick={() => { setIsProfileOpen(!isProfileOpen); setIsNotificationsOpen(false); }} 
              className="w-8 h-8 rounded bg-card border border-border flex items-center justify-center text-xs font-semibold text-foreground overflow-hidden shrink-0"
            >
              {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : getInitials(currentUser.username)}
            </button>
            {isProfileOpen && (
              <div className="absolute right-0 top-full mt-1 w-48 bg-card border border-border rounded shadow-lg z-50">
                <div className="px-3 py-2.5 border-b border-border">
                  <p className="font-semibold text-foreground text-xs truncate">{currentUser.username}</p>
                  <p className="text-[10px] text-muted-foreground capitalize">{currentUser.role}</p>
                </div>

                {/* Status switcher */}
                <div className="px-3 py-2 border-b border-border">
                  <p className="text-[9px] font-semibold uppercase text-muted-foreground mb-1.5">Status</p>
                  <div className="flex bg-accent/30 rounded p-0.5 gap-0.5 w-full">
                    {(['online', 'dnd', 'snooze'] as const).map(s => {
                      const dotColor = s === 'online' ? 'bg-green-500' : s === 'dnd' ? 'bg-red-400' : 'bg-yellow-500';
                      return (
                        <button
                          key={s}
                          onClick={(e) => { e.stopPropagation(); sync.handleUpdateStatus(s); }}
                          className={`flex-1 py-1 flex items-center justify-center gap-1 rounded transition-colors text-[10px] font-medium ${
                            sync.myStatus === s 
                              ? 'bg-card text-foreground' 
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                          <span className="capitalize">{s}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="py-1 px-1">
                  <button onClick={() => { setActiveTab('settings'); setIsProfileOpen(false); }} className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-foreground hover:bg-accent rounded transition-colors">
                    <Settings className="w-3.5 h-3.5" /> Settings
                  </button>
                  <button onClick={handleLogout} className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-red-400 hover:bg-red-500/10 rounded transition-colors">
                    <LogOut className="w-3.5 h-3.5" /> Log Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="p-4 md:p-6 max-w-[1400px] mx-auto w-full min-w-0 flex-1">
          {/* TAB 1: Overview */}
          {activeTab === 'home' && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
              
              {/* Left Column */}
              <div className="lg:col-span-3 space-y-6">
                <div>
                  <h2 className="text-base font-semibold text-foreground">{currentUser.username}</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {currentTime ? currentTime.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}
                  </p>
                </div>

                {/* Stats grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-card border border-border rounded p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">My Reports</p>
                    <p className="text-2xl font-semibold text-foreground mt-1">{myBugs.length}</p>
                  </div>
                  <div className="bg-card border border-border rounded p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Today</p>
                    <p className="text-2xl font-semibold text-foreground mt-1">
                      {myBugs.filter(b => new Date(b.createdAt).toDateString() === new Date().toDateString()).length}
                    </p>
                  </div>
                  <div className="bg-card border border-border rounded p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Pending Test</p>
                    <p className="text-2xl font-semibold text-yellow-500 mt-1">{pendingConfirmCount}</p>
                  </div>
                  <div className="bg-card border border-border rounded p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Active Bugs</p>
                    <p className="text-2xl font-semibold text-foreground mt-1">{activeBugCount}</p>
                  </div>
                </div>

                {/* Severity bars */}
                <div className="bg-card border border-border rounded p-4">
                  <h3 className="text-xs font-semibold text-foreground mb-4">Reports by Severity</h3>
                  <div className="space-y-3">
                    {['Critical', 'High', 'Moderate', 'Low'].map(sev => {
                      const count = sync.bugReports.filter(b => b.severity === sev).length;
                      const max = sync.bugReports.length || 1;
                      const pct = Math.round((count / max) * 100);
                      const color = sev === 'Critical' ? 'bg-red-500' : sev === 'High' ? 'bg-orange-400' : sev === 'Moderate' ? 'bg-zinc-400' : 'bg-zinc-600';
                      return (
                        <div key={sev} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-foreground/80 font-medium">{sev}</span>
                            <span className="text-muted-foreground">{count}</span>
                          </div>
                          <div className="h-1.5 w-full bg-accent rounded-full overflow-hidden">
                            <div className={`h-full ${color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent bugs */}
                <div className="bg-card border border-border rounded p-4">
                  <h3 className="text-xs font-semibold text-foreground mb-3">Recent Activity</h3>
                  <div className="space-y-1.5">
                    {sync.bugReports.slice(0, 5).map(bug => (
                      <button
                        key={bug.id}
                        onClick={() => setActiveTab('tester_center')}
                        className="w-full flex items-center gap-2.5 p-2 rounded hover:bg-accent/50 transition-colors text-left"
                      >
                        <Bug className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">{bug.title}</p>
                          <p className="text-[10px] text-muted-foreground">{bug.status || 'New'} · {bug.severity || 'Moderate'}</p>
                        </div>
                      </button>
                    ))}
                    {sync.bugReports.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No recent activity</p>}
                  </div>
                </div>
              </div>

              {/* Right Column: Studio Presence */}
              <div className="lg:col-span-1">
                <div className="bg-card border border-border rounded-md p-5 flex flex-col gap-4 w-full transition-all duration-300 lg:sticky lg:top-24">
                  <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                    <span className="text-[10px] font-semibold uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-green-500" /> Studio Presence
                    </span>
                    <span className="text-[9px] font-semibold bg-green-500/10 text-green-500 px-2 py-0.5 rounded">
                      {Object.values(sync.userStatuses).filter(s => ['online', 'dnd', 'snooze'].includes(s as string)).length} Online
                    </span>
                  </div>
                  
                  <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto pr-1">
                    {sync.users.length === 0 ? (
                      <span className="text-xs text-muted-foreground italic py-4 text-center">No members online.</span>
                    ) : (
                      sync.users.map(u => {
                        const isMe = u.id === currentUser.id;
                        const status = isMe ? sync.myStatus : (sync.userStatuses[u.id] || 'offline');
                        const statusColor = 
                          status === 'online' ? 'bg-green-500' : 
                          status === 'dnd' ? 'bg-red-400' : 
                          status === 'snooze' ? 'bg-yellow-500' : 
                          'bg-zinc-500/40';
                          
                        return (
                          <div key={u.id} className="flex items-center justify-between bg-background border border-border/50 rounded p-2 transition-all select-none">
                            <div className="flex items-center gap-2 truncate">
                              <div className="relative shrink-0">
                                <div className="w-7 h-7 rounded bg-accent flex items-center justify-center text-[10px] font-medium overflow-hidden border border-border/50">
                                  {(u.avatarUrl || u.avatarurl) ? <img src={u.avatarUrl || u.avatarurl} alt="" className="w-full h-full object-cover" /> : getInitials(u.username)}
                                </div>
                                <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border border-background ${statusColor}`} />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-[11px] text-foreground truncate max-w-[100px]">{u.username}</p>
                                <p className="text-[9px] text-muted-foreground truncate capitalize">{u.role}</p>
                              </div>
                            </div>
                            <span className={`text-[8px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                              status === 'online' ? 'bg-green-500/10 text-green-500' :
                              status === 'dnd' ? 'bg-red-400/10 text-red-400' :
                              status === 'snooze' ? 'bg-yellow-500/10 text-yellow-500' :
                              'bg-zinc-500/10 text-zinc-500'
                            }`}>
                              {status}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Tester Center */}
          {activeTab === 'tester_center' && (
            <BugTicketQueue 
              currentUser={currentUser}
              users={sync.users}
              bugReports={sync.bugReports}
              setBugReports={sync.setBugReports}
              updateBugReport={updateBugReport}
              createBugReport={createBugReport}
              deleteBugReport={deleteBugReport}
              handleAttachReportFile={handleAttachReportFile}
              onNavigateToTab={(tab) => setActiveTab(tab as any)}
              uploadFileToStorage={uploadFileToStorage}
            />
          )}

          {/* TAB 3: Chat */}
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

          {/* TAB 4: Settings */}
          {activeTab === 'settings' && (
            <div className="bg-card border border-border p-5 rounded max-w-lg space-y-5 mx-auto">
              <h3 className="font-semibold text-sm text-foreground border-b border-border pb-2.5">Profile Settings</h3>
              
              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  <div className="w-16 h-16 rounded bg-muted border border-border flex items-center justify-center text-lg font-bold text-foreground overflow-hidden">
                    {(avatarFile ? URL.createObjectURL(avatarFile) : currentUser.avatarUrl) ? (
                      <img src={avatarFile ? URL.createObjectURL(avatarFile) : currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                    ) : getInitials(currentUser.username)}
                  </div>
                  <button onClick={handleChangeAvatar} className="absolute -bottom-1 -right-1 bg-foreground text-background p-1 rounded hover:bg-foreground/90">
                    <Camera className="w-3 h-3" />
                  </button>
                </div>
                <div>
                  <p className="font-medium text-sm text-foreground">{currentUser.username}</p>
                  <p className="text-[10px] text-muted-foreground capitalize">{currentUser.role}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Name</label>
                  <input 
                    type="text" 
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-background border border-border rounded p-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Password</label>
                  <input 
                    type="password" 
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-background border border-border rounded p-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/35"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button 
                  onClick={handleSaveProfile}
                  className="bg-foreground text-background font-medium text-xs px-4 py-2 rounded hover:bg-foreground/90 transition-colors"
                >
                  Save Changes
                </button>
              </div>

              <div className="bg-background p-3 rounded border border-border flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-xs text-foreground">Theme</h4>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Toggle color mode</p>
                </div>
                <ThemeToggle />
              </div>
            </div>
          )}
        </main>
      </div>
      {showTutorial && (
        <OnboardingTutorial role="Tester" onClose={() => setShowTutorial(false)} />
      )}
    </div>
  );
}
