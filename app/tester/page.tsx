"use client"

export const dynamic = 'force-dynamic';

import React, { useState, useEffect } from 'react';
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Settings, MessageSquare, Bug,
  User, Camera, ShieldAlert,
  Home, Activity, ArrowRight
} from 'lucide-react';

import {
  updateUserDB,
  uploadFileToStorage,
  updateBugReport,
  createBugReport,
  deleteBugReport
} from "@/lib/db";
import { parseComments } from "@/lib/comments";
import { createClient } from "@/lib/supabase/client";
import { roleHome, syncRoleMetadata, resolveProfile } from "@/lib/supabase/sync-role";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AppSidebar } from "@/components/AppSidebar";
import { AppVersionFooter } from "@/components/AppVersionFooter";
import { Sparkline, DonutChart } from "@/components/ui/charts";

// central hook & custom components
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { ChatSystem } from "@/components/features/ChatSystem";
import { BugTicketQueue } from "@/components/features/BugTicketQueue";
import { InteractiveTutorial } from "@/components/features/InteractiveTutorial";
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
  const [currentTime, setCurrentTime] = useState<Date | null>(null);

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
      
      // Staged lookup that survives duplicate rows (the old .or().maybeSingle()
      // errored out on duplicates and the guard below signed the user out)
      let profile = await resolveProfile(supabase, user);

      if (!profile) {
        const legacyRole = user.user_metadata?.role;
        if (!legacyRole) {
          // No profile row and no metadata role: nothing authorizes this session
          await supabase.auth.signOut({ scope: 'local' });
          router.push('/');
          return;
        }
        if (legacyRole !== 'Tester') {
          // Metadata authorizes another area: go straight to its home instead
          // of bouncing through '/' (the middleware would ping-pong the user)
          router.push(roleHome(legacyRole));
          return;
        }
        // Metadata authorizes this area but the row is unreachable: build a
        // minimal session profile instead of killing the session
        console.warn('Tester profile row unreachable; falling back to auth metadata');
        profile = {
          id: user.user_metadata?.custom_id ?? user.id,
          auth_id: user.id,
          username: user.user_metadata?.username || 'Tester',
          role: 'Tester',
          avatarUrl: user.user_metadata?.avatar_url || null,
        };
      }

      // The profile row is the source of truth. Align auth metadata (used by
      // proxy.ts) BEFORE any redirect so both guards agree on the role.
      await syncRoleMetadata(supabase, user, profile);

      if (profile.role !== 'Tester') {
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
  const newBugCount = sync.bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened'].includes(b.status)).length;
  const activeBugCount = sync.bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'In Progress', 'Fixed Pending to test'].includes(b.status)).length;
  const bugBadgeVariant = newBugCount > 0 && pendingConfirmCount > 0 ? 'split' as const
    : pendingConfirmCount > 0 ? 'amber' as const
    : newBugCount > 0 ? 'red' as const
    : null;

  // Overview synthesis data
  const bugsOnly = sync.bugReports.filter(b => b.type !== 'Feedback');

  const verifiedThisWeek = bugsOnly.filter(b => {
    if (b.status !== 'Verified Fixed') return false;
    const dates = parseComments(b.adminComment)
      .map(c => new Date(c.date).getTime())
      .filter(t => Number.isFinite(t));
    const lastActivity = dates.length ? Math.max(...dates) : new Date(b.createdAt).getTime();
    return Number.isFinite(lastActivity) && Date.now() - lastActivity < 7 * 24 * 60 * 60 * 1000;
  }).length;

  const bugStatusDonut = [
    { label: 'Open', className: 'stroke-red-400', dotClassName: 'bg-red-400', value: bugsOnly.filter(b => ['New', 'Reopened'].includes(b.status)).length },
    { label: 'In Progress', className: 'stroke-blue-400', dotClassName: 'bg-blue-400', value: bugsOnly.filter(b => b.status === 'In Progress').length },
    { label: 'Pending Test', className: 'stroke-yellow-500', dotClassName: 'bg-yellow-500', value: bugsOnly.filter(b => b.status === 'Fixed Pending to test').length },
    { label: 'Verified', className: 'stroke-green-500', dotClassName: 'bg-green-500', value: bugsOnly.filter(b => ['Verified Fixed', 'Fixed'].includes(b.status)).length },
    { label: 'Rejected', className: 'stroke-foreground/25', dotClassName: 'bg-foreground/25', value: bugsOnly.filter(b => ['Not a Bug', 'Rejected'].includes(b.status)).length },
  ];

  const reportsSparkline = Array.from({ length: 14 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (13 - i));
    const key = day.toDateString();
    return sync.bugReports.filter(b => b.createdAt && new Date(b.createdAt).toDateString() === key).length;
  });
  const reportsSparklineTotal = reportsSparkline.reduce((a, b) => a + b, 0);

  const latestReports = [...sync.bugReports]
    .sort((a, b) => {
      const aHot = ['New', 'Reopened'].includes(a.status) ? 1 : 0;
      const bHot = ['New', 'Reopened'].includes(b.status) ? 1 : 0;
      if (aHot !== bHot) return bHot - aHot;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    })
    .slice(0, 5);

  const markNotificationRead = (id: string | number) => {
    const updated = sync.notifications.map(n => n.id === id ? { ...n, read: true } : n);
    sync.setNotifications(updated);
    localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
  };
  const markAllNotificationsRead = () => {
    const updated = sync.notifications.map(n => ({ ...n, read: true }));
    sync.setNotifications(updated);
    localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
  };

  // Nav items
  const navItems = [
    { id: 'home', icon: Home, label: 'Overview' },
    { id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: activeBugCount, badgeVariant: bugBadgeVariant },
    { id: 'chat', icon: MessageSquare, label: 'Chat' },
  ];

  return (
    <div className="min-h-screen flex bg-background text-foreground font-sans relative w-full">
      <BackupPasswordPrompt currentUser={currentUser} onPasswordSet={(p) => setCurrentUser({ ...currentUser, password: p })} />

      {/* Static icon rail navigation */}
      <AppSidebar
        tabs={navItems}
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab as any)}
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
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-foreground">
              {activeTab === 'home' ? 'Overview' : 
               activeTab === 'chat' ? 'Chat' : 
               activeTab === 'tester_center' ? 'Tester Center' : 
               activeTab === 'settings' ? 'Settings' : ''}
            </h1>
          </div>
          
          </header>

        <main className="p-4 md:p-6 max-w-[1400px] mx-auto w-full min-w-0 flex-1">
          {/* TAB 1: Overview */}
          {activeTab === 'home' && (
            <div className="relative">
              <div aria-hidden className="surface-grid" />
              <div className="relative grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">

              {/* Left Column */}
              <div className="lg:col-span-3 space-y-8">
                <div>
                  <h2 className="text-base font-semibold text-foreground">{currentUser.username}</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {currentTime ? currentTime.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}
                  </p>
                </div>

                {/* Stats grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-card border border-border/60 rounded-lg p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Active Bugs</p>
                    <p className="text-2xl font-semibold tabular-nums text-foreground mt-1">{activeBugCount}</p>
                  </div>
                  <div className="bg-card border border-border/60 rounded-lg p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Pending Verification</p>
                    <p className="text-2xl font-semibold tabular-nums text-yellow-500 mt-1">{pendingConfirmCount}</p>
                  </div>
                  <div className="bg-card border border-border/60 rounded-lg p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">My Submissions</p>
                    <p className="text-2xl font-semibold tabular-nums text-foreground mt-1">{myBugs.length}</p>
                  </div>
                  <div className="bg-card border border-border/60 rounded-lg p-4 hover:bg-accent/30 transition-colors">
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Verified This Week</p>
                    <p className="text-2xl font-semibold tabular-nums text-green-500 mt-1">{verifiedThisWeek}</p>
                  </div>
                </div>

                {/* Synthesis charts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Status distribution */}
                  <div className="bg-card border border-border/60 rounded-lg p-4">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status Distribution</h3>
                    <div className="mt-4 flex items-center gap-5">
                      <DonutChart
                        segments={bugStatusDonut}
                        centerLabel={String(bugsOnly.length)}
                        centerSub="bugs"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        {bugStatusDonut.map(seg => (
                          <div key={seg.label} className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dotClassName}`} />
                            <span className="text-[10px] uppercase tracking-wide text-muted-foreground truncate">{seg.label}</span>
                            <span className="ml-auto text-[11px] font-semibold tabular-nums text-foreground">{seg.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Reports per day */}
                  <div className="bg-card border border-border/60 rounded-lg p-4 flex flex-col">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Reports · 14 Days</h3>
                    <div className="flex-1 flex items-end justify-between gap-4 mt-4">
                      <div>
                        <p className="text-2xl font-semibold tabular-nums text-foreground">{reportsSparklineTotal}</p>
                        <p className="text-[10px] uppercase tracking-wide text-muted-foreground mt-0.5">Reports filed</p>
                      </div>
                      <Sparkline data={reportsSparkline} width={160} height={48} />
                    </div>
                  </div>
                </div>

                {/* Latest reports (compact) */}
                <div className="bg-card border border-border/60 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Latest Reports</h3>
                    <button
                      onClick={() => setActiveTab('tester_center')}
                      className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors"
                    >
                      View all in Tester Center <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {latestReports.map(bug => (
                      <button
                        key={bug.id}
                        onClick={() => setActiveTab('tester_center')}
                        className="w-full flex items-center gap-2.5 p-2 rounded hover:bg-accent/50 transition-colors text-left"
                      >
                        <Bug className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">{bug.title}</p>
                          <p className="text-[10px] text-muted-foreground">
                            <span className={['New', 'Reopened'].includes(bug.status) ? 'text-red-400 font-semibold' : ''}>{bug.status || 'New'}</span>
                            {' · '}{bug.severity || 'Moderate'}
                          </p>
                        </div>
                      </button>
                    ))}
                    {latestReports.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No reports yet</p>}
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
        <AppVersionFooter />
      </div>
      {showTutorial && (
        <InteractiveTutorial
          role="Tester"
          onClose={() => setShowTutorial(false)}
          onNavigateToTab={(t) => setActiveTab(t as any)}
        />
      )}
    </div>
  );
}
