"use client"

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Users, CheckCircle, XCircle, AlertCircle, ListTodo, ClipboardCheck, LogOut, Plus, Video, FileText, Download, MessageSquare, History, Archive, ChevronDown, ChevronUp, Search, Filter, Bell, User, Settings, Award, MessageCircle, Edit2, Trash2, Send, Hash, ImagePlus, Camera, Smile, Bug, Lightbulb, Home, Activity, Gamepad2, ShieldAlert, Inbox, ThumbsUp, ThumbsDown, MessageSquareDashed,
  Menu, ArrowLeft
} from 'lucide-react';
import { fetchUsers, fetchTasks, updateTaskDB, createTaskDB, createUserDB, deleteUserDB, updateUserDB, fetchMessages, sendMessageDB, deleteMessageDB, fetchBugReports, updateBugReport, deleteBugReport, uploadFileToStorage, deleteFilesFromStorage } from "@/lib/db";
import { supabase } from "@/lib/supabase";
import { ThemeToggle } from "@/components/ThemeToggle";

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

import { parseComments, appendComment } from "@/lib/comments";

const TypingIndicator = () => (
  <span className="text-xs text-muted-foreground italic">typing...</span>
);

export default function AdminPanel() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [activeTab, setActiveTab] = useState('home');
  const [taskSubTab, setTaskSubTab] = useState<'assign' | 'review' | 'history'>('assign');
  const [testerSubTab, setTesterSubTab] = useState<'bugs' | 'feedback'>('bugs');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mobileShowChannels, setMobileShowChannels] = useState(true);
  const [selectedDevId, setSelectedDevId] = useState<string>("none");
  const [searchReview, setSearchReview] = useState("");
  const [devFilterReview, setDevFilterReview] = useState("All");
  
  const [users, setUsers] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [bugReports, setBugReports] = useState<any[]>([]);
  const [expandedBugId, setExpandedBugId] = useState<number | null>(null);
  const [bugComment, setBugComment] = useState("");
  const [searchQueryBugs, setSearchQueryBugs] = useState("");
  const [filterSeverityBugs, setFilterSeverityBugs] = useState("All");
  const [filterStatusBugs, setFilterStatusBugs] = useState("Open");
  const [deleteBugId, setDeleteBugId] = useState<number | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [showRecentActivity, setShowRecentActivity] = useState(false);
  const [showWorkflowMetric, setShowWorkflowMetric] = useState(false);

  useEffect(() => {
    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', devId: 'none', priority: 'Medium', dueDate: '', adminFiles: [] as any[] });
  
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: '' });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserForm, setEditUserForm] = useState({ role: '', password: '' });

  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [expandedActiveTaskId, setExpandedActiveTaskId] = useState<number | null>(null);

  const [searchActive, setSearchActive] = useState("");
  const [statusFilterActive, setStatusFilterActive] = useState("All");
  const [searchHistory, setSearchHistory] = useState("");
  const [devFilterHistory, setDevFilterHistory] = useState("All");
  const [pingMessage, setPingMessage] = useState("Please upload any progress so far (video or .rbxm).");

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [presenceFilter, setPresenceFilter] = useState<'devs' | 'testers'>('devs');
  const [teamSearch, setTeamSearch] = useState("");
  const [teamRoleFilter, setTeamRoleFilter] = useState("All");
  const [userStatuses, setUserStatuses] = useState<{[key:string]: string}>({});
  const [myStatus, setMyStatus] = useState<'online' | 'dnd' | 'snooze'>('online');
  const statusChannelRef = useRef<any>(null);

  // FEEDBACK DESK STATES
  const [feedbackSearch, setFeedbackSearch] = useState("");
  const [feedbackFilter, setFeedbackFilter] = useState("Pending");
  const [rejectFeedbackId, setRejectFeedbackId] = useState<number | null>(null);
  const [rejectFeedbackReason, setRejectFeedbackReason] = useState("");

  // CHAT STATES
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessageText, setNewMessageText] = useState("");
  const [activeChat, setActiveChat] = useState("global");
  const [unreadMessages, setUnreadMessages] = useState<{[key:string]: boolean}>({});
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactionTargetId, setReactionTargetId] = useState<number | null>(null);
  const EMOJIS = ["👍", "🔥", "🚀", "❤️", "😂", "✨", "👀", "🙌", "✅", "🎉", "🤔", "💡", "🎮", "🔨", "💀", "😭", "🤡", "☠️"];
  const [typingUsers, setTypingUsers] = useState<{[key:string]: string}>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<any>(null);
  const broadcastChannelRef = useRef<any>(null);
  const tasksRef = useRef<any[]>([]);
  const usersRef = useRef<any[]>([]);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);
  useEffect(() => { usersRef.current = users; }, [users]);

  const activeChatRef = useRef(activeChat);
  useEffect(() => { activeChatRef.current = activeChat; }, [activeChat]);
  const currentUserRef = useRef(currentUser);
  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);

  useEffect(() => {
    if (activeTab === 'chat') {
      scrollToBottom();
      const t1 = setTimeout(scrollToBottom, 50);
      const t2 = setTimeout(scrollToBottom, 150);
      const t3 = setTimeout(scrollToBottom, 400);
      return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
    }
  }, [activeTab, activeChat]);

  // SETTINGS STATES
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");

  // ROBLOX MODERATION STATES
  const [robloxBroadcastMessage, setRobloxBroadcastMessage] = useState("");
  const [robloxTargetUser, setRobloxTargetUser] = useState("");
  const [robloxModerationReason, setRobloxModerationReason] = useState("");
  const [robloxBanDuration, setRobloxBanDuration] = useState("-1s");
  const [robloxActiveBans, setRobloxActiveBans] = useState<any[]>([]);
  const [isLoadingRobloxBans, setIsLoadingRobloxBans] = useState(false);
  const [isSubmittingRoblox, setIsSubmittingRoblox] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem('currentUser');
    if (!userStr) { router.push('/'); return; }
    const user = JSON.parse(userStr);

    if (user.tokenExpiry && Date.now() > user.tokenExpiry) {
      toast.error("Session expired.");
      localStorage.removeItem('currentUser');
      router.push('/');
      return;
    }
    if (user.role !== 'Admin') { router.push('/'); return; }
    
    setCurrentUser(user);
    setEditName(user.username);
    const savedStatus = localStorage.getItem('myStatus') as any;
    if (savedStatus) setMyStatus(savedStatus);
    
    const loadData = async () => {
      const dbTasks = await fetchTasks();
      const dbMsgs = await fetchMessages();
      const dbUsers = await fetchUsers();
      const dbBugs = await fetchBugReports();
      setTasks(dbTasks);
      setMessages(dbMsgs);
      setUsers(dbUsers);
      setBugReports(dbBugs);
      setMounted(true);
      scrollToBottom();
    };
    loadData();

    const msgChannel = supabase.channel('realtime_admin_msgs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          setMessages(prev => prev.some(m => m.id === payload.new.id) ? prev : [...prev, payload.new]);
          
          const isMyDM = payload.new.senderId !== currentUserRef.current.id && payload.new.receiverId === currentUserRef.current.id;
          
          if (isMyDM && activeChatRef.current !== payload.new.senderId) {
            setUnreadMessages(prev => ({ ...prev, [payload.new.senderId]: true }));
            
            // DND status check for custom notifications
            const savedDnd = localStorage.getItem('myStatus') || 'online';
            if (savedDnd !== 'dnd') {
              toast.custom((t) => (
                <div 
                  onClick={() => { setActiveTab('chat'); switchChat(payload.new.senderId); toast.dismiss(t); }} 
                  className="bg-[#24211e] border border-[#8c8279]/30 text-foreground p-4 rounded-md shadow-lg flex items-center gap-3 cursor-pointer hover:border-[#8c8279]/60 transition-all select-none animate-in fade-in slide-in-from-bottom-5"
                >
                  <div className="w-8 h-8 rounded-full bg-[#3a3530] border border-[#8c8279]/30 flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(payload.new.senderName)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{payload.new.senderName} ({payload.new.senderRole})</p>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{payload.new.text || "📷 Image"}</p>
                  </div>
                </div>
              ), { position: 'bottom-right', duration: 5000 });
            }
          }
          if ((payload.new.receiverId === 'global' || !payload.new.receiverId) && activeChatRef.current !== 'global' && payload.new.senderId !== currentUserRef.current.id) {
            setUnreadMessages(prev => ({ ...prev, 'global': true }));
          }
          scrollToBottom();
        } else if (payload.eventType === 'UPDATE') {
          setMessages(prev => prev.map(m => m.id === payload.new.id ? payload.new : m));
        } else if (payload.eventType === 'DELETE') {
          setMessages(prev => prev.filter(m => m.id !== payload.old.id));
        }
      }).subscribe();

    const taskChannel = supabase.channel('realtime_admin_tasks')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (payload: any) => {
        const getDevName = (devId: string) => {
          const dev = usersRef.current.find(u => u.id === devId);
          return dev ? dev.username : 'A developer';
        };

        if (payload.eventType === 'INSERT') {
          setTasks(prev => prev.some(t => t.id === payload.new.id) ? prev : [payload.new, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          const oldTask = tasksRef.current.find(t => t.id === payload.new.id);
          if (oldTask && oldTask.status !== payload.new.status) {
            if (payload.new.status === 'In Review') toast.info(`${getDevName(payload.new.devId)} submitted task for review: ${payload.new.title}`);
            if (payload.new.status === 'In Progress' && oldTask.status !== 'Needs Revision') toast.info(`${getDevName(payload.new.devId)} started task: ${payload.new.title}`);
          }
          setTasks(prev => prev.map(t => t.id === payload.new.id ? payload.new : t));
        } else if (payload.eventType === 'DELETE') {
          setTasks(prev => prev.filter(t => t.id !== payload.old.id));
        }
      }).subscribe();

    const bugChannel = supabase.channel('realtime_bugs_admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bug_reports' }, (payload: any) => {
        const mapBug = (b: any) => {
          if (!b) return b;
          return {
            ...b,
            reporterId: b.reporterId !== undefined ? b.reporterId : b.reporterid,
            adminComment: b.adminComment !== undefined ? b.adminComment : b.admincomment,
            adminId: b.adminId !== undefined ? b.adminId : b.adminid,
            createdAt: b.createdAt !== undefined ? b.createdAt : b.createdat
          };
        };
        if (payload.eventType === 'INSERT') {
          const mapped = mapBug(payload.new);
          setBugReports(prev => prev.some(b => b.id === mapped.id) ? prev : [mapped, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          const mapped = mapBug(payload.new);
          setBugReports(prev => prev.map(b => b.id === mapped.id ? mapped : b));
        }
      }).subscribe();

    const userChannel = supabase.channel('realtime_admin_users')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          setUsers(prev => prev.some(u => u.id === payload.new.id) ? prev : [...prev, payload.new]);
        } else if (payload.eventType === 'UPDATE') {
          setUsers(prev => prev.map(u => u.id === payload.new.id ? payload.new : u));
          if (payload.new.id === user.id) {
            setCurrentUser(payload.new);
            localStorage.setItem('currentUser', JSON.stringify(payload.new));
          }
        } else if (payload.eventType === 'DELETE') {
          setUsers(prev => prev.filter(u => u.id !== payload.old.id));
        }
      }).subscribe();

    const typingChannel = supabase.channel('typing_events', { config: { broadcast: { self: false } } });
    typingChannel.on('broadcast', { event: 'typing' }, (payload: any) => {
      const { userId, username, chatId, isTyping } = payload.payload;
      if (chatId === activeChatRef.current) {
        setTypingUsers(prev => {
          const newTyping = { ...prev };
          if (isTyping) newTyping[userId] = username;
          else delete newTyping[userId];
          return newTyping;
        });
        scrollToBottom();
      }
    }).subscribe();

    broadcastChannelRef.current = typingChannel;

    const sChannel = supabase.channel('status_events', { config: { broadcast: { self: false } } });
    sChannel.on('broadcast', { event: 'status_update' }, (payload: any) => {
      const { userId, status } = payload.payload;
      setUserStatuses(prev => ({ ...prev, [userId]: status }));
    }).on('broadcast', { event: 'request_status' }, () => {
      const saved = localStorage.getItem('myStatus') || 'online';
      sChannel.send({
        type: 'broadcast',
        event: 'status_update',
        payload: { userId: user.id, status: saved }
      });
    }).subscribe((status: any) => {
      if (status === 'SUBSCRIBED') {
        const saved = localStorage.getItem('myStatus') || 'online';
        sChannel.send({ type: 'broadcast', event: 'request_status', payload: {} });
        sChannel.send({
          type: 'broadcast',
          event: 'status_update',
          payload: { userId: user.id, status: saved }
        });
      }
    });
    statusChannelRef.current = sChannel;

    return () => { 
      supabase.removeChannel(msgChannel); 
      supabase.removeChannel(typingChannel); 
      supabase.removeChannel(taskChannel); 
      supabase.removeChannel(bugChannel); 
      supabase.removeChannel(userChannel);
      if (sChannel) supabase.removeChannel(sChannel);
    };
  }, [router]);

  const scrollToBottom = () => setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);

  const fetchActiveBans = async () => {
    if (!currentUser) return;
    setIsLoadingRobloxBans(true);
    try {
      const response = await fetch(`/api/roblox/moderation?adminId=${currentUser.id}`);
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
    if (activeTab === 'roblox') {
      fetchActiveBans();
    }
  }, [activeTab]);

  const handleRobloxAction = async (action: 'global_message' | 'kick' | 'ban' | 'unban', customTarget?: string) => {
    const targetVal = customTarget || robloxTargetUser;
    
    // Validations
    if (action === 'global_message' && !robloxBroadcastMessage.trim()) {
      return toast.warning("Please enter a message to broadcast.");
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
          target: action === 'global_message' ? robloxBroadcastMessage : targetVal,
          reason: robloxModerationReason,
          duration: robloxBanDuration,
          adminUserId: currentUser.id,
          senderName: currentUser.username,
        }),
      });

      const res = await response.json();

      if (!response.ok) {
        toast.error(res.error || "An error occurred with Roblox API", { id: toastId });
        return;
      }

      toast.success(res.message || "Action executed successfully!", { id: toastId });
      
      // Reset inputs
      if (action === 'global_message') {
        setRobloxBroadcastMessage("");
      } else if (action === 'kick' || action === 'ban') {
        setRobloxTargetUser("");
        setRobloxModerationReason("");
      }

      // Refresh ban list if we banned or unbanned
      if (action === 'ban' || action === 'unban') {
        fetchActiveBans();
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to communicate with the server", { id: toastId });
    } finally {
      setIsSubmittingRoblox(false);
    }
  };

  const handleUpdateStatus = (newStatus: 'online' | 'dnd' | 'snooze') => {
    setMyStatus(newStatus);
    localStorage.setItem('myStatus', newStatus);
    if (statusChannelRef.current) {
      statusChannelRef.current.send({
        type: 'broadcast',
        event: 'status_update',
        payload: { userId: currentUser.id, status: newStatus }
      });
    }
  };

  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessageText(e.target.value);
    if (broadcastChannelRef.current) {
      broadcastChannelRef.current.send({ type: 'broadcast', event: 'typing', payload: { userId: currentUser.id, username: currentUser.username, chatId: activeChat, isTyping: true } });
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        broadcastChannelRef.current.send({ type: 'broadcast', event: 'typing', payload: { userId: currentUser.id, username: currentUser.username, chatId: activeChat, isTyping: false } });
      }, 2000);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    await deleteMessageDB(id);
  };

  const handleSendMessage = async (e: React.FormEvent, imageUrl: string | null = null) => {
    if (e) e.preventDefault();
    if (!newMessageText.trim() && !imageUrl) return;
    const msgObj = { senderId: currentUser.id, senderName: currentUser.username, senderRole: currentUser.role, text: newMessageText, receiverId: activeChat, imageUrl: imageUrl };
    setNewMessageText(""); 
    if (broadcastChannelRef.current) broadcastChannelRef.current.send({ type: 'broadcast', event: 'typing', payload: { userId: currentUser.id, username: currentUser.username, chatId: activeChat, isTyping: false } });
    const sentMsg = await sendMessageDB(msgObj);
    if (sentMsg) {
      setMessages(prev => prev.some(m => m.id === sentMsg.id) ? prev : [...prev, sentMsg]);
      scrollToBottom();
    }
  };

  const handleSendImage = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onloadstart = () => toast.loading("Uploading image...");
        reader.onloadend = async () => {
          const base64Url = reader.result as string;
          await handleSendMessage(null as any, base64Url);
          toast.dismiss();
          toast.success("Image sent!");
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onloadstart = () => toast.loading("Uploading pasted image...");
          reader.onloadend = async () => {
            const base64Url = reader.result as string;
            await handleSendMessage(null as any, base64Url);
            toast.dismiss();
            toast.success("Pasted image sent!");
          };
          reader.readAsDataURL(file);
        }
        break;
      }
    }
  };

  const switchChat = (id: string) => {
    setActiveChat(id);
    setTypingUsers({});
    setUnreadMessages(prev => { const next = {...prev}; delete next[id]; return next; });
    setMobileShowChannels(false);
    scrollToBottom();
  };

  const saveTasksToDB = (updatedTasks: any[]) => setTasks(updatedTasks);
  const saveUsersToDB = (updatedUsers: any[]) => setUsers(updatedUsers);

  const updateSingleTask = async (id: number, updates: any) => {
    saveTasksToDB(tasks.map(t => t.id === id ? { ...t, ...updates } : t));
    await updateTaskDB(id, updates);
  };

  // --- CRUD FUNCTIONS ---
  const handleApprove = async (taskId: number) => { 
    updateSingleTask(taskId, { status: 'Completed', feedback: '', progressMessage: '' }); 
    toast.success("Task approved."); 
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      await sendMessageDB({ senderId: currentUser.id, senderName: currentUser.username, senderRole: currentUser.role, text: `System Alert: Your task "${task.title}" has been approved by ${currentUser.username}.`, receiverId: task.devId, imageUrl: null });
    } 
    if (task && task.devFiles) {
      const videoFiles = task.devFiles.filter((f: any) => f.type === 'video' && f.url).map((f: any) => f.url);
      if (videoFiles.length > 0) {
        try {
          await deleteFilesFromStorage(videoFiles);
          const newDevFiles = task.devFiles.map((f: any) => f.type === 'video' ? { ...f, url: null, name: f.name + ' (Deleted to save space)' } : f);
          updateSingleTask(taskId, { devFiles: newDevFiles });
        } catch (e) { console.error("Error deleting video:", e); }
      }
    }
  };
  const handleReject = async (taskId: number, feedbackMsg: string) => { 
    if (!feedbackMsg) return toast.warning("Provide feedback."); 
    updateSingleTask(taskId, { status: 'Needs Revision', feedback: feedbackMsg, progressMessage: '' }); 
    toast.error("Task returned."); 
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      await sendMessageDB({ senderId: currentUser.id, senderName: currentUser.username, senderRole: currentUser.role, text: `System Alert: Your task "${task.title}" was returned by ${currentUser.username}. Reason: ${feedbackMsg}`, receiverId: task.devId, imageUrl: null });
    }
  };
  
  const handleCreateTask = async () => {
    if (!newTask.title || newTask.devId === 'none' || !newTask.dueDate) return toast.warning("Title, Dev, and Due Date required.");
    const newTaskObj = { title: newTask.title, description: newTask.description, devId: newTask.devId, priority: newTask.priority, dueDate: newTask.dueDate, status: 'Todo', feedback: '', devFiles: [], adminFiles: newTask.adminFiles, progressMessage: '' };
    const savedTask = await createTaskDB(newTaskObj);
    if (savedTask) {
      saveTasksToDB([savedTask, ...tasks]);
      await sendMessageDB({ senderId: currentUser.id, senderName: currentUser.username, senderRole: currentUser.role, text: `System Alert: A new task "${newTask.title}" has been assigned to you by ${currentUser.username}.`, receiverId: newTask.devId, imageUrl: null });
    }
    setIsAddingTask(false);
    setNewTask({ title: '', description: '', devId: 'none', priority: 'Medium', dueDate: '', adminFiles: [] });
    toast.success("Task assigned successfully.");
  };

  const handlePingDev = (taskId: number) => {
    if (!pingMessage) return toast.warning("Enter a message.");
    updateSingleTask(taskId, { progressMessage: pingMessage });
    toast.success("Progress request sent.");
    setPingMessage("Please upload any progress so far (video or .rbxm).");
  };

  const handleAttachFile = (type: 'video'|'file') => {
    const input = document.createElement('input');
    input.type = 'file';
    if (type === 'video') input.accept = 'video/*';
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (file) {
        if (file.size > 300 * 1024 * 1024) return toast.error("File is too large! Maximum size is 300MB.");
        toast.loading(`Uploading ${type}...`);
        try {
          const url = await uploadFileToStorage(file, `admin_refs`);
          toast.dismiss();
          if (url) {
            toast.success("File attached.");
            setNewTask({ ...newTask, adminFiles: [...newTask.adminFiles, { name: file.name, type, url }] });
          } else {
            toast.error("Upload failed.");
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

  const handleLogout = () => {
    const toastId = toast.loading("Logging out...");
    localStorage.removeItem('currentUser');
    setTimeout(() => {
      toast.success("Logged out successfully", { id: toastId });
      router.push('/');
    }, 600);
  };

  const handleDownload = (fileName: string, url?: string) => {
    if (url) window.open(url, '_blank');
    else toast.success(`Downloading ${fileName}...`);
  };

  const handleAddReaction = async (msgId: number, emoji: string, currentReactions: any) => {
    const reactions = currentReactions || {};
    const count = reactions[emoji] || 0;
    const newReactions = { ...reactions, [emoji]: count + 1 };
    await supabase.from('messages').update({ reactions: newReactions }).eq('id', msgId);
    setReactionTargetId(null);
  };

  const handleCreateUser = async () => {
    if (!newUser.username || !newUser.password || !newUser.role) return toast.warning("All fields required.");
    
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
      saveUsersToDB([...users, savedUser]); 
      toast.success(`${newUser.username} added!`); 
      setNewUser({ username: '', password: '', role: '' }); 
      setIsAddingUser(false); 
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete ${name}? All their tasks will be deleted too.`)) return;
    toast.loading("Deleting developer...");
    await deleteUserDB(id);
    saveUsersToDB(users.filter(u => u.id !== id));
    saveTasksToDB(tasks.filter(t => t.devId !== id));
    toast.dismiss();
    toast.success(`${name} has been removed.`);
  };

  const saveUserEdits = async (id: string) => {
    if (!editUserForm.role || !editUserForm.password) return toast.warning("Fields cannot be empty.");
    
    const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
    const isTargetAdmin = editUserForm.role.toLowerCase() === 'admin' || editUserForm.role === 'Admin';
    
    if (isTargetAdmin && !isGekkoH) {
      return toast.error("Only GekkoH can grant the Admin role.");
    }
    
    const finalRole = isTargetAdmin ? 'Admin' : editUserForm.role;
    const payload = {
      role: finalRole,
      password: editUserForm.password,
      ...(isTargetAdmin ? { adminNotes: `Promoted to Admin by ${currentUser.username}` } : {})
    };
    
    toast.loading("Saving changes...");
    await updateUserDB(id, payload);
    saveUsersToDB(users.map(u => u.id === id ? { ...u, ...payload } : u));
    setEditingUserId(null);
    toast.dismiss();
    toast.success("User updated successfully.");
  };

  const handleSaveProfile = async () => {
    if (!editName) return toast.warning("Name cannot be empty.");
    toast.loading("Updating profile...");
    const updates: any = { username: editName };
    if (editPassword) updates.password = editPassword;
    
    await updateUserDB(currentUser.id, updates);
    const updatedUser = { ...currentUser, ...updates };
    setCurrentUser(updatedUser);
    localStorage.setItem('currentUser', JSON.stringify(updatedUser));
    
    // Si cambia su nombre, actualizar lista local para que el chat use el nuevo
    saveUsersToDB(users.map(u => u.id === currentUser.id ? { ...u, username: editName } : u));
    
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
            localStorage.setItem('currentUser', JSON.stringify(updatedUser));
            saveUsersToDB(users.map(u => u.id === currentUser.id ? { ...u, avatarUrl: url } : u));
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

  const renderPriorityBadge = (p: string) => {
    const pStr = p || 'Medium';
    return <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border ml-2 ${pStr === 'Critical' ? 'bg-[#a05a50]/15 text-[#a05a50] border-[#a05a50]/20' : pStr === 'High' ? 'bg-[#b8956a]/10 text-[#b8956a] border-[#b8956a]/20' : pStr === 'Low' ? 'bg-card text-muted-foreground border-border' : 'bg-[#7a8da0]/10 text-[#7a8da0] border-[#7a8da0]/20'}`}>{pStr} Priority</span>;
  };




  if (!mounted || !currentUser) return null;

  const devTasks = tasks.filter(t => t.devId === selectedDevId);
  const completedTasks = tasks.filter(t => t.status === 'Completed');
  const filteredActiveTasks = tasks.filter(t => { if (t.status === 'Completed' || t.status === 'In Review') return false; const matchesSearch = t.title.toLowerCase().includes(searchActive.toLowerCase()) || (users.find(u => u.id === t.devId)?.username || '').toLowerCase().includes(searchActive.toLowerCase()); const matchesStatus = statusFilterActive === 'All' || t.status === statusFilterActive; return matchesSearch && matchesStatus; });
  const filteredReviewTasks = tasks.filter(t => { if (t.status !== 'In Review') return false; const matchesSearch = t.title.toLowerCase().includes(searchReview.toLowerCase()) || (users.find(u => u.id === t.devId)?.username || '').toLowerCase().includes(searchReview.toLowerCase()); const matchesDev = devFilterReview === 'All' || t.devId === devFilterReview; return matchesSearch && matchesDev; });
  const filteredHistoryTasks = completedTasks.filter(t => { const matchesSearch = t.title.toLowerCase().includes(searchHistory.toLowerCase()) || (users.find(u => u.id === t.devId)?.username || '').toLowerCase().includes(searchHistory.toLowerCase()); const matchesDev = devFilterHistory === 'All' || t.devId === devFilterHistory; return matchesSearch && matchesDev; });

  const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
  const visibleUsers = users.filter(u => u.id !== currentUser.id && (isGekkoH || u.role !== 'Admin'));

  const currentChatMessages = messages.filter(m => activeChat === 'global' ? m.receiverId === 'global' || !m.receiverId : (m.senderId === currentUser.id && m.receiverId === activeChat) || (m.senderId === activeChat && m.receiverId === currentUser.id));
  const othersTypingList = Object.entries(typingUsers).filter(([id]) => id !== currentUser.id).map(([_, name]) => name);

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      transition={{ duration: 0.4 }}
      className="min-h-screen w-full flex bg-background text-foreground font-sans selection:bg-[#3a3530] relative"
    >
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
                  {id:'home', icon:Home, label:'Overview'},
                  {id:'tasks', icon:ListTodo, label:'Task Management'},
                  {id:'team', icon:Users, label:'Manage Team'},
                  {id:'tester_center', icon:ShieldAlert, label:'Tester Center', badge: bugReports.filter(b => b.status === 'New' || b.status === 'Reopened').length},
                  {id:'roblox', icon:Gamepad2, label:'Game Moderation'},
                  {id:'chat', icon:MessageCircle, label:'Studio Comms'}
                ].map(item => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id as any);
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
                    {item.badge && item.badge > 0 ? (
                      <span className="w-5 h-5 bg-[#a05a50] rounded-full flex items-center justify-center text-[10px] font-bold text-foreground shrink-0">{item.badge}</span>
                    ) : null}
                  </button>
                ))}
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <aside className="fixed inset-y-0 left-0 z-50 bg-background border-r border-border w-16 hover:w-64 group overflow-hidden hidden md:flex flex-col transition-all duration-300">
        <div className="h-20 flex items-center px-4 border-b border-border shrink-0">
          <div className="bg-foreground h-8 w-8 rounded-md flex items-center justify-center shrink-0"><span className="text-background font-bold text-sm">ZD</span></div>
          <span className="ml-3 font-bold text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-300">ZeroDown Hub</span>
        </div>
        <nav className="flex-1 py-6 flex flex-col gap-1 px-3">
          {[
            {id:'home', icon:Home, label:'Overview'},
            {id:'tasks', icon:ListTodo, label:'Task Management'},
            {id:'team', icon:Users, label:'Manage Team'},
            {id:'tester_center', icon:ShieldAlert, label:'Tester Center', badge: bugReports.filter(b => b.status === 'New' || b.status === 'Reopened').length},
            {id:'roblox', icon:Gamepad2, label:'Game Moderation'},
            {id:'chat', icon:MessageCircle, label:'Studio Comms'}
          ].map(item => (
            <button key={item.id} onClick={() => setActiveTab(item.id as any)} className={`flex items-center h-11 px-2 rounded-md relative transition-all duration-200 ${activeTab === item.id ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80 hover:bg-card'}`}>
              {activeTab === item.id && <div className="absolute left-0 w-0.5 h-5 bg-foreground rounded-r-sm" />}
              <div className="relative flex items-center justify-center ml-1 shrink-0">
                <item.icon className="w-5 h-5" />
                {item.badge && item.badge > 0 ? <span className="absolute -top-1 -right-1.5 w-4 h-4 bg-[#a05a50] rounded-full border-2 border-background flex items-center justify-center text-[10px] font-bold text-foreground">{item.badge}</span> : null}
              </div>
              <span className="ml-4 text-sm font-medium whitespace-nowrap overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity duration-300">{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="flex-1 ml-0 md:ml-16 flex flex-col min-w-0">
        <header className="h-16 md:h-20 flex items-center justify-between px-4 md:px-10 border-b border-border bg-background sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden p-2 -ml-2 text-muted-foreground hover:text-foreground">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg md:text-xl font-bold tracking-tight text-foreground">{activeTab === 'home' ? 'Admin Overview' : activeTab === 'chat' ? 'Communications' : activeTab === 'tester_center' ? 'Tester Center' : activeTab === 'team' ? 'Team Management' : activeTab === 'tasks' ? 'Task Management' : activeTab === 'settings' ? 'Account Settings' : activeTab === 'roblox' ? 'Game Moderation' : 'Admin Panel'}</h1>
          </div>
          
          <div className="relative z-50">
            <button onClick={() => setIsProfileOpen(!isProfileOpen)} className="w-9 h-9 rounded-full bg-[#3a3530] hover:bg-[#3a3530] flex items-center justify-center text-xs font-bold text-foreground focus:outline-none overflow-hidden border border-[#8c8279]/30">
              {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="A" className="w-full h-full object-cover" /> : getInitials(currentUser.username)}
            </button>
            <AnimatePresence>
              {isProfileOpen && (
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.15 }} className="absolute right-0 top-full mt-2 w-56 bg-card border border-border rounded-md py-1 z-50">
                  <div className="px-4 py-3 border-b border-border mb-1">
                    <p className="font-medium text-foreground text-sm truncate">{currentUser.username}</p>
                    <p className="text-xs text-[#b8956a] font-bold truncate">System Administrator</p>
                  </div>
                  
                  {/* segment status switcher in dropdown */}
                  <div className="px-4 py-2 border-b border-border mb-1">
                    <p className="text-[9px] font-bold uppercase text-muted-foreground/70 mb-1.5">My Status</p>
                    <div className="flex bg-[#3a3530]/50 border border-border rounded p-0.5 gap-0.5 w-full">
                      {(['online', 'dnd', 'snooze'] as const).map(s => {
                        const title = s === 'online' ? 'Online' : s === 'dnd' ? 'Do Not Disturb' : 'Snooze';
                        const dotColor = s === 'online' ? 'bg-[#7a9e7e]' : s === 'dnd' ? 'bg-[#a05a50]' : 'bg-[#b8956a]';
                        return (
                          <button
                            key={s}
                            onClick={(e) => { e.stopPropagation(); handleUpdateStatus(s); }}
                            title={title}
                            className={`flex-1 py-1.5 flex items-center justify-center gap-1 rounded transition-all text-[10px] font-medium ${
                              myStatus === s 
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
                    <button onClick={() => { setActiveTab('settings'); setIsProfileOpen(false); }} className="w-full flex items-center gap-2 px-2.5 py-2 text-sm text-foreground/80 hover:bg-[#3a3530] hover:text-foreground rounded-md transition-colors"><Settings className="w-4 h-4" /> Settings</button>
                  </div>
                  <div className="h-px bg-border my-1"></div>
                  <div className="px-1.5">
                    <button onClick={handleLogout} className="w-full flex items-center gap-2 px-2.5 py-2 text-sm text-[#a05a50] hover:bg-[#a05a50]/10 hover:text-[#a05a50] rounded-md transition-colors"><LogOut className="w-4 h-4" /> Log Out</button>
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

          {activeTab === 'home' && (
            <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
              {/* MAIN CONTENT (Left Col, Span 3) */}
              <div className="lg:col-span-3 space-y-8">
                {/* GREETING SECTION */}
                <div>
                  <h2 className="text-xl font-medium text-foreground mb-1">Hey {currentUser.username}, welcome.</h2>
                  <p className="text-sm text-muted-foreground">
                    Today is {currentTime ? currentTime.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '...'} • {currentTime ? currentTime.toLocaleTimeString() : '...'}
                  </p>
                </div>

                {/* STAT CARDS - BENTO GRID */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Activity Summary with Switch (Vertical) */}
                  <div className="col-span-1 bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 h-56 flex flex-col justify-between hover:border-[#8c8279]/30">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">System Activity</h3>
                        <p className="text-xs text-muted-foreground">{showRecentActivity ? 'Bugs Open' : 'Active Tasks'}</p>
                      </div>
                      {/* Segmented Switcher */}
                      <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-0.5 gap-0.5 shrink-0 self-center">
                        {[
                          { val: false, label: "Tasks" },
                          { val: true, label: "Bugs" }
                        ].map(tab => (
                          <button
                            key={String(tab.val)}
                            onClick={() => setShowRecentActivity(tab.val)}
                            className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all duration-300 ${
                              showRecentActivity === tab.val 
                                ? 'bg-card border border-border shadow-sm text-foreground' 
                                : 'text-muted-foreground opacity-60 hover:opacity-100'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    
                    <div className="flex-1 flex flex-col justify-end">
                      <p className="text-xs font-bold text-muted-foreground mb-1 uppercase tracking-wide">{showRecentActivity ? 'Open Bugs' : 'Active Tasks'}</p>
                      <p className="text-4xl font-bold text-foreground">
                        {showRecentActivity 
                          ? bugReports.filter(b=>b.status==='New' || b.status==='Reopened').length
                          : tasks.filter(t=>['Todo','In Progress'].includes(t.status)).length}
                      </p>
                    </div>
                  </div>

                  <div className="col-span-1 bg-card border border-border rounded-md p-6 flex flex-col justify-between h-56 hover:border-[#8c8279]/30 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Total Users</span>
                      <Users className="w-5 h-5 text-muted-foreground"/>
                    </div>
                    <h3 className="text-4xl font-bold text-foreground">{users.length}</h3>
                  </div>

                  {/* Workflow Overview with Switch */}
                  <div className="col-span-1 bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 h-56 flex flex-col justify-between hover:border-[#8c8279]/30">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">Workflow Metrics</h3>
                        <p className="text-xs text-muted-foreground">{showWorkflowMetric ? 'In Review' : 'Total Tasks'}</p>
                      </div>
                      {/* Segmented Switcher */}
                      <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-0.5 gap-0.5 shrink-0 self-center">
                        {[
                          { val: false, label: "Total" },
                          { val: true, label: "Review" }
                        ].map(tab => (
                          <button
                            key={String(tab.val)}
                            onClick={() => setShowWorkflowMetric(tab.val)}
                            className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all duration-300 ${
                              showWorkflowMetric === tab.val 
                                ? 'bg-card border border-border shadow-sm text-foreground' 
                                : 'text-muted-foreground opacity-60 hover:opacity-100'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    
                    <div className="flex-1 flex flex-col justify-end">
                      <p className="text-xs font-bold text-muted-foreground mb-1 uppercase tracking-wide">{showWorkflowMetric ? 'In Review' : 'Total Registered'}</p>
                      <p className="text-4xl font-bold text-foreground">
                        {showWorkflowMetric 
                          ? tasks.filter(t=>t.status==='In Review').length
                          : tasks.length}
                      </p>
                    </div>
                  </div>
                </div>

                {/* GRAPHS AND RECENT ACTIVITY */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Custom Tailwind Chart - Studio Overview */}
                  <div className="bg-card border border-border rounded-md p-6">
                    <h3 className="text-sm font-bold text-foreground mb-6 flex items-center gap-2"><Activity className="w-4 h-4 text-[#8a8da0]"/> Project Status</h3>
                    <div className="space-y-4">
                      {['Completed', 'In Review', 'In Progress', 'Todo'].map((status, idx) => {
                        const count = tasks.filter(t => t.status === status).length;
                        const max = tasks.length || 1;
                        const percentage = Math.round((count / max) * 100);
                        const colors = ['bg-[#7a9e7e]', 'bg-[#7a8da0]', 'bg-[#b8956a]', 'bg-[#8c8279]'];
                        return (
                          <div key={status} className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold">
                              <span className="text-foreground/80">{status}</span>
                              <span className="text-muted-foreground">{count} tasks</span>
                            </div>
                            <div className="h-2.5 w-full bg-background rounded-full overflow-hidden border border-border/50">
                              <motion.div initial={{ width: 0 }} animate={{ width: `${percentage}%` }} transition={{ duration: 1, delay: idx * 0.1 }} className={`h-full ${colors[idx]} rounded-full`} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Needs Attention / Reviews */}
                  <div className="bg-card border border-border rounded-md p-6">
                    <h3 className="text-sm font-bold text-foreground mb-6 flex items-center gap-2"><AlertCircle className="w-4 h-4 text-[#b8956a]"/> Pending Reviews</h3>
                    <div className="space-y-4">
                      {tasks.filter(t => t.status === 'In Review').slice(0, 4).map((task, i) => (
                        <div key={i} className="flex items-start gap-3 p-3 rounded-md bg-background/50 border border-border/50 hover:border-[#8c8279]/30 transition-colors cursor-pointer" onClick={() => { setActiveTab('review'); }}>
                          <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 bg-[#b8956a]/10 text-[#b8956a]`}>
                            <ClipboardCheck className="w-4 h-4"/>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-foreground/90 truncate">{task.title}</p>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">Dev: {users.find(u=>u.id===task.devId)?.username || 'Unknown'}</p>
                          </div>
                        </div>
                      ))}
                      {tasks.filter(t => t.status === 'In Review').length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No pending reviews right now.</p>}
                    </div>
                  </div>
                </div>
              </div>

              {/* SIDEBAR PRESENCE (Right Col, Span 1) */}
              <div className="lg:col-span-1">
                {/* TEAM PRESENCE WIDGET (Thin & Long) */}
                <div className="bg-card border border-border rounded-md p-5 flex flex-col gap-4 w-full transition-all duration-300 hover:border-[#8c8279]/30 lg:sticky lg:top-24">
                  <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-[#7a9e7e]" /> Team Presence
                    </span>
                    <span className="text-[10px] font-medium bg-[#7a9e7e]/10 text-[#7a9e7e] px-2 py-0.5 rounded-full">
                      {Object.values(userStatuses).filter(s => s === 'online' || s === 'dnd' || s === 'snooze').length} Connected
                    </span>
                  </div>
                  
                  <div className="flex bg-background/50 p-0.5 border border-border rounded-md w-full">
                    <button
                      type="button"
                      onClick={() => setPresenceFilter('devs')}
                      className={`flex-1 py-1 rounded-sm text-[10px] font-bold transition-all ${
                        presenceFilter === 'devs' 
                          ? 'bg-[#3a3530] text-foreground' 
                          : 'text-muted-foreground hover:text-foreground/80'
                      }`}
                    >
                      Devs / Admins
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresenceFilter('testers')}
                      className={`flex-1 py-1 rounded-sm text-[10px] font-bold transition-all ${
                        presenceFilter === 'testers' 
                          ? 'bg-[#3a3530] text-foreground' 
                          : 'text-muted-foreground hover:text-foreground/80'
                      }`}
                    >
                      Testers
                    </button>
                  </div>
                  
                  <div className="flex flex-col gap-2.5 max-h-[480px] overflow-y-auto pr-1">
                    {(() => {
                      const filteredList = users.filter(u => {
                        const isTester = u.role.toLowerCase().includes('tester') || u.role.toLowerCase().includes('qa');
                        if (presenceFilter === 'devs') {
                          return !isTester;
                        } else {
                          return isTester;
                        }
                      });
                      
                      if (filteredList.length === 0) {
                        return (
                          <span className="text-xs text-muted-foreground italic py-4 text-center">No other online team members in this category.</span>
                        );
                      }
                      
                      return filteredList.map(u => {
                        const status = userStatuses[u.id] || 'offline';
                        const statusColor = 
                          status === 'online' ? 'bg-[#7a9e7e]' : 
                          status === 'dnd' ? 'bg-[#a05a50]' : 
                          status === 'snooze' ? 'bg-[#b8956a]' : 
                          'bg-zinc-500/50';
                          
                        const statusLabel = 
                          status === 'online' ? 'Online' : 
                          status === 'dnd' ? 'DND' : 
                          status === 'snooze' ? 'Snooze' : 
                          'Offline';
                        
                        return (
                          <div key={u.id} className="flex items-center justify-between bg-background/50 border border-border/40 rounded p-2.5 hover:border-[#8c8279]/20 transition-all select-none">
                            <div className="flex items-center gap-3">
                              <div className="relative">
                                <div className="w-8 h-8 rounded-full bg-[#3a3530] flex items-center justify-center text-[10px] font-bold text-foreground overflow-hidden border border-border/50">
                                  {u.avatarUrl ? <img src={u.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(u.username)}
                                </div>
                                <span className={`absolute bottom-0 right-0 w-2 h-2 rounded-full border border-background ${statusColor}`} />
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-xs text-foreground truncate max-w-[100px]">{u.username}</p>
                                <p className="text-[10px] text-muted-foreground truncate capitalize">{u.role === 'Admin' ? 'Admin' : u.role}</p>
                              </div>
                            </div>
                            <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                              status === 'online' ? 'bg-[#7a9e7e]/10 text-[#7a9e7e]' :
                              status === 'dnd' ? 'bg-[#a05a50]/10 text-[#a05a50]' :
                              status === 'snooze' ? 'bg-[#b8956a]/10 text-[#b8956a]' :
                              'bg-zinc-500/10 text-zinc-500'
                            }`}>
                              {statusLabel}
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

          {activeTab === 'settings' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }} className="max-w-2xl mx-auto space-y-6">
              <div className="bg-card border border-border rounded-md p-8">
                <h2 className="text-xl font-semibold text-foreground mb-6">Account Settings</h2>
                
                <div className="flex items-center gap-6 mb-8 pb-8 border-b border-border">
                  <div className="w-20 h-20 rounded-full bg-[#3a3530] flex items-center justify-center text-xl font-bold text-foreground overflow-hidden shrink-0">
                    {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : getInitials(currentUser.username)}
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-foreground mb-2">Profile Picture</h3>
                    <p className="text-xs text-muted-foreground mb-4">Upload a custom profile picture.</p>
                    <Button onClick={handleChangeAvatar} variant="outline" className="border-[#8c8279]/30 bg-card text-foreground/90 hover:text-foreground hover:bg-[#3a3530] h-9">
                      <Camera className="w-4 h-4 mr-2"/> Upload Photo
                    </Button>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground/80">Display Name</label>
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="bg-background border-border text-foreground rounded-md h-10" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground/80">New Password <span className="text-muted-foreground font-normal">(Optional)</span></label>
                    <Input type="password" placeholder="Leave blank to keep current" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} className="bg-background border-border text-foreground rounded-md h-10" />
                  </div>
                  <div className="pt-4">
                    <Button onClick={handleSaveProfile} className="bg-foreground text-background font-semibold hover:bg-foreground/90 h-10 px-6 rounded-md transition-all">Save Changes</Button>
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-md p-8">
                <h2 className="text-xl font-semibold text-foreground mb-2">Appearance</h2>
                <p className="text-sm text-muted-foreground mb-6">Switch between light and dark mode.</p>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-foreground/80">Theme</span>
                  <ThemeToggle />
                </div>
              </div>
            </motion.div>
          )}

          {/* VISTA DEL CHAT */}
          {activeTab === 'chat' && (
             <div className="flex h-[75vh] bg-card border border-border rounded-md overflow-hidden">
             <div className={`w-full md:w-64 border-r border-border bg-background flex flex-col ${mobileShowChannels ? 'flex' : 'hidden md:flex'}`}>
               <div className="p-4 border-b border-border"><h2 className="font-bold text-sm text-muted-foreground uppercase tracking-wide">Channels</h2></div>
               <div className="flex-1 overflow-y-auto p-3 space-y-6">
                 <div>
                   <button onClick={() => switchChat('global')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors relative ${activeChat === 'global' ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:bg-card'}`}>
                     <Hash className="w-4 h-4" /> <span className="font-medium text-sm">Global Studio</span>
                     {unreadMessages['global'] && <span className="absolute right-3 w-2 h-2 rounded-full bg-[#7a8da0]"></span>}
                   </button>
                 </div>
                 <div>
                   <span className="text-[10px] font-bold uppercase text-muted-foreground/70 px-3 mb-2 block">Direct Messages</span>
                   {visibleUsers.map(u => (
                     <button key={u.id} onClick={() => switchChat(u.id)} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors mb-1 relative ${activeChat === u.id ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:bg-card'}`}>
                       <div className="relative shrink-0">
                         <div className="w-6 h-6 rounded-full bg-[#3a3530] border border-[#8c8279]/30 text-foreground/80 flex items-center justify-center text-[10px] font-bold overflow-hidden">
                           {u.avatarUrl ? <img src={u.avatarUrl} alt="A" className="w-full h-full object-cover"/> : getInitials(u.username)}
                         </div>
                         <span className={`absolute bottom-0 right-0 w-2 h-2 rounded-full border border-background ${
                           userStatuses[u.id] === 'online' ? 'bg-[#7a9e7e]' :
                           userStatuses[u.id] === 'dnd' ? 'bg-[#a05a50]' :
                           userStatuses[u.id] === 'snooze' ? 'bg-[#b8956a]' :
                           'bg-zinc-500'
                         }`} />
                       </div>
                       <span className="font-medium text-sm truncate">{u.username}</span>
                       {unreadMessages[u.id] && <span className="absolute right-3 w-2 h-2 rounded-full bg-[#7a8da0]"></span>}
                     </button>
                   ))}
                 </div>
               </div>
             </div>

             <div className={`flex-1 flex flex-col bg-background relative ${!mobileShowChannels ? 'flex' : 'hidden md:flex'}`}>
               <div className="p-4 border-b border-border bg-background flex items-center gap-3">
                 <button onClick={() => setMobileShowChannels(true)} className="md:hidden p-1 mr-1 text-muted-foreground hover:text-foreground">
                   <ArrowLeft className="w-5 h-5" />
                 </button>
                 {activeChat === 'global' ? <Hash className="w-5 h-5 text-muted-foreground"/> : <User className="w-5 h-5 text-muted-foreground"/>}
                 <h2 className="font-bold text-foreground">{activeChat === 'global' ? 'Global Studio' : users.find(u=>u.id===activeChat)?.username || 'Unknown'}</h2>
               </div>
               
               <div className="flex-1 overflow-y-auto p-6 space-y-6">
                 {currentChatMessages.length === 0 && <div className="text-center text-muted-foreground/70 py-10">No messages yet.</div>}
                 
                 {currentChatMessages.map(msg => {
                   const isMe = msg.senderId === currentUser.id;
                   const isAdmin = msg.senderRole === 'Admin';
                   const senderData = users.find(u => u.id === msg.senderId);

                   return (
                     <div key={msg.id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                       <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-foreground shrink-0 overflow-hidden bg-[#8c8279]`}>
                         {senderData?.avatarUrl ? <img src={senderData.avatarUrl} alt="Avatar" className="w-full h-full object-cover"/> : getInitials(msg.senderName)}
                       </div>
                       <div className={`max-w-[70%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                         <div className="flex items-baseline gap-2 mb-1 px-1">
                           {!isMe && <span className="text-[11px] font-bold text-foreground/80">{msg.senderName}</span>}
                           <span className="text-[10px] text-muted-foreground/70">{new Date(msg.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                         </div>
                          <div onContextMenu={(e) => { e.preventDefault(); if(msg.text !== 'This message was deleted') setReactionTargetId(msg.id); }} className={`px-4 py-2.5 text-sm flex flex-col gap-2 relative group cursor-pointer ${isMe ? 'bg-[#5c544c] text-[#e8e0d8] font-medium rounded-md' : 'bg-[#3a3530] text-foreground rounded-md'} ${msg.text === 'This message was deleted' ? 'italic opacity-60' : ''}`}>
                            {msg.imageUrl && <img src={msg.imageUrl} alt="Chat attachment" className="rounded-md max-h-48 object-cover mt-1" />}
                            {msg.text && <span>{msg.text}</span>}
                            {isMe && msg.text !== 'This message was deleted' && (
                              <button onClick={() => handleDeleteMessage(msg.id)} className={`absolute top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-1.5 rounded-full bg-[#3a3530]/90 hover:bg-[#a05a50]/20 hover:text-[#a05a50] text-muted-foreground transition-all ${isMe ? '-left-10' : '-right-10'}`}>
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                            
                            <AnimatePresence>
                              {reactionTargetId === msg.id && (
                                <motion.div initial={{opacity:0, scale:0.8, y:10}} animate={{opacity:1, scale:1, y:0}} exit={{opacity:0, scale:0.8}} transition={{ duration: 0.15 }} className={`absolute -top-12 ${isMe ? 'right-0' : 'left-0'} bg-[#3a3530] border border-[#8c8279]/30 rounded-full flex gap-1 p-1 z-50`}>
                                  {['👍','❤️','🔥','😂','🚀','💀','😭'].map(e => <button key={e} onClick={(ev)=>{ev.stopPropagation(); handleAddReaction(msg.id, e, msg.reactions)}} className="w-8 h-8 flex items-center justify-center hover:bg-[#3a3530] rounded-full transition-all hover:opacity-80 text-lg">{e}</button>)}
                                </motion.div>
                              )}
                            </AnimatePresence>
                            
                            {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                              <div className={`mt-1 flex flex-wrap gap-1 ${isMe ? 'justify-end mr-1' : 'justify-start ml-1'}`}>
                                {Object.entries(msg.reactions).map(([e, count]: any) => (
                                  <span key={e} onClick={(ev) => { ev.stopPropagation(); handleAddReaction(msg.id, e, msg.reactions); }} className="text-[11px] leading-none bg-[#3a3530]/80 text-foreground/80 px-1.5 py-1 rounded-full border border-[#8c8279]/30 flex flex-row items-center gap-1 cursor-pointer hover:bg-[#3a3530] transition-colors">
                                    <span>{e}</span> <span className="font-medium">{count}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                       </div>
                     </div>
                   );
                 })}
                 
                 {/* LÓGICA DE BURBUJAS DE ESCRIBIENDO */}
                 {othersTypingList.length > 0 && (
                    <div className="flex gap-3 flex-row items-end mb-2">
                      {activeChat === 'global' ? (
                        <div className="ml-12 text-xs text-muted-foreground italic">
                          {othersTypingList.length === 1 ? `${othersTypingList[0]} is typing...` :
                           othersTypingList.length <= 3 ? `${othersTypingList.join(', ')} are typing...` :
                           `Many people are typing...`}
                        </div>
                      ) : (
                        <>
                          <div className="w-9 h-9 rounded-full bg-[#3a3530] flex items-center justify-center text-xs font-bold text-muted-foreground shrink-0 overflow-hidden">
                            {users.find(u=>u.id===activeChat)?.avatarUrl ? <img src={users.find(u=>u.id===activeChat).avatarUrl} className="w-full h-full object-cover"/> : getInitials(othersTypingList[0])}
                          </div>
                          <TypingIndicator />
                        </>
                      )}
                    </div>
                  )}
                 <div ref={messagesEndRef} />
               </div>
               
               <div className="p-4 bg-background border-t border-border flex items-center gap-2 relative">
                  {showEmojiPicker && (
                    <div className="absolute bottom-full left-4 mb-2 bg-card border border-border rounded-md p-3 flex flex-wrap gap-2 w-64 z-50">
                      {EMOJIS.map(e => (
                        <button key={e} type="button" onClick={() => { setNewMessageText(prev => prev + e); setShowEmojiPicker(false); }} className="text-xl hover:bg-[#3a3530] p-1.5 rounded-md transition-colors">{e}</button>
                      ))}
                    </div>
                  )}
                  <Button type="button" onClick={() => setShowEmojiPicker(!showEmojiPicker)} variant="ghost" className="h-12 w-12 rounded-md text-muted-foreground hover:text-foreground hover:bg-card p-0 transition-colors">
                    <Smile className="w-5 h-5"/>
                  </Button>
                  {/* BOTÓN DE ENVIAR IMAGEN */}
                  <Button type="button" onClick={handleSendImage} variant="ghost" className="h-12 w-12 rounded-md text-muted-foreground hover:text-foreground hover:bg-card p-0 transition-colors">
                    <ImagePlus className="w-5 h-5"/>
                  </Button>
                 <form onSubmit={handleSendMessage} className="flex gap-3 flex-1">
                   <Input value={newMessageText} onChange={handleTyping} onPaste={handlePaste} placeholder={activeChat==='global' ? "Announce to the team..." : "Direct message..."} className="flex-1 bg-card border-border text-foreground rounded-md focus-visible:ring-1 focus-visible:ring-[#8c8279]/30 h-12" />
                   <Button type="submit" disabled={!newMessageText.trim()} className="bg-foreground text-background hover:bg-foreground/90 h-12 w-12 rounded-md flex items-center justify-center p-0"><Send className="w-5 h-5 ml-1" /></Button>
                 </form>
               </div>
             </div>
           </div>
          )}

          {/* LAS DEMÁS PESTAÑAS SE MANTIENEN INTACTAS... */}
          {activeTab === 'team' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center border-b border-border pb-4">
                <div>
                  <h2 className="text-xl font-bold text-foreground tracking-tight">Team Management</h2>
                  <p className="text-xs text-muted-foreground mt-1">Add, edit, or remove staff accounts from your project.</p>
                </div>
                <Button onClick={() => setIsAddingUser(!isAddingUser)} className="bg-[#b8956a] hover:bg-[#b8956a]/90 text-black rounded-md px-4 h-9 font-semibold text-xs transition-all">
                  {isAddingUser ? 'Cancel' : <><User className="w-3.5 h-3.5 mr-1.5" /> Add Account</>}
                </Button>
              </div>

              <AnimatePresence>
                {isAddingUser && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="overflow-hidden">
                    <div className="p-5 bg-card border border-border rounded-md space-y-4 mb-6">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Username</label>
                          <Input value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})} placeholder="Username" className="bg-background border-border text-foreground rounded-md text-xs h-9" />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Password</label>
                          <Input value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} placeholder="Secure password" type="password" className="bg-background border-border text-foreground rounded-md text-xs h-9" />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Role / Title (e.g. Developer, Tester)</label>
                          <Input value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value})} placeholder="Role / Title" className="bg-background border-border text-foreground rounded-md text-xs h-9" />
                        </div>
                      </div>
                      <div className="pt-3 border-t border-border/50 flex justify-end">
                        <Button onClick={handleCreateUser} className="bg-[#7a9e7e]/20 hover:bg-[#7a9e7e]/30 text-[#7a9e7e] border border-[#7a9e7e]/30 font-bold rounded-md px-5 h-9 text-xs transition-all">Create Account</Button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* SEARCH & FILTER CONTROLS */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-card/30 p-3.5 border border-border rounded-md">
                <div className="flex bg-card/50 p-1 border border-border rounded-md w-full sm:w-auto">
                  {['All', 'Developer', 'Tester'].map(role => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setTeamRoleFilter(role)}
                      className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                        teamRoleFilter === role 
                          ? 'bg-[#3a3530] text-foreground' 
                          : 'text-muted-foreground hover:text-foreground/80'
                      }`}
                    >
                      {role === 'All' ? 'All Roles' : role + 's'}
                    </button>
                  ))}
                </div>
                
                <div className="relative w-full sm:w-60">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={teamSearch}
                    onChange={e => setTeamSearch(e.target.value)}
                    placeholder="Search accounts..."
                    className="pl-9 bg-card/50 border-border text-xs h-8 w-full focus-visible:ring-1 focus-visible:ring-[#8c8279]/30"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {(() => {
                  const filtered = users.filter(u => {
                    if (u.role === 'Admin') return false;
                    const matchSearch = !teamSearch || u.username.toLowerCase().includes(teamSearch.toLowerCase()) || u.role.toLowerCase().includes(teamSearch.toLowerCase());
                    if (teamRoleFilter === 'Developer' && !u.role.toLowerCase().includes('dev')) return false;
                    if (teamRoleFilter === 'Tester' && !u.role.toLowerCase().includes('test') && !u.role.toLowerCase().includes('qa')) return false;
                    return matchSearch;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="col-span-full text-center py-12 text-muted-foreground text-xs border border-dashed border-border rounded-md bg-card/10">
                        No team accounts found matching the criteria.
                      </div>
                    );
                  }

                  return filtered.map(user => (
                    <div key={user.id} className="p-2.5 px-3 bg-card/40 hover:bg-card/75 rounded-md border border-border/40 hover:border-border/80 transition-all">
                      {editingUserId === user.id ? (
                        <div className="flex flex-col gap-2">
                          <div className="space-y-1">
                            <label className="text-[9px] uppercase text-muted-foreground font-bold">Role / Title</label>
                            <Input value={editUserForm.role} onChange={e => setEditUserForm({...editUserForm, role: e.target.value})} className="bg-background border-border h-7 text-xs text-foreground" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] uppercase text-muted-foreground font-bold">New Password</label>
                            <Input value={editUserForm.password} onChange={e => setEditUserForm({...editUserForm, password: e.target.value})} className="bg-background border-border h-7 text-xs text-foreground" type="password" />
                          </div>
                          <div className="flex gap-2 mt-2">
                            <Button onClick={() => saveUserEdits(user.id)} className="flex-1 bg-[#b8956a] hover:bg-[#b8956a]/90 text-black h-7 text-[10px] font-semibold rounded">Save</Button>
                            <Button onClick={() => setEditingUserId(null)} variant="outline" className="flex-1 border-border text-muted-foreground h-7 text-[10px] rounded">Cancel</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-between items-center group gap-3">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-[#3a3530] flex items-center justify-center font-bold text-[10px] text-foreground border border-[#8c8279]/30 overflow-hidden shrink-0">
                              {user.avatarUrl ? <img src={user.avatarUrl} alt="A" className="w-full h-full object-cover"/> : getInitials(user.username)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-foreground truncate">{user.username}</p>
                              <span className="inline-block text-[9px] text-muted-foreground bg-muted-foreground/10 px-1.5 py-0.5 rounded font-semibold uppercase truncate max-w-[120px]">{user.role}</span>
                            </div>
                          </div>
                          <div className="flex gap-1.5 shrink-0 select-none">
                            <Button onClick={() => { setEditingUserId(user.id); setEditUserForm({ role: user.role, password: user.password }); }} variant="outline" className="border-border bg-card/50 hover:bg-[#3a3530] text-foreground/80 h-7 text-[10px] px-2.5">
                              <Edit2 className="w-3 h-3 mr-1" /> Edit
                            </Button>
                            <Button onClick={() => handleDeleteUser(user.id, user.username)} variant="outline" className="border-[#a05a50]/20 bg-card/50 text-[#a05a50] hover:bg-[#a05a50]/10 h-7 text-[10px] px-2.5">
                              <Trash2 className="w-3 h-3 mr-1" /> Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}

          {activeTab === 'tasks' && (
            <div className="w-full space-y-6">
              {/* SUB-NAVBAR FOR TASKS */}
              <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-1 gap-1 max-w-md mx-auto mb-8 mt-2">
                {[
                  { id: 'assign', label: 'Assign Tasks', icon: ListTodo },
                  { id: 'review', label: 'Review Center', icon: ClipboardCheck },
                  { id: 'history', label: 'Task History', icon: History }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setTaskSubTab(tab.id as any)}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold uppercase tracking-wider rounded transition-all duration-300 ${
                      taskSubTab === tab.id 
                        ? 'bg-card border border-border shadow-sm text-foreground' 
                        : 'text-muted-foreground opacity-60 hover:opacity-100'
                    }`}
                  >
                    <tab.icon className="w-4 h-4"/> {tab.label}
                  </button>
                ))}
              </div>

              {taskSubTab === 'review' && (
            <div className="space-y-8">
              <div className="border-b border-border pb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-foreground tracking-tight">Review Center</h2>
                  <p className="text-sm text-muted-foreground mt-1">Review pending work submitted by the team.</p>
                </div>
                <ClipboardCheck className="w-8 h-8 text-[#3a3530]" />
              </div>

              <div className="flex flex-col sm:flex-row gap-4 bg-card p-2 rounded-md border border-border">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search pending reviews by task or dev..." value={searchReview} onChange={(e) => setSearchReview(e.target.value)} className="w-full pl-9 bg-transparent border-none focus-visible:ring-0 text-foreground placeholder:text-muted-foreground/70 h-10" />
                </div>
                <div className="w-px bg-border hidden sm:block"></div>
                <div className="w-full sm:w-48 flex items-center gap-2 px-2">
                  <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
                  <Select value={devFilterReview} onValueChange={setDevFilterReview}>
                    <SelectTrigger className="w-full border-none bg-transparent focus:ring-0 text-foreground/80 h-10">
                      <SelectValue placeholder="Filter by Developer" />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border text-foreground/90 rounded-md">
                      <SelectItem value="All">All Developers</SelectItem>
                      {users.filter(u => u.role !== 'Admin' && u.role !== 'Tester').map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <AnimatePresence mode="wait">
                {filteredReviewTasks.length === 0 ? (
                  <motion.div key="empty" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="py-24 flex flex-col items-center justify-center text-center border border-dashed border-border rounded-md bg-card/20">
                    <div className="w-16 h-16 bg-card rounded-md flex items-center justify-center mb-4 border border-border"><ClipboardCheck className="w-6 h-6 text-muted-foreground" /></div>
                    <h3 className="text-lg font-medium text-foreground/80">All Caught Up</h3>
                    <p className="text-muted-foreground/70 text-sm mt-2 max-w-xs">There are no tasks pending review right now.</p>
                  </motion.div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                    {filteredReviewTasks.map(task => {
                      const devName = users.find(u => u.id === task.devId)?.username || 'Unknown Dev';
                      return (
                        <div key={task.id}>
                          <ReviewCard task={task} devName={devName} onApprove={() => handleApprove(task.id)} onReject={(msg) => handleReject(task.id, msg)} onDownload={handleDownload} renderPriorityBadge={renderPriorityBadge}/>
                        </div>
                      );
                    })}
                  </div>
                )}
              </AnimatePresence>
            </div>
          )}

              {taskSubTab === 'assign' && (
            <div className="space-y-8">
              <div className="flex justify-between items-end border-b border-border pb-6">
                <div>
                  <h2 className="text-2xl font-bold text-foreground tracking-tight">Active Workflow</h2>
                  <p className="text-sm text-muted-foreground mt-1">Assign new tasks and monitor active assignments.</p>
                </div>
                <div className="flex bg-card p-1 rounded-md border border-border">
                  <button onClick={() => setIsAddingTask(false)} className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${!isAddingTask ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>Active Tasks</button>
                  <button onClick={() => setIsAddingTask(true)} className={`flex items-center px-4 py-2 text-sm font-medium rounded-md transition-all ${isAddingTask ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}><Plus className="w-4 h-4 mr-1"/> New Task</button>
                </div>
              </div>

              <AnimatePresence>
                {isAddingTask && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="overflow-hidden">
                    <div className="p-8 bg-card border border-border rounded-md space-y-6 mb-8 ">
                      <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">Task Title</label>
                          <Input value={newTask.title} onChange={e => setNewTask({...newTask, title: e.target.value})} placeholder="Task Title" className="bg-background border-border text-foreground rounded-md h-11" />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">Deadline</label>
                          <Input type="date" value={newTask.dueDate} onChange={e => setNewTask({...newTask, dueDate: e.target.value})} className="bg-background border-border text-foreground/80 rounded-md h-11" />
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">Priority Level</label>
                          <Select value={newTask.priority} onValueChange={(val) => setNewTask({...newTask, priority: val})}>
                            <SelectTrigger className="w-full h-11 bg-background border-border text-foreground rounded-md">
                              <SelectValue placeholder="Priority" />
                            </SelectTrigger>
                            <SelectContent className="bg-card border-border text-foreground rounded-md">
                              <SelectItem value="Low">Low Priority</SelectItem>
                              <SelectItem value="Medium">Medium Priority</SelectItem>
                              <SelectItem value="High">High Priority</SelectItem>
                              <SelectItem value="Critical" className="text-[#a05a50] font-bold focus:bg-[#a05a50]/10">Critical (Urgent)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">Assign To</label>
                          <Select value={newTask.devId} onValueChange={(val) => setNewTask({...newTask, devId: val})}>
                            <SelectTrigger className="w-full h-11 bg-background border-border text-foreground rounded-md">
                              <SelectValue placeholder="Select team member" />
                            </SelectTrigger>
                            <SelectContent className="bg-card border-border text-foreground rounded-md">
                              <SelectItem value="none" className="hidden">Select team member</SelectItem>
                              {users.filter(u => u.role !== 'Admin' && u.role !== 'Tester').map(u => <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">Instructions</label>
                        <Input value={newTask.description} onChange={e => setNewTask({...newTask, description: e.target.value})} placeholder="Provide clear details for the developer..." className="bg-background border-border text-foreground rounded-md h-11" />
                      </div>
                      
                      <div className="space-y-2 pt-2">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">Attachments</label>
                        <div className="flex flex-col gap-3">
                          <div className="flex gap-3">
                            <Button onClick={() => handleAttachFile('video')} variant="outline" className="border-border bg-background hover:bg-[#3a3530] h-11 px-6 rounded-md"><Video className="w-4 h-4 mr-2 text-muted-foreground" /> Attach Video</Button>
                            <Button onClick={() => handleAttachFile('file')} variant="outline" className="border-border bg-background hover:bg-[#3a3530] h-11 px-6 rounded-md"><FileText className="w-4 h-4 mr-2 text-muted-foreground" /> Attach File</Button>
                          </div>
                        </div>
                        {newTask.adminFiles.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-3">
                            {newTask.adminFiles.map((f, i) => (
                              <span key={i} className="text-[11px] font-medium text-foreground/80 bg-[#3a3530] px-3 py-1.5 rounded-full flex items-center border border-[#8c8279]/30">
                                {f.type === 'video' ? <Video className="w-3 h-3 mr-1.5 text-muted-foreground"/> : <FileText className="w-3 h-3 mr-1.5 text-muted-foreground"/>} {f.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      
                      <div className="pt-6 border-t border-border flex justify-end">
                        <Button onClick={handleCreateTask} className="bg-foreground text-background rounded-md px-8 h-10 font-bold hover:bg-foreground/90 transition-all">Dispatch Task</Button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {!isAddingTask && (
                <div className="space-y-8">
                  <div className="flex flex-col sm:flex-row gap-4 bg-card p-2 rounded-md border border-border">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search tasks by title or dev name..." value={searchActive} onChange={(e) => setSearchActive(e.target.value)} className="w-full pl-9 bg-transparent border-none focus-visible:ring-0 text-foreground placeholder:text-muted-foreground/70 h-10" />
                </div>
                <div className="w-px bg-border hidden sm:block"></div>
                <div className="w-full sm:w-48 flex items-center gap-2 px-2">
                  <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
                  <Select value={statusFilterActive} onValueChange={setStatusFilterActive}>
                    <SelectTrigger className="w-full border-none bg-transparent focus:ring-0 text-foreground/80 h-10">
                      <SelectValue placeholder="Filter by Status" />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border text-foreground/90 rounded-md">
                      <SelectItem value="All">All Statuses</SelectItem>
                      <SelectItem value="Todo">Todo</SelectItem>
                      <SelectItem value="In Progress">In Progress</SelectItem>
                      <SelectItem value="Needs Revision">Needs Revision</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {filteredActiveTasks.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-md">
                  No active tasks match your filters.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                  {filteredActiveTasks.map(task => {
                    const isExpanded = expandedActiveTaskId === task.id;
                    return (
                      <div key={task.id} className={`rounded-md border transition-colors duration-300 overflow-hidden ${isExpanded ? 'bg-card border-[#8c8279]/30' : 'bg-card border-border hover:bg-card'}`}>
                        <div onClick={() => setExpandedActiveTaskId(isExpanded ? null : task.id)} className="group relative p-4 flex justify-between items-center transition-all duration-300 cursor-pointer select-none">
                          <div>
                            <p className="font-semibold text-foreground group-hover:text-foreground transition-colors flex items-center">
                              {task.title}
                              {renderPriorityBadge(task.priority)}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-3">
                              <span><span className="text-muted-foreground/70">Dev:</span> {users.find(u => u.id === task.devId)?.username}</span>
                              <span><span className="text-muted-foreground/70">Due:</span> {task.dueDate}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wide border
                              ${task.status === 'Needs Revision' ? 'bg-[#a05a50]/10 text-[#a05a50] border-[#a05a50]/20' : 
                                task.status === 'In Progress' ? 'bg-[#7a8da0]/10 text-[#7a8da0] border-[#7a8da0]/20' : 
                                task.status === 'In Review' ? 'bg-[#8a8da0]/10 text-[#8a8da0] border-[#8a8da0]/20' : 
                                'bg-card text-muted-foreground border-border'}
                            `}>{task.status}</span>
                            {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />}
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="border-t border-border bg-background">
                              <div className="p-6 space-y-6">
                                <div>
                                  <h4 className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-2">Instructions Given</h4>
                                  <p className="text-sm text-foreground/80 leading-relaxed">{task.description}</p>
                                </div>

                                {task.devFiles && task.devFiles.length > 0 && (
                                  <div>
                                    <h4 className="text-[10px] font-bold uppercase text-[#7a9e7e]/70 tracking-wide mb-3 mt-4">Developer Progress Uploads</h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      {task.devFiles.map((f:any, i:number) => (
                                        <div key={i} onClick={() => f.url && window.open(f.url, '_blank')} className="flex items-center justify-between bg-card border border-border p-3 rounded-md cursor-pointer hover:border-[#8c8279]/30 hover:bg-[#3a3530] transition-colors group">
                                          <div className="flex items-center gap-3 text-xs font-medium text-foreground/80">
                                            {f.type === 'video' ? <Video className="w-4 h-4 text-[#7a9e7e]" /> : <FileText className="w-4 h-4 text-[#7a9e7e]" />} {f.name}
                                          </div>
                                          {f.url && <Download className="w-4 h-4 text-muted-foreground/70 group-hover:text-foreground transition-colors" />}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {['Todo', 'In Progress', 'Needs Revision'].includes(task.status) && (
                                  <div className="bg-[#7a8da0]/10 border border-[#7a8da0]/20 rounded-md p-4 mt-4">
                                    <h4 className="text-[10px] font-bold uppercase text-[#7a8da0] tracking-wide mb-3 flex items-center gap-2"><Bell className="w-3 h-3"/> Ping Developer for Progress</h4>
                                    <div className="flex gap-3">
                                      <Input 
                                        value={pingMessage} 
                                        onChange={e => setPingMessage(e.target.value)} 
                                        placeholder="Progress check message..." 
                                        className="flex-1 bg-card border-[#7a8da0]/20 text-foreground/90 h-10 focus-visible:ring-1 focus-visible:ring-[#7a8da0]/30" 
                                      />
                                      <Button onClick={() => handlePingDev(task.id)} className="bg-[#7a8da0]/40 text-foreground hover:bg-[#7a8da0]/50 h-10 px-6 font-semibold">Send Request</Button>
                                    </div>
                                    {task.progressMessage && (
                                      <p className="text-xs text-[#7a8da0]/80 mt-3 italic flex items-center gap-2">✓ Ping currently active: "{task.progressMessage}"</p>
                                    )}
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
                </div>
              )}
            </div>
          )}

              {taskSubTab === 'history' && (
            <div className="space-y-6">
               <div className="border-b border-border pb-6 mb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-foreground tracking-tight">Task Archive</h2>
                  <p className="text-sm text-muted-foreground mt-1">Review and download assets from completed assignments.</p>
                </div>
                <Archive className="w-8 h-8 text-[#3a3530]" />
              </div>

              <div className="flex flex-col sm:flex-row gap-4 bg-card p-2 rounded-md border border-border mb-8">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search history by task or dev..." value={searchHistory} onChange={(e) => setSearchHistory(e.target.value)} className="w-full pl-9 bg-transparent border-none focus-visible:ring-0 text-foreground placeholder:text-muted-foreground/70 h-10" />
                </div>
                <div className="w-px bg-border hidden sm:block"></div>
                <div className="w-full sm:w-56 flex items-center gap-2 px-2">
                  <Users className="w-4 h-4 text-muted-foreground shrink-0" />
                  <Select value={devFilterHistory} onValueChange={setDevFilterHistory}>
                    <SelectTrigger className="w-full border-none bg-transparent focus:ring-0 text-foreground/80 h-10">
                      <SelectValue placeholder="All Developers" />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border text-foreground/90 rounded-md">
                      <SelectItem value="All">All Developers</SelectItem>
                      {users.filter(u => u.role !== 'Admin' && u.role !== 'Tester').map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {filteredHistoryTasks.length === 0 ? (
                <div className="text-center py-20 text-muted-foreground/70 border border-dashed border-border rounded-md">
                  No completed tasks match your search criteria.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                  {filteredHistoryTasks.map(task => {
                    const isExpanded = expandedTaskId === task.id;
                    return (
                      <div key={task.id} className={`rounded-md border transition-colors duration-300 overflow-hidden ${isExpanded ? 'bg-card border-[#8c8279]/30' : 'bg-card border-border hover:bg-card'}`}>
                        <div onClick={() => setExpandedTaskId(isExpanded ? null : task.id)} className="p-5 flex justify-between items-center cursor-pointer select-none group">
                          <div>
                            <p className="font-bold text-foreground group-hover:text-foreground transition-colors flex items-center">
                              {task.title}
                              {renderPriorityBadge(task.priority)}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1 flex gap-4"><span>Completed by: <span className="text-muted-foreground">{users.find(u => u.id === task.devId)?.username}</span></span></p>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wide bg-[#7a9e7e]/10 text-[#7a9e7e] border border-[#7a9e7e]/20">Completed</span>
                            {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />}
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="px-5 pb-5 border-t border-border mt-2 pt-4">
                              <p className="text-sm text-muted-foreground mb-6 leading-relaxed max-w-3xl">{task.description}</p>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                  <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-3 block">Your Reference Files</span>
                                  <div className="space-y-2">
                                    {task.adminFiles && task.adminFiles.length > 0 ? task.adminFiles.map((f:any, i:number) => (
                                      <div key={i} onClick={() => handleDownload(f.name, f.url)} className="flex items-center justify-between bg-background border border-border p-2.5 rounded-md cursor-pointer hover:border-[#8c8279]/30 hover:bg-card transition-all group">
                                        <div className="flex items-center gap-2 text-xs font-medium text-foreground/80">
                                          {f.type === 'video' ? <Video className="w-4 h-4 text-muted-foreground" /> : <FileText className="w-4 h-4 text-muted-foreground" />} {f.name}
                                        </div>
                                        <Download className="w-4 h-4 text-muted-foreground/70 group-hover:text-foreground transition-colors" />
                                      </div>
                                    )) : <span className="text-xs text-muted-foreground/70 italic">No references attached.</span>}
                                  </div>
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold uppercase text-[#7a9e7e]/70 tracking-wide mb-3 block">Final Delivered Assets</span>
                                  <div className="space-y-2">
                                    {task.devFiles && task.devFiles.length > 0 ? task.devFiles.map((f:any, i:number) => (
                                      <div key={i} onClick={() => handleDownload(f.name, f.url)} className="flex items-center justify-between bg-[#7a9e7e]/10 border border-[#7a9e7e]/15 p-2.5 rounded-md cursor-pointer hover:border-[#7a9e7e]/30 hover:bg-[#7a9e7e]/15 transition-all group">
                                        <div className="flex items-center gap-2 text-xs font-medium text-[#7a9e7e]">
                                          <FileText className="w-4 h-4 text-[#7a9e7e]/70" /> {f.name}
                                        </div>
                                        <Download className="w-4 h-4 text-[#7a9e7e]/50 group-hover:text-[#7a9e7e] transition-colors" />
                                      </div>
                                    )) : <span className="text-xs text-muted-foreground/70 italic">Dev didn't upload files (External link used).</span>}
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
              )}
            </div>
          )}

          {activeTab === 'tester_center' && (
            <div className="w-full space-y-6">
              {/* SUB-NAVBAR FOR TESTER CENTER */}
              <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-1 gap-1 max-w-[300px] mx-auto mb-8 mt-2">
                {[
                  { id: 'bugs', label: 'QA Center', icon: Bug },
                  { id: 'feedback', label: 'Feedback Desk', icon: Inbox }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setTesterSubTab(tab.id as any)}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold uppercase tracking-wider rounded transition-all duration-300 ${
                      testerSubTab === tab.id 
                        ? 'bg-card border border-border shadow-sm text-foreground' 
                        : 'text-muted-foreground opacity-60 hover:opacity-100'
                    }`}
                  >
                    <tab.icon className="w-4 h-4"/> {tab.label}
                  </button>
                ))}
              </div>

              {testerSubTab === 'bugs' && (
            <div className="max-w-[1600px] mx-auto space-y-10 p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-card flex items-center justify-center border border-border"><Bug className="w-4 h-4 text-[#a05a50]"/></span> 
                    Tester Bug Reports
                  </h2>
                  <p className="text-xs text-muted-foreground mt-2">Manage bugs and feedback from Quality Assurance testers.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                  <div className="flex flex-wrap bg-card/50 p-1 border border-border rounded-md w-full sm:w-auto">
                    {['All', 'Open', 'Fixed Pending to test', 'Fixed'].map(stat => (
                      <button key={stat} onClick={() => setFilterStatusBugs(stat)} className={`flex-1 sm:flex-initial px-4 py-1.5 rounded-md text-sm font-bold transition-all ${filterStatusBugs === stat ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>{stat}</button>
                    ))}
                  </div>
                  <div className="relative flex-1 sm:flex-initial w-full sm:w-auto">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input value={searchQueryBugs} onChange={e=>setSearchQueryBugs(e.target.value)} placeholder="Search reports..." className="pl-9 bg-card/50 border-border text-sm h-10 w-full sm:w-48 focus-visible:ring-1 focus-visible:ring-[#8c8279]/30" />
                  </div>
                  <select value={filterSeverityBugs} onChange={e=>setFilterSeverityBugs(e.target.value)} className="bg-card/50 border border-border rounded-md text-sm h-10 px-3 text-foreground/80 focus:outline-none w-full sm:w-auto">
                    <option value="All">All Severities</option>
                    <option value="Minor">Minor</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Major">Major</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              {bugReports.filter(bug => {
                if (bug.type === 'Feedback') return false;
                if (filterSeverityBugs !== 'All' && bug.severity !== filterSeverityBugs) return false;
                if (searchQueryBugs && !bug.title.toLowerCase().includes(searchQueryBugs.toLowerCase())) return false;
                if (filterStatusBugs === 'Open' && (bug.status === 'Fixed' || bug.status === 'Fixed Pending to test')) return false;
                if (filterStatusBugs === 'Fixed Pending to test' && bug.status !== 'Fixed Pending to test') return false;
                if (filterStatusBugs === 'Fixed' && bug.status !== 'Fixed') return false;
                return true;
              }).length === 0 ? (
                 <div className="text-center py-16 text-muted-foreground/70 border border-dashed border-border rounded-md bg-card/20">
                   No bug reports found.
                 </div>
              ) : (
                <div className="space-y-4">
                  {bugReports.filter(bug => {
                    if (bug.type === 'Feedback') return false;
                    if (filterSeverityBugs !== 'All' && bug.severity !== filterSeverityBugs) return false;
                    if (searchQueryBugs && !bug.title.toLowerCase().includes(searchQueryBugs.toLowerCase())) return false;
                    if (filterStatusBugs === 'Open' && (bug.status === 'Fixed' || bug.status === 'Fixed Pending to test')) return false;
                    if (filterStatusBugs === 'Fixed Pending to test' && bug.status !== 'Fixed Pending to test') return false;
                    if (filterStatusBugs === 'Fixed' && bug.status !== 'Fixed') return false;
                    return true;
                  }).sort((a, b) => {
                    const sevMap: any = { Critical: 4, Major: 3, Moderate: 2, Minor: 1 };
                    const aSev = sevMap[a.severity] || 0;
                    const bSev = sevMap[b.severity] || 0;
                    if (aSev !== bSev) return bSev - aSev;
                    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                  }).map(bug => {
                    const isExpanded = expandedBugId === bug.id;
                    const reporterName = users.find(u => u.id === bug.reporterId)?.username || 'Unknown Tester';
                    return (
                      <div key={bug.id} className={`rounded-md border transition-all duration-300 overflow-hidden ${isExpanded ? 'bg-card border-[#8c8279]/30' : 'bg-card/50 border-border/50 hover:bg-card/80 hover:border-[#8c8279]/30'}`}>
                        <div onClick={() => setExpandedBugId(isExpanded ? null : bug.id)} className="group p-5 flex flex-col md:flex-row md:items-center justify-between cursor-pointer select-none gap-4">
                          <div className="flex items-center gap-4">
                            <div className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${bug.type === 'Bug' ? 'bg-[#a05a50]/10 text-[#a05a50]' : 'bg-[#7a8da0]/10 text-[#7a8da0]'}`}>
                              {bug.type === 'Bug' ? <Bug className="w-5 h-5"/> : <Lightbulb className="w-5 h-5"/>}
                            </div>
                            <div>
                              <h3 className="font-bold text-foreground group-hover:text-foreground transition-colors">{bug.title}</h3>
                              <p className="text-xs text-muted-foreground mt-1">Reported by: <span className="font-bold text-[#a05a50]">{reporterName}</span> • {new Date(bug.createdAt).toLocaleDateString()}</p>
                            </div>
                          </div>
                          <div className="flex flex-col md:flex-row items-start md:items-center justify-between md:justify-end gap-3 md:gap-6 w-full md:w-auto pl-14 md:pl-0 mt-2 md:mt-0">
                            <div className="flex gap-2">
                              {bug.severity && <span className="text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wide bg-[#a05a50]/10 text-[#a05a50] border border-[#a05a50]/15">{bug.severity}</span>}
                              {bug.platform && <span className="text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wide bg-[#7a8da0]/10 text-[#7a8da0] border border-[#7a8da0]/15">{bug.platform}</span>}
                            </div>
                            <div className="flex items-center gap-6">
                              <Select 
                                value={bug.status} 
                                onValueChange={async (val) => {
                                  if (val === 'Not a Bug' && currentUser && currentUser.username && currentUser.username.toLowerCase() === 'gekkoph') {
                                    const reason = prompt("Enter the reason for marking this report as 'Not a Bug' (this will permanently delete all files and records of this bug, and notify the tester):");
                                    if (reason === null) return; // cancel
                                    
                                    toast.loading("Permanently deleting report files and records...");
                                    
                                    // 1. Delete associated files in storage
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
                                    
                                    // 2. Delete database record
                                    await deleteBugReport(bug.id);
                                    setBugReports(prev => prev.filter(b => b.id !== bug.id));
                                    
                                    // 3. Send system notification DM to the tester
                                    const msgObj = {
                                      senderId: currentUser.id,
                                      senderName: currentUser.username,
                                      senderRole: currentUser.role,
                                      text: `System Alert: Your bug report "${bug.title}" was marked "Not a Bug" by gekkoph and has been permanently removed. Reason: ${reason || 'No specific reason provided.'}`,
                                      receiverId: bug.reporterId,
                                      imageUrl: null
                                    };
                                    await sendMessageDB(msgObj);
                                    
                                    toast.dismiss();
                                    toast.success("Bug report deleted and tester notified successfully.");
                                    return;
                                  }

                                  const logText = `${currentUser.username} changed status to ${val}`;
                                  const updatedComments = appendComment(bug.adminComment, logText, 'System', 'Log');
                                  await updateBugReport(bug.id, { 
                                    status: val,
                                    adminComment: updatedComments,
                                    adminId: currentUser.id
                                  });
                                  setBugReports(prev => prev.map(b => b.id === bug.id ? {
                                    ...b,
                                    status: val,
                                    adminComment: updatedComments,
                                    adminId: currentUser.id
                                  } : b));
                                  toast.success(`Bug status changed to ${val}`);
                                }}
                              >
                                <SelectTrigger onClick={(e)=>e.stopPropagation()} className="h-8 w-36 text-[10px] uppercase font-bold tracking-wide bg-background border-border rounded-md">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-background border-border text-foreground">
                                  <SelectItem value="New">New</SelectItem>
                                  <SelectItem value="Reopened">Reopened</SelectItem>
                                  <SelectItem value="In Progress">In Progress</SelectItem>
                                  <SelectItem value="Fixed Pending to test">On Testing</SelectItem>
                                  <SelectItem value="Not a Bug">Not a Bug</SelectItem>
                                  <SelectItem value="Fixed">Fixed</SelectItem>
                                </SelectContent>
                              </Select>
                              {isExpanded ? <ChevronUp className="w-5 h-5 text-muted-foreground hidden md:block" /> : <ChevronDown className="w-5 h-5 text-muted-foreground group-hover:text-foreground/80 transition-colors hidden md:block" />}
                            </div>
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="border-t border-border bg-background/50">
                              <div className="p-6 space-y-6 md:pl-[4.5rem]">
                                
                                <div>
                                  <h4 className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-2">Description</h4>
                                  <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap">{bug.description}</p>
                                </div>

                                {bug.files && bug.files.length > 0 && (
                                  <div>
                                    <h4 className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-3">Attachments</h4>
                                    <div className="flex flex-wrap gap-3">
                                      {bug.files.map((f:any, i:number) => (
                                        <div key={i} onClick={() => f.url && window.open(f.url, '_blank')} className="flex items-center gap-3 bg-card border border-border p-2.5 rounded-md cursor-pointer hover:border-[#8c8279]/30 transition-colors">
                                          {f.type === 'video' ? <Video className="w-4 h-4 text-muted-foreground" /> : <FileText className="w-4 h-4 text-muted-foreground" />} 
                                          <span className="text-xs font-medium text-foreground/80">{f.name}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="pt-4 border-t border-border/50 mt-4">
                                  <h4 className="text-[10px] font-bold uppercase text-[#b8956a] tracking-wide mb-2">Leave a Comment (visible to Tester)</h4>
                                  <div className="flex gap-2">
                                    <Input 
                                      placeholder="Leave feedback or instructions..." 
                                      className="bg-card border-border text-sm h-10 rounded-md flex-1"
                                      value={bugComment}
                                      onChange={(e)=>setBugComment(e.target.value)}
                                    />
                                    <Button 
                                      onClick={async ()=>{
                                        if(!bugComment.trim()) return;
                                        const updatedComments = appendComment(bug.adminComment, bugComment, currentUser.username, currentUser.role);
                                        await updateBugReport(bug.id, { adminComment: updatedComments, adminId: currentUser.id });
                                        setBugReports(prev => prev.map(b => b.id === bug.id ? {
                                          ...b,
                                          adminComment: updatedComments,
                                          adminId: currentUser.id
                                        } : b));
                                        setBugComment("");
                                        toast.success("Comment added");
                                      }} 
                                      className="h-10 bg-[#3a3530] hover:bg-[#3a3530] text-foreground rounded-md"
                                    >
                                      Save
                                    </Button>
                                  </div>
                                  {(() => {
                                    const commentsList = parseComments(bug.adminComment);
                                    if (commentsList.length === 0) return null;
                                    return (
                                      <div className="mt-4 space-y-2">
                                        <h4 className="text-[10px] font-bold uppercase text-[#b8956a] tracking-wide mb-2">History & Comments</h4>
                                        <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                                          {commentsList.map((c: any, index: number) => {
                                            const isSystem = c.role === 'Log';
                                            return (
                                              <div key={index} className={`p-3 rounded-md border text-xs leading-relaxed ${
                                                isSystem 
                                                  ? 'bg-[#7a8da0]/5 border-[#7a8da0]/10 text-muted-foreground' 
                                                  : c.role === 'Admin' || c.role === 'Developer'
                                                    ? 'bg-[#b8956a]/10 border-[#b8956a]/20 text-foreground'
                                                    : 'bg-card border-border text-foreground'
                                              }`}>
                                                <div className="flex justify-between items-center mb-1 gap-2">
                                                  <span className="font-bold flex items-center gap-1.5 text-foreground">
                                                    {c.user} 
                                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-muted-foreground/15 font-semibold text-muted-foreground uppercase">{c.role}</span>
                                                  </span>
                                                  <span className="text-[9px] text-muted-foreground">{c.date ? new Date(c.date).toLocaleString() : ''}</span>
                                                </div>
                                                <p className={isSystem ? 'italic text-muted-foreground/80' : 'text-foreground/90'}>{c.text}</p>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>

                                <div className="pt-4 border-t border-border/50 mt-4">
                                  {deleteBugId === bug.id ? (
                                    <div className="bg-[#a05a50]/10 border border-[#a05a50]/20 p-4 rounded-md flex flex-col gap-3">
                                      <h4 className="text-xs font-bold text-[#a05a50]">Why are you deleting this report?</h4>
                                      <p className="text-[10px] text-[#a05a50]/80 mb-1">This will delete the report and send an automatic chat message to the tester.</p>
                                      <textarea value={deleteReason} onChange={e=>setDeleteReason(e.target.value)} placeholder="Reason for deletion..." className="w-full h-20 bg-background border border-border rounded-md p-3 text-sm text-foreground focus:outline-none focus:border-[#a05a50]/50 resize-none" />
                                      <div className="flex items-center justify-end gap-3 mt-2">
                                        <Button onClick={() => { setDeleteBugId(null); setDeleteReason(""); }} variant="ghost" className="text-muted-foreground hover:text-foreground hover:bg-[#3a3530] h-8 text-xs">Cancel</Button>
                                        <Button onClick={async () => {
                                          if (!deleteReason.trim()) return toast.warning("Please provide a reason.");
                                          toast.loading("Deleting bug report...");
                                          await deleteBugReport(bug.id);
                                          setBugReports(prev => prev.filter(b => b.id !== bug.id));
                                          
                                          const msgObj = { 
                                            senderId: currentUser.id, 
                                            senderName: currentUser.username, 
                                            senderRole: currentUser.role, 
                                            text: `System Alert: Your bug report "${bug.title}" was removed by an Administrator. Reason: ${deleteReason}`, 
                                            receiverId: bug.reporterId, 
                                            imageUrl: null 
                                          };
                                          await sendMessageDB(msgObj);
                                          
                                          setDeleteBugId(null);
                                          setDeleteReason("");
                                          toast.dismiss();
                                          toast.success("Report deleted and tester notified.");
                                        }} className="bg-[#a05a50] hover:bg-[#a05a50]/90 text-foreground font-bold h-8 text-xs">Delete & Notify</Button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex justify-end">
                                      <Button onClick={() => setDeleteBugId(bug.id)} variant="ghost" className="text-muted-foreground hover:text-[#a05a50] hover:bg-[#a05a50]/10 text-xs h-8">
                                        <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete Report
                                      </Button>
                                    </div>
                                  )}
                                </div>

                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

              {testerSubTab === 'feedback' && (() => {
            const pendingFeedback = bugReports.filter(b => b.type === 'Feedback');
            const filteredFeedback = pendingFeedback.filter(fb => {
              const matchSearch = !feedbackSearch || fb.title.toLowerCase().includes(feedbackSearch.toLowerCase()) || fb.description?.toLowerCase().includes(feedbackSearch.toLowerCase());
              const matchStatus = feedbackFilter === 'All' || (feedbackFilter === 'Pending' && fb.status === 'New') || (feedbackFilter === 'Accepted' && fb.status === 'Fixed Pending to test') || (feedbackFilter === 'Rejected' && fb.status === 'Fixed');
              return matchSearch && matchStatus;
            });
            return (
              <div className="max-w-[1600px] mx-auto space-y-8 p-6">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-card flex items-center justify-center border border-border">
                        <Inbox className="w-4 h-4 text-[#7a8da0]"/>
                      </span>
                      Feedback Desk
                      {pendingFeedback.filter(b => b.status === 'New').length > 0 && (
                        <span className="ml-1 px-2 py-0.5 rounded-full bg-[#7a8da0]/20 text-[#7a8da0] text-[11px] font-bold border border-[#7a8da0]/30">
                          {pendingFeedback.filter(b => b.status === 'New').length} new
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-2">Review suggestions and feature ideas submitted by testers. Accept to share team-wide or reject with a reason.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                    <div className="flex bg-card/50 p-1 border border-border rounded-md w-full sm:w-auto">
                      {['Pending', 'Accepted', 'Rejected', 'All'].map(f => (
                        <button key={f} onClick={() => setFeedbackFilter(f)} className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-md text-xs font-bold transition-all ${feedbackFilter === f ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>{f}</button>
                      ))}
                    </div>
                    <div className="relative flex-1 sm:flex-initial w-full sm:w-auto">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input value={feedbackSearch} onChange={e => setFeedbackSearch(e.target.value)} placeholder="Search feedback..." className="pl-9 bg-card/50 border-border text-sm h-10 w-full sm:w-48 focus-visible:ring-1 focus-visible:ring-[#8c8279]/30" />
                    </div>
                  </div>
                </div>

                {filteredFeedback.length === 0 ? (
                  <div className="text-center py-20 text-muted-foreground/60 border border-dashed border-border rounded-md bg-card/20 flex flex-col items-center gap-3">
                    <MessageSquareDashed className="w-10 h-10 opacity-30" />
                    <p className="text-sm">{feedbackFilter === 'Pending' ? 'No pending feedback. Testers haven\'t submitted any yet.' : 'No feedback matches your current filter.'}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredFeedback.map(fb => {
                      const reporterName = users.find(u => u.id === fb.reporterId)?.username || 'Unknown';
                      const isPending = fb.status === 'New';
                      const isAccepted = fb.status === 'Fixed Pending to test';
                      return (
                        <div key={fb.id} className="bg-card/50 border border-border rounded-md p-5 space-y-4 hover:border-[#7a8da0]/40 transition-colors">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#3a3530] border border-[#8c8279]/30 flex items-center justify-center text-xs font-bold text-foreground/80 shrink-0">
                                {getInitials(reporterName)}
                              </div>
                              <div>
                                <p className="font-semibold text-sm text-foreground">{fb.title}</p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">by <span className="text-foreground/70 font-medium">{reporterName}</span> · {fb.createdAt ? new Date(fb.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</p>
                              </div>
                            </div>
                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${isPending ? 'text-[#b8956a] bg-[#b8956a]/10 border-[#b8956a]/20' : isAccepted ? 'text-[#7a9e7e] bg-[#7a9e7e]/10 border-[#7a9e7e]/20' : 'text-muted-foreground bg-card border-border'}`}>
                              {isPending ? 'Pending Review' : isAccepted ? 'Accepted' : 'Rejected'}
                            </span>
                          </div>

                          <p className="text-sm text-muted-foreground leading-relaxed pl-12">{fb.description}</p>

                          {fb.adminComment && !isPending && (
                            <div className={`ml-12 border rounded-md p-3 text-xs ${isAccepted ? 'bg-[#7a9e7e]/10 border-[#7a9e7e]/20 text-[#7a9e7e]' : 'bg-[#a05a50]/10 border-[#a05a50]/20 text-[#a05a50]'}`}>
                              <span className="font-bold">{isAccepted ? '✅ Admin note:' : '❌ Rejection reason:'}</span> {fb.adminComment}
                            </div>
                          )}

                          {isPending && (
                            rejectFeedbackId === fb.id ? (
                              <div className="ml-12 bg-[#a05a50]/10 border border-[#a05a50]/20 p-4 rounded-md space-y-3">
                                <h4 className="text-xs font-bold text-[#a05a50]">Rejection Reason</h4>
                                <p className="text-[10px] text-[#a05a50]/80">This will delete the feedback and send a private message to the tester explaining why.</p>
                                <textarea
                                  value={rejectFeedbackReason}
                                  onChange={e => setRejectFeedbackReason(e.target.value)}
                                  placeholder="Rejection reason..."
                                  className="w-full h-20 bg-background border border-border rounded-md p-3 text-sm text-foreground focus:outline-none focus:border-[#a05a50]/50 resize-none"
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <Button onClick={() => { setRejectFeedbackId(null); setRejectFeedbackReason(''); }} variant="ghost" className="text-muted-foreground hover:text-foreground hover:bg-[#3a3530] h-8 text-xs">Cancel</Button>
                                  <Button onClick={async () => {
                                    if (!rejectFeedbackReason.trim()) return toast.warning('Please provide a rejection reason.');
                                    toast.loading('Rejecting feedback...');
                                    await deleteBugReport(fb.id);
                                    setBugReports(prev => prev.filter(b => b.id !== fb.id));
                                    const msgObj = {
                                      senderId: currentUser.id,
                                      senderName: currentUser.username,
                                      senderRole: currentUser.role,
                                      text: `Feedback Review: Your suggestion "${fb.title}" was reviewed and not accepted at this time. Reason: ${rejectFeedbackReason}`,
                                      receiverId: fb.reporterId,
                                      imageUrl: null
                                    };
                                    await sendMessageDB(msgObj);
                                    setRejectFeedbackId(null);
                                    setRejectFeedbackReason('');
                                    toast.dismiss();
                                    toast.error('Feedback rejected and tester notified.');
                                  }} className="bg-[#a05a50] hover:bg-[#a05a50]/90 text-foreground font-bold h-8 text-xs">Reject & Notify</Button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-2 pl-12">
                                <Button
                                  onClick={() => setRejectFeedbackId(fb.id)}
                                  variant="ghost"
                                  className="text-muted-foreground hover:text-[#a05a50] hover:bg-[#a05a50]/10 text-xs h-8"
                                >
                                  <ThumbsDown className="w-3.5 h-3.5 mr-1.5" /> Reject
                                </Button>
                                <Button
                                  onClick={async () => {
                                    toast.loading('Accepting feedback...');
                                    await updateBugReport(fb.id, { status: 'Fixed Pending to test', adminComment: `Accepted by ${currentUser.username}`, adminId: currentUser.id });
                                    setBugReports(prev => prev.map(b => b.id === fb.id ? { ...b, status: 'Fixed Pending to test', adminComment: `Accepted by ${currentUser.username}`, adminId: currentUser.id } : b));
                                    const msgObj = {
                                      senderId: currentUser.id,
                                      senderName: currentUser.username,
                                      senderRole: currentUser.role,
                                      text: `Feedback Accepted: Your suggestion "${fb.title}" has been accepted and will be shared with the development team!`,
                                      receiverId: fb.reporterId,
                                      imageUrl: null
                                    };
                                    await sendMessageDB(msgObj);
                                    toast.dismiss();
                                    toast.success('Feedback accepted and tester notified!');
                                  }}
                                  className="bg-[#7a9e7e]/20 hover:bg-[#7a9e7e]/30 text-[#7a9e7e] border border-[#7a9e7e]/30 hover:border-[#7a9e7e]/50 font-bold text-xs h-8"
                                >
                                  <ThumbsUp className="w-3.5 h-3.5 mr-1.5" /> Accept
                                </Button>
                              </div>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
              })()}
            </div>
          )}

          {activeTab === 'roblox' && (
            <div className="max-w-[1600px] mx-auto space-y-8 p-6">
              
              {/* TOP HEADER SUMMARY BAR */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-card border border-border p-6 rounded-md shadow-sm">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-md bg-zinc-800 dark:bg-primary/10 flex items-center justify-center border border-border shrink-0">
                    <Gamepad2 className="w-6 h-6 text-foreground" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">Zero Down</h2>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Open Cloud Synced
                  </span>
                  <Button onClick={() => fetchActiveBans()} disabled={isLoadingRobloxBans} variant="outline" className="h-9 text-xs font-semibold px-4">
                    Refresh Bans Registry
                  </Button>
                </div>
              </div>

              {/* ACTION PANELS GRID */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                
                {/* GLOBAL BROADCAST MODULE */}
                <div className="bg-card border border-border rounded-md p-6 flex flex-col justify-between space-y-6">
                  <div>
                    <h3 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-2">
                      <Send className="w-4 h-4 text-[#b8956a]" />
                      Global Announcement
                    </h3>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-muted-foreground/75 tracking-wider mb-2 block">Announcement Text</label>
                      <Input
                        value={robloxBroadcastMessage}
                        onChange={(e) => setRobloxBroadcastMessage(e.target.value)}
                        placeholder="Announcement message..."
                        disabled={isSubmittingRoblox}
                        className="bg-background border-border h-11 text-sm rounded-md"
                      />
                    </div>

                    {/* Pre-made shortcuts */}
                    <div className="space-y-2">
                      <span className="text-[9px] font-bold uppercase text-muted-foreground/60 tracking-wider">Quick Templates</span>
                      <div className="flex flex-wrap gap-2">
                        {[
                          "Maintenance starting soon! Please save your progress.",
                          "A new update has been released! Rejoin to get the latest features.",
                          "Admin alert: Please follow the community rules.",
                          "Special event active! Double XP is now enabled."
                        ].map((tpl) => (
                          <button
                            key={tpl}
                            onClick={() => setRobloxBroadcastMessage(tpl)}
                            type="button"
                            className="text-[10px] bg-background border border-border/80 hover:border-foreground/40 text-muted-foreground hover:text-foreground px-3 py-1.5 rounded transition-all truncate max-w-full text-left"
                          >
                            {tpl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <Button
                    onClick={() => handleRobloxAction('global_message')}
                    disabled={isSubmittingRoblox || !robloxBroadcastMessage.trim()}
                    className="w-full bg-[#3a3530] text-foreground hover:bg-[#3a3530]/90 h-11 font-bold rounded-md transition-all shadow"
                  >
                    Send
                  </Button>
                </div>

                {/* MODERATION CONTROL CENTER */}
                <div className="bg-card border border-border rounded-md p-6 flex flex-col justify-between space-y-6">
                  <div>
                    <h3 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#a05a50]" />
                      Player Moderation Desk
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">Kick active players or apply permanent/temporary bans to restrict game access.</p>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-bold uppercase text-muted-foreground/75 tracking-wider mb-2 block">Roblox Username or UserId</label>
                        <Input
                          value={robloxTargetUser}
                          onChange={(e) => setRobloxTargetUser(e.target.value)}
                          placeholder="Username or User ID"
                          disabled={isSubmittingRoblox}
                          className="bg-background border-border h-11 text-sm rounded-md"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase text-muted-foreground/75 tracking-wider mb-2 block">Ban Length (Only for Ban)</label>
                        <Select
                          value={robloxBanDuration}
                          onValueChange={(val) => setRobloxBanDuration(val)}
                          disabled={isSubmittingRoblox}
                        >
                          <SelectTrigger className="bg-background border-border h-11 text-sm rounded-md">
                            <SelectValue placeholder="Permanent" />
                          </SelectTrigger>
                          <SelectContent className="bg-card border-border text-foreground">
                            <SelectItem value="-1s">Permanent Ban</SelectItem>
                            <SelectItem value="3600s">1 Hour</SelectItem>
                            <SelectItem value="43200s">12 Hours</SelectItem>
                            <SelectItem value="86400s">1 Day (24h)</SelectItem>
                            <SelectItem value="604800s">1 Week</SelectItem>
                            <SelectItem value="2592000s">30 Days</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase text-muted-foreground/75 tracking-wider mb-2 block">Reason for Ban / Kick (Visible to Player)</label>
                      <Input
                        value={robloxModerationReason}
                        onChange={(e) => setRobloxModerationReason(e.target.value)}
                        placeholder="Reason for ban..."
                        disabled={isSubmittingRoblox}
                        className="bg-background border-border h-11 text-sm rounded-md"
                      />
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <Button
                      onClick={() => handleRobloxAction('kick')}
                      disabled={isSubmittingRoblox || !robloxTargetUser.trim()}
                      variant="outline"
                      className="flex-1 border-[#b8956a]/20 text-[#b8956a] hover:bg-[#b8956a]/10 h-11 font-semibold rounded-md text-xs transition-all"
                    >
                      Kick Active Player
                    </Button>
                    <Button
                      onClick={() => handleRobloxAction('ban')}
                      disabled={isSubmittingRoblox || !robloxTargetUser.trim()}
                      className="flex-1 bg-[#a05a50] text-foreground hover:bg-[#a05a50]/95 h-11 font-bold rounded-md text-xs transition-all shadow animate-pulse-slow"
                    >
                      Apply Roblox Ban
                    </Button>
                  </div>
                </div>

              </div>

              {/* BANS REGISTRY LIST */}
              <div className="bg-card border border-border rounded-md p-6">
                <div className="mb-6">
                  <h3 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#8a8da0]" />
                    Bans Registry
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">Native user restrictions currently configured in your universe on Roblox Creator Hub.</p>
                </div>

                {isLoadingRobloxBans ? (
                  <div className="py-12 flex flex-col items-center justify-center space-y-3">
                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs text-muted-foreground">Syncing restrictions with Roblox...</span>
                  </div>
                ) : robloxActiveBans.length > 0 ? (
                  <div className="overflow-x-auto border border-border/60 rounded-md">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-background border-b border-border/80 font-bold uppercase tracking-wider text-muted-foreground">
                          <th className="p-4 text-[10px]">User (UserId)</th>
                          <th className="p-4 text-[10px]">Display Reason</th>
                          <th className="p-4 text-[10px]">Private Note</th>
                          <th className="p-4 text-[10px] text-center">Alt Prevention</th>
                          <th className="p-4 text-[10px] text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {robloxActiveBans.map((ban: any, idx: number) => {
                          const userPath = ban.user || "";
                          const userId = userPath.split("/").pop() || "Unknown";
                          const restriction = ban.gameJoinRestriction || {};
                          
                          return (
                            <tr key={idx} className="hover:bg-background/40 transition-colors">
                              <td className="p-4 font-mono font-medium text-foreground">
                                {userId}
                              </td>
                              <td className="p-4 text-muted-foreground max-w-xs truncate" title={restriction.displayReason}>
                                {restriction.displayReason || <span className="italic opacity-50">None</span>}
                              </td>
                              <td className="p-4 text-muted-foreground max-w-xs truncate" title={restriction.privateReason}>
                                {restriction.privateReason || <span className="italic opacity-50">None</span>}
                              </td>
                              <td className="p-4 text-center">
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  !restriction.excludeAltAccounts
                                    ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                    : 'bg-zinc-500/10 text-zinc-500 border border-zinc-500/20'
                                }`}>
                                  {!restriction.excludeAltAccounts ? "Active" : "Disabled"}
                                </span>
                              </td>
                              <td className="p-4 text-right">
                                <Button
                                  onClick={() => handleRobloxAction('unban', userId)}
                                  disabled={isSubmittingRoblox}
                                  variant="ghost"
                                  className="text-xs h-8 text-[#a05a50] hover:text-[#a05a50] hover:bg-[#a05a50]/10 rounded-md font-semibold"
                                >
                                  Lift Restriction
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-12 text-center bg-background/50 border border-border/40 border-dashed rounded-md">
                    <p className="text-xs text-muted-foreground italic">No active native user restrictions found in this universe.</p>
                  </div>
                )}
              </div>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </motion.div>
  );
}

function ReviewCard({ task, devName, onApprove, onReject, onDownload, renderPriorityBadge }: { task: any, devName: string, onApprove: () => void, onReject: (msg: string) => void, onDownload: (name: string, url?: string) => void, renderPriorityBadge: any }) {
  const [feedback, setFeedback] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  return (
    <div className="bg-card border border-border rounded-md overflow-hidden">
      <div className="p-7">
        <div className="flex justify-between items-start mb-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wide text-[#8a8da0] bg-[#8a8da0]/10 px-2 py-1 rounded inline-block">Ready for Review</span>
              {renderPriorityBadge(task.priority)}
            </div>
            <h3 className="text-xl font-bold text-foreground tracking-tight">{task.title}</h3>
            <div className="flex items-center gap-4 mt-2">
              <span className="text-xs text-muted-foreground"><strong className="text-foreground/80">Submitted by:</strong> {devName}</span>
              <span className="text-xs text-muted-foreground"><strong className="text-foreground/80">Deadline:</strong> {task.dueDate || 'No Date'}</span>
            </div>
            <p className="text-sm text-muted-foreground mt-4 leading-relaxed max-w-2xl">{task.description}</p>
          </div>
        </div>

        <div className="bg-background rounded-md p-4 border border-border">
          <span className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-3 block">Assets to Review</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {task.devFiles && task.devFiles.map((f: any, i: number) => (
              <div key={i} onClick={() => onDownload(f.name, f.url)} className="flex items-center justify-between bg-card border border-border p-3 rounded-md cursor-pointer hover:border-[#8c8279]/30 hover:bg-[#3a3530] transition-all group">
                <div className="flex items-center gap-3 text-xs font-medium text-foreground/80">
                  <div className="w-8 h-8 rounded bg-background flex items-center justify-center border border-border">
                    {f.type === 'video' ? <Video className="w-4 h-4 text-muted-foreground" /> : <FileText className="w-4 h-4 text-muted-foreground" />}
                  </div>
                  {f.name}
                </div>
                <Download className="w-4 h-4 text-muted-foreground/70 group-hover:text-foreground transition-colors" />
              </div>
            ))}
            {(!task.devFiles || task.devFiles.length === 0) && <p className="text-xs text-muted-foreground/70 col-span-2 py-2">No files were uploaded with this submission.</p>}
          </div>
        </div>
      </div>

      <div className="bg-background p-5 border-t border-border">
        <AnimatePresence mode="wait">
          {!isRejecting ? (
            <motion.div key="buttons" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="flex flex-wrap gap-3">
              <Button onClick={onApprove} className="flex-1 bg-foreground text-background hover:bg-foreground/90 h-11 font-bold rounded-md px-4 transition-all whitespace-nowrap text-sm">
                <CheckCircle className="w-4 h-4 mr-2" /> Approve & Complete
              </Button>
              <Button onClick={() => setIsRejecting(true)} variant="outline" className="flex-1 border-[#a05a50]/20 text-[#a05a50] hover:bg-[#a05a50]/10 h-11 font-semibold rounded-md px-4 transition-all whitespace-nowrap text-sm">
                <XCircle className="w-4 h-4 mr-2" /> Request Revisions
              </Button>
            </motion.div>
          ) : (
            <motion.div key="reject-form" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="overflow-hidden">
              <label className="text-xs font-bold uppercase tracking-wide text-[#a05a50] mb-2 flex items-center gap-2"><MessageSquare className="w-3 h-3"/> What needs fixing?</label>
              <div className="flex gap-3">
                <Input autoFocus placeholder="What needs to be fixed?" value={feedback} onChange={(e) => setFeedback(e.target.value)} className="flex-1 bg-card border-[#a05a50]/20 text-foreground h-11 rounded-md focus:ring-1 focus:ring-[#a05a50]/30" />
                <Button onClick={() => { onReject(feedback); setIsRejecting(false); }} className="bg-[#a05a50]/80 text-foreground hover:bg-[#a05a50]/70 h-11 rounded-md font-bold px-6 transition-all">Return to Dev</Button>
                <Button onClick={() => setIsRejecting(false)} variant="ghost" className="text-muted-foreground hover:text-foreground h-11 rounded-md px-4">Cancel</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
