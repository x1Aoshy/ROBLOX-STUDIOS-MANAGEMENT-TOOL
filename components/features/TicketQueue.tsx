import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import { Dialog as DialogPrimitive } from 'radix-ui';
import {
  Inbox, Search, Plus, ChevronLeft, UploadCloud, Send,
  Clock, AlertCircle, CheckCircle, Pause, FileText, Video,
  Download, User, Bug, MoreHorizontal, ArrowRight, Paperclip,
  X, Hash, ChevronDown, Play
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getInitials, timeAgo, getAvatar } from '@/lib/utils';
import {
  type TicketStatus, type TimelineEvent, type QueueType,
  type Task, type BugReport, type UserProfile, type TaskFile,
  mapLegacyStatus, createTimelineId
} from '@/lib/types';
import { MediaPreviewPanel, getMediaKind } from './MediaPreview';
import { openExternal, safeMediaUrl } from "@/lib/safe-url";

// --- Helpers ---

function getStatus(task: Task): TicketStatus {
  return mapLegacyStatus(task.status);
}

function getTimeline(task: Task): TimelineEvent[] {
  if (task.progressMessage) {
    try {
      const parsed = JSON.parse(task.progressMessage);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].type) {
        return parsed;
      }
    } catch(e) {}
  }
  if (task.timeline && Array.isArray(task.timeline)) return task.timeline;
  // Build legacy timeline from old fields
  const legacy: TimelineEvent[] = [];
  if (task.feedback) {
    legacy.push({
      id: 'legacy_feedback',
      type: 'system',
      actor: 'system',
      actorName: 'System',
      actorRole: 'Admin',
      content: `Revision feedback: ${task.feedback}`,
      createdAt: task.updatedAt || task.createdAt || new Date().toISOString(),
    });
  }
  if (task.progressMessage && !task.progressMessage.startsWith('[')) {
    legacy.push({
      id: 'legacy_ping',
      type: 'system',
      actor: 'system',
      actorName: 'Admin',
      actorRole: 'Admin',
      content: `Progress request: ${task.progressMessage}`,
      createdAt: task.updatedAt || task.createdAt || new Date().toISOString(),
    });
  }
  if (task.devFiles?.length) {
    task.devFiles.forEach((f, i) => {
      legacy.push({
        id: `legacy_devfile_${i}`,
        type: 'file_upload',
        actor: task.devId || 'unknown',
        actorName: 'Developer',
        actorRole: 'Developer',
        content: `Uploaded ${f.name}`,
        metadata: { fileName: f.name, fileUrl: f.url },
        createdAt: task.updatedAt || task.createdAt || new Date().toISOString(),
      });
    });
  }
  return legacy;
}

function getSnoozedUntil(task: Task): string | null {
  if (task.status !== 'Snoozed' && getStatus(task) !== 'Snoozed') return null;
  const tl = getTimeline(task);
  const snoozes = tl.filter(e => e.type === 'status_change' && e.metadata?.newStatus === 'Snoozed');
  if (!snoozes.length) return null;
  const lastSnooze = snoozes[snoozes.length - 1];
  return new Date(new Date(lastSnooze.createdAt).getTime() + 24 * 60 * 60 * 1000).toISOString();
}

function priorityDot(p: string | undefined) {
  switch (p) {
    case 'Critical': return 'bg-red-500';
    case 'High': return 'bg-orange-400';
    case 'Medium': return 'bg-zinc-400';
    case 'Low': return 'bg-zinc-600';
    default: return 'bg-zinc-500';
  }
}

function statusColor(s: TicketStatus) {
  switch (s) {
    case 'Open': return 'text-foreground';
    case 'Waiting Approval': return 'text-blue-400';
    case 'Snoozed': return 'text-yellow-500';
    case 'Done': return 'text-green-500';
    default: return 'text-muted-foreground';
  }
}

function statusIcon(s: TicketStatus) {
  switch (s) {
    case 'Open': return <AlertCircle className="w-3 h-3" />;
    case 'Waiting Approval': return <Clock className="w-3 h-3" />;
    case 'Snoozed': return <Pause className="w-3 h-3" />;
    case 'Done': return <CheckCircle className="w-3 h-3" />;
    default: return <AlertCircle className="w-3 h-3" />;
  }
}

// --- Component Props ---

interface TicketQueueProps {
  currentUser: UserProfile;
  users: UserProfile[];
  tasks: Task[];
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
  updateSingleTask: (id: number, updates: Partial<Task>) => Promise<void>;
  handleCreateTask?: (taskObj: Partial<Task>) => Promise<void>;
  onNavigateToTab?: (tab: string) => void;
  bugReports?: BugReport[];
  uploadFileToStorage?: (file: File, folder: string) => Promise<string | null>;
  /**
   * When true, prepend a synthetic, non-persisted demo ticket and auto-select
   * it so the onboarding tour can spotlight the Claim/Upload controls. Never
   * touches the DB; cleaned up when toggled back to false.
   */
  tourDemo?: boolean;
}

/** Synthetic id for the tutorial-only demo ticket (never persisted). */
const DEMO_TASK_ID = -1;

// --- Main Component ---

export function TicketQueue({
  currentUser,
  users,
  tasks,
  setTasks,
  updateSingleTask,
  handleCreateTask,
  onNavigateToTab,
  bugReports = [],
  uploadFileToStorage,
  tourDemo = false,
}: TicketQueueProps) {
  const isAdmin = currentUser.role === 'Admin';

  // State
  const [activeQueue, setActiveQueue] = useState<QueueType | string>('my_inbox');
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [mobileView, setMobileView] = useState<'queues' | 'list' | 'detail'>('queues');
  // Inline media preview (one timeline attachment at a time)
  const [previewEventId, setPreviewEventId] = useState<string | null>(null);
  const timelineEndRef = useRef<HTMLDivElement>(null);

  // Close any open media preview when switching tickets
  useEffect(() => {
    setPreviewEventId(null);
  }, [selectedTicketId]);

  // Tutorial-only demo ticket: built in render memory, never persisted. Left
  // unassigned + Open so the Claim (#tour-start-task-btn) and upload
  // (#tour-upload-proof-btn) controls both render for the spotlight.
  const demoTask: Task = useMemo(() => ({
    id: DEMO_TASK_ID,
    title: 'Example Task — Tutorial',
    description:
      'This is a practice ticket for the walkthrough. Nothing here is saved — feel free to follow along with the steps.',
    devId: null,
    priority: 'Medium',
    status: 'Open',
    dueDate: null,
    progressMessage: null,
    timeline: [{
      id: 'demo_created',
      type: 'system',
      actor: 'system',
      actorName: 'System',
      actorRole: 'System',
      content: 'Demo ticket created for the onboarding tour',
      createdAt: new Date().toISOString(),
    }],
    createdAt: new Date().toISOString(),
  }), []);

  // Activate / clean up the demo when the tour flag flips.
  useEffect(() => {
    if (tourDemo) {
      setSelectedTicketId(DEMO_TASK_ID);
      setMobileView('detail');
    } else {
      // Leave no trace once the tour ends.
      setSelectedTicketId(prev => (prev === DEMO_TASK_ID ? null : prev));
    }
  }, [tourDemo]);

  // Tour bridge: on mobile only one column is mounted at a time, so the
  // InteractiveTutorial tells us which column the current step needs before it
  // spotlights an element living in it. No-op off-tour / on desktop.
  useEffect(() => {
    if (!tourDemo) return;
    const onSetView = (e: Event) => {
      const view = (e as CustomEvent<{ view?: 'queues' | 'list' | 'detail' }>).detail?.view;
      if (view === 'queues' || view === 'list' || view === 'detail') {
        if (view === 'detail') setSelectedTicketId(DEMO_TASK_ID);
        setMobileView(view);
      }
    };
    window.addEventListener('devhub:tour-mobile-view', onSetView);
    return () => window.removeEventListener('devhub:tour-mobile-view', onSetView);
  }, [tourDemo]);

  // Create task form
  const [newTask, setNewTask] = useState({
    title: '', description: '', devId: 'none', priority: 'Medium', dueDate: '',
  });

  // Snooze auto-unsnooze check
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      tasks.forEach(task => {
        const snoozedUntil = getSnoozedUntil(task);
        if (task.status === 'Snoozed' && snoozedUntil) {
          const until = new Date(snoozedUntil);
          if (now >= until) {
            const tl = getTimeline(task);
            const evt: TimelineEvent = {
              id: createTimelineId(),
              type: 'system',
              actor: 'system',
              actorName: 'System',
              actorRole: 'System',
              content: 'Snooze expired — ticket reopened automatically',
              createdAt: now.toISOString(),
            };
            updateSingleTask(task.id, {
              status: 'Open',
              progressMessage: JSON.stringify([...tl, evt]),
            });
            setTasks(prev => prev.map(t =>
              t.id === task.id ? { ...t, status: 'Open', timeline: [...tl, evt] } : t
            ));
          }
        }
      });
    }, 30000); // Check every 30s
    return () => clearInterval(interval);
  }, [tasks, updateSingleTask, setTasks]);

  // Auto-scroll timeline
  useEffect(() => {
    timelineEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedTicketId, tasks]);

  // Derived data
  const getDevName = (devId: string | null | undefined) => {
    const dev = users.find(u => u.id === devId);
    return dev ? dev.username : 'Unassigned';
  };

  const normalizedTasks = useMemo(() => {
    return tasks.map(t => ({
      ...t,
      _status: getStatus(t),
      _timeline: getTimeline(t),
    }));
  }, [tasks]);

  // Queue counts
  const counts = useMemo(() => {
    const myInbox = normalizedTasks.filter(t =>
      t.devId === currentUser.id && t._status !== 'Done'
    ).length;
    const waitingTest = normalizedTasks.filter(t => t._status === 'Waiting Approval').length;
    const solved = normalizedTasks.filter(t => t._status === 'Done').length;
    const bugs = bugReports.filter(b =>
      b.type !== 'Feedback' && ['New', 'Reopened', 'Fixed Pending to test'].includes(b.status)
    ).length;
    return { my_inbox: myInbox, waiting_test: waitingTest, solved, bugs };
  }, [normalizedTasks, currentUser.id, bugReports]);

  // Filtered ticket list for active queue
  const ticketList = useMemo(() => {
    let list = normalizedTasks;
    switch (activeQueue) {
      case 'my_inbox':
        list = list.filter(t => t.devId === currentUser.id && t._status !== 'Done');
        break;
      case 'waiting_test':
        list = list.filter(t => t._status === 'Waiting Approval');
        break;
      case 'solved':
        list = list.filter(t => t._status === 'Done');
        break;
      case 'bugs':
        return []; // Bug queue uses bugReports, not tasks
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(t =>
        t.title?.toLowerCase().includes(q) ||
        getDevName(t.devId)?.toLowerCase().includes(q) ||
        String(t.id).includes(q)
      );
    }
    // Sort by priority, then by newest
    const pw: Record<string, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
    list.sort((a, b) => (pw[b.priority!] || 2) - (pw[a.priority!] || 2) || b.id - a.id);
    return list;
  }, [normalizedTasks, activeQueue, currentUser.id, searchQuery]);

  const normalizedDemoTask = useMemo(() => ({
    ...demoTask,
    _status: getStatus(demoTask),
    _timeline: getTimeline(demoTask),
  }), [demoTask]);

  const selectedTicket = (tourDemo && selectedTicketId === DEMO_TASK_ID)
    ? normalizedDemoTask
    : (normalizedTasks.find(t => t.id === selectedTicketId) || null);

  // --- Handlers ---

  const handleClaim = async (task: Task) => {
    if (task.id === DEMO_TASK_ID) {
      toast.info('Demo only — claiming is disabled in the tutorial');
      return;
    }
    const tl = getTimeline(task);
    const evt: TimelineEvent = {
      id: createTimelineId(),
      type: 'assignment',
      actor: currentUser.id,
      actorName: currentUser.username,
      actorRole: currentUser.role,
      content: `${currentUser.username} claimed this ticket`,
      createdAt: new Date().toISOString(),
    };
    const updated = [...tl, evt];
    await updateSingleTask(task.id, { devId: currentUser.id, status: 'Open', progressMessage: JSON.stringify(updated) });
    setTasks(prev => prev.map(t =>
      t.id === task.id ? { ...t, devId: currentUser.id, status: 'Open', timeline: updated } : t
    ));
    toast.success('Ticket claimed');
  };

  const handleStatusChange = async (task: Task, newStatus: TicketStatus) => {
    if (task.id === DEMO_TASK_ID) {
      toast.info('Demo only — status changes are disabled in the tutorial');
      return;
    }
    const tl = getTimeline(task);
    const oldStatus = getStatus(task);
    if (oldStatus === newStatus) return;

    const evt: TimelineEvent = {
      id: createTimelineId(),
      type: 'status_change',
      actor: currentUser.id,
      actorName: currentUser.username,
      actorRole: currentUser.role,
      content: `Status changed from ${oldStatus} to ${newStatus}`,
      metadata: { oldStatus, newStatus },
      createdAt: new Date().toISOString(),
    };
    const updated = [...tl, evt];
    const taskUpdates: Partial<Task> = { status: newStatus, progressMessage: JSON.stringify(updated) };
    await updateSingleTask(task.id, taskUpdates);
    setTasks(prev => prev.map(t =>
      t.id === task.id ? { ...t, ...taskUpdates } : t
    ));
    toast.success(`Status → ${newStatus}`);
  };

  const handleSendMessage = async () => {
    if (!messageInput.trim() || !selectedTicket) return;
    if (selectedTicket.id === DEMO_TASK_ID) {
      setMessageInput('');
      toast.info('Demo only — messages are not saved in the tutorial');
      return;
    }
    const tl = getTimeline(selectedTicket);
    const evt: TimelineEvent = {
      id: createTimelineId(),
      type: 'message',
      actor: currentUser.id,
      actorName: currentUser.username,
      actorRole: currentUser.role,
      content: messageInput.trim(),
      createdAt: new Date().toISOString(),
    };
    const updated = [...tl, evt];
    setMessageInput('');
    await updateSingleTask(selectedTicket.id, { progressMessage: JSON.stringify(updated) });
    setTasks(prev => prev.map(t =>
      t.id === selectedTicket.id ? { ...t, timeline: updated } : t
    ));
  };

  const handleFileUpload = async () => {
    if (!selectedTicket) return;
    if (selectedTicket.id === DEMO_TASK_ID) {
      toast.info('Demo only — uploads are disabled in the tutorial');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = async (e: Event) => {
      const file = (e.target as HTMLInputElement).files![0];
      if (!file) return;
      if (file.size > 300 * 1024 * 1024) {
        toast.error('File too large (max 300MB)');
        return;
      }
      const toastId = toast.loading('Uploading...');
      try {
        let url: string | null = null;
        if (uploadFileToStorage) {
          url = await uploadFileToStorage(file, `progress/${selectedTicket.id}`);
        }
        toast.dismiss(toastId);
        if (!url) {
          toast.error('Upload failed');
          return;
        }
        const tl = getTimeline(selectedTicket);
        const evt: TimelineEvent = {
          id: createTimelineId(),
          type: 'file_upload',
          actor: currentUser.id,
          actorName: currentUser.username,
          actorRole: currentUser.role,
          content: `Uploaded ${file.name}`,
          metadata: {
            fileName: file.name,
            fileUrl: url,
            files: [{ name: file.name, type: file.type.includes('video') ? 'video' : 'file', url }],
          },
          createdAt: new Date().toISOString(),
        };
        const updated = [...tl, evt];
        // Also append to devFiles for backwards compat
        const devFiles: TaskFile[] = [...(selectedTicket.devFiles || []), {
          name: file.name,
          type: file.type.includes('video') ? 'video' : 'file',
          url,
        }];
        await updateSingleTask(selectedTicket.id, { progressMessage: JSON.stringify(updated), devFiles });
        setTasks(prev => prev.map(t =>
          t.id === selectedTicket.id ? { ...t, timeline: updated, devFiles } : t
        ));
        toast.success('File uploaded');
      } catch {
        toast.dismiss(toastId);
        toast.error('Upload error');
      }
    };
    input.click();
  };

  const handleReassign = async (task: Task, newDevId: string) => {
    const tl = getTimeline(task);
    const newDevName = getDevName(newDevId);
    const evt: TimelineEvent = {
      id: createTimelineId(),
      type: 'assignment',
      actor: currentUser.id,
      actorName: currentUser.username,
      actorRole: currentUser.role,
      content: `${currentUser.username} assigned this to ${newDevName}`,
      createdAt: new Date().toISOString(),
    };
    const updated = [...tl, evt];
    await updateSingleTask(task.id, { devId: newDevId, progressMessage: JSON.stringify(updated) });
    setTasks(prev => prev.map(t =>
      t.id === task.id ? { ...t, devId: newDevId, timeline: updated } : t
    ));
    toast.success(`Assigned to ${newDevName}`);
  };

  const submitNewTask = async () => {
    if (!newTask.title || !newTask.dueDate) {
      toast.warning('Title and due date are required');
      return;
    }
    if (handleCreateTask) {
      await handleCreateTask({
        ...newTask,
        dueDate: newTask.dueDate || null,
        feedback: '',
        devId: newTask.devId === 'none' ? null : newTask.devId,
        status: 'Open',
        progressMessage: JSON.stringify([{
          id: createTimelineId(),
          type: 'system',
          actor: currentUser.id,
          actorName: currentUser.username,
          actorRole: currentUser.role,
          content: `Ticket created by ${currentUser.username}`,
          createdAt: new Date().toISOString(),
        }]),
      });
      setIsCreating(false);
      setNewTask({ title: '', description: '', devId: 'none', priority: 'Medium', dueDate: '' });
    }
  };

  // --- Queue definitions ---

  const queues: { id: QueueType | string; label: string; icon: React.ReactNode; count: number }[] = [
    { id: 'my_inbox', label: 'My Inbox', icon: <User className="w-4 h-4" />, count: counts.my_inbox },
    { id: 'waiting_test', label: 'Waiting Approval', icon: <Clock className="w-4 h-4" />, count: counts.waiting_test },
    { id: 'solved', label: 'Done', icon: <CheckCircle className="w-4 h-4" />, count: counts.solved },
  ];

  // If admin, add per-dev queues
  const devQueues = useMemo(() => {
    if (!isAdmin) return [];
    return users
      .filter(u => u.role !== 'Admin' && u.role !== 'Tester' && u.id !== currentUser.id)
      .map(u => ({
        id: u.id,
        label: u.username,
        count: normalizedTasks.filter(t => t.devId === u.id && t._status !== 'Done').length,
      }))
      .filter(q => q.count > 0);
  }, [isAdmin, users, normalizedTasks, currentUser.id]);

  // Tickets for a dev queue
  const devQueueTickets = useMemo(() => {
    if (!activeQueue.startsWith('dev_')) return [];
    const devId = activeQueue.replace('dev_', '');
    return normalizedTasks.filter(t => t.devId === devId && t._status !== 'Done');
  }, [activeQueue, normalizedTasks]);

  const baseList = activeQueue.startsWith('dev_') ? devQueueTickets : ticketList;
  // In tour mode, surface the demo ticket at the top of whatever queue is shown
  // (it is render-only and excluded from the real queues/counts).
  const displayList = tourDemo ? [normalizedDemoTask, ...baseList] : baseList;

  // --- RENDER ---

  // Mobile responsive: detect
  const isMobileBreakpoint = typeof window !== 'undefined' && window.innerWidth < 768;

  // ====== QUEUE SIDEBAR ======
  const renderQueueSidebar = () => (
    <div className="w-full md:w-[200px] shrink-0 border-r border-border/60 bg-background flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="h-12 flex items-center justify-between px-3 border-b border-border/60 shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Queues</span>
        {isAdmin && handleCreateTask && (
          <button
            onClick={() => setIsCreating(true)}
            className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            title="Create ticket"
            aria-label="Create ticket"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Queue list */}
      <div className="flex-1 py-1">
        {queues.map(q => (
          <button
            key={q.id}
            onClick={() => {
              setActiveQueue(q.id);
              setSelectedTicketId(null);
              setMobileView('list');
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring ${
              activeQueue === q.id
                ? 'bg-accent text-foreground font-medium'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
            }`}
          >
            <span className={activeQueue === q.id ? 'text-foreground' : 'text-muted-foreground'}>{q.icon}</span>
            <span className="flex-1 text-left truncate">{q.label}</span>
            {q.count > 0 && (
              <span className={`min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-semibold tabular-nums rounded ${
                q.id === 'bugs' ? 'bg-red-500/15 text-red-400' :
                q.id === 'solved' ? 'bg-muted text-muted-foreground' :
                'bg-foreground/10 text-foreground'
              }`}>
                {q.count}
              </span>
            )}
          </button>
        ))}

        {/* Admin: per-dev inboxes */}
        {isAdmin && devQueues.length > 0 && (
          <>
            <div className="px-3 pt-4 pb-1">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Dev Inboxes</span>
            </div>
            {devQueues.map(dq => (
              <button
                key={dq.id}
                onClick={() => {
                  setActiveQueue(`dev_${dq.id}`);
                  setSelectedTicketId(null);
                  setMobileView('list');
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring ${
                  activeQueue === `dev_${dq.id}`
                    ? 'bg-accent text-foreground font-medium'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <div className="w-4 h-4 rounded-full bg-muted flex items-center justify-center text-[8px] font-bold shrink-0">
                  {getInitials(dq.label)}
                </div>
                <span className="flex-1 text-left truncate">{dq.label}</span>
                <span className="min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-semibold tabular-nums rounded bg-foreground/10 text-foreground">
                  {dq.count}
                </span>
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );

  // ====== TICKET LIST ======
  const renderTicketList = () => (
    <div className="w-full md:w-[320px] shrink-0 border-r border-border/60 bg-background flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="h-12 flex items-center gap-2 px-3 border-b border-border/60 shrink-0">
        {/* Mobile back */}
        <button
          onClick={() => setMobileView('queues')}
          aria-label="Back to queues"
          className="md:hidden w-6 h-6 flex items-center justify-center rounded hover:bg-accent text-muted-foreground"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-[7px]" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="w-full h-7 bg-transparent border-none text-xs text-foreground pl-7 pr-2 placeholder:text-muted-foreground/50 focus:outline-none"
          />
        </div>
        <span className="text-[10px] text-muted-foreground font-medium tabular-nums shrink-0">{displayList.length}</span>
      </div>

      {/* Bug queue special */}
      {activeQueue === 'bugs' ? (
        <div className="flex-1 overflow-y-auto">
          {bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'Fixed Pending to test'].includes(b.status)).length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-4 select-none">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-border/60 bg-card">
                <Bug className="w-5 h-5 stroke-[1.2] text-muted-foreground" aria-hidden="true" />
              </div>
              <h4 className="text-sm font-semibold text-foreground">No open bugs</h4>
              <p className="mt-1 max-w-[200px] text-xs leading-relaxed text-muted-foreground">
                New and reopened reports will show up here.
              </p>
            </div>
          ) : (
            bugReports
              .filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'Fixed Pending to test'].includes(b.status))
              .map(bug => (
                <div
                  key={bug.id}
                  onClick={() => onNavigateToTab?.('tester_center')}
                  className="flex items-start gap-2.5 px-3 py-2.5 border-b border-border/50 cursor-pointer hover:bg-accent/50 transition-colors"
                >
                  <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                    bug.status === 'New' ? 'bg-red-400' :
                    bug.status === 'Reopened' ? 'bg-orange-400' :
                    'bg-yellow-400'
                  }`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-foreground truncate">{bug.title}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                      {bug.status} · {bug.createdAt ? timeAgo(bug.createdAt) : ''}
                    </p>
                  </div>
                </div>
              ))
          )}
        </div>
      ) : (
        /* Normal ticket list */
        <div className="flex-1 overflow-y-auto">
          {displayList.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-4 select-none">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-border/60 bg-card">
                <Inbox className="w-5 h-5 stroke-[1.2] text-muted-foreground" aria-hidden="true" />
              </div>
              <h4 className="text-sm font-semibold text-foreground">Queue is clear</h4>
              <p className="mt-1 max-w-[200px] text-xs leading-relaxed text-muted-foreground">
                {searchQuery ? 'No tickets match your search.' : 'No tickets in this queue right now.'}
              </p>
            </div>
          ) : (
            displayList.map(task => (
              <button
                key={task.id}
                onClick={() => {
                  setSelectedTicketId(task.id);
                  setMobileView('detail');
                }}
                className={`w-full text-left flex items-start gap-2.5 px-3 py-2.5 border-b border-border/50 transition-colors ${
                  selectedTicketId === task.id
                    ? 'bg-accent'
                    : 'hover:bg-accent/50'
                }`}
              >
                {/* Priority dot */}
                <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${priorityDot(task.priority)}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-foreground truncate flex-1">
                      {task.title}
                    </span>
                    <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                      {task.createdAt ? timeAgo(task.createdAt) : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={`text-[10px] flex items-center gap-1 ${statusColor(task._status)}`}>
                      {statusIcon(task._status)}
                      {task._status}
                    </span>
                    <span className="text-[10px] text-muted-foreground">·</span>
                    <span className="text-[10px] text-muted-foreground truncate">
                      #{task.id}
                    </span>
                    {task.devId && (
                      <>
                        <span className="text-[10px] text-muted-foreground">·</span>
                        <span className="text-[10px] text-muted-foreground truncate">
                          {getDevName(task.devId)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );

  // ====== TICKET DETAIL ======
  const renderTicketDetail = () => {
    if (!selectedTicket) {
      return (
        <div className="flex-1 flex items-center justify-center bg-background select-none">
          <div className="flex flex-col items-center text-center px-4">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-border/60 bg-card">
              <Hash className="w-5 h-5 stroke-[1.2] text-muted-foreground" aria-hidden="true" />
            </div>
            <h4 className="text-sm font-semibold text-foreground">No ticket selected</h4>
            <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-muted-foreground">
              Pick a ticket from the list to see its details and timeline.
            </p>
          </div>
        </div>
      );
    }

    const status = getStatus(selectedTicket);
    const timeline = getTimeline(selectedTicket);

    return (
      <div className="flex-1 flex flex-col bg-background overflow-hidden min-w-0">
        {/* Header */}
        <div className="shrink-0 border-b border-border/60 bg-card px-4 py-3">
          <div className="flex items-start gap-3">
            {/* Mobile back */}
            <button
              onClick={() => setMobileView('list')}
              aria-label="Back to ticket list"
              className="md:hidden w-6 h-6 flex items-center justify-center rounded hover:bg-accent text-muted-foreground mt-0.5"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[10px] text-muted-foreground font-mono font-medium">#{selectedTicket.id}</span>
                {/* Status selector */}
                <Select
                  value={status}
                  onValueChange={(v) => handleStatusChange(selectedTicket, v as TicketStatus)}
                >
                  <SelectTrigger className="h-6 w-auto min-w-[120px] text-[10px] border-border/60 bg-transparent px-2 gap-1 rounded-md">
                    <span className={`flex items-center gap-1 ${statusColor(status)}`}>
                      {statusIcon(status)}
                      <SelectValue />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Open">Open</SelectItem>
                    <SelectItem value="Waiting Approval">Waiting Approval</SelectItem>
                    <SelectItem value="Snoozed">Snoozed (24h)</SelectItem>
                    <SelectItem value="Done">Done</SelectItem>
                  </SelectContent>
                </Select>

                {/* Priority */}
                <span className={`flex items-center gap-1 text-[10px] text-muted-foreground`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${priorityDot(selectedTicket.priority)}`} />
                  {selectedTicket.priority}
                </span>

                {/* Assignee */}
                <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <User className="w-3 h-3" />
                  {selectedTicket.devId ? getDevName(selectedTicket.devId) : 'Unassigned'}
                </span>

                {/* Due */}
                {selectedTicket.dueDate && (
                  <span className="text-[10px] text-muted-foreground tabular-nums">
                    Due: {selectedTicket.dueDate}
                  </span>
                )}

                {/* Snoozed until */}
                {status === 'Snoozed' && getSnoozedUntil(selectedTicket) && (
                  <span className="text-[10px] text-yellow-500 tabular-nums">
                    Reopens {timeAgo(getSnoozedUntil(selectedTicket)!)}
                  </span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-foreground leading-snug break-words">{selectedTicket.title}</h3>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Claim button (for devs, if unassigned) */}
              {!selectedTicket.devId && !isAdmin && (
                <Button
                  id="tour-start-task-btn"
                  onClick={() => handleClaim(selectedTicket)}
                  className="h-7 px-3 text-[11px] font-medium rounded-md bg-foreground text-background hover:bg-foreground/90 transition-colors"
                >
                  Claim
                </Button>
              )}
              {/* Admin claim */}
              {!selectedTicket.devId && isAdmin && (
                <Select onValueChange={(v) => handleReassign(selectedTicket, v)}>
                  <SelectTrigger className="h-7 w-auto min-w-[100px] text-[11px] border-border/60 bg-transparent px-2 rounded-md">
                    <SelectValue placeholder="Assign to..." />
                  </SelectTrigger>
                  <SelectContent>
                    {users.filter(u => u.role !== 'Admin' && u.role !== 'Tester').map(u => (
                      <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {/* Admin reassign */}
              {selectedTicket.devId && isAdmin && (
                <Select value={selectedTicket.devId} onValueChange={(v) => handleReassign(selectedTicket, v)}>
                  <SelectTrigger className="h-7 w-auto min-w-[100px] text-[11px] border-border/60 bg-transparent px-2 rounded-md">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {users.filter(u => u.role !== 'Admin' && u.role !== 'Tester').map(u => (
                      <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          {/* Description (collapsible, compact) */}
          {selectedTicket.description && (
            <div className="mt-3 rounded-lg border border-border/60 bg-background px-3 py-2">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Description</span>
              <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
                {selectedTicket.description}
              </p>
            </div>
          )}
        </div>

        {/* Timeline Feed */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {timeline.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <p className="text-xs text-muted-foreground">No activity yet</p>
            </div>
          )}
          {timeline.map((evt) => (
            <div key={evt.id}>
              {evt.type === 'status_change' || evt.type === 'assignment' || evt.type === 'system' ? (
                /* System event line */
                <div className="flex items-center gap-2 py-1">
                  <div className="flex-1 h-px bg-border/40" />
                  <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1.5 font-medium">
                    {evt.type === 'status_change' && <ArrowRight className="w-3 h-3 text-muted-foreground/60" />}
                    {evt.type === 'assignment' && <User className="w-3 h-3 text-muted-foreground/60" />}
                    {evt.type === 'system' && <AlertCircle className="w-3 h-3 text-muted-foreground/60" />}
                    <span>{evt.content}</span>
                    <span className="text-muted-foreground/45 font-normal tabular-nums">{timeAgo(evt.createdAt)}</span>
                  </span>
                  <div className="flex-1 h-px bg-border/40" />
                </div>
              ) : evt.type === 'file_upload' ? (
                /* File upload card */
                (() => {
                  const metaFile = evt.metadata?.files?.[0];
                  const file = {
                    name: evt.metadata?.fileName || metaFile?.name || evt.content,
                    url: evt.metadata?.fileUrl || metaFile?.url,
                    type: metaFile?.type,
                  };
                  const isMedia = !!file.url && getMediaKind(file) !== 'other';
                  const isPreviewing = isMedia && previewEventId === evt.id;
                  return (
                    <div className="flex items-start gap-3">
                      {getAvatar(evt.actorName, users) ? (
                        <img src={getAvatar(evt.actorName, users) || undefined} alt={evt.actorName} className="w-8 h-8 rounded-full object-cover shrink-0 border border-border/40" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground shrink-0 border border-border/40">
                          {getInitials(evt.actorName)}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs font-semibold text-foreground">{evt.actorName}</span>
                          <span className="text-[10px] text-muted-foreground/60 tabular-nums">{timeAgo(evt.createdAt)}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 bg-card border border-border/60 rounded-lg px-3 py-2 max-w-[300px]">
                          {getMediaKind(file) === 'video'
                            ? <Video className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            : <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          }
                          <span className="text-[11px] text-foreground truncate flex-1 min-w-0">
                            {file.name}
                          </span>
                          {isMedia && (
                            <button
                              onClick={() => setPreviewEventId(isPreviewing ? null : evt.id)}
                              aria-label={isPreviewing ? `Close preview of ${file.name}` : `Preview ${file.name}`}
                              className={`flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md ${
                                isPreviewing ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <Play className="w-3 h-3" />
                              <span>Preview</span>
                            </button>
                          )}
                          {file.url && (
                            <button
                              onClick={() => openExternal(file.url)}
                              aria-label="Download file"
                              className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {isPreviewing && (
                          <MediaPreviewPanel
                            file={file}
                            onClose={() => setPreviewEventId(null)}
                            className="mt-2"
                          />
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : (
                /* Message bubble */
                <div className="flex items-start gap-3">
                  {getAvatar(evt.actorName, users) ? (
                    <img src={getAvatar(evt.actorName, users) || undefined} alt={evt.actorName} className="w-8 h-8 rounded-full object-cover shrink-0 border border-border/40" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground shrink-0 border border-border/40">
                      {getInitials(evt.actorName)}
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-foreground">{evt.actorName}</span>
                      <span className="text-[10px] text-muted-foreground/60 tabular-nums">{timeAgo(evt.createdAt)}</span>
                    </div>
                    <div className="bg-card border border-border/60 rounded-lg px-3.5 py-2.5 text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words">
                      {evt.content}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
          <div ref={timelineEndRef} />
        </div>

        {/* Input bar */}
        {status !== 'Done' && (
          <div className="shrink-0 border-t border-border/60 px-3 py-2 flex items-center gap-2 bg-card">
            <button
              id="tour-upload-proof-btn"
              onClick={handleFileUpload}
              aria-label="Upload file"
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              title="Upload file"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={messageInput}
              onChange={e => setMessageInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
              placeholder="Type a message..."
              className="flex-1 h-8 bg-background border border-border/60 rounded-md px-3 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <button
              onClick={handleSendMessage}
              disabled={!messageInput.trim()}
              aria-label="Send message"
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  // ====== CREATE TICKET MODAL ======
  const renderCreateModal = () => {
    return (
      <DialogPrimitive.Root open={isCreating} onOpenChange={setIsCreating}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 bg-card border border-border rounded max-w-md w-[calc(100%-2rem)] overflow-hidden focus:outline-none"
          >
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <DialogPrimitive.Title className="text-sm font-semibold text-foreground">Create Ticket</DialogPrimitive.Title>
              <DialogPrimitive.Close aria-label="Close" className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </DialogPrimitive.Close>
            </div>

            <div className="p-4 space-y-3">
              <div className="space-y-1">
                <Label htmlFor="create-ticket-title" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Title</Label>
                <Input
                  id="create-ticket-title"
                  value={newTask.title}
                  onChange={e => setNewTask({ ...newTask, title: e.target.value })}
                  placeholder="Short title"
                  className="h-8 text-xs bg-background border-border rounded"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="create-ticket-description" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Description</Label>
                <textarea
                  id="create-ticket-description"
                  value={newTask.description}
                  onChange={e => setNewTask({ ...newTask, description: e.target.value })}
                  placeholder="Details..."
                  className="w-full bg-background border border-border text-xs p-2.5 h-20 rounded focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 resize-none text-foreground"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="create-ticket-assignee" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Assignee</Label>
                  <Select value={newTask.devId} onValueChange={v => setNewTask({ ...newTask, devId: v })}>
                    <SelectTrigger id="create-ticket-assignee" className="h-8 text-xs bg-background border-border rounded">
                      <SelectValue placeholder="Unassigned" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned</SelectItem>
                      {users.filter(u => u.role !== 'Admin' && u.role !== 'Tester').map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="create-ticket-priority" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Priority</Label>
                  <Select value={newTask.priority} onValueChange={v => setNewTask({ ...newTask, priority: v })}>
                    <SelectTrigger id="create-ticket-priority" className="h-8 text-xs bg-background border-border rounded">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Critical">Critical</SelectItem>
                      <SelectItem value="High">High</SelectItem>
                      <SelectItem value="Medium">Medium</SelectItem>
                      <SelectItem value="Low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="create-ticket-duedate" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Due Date</Label>
                <Input
                  id="create-ticket-duedate"
                  type="date"
                  value={newTask.dueDate}
                  onChange={e => setNewTask({ ...newTask, dueDate: e.target.value })}
                  className="h-8 text-xs bg-background border-border rounded"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-border flex justify-end gap-2">
              <Button
                onClick={() => setIsCreating(false)}
                variant="outline"
                className="h-8 px-3 text-xs font-medium rounded border-border"
              >
                Cancel
              </Button>
              <Button
                onClick={submitNewTask}
                className="h-8 px-3 text-xs font-medium rounded bg-foreground text-background hover:bg-foreground/90"
              >
                Create
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  };

  // ====== MAIN LAYOUT ======
  return (
    <>
      {renderCreateModal()}

      {/* Desktop: 3-column layout */}
      <div className="hidden md:flex h-[calc(100vh-10rem)] border border-border/60 rounded-lg overflow-hidden bg-background">
        {renderQueueSidebar()}
        {renderTicketList()}
        {renderTicketDetail()}
      </div>

      {/* Mobile: drill-down pattern */}
      <div className="md:hidden h-[calc(100vh-8rem)] border border-border/60 rounded-lg overflow-hidden bg-background">
        {mobileView === 'queues' && renderQueueSidebar()}
        {mobileView === 'list' && renderTicketList()}
        {mobileView === 'detail' && renderTicketDetail()}
      </div>
    </>
  );
}
