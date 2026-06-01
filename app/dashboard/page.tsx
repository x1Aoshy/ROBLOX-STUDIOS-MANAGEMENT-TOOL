"use client"

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  ListTodo, Clock, CheckCircle, Send, LogOut, 
  Video, FileText, Download, UploadCloud, MessageSquare, 
  ChevronDown, ChevronUp, Search, Play, Bell, AlertTriangle, User, Settings, MessageCircle, Hash, ImagePlus, Camera, Trash2, Smile, Bug, Lightbulb, Home, Activity, Inbox, ThumbsUp, ThumbsDown, MessageSquareDashed, Plus,
  Menu, ArrowLeft
} from 'lucide-react';
import {  fetchTasks, updateTaskDB, fetchMessages, sendMessageDB, fetchUsers, updateUserDB, deleteMessageDB, uploadFileToStorage, fetchBugReports, updateBugReport, deleteBugReport, createBugReport, deleteFilesFromStorage } from "@/lib/db";
import { parseComments, appendComment, getBugReactions, saveBugReaction } from "@/lib/comments";
import { supabase } from "@/lib/supabase";
import { ThemeToggle } from "@/components/ThemeToggle";

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

const TypingIndicator = () => (
  <span className="text-xs text-muted-foreground italic">typing...</span>
);

const playNotificationSound = () => {
  if (typeof window === 'undefined') return;
  const myStatus = localStorage.getItem('myStatus') || 'online';
  if (myStatus === 'dnd') return;
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    
    // Pleasant warm synth chime
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc1.frequency.exponentialRampToValueAtTime(880.00, ctx.currentTime + 0.12); // A5
    gain1.gain.setValueAtTime(0.12, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    
    osc1.start();
    osc1.stop(ctx.currentTime + 0.25);

    setTimeout(() => {
      try {
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(880.00, ctx.currentTime); // A5
        osc2.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12); // D6
        gain2.gain.setValueAtTime(0.12, ctx.currentTime);
        gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        
        osc2.start();
        osc2.stop(ctx.currentTime + 0.25);
      } catch (e) {}
    }, 80);
  } catch (e) {
    console.error("Failed to play notification sound", e);
  }
};

export default function DeveloperDashboard() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [activeTab, setActiveTab] = useState('home');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mobileShowChannels, setMobileShowChannels] = useState(true);
  const [tasks, setTasks] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [bugReports, setBugReports] = useState<any[]>([]);
  const [expandedBugId, setExpandedBugId] = useState<number | null>(null);
  const [bugComment, setBugComment] = useState("");
  const [bugSubTab, setBugSubTab] = useState<'active' | 'report'>('active');
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPriority, setFilterPriority] = useState("All");
  const [searchQueryBugs, setSearchQueryBugs] = useState("");
  const [filterSeverityBugs, setFilterSeverityBugs] = useState("All");
  const [filterStatusBugs, setFilterStatusBugs] = useState("Open");
  const [showRecentActivity, setShowRecentActivity] = useState(false);
  const [showWorkflowMetric, setShowWorkflowMetric] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  
  const [testingSearch, setTestingSearch] = useState("");
  const [testingStatusFilter, setTestingStatusFilter] = useState("All");
  const [testingSeverityFilter, setTestingSeverityFilter] = useState("All");
  const [testingPlatformFilter, setTestingPlatformFilter] = useState("All");

  const [notifications, setNotifications] = useState<any[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    const localData = localStorage.getItem(`notifications_${currentUser.id}`);
    let loaded: any[] = [];
    if (localData) {
      try {
        loaded = JSON.parse(localData);
      } catch (e) {}
    }
    
    // Sync with bugReports status "On Testing"
    const onTestingBugs = bugReports.filter(b => b.type !== 'Feedback' && b.status === 'On Testing');
    let updated = [...loaded];
    let changed = false;
    
    onTestingBugs.forEach(bug => {
      const exists = updated.some(n => n.bugId === bug.id && n.id.startsWith('bug_testing_'));
      if (!exists) {
        updated.unshift({
          id: `bug_testing_${bug.id}`,
          title: 'Bug Ready for Testing',
          description: `"${bug.title}" is ready for testing. Please verify!`,
          createdAt: new Date().toISOString(),
          read: false,
          bugId: bug.id
        });
        changed = true;
      }
    });
    
    if (changed || !localData) {
      localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
    }
    setNotifications(updated);
  }, [bugReports, currentUser]);

  useEffect(() => {
    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [userStatuses, setUserStatuses] = useState<{[key:string]: string}>({});

  // FEEDBACK DESK STATES
  const [feedbackSearch, setFeedbackSearch] = useState("");
  const [feedbackFilter, setFeedbackFilter] = useState("Pending");
  const [rejectFeedbackId, setRejectFeedbackId] = useState<number | null>(null);
  const [rejectFeedbackReason, setRejectFeedbackReason] = useState("");
  const [newReport, setNewReport] = useState({ title: '', description: '', type: 'Bug' as 'Bug'|'Feedback', files: [] as any[], severity: 'Moderate', platform: 'Desktop' });
  const [myStatus, setMyStatus] = useState<'online' | 'dnd' | 'snooze'>('online');
  const [presenceFilter, setPresenceFilter] = useState<'devs' | 'testers'>('devs');
  const [reactionParticles, setReactionParticles] = useState<{ id: number; bugId: number; type: 'yes' | 'deny'; x: number }[]>([]);
  const statusChannelRef = useRef<any>(null);

  // CHAT STATES
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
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

  const triggerReactionAnimation = (bugId: number, type: 'yes' | 'deny') => {
    const count = 6;
    const newParticles = Array.from({ length: count }).map((_, i) => ({
      id: Math.random() + Date.now() + i,
      bugId,
      type,
      x: (Math.random() * 80 - 40)
    }));
    setReactionParticles(prev => [...prev, ...newParticles]);
    setTimeout(() => {
      setReactionParticles(prev => prev.filter(p => !newParticles.some(np => np.id === p.id)));
    }, 1200);
  };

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
    if (user.role === 'Admin') { router.push('/'); return; }
    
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

    const msgChannel = supabase.channel('realtime_dev_msgs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          setMessages(prev => prev.some(m => m.id === payload.new.id) ? prev : [...prev, payload.new]);
          
          const isMyDM = payload.new.senderId !== currentUserRef.current.id && payload.new.receiverId === currentUserRef.current.id;
          
          if (isMyDM) {
            const isSystemNotification = payload.new.text && (
              payload.new.text.startsWith("System Alert:") || 
              payload.new.text.startsWith("Feedback Review:") || 
              payload.new.text.startsWith("Feedback Accepted:") ||
              payload.new.text.startsWith("QA Request:") ||
              payload.new.text.startsWith("Devoler:") ||
              payload.new.text.startsWith("Reopen:")
            );

            if (isSystemNotification) {
              const localData = localStorage.getItem(`notifications_${currentUserRef.current.id}`);
              let list: any[] = [];
              if (localData) {
                try {
                  list = JSON.parse(localData);
                } catch (e) {}
              }
              
              const parts = payload.new.text.split(":");
              const newNotif = {
                id: `system_msg_${payload.new.id}`,
                title: parts[0].trim(),
                description: parts.slice(1).join(":").trim(),
                createdAt: payload.new.createdAt || new Date().toISOString(),
                read: false,
                msgId: payload.new.id
              };
              
              if (!list.some(n => n.id === newNotif.id)) {
                list.unshift(newNotif);
                localStorage.setItem(`notifications_${currentUserRef.current.id}`, JSON.stringify(list));
                setNotifications(list);
                
                playNotificationSound();
                toast(newNotif.title, {
                  style: {
                    background: 'rgba(28, 25, 23, 0.95)',
                    border: '1px solid rgba(184, 149, 106, 0.3)',
                    color: '#f5f5f4',
                  },
                  description: newNotif.description,
                  duration: 8000
                });
              }
              scrollToBottom();
              return;
            }

            if (activeChatRef.current !== payload.new.senderId) {
              setUnreadMessages(prev => ({ ...prev, [payload.new.senderId]: true }));
              
              // DND status check for custom notifications
              const savedDnd = localStorage.getItem('myStatus') || 'online';
              if (savedDnd !== 'dnd') {
                playNotificationSound();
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

    const taskChannel = supabase.channel('realtime_dev_tasks')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (payload: any) => {
        const getAdminName = () => {
          const admin = usersRef.current.find(u => u.role === 'Admin');
          return admin ? admin.username : 'Admin';
        };

        if (payload.eventType === 'INSERT') {
          setTasks(prev => prev.some(t => t.id === payload.new.id) ? prev : [payload.new, ...prev]);
          if (payload.new.devId === user.id) {
            toast.info(`${getAdminName()} assigned you a new task: ${payload.new.title}`);
          }
        } else if (payload.eventType === 'UPDATE') {
          const oldTask = tasksRef.current.find(t => t.id === payload.new.id);
          if (oldTask && oldTask.status !== payload.new.status && payload.new.devId === user.id) {
            if (payload.new.status === 'Needs Revision') toast.error(`${getAdminName()} requested changes on: ${payload.new.title}`);
            if (payload.new.status === 'Completed') toast.success(`${getAdminName()} approved task: ${payload.new.title}`);
          }
          setTasks(prev => prev.map(t => t.id === payload.new.id ? payload.new : t));
        } else if (payload.eventType === 'DELETE') {
          setTasks(prev => prev.filter(t => t.id !== payload.old.id));
        }
      }).subscribe();

    const bugChannel = supabase.channel('realtime_bugs_dev')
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
          const oldBug = bugReports.find(b => b.id === mapped.id);
          if (mapped.status === 'On Testing' && (!oldBug || oldBug.status !== 'On Testing') && mapped.type !== 'Feedback') {
            playNotificationSound();
            toast(`Bug Ready for Testing: "${mapped.title}"`, {
              style: {
                background: 'rgba(28, 25, 23, 0.95)',
                border: '1px solid rgba(184, 149, 106, 0.3)',
                color: '#f5f5f4',
              },
              description: "Please verify and confirm fixed.",
              duration: 8000,
              action: {
                label: 'View',
                onClick: () => {
                  setActiveTab('bugs');
                  setBugSubTab('active');
                  setExpandedBugId(mapped.id);
                }
              }
            });
          }
          setBugReports(prev => prev.map(b => b.id === mapped.id ? mapped : b));
        }
      }).subscribe();

    const userChannel = supabase.channel('realtime_dev_users')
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

  const updateTask = async (id: number, updates: any) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, ...updates } : t));
    await updateTaskDB(id, updates);
  };

  const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewMessage(e.target.value);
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
    if (!newMessage.trim() && !imageUrl) return;
    const msgObj = { senderId: currentUser.id, senderName: currentUser.username, senderRole: currentUser.role, text: newMessage, receiverId: activeChat, imageUrl: imageUrl };
    setNewMessage("");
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

  const handleAttachReportFile = (type: 'video'|'file') => {
    const input = document.createElement('input');
    input.type = 'file';
    if (type === 'video') input.accept = 'video/*,image/*';
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (file) {
        if (file.size > 100 * 1024 * 1024) return toast.error("Maximum file size is 100MB.");
        toast.loading(`Uploading ${type}...`);
        try {
          const url = await uploadFileToStorage(file, `bugs/${currentUser.id}`);
          toast.dismiss();
          if (url) {
            toast.success("File attached.");
            setNewReport({ ...newReport, files: [...newReport.files, { name: file.name, type: file.type.includes('video') ? 'video' : 'file', url }] });
          } else {
            toast.error("Upload failed.");
          }
        } catch (err) {
          toast.dismiss();
          toast.error("Upload error.");
          console.error(err);
        }
      }
    };
    input.click();
  };

  const handleSubmitReport = async (type: 'Bug'|'Feedback') => {
    if (!newReport.title || !newReport.description) return toast.warning("Title and Description are required.");
    toast.loading(`Submitting ${type}...`);
    const reportObj = {
      title: newReport.title,
      description: newReport.description,
      type: type,
      status: 'New',
      reporterId: currentUser.id,
      severity: type === 'Bug' ? newReport.severity : null,
      platform: type === 'Bug' ? newReport.platform : null,
      files: newReport.files
    };
    const saved = await createBugReport(reportObj);
    toast.dismiss();
    if (saved) {
      toast.success("Submitted successfully! Admins will review it soon.");
      setNewReport({ title: '', description: '', type: 'Bug', files: [], severity: 'Moderate', platform: 'Desktop' });
    }
  };

  const handleUpdateBugStatus = async (bugId: number, status: string) => {
    const commentToSend = bugComment;
    toast.loading(`Updating bug status to ${status}...`);
    try {
      const bug = bugReports.find(b => b.id === bugId);
      const existingCommentStr = bug ? bug.adminComment : '';
      
      let updatedComments = existingCommentStr;
      if (commentToSend.trim()) {
        updatedComments = appendComment(existingCommentStr, commentToSend, currentUser.username, currentUser.role);
      }
      
      const logText = `${currentUser.username} updated status to ${status}`;
      updatedComments = appendComment(updatedComments, logText, 'System', 'Log');
      
      await updateBugReport(bugId, {
        status,
        adminComment: updatedComments,
        adminId: currentUser.id
      });
      // Optimistic update
      setBugReports(prev => prev.map(b => b.id === bugId ? {
        ...b,
        status,
        adminComment: updatedComments,
        adminId: currentUser.id
      } : b));
      setBugComment("");
      toast.dismiss();
      toast.success(`Bug status updated to ${status}.`);
    } catch (err) {
      toast.dismiss();
      toast.error("Failed to update bug status.");
      console.error(err);
    }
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
            updateTask(taskId, { devFiles: [...(currentDevFiles || []), { name: file.name, type: file.type.includes('video') ? 'video' : 'file', url }] });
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

  const handleAddReaction = async (msgId: number, emoji: string, currentReactions: any) => {
    const reactions = currentReactions || {};
    const count = reactions[emoji] || 0;
    const newReactions = { ...reactions, [emoji]: count + 1 };
    await supabase.from('messages').update({ reactions: newReactions }).eq('id', msgId);
    setReactionTargetId(null);
  };

  const switchChat = (id: string) => {
    setActiveChat(id);
    setTypingUsers({});
    setUnreadMessages(prev => { const next = {...prev}; delete next[id]; return next; });
    setMobileShowChannels(false);
    scrollToBottom();
  };

  const handleLogout = () => {
    const toastId = toast.loading("Logging out...");
    localStorage.removeItem('currentUser');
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
    localStorage.setItem('currentUser', JSON.stringify(updatedUser));
    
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

  if (!mounted || !currentUser) return null;

  const myTasks = tasks.filter(t => t.devId === currentUser.id);
  const activeTasksList = myTasks.filter(t => ['Todo', 'In Progress', 'Needs Revision'].includes(t.status));
  const priorityWeight: any = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
  activeTasksList.sort((a, b) => priorityWeight[b.priority || 'Medium'] - priorityWeight[a.priority || 'Medium']);

  const activeTasksCount = activeTasksList.length;
  let workloadColor = "bg-[#7a9e7e] text-foreground"; 
  if (activeTasksCount > 3 && activeTasksCount <= 5) workloadColor = "bg-[#b8956a] text-foreground"; 
  else if (activeTasksCount >= 6) workloadColor = "bg-[#a05a50] text-foreground"; 

  let currentTasks: any[] = [];
  if (activeTab === 'active') currentTasks = activeTasksList;
  if (activeTab === 'review') currentTasks = myTasks.filter(t => t.status === 'In Review');
  if (activeTab === 'completed') currentTasks = myTasks.filter(t => t.status === 'Completed');
  currentTasks = currentTasks.filter(t => t.title.toLowerCase().includes(searchQuery.toLowerCase()));
  if (filterPriority !== 'All') {
    currentTasks = currentTasks.filter(t => (t.priority || 'Medium') === filterPriority);
  }

  const currentChatMessages = messages.filter(m => 
    activeChat === 'global' ? m.receiverId === 'global' || !m.receiverId : 
    (m.senderId === currentUser.id && m.receiverId === activeChat) || (m.senderId === activeChat && m.receiverId === currentUser.id)
  );

  const adminUsers = users.filter(u => u.role === 'Admin');
  const peerUsers = users.filter(u => u.role !== 'Admin' && u.id !== currentUser.id);
  const othersTypingList = Object.entries(typingUsers).filter(([id]) => id !== currentUser.id).map(([_, name]) => name);

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="min-h-screen flex bg-background text-foreground font-sans selection:bg-[#3a3530] relative w-full"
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
                  { id: 'home', icon: Home, label: 'Overview' },
                  { id: 'active', icon: ListTodo, label: 'Active Tasks' },
                  { id: 'review', icon: Clock, label: 'Sent for Review' },
                  { id: 'completed', icon: CheckCircle, label: 'Completed' },
                  { id: 'bugs', icon: Bug, label: 'QA Center' },
                  { id: 'testing', icon: CheckCircle, label: 'Testing Desk', badge: bugReports.filter(b => b.type !== 'Feedback' && b.status === 'On Testing').length },
                  { id: 'feedback', icon: Inbox, label: 'Feedback Desk', badge: bugReports.filter(b => b.type === 'Feedback' && b.status === 'New' && b.reporterId === currentUser.id).length },
                  { id: 'chat', icon: MessageCircle, label: 'Team Chat' },
                ].map(item => {
                  const hasPings = item.id === 'active' && myTasks.some(t => ['Todo', 'In Progress'].includes(t.status) && t.progressMessage);
                  const needsFix = item.id === 'active' && myTasks.some(t => t.status === 'Needs Revision');

                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setExpandedTaskId(null);
                        setSearchQuery("");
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
                        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                          item.id === 'testing' ? 'bg-[#b8956a] text-black' : 'bg-[#a05a50] text-foreground'
                        }`}>{item.badge}</span>
                      ) : null}
                      {item.id === 'active' && activeTasksCount > 0 && !item.badge && (
                        <span className={`w-5 h-5 flex items-center justify-center text-[10px] font-bold rounded-full shrink-0 ${workloadColor}`}>{activeTasksCount}</span>
                      )}
                    </button>
                  );
                })}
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
            { id: 'home', icon: Home, label: 'Overview' },
            { id: 'active', icon: ListTodo, label: 'Active Tasks' },
            { id: 'review', icon: Clock, label: 'Sent for Review' },
            { id: 'completed', icon: CheckCircle, label: 'Completed' },
            { id: 'bugs', icon: Bug, label: 'QA Center' },
            { id: 'testing', icon: CheckCircle, label: 'Testing Desk', badge: bugReports.filter(b => b.type !== 'Feedback' && b.status === 'On Testing').length },
            { id: 'feedback', icon: Inbox, label: 'Feedback Desk', badge: bugReports.filter(b => b.type === 'Feedback' && b.status === 'New' && b.reporterId === currentUser.id).length },
            { id: 'chat', icon: MessageCircle, label: 'Team Chat' },
          ].map(item => {
            const hasPings = item.id === 'active' && myTasks.some(t => ['Todo', 'In Progress'].includes(t.status) && t.progressMessage);
            const needsFix = item.id === 'active' && myTasks.some(t => t.status === 'Needs Revision');

            return (
              <button key={item.id} onClick={() => { setActiveTab(item.id); setExpandedTaskId(null); setSearchQuery(""); }} className={`flex items-center h-11 px-2 rounded-md relative transition-all duration-200 ${activeTab === item.id ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80 hover:bg-card'}`}>
                {activeTab === item.id && <div className="absolute left-0 w-0.5 h-5 bg-foreground rounded-r-sm" />}
                <div className="relative flex items-center justify-center ml-1 shrink-0">
                  <item.icon className="w-5 h-5" />
                  {item.badge && item.badge > 0 ? (
                    <span className={`absolute -top-1 -right-1.5 w-4 h-4 rounded-full border-2 border-background flex items-center justify-center text-[10px] font-bold ${
                      item.id === 'testing' ? 'bg-[#b8956a] text-black' : 'bg-[#a05a50] text-foreground'
                    }`}>{item.badge}</span>
                  ) : null}
                  {item.id === 'active' && activeTasksCount > 0 && !item.badge && <span className={`absolute -top-2.5 -right-3.5 flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[10px] font-bold rounded-full border border-background z-10 transition-all duration-300 group-hover:opacity-0 group-hover:scale-50 group-hover:pointer-events-none ${workloadColor}`}>{activeTasksCount}</span>}
                </div>
                <span className="ml-4 text-sm font-medium whitespace-nowrap overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity duration-300">{item.label}</span>
                {item.id === 'active' && (
                  <div className="absolute right-3 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    {hasPings && <span className="w-2 h-2 rounded-full bg-[#7a8da0]"></span>}
                    {!hasPings && needsFix && <span className="w-2 h-2 rounded-full bg-[#a05a50]"></span>}
                    {activeTasksCount > 0 && <span className={`flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[10px] font-bold rounded-full ${workloadColor}`}>{activeTasksCount}</span>}
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="flex-1 ml-0 md:ml-16 flex flex-col min-w-0">
        <header className="h-16 md:h-20 flex items-center justify-between px-4 md:px-10 border-b border-border bg-background sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden p-2 -ml-2 text-muted-foreground hover:text-foreground">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg md:text-xl font-bold tracking-tight text-foreground">{activeTab === 'home' ? 'Overview' : activeTab === 'chat' ? 'Messages' : activeTab === 'bugs' ? 'QA Center' : activeTab === 'testing' ? 'Testing Desk' : activeTab === 'feedback' ? 'Feedback Desk' : activeTab === 'settings' ? 'Account Settings' : 'Workspace'}</h1>
          </div>
          <div className="relative z-50 flex items-center gap-3">
            {/* Bell Notifications */}
            <div className="relative">
              {(() => {
                const pendingConfirmCount = bugReports.filter(b => b.type !== 'Feedback' && b.status === 'On Testing').length;
                return (
                  <button 
                    onClick={() => { setIsNotificationsOpen(!isNotificationsOpen); setIsProfileOpen(false); }}
                    className="w-9 h-9 rounded-full bg-[#3a3530]/50 hover:bg-[#3a3530] border border-[#8c8279]/30 flex items-center justify-center text-foreground/80 hover:text-foreground focus:outline-none transition-colors relative"
                  >
                    <Bell className="w-4 h-4" />
                    {pendingConfirmCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#b8956a] text-black font-bold text-[9px] rounded-full flex items-center justify-center ring-1 ring-background">
                        {pendingConfirmCount}
                      </span>
                    )}
                  </button>
                );
              })()}
              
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
                      <span className="font-bold text-foreground text-sm">Notifications</span>
                      {notifications.some(n => !n.read) && (
                        <button 
                          onClick={() => {
                            const updated = notifications.map(n => ({ ...n, read: true }));
                            setNotifications(updated);
                            localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
                            toast.success("All marked as read");
                          }}
                          className="text-[10px] text-[#b8956a] hover:underline font-semibold bg-transparent border-0 cursor-pointer text-left"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    
                    <div className="max-h-72 overflow-y-auto divide-y divide-border/50">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-muted-foreground text-xs">
                          All caught up!
                        </div>
                      ) : (
                        notifications.map(n => (
                          <div 
                            key={n.id} 
                            onClick={() => {
                              const updated = notifications.map(notif => notif.id === n.id ? { ...notif, read: true } : notif);
                              setNotifications(updated);
                              localStorage.setItem(`notifications_${currentUser.id}`, JSON.stringify(updated));
                              setIsNotificationsOpen(false);
                              if (n.bugId) {
                                setActiveTab('bugs');
                                setBugSubTab('active');
                                setExpandedBugId(n.bugId);
                              }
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

            <button onClick={() => { setIsProfileOpen(!isProfileOpen); setIsNotificationsOpen(false); }} className="w-9 h-9 rounded-full bg-[#3a3530] hover:bg-[#3a3530] border border-[#8c8279]/30 flex items-center justify-center text-xs font-semibold text-foreground/90 focus:outline-none overflow-hidden shrink-0">
              {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" /> : getInitials(currentUser.username)}
            </button>
            <AnimatePresence>
              {isProfileOpen && (
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.15 }} className="absolute right-0 top-full mt-2 w-56 bg-card border border-border rounded-md py-1 z-50">
                  <div className="px-4 py-3 border-b border-border mb-1">
                    <p className="font-medium text-foreground text-sm truncate">{currentUser.username}</p>
                    <p className="text-xs text-muted-foreground truncate capitalize">{currentUser.role}</p>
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
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Activity Summary with Switch (Vertical) */}
                  <div className="col-span-1 bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 h-56 flex flex-col justify-between hover:border-[#8c8279]/30">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">My Activity</h3>
                        <p className="text-xs text-muted-foreground">{showRecentActivity ? 'This Month' : 'Today'}</p>
                      </div>
                      {/* Segmented Switcher */}
                      <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-0.5 gap-0.5 shrink-0 self-center">
                        {[
                          { val: false, label: "Today" },
                          { val: true, label: "Month" }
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
                          <p className="text-xs font-bold text-muted-foreground mb-1 uppercase tracking-wide">Tasks Completed</p>
                          <p className="text-4xl font-bold text-foreground">
                            {showRecentActivity 
                              ? myTasks.filter(t=>t.status==='Completed' && new Date(t.createdAt).getMonth()===new Date().getMonth()).length 
                              : myTasks.filter(t=>t.status==='Completed' && new Date(t.createdAt).toDateString()===new Date().toDateString()).length}
                          </p>
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Tasks Workflow with Switch */}
                  <div className="col-span-1 bg-card border border-border rounded-md p-6 relative overflow-hidden transition-all duration-300 h-56 flex flex-col justify-between hover:border-[#8c8279]/30">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">Tasks Workflow</h3>
                        <p className="text-xs text-muted-foreground">{showWorkflowMetric ? 'Active Workflow' : 'Total Assigned'}</p>
                      </div>
                      {/* Segmented Switcher */}
                      <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-0.5 gap-0.5 shrink-0 self-center">
                        {[
                          { val: false, label: "Total" },
                          { val: true, label: "Active" }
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
                                <div key={i} className="flex items-center gap-2.5 p-2 rounded bg-background/50 border border-border/40 hover:border-[#8c8279]/30 transition-colors cursor-pointer" onClick={() => { setActiveTab('active'); setExpandedTaskId(task.id); }}>
                                  <Clock className="w-3.5 h-3.5 text-[#7a8da0] shrink-0"/>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold text-foreground/90 truncate">{task.title}</p>
                                    <p className="text-[10px] text-muted-foreground truncate">{task.status} • {task.priority}</p>
                                  </div>
                                </div>
                              ))}
                              {activeTasksList.length === 0 && <p className="text-[10px] text-muted-foreground italic">No active tasks assigned.</p>}
                            </div>
                          ) : (
                            <div>
                              <p className="text-xs font-bold text-muted-foreground mb-1 uppercase tracking-wide">Total Tasks</p>
                              <p className="text-4xl font-bold text-foreground">
                                {myTasks.length}
                              </p>
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* GRAPHS */}
                <div className="bg-card border border-border rounded-md p-6">
                  <h3 className="text-sm font-bold text-foreground mb-6 flex items-center gap-2"><ListTodo className="w-4 h-4 text-[#7a8da0]"/> Task Distribution</h3>
                  <div className="space-y-4">
                    {['Completed', 'In Review', 'In Progress', 'Needs Revision'].map((status, idx) => {
                      const count = myTasks.filter(t => t.status === status).length;
                      const max = myTasks.length || 1;
                      const percentage = Math.round((count / max) * 100);
                      const colors = ['bg-[#7a9e7e]', 'bg-[#7a8da0]', 'bg-[#b8956a]', 'bg-[#a05a50]'];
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
                      const filteredList = users.filter(u => u.id !== currentUser.id).filter(u => {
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

          {['active', 'review', 'completed'].includes(activeTab) && (
            <div className="max-w-4xl mx-auto space-y-10">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <h2 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-card flex items-center justify-center border border-border">
                    <ListTodo className="w-4 h-4 text-muted-foreground"/>
                  </span> 
                  {activeTab === 'active' ? 'Active Tasks' : activeTab === 'review' ? 'In Review' : 'Completed Tasks'}
                </h2>
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search tasks..." className="pl-9 bg-card/50 border-border text-sm h-10 w-56 focus-visible:ring-1 focus-visible:ring-[#8c8279]/30" />
                  </div>
                  <select value={filterPriority} onChange={e => setFilterPriority(e.target.value)} className="bg-card/50 border border-border rounded-md text-sm h-10 px-3 text-foreground/80 focus:outline-none focus:ring-1 focus:ring-[#8c8279]/30">
                    <option value="All">All Priorities</option>
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              {currentTasks.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground/70 border border-dashed border-border rounded-md bg-card/20">
                  No tasks found in this section.
                </div>
              ) : (
                <div className="bg-card border border-border rounded-md overflow-hidden divide-y divide-border/60">
                  {currentTasks.map(task => {
                    const isExpanded = expandedTaskId === task.id;
                    const hasPing = !!task.progressMessage;
                    const p = task.priority || 'Medium';

                    return (
                      <div key={task.id} className={`transition-colors duration-200 ${isExpanded ? 'bg-card/40' : 'hover:bg-card/30'}`}>
                        <div onClick={() => setExpandedTaskId(isExpanded ? null : task.id)} className="p-5 flex flex-col md:flex-row md:items-center justify-between cursor-pointer select-none gap-4">
                          <div className="flex items-center gap-4">
                            <div className={`w-10 h-10 rounded-md bg-background border flex items-center justify-center shrink-0 transition-colors ${hasPing ? 'border-[#7a8da0]/20' : 'border-border'}`}>
                              {hasPing ? <Bell className="w-4 h-4 text-[#7a8da0]" /> : 
                                task.status === 'Todo' ? <ListTodo className="w-4 h-4 text-muted-foreground" /> :
                                task.status === 'In Progress' ? <Play className="w-4 h-4 text-[#7a8da0]" /> :
                                task.status === 'Needs Revision' ? <AlertTriangle className="w-4 h-4 text-[#a05a50]" /> :
                                task.status === 'In Review' ? <Clock className="w-4 h-4 text-[#8a8da0]" /> :
                                <CheckCircle className="w-4 h-4 text-[#7a9e7e]" />
                              }
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-bold text-foreground hover:text-foreground transition-colors text-base">{task.title}</h3>
                                <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border
                                  ${p === 'Critical' ? 'bg-[#a05a50]/15 text-[#a05a50] border-[#a05a50]/20' :
                                    p === 'High' ? 'bg-[#b8956a]/10 text-[#b8956a] border-[#b8956a]/20' :
                                    p === 'Low' ? 'bg-card text-muted-foreground border-border' :
                                    'bg-[#7a8da0]/10 text-[#7a8da0] border-[#7a8da0]/20'}
                                `}>{p} Priority</span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">Due Date: {task.dueDate || 'No Date'} • Assigned: {new Date(task.createdAt).toLocaleDateString()}</p>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-4 ml-14 md:ml-0">
                            {hasPing && !isExpanded && <span className="text-[10px] font-bold uppercase tracking-wide text-[#7a8da0] hidden sm:block">Update Requested</span>}
                            <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wide border
                              ${task.status === 'Needs Revision' ? 'bg-[#a05a50]/10 text-[#a05a50] border-[#a05a50]/20' : 
                                task.status === 'In Progress' ? 'bg-[#7a8da0]/10 text-[#7a8da0] border-[#7a8da0]/20' : 
                                task.status === 'In Review' ? 'bg-[#8a8da0]/10 text-[#8a8da0] border-[#8a8da0]/20' : 
                                task.status === 'Completed' ? 'bg-[#7a9e7e]/10 text-[#7a9e7e] border-[#7a9e7e]/20' : 
                                'bg-card text-muted-foreground border-border'}
                            `}>{task.status}</span>
                            {isExpanded ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />}
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="border-t border-border bg-background/50">
                              <div className="p-6 space-y-6 md:pl-[4.5rem]">
                                {task.progressMessage && (
                                  <div className="bg-[#7a8da0]/10 border border-[#7a8da0]/20 p-4 rounded-md">
                                    <h4 className="text-[10px] font-bold uppercase text-[#7a8da0] tracking-wide mb-2 flex items-center gap-2"><Bell className="w-3 h-3"/> Update Requested by Admin</h4>
                                    <p className="text-sm text-[#7a8da0] leading-relaxed">"{task.progressMessage}"</p>
                                  </div>
                                )}

                                {task.status === 'Needs Revision' && task.feedback && (
                                  <div className="bg-[#a05a50]/10 border border-[#a05a50]/20 p-4 rounded-md">
                                    <h4 className="text-[10px] font-bold uppercase text-[#a05a50] tracking-wide mb-2 flex items-center gap-2"><AlertTriangle className="w-3 h-3"/> Revision Requested</h4>
                                    <p className="text-sm text-[#a05a50]/80 leading-relaxed">{task.feedback}</p>
                                  </div>
                                )}

                                <div>
                                  <h4 className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-2">Instructions</h4>
                                  <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap">{task.description}</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div>
                                    <h4 className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-3">Admin References</h4>
                                    <div className="space-y-2">
                                      {task.adminFiles && task.adminFiles.length > 0 ? task.adminFiles.map((f:any, i:number) => (
                                        <div key={i} onClick={() => f.url && window.open(f.url, '_blank')} className="flex items-center justify-between bg-card border border-border p-2.5 rounded-md cursor-pointer hover:border-[#8c8279]/30 transition-colors group">
                                          <div className="flex items-center gap-2 text-xs font-medium text-foreground/80">
                                            {f.type === 'video' ? <Video className="w-4 h-4 text-muted-foreground" /> : <FileText className="w-4 h-4 text-muted-foreground" />} {f.name}
                                          </div>
                                          {f.url && <Download className="w-4 h-4 text-muted-foreground/70 group-hover:text-foreground transition-colors" />}
                                        </div>
                                      )) : <p className="text-xs text-muted-foreground/70 italic">No references attached.</p>}
                                    </div>
                                  </div>

                                  <div>
                                    <h4 className="text-[10px] font-bold uppercase text-[#7a9e7e]/70 tracking-wide mb-3">Your Progress / Uploads</h4>
                                    <div className="space-y-2 mb-3">
                                      {task.devFiles && task.devFiles.length > 0 ? task.devFiles.map((f:any, i:number) => (
                                        <div key={i} onClick={() => f.url && window.open(f.url, '_blank')} className="flex items-center justify-between bg-card border border-border p-2.5 rounded-md cursor-pointer hover:bg-[#3a3530] transition-colors group">
                                          <div className="flex items-center gap-2 text-xs font-medium text-[#7a9e7e]">
                                            {f.type === 'video' ? <Video className="w-4 h-4 text-[#7a9e7e]/70" /> : <FileText className="w-4 h-4 text-[#7a9e7e]/70" />} {f.name}
                                          </div>
                                          {f.url && <Download className="w-4 h-4 text-[#7a9e7e]/50 group-hover:text-[#7a9e7e]" />}
                                        </div>
                                      )) : <p className="text-xs text-muted-foreground/70 italic">No files uploaded yet.</p>}
                                    </div>

                                    {['In Progress', 'Needs Revision'].includes(task.status) && (
                                      <Button onClick={() => handleUploadProgress(task.id, task.devFiles)} variant="outline" className="w-full border-border bg-card hover:bg-[#3a3530] text-xs h-9 text-foreground/80 transition-colors">
                                        <UploadCloud className="w-3.5 h-3.5 mr-2 text-muted-foreground" /> Upload Progress
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                {['Todo', 'In Progress', 'Needs Revision'].includes(task.status) && (
                                  <div className="pt-4 border-t border-border flex justify-end gap-3">
                                    {task.status === 'Todo' && (
                                      <Button onClick={() => updateTask(task.id, { status: 'In Progress' })} className="bg-foreground text-background hover:bg-foreground/90 h-10 px-6 font-bold transition-all rounded-md">
                                        <Play className="w-4 h-4 mr-2" /> Start Working
                                      </Button>
                                    )}
                                    {['In Progress', 'Needs Revision'].includes(task.status) && (
                                      <Button onClick={() => updateTask(task.id, { status: 'In Review' })} className="bg-[#7a9e7e] hover:bg-[#7a9e7e]/90 text-foreground h-10 px-6 font-bold transition-all rounded-md">
                                        <CheckCircle className="w-4 h-4 mr-2" /> Submit for Review
                                      </Button>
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

          {/* VISTA DE SETTINGS */}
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

          {activeTab === 'chat' && (
            <div className="flex h-[75vh] bg-card border border-border rounded-md overflow-hidden">
              <div className={`w-full md:w-64 border-r border-border bg-background flex flex-col ${mobileShowChannels ? 'flex' : 'hidden md:flex'}`}>
                <div className="p-4 border-b border-border"><h2 className="font-bold text-sm text-muted-foreground uppercase tracking-wide">Channels</h2></div>
                <div className="flex-1 overflow-y-auto p-3 space-y-6">
                  <div>
                    <button onClick={() => switchChat('global')} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors relative ${activeChat === 'global' ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:bg-card'}`}>
                      <Hash className="w-4 h-4" /> <span className="font-medium text-sm">Global Chat</span>
                      {unreadMessages['global'] && <span className="absolute right-3 w-2 h-2 rounded-full bg-[#7a8da0]"></span>}
                    </button>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground/70 px-3 mb-2 block">Direct Messages</span>
                    {adminUsers.map(u => (
                      <button key={u.id} onClick={() => switchChat(u.id)} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors mb-1 relative ${activeChat === u.id ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:bg-card'}`}>
                        <div className="relative shrink-0">
                          <div className="w-6 h-6 rounded-full bg-[#b8956a]/20 border border-[#b8956a]/30 text-[#b8956a] flex items-center justify-center text-[10px] font-bold overflow-hidden">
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
                    {peerUsers.map(u => (
                      <button key={u.id} onClick={() => switchChat(u.id)} className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors mb-1 relative ${activeChat === u.id ? 'bg-[#3a3530] text-foreground' : 'text-muted-foreground hover:bg-card'}`}>
                        <div className="relative shrink-0">
                          <div className="w-6 h-6 rounded-full bg-[#3a3530] text-foreground/80 flex items-center justify-center text-[10px] font-bold overflow-hidden">
                            {u.avatarUrl ? <img src={u.avatarUrl} alt="D" className="w-full h-full object-cover"/> : getInitials(u.username)}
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
                  <h2 className="font-bold text-foreground">{activeChat === 'global' ? 'Global Chat' : users.find(u=>u.id===activeChat)?.username || 'Unknown'}</h2>
                </div>
                
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  {currentChatMessages.length === 0 && <div className="text-center text-muted-foreground/70 py-10">This is the start of your conversation.</div>}
                  
                  {currentChatMessages.map(msg => {
                    const isMe = msg.senderId === currentUser.id;
                    const isAdmin = msg.senderRole === 'Admin';
                    const senderData = users.find(u => u.id === msg.senderId);

                    return (
                      <div key={msg.id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-foreground shrink-0 overflow-hidden ${isAdmin ? 'bg-[#b8956a]' : isMe ? 'bg-[#7a8da0]' : 'bg-[#8c8279]'}`}>
                          {senderData?.avatarUrl ? <img src={senderData.avatarUrl} alt="Avatar" className="w-full h-full object-cover"/> : getInitials(msg.senderName)}
                        </div>
                        <div className={`max-w-[70%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                          <div className="flex items-baseline gap-2 mb-1 px-1">
                            {!isMe && <span className="text-[11px] font-bold text-foreground/80">{msg.senderName}</span>}
                            <span className="text-[10px] text-muted-foreground/70">{new Date(msg.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                          </div>
                          <div onContextMenu={(e) => { e.preventDefault(); if(msg.text !== 'This message was deleted') setReactionTargetId(msg.id); }} className={`px-4 py-2.5 text-sm flex flex-col gap-2 relative group cursor-pointer ${isMe ? 'bg-[#7a8da0] text-foreground rounded-md rounded-tr-sm' : isAdmin ? 'bg-[#b8956a]/10 border border-[#b8956a]/20 text-foreground rounded-md rounded-tl-sm' : 'bg-[#3a3530] text-foreground rounded-md rounded-tl-sm'} ${msg.text === 'This message was deleted' ? 'italic opacity-60' : ''}`}>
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
                                  {['👍','❤️','🔥','😂','🚀','💀','😭'].map(e => <button key={e} onClick={(ev)=>{ev.stopPropagation(); handleAddReaction(msg.id, e, msg.reactions)}} className="w-8 h-8 flex items-center justify-center hover:bg-card rounded-full transition-all hover:opacity-80 text-lg">{e}</button>)}
                                </motion.div>
                              )}
                            </AnimatePresence>
                            
                            {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                              <div className={`mt-1 flex flex-wrap gap-1 ${isMe ? 'justify-end mr-1' : 'justify-start ml-1'}`}>
                                {Object.entries(msg.reactions).map(([e, count]: any) => (
                                  <span key={e} onClick={(ev) => { ev.stopPropagation(); handleAddReaction(msg.id, e, msg.reactions); }} className="text-[11px] leading-none bg-[#3a3530]/80 text-foreground/80 px-1.5 py-1 rounded-full border border-[#8c8279]/30 flex flex-row items-center gap-1 cursor-pointer hover:bg-card transition-colors">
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
                  
                  {othersTypingList.length > 0 && (
                    <div className="flex gap-3 flex-row items-end mb-2">
                      {activeChat === 'global' ? (
                        <div className="ml-12 text-xs text-muted-foreground italic">
                          {othersTypingList.length === 1 ? `${othersTypingList[0]} is typing...` : othersTypingList.length <= 3 ? `${othersTypingList.join(', ')} are typing...` : `Many people are typing...`}
                        </div>
                      ) : (
                        <><div className="w-9 h-9 rounded-full bg-[#3a3530] flex items-center justify-center text-xs font-bold text-muted-foreground shrink-0 overflow-hidden">
                          {users.find(u=>u.id===activeChat)?.avatarUrl ? <img src={users.find(u=>u.id===activeChat).avatarUrl} className="w-full h-full object-cover"/> : getInitials(othersTypingList[0])}
                        </div><TypingIndicator /></>
                      )}
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
                
                <div className="p-4 bg-background border-t border-border flex items-center gap-2 relative">
                  {showEmojiPicker && (
                    <div className="absolute bottom-full left-4 mb-2 bg-card border border-border rounded-md p-3 flex flex-wrap gap-2 w-64 z-50">
                      {EMOJIS.map(e => (
                        <button key={e} type="button" onClick={() => { setNewMessage(prev => prev + e); setShowEmojiPicker(false); }} className="text-xl hover:bg-[#3a3530] p-1.5 rounded-md transition-colors">{e}</button>
                      ))}
                    </div>
                  )}
                  <Button type="button" onClick={() => setShowEmojiPicker(!showEmojiPicker)} variant="ghost" className="h-12 w-12 rounded-md text-muted-foreground hover:text-foreground hover:bg-card p-0 transition-colors">
                    <Smile className="w-5 h-5"/>
                  </Button>
                  <Button type="button" onClick={handleSendImage} variant="ghost" className="h-12 w-12 rounded-md text-muted-foreground hover:text-foreground hover:bg-card p-0 transition-colors"><ImagePlus className="w-5 h-5"/></Button>
                  <form onSubmit={handleSendMessage} className="flex gap-3 flex-1">
                    <Input value={newMessage} onChange={handleTyping} onPaste={handlePaste} placeholder={activeChat==='global' ? "Message everyone..." : "Send a direct message..."} className="flex-1 bg-card border-border text-foreground rounded-md focus-visible:ring-1 focus-visible:ring-[#8c8279]/30 h-12" />
                    <Button type="submit" disabled={!newMessage.trim()} className="bg-foreground text-background hover:bg-foreground/90 h-12 w-12 rounded-md flex items-center justify-center p-0"><Send className="w-5 h-5 ml-1" /></Button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'bugs' && (
            <div className="max-w-[1600px] mx-auto space-y-6">
              {/* SUB-TABS SWITCH FOR QA CENTER */}
              <div className="flex bg-card/30 p-1 border border-border/80 rounded-md w-full sm:w-64">
                <button
                  type="button"
                  onClick={() => setBugSubTab('active')}
                  className={`flex-1 py-2 rounded-md text-xs font-bold transition-all ${
                    bugSubTab === 'active' 
                      ? 'bg-[#3a3530] text-foreground border border-border/20 shadow-sm' 
                      : 'text-muted-foreground hover:text-foreground/80'
                  }`}
                >
                  Active Bugs
                </button>
                <button
                  type="button"
                  onClick={() => setBugSubTab('report')}
                  className={`flex-1 py-2 rounded-md text-xs font-bold transition-all ${
                    bugSubTab === 'report' 
                      ? 'bg-[#a05a50] text-foreground border border-border/20 shadow-sm' 
                      : 'text-muted-foreground hover:text-foreground/80'
                  }`}
                >
                  Submit Report
                </button>
              </div>

              {bugSubTab === 'report' && (
                <div className="bg-card border border-border rounded-md p-6 animate-in fade-in-50 duration-200">
                  <div className="mb-6 border-b border-border pb-4 flex justify-between items-center">
                    <div>
                      <h3 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-2">
                        <Plus className="w-4 h-4 text-[#a05a50]" />
                        Submit Bug Report
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1">Discovered a new bug? Report it here so the team can track and resolve it.</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-2 col-span-1 md:col-span-1">
                        <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Bug Title</label>
                        <Input value={newReport.title} onChange={e => setNewReport({...newReport, title: e.target.value, type: 'Bug'})} placeholder="Describe the issue concisely" className="bg-background border-border text-xs h-10" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Severity</label>
                        <select value={newReport.severity} onChange={e => setNewReport({...newReport, severity: e.target.value, type: 'Bug'})} className="w-full h-10 bg-background border border-border rounded-md px-3 text-xs text-foreground outline-none">
                          <option value="Minor">Minor</option>
                          <option value="Moderate">Moderate</option>
                          <option value="Major">Major</option>
                          <option value="Critical">Critical</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Platform</label>
                        <select value={newReport.platform} onChange={e => setNewReport({...newReport, platform: e.target.value, type: 'Bug'})} className="w-full h-10 bg-background border border-border rounded-md px-3 text-xs text-foreground outline-none">
                          <option value="Desktop">Desktop</option>
                          <option value="Mobile">Mobile</option>
                          <option value="Console">Console</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Reproduction Steps & Details</label>
                      <textarea value={newReport.description} onChange={e => setNewReport({...newReport, description: e.target.value, type: 'Bug'})} placeholder="Provide clear steps to reproduce the bug" className="w-full h-24 bg-background border border-border rounded-md p-3 text-xs text-foreground focus:outline-none resize-none" />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                      <div className="flex items-center gap-3">
                        <Button onClick={() => handleAttachReportFile('video')} variant="outline" className="border-border bg-background hover:bg-[#3a3530] h-9 text-xs rounded-md">
                          <Video className="w-3.5 h-3.5 mr-2 text-muted-foreground" /> Attach Media
                        </Button>
                        {newReport.files.length > 0 && (
                          <div className="flex gap-2">
                            {newReport.files.map((f, i) => (
                              <span key={i} className="text-[10px] bg-background border border-border text-foreground/80 px-2.5 py-1 rounded-md flex items-center gap-1.5" title={f.name}>
                                {f.name.length > 15 ? f.name.substring(0, 12) + "..." : f.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <Button onClick={() => { handleSubmitReport('Bug'); setBugSubTab('active'); }} className="bg-[#a05a50] text-foreground hover:bg-[#a05a50]/90 h-9 font-bold text-xs px-5 rounded-md">
                        File Bug Report
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {bugSubTab === 'active' && (
                <div className="space-y-6 animate-in fade-in-50 duration-200">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <h2 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-card flex items-center justify-center border border-border"><ListTodo className="w-4 h-4 text-muted-foreground"/></span> 
                      Active Bug Reports
                    </h2>
                    <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                      {/* Status switcher removed - Testing desk moved to separate tab */}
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
                    if (bug.status === 'On Testing' || bug.status === 'Fixed') return false;
                    if (filterSeverityBugs !== 'All' && bug.severity !== filterSeverityBugs) return false;
                    if (searchQueryBugs && !bug.title.toLowerCase().includes(searchQueryBugs.toLowerCase())) return false;
                    return true;
                  }).length === 0 ? (
                    <div className="text-center py-16 text-muted-foreground/70 border border-dashed border-border rounded-md bg-card/20">
                      No bug reports found.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {bugReports.filter(bug => {
                        if (bug.type === 'Feedback') return false;
                        if (bug.status === 'On Testing' || bug.status === 'Fixed') return false;
                        if (filterSeverityBugs !== 'All' && bug.severity !== filterSeverityBugs) return false;
                        if (searchQueryBugs && !bug.title.toLowerCase().includes(searchQueryBugs.toLowerCase())) return false;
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
                            <div onClick={() => setExpandedBugId(isExpanded ? null : bug.id)} className="p-5 flex flex-col md:flex-row md:items-center justify-between cursor-pointer select-none gap-4">
                              <div className="flex items-center gap-4">
                                <div className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${bug.type === 'Bug' ? 'bg-[#a05a50]/10 text-[#a05a50]' : 'bg-[#7a8da0]/10 text-[#7a8da0]'}`}>
                                  {bug.type === 'Bug' ? <Bug className="w-5 h-5"/> : <Lightbulb className="w-5 h-5"/>}
                                </div>
                                <div>
                                  <h3 className="font-bold text-foreground hover:text-foreground transition-colors">{bug.title}</h3>
                                  <p className="text-xs text-muted-foreground mt-1">Reported by: <span className="font-bold text-[#a05a50]">{reporterName}</span> • {new Date(bug.createdAt).toLocaleDateString()}</p>
                                </div>
                              </div>
                              <div className="flex flex-col md:flex-row items-start md:items-center justify-between md:justify-end gap-3 md:gap-6 w-full md:w-auto pl-14 md:pl-0 mt-2 md:mt-0">
                                <div className="flex gap-2">
                                  {bug.severity && <span className="text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wide bg-[#a05a50]/10 text-[#a05a50] border border-[#a05a50]/20">{bug.severity}</span>}
                                  {bug.platform && <span className="text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wide bg-[#7a8da0]/10 text-[#7a8da0] border border-[#7a8da0]/20">{bug.platform}</span>}
                                </div>
                                <div className="flex items-center gap-6">
                                  <span className={`text-[10px] px-3 py-1.5 rounded-full font-bold uppercase tracking-wide border ${
                                    bug.status === 'Fixed' ? 'text-[#7a9e7e] bg-[#7a9e7e]/10 border-[#7a9e7e]/20' :
                                    bug.status === 'In Progress' ? 'text-[#7a8da0] bg-[#7a8da0]/10 border-[#7a8da0]/20' :
                                    bug.status === 'Reopened' ? 'text-[#a05a50] bg-[#a05a50]/10 border-[#a05a50]/20' :
                                    bug.status === 'Not a Bug' ? 'text-muted-foreground bg-card/50 border-border' :
                                    'text-[#b8956a] bg-[#b8956a]/10 border-[#b8956a]/20'
                                  }`}>
                                    {bug.status}
                                  </span>
                                  {isExpanded ? <ChevronUp className="w-5 h-5 text-muted-foreground hidden md:block" /> : <ChevronDown className="w-5 h-5 text-muted-foreground transition-colors hidden md:block" />}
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

                                    {(() => {
                                      const commentsList = parseComments(bug.adminComment);
                                      return (
                                        <div className="mt-4 space-y-4 pt-4 border-t border-border/50">
                                          {commentsList.length > 0 && (
                                            <div className="space-y-2">
                                              <h4 className="text-[10px] font-bold uppercase text-[#b8956a] tracking-wide mb-1">History & Comments</h4>
                                              <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                                                {commentsList.map((c: any, index: number) => {
                                                  const isSystem = c.role === 'Log';
                                                  return (
                                                    <div key={index} className={`p-3 rounded-md border text-xs leading-relaxed ${
                                                      isSystem 
                                                        ? 'bg-[#7a8da0]/5 border-[#7a8da0]/10 text-muted-foreground' 
                                                        : c.role === 'Admin' || c.role === 'Developer'
                                                          ? 'bg-[#b8956a]/10 border-[#b8956a]/20 text-[#b8956a]'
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
                                          )}
                                          
                                          {/* General Comment Input */}
                                          <div className="flex gap-2">
                                            <Input 
                                              placeholder="Leave feedback or instructions..." 
                                              className="bg-card border-border text-xs h-9 rounded-md flex-1"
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
                                              className="h-9 bg-[#3a3530] hover:bg-[#3a3530] text-foreground rounded-md text-xs font-semibold px-4"
                                            >
                                              Comment
                                            </Button>
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {(() => {
                                      const showReopen = bug.status === 'Fixed';
                                      const showTesterActions = bug.status === 'On Testing';
                                      
                                      if (!showReopen && !showTesterActions) return null;
                                      
                                      const skippedDirectly = showReopen && !parseComments(bug.adminComment).some((c: any) => c.role === 'Log' && c.text.toLowerCase().includes('status to on testing'));
                                      
                                      if (skippedDirectly) {
                                        const reactions = getBugReactions(bug.adminComment);
                                        const userVotedYes = reactions.yes.includes(currentUser.username);
                                        const userVotedDeny = reactions.deny.includes(currentUser.username);
                                        
                                        return (
                                          <div className="mt-4 pt-4 border-t border-border/50 space-y-3">
                                            <h4 className="text-[10px] font-bold uppercase text-[#b8956a] tracking-wide">Verification Reactions (Direct Admin Fix)</h4>
                                            <p className="text-xs text-muted-foreground leading-relaxed">Admin marked this fixed directly. Testers, please confirm if it works or deny to reopen. 3 negative verification votes will automatically return it to Dev.</p>
                                            
                                            <div className="flex gap-3">
                                              <div className="flex-1 relative">
                                                <motion.button 
                                                  whileHover={{ scale: 1.03 }}
                                                  whileTap={{ scale: 0.97 }}
                                                  onClick={async () => {
                                                    triggerReactionAnimation(bug.id, 'yes');
                                                    const updated = saveBugReaction(bug.adminComment, currentUser.username, 'yes');
                                                    const parsedReactions = getBugReactions(updated);
                                                    
                                                    if (parsedReactions.yes.length >= 3) {
                                                      toast.loading("Bug solved by 3 confirm votes! Permanently removing...");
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
                                                      await deleteBugReport(bug.id);
                                                      setBugReports(prev => prev.filter(b => b.id !== bug.id));
                                                      toast.dismiss();
                                                      toast.success("Bug permanently solved and removed from system!");
                                                    } else {
                                                      await updateBugReport(bug.id, { adminComment: updated });
                                                      setBugReports(prev => prev.map(b => b.id === bug.id ? { ...b, adminComment: updated } : b));
                                                      toast.success("Reaction updated!");
                                                    }
                                                  }}
                                                  className={`w-full flex items-center justify-center gap-2 h-9 text-xs font-semibold rounded-md border transition-all ${
                                                    userVotedYes 
                                                      ? 'bg-[#7a9e7e]/20 text-[#7a9e7e] border-[#7a9e7e]/40' 
                                                      : 'bg-card border-border hover:bg-[#3a3530] text-foreground'
                                                  }`}
                                                >
                                                  <ThumbsUp className="w-4 h-4" />
                                                  Confirm Fix ({reactions.yes.length})
                                                </motion.button>
                                                
                                                <AnimatePresence>
                                                  {reactionParticles.filter(p => p.bugId === bug.id && p.type === 'yes').map(p => (
                                                    <motion.div
                                                      key={p.id}
                                                      initial={{ opacity: 1, y: 0, scale: 0.6, x: p.x }}
                                                      animate={{ opacity: 0, y: -70, scale: 1.6, rotate: p.x * 1.5 }}
                                                      exit={{ opacity: 0 }}
                                                      transition={{ duration: 1.0, ease: "easeOut" }}
                                                      className="absolute pointer-events-none text-[#7a9e7e] flex items-center justify-center"
                                                      style={{ left: '50%', top: '-10px', transform: 'translateX(-50%)', zIndex: 50 }}
                                                    >
                                                      <ThumbsUp className="w-5 h-5 fill-current" />
                                                    </motion.div>
                                                  ))}
                                                </AnimatePresence>
                                              </div>
                                              
                                              <div className="flex-1 relative">
                                                <motion.button 
                                                  whileHover={{ scale: 1.03 }}
                                                  whileTap={{ scale: 0.97 }}
                                                  onClick={async () => {
                                                    triggerReactionAnimation(bug.id, 'deny');
                                                    const currentDenyCount = reactions.deny.length;
                                                    const isReopening = !userVotedDeny && (currentDenyCount + 1 >= 3);
                                                    
                                                    let promptText = "Please provide your feedback / reason for denying this fix:";
                                                    if (isReopening) {
                                                      promptText = "WARNING: Your vote will be the 3rd negative verification vote! This will automatically REOPEN this bug. Please explain the issue in detail:";
                                                    }
                                                    
                                                    const feedback = prompt(promptText);
                                                    if (feedback === null) return; // cancel
                                                    
                                                    let updated = saveBugReaction(bug.adminComment, currentUser.username, 'deny');
                                                    if (feedback.trim()) {
                                                      updated = appendComment(updated, `Verification Denied Feedback: ${feedback}`, currentUser.username, currentUser.role);
                                                    }
                                                    
                                                    if (isReopening) {
                                                      updated = appendComment(updated, `Bug automatically reopened due to 3 negative verification votes.`, 'System', 'Log');
                                                      await updateBugReport(bug.id, { 
                                                        status: 'Reopened', 
                                                        adminComment: updated,
                                                        adminId: currentUser.id
                                                      });
                                                      setBugReports(prev => prev.map(b => b.id === bug.id ? { 
                                                        ...b, 
                                                        status: 'Reopened', 
                                                        adminComment: updated,
                                                        adminId: currentUser.id
                                                      } : b));
                                                      
                                                      // Notify the developer who marked it fixed (bug.adminId)
                                                      if (bug.adminId) {
                                                        const msgObj = {
                                                          senderId: currentUser.id,
                                                          senderName: currentUser.username,
                                                          senderRole: currentUser.role,
                                                          text: `System Alert: Bug report "${bug.title}" has been automatically Reopened due to 3 negative verification votes. Feedback from ${currentUser.username}: ${feedback}`,
                                                          receiverId: bug.adminId,
                                                          imageUrl: null
                                                        };
                                                        await sendMessageDB(msgObj);
                                                      }
                                                      
                                                      toast.error("Bug reopened and developers notified!");
                                                    } else {
                                                      await updateBugReport(bug.id, { adminComment: updated });
                                                      setBugReports(prev => prev.map(b => b.id === bug.id ? { ...b, adminComment: updated } : b));
                                                      toast.success("Reaction updated!");
                                                    }
                                                  }}
                                                  className={`w-full flex items-center justify-center gap-2 h-9 text-xs font-semibold rounded-md border transition-all ${
                                                    userVotedDeny 
                                                      ? 'bg-[#a05a50]/20 text-[#a05a50] border-[#a05a50]/40' 
                                                      : 'bg-card border-border hover:bg-[#3a3530] text-foreground'
                                                  }`}
                                                >
                                                  <ThumbsDown className="w-4 h-4" />
                                                  Deny Fix ({reactions.deny.length})
                                                </motion.button>
                                                
                                                <AnimatePresence>
                                                  {reactionParticles.filter(p => p.bugId === bug.id && p.type === 'deny').map(p => (
                                                    <motion.div
                                                      key={p.id}
                                                      initial={{ opacity: 1, y: 0, scale: 0.6, x: p.x }}
                                                      animate={{ opacity: 0, y: -70, scale: 1.6, rotate: p.x * 1.5 }}
                                                      exit={{ opacity: 0 }}
                                                      transition={{ duration: 1.0, ease: "easeOut" }}
                                                      className="absolute pointer-events-none text-[#a05a50] flex items-center justify-center"
                                                      style={{ left: '50%', top: '-10px', transform: 'translateX(-50%)', zIndex: 50 }}
                                                    >
                                                      <ThumbsDown className="w-5 h-5 fill-current" />
                                                    </motion.div>
                                                  ))}
                                                </AnimatePresence>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      }
                                      
                                      return (
                                        <>
                                          <div className="space-y-2 mt-4 pt-4 border-t border-border/50">
                                            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Comment / Reason (Why are you changing this status?)</label>
                                            <textarea
                                              value={bugComment}
                                              onChange={e => setBugComment(e.target.value)}
                                              placeholder="Explain transition reason (optional)"
                                              className="w-full h-20 bg-background border border-border rounded-md p-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#8c8279]/30 resize-none placeholder:text-muted-foreground/50"
                                            />
                                          </div>

                                          <div className="pt-4 flex flex-wrap gap-2">
                                            {showTesterActions && (
                                              <>
                                                <Button onClick={() => handleUpdateBugStatus(bug.id, 'Fixed')} variant="outline" className="flex-1 bg-card border-[#7a9e7e]/20 text-[#7a9e7e] hover:bg-[#7a9e7e]/10 hover:text-[#7a9e7e] text-xs h-9">Mark Fixed</Button>
                                                <Button onClick={() => handleUpdateBugStatus(bug.id, 'Reopened')} variant="outline" className="flex-1 bg-card border-border text-muted-foreground hover:bg-[#3a3530] hover:text-foreground/80 text-xs h-9">Return to Dev</Button>
                                              </>
                                            )}
                                            {showReopen && (
                                              <Button onClick={() => handleUpdateBugStatus(bug.id, 'Reopened')} variant="outline" className="flex-1 bg-card border-border text-muted-foreground hover:bg-[#3a3530] hover:text-foreground/80 text-xs h-9">Reopen</Button>
                                            )}
                                          </div>
                                        </>
                                      );
                                    })()}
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

          {activeTab === 'testing' && (
            <div className="max-w-[1600px] mx-auto space-y-6 animate-in fade-in duration-200">
              <div>
                <h2 className="text-xl font-medium text-foreground mb-1">Testing Desk</h2>
                <p className="text-sm text-muted-foreground">Verify resolved issues and confirm fixes or return them to development.</p>
              </div>
              
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card/30 p-4 border border-border rounded-md">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex bg-card/50 p-1 border border-border rounded-md w-full sm:w-auto">
                    {[
                      { key: 'All', label: 'All' },
                      { key: 'On Testing', label: 'Pending to Test' },
                      { key: 'Fixed', label: 'Confirmed Fixed' }
                    ].map(item => (
                      <button 
                        key={item.key} 
                        onClick={() => setTestingStatusFilter(item.key)} 
                        className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                          testingStatusFilter === item.key 
                            ? 'bg-[#3a3530] text-foreground' 
                            : 'text-muted-foreground hover:text-foreground/80'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                  <div className="relative flex-1 sm:flex-initial w-full sm:w-auto">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input 
                      value={testingSearch} 
                      onChange={e=>setTestingSearch(e.target.value)} 
                      placeholder="Search testing desk..." 
                      className="pl-9 bg-card/50 border-border text-xs h-8 w-full sm:w-44 focus-visible:ring-1 focus-visible:ring-[#8c8279]/30" 
                    />
                  </div>
                  
                  <select 
                    value={testingSeverityFilter} 
                    onChange={e=>setTestingSeverityFilter(e.target.value)} 
                    className="bg-card/50 border border-border rounded-md text-xs h-8 px-2 text-foreground/80 focus:outline-none w-full sm:w-auto"
                  >
                    <option value="All">All Severities</option>
                    <option value="Minor">Minor</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Major">Major</option>
                    <option value="Critical">Critical</option>
                  </select>

                  <select 
                    value={testingPlatformFilter} 
                    onChange={e=>setTestingPlatformFilter(e.target.value)} 
                    className="bg-card/50 border border-border rounded-md text-xs h-8 px-2 text-foreground/80 focus:outline-none w-full sm:w-auto"
                  >
                    <option value="All">All Platforms</option>
                    <option value="Desktop">Desktop</option>
                    <option value="Mobile">Mobile</option>
                    <option value="Console">Console</option>
                  </select>
                </div>
              </div>
              
              <div className="bg-card border border-border rounded-md p-6">
                {(() => {
                  const testingBugs = bugReports.filter(b => {
                    if (b.type === 'Feedback') return false;
                    if (b.status !== 'On Testing' && b.status !== 'Fixed') return false;
                    if (testingStatusFilter !== 'All' && b.status !== testingStatusFilter) return false;
                    if (testingPlatformFilter !== 'All' && b.platform !== testingPlatformFilter) return false;
                    if (testingSeverityFilter !== 'All' && b.severity !== testingSeverityFilter) return false;
                    if (testingSearch && !b.title.toLowerCase().includes(testingSearch.toLowerCase()) && !b.description?.toLowerCase().includes(testingSearch.toLowerCase())) return false;
                    return true;
                  });
                  if (testingBugs.length === 0) {
                    return (
                      <div className="py-12 text-center text-muted-foreground text-sm">
                        No bugs match the specified filter criteria.
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-4">
                      {testingBugs.map(bug => {
                        const isExpanded = expandedBugId === bug.id;
                        const reporterName = users.find(u => u.id === bug.reporterId)?.username || 'Unknown Tester';
                        
                        return (
                          <div key={bug.id} className={`rounded-md border transition-all duration-300 overflow-hidden ${isExpanded ? 'bg-card border-[#8c8279]/30' : 'bg-card/50 border-border/50 hover:bg-card/80 hover:border-[#8c8279]/30'}`}>
                            <div onClick={() => setExpandedBugId(isExpanded ? null : bug.id)} className="group p-5 flex flex-col md:flex-row md:items-center justify-between cursor-pointer select-none gap-4">
                              <div className="flex items-center gap-4">
                                <div className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${bug.status === 'On Testing' ? 'bg-[#b8956a]/10 text-[#b8956a]' : 'bg-[#7a9e7e]/10 text-[#7a9e7e]'}`}>
                                  <Bug className="w-5 h-5"/>
                                </div>
                                <div>
                                  <h3 className="font-bold text-foreground group-hover:text-foreground transition-colors">{bug.title}</h3>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    Reported by: <span className="font-semibold text-foreground/80">{reporterName}</span> • Status: <span className={`font-bold ${bug.status === 'On Testing' ? 'text-[#b8956a]' : 'text-[#7a9e7e]'}`}>{bug.status === 'On Testing' ? 'Pending to Test' : 'Confirmed Fixed'}</span>
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                {bug.severity && <span className="text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wide bg-[#a05a50]/10 text-[#a05a50] border border-[#a05a50]/15">{bug.severity}</span>}
                                {bug.platform && <span className="text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wide bg-[#7a8da0]/10 text-[#7a8da0] border border-[#7a8da0]/15">{bug.platform}</span>}
                                {isExpanded ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground group-hover:text-foreground/80 transition-colors" />}
                              </div>
                            </div>
                            
                            <AnimatePresence>
                              {isExpanded && (
                                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="border-t border-border bg-background/50">
                                  <div className="p-6 space-y-6 md:pl-[4.5rem]">
                                    <div>
                                      <h4 className="text-[10px] font-bold uppercase text-muted-foreground tracking-wide mb-2">Description / Reproduction Steps</h4>
                                      <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">{bug.description}</p>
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
                                    
                                    {(() => {
                                      const commentsList = parseComments(bug.adminComment);
                                      return (
                                        <div className="mt-4 space-y-4 pt-4 border-t border-border/50">
                                          {commentsList.length > 0 && (
                                            <div className="space-y-2">
                                              <h4 className="text-[10px] font-bold uppercase text-[#b8956a] tracking-wide mb-1">History & Comments</h4>
                                              <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                                                {commentsList.map((c: any, index: number) => {
                                                  const isSystem = c.role === 'Log';
                                                  return (
                                                    <div key={index} className={`p-3 rounded-md border text-xs leading-relaxed ${
                                                      isSystem 
                                                        ? 'bg-[#7a8da0]/5 border-[#7a8da0]/10 text-muted-foreground' 
                                                        : c.role === 'Admin' || c.role === 'Developer'
                                                          ? 'bg-[#b8956a]/10 border-[#b8956a]/20 text-[#b8956a]'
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
                                          )}
                                          
                                          <div className="flex gap-2">
                                            <Input 
                                              placeholder="Leave feedback or instructions..." 
                                              className="bg-card border-border text-xs h-9 rounded-md flex-1"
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
                                              className="h-9 bg-[#3a3530] hover:bg-[#3a3530] text-foreground rounded-md text-xs font-semibold px-4"
                                            >
                                              Comment
                                            </Button>
                                          </div>
                                        </div>
                                      );
                                    })()}
                                    
                                    {(() => {
                                      const showReopen = bug.status === 'Fixed';
                                      const showTesterActions = bug.status === 'On Testing';
                                      
                                      if (!showReopen && !showTesterActions) return null;
                                      
                                      return (
                                        <div className="space-y-4 pt-4 border-t border-border/50">
                                          <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Transition Notes</label>
                                            <textarea
                                              value={bugComment}
                                              onChange={e => setBugComment(e.target.value)}
                                              placeholder="Explain transition reason (optional)"
                                              className="w-full h-20 bg-background border border-border rounded-md p-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#8c8279]/30 resize-none placeholder:text-muted-foreground/50"
                                            />
                                          </div>
                                          
                                          <div className="flex gap-2">
                                            {showTesterActions && (
                                              <>
                                                <Button onClick={() => handleUpdateBugStatus(bug.id, 'Fixed')} variant="outline" className="flex-1 bg-card border-[#7a9e7e]/20 text-[#7a9e7e] hover:bg-[#7a9e7e]/10 hover:text-[#7a9e7e] text-xs h-9">Mark Fixed</Button>
                                                <Button onClick={() => handleUpdateBugStatus(bug.id, 'Reopened')} variant="outline" className="flex-1 bg-card border-border text-muted-foreground hover:bg-[#3a3530] hover:text-foreground/80 text-xs h-9">Return to Dev</Button>
                                              </>
                                            )}
                                            {showReopen && (
                                              <Button onClick={() => handleUpdateBugStatus(bug.id, 'Reopened')} variant="outline" className="flex-1 bg-card border-border text-muted-foreground hover:bg-[#3a3530] hover:text-foreground/80 text-xs h-9">Reopen</Button>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {activeTab === 'feedback' && (() => {
            const pendingFeedback = bugReports.filter(b => b.type === 'Feedback' && b.reporterId === currentUser.id);
            const filteredFeedback = pendingFeedback.filter(fb => {
              const matchSearch = !feedbackSearch || fb.title.toLowerCase().includes(feedbackSearch.toLowerCase()) || fb.description?.toLowerCase().includes(feedbackSearch.toLowerCase());
              const matchStatus = feedbackFilter === 'All' || (feedbackFilter === 'Pending' && fb.status === 'New') || (feedbackFilter === 'Accepted' && fb.status === 'On Testing') || (feedbackFilter === 'Rejected' && fb.status === 'Fixed');
              return matchSearch && matchStatus;
            });
            return (
              <div className="max-w-[1600px] mx-auto space-y-8">
                {/* SUBMIT FEEDBACK FORM */}
                <div className="bg-card border border-border rounded-md p-6">
                  <div className="mb-6 border-b border-border pb-4 flex justify-between items-center">
                    <div>
                      <h3 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-2">
                        <Plus className="w-4 h-4 text-[#7a8da0]" />
                        Submit Feature Idea or Feedback
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1">Have a cool feature idea or lobby improvement suggestion? Share it with the team.</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Suggestion Title</label>
                      <Input value={newReport.title} onChange={e => setNewReport({...newReport, title: e.target.value, type: 'Feedback'})} placeholder="Describe your feature idea" className="bg-background border-border text-xs h-10" />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Idea Description & Benefits</label>
                      <textarea value={newReport.description} onChange={e => setNewReport({...newReport, description: e.target.value, type: 'Feedback'})} placeholder="Provide details about your suggestion" className="w-full h-24 bg-background border border-border rounded-md p-3 text-xs text-foreground focus:outline-none resize-none" />
                    </div>

                    <div className="flex items-center justify-end pt-2">
                      <Button onClick={() => handleSubmitReport('Feedback')} className="bg-[#7a8da0] text-foreground hover:bg-[#7a8da0]/90 h-9 font-bold text-xs px-5 rounded-md">
                        Submit Suggestion
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="h-px bg-border/40 my-6" />

                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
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
                    <p className="text-xs text-muted-foreground mt-2">Review feature ideas and suggestions submitted by testers and developers. Suggest your own ideas above.</p>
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
                      const isAccepted = fb.status === 'On Testing';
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
                              <span className="font-bold">{isAccepted ? '✅ note:' : '❌ Rejection reason:'}</span> {fb.adminComment}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </motion.div>
  );
}
