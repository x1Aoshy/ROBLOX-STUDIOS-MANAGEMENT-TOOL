"use client"

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { 
  ListTodo, Clock, CheckCircle, Send, 
  Video, FileText, Download, UploadCloud, MessageSquare, 
  ChevronDown, ChevronUp, Search, Play, AlertTriangle, User, Settings, 
  MessageCircle, Hash, ImagePlus, Camera, Trash2, Smile, Bug, Lightbulb,
  Home, Activity, Inbox, ThumbsUp, ThumbsDown, MessageSquareDashed, Plus,
  ArrowLeft, ShieldAlert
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
import { roleHome, syncRoleMetadata, resolveProfile } from "@/lib/supabase/sync-role";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AppSidebar } from "@/components/AppSidebar";
import { AppVersionFooter } from "@/components/AppVersionFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sparkline, MiniBarChart, DonutChart } from "@/components/ui/charts";

// central hook & custom components
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { ChatSystem } from "@/components/features/ChatSystem";
import { TicketQueue } from "@/components/features/TicketQueue";
import { BugTicketQueue } from "@/components/features/BugTicketQueue";
import { InteractiveTutorial } from "@/components/features/InteractiveTutorial";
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
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  
  const [showRecentActivity, setShowRecentActivity] = useState(false);
  const [showWorkflowMetric, setShowWorkflowMetric] = useState(false);
  const [presenceFilter, setPresenceFilter] = useState<'devs' | 'testers'>('devs');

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
      
      // Staged lookup that survives duplicate rows (the old .or().maybeSingle()
      // errored out on duplicates and the guard below signed the user out)
      let profile = await resolveProfile(supabase, user);

      if (!profile) {
        const legacyRole = user.user_metadata?.role;
        if (legacyRole === 'Admin' || legacyRole === 'Tester') {
          // Metadata authorizes another area: go straight to its home instead
          // of bouncing through '/' (the middleware would ping-pong the user)
          router.push(roleHome(legacyRole));
          return;
        }
        // Metadata (or absence of it) points at the developer area but the row
        // is unreachable: build a minimal session profile instead of killing
        // the session
        console.warn('Developer profile row unreachable; falling back to auth metadata');
        profile = {
          id: user.user_metadata?.custom_id ?? user.id,
          auth_id: user.id,
          username: user.user_metadata?.username || 'Developer',
          role: legacyRole || 'Developer',
          avatarUrl: user.user_metadata?.avatar_url || null,
        };
      }

      // The profile row is the source of truth. Align auth metadata (used by
      // proxy.ts) BEFORE any redirect so both guards agree on the role.
      await syncRoleMetadata(supabase, user, profile);

      if (profile.role === 'Admin' || profile.role === 'Tester') {
        // Redirect straight to the correct role home; '/' would let the
        // middleware bounce the user back here on stale metadata
        router.push(roleHome(profile.role));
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

  const newBugCount = sync.bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened'].includes(b.status)).length;
  const pendingBugCount = sync.bugReports.filter(b => b.type !== 'Feedback' && b.status === 'Fixed Pending to test').length;
  const bugReportsCount = newBugCount + pendingBugCount;
  const bugBadgeVariant = newBugCount > 0 && pendingBugCount > 0 ? 'split' as const
    : pendingBugCount > 0 ? 'amber' as const
    : newBugCount > 0 ? 'red' as const
    : null;

  // Overview chart data
  const myTaskDonut = [
    { status: 'Todo', className: 'stroke-foreground/30', dotClassName: 'bg-foreground/30' },
    { status: 'In Progress', className: 'stroke-yellow-500', dotClassName: 'bg-yellow-500' },
    { status: 'In Review', className: 'stroke-blue-400', dotClassName: 'bg-blue-400' },
    { status: 'Needs Revision', className: 'stroke-red-400', dotClassName: 'bg-red-400' },
    { status: 'Completed', className: 'stroke-green-500', dotClassName: 'bg-green-500' },
  ].map(seg => ({ ...seg, value: myTasks.filter(t => t.status === seg.status).length }));

  const bugSparkline = Array.from({ length: 14 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (13 - i));
    const key = day.toDateString();
    return sync.bugReports.filter(b => b.createdAt && new Date(b.createdAt).toDateString() === key).length;
  });
  const bugSparklineTotal = bugSparkline.reduce((a, b) => a + b, 0);

  const bugsOnly = sync.bugReports.filter(b => b.type !== 'Feedback');
  const bugStatusBars = [
    { label: 'New', value: bugsOnly.filter(b => b.status === 'New').length, barClassName: 'bg-foreground/60' },
    { label: 'Reopened', value: bugsOnly.filter(b => b.status === 'Reopened').length, barClassName: 'bg-red-400' },
    { label: 'In Progress', value: bugsOnly.filter(b => b.status === 'In Progress').length, barClassName: 'bg-blue-400' },
    { label: 'Pending Test', value: bugsOnly.filter(b => b.status === 'Fixed Pending to test').length, barClassName: 'bg-yellow-500' },
    { label: 'Resolved', value: bugsOnly.filter(b => ['Verified Fixed', 'Fixed'].includes(b.status)).length, barClassName: 'bg-green-500' },
  ];

  const markNotificationRead = (id: string | number) => {
    const updated = sync.notifications.map(n => n.id === id ? { ...n, read: true } : n);
    sync.setNotifications(updated);
    localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
  };
  const markAllNotificationsRead = () => {
    const updated = sync.notifications.map(n => ({ ...n, read: true }));
    sync.setNotifications(updated);
    localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
    toast.success("All notifications read");
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground font-sans selection:bg-accent relative w-full">
      <BackupPasswordPrompt currentUser={currentUser} onPasswordSet={(p) => setCurrentUser({ ...currentUser, password: p })} />

      {/* Static icon rail navigation */}
      <AppSidebar
        tabs={[
          { id: 'home', icon: Home, label: 'Overview' },
          { id: 'tasks', icon: ListTodo, label: 'Task Management', badge: activeTasksCount },
          { id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: bugReportsCount, badgeVariant: bugBadgeVariant },
          { id: 'chat', icon: MessageCircle, label: 'Team Chat' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLogout={handleLogout}
        onOpenSettings={() => setActiveTab('settings')}
        settingsActive={activeTab === 'settings'}
        avatarUrl={currentUser.avatarUrl}
        username={currentUser.username}
        role={currentUser.role}
        myStatus={sync.myStatus}
        onUpdateStatus={sync.handleUpdateStatus}
        notifications={sync.notifications}
        onMarkAllNotificationsRead={markAllNotificationsRead}
        onNotificationClick={markNotificationRead}
        onStartTutorial={() => setShowTutorial(true)}
      />

      {/* Main Container */}
      <div className="flex-1 ml-14 flex flex-col min-w-0">
        <header className="h-12 flex items-center justify-between px-4 md:px-6 border-b border-border bg-background sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold tracking-tight text-foreground">
              {activeTab === 'home' ? 'Overview' : 
               activeTab === 'chat' ? 'Chat' : 
               activeTab === 'tester_center' ? 'Bug Reports' : 
               activeTab === 'tasks' ? 'Tasks' : 
               activeTab === 'settings' ? 'Settings' : 'Workspace'}
            </h1>
          </div>
          
          </header>

        <main className="p-4 md:p-6 max-w-[1600px] mx-auto w-full min-w-0 flex-1">
          <div
            key={activeTab}
            className="w-full"
          >
            {/* TAB 1: Overview (Home) */}
            {activeTab === 'home' && (
              <div className="relative">
                <div aria-hidden className="surface-grid" />
                <div className="relative max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
                
                {/* Left Column Bento Grid */}
                <div className="lg:col-span-3 space-y-8">
                  <div>
                    <h2 className="text-base font-semibold text-foreground">{currentUser.username}</h2>
                    <p className="text-xs text-muted-foreground">
                      Today is {currentTime ? currentTime.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '...'} • {currentTime ? currentTime.toLocaleTimeString() : '...'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Card 1: My Activity */}
                    <div className="bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 flex flex-col justify-between hover:bg-accent/30 transition-colors">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">My Tester Contributions</h3>
                          <p className="text-[11px] text-muted-foreground">{showRecentActivity ? 'This Month' : 'Today'}</p>
                        </div>
                        <div className="flex bg-accent/50 border border-border rounded p-0.5 gap-0.5 shrink-0 self-center">
                          {[
                            { val: false, label: "Today" },
                            { val: true, label: "Month" }
                          ].map(tab => (
                            <button
                              key={String(tab.val)}
                              onClick={() => setShowRecentActivity(tab.val)}
                              className={`px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider rounded transition-all duration-300 ${
                                showRecentActivity === tab.val 
                                  ? 'bg-card border border-border text-foreground' 
                                  : 'text-muted-foreground opacity-65 hover:opacity-100'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      
                      <div className="flex-1 flex flex-col justify-end relative overflow-hidden">
                        <div
                          key={showRecentActivity ? "month" : "today"}
                          className="w-full"
                        >
                          <p className="text-[10px] font-semibold text-muted-foreground mb-1 uppercase tracking-wide">Tasks Completed</p>
                          <p className="text-2xl font-semibold text-foreground">
                            {showRecentActivity 
                              ? myTasks.filter(t => t.status === 'Completed' && new Date(t.createdAt).getMonth() === new Date().getMonth()).length 
                              : myTasks.filter(t => t.status === 'Completed' && new Date(t.createdAt).toDateString() === new Date().toDateString()).length}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Card 2: Workspace Tasks */}
                    <div className="bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 flex flex-col justify-between hover:bg-accent/30 transition-colors">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">Active Workspace</h3>
                          <p className="text-[11px] text-muted-foreground">{showWorkflowMetric ? 'Assigned tasks' : 'Aggregated tasks'}</p>
                        </div>
                        <div className="flex bg-accent/50 border border-border rounded p-0.5 gap-0.5 shrink-0 self-center">
                          {[
                            { val: false, label: "Total" },
                            { val: true, label: "Active" }
                          ].map(tab => (
                            <button
                              key={String(tab.val)}
                              onClick={() => setShowWorkflowMetric(tab.val)}
                              className={`px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider rounded transition-all duration-300 ${
                                showWorkflowMetric === tab.val 
                                  ? 'bg-card border border-border text-foreground' 
                                  : 'text-muted-foreground opacity-65 hover:opacity-100'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      
                      <div className="flex-1 flex flex-col justify-end relative overflow-hidden">
                        <div
                          key={showWorkflowMetric ? "active" : "total"}
                          className="w-full"
                        >
                          {showWorkflowMetric ? (
                            <div className="space-y-2 mt-2 max-h-[120px] overflow-y-auto pr-1">
                              {activeTasksList.slice(0, 2).map((task, i) => (
                                <div key={i} className="flex items-center gap-2 p-2 rounded bg-background border border-border hover:bg-accent/50 transition-colors cursor-pointer" onClick={() => { setActiveTab('tasks'); }}>
                                  <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-[11px] font-semibold text-foreground truncate">{task.title}</p>
                                    <p className="text-[9px] text-muted-foreground truncate">{task.status} • {task.priority}</p>
                                  </div>
                                </div>
                              ))}
                              {activeTasksList.length === 0 && <p className="text-[10px] text-muted-foreground italic">No active tasks assigned.</p>}
                            </div>
                          ) : (
                            <div>
                              <p className="text-[10px] font-semibold text-muted-foreground mb-1 uppercase tracking-wide">Total Assigned</p>
                              <p className="text-2xl font-semibold text-foreground">{myTasks.length}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Overview charts */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* My tasks by status */}
                    <div className="bg-card border border-border/60 rounded-lg p-4">
                      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">My Tasks by Status</h3>
                      <div className="mt-4 flex items-center gap-4">
                        <DonutChart
                          segments={myTaskDonut}
                          centerLabel={String(myTasks.length)}
                          centerSub="tasks"
                        />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          {myTaskDonut.map(seg => (
                            <div key={seg.status} className="flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dotClassName}`} />
                              <span className="text-[10px] uppercase tracking-wide text-muted-foreground truncate">{seg.status}</span>
                              <span className="ml-auto text-[11px] font-semibold tabular-nums text-foreground">{seg.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Bug activity sparkline */}
                    <div className="bg-card border border-border/60 rounded-lg p-4 flex flex-col">
                      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Bug Activity · 14 Days</h3>
                      <div className="flex-1 flex items-end justify-between gap-4 mt-4">
                        <div>
                          <p className="text-2xl font-semibold tabular-nums text-foreground">{bugSparklineTotal}</p>
                          <p className="text-[10px] uppercase tracking-wide text-muted-foreground mt-0.5">Reports filed</p>
                        </div>
                        <Sparkline data={bugSparkline} width={140} height={44} />
                      </div>
                    </div>

                    {/* Bugs by status */}
                    <div className="bg-card border border-border/60 rounded-lg p-4">
                      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-4">Bugs by Status</h3>
                      <MiniBarChart items={bugStatusBars} />
                    </div>
                  </div>

                  {/* Chart list */}
                  <div className="bg-card border border-border rounded-md p-6">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground mb-5 flex items-center gap-2">
                      <ListTodo className="w-4 h-4 text-muted-foreground" /> Task Distribution
                    </h3>
                    <div className="space-y-4">
                      {['Completed', 'In Review', 'In Progress', 'Needs Revision'].map((status, idx) => {
                        const count = myTasks.filter(t => t.status === status).length;
                        const max = myTasks.length || 1;
                        const percentage = Math.round((count / max) * 100);
                        const colors = ['bg-green-500', 'bg-blue-400', 'bg-yellow-500', 'bg-red-400'];
                        return (
                          <div key={status} className="space-y-1.5">
                            <div className="flex justify-between text-xs font-semibold">
                              <span className="text-foreground/80">{status}</span>
                              <span className="text-muted-foreground">{count} tasks</span>
                            </div>
                            <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                              <div style={{ width: `${percentage}%` }} className={`h-full ${colors[idx]} rounded-full transition-all duration-700`} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right Column Team presence */}
                <div className="lg:col-span-1">
                  <div className="bg-card border border-border rounded-md p-5 flex flex-col gap-4 w-full transition-all duration-300 lg:sticky lg:top-24">
                    <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                      <span className="text-[10px] font-semibold uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-green-500" /> Studio Presence
                      </span>
                      <span className="text-[9px] font-semibold bg-green-500/10 text-green-500 px-2 py-0.5 rounded">
                        {Object.values(sync.userStatuses).filter(s => ['online', 'dnd', 'snooze'].includes(s)).length} Online
                      </span>
                    </div>
                    
                    <div className="flex bg-background border border-border rounded p-0.5 w-full">
                      <button
                        type="button"
                        onClick={() => setPresenceFilter('devs')}
                        className={`flex-1 py-1 rounded text-[9px] font-semibold uppercase tracking-wider transition-all ${
                          presenceFilter === 'devs' ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground/85'
                        }`}
                      >
                        Devs / Admins
                      </button>
                      <button
                        type="button"
                        onClick={() => setPresenceFilter('testers')}
                        className={`flex-1 py-1 rounded text-[9px] font-semibold uppercase tracking-wider transition-all ${
                          presenceFilter === 'testers' ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground/85'
                        }`}
                      >
                        Testers
                      </button>
                    </div>
                    
                    <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto pr-1">
                      {(() => {
                        const filteredList = sync.users.filter(u => {
                          const isRoleTester = u.role.toLowerCase().includes('tester') || u.role.toLowerCase().includes('test');
                          return presenceFilter === 'devs' ? !isRoleTester : isRoleTester;
                        });
                        
                        if (filteredList.length === 0) {
                          return <span className="text-xs text-muted-foreground italic py-4 text-center">No other members online.</span>;
                        }
                        
                        return filteredList.map(u => {
                          const isMe = u.id === currentUser.id;
                          const status = isMe ? sync.myStatus : (sync.userStatuses[u.id] || (u.auth_id ? sync.userStatuses[u.auth_id] : undefined) || 'offline');
                          const statusColor = 
                            status === 'online' ? 'bg-green-500' : 
                            status === 'dnd' ? 'bg-red-400' : 
                            status === 'snooze' ? 'bg-yellow-500' : 
                            'bg-zinc-500/40';
                            
                          return (
                            <div key={u.id} className="flex items-center justify-between bg-background border border-border/50 rounded p-2 hover:bg-accent/50 transition-all select-none">
                              <div className="flex items-center gap-2 truncate">
                                <div className="relative shrink-0">
                                  <div className="w-7 h-7 rounded bg-accent flex items-center justify-center text-[10px] font-semibold overflow-hidden border border-border/50">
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
                        });
                      })()}
                    </div>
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
              <div className="bg-card border border-border p-6 rounded-md max-w-xl space-y-6 select-none">
                <h3 className="font-semibold text-sm text-foreground flex items-center gap-2 border-b border-border pb-3">
                  <Settings className="w-4 h-4" />
                  <span>My Studio Account Profile</span>
                </h3>
                
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative shrink-0 select-none">
                    <div className="w-20 h-20 rounded bg-accent border border-border flex items-center justify-center text-lg font-semibold overflow-hidden">
                      {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : getInitials(currentUser.username)}
                    </div>
                    <button onClick={handleChangeAvatar} className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground p-1.5 rounded hover:opacity-90 border border-background">
                      <Camera className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  
                  <div className="space-y-1 text-center sm:text-left">
                    <h4 className="font-semibold text-base text-foreground">{currentUser.username}</h4>
                    <p className="text-xs text-muted-foreground capitalize">Role: {currentUser.role} • ZeroDown Hub Member</p>
                    {currentUser.adminNotes && (
                      <p className="text-[10px] text-muted-foreground italic mt-1">"{currentUser.adminNotes}"</p>
                    )}
                  </div>
                </div>

                <div className="space-y-4 pt-2 border-t border-border/40">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-name" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Workspace Username</Label>
                    <Input 
                      id="set-name"
                      type="text" 
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="bg-background border-border text-foreground text-xs h-10 rounded-md"
                    />
                  </div>
                  
                  <div className="space-y-1.5">
                    <Label htmlFor="set-pass" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Change Password</Label>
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
                    className="bg-primary text-primary-foreground hover:bg-primary/95 transition-all duration-200 h-10 px-5 text-xs font-semibold rounded"
                  >
                    Save Account Profile
                  </Button>
                </div>

                <div className="flex items-center justify-between bg-background border border-border rounded-md p-3">
                  <div>
                    <h4 className="font-medium text-xs text-foreground">Theme</h4>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Toggle color mode</p>
                  </div>
                  <ThemeToggle />
                </div>
              </div>
            )}
          </div>
        </main>
        <AppVersionFooter />
      </div>
      {showTutorial && (
        <InteractiveTutorial
          role="Developer"
          onClose={() => setShowTutorial(false)}
          onNavigateToTab={(t) => setActiveTab(t as any)}
        />
      )}
    </div>
  );
}
