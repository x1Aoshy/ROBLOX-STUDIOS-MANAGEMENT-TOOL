"use client"

export const dynamic = 'force-dynamic';

import React, { useState, useEffect } from 'react';
import { useRouter } from "next/navigation";
// framer-motion removed
import { toast } from "sonner";
import { 
  Users, CheckCircle, Settings, Camera, ShieldAlert,
  Home, Activity, Gamepad2, MessageCircle, ListTodo, Edit2, Trash2,
  Plus
} from 'lucide-react';

import { 
  updateUserDB, 
  uploadFileToStorage, 
  updateBugReport, 
  createBugReport,
  deleteBugReport,
  updateTaskDB,
  createTaskDB,
  createUserDB,
  deleteUserDB,
  sendMessageDB,
  deleteFilesFromStorage
} from "@/lib/db";
import { createClient } from "@/lib/supabase/client";
import { roleHome, syncRoleMetadata, resolveProfile } from "@/lib/supabase/sync-role";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AppSidebar } from "@/components/AppSidebar";
import { Sparkline, MiniBarChart, DonutChart } from "@/components/ui/charts";
import { AppVersionFooter } from "@/components/AppVersionFooter";

// central hook & custom components
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { ChatSystem } from "@/components/features/ChatSystem";
import { TicketQueue } from "@/components/features/TicketQueue";
import { BugTicketQueue } from "@/components/features/BugTicketQueue";
import { BackupPasswordPrompt } from "@/components/features/BackupPasswordPrompt";
import { RobloxModeration } from "@/components/features/RobloxModeration";

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

export default function AdminDashboard() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [activeTab, setActiveTab] = useState<'home' | 'tasks' | 'team' | 'tester_center' | 'roblox' | 'chat' | 'settings'>('home');
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  
  const [showRecentActivity, setShowRecentActivity] = useState(false);
  const [showWorkflowMetric, setShowWorkflowMetric] = useState(false);
  const [presenceFilter, setPresenceFilter] = useState<'devs' | 'testers'>('devs');


  // Settings States
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  // Team Management CRUD States
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: '' });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserForm, setEditUserForm] = useState({ role: '', password: '' });
  const [teamSearch, setTeamSearch] = useState("");
  const [teamRoleFilter, setTeamRoleFilter] = useState("All");

  // Roblox Moderation States
  const [robloxBroadcastMessage, setRobloxBroadcastMessage] = useState("");
  const [robloxGlobalWeather, setRobloxGlobalWeather] = useState("Clear");
  const [robloxTargetUser, setRobloxTargetUser] = useState("");
  const [robloxModerationReason, setRobloxModerationReason] = useState("");
  const [robloxBanDuration, setRobloxBanDuration] = useState("-1s");
  const [robloxActiveBans, setRobloxActiveBans] = useState<any[]>([]);
  const [isLoadingRobloxBans, setIsLoadingRobloxBans] = useState(false);
  const [isSubmittingRoblox, setIsSubmittingRoblox] = useState(false);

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
        if (!legacyRole) {
          // No profile row and no metadata role: nothing authorizes this session
          await supabase.auth.signOut({ scope: 'local' });
          router.push('/');
          return;
        }
        if (legacyRole !== 'Admin') {
          // Metadata authorizes another area: go straight to its home instead
          // of bouncing through '/' (the middleware would ping-pong the user)
          router.push(roleHome(legacyRole));
          return;
        }
        // Metadata authorizes this area but the row is unreachable: build a
        // minimal session profile instead of killing the session
        console.warn('Admin profile row unreachable; falling back to auth metadata');
        profile = {
          id: user.user_metadata?.custom_id ?? user.id,
          auth_id: user.id,
          username: user.user_metadata?.username || 'Admin',
          role: 'Admin',
          avatarUrl: user.user_metadata?.avatar_url || null,
        };
      }

      // The profile row is the source of truth. Align auth metadata (used by
      // proxy.ts) BEFORE any redirect so both guards agree on the role.
      await syncRoleMetadata(supabase, user, profile);

      if (profile.role !== 'Admin') {
        // Redirect straight to the correct role home; '/' would let the
        // middleware bounce the user back here on stale metadata
        router.push(roleHome(profile.role));
        return;
      }

      setCurrentUser(profile);
      setEditName(profile.username);
      setMounted(true);
    };
    loadUser();

    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, [router]);

  // 2. Load Unified WebSocket State Sync hook
  const sync = useRealtimeSync(currentUser);

  const handleLogout = async () => {
    const toastId = toast.loading("Logging out...");
    const supabase = createClient();
    await supabase.auth.signOut();
    setTimeout(() => {
      toast.success("Logged out successfully", { id: toastId });
      router.push('/');
    }, 600);
  };

  // Fetch Roblox Bans when roblox tab becomes active
  const fetchActiveBans = async () => {
    if (!currentUser) return;
    setIsLoadingRobloxBans(true);
    try {
      const response = await fetch(`/api/roblox/moderation`);
      const res = await response.json();
      if (!response.ok) {
        console.warn("Could not fetch active bans:", res.error);
        return;
      }
      setRobloxActiveBans(res.data || []);
    } catch (err) {
      console.error("Error fetching Roblox bans:", err);
    } finally {
      setIsLoadingRobloxBans(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'roblox' && mounted) {
      fetchActiveBans();
    }
  }, [activeTab, mounted]);

  if (!mounted || !currentUser) return null;

  // 3. Roblox Moderation Actions
  const handleRobloxAction = async (action: 'global_message' | 'kick' | 'ban' | 'unban' | 'global_weather', customTarget?: string) => {
    const targetVal = customTarget || robloxTargetUser;
    
    if (action === 'global_message' && !robloxBroadcastMessage.trim()) {
      return toast.warning("Please enter a message to broadcast.");
    }
    if (action === 'global_weather' && !robloxGlobalWeather) {
      return toast.warning("Please select a weather condition.");
    }
    if ((action === 'kick' || action === 'ban') && !targetVal.trim()) {
      return toast.warning("Please specify a target Username or User ID.");
    }
    if (action === 'ban' && !robloxModerationReason.trim()) {
      return toast.warning("Please provide a reason for the ban.");
    }

    setIsSubmittingRoblox(true);
    const toastId = toast.loading(`Sending request to Roblox...`);
    
    try {
      const response = await fetch('/api/roblox/moderation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action,
          target: action === 'global_message' ? robloxBroadcastMessage : action === 'global_weather' ? robloxGlobalWeather : targetVal,
          reason: robloxModerationReason,
          duration: robloxBanDuration,
          senderName: currentUser.username,
        }),
      });

      const res = await response.json();

      if (!response.ok) {
        toast.error(res.error || "An error occurred with Roblox API", { id: toastId });
        return;
      }

      toast.success(res.message || "Action executed successfully!", { id: toastId });
      
      if (action === 'global_message') {
        setRobloxBroadcastMessage("");
      } else if (action === 'kick' || action === 'ban') {
        setRobloxTargetUser("");
        setRobloxModerationReason("");
      }

      if (action === 'ban' || action === 'unban') {
        fetchActiveBans();
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to communicate with the server", { id: toastId });
    } finally {
      setIsSubmittingRoblox(false);
    }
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

  // 4. Admin CRUD actions for tasks
  const updateSingleTask = async (id: number, updates: any) => {
    sync.setTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    await updateTaskDB(id, updates);
  };

  const handleApprove = async (taskId: number) => { 
    await updateSingleTask(taskId, { status: 'Completed', feedback: '', progressMessage: '' }); 
    toast.success("Task approved."); 
    const task = sync.tasks.find(t => t.id === taskId);
    if (task) {
      await sendMessageDB({ 
        senderId: currentUser.id, 
        senderName: currentUser.username, 
        senderRole: currentUser.role, 
        text: `System Alert: Your task "${task.title}" has been approved by ${currentUser.username}.`, 
        receiverId: task.devId, 
        imageUrl: null 
      });
    } 
    if (task && task.devFiles) {
      const videoFiles = task.devFiles.filter((f: any) => f.type === 'video' && f.url).map((f: any) => f.url);
      if (videoFiles.length > 0) {
        try {
          await deleteFilesFromStorage(videoFiles);
          const newDevFiles = task.devFiles.map((f: any) => f.type === 'video' ? { ...f, url: null, name: f.name + ' (Deleted to save space)' } : f);
          await updateSingleTask(taskId, { devFiles: newDevFiles });
        } catch (e) { 
          console.error("Error deleting video:", e); 
        }
      }
    }
  };

  const handleReject = async (taskId: number, feedbackMsg: string) => { 
    if (!feedbackMsg) return toast.warning("Provide feedback."); 
    await updateSingleTask(taskId, { status: 'Needs Revision', feedback: feedbackMsg, progressMessage: '' }); 
    toast.error("Task returned."); 
    const task = sync.tasks.find(t => t.id === taskId);
    if (task) {
      await sendMessageDB({ 
        senderId: currentUser.id, 
        senderName: currentUser.username, 
        senderRole: currentUser.role, 
        text: `System Alert: Your task "${task.title}" was returned by ${currentUser.username}. Reason: ${feedbackMsg}`, 
        receiverId: task.devId, 
        imageUrl: null 
      });
    }
  };

  const handleCreateTask = async (taskForm: any) => {
    const newTaskObj = { 
      title: taskForm.title, 
      description: taskForm.description, 
      devId: taskForm.devId, 
      priority: taskForm.priority, 
      dueDate: taskForm.dueDate, 
      status: 'Todo', 
      feedback: '', 
      devFiles: [], 
      adminFiles: taskForm.adminFiles, 
      progressMessage: '' 
    };
    const savedTask = await createTaskDB(newTaskObj);
    if (savedTask) {
      sync.setTasks(prev => [savedTask, ...prev]);
      if (taskForm.devId && taskForm.devId !== 'none') {
        await sendMessageDB({ 
          senderId: currentUser.id, 
          senderName: currentUser.username, 
          senderRole: currentUser.role, 
          text: `System Alert: A new task "${taskForm.title}" has been assigned to you by ${currentUser.username}.`, 
          receiverId: taskForm.devId, 
          imageUrl: null 
        });
      }
      toast.success("Task assigned successfully.");
    }
  };

  const handlePingDev = async (taskId: number, pingMsg: string) => {
    if (!pingMsg) return toast.warning("Enter a message.");
    await updateSingleTask(taskId, { progressMessage: pingMsg });
    toast.success("Progress request sent.");
  };

  const handleUploadProgress = (taskId: number, currentDevFiles: any[]) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (file) {
        if (file.size > 300 * 1024 * 1024) return toast.error("File is too large! Maximum size is 300MB.");
        toast.loading("Uploading reference file to Supabase...");
        try {
          const url = await uploadFileToStorage(file, `admin_refs`);
          toast.dismiss();
          if (url) {
            toast.success("Reference file attached successfully!");
            const updatedRefs = [...(currentDevFiles || []), { name: file.name, type: file.type.includes('video') ? 'video' : 'file', url }];
            sync.setTasks(prev => prev.map(t => t.id === taskId ? { ...t, adminFiles: updatedRefs } : t));
            await updateSingleTask(taskId, { adminFiles: updatedRefs });
          } else {
            toast.error("Failed to upload reference file.");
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

  // 5. Intercept Bug Tracker updates for GekkoH's permanent deletion "Not a Bug"
  const handleUpdateBugReport = async (bugId: number, updates: any) => {
    const bug = sync.bugReports.find(b => b.id === bugId);
    const isGekkoH = currentUser.username.toLowerCase() === 'gekkoph' || currentUser.username.toLowerCase() === 'gekkoh';
    
    if (updates.status === 'Not a Bug' && isGekkoH && bug) {
      const reason = prompt("Enter the reason for marking this report as 'Not a Bug' (this will permanently delete all files and records of this bug, and notify the tester):");
      if (reason === null) return;
      
      toast.loading("Permanently deleting report files and records...");
      
      if (bug.files && bug.files.length > 0) {
        const fileUrls = bug.files.filter((f: any) => f.url).map((f: any) => f.url);
        if (fileUrls.length > 0) {
          try {
            await deleteFilesFromStorage(fileUrls);
          } catch (e) {
            console.error("Error deleting bug attachments:", e);
          }
        }
      }
      
      await deleteBugReport(bugId);
      sync.setBugReports(prev => prev.filter(b => b.id !== bugId));
      
      await sendMessageDB({
        senderId: currentUser.id,
        senderName: currentUser.username,
        senderRole: currentUser.role,
        text: `System Alert: Your bug report "${bug.title}" was marked "Not a Bug" by ${currentUser.username} and has been permanently removed. Reason: ${reason}`,
        receiverId: bug.reporterId,
        imageUrl: null
      });
      
      toast.dismiss();
      toast.success("Bug report deleted and tester notified successfully.");
      return;
    }
    
    await updateBugReport(bugId, updates);
  };

  // 6. User Management Accounts CRUD handlers
  const handleCreateUser = async () => {
    if (!newUser.username || !newUser.password || !newUser.role) return toast.warning("All fields required.");
    
    if (newUser.password.trim().length < 6) {
      return toast.error("Password must be at least 6 characters long for security.");
    }
    
    const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
    const isTargetAdmin = newUser.role.toLowerCase() === 'admin' || newUser.role === 'Admin';
    
    if (isTargetAdmin && !isGekkoH) {
      return toast.error("Only GekkoH can create Admin accounts.");
    }
    
    const finalRole = isTargetAdmin ? 'Admin' : newUser.role;
    const newId = `dev_${Date.now()}`;
    const userObj = { 
      id: newId, 
      username: newUser.username, 
      password: newUser.password, 
      role: finalRole, 
      adminNotes: isTargetAdmin ? `Created by ${currentUser.username}` : '' 
    };
    
    toast.loading("Creating user account...");
    const savedUser = await createUserDB(userObj);
    toast.dismiss();
    if (savedUser) { 
      setIsAddingUser(false); 
      setNewUser({ username: '', password: '', role: '' }); 
      toast.success(`${userObj.username} added successfully!`);
      // Fallback: manually update users state in case realtime sync/replication is delayed or off
      sync.setUsers(prev => prev.some(u => u.id === savedUser.id) ? prev : [...prev, savedUser]);
    } else {
      toast.error("Failed to create user account. Username may already exist.");
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete ${name}? All their tasks will be deleted too.`)) return;
    toast.loading("Deleting developer...");
    await deleteUserDB(id);
    toast.dismiss();
    toast.success(`${name} has been removed.`);
    // Fallback: manually update users state in case realtime sync/replication is delayed or off
    sync.setUsers(prev => prev.filter(u => u.id !== id));
  };

  const saveUserEdits = async (id: string) => {
    if (!editUserForm.role) return toast.warning("Role cannot be empty.");
    if (editUserForm.password && editUserForm.password.trim().length < 6) {
      return toast.error("Password must be at least 6 characters long for security.");
    }

    const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
    const isTargetAdmin = editUserForm.role.toLowerCase() === 'admin' || editUserForm.role === 'Admin';

    if (isTargetAdmin && !isGekkoH) {
      return toast.error("Only GekkoH can grant the Admin role.");
    }

    const finalRole = isTargetAdmin ? 'Admin' : editUserForm.role;
    const payload = {
      role: finalRole,
      // Password is only overwritten when the admin explicitly types a new one
      ...(editUserForm.password ? { password: editUserForm.password.trim() } : {}),
      ...(isTargetAdmin ? { adminNotes: `Promoted to Admin by ${currentUser.username}` } : {})
    };
    
    toast.loading("Saving changes...");
    await updateUserDB(id, payload);
    setEditingUserId(null);
    toast.dismiss();
    toast.success("User updated successfully.");
    // Fallback: manually update users state in case realtime sync/replication is delayed or off
    sync.setUsers(prev => prev.map(u => u.id === id ? { ...u, ...payload } : u));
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
    toast.success("Profile updated successfully.");
    setEditPassword("");
    setAvatarFile(null);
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

  const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
  const visibleUsers = sync.users.filter(u => u.id !== currentUser.id && (isGekkoH || u.role !== 'Admin'));
  const newBugCount = sync.bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened'].includes(b.status)).length;
  const pendingBugCount = sync.bugReports.filter(b => b.type !== 'Feedback' && b.status === 'Fixed Pending to test').length;
  const bugReportsCount = newBugCount + pendingBugCount;
  const bugBadgeVariant = newBugCount > 0 && pendingBugCount > 0 ? 'split' as const
    : pendingBugCount > 0 ? 'amber' as const
    : newBugCount > 0 ? 'red' as const
    : null;

  // Overview chart data — all derived from the live sync state
  const trackedBugs = sync.bugReports.filter(b => b.type !== 'Feedback');
  const inProgressBugCount = trackedBugs.filter(b => b.status === 'In Progress').length;
  const closedBugCount = trackedBugs.filter(b => ['Verified Fixed', 'Fixed', 'Not a Bug', 'Rejected'].includes(b.status)).length;
  const bugStatusBreakdown = [
    { label: 'New / Reopened', count: newBugCount, stroke: 'stroke-red-500/70', dot: 'bg-red-500/70' },
    { label: 'In Progress', count: inProgressBugCount, stroke: 'stroke-yellow-500/70', dot: 'bg-yellow-500/70' },
    { label: 'Pending Test', count: pendingBugCount, stroke: 'stroke-amber-500/70', dot: 'bg-amber-500/70' },
    { label: 'Closed', count: closedBugCount, stroke: 'stroke-green-600/60', dot: 'bg-green-600/60' },
  ];
  const activeBugTotal = newBugCount + inProgressBugCount + pendingBugCount;

  const taskBarItems = [
    { label: 'Open', value: sync.tasks.filter(t => ['Todo', 'In Progress', 'Open'].includes(t.status)).length, barClassName: 'bg-foreground/60' },
    { label: 'In Review', value: sync.tasks.filter(t => ['In Review', 'Waiting Approval', 'Waiting on Test'].includes(t.status)).length, barClassName: 'bg-blue-400/70' },
    { label: 'Needs Revision', value: sync.tasks.filter(t => t.status === 'Needs Revision').length, barClassName: 'bg-amber-500/70' },
    { label: 'Done', value: sync.tasks.filter(t => ['Completed', 'Done', 'Solved'].includes(t.status)).length, barClassName: 'bg-green-600/60' },
  ];

  // Bugs created per day over the last 14 days, oldest -> today (empty days stay 0)
  const DAY_MS = 86400000;
  const sparkToday = new Date();
  sparkToday.setHours(0, 0, 0, 0);
  const bugSparkData: number[] = new Array(14).fill(0);
  trackedBugs.forEach(b => {
    if (!b.createdAt) return;
    const created = new Date(b.createdAt);
    if (isNaN(created.getTime())) return;
    created.setHours(0, 0, 0, 0);
    const daysAgo = Math.round((sparkToday.getTime() - created.getTime()) / DAY_MS);
    if (daysAgo >= 0 && daysAgo < 14) bugSparkData[13 - daysAgo] += 1;
  });
  const bugsThisWeek = bugSparkData.slice(7).reduce((a, b) => a + b, 0);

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
          { id: 'tasks', icon: ListTodo, label: 'Task Management' },
          { id: 'team', icon: Users, label: 'Manage Team' },
          { id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: bugReportsCount, badgeVariant: bugBadgeVariant },
          { id: 'roblox', icon: Gamepad2, label: 'Game Moderation' },
          { id: 'chat', icon: MessageCircle, label: 'Team Chat' },
        ]}
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab as any)}
        onLogout={handleLogout}
        onOpenSettings={() => setActiveTab('settings')}
        settingsActive={activeTab === 'settings'}
        avatarUrl={currentUser.avatarUrl}
        username={currentUser.username}
        role="System Administrator"
        myStatus={sync.myStatus}
        onUpdateStatus={sync.handleUpdateStatus}
        notifications={sync.notifications}
        onMarkAllNotificationsRead={markAllNotificationsRead}
        onNotificationClick={markNotificationRead}
      />

      {/* Main Container */}
      <div className="flex-1 ml-14 flex flex-col min-w-0">
        <header className="h-12 flex items-center justify-between px-4 md:px-6 border-b border-border bg-background sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold text-foreground">
              {activeTab === 'home' ? 'Overview' : 
               activeTab === 'chat' ? 'Chat' : 
               activeTab === 'tester_center' ? 'Tester Center' : 
               activeTab === 'team' ? 'Team' : 
               activeTab === 'roblox' ? 'Game Moderation' : 
               activeTab === 'tasks' ? 'Tasks' : 
               activeTab === 'settings' ? 'Settings' : 'Workspace'}
            </h1>
          </div>
          
        </header>

        <main className="p-4 md:p-6 max-w-[1600px] mx-auto w-full min-w-0">
          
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
                      <h2 className="text-lg font-semibold text-foreground mb-1">{currentUser.username}</h2>
                      <p className="text-xs text-muted-foreground">
                        Today is {currentTime ? currentTime.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '...'} • {currentTime ? currentTime.toLocaleTimeString() : '...'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {/* Card 1: System Activity */}
                      <div className="bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 flex flex-col justify-between hover:bg-accent/30 transition-colors">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">System Activity</h3>
                            <p className="text-[11px] text-muted-foreground">{showRecentActivity ? 'Tester Open Reports' : 'Staff Active Tasks'}</p>
                          </div>
                          <div className="flex bg-accent/50 border border-border rounded p-0.5 gap-0.5 shrink-0 self-center">
                            {[
                              { val: false, label: "Tasks" },
                              { val: true, label: "Bugs" }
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
                          
                            <div
                              key={showRecentActivity ? "bugs" : "tasks"}
                             
                             
                             
                             
                              className="w-full"
                            >
                              <p className="text-[10px] font-bold text-muted-foreground mb-1 uppercase tracking-wide">
                                {showRecentActivity ? 'Bugs Requiring Fix' : 'Workspace Tasks'}
                              </p>
                              <p className="text-2xl font-semibold text-foreground">
                                {showRecentActivity 
                                  ? sync.bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'Fixed Pending to test'].includes(b.status)).length 
                                  : sync.tasks.filter(t => ['Todo', 'In Progress', 'Needs Revision'].includes(t.status)).length}
                              </p>
                            </div>
                          
                        </div>
                      </div>

                      {/* Card 2: Registered Members */}
                      <div className="bg-card border border-border rounded-md p-6 flex flex-col justify-between hover:bg-accent/30 transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Staff Accounts</span>
                          <Users className="w-5 h-5 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-muted-foreground mb-1 uppercase tracking-wide">Universe Members</p>
                          <h3 className="text-2xl font-semibold text-foreground">{sync.users.length}</h3>
                        </div>
                      </div>

                      {/* Card 3: Workflow Metrics */}
                      <div className="bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 flex flex-col justify-between hover:bg-accent/30 transition-colors">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">Workflow Metrics</h3>
                            <p className="text-[11px] text-muted-foreground">{showWorkflowMetric ? 'In Tester Evaluation' : 'Total System Tasks'}</p>
                          </div>
                          <div className="flex bg-accent/50 border border-border rounded p-0.5 gap-0.5 shrink-0 self-center">
                            {[
                              { val: false, label: "Total" },
                              { val: true, label: "Tester Review" }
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
                          
                            <div
                              key={showWorkflowMetric ? "review" : "total"}
                             
                             
                             
                             
                              className="w-full"
                            >
                              <p className="text-[10px] font-bold text-muted-foreground mb-1 uppercase tracking-wide">
                                {showWorkflowMetric ? 'Awaiting Approval' : 'Lifetime Assignments'}
                              </p>
                              <p className="text-2xl font-semibold text-foreground">
                                {showWorkflowMetric 
                                  ? sync.tasks.filter(t => t.status === 'In Review').length 
                                  : sync.tasks.length}
                              </p>
                            </div>
                          
                        </div>
                      </div>
                    </div>

                    {/* Analytics Row: live charts derived from sync state */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {/* Bug status distribution donut */}
                      <div className="bg-card border border-border/60 rounded-lg p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-3">Bug Status Distribution</p>
                        <div className="flex items-center gap-4">
                          <DonutChart
                            segments={bugStatusBreakdown.map(s => ({ value: s.count, className: s.stroke }))}
                            centerLabel={String(activeBugTotal)}
                            centerSub="Active"
                          />
                          <div className="flex-1 min-w-0 space-y-1.5">
                            {bugStatusBreakdown.map(s => (
                              <div key={s.label} className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
                                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground truncate">{s.label}</span>
                                </span>
                                <span className="text-[11px] font-semibold tabular-nums text-foreground shrink-0">{s.count}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Tasks by status bars */}
                      <div className="bg-card border border-border/60 rounded-lg p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-3">Tasks by Status</p>
                        <MiniBarChart items={taskBarItems} />
                      </div>

                      {/* Bug intake sparkline */}
                      <div className="bg-card border border-border/60 rounded-lg p-4 flex flex-col">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-3">Bug Reports · Last 14 Days</p>
                        <div className="flex-1 flex items-end justify-between gap-4">
                          <Sparkline data={bugSparkData} width={150} height={44} />
                          <div className="text-right shrink-0">
                            <p className="text-2xl font-semibold tabular-nums text-foreground leading-none">{bugsThisWeek}</p>
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mt-1">This Week</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Graphs Bento */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Project Distribution Chart */}
                      <div className="bg-card border border-border rounded-md p-6">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-5 flex items-center gap-2">
                          <Activity className="w-4 h-4 text-muted-foreground" /> Project Status Distribution
                        </h3>
                        <div className="space-y-4">
                          {['Completed', 'In Review', 'In Progress', 'Todo'].map((status, idx) => {
                            const count = sync.tasks.filter(t => t.status === status).length;
                            const max = sync.tasks.length || 1;
                            const percentage = Math.round((count / max) * 100);
                            const colors = ['bg-green-500', 'bg-blue-400', 'bg-foreground/10', 'bg-zinc-500/40'];
                            return (
                              <div key={status} className="space-y-1.5">
                                <div className="flex justify-between text-xs font-semibold">
                                  <span className="text-foreground/80">{status}</span>
                                  <span className="text-muted-foreground">{count} tasks</span>
                                </div>
                                <div className="h-2 w-full bg-accent rounded-full overflow-hidden">
                                  <div style={{ width: `${percentage}%` }} className={`h-full ${colors[idx]} rounded-full`} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Pending Tester Reviews: bugs fixed by devs awaiting tester verification */}
                      <div className="bg-card border border-border rounded-md p-6">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-foreground mb-5 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2">
                            <ShieldAlert className="w-4 h-4 text-amber-500" /> Pending Tester Reviews
                          </span>
                          {pendingBugCount > 0 && (
                            <span className="text-[10px] font-semibold tabular-nums bg-amber-500/15 text-amber-500 px-2 py-0.5 rounded-full">
                              {pendingBugCount}
                            </span>
                          )}
                        </h3>
                        <div className="space-y-2.5">
                          {sync.bugReports
                            .filter(b => b.type !== 'Feedback' && b.status === 'Fixed Pending to test')
                            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                            .slice(0, 4)
                            .map(bug => (
                              <button
                                key={bug.id}
                                onClick={() => setActiveTab('tester_center')}
                                className="w-full text-left flex items-start gap-3 p-3 rounded-md bg-background/50 border border-border/50 hover:border-border hover:bg-accent/30 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                              >
                                <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                                  bug.severity === 'Critical' ? 'bg-red-500' :
                                  bug.severity === 'High' ? 'bg-orange-400' :
                                  bug.severity === 'Low' ? 'bg-zinc-600' : 'bg-zinc-400'
                                }`} aria-hidden="true" />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-baseline justify-between gap-2">
                                    <p className="text-xs font-semibold text-foreground/90 truncate">{bug.title}</p>
                                    <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
                                      {bug.createdAt ? new Date(bug.createdAt).toLocaleDateString() : ''}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                                    #{bug.id} · {sync.users.find(u => u.id === bug.reporterId)?.username || 'Unknown'}
                                    {bug.severity ? ` · ${bug.severity}` : ''}
                                  </p>
                                </div>
                                <span className="text-[9px] font-semibold uppercase tracking-wide text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded shrink-0 mt-0.5">
                                  Awaiting test
                                </span>
                              </button>
                            ))}
                          {pendingBugCount === 0 && (
                            <div className="flex flex-col items-center py-6 text-center select-none">
                              <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg border border-border/60 bg-background">
                                <CheckCircle className="w-4.5 h-4.5 stroke-[1.4] text-muted-foreground" aria-hidden="true" />
                              </div>
                              <p className="text-xs font-semibold text-foreground">Nothing awaiting verification</p>
                              <p className="text-[11px] text-muted-foreground mt-0.5">Fixes marked by developers will show up here.</p>
                            </div>
                          )}
                          {pendingBugCount > 4 && (
                            <button
                              onClick={() => setActiveTab('tester_center')}
                              className="w-full text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground py-1.5 transition-colors"
                            >
                              View all {pendingBugCount} in Tester Center
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column Studio Presence */}
                  <div className="lg:col-span-1">
                    <div className="bg-card border border-border rounded-md p-5 flex flex-col gap-4 w-full transition-all duration-300 lg:sticky lg:top-24">
                      <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                        <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-green-500" /> Studio Presence
                        </span>
                        <span className="text-[9px] font-bold bg-green-500/10 text-green-500 px-2 py-0.5 rounded-full">
                          {Object.values(sync.userStatuses).filter(s => ['online', 'dnd', 'snooze'].includes(s)).length} Online
                        </span>
                      </div>
                      
                      <div className="flex bg-background border border-border rounded p-0.5 w-full">
                        <button
                          type="button"
                          onClick={() => setPresenceFilter('devs')}
                          className={`flex-1 py-1 rounded text-[9px] font-bold uppercase tracking-wider transition-all ${
                            presenceFilter === 'devs' ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground/85'
                          }`}
                        >
                          Devs / Admins
                        </button>
                        <button
                          type="button"
                          onClick={() => setPresenceFilter('testers')}
                          className={`flex-1 py-1 rounded text-[9px] font-bold uppercase tracking-wider transition-all ${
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
                              status === 'snooze' ? 'bg-foreground/10' : 
                              'bg-zinc-500/40';
                              
                            return (
                              <div key={u.id} className="flex items-center justify-between bg-background border border-border/50 rounded p-2  transition-all select-none">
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
                                <span className={`text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                  status === 'online' ? 'bg-green-500/10 text-green-500' :
                                  status === 'dnd' ? 'bg-red-400/10 text-red-400' :
                                  status === 'snooze' ? 'bg-accent/50 text-muted-foreground' :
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
                  updateSingleTask={updateSingleTask}
                  handleCreateTask={handleCreateTask}
                  onNavigateToTab={(tab) => setActiveTab(tab as any)}
                  bugReports={sync.bugReports}
                  uploadFileToStorage={uploadFileToStorage}
                />
              )}

              {/* TAB 3: Team Manage Team */}
              {activeTab === 'team' && (
                <div className="space-y-6 select-none">
                  <div className="flex justify-between items-center border-b border-border pb-4">
                    <div>
                      <h2 className="text-xl font-bold text-foreground tracking-tight">Team Management</h2>
                      <p className="text-xs text-muted-foreground mt-1">Add, edit, or remove staff accounts from your project.</p>
                    </div>
                    <button 
                      onClick={() => setIsAddingUser(!isAddingUser)} 
                      className="bg-foreground hover:bg-foreground/90 text-black rounded-md px-4 py-2 font-bold text-xs transition-all duration-200 flex items-center gap-1 shadow-md "
                    >
                      {isAddingUser ? 'Cancel' : <><Plus className="w-3.5 h-3.5" /> Add Account</>}
                    </button>
                  </div>

                  
                    {isAddingUser && (
                      <div className="overflow-hidden">
                        <div className="p-5 bg-card border border-border rounded-md space-y-4 mb-6">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Username</label>
                              <input 
                                value={newUser.username} 
                                onChange={e => setNewUser({...newUser, username: e.target.value})} 
                                placeholder="Username" 
                                className="w-full bg-background border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring" 
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Password</label>
                              <input 
                                value={newUser.password} 
                                onChange={e => setNewUser({...newUser, password: e.target.value})} 
                                placeholder="Secure password" 
                                type="password" 
                                className="w-full bg-background border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring" 
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Role / Title (e.g. Scripter, Tester)</label>
                              <input 
                                value={newUser.role} 
                                onChange={e => setNewUser({...newUser, role: e.target.value})} 
                                placeholder="Scripter, Builder, Tester" 
                                className="w-full bg-background border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring" 
                              />
                            </div>
                          </div>
                          <div className="pt-3 border-t border-border/50 flex justify-end">
                            <button onClick={handleCreateUser} className="bg-green-500 hover:bg-green-500/85 text-black font-bold rounded px-5 py-2 text-xs transition-all duration-200 shadow-[#7a9e7e]/15">Create Account</button>
                          </div>
                        </div>
                      </div>
                    )}
                  

                  {/* Search and Role Selectors */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-card/30 p-3.5 border border-border rounded-md">
                    <div className="flex bg-accent/30 p-1 border border-border rounded-md w-full sm:w-auto">
                      {['All', 'Developer', 'Tester'].map(role => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setTeamRoleFilter(role)}
                          className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                            teamRoleFilter === role 
                              ? 'bg-card text-foreground border border-border shadow-sm' 
                              : 'text-muted-foreground hover:text-foreground/80'
                          }`}
                        >
                          {role === 'All' ? 'All Roles' : role + 's'}
                        </button>
                      ))}
                    </div>
                    
                    <div className="relative w-full sm:w-60">
                      <input
                        value={teamSearch}
                        onChange={e => setTeamSearch(e.target.value)}
                        placeholder="Search accounts..."
                        className="w-full bg-card border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    </div>
                  </div>

                  {/* Users Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {(() => {
                      const filtered = visibleUsers.filter(u => {
                        const matchSearch = !teamSearch || u.username.toLowerCase().includes(teamSearch.toLowerCase()) || u.role.toLowerCase().includes(teamSearch.toLowerCase());
                        if (teamRoleFilter === 'Developer' && u.role.toLowerCase().includes('tester')) return false;
                        if (teamRoleFilter === 'Tester' && !u.role.toLowerCase().includes('tester')) return false;
                        return matchSearch;
                      });

                      if (filtered.length === 0) {
                        return <div className="col-span-full text-center py-8 text-muted-foreground text-xs italic">No team members found.</div>;
                      }

                      return filtered.map(user => {
                        const isEditing = editingUserId === user.id;
                        return (
                          <div key={user.id} className="bg-card border border-border rounded-md p-4 flex flex-col justify-between shadow-sm relative">
                            {isEditing ? (
                              <div className="space-y-3">
                                <div className="space-y-1">
                                  <label className="text-[9px] uppercase text-muted-foreground font-bold tracking-wider">Role Title</label>
                                  <input 
                                    value={editUserForm.role}
                                    onChange={e => setEditUserForm({ ...editUserForm, role: e.target.value })}
                                    className="w-full bg-background border border-border rounded text-xs p-1.5 focus:outline-none"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] uppercase text-muted-foreground font-bold tracking-wider">New Password</label>
                                  <input
                                    value={editUserForm.password}
                                    onChange={e => setEditUserForm({ ...editUserForm, password: e.target.value })}
                                    type="password"
                                    placeholder="Leave blank to keep current"
                                    autoComplete="new-password"
                                    className="w-full bg-background border border-border rounded text-xs p-1.5 focus:outline-none placeholder:text-muted-foreground/40"
                                  />
                                </div>
                                <div className="flex gap-1.5 justify-end pt-1">
                                  <button onClick={() => setEditingUserId(null)} className="text-[10px] font-bold text-muted-foreground px-2.5 py-1.5 hover:bg-muted rounded-md transition-all duration-200">Cancel</button>
                                  <button onClick={() => saveUserEdits(user.id)} className="text-[10px] font-bold bg-foreground hover:bg-foreground/90 text-black px-2.5 py-1.5 rounded-md transition-all duration-200 shadow-sm">Save</button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full bg-accent border border-border flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                                    {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(user.username)}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-sm text-foreground truncate">{user.username}</p>
                                    <p className="text-xs text-muted-foreground capitalize truncate">{user.role}</p>
                                  </div>
                                </div>
                                
                                {user.adminNotes && (
                                  <p className="text-[10px] text-muted-foreground italic mt-2 border-t border-border/50 pt-2">"{user.adminNotes}"</p>
                                )}

                                <div className="flex justify-end gap-1.5 mt-4 pt-2 border-t border-border/40">
                                  <button 
                                    onClick={() => {
                                      setEditingUserId(user.id);
                                      setEditUserForm({ role: user.role, password: '' });
                                    }} 
                                    className="p-2 text-muted-foreground hover:text-foreground rounded hover:bg-muted"
                                    title="Edit user profile"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button 
                                    onClick={() => handleDeleteUser(user.id, user.username)} 
                                    className="p-2 text-muted-foreground hover:text-red-400 rounded hover:bg-red-400/10"
                                    title="Delete user"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {/* TAB 4: Tester Bug Reports */}
              {activeTab === 'tester_center' && (
                <BugTicketQueue 
                  currentUser={currentUser}
                  users={sync.users}
                  bugReports={sync.bugReports}
                  setBugReports={sync.setBugReports}
                  updateBugReport={handleUpdateBugReport}
                  deleteBugReport={deleteBugReport}
                  handleAttachReportFile={handleAttachReportFile}
                  onNavigateToTab={(tab) => setActiveTab(tab as any)}
                  uploadFileToStorage={uploadFileToStorage}
                />
              )}

              {/* TAB 5: Game Moderation (Roblox API panel) */}
              {activeTab === 'roblox' && (
                <RobloxModeration
                  robloxTargetUser={robloxTargetUser}
                  setRobloxTargetUser={setRobloxTargetUser}
                  robloxModerationReason={robloxModerationReason}
                  setRobloxModerationReason={setRobloxModerationReason}
                  robloxBanDuration={robloxBanDuration}
                  setRobloxBanDuration={setRobloxBanDuration}
                  robloxBroadcastMessage={robloxBroadcastMessage}
                  setRobloxBroadcastMessage={setRobloxBroadcastMessage}
                  robloxGlobalWeather={robloxGlobalWeather}
                  setRobloxGlobalWeather={setRobloxGlobalWeather}
                  robloxActiveBans={robloxActiveBans}
                  isLoadingRobloxBans={isLoadingRobloxBans}
                  isSubmittingRoblox={isSubmittingRoblox}
                  fetchActiveBans={fetchActiveBans}
                  handleRobloxAction={handleRobloxAction}
                />
              )}

              {/* TAB 6: Team Chat */}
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

              {/* TAB 7: Account Settings */}
              {activeTab === 'settings' && (
                <div className="bg-card border border-border p-6 rounded-md max-w-xl space-y-6 shadow-sm select-none mx-auto">
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-2 border-b border-border pb-3">
                    <Settings className="w-4 h-4 text-muted-foreground" />
                    <span>My Studio Account Profile</span>
                  </h3>
                  
                  <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-border">
                    <div className="w-20 h-20 rounded-full bg-accent border border-border flex items-center justify-center text-xl font-bold text-foreground/80 overflow-hidden shrink-0 relative group">
                      {(avatarFile ? URL.createObjectURL(avatarFile) : currentUser.avatarUrl) ? (
                        <img src={avatarFile ? URL.createObjectURL(avatarFile) : currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                      ) : getInitials(currentUser.username)}
                      <label className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
                        <Camera className="w-6 h-6 text-foreground" />
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          onChange={(e) => e.target.files && e.target.files[0] && setAvatarFile(e.target.files[0])} 
                        />
                      </label>
                    </div>
                    <div className="space-y-1 text-center sm:text-left">
                      <p className="font-bold text-sm text-foreground capitalize">System Administrator Account Profile</p>
                      <p className="text-xs text-muted-foreground">Click the profile photo to upload a new avatar. Maximum file size is 10MB.</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Studio Member Name</label>
                      <input 
                        type="text" 
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full bg-background border border-border rounded p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Update Login Password</label>
                      <input 
                        type="password" 
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-background border border-border rounded p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/35"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button 
                      onClick={handleSaveProfile}
                      className="bg-foreground hover:bg-foreground/90 transition-all duration-200 text-black font-bold text-xs px-5 py-2 rounded shadow-md "
                    >
                      Save Account Changes
                    </button>
                  </div>

                  <div className="bg-accent/10 p-5 rounded border border-border flex items-center justify-between mt-4">
                    <div>
                      <h4 className="font-bold text-xs text-foreground">Aesthetics Selection</h4>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Toggle the desktop interface color theme style mode.</p>
                    </div>
                    <ThemeToggle />
                  </div>
                </div>
              )}
            </div>
          
        </main>
        <AppVersionFooter />
      </div>
    </div>
  );
}
