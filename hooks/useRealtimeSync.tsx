import React, { useState, useEffect, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import {
  fetchUsers,
  fetchTasks,
  fetchMessages,
  fetchBugReports,
  sendMessageDB,
  deleteMessageDB
} from '@/lib/db';
import { playNotificationSound } from '@/lib/sound';
import type {
  UserProfile, Task, BugReport, ChatMessage, PresenceStatus,
} from '@/lib/types';

/** Simplified shape of a supabase postgres_changes payload for our tables. */
export interface RealtimePayload<T> {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: T;
  old: Partial<T>;
}

/** System notification persisted per-user in localStorage. */
export interface SyncNotification {
  id: string | number;
  title: string;
  description: string;
  createdAt: string;
  read: boolean;
  msgId?: string | number;
}

export function useRealtimeSync(currentUser: UserProfile | null) {
  const supabase = createClient();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [bugReports, setBugReports] = useState<BugReport[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Presence & Chat states
  const [myStatus, setMyStatus] = useState<PresenceStatus>('online');
  const [userStatuses, setUserStatuses] = useState<{ [key: string]: string }>({});
  const [typingUsers, setTypingUsers] = useState<{ [key: string]: string }>({});
  const [activeChat, setActiveChat] = useState<string>('global');
  const [unreadMessages, setUnreadMessages] = useState<{ [key: string]: boolean }>({});
  const [notifications, setNotifications] = useState<SyncNotification[]>([]);

  // Refs to avoid closing over stale state in subscriptions
  const currentUserRef = useRef<UserProfile | null>(currentUser);
  const activeChatRef = useRef<string>(activeChat);
  const tasksRef = useRef<Task[]>(tasks);
  const usersRef = useRef<UserProfile[]>(users);
  const bugReportsRef = useRef<BugReport[]>(bugReports);
  const myStatusRef = useRef<PresenceStatus>(myStatus);

  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);
  useEffect(() => { activeChatRef.current = activeChat; }, [activeChat]);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);
  useEffect(() => { usersRef.current = users; }, [users]);
  useEffect(() => { bugReportsRef.current = bugReports; }, [bugReports]);
  useEffect(() => { myStatusRef.current = myStatus; }, [myStatus]);

  const broadcastChannelRef = useRef<RealtimeChannel | null>(null);
  const statusChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // 1. Initial Data Fetching on mount/user load
  useEffect(() => {
    if (!currentUser) return;

    // Load initial local storage status if present
    const savedStatus = localStorage.getItem('myStatus') as PresenceStatus | null;
    if (savedStatus) {
      setMyStatus(savedStatus);
    }

    const loadInitialData = async () => {
      try {
        const [dbTasks, dbMsgs, dbUsers, dbBugs] = await Promise.all([
          fetchTasks(),
          fetchMessages(),
          fetchUsers(),
          fetchBugReports()
        ]);
        setTasks(dbTasks);
        setMessages(dbMsgs);
        setUsers(dbUsers);
        setBugReports(dbBugs);
      } catch (err) {
        console.error("Failed to load real-time synchronizer data:", err);
      }
    };
    loadInitialData();
    // Key on the id: profile edits create a new object identity and must not refetch everything
  }, [currentUser?.id]);

  // 2. Real-time Subscriptions setup
  useEffect(() => {
    if (!currentUser) return;

    // A. Real-time Messages
    const msgChannel = supabase.channel('realtime_sync_msgs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (rawPayload) => {
        // Cast: supabase's RealtimePostgresChangesPayload union ({} for `new`
        // on DELETE) doesn't unify with our simpler per-table shape.
        const payload = rawPayload as unknown as RealtimePayload<ChatMessage>;
        // The subscriptions only exist while currentUser is set (guard above),
        // so the ref is non-null inside these callbacks.
        const me = currentUserRef.current!;
        if (payload.eventType === 'INSERT') {
          setMessages(prev => prev.some(m => m.id === payload.new.id) ? prev : [...prev, payload.new]);

          const isMyDM = payload.new.senderId !== me.id && payload.new.receiverId === me.id;

          // Custom system chime & notification logic
          if (isMyDM) {
            const isSystemNotification = payload.new.text && (
              payload.new.text.startsWith("System Alert:") || 
              payload.new.text.startsWith("Feedback Review:") || 
              payload.new.text.startsWith("Feedback Accepted:") ||
              payload.new.text.startsWith("Test Request:") ||
              payload.new.text.startsWith("Devoler:") ||
              payload.new.text.startsWith("Reopen:")
            );

            if (isSystemNotification) {
              const localData = localStorage.getItem(`notifications_${me.id}`);
              let list: SyncNotification[] = [];
              if (localData) {
                try { list = JSON.parse(localData); } catch (e) {}
              }

              const parts = payload.new.text!.split(":");
              const newNotif: SyncNotification = {
                id: `system_msg_${payload.new.id}`,
                title: parts[0].trim(),
                description: parts.slice(1).join(":").trim(),
                createdAt: payload.new.createdAt || new Date().toISOString(),
                read: false,
                msgId: payload.new.id
              };

              if (!list.some(n => n.id === newNotif.id)) {
                list.unshift(newNotif);
                localStorage.setItem(`notifications_${me.id}`, JSON.stringify(list));
                setNotifications(list);
                
                playNotificationSound(myStatusRef.current);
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
              return;
            }

            if (activeChatRef.current !== payload.new.senderId) {
              setUnreadMessages(prev => ({ ...prev, [payload.new.senderId]: true }));
              
              if (myStatusRef.current !== 'dnd') {
                playNotificationSound(myStatusRef.current);
                toast.custom((t) => (
                  <div 
                    onClick={() => { switchChat(payload.new.senderId); toast.dismiss(t); }} 
                    className="bg-[#24211e] border border-[#8c8279]/30 text-foreground p-4 rounded-md shadow-lg flex items-center gap-3 cursor-pointer hover:border-[#8c8279]/60 transition-all select-none animate-in fade-in slide-in-from-bottom-5"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#3a3530] border border-[#8c8279]/30 flex items-center justify-center text-xs font-bold shrink-0">
                      U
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
          
          if ((payload.new.receiverId === 'global' || !payload.new.receiverId) && activeChatRef.current !== 'global' && payload.new.senderId !== me.id) {
            setUnreadMessages(prev => ({ ...prev, 'global': true }));
          }
        } else if (payload.eventType === 'UPDATE') {
          setMessages(prev => prev.map(m => m.id === payload.new.id ? payload.new : m));
        } else if (payload.eventType === 'DELETE') {
          setMessages(prev => prev.filter(m => m.id !== payload.old.id));
        }
      }).subscribe();

    // B. Real-time Tasks
    const taskChannel = supabase.channel('realtime_sync_tasks')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (rawPayload) => {
        const payload = rawPayload as unknown as RealtimePayload<Task>;
        const getDevName = (devId: string | null | undefined) => {
          const dev = usersRef.current.find(u => u.id === devId);
          return dev ? dev.username : 'A developer';
        };

        if (payload.eventType === 'INSERT') {
          setTasks(prev => prev.some(t => t.id === payload.new.id) ? prev : [payload.new, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          const oldTask = tasksRef.current.find(t => t.id === payload.new.id);
          if (oldTask && oldTask.status !== payload.new.status) {
            if ((payload.new.status === 'In Review' || payload.new.status === 'Waiting on Test') && currentUserRef.current!.role === 'Admin') {
              toast.info(`${getDevName(payload.new.devId)} submitted task for review: ${payload.new.title}`);
            }
            if ((payload.new.status === 'In Progress' || payload.new.status === 'Open') && oldTask.status !== 'Needs Revision' && currentUserRef.current!.role === 'Admin') {
              toast.info(`${getDevName(payload.new.devId)} started task: ${payload.new.title}`);
            }
          }
          setTasks(prev => prev.map(t => t.id === payload.new.id ? payload.new : t));
        } else if (payload.eventType === 'DELETE') {
          setTasks(prev => prev.filter(t => t.id !== payload.old.id));
        }
      }).subscribe();

    // C. Real-time Bug Reports
    const bugChannel = supabase.channel('realtime_sync_bugs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bug_reports' }, (rawPayload) => {
        const payload = rawPayload as unknown as RealtimePayload<BugReport>;
        const mapBug = (b: BugReport): BugReport => {
          if (!b) return b;
          return {
            ...b,
            reporterId: b.reporterId !== undefined ? b.reporterId : b.reporterid,
            adminComment: b.adminComment !== undefined ? b.adminComment : b.admincomment,
            adminId: b.adminId !== undefined ? b.adminId : b.adminid,
            createdAt: (b.createdAt !== undefined ? b.createdAt : b.createdat) as string
          };
        };

        if (payload.eventType === 'INSERT') {
          const mapped = mapBug(payload.new);
          setBugReports(prev => prev.some(b => b.id === mapped.id) ? prev : [mapped, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          const mapped = mapBug(payload.new);
          const oldBug = bugReportsRef.current.find(b => b.id === mapped.id);
          
          // Notify testers/developers of test status pending confirmation
          if (mapped.status === 'Fixed Pending to test' && (!oldBug || oldBug.status !== 'Fixed Pending to test') && mapped.type !== 'Feedback') {
            playNotificationSound(myStatusRef.current);
            toast(`Bug Ready for Testing: "${mapped.title}"`, {
              style: {
                background: 'rgba(28, 25, 23, 0.95)',
                border: '1px solid rgba(184, 149, 106, 0.3)',
                color: '#f5f5f4',
              },
              description: "Please verify and confirm fixed.",
              duration: 8000
            });
          }
          setBugReports(prev => prev.map(b => b.id === mapped.id ? mapped : b));
        } else if (payload.eventType === 'DELETE') {
          setBugReports(prev => prev.filter(b => b.id !== payload.old.id));
        }
      }).subscribe();

    // D. Real-time Users
    const userChannel = supabase.channel('realtime_sync_users')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (rawPayload) => {
        const payload = rawPayload as unknown as RealtimePayload<UserProfile>;
        if (payload.eventType === 'INSERT') {
          setUsers(prev => prev.some(u => u.id === payload.new.id) ? prev : [...prev, payload.new]);
        } else if (payload.eventType === 'UPDATE') {
          setUsers(prev => prev.map(u => u.id === payload.new.id ? payload.new : u));
        } else if (payload.eventType === 'DELETE') {
          setUsers(prev => prev.filter(u => u.id !== payload.old.id));
        }
      }).subscribe();

    // E. Broadcast channels for Typing Events
    const typingChannel = supabase.channel('typing_events', { config: { broadcast: { self: false } } });
    // `any` stays here: supabase-js types broadcast payloads as an untyped
    // `{ [key: string]: any }` bag, there is no useful exported type for them.
    typingChannel.on('broadcast', { event: 'typing' }, (payload: any) => {
      const { userId, username, chatId, isTyping } = payload.payload;
      if (chatId === activeChatRef.current) {
        setTypingUsers(prev => {
          const newTyping = { ...prev };
          if (isTyping) newTyping[userId] = username;
          else delete newTyping[userId];
          return newTyping;
        });
      }
    }).subscribe();
    broadcastChannelRef.current = typingChannel;

    // F. Broadcast channels for User Statuses
    // `any` stays here: supabase-js types broadcast payloads as an untyped
    // `{ [key: string]: any }` bag, there is no useful exported type for them.
    const sChannel = supabase.channel('status_events', { config: { broadcast: { self: false } } });
    sChannel.on('broadcast', { event: 'status_update' }, (payload: any) => {
      const { userId, status } = payload.payload;
      setUserStatuses(prev => ({ ...prev, [userId]: status }));
    }).on('broadcast', { event: 'request_status' }, () => {
      const saved = localStorage.getItem('myStatus') || 'online';
      sChannel.send({
        type: 'broadcast',
        event: 'status_update',
        payload: { userId: currentUserRef.current!.id, status: saved }
      });
    }).subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        const saved = localStorage.getItem('myStatus') || 'online';
        sChannel.send({ type: 'broadcast', event: 'request_status', payload: {} });
        sChannel.send({
          type: 'broadcast',
          event: 'status_update',
          payload: { userId: currentUserRef.current!.id, status: saved }
        });
      }
    });
    statusChannelRef.current = sChannel;

    return () => {
      clearTimeout(typingTimeoutRef.current);
      supabase.removeChannel(msgChannel);
      supabase.removeChannel(taskChannel);
      supabase.removeChannel(bugChannel);
      supabase.removeChannel(userChannel);
      supabase.removeChannel(typingChannel);
      supabase.removeChannel(sChannel);
    };
    // Key on the id: a profile edit (new object identity) must not tear down and
    // resubscribe all 6 realtime channels
  }, [currentUser?.id]);

  // Synchronize current user status locally to ensure presence matches on home page
  useEffect(() => {
    if (currentUser?.id) {
      setUserStatuses(prev => {
        if (prev[currentUser.id] === myStatus) return prev;
        return { ...prev, [currentUser.id]: myStatus };
      });
    }
  }, [currentUser?.id, myStatus]);

  // 3. Helper Actions and Handlers
  // The pages only invoke these once a user session exists, hence the
  // non-null assertions on currentUser (type-only, no behavior change).
  const handleUpdateStatus = (newStatus: PresenceStatus): void => {
    setMyStatus(newStatus);
    localStorage.setItem('myStatus', newStatus);
    if (statusChannelRef.current) {
      statusChannelRef.current.send({
        type: 'broadcast',
        event: 'status_update',
        payload: { userId: currentUser!.id, status: newStatus }
      });
    }
  };

  const handleTyping = (text: string): void => {
    if (broadcastChannelRef.current) {
      broadcastChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: {
          userId: currentUser!.id,
          username: currentUser!.username,
          chatId: activeChat,
          isTyping: text.trim().length > 0
        }
      });

      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        broadcastChannelRef.current!.send({
          type: 'broadcast',
          event: 'typing',
          payload: {
            userId: currentUser!.id,
            username: currentUser!.username,
            chatId: activeChat,
            isTyping: false
          }
        });
      }, 2000);
    }
  };

  const handleSendMessage = async (text: string, imageUrl: string | null = null): Promise<ChatMessage | null> => {
    if (!text.trim() && !imageUrl) return null;

    const msgObj: Partial<ChatMessage> = {
      senderId: currentUser!.id,
      senderName: currentUser!.username,
      senderRole: currentUser!.role,
      text: text,
      receiverId: activeChat,
      imageUrl: imageUrl
    };

    // Broadcast that typing is done
    if (broadcastChannelRef.current) {
      broadcastChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: {
          userId: currentUser!.id,
          username: currentUser!.username,
          chatId: activeChat,
          isTyping: false
        }
      });
    }

    const sentMsg = await sendMessageDB(msgObj);
    if (sentMsg) {
      setMessages(prev => prev.some(m => m.id === sentMsg.id) ? prev : [...prev, sentMsg]);
    }
    return sentMsg;
  };

  const handleDeleteMessage = async (msgId: string | number): Promise<void> => {
    await deleteMessageDB(msgId);
  };

  const handleAddReaction = async (
    msgId: number,
    emoji: string,
    currentReactions: Record<string, number> | null | undefined
  ): Promise<void> => {
    const reactions = currentReactions || {};
    const count = reactions[emoji] || 0;
    const newReactions = { ...reactions, [emoji]: count + 1 };
    await supabase.from('messages').update({ reactions: newReactions }).eq('id', msgId);
  };

  const switchChat = (chatId: string): void => {
    setActiveChat(chatId);
    setTypingUsers({});
    setUnreadMessages(prev => {
      const next = { ...prev };
      delete next[chatId];
      return next;
    });
  };

  // Synced state loaders for components
  const loadNotifications = (): SyncNotification[] => {
    if (!currentUser) return [];
    const localData = localStorage.getItem(`notifications_${currentUser.id}`);
    if (localData) {
      try { return JSON.parse(localData); } catch (e) {}
    }
    return [];
  };

  return {
    users,
    tasks,
    bugReports,
    messages,
    myStatus,
    userStatuses,
    typingUsers,
    activeChat,
    unreadMessages,
    notifications,
    setNotifications,
    setUsers,
    setTasks,
    setBugReports,
    setMessages,
    handleUpdateStatus,
    handleTyping,
    handleSendMessage,
    handleDeleteMessage,
    handleAddReaction,
    switchChat,
    loadNotifications
  };
}
