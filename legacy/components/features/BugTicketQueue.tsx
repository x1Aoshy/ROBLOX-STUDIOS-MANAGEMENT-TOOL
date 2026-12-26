import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import { Dialog as DialogPrimitive } from 'radix-ui';
import {
  Inbox, Search, Plus, ChevronLeft, Send,
  Clock, AlertCircle, CheckCircle, Bug, FileText, Video,
  User, MoreHorizontal, Paperclip, ThumbsUp, ThumbsDown,
  X, Hash, Lightbulb, ArrowRight, Filter
, ChevronDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getInitials, timeAgo, getAvatar } from '@/lib/utils';
import { parseComments, appendComment, getBugReactions, saveBugReaction } from '@/lib/comments';
import type { BugReport, UserProfile, TaskFile } from '@/lib/types';
import {
  deleteBugReport as deleteBugReportDb,
  deleteFilesFromStorage,
  sendMessageDB
} from '@/lib/db';
import { FeedbackPanel } from './FeedbackPanel';
import { AttachmentChips } from './MediaPreview';

// --- Helpers ---

function severityDot(sev: string) {
  switch (sev) {
    case 'Critical': return 'bg-red-500';
    case 'High': return 'bg-orange-400';
    case 'Moderate': return 'bg-zinc-400';
    case 'Low': return 'bg-zinc-600';
    default: return 'bg-zinc-500';
  }
}

function statusColor(status: string) {
  switch (status) {
    case 'New': return 'text-foreground';
    case 'In Progress': return 'text-blue-400';
    case 'Fixed Pending to test': return 'text-yellow-500';
    case 'Reopened': return 'text-red-400';
    case 'Accepted':
    case 'Verified Fixed':
    case 'Fixed': return 'text-green-500';
    case 'Not a Bug':
    case 'Rejected': return 'text-muted-foreground';
    default: return 'text-foreground';
  }
}

function statusIcon(status: string) {
  switch (status) {
    case 'New': return <AlertCircle className="w-3 h-3" />;
    case 'In Progress': return <Clock className="w-3 h-3" />;
    case 'Fixed Pending to test': return <Clock className="w-3 h-3" />;
    case 'Reopened': return <AlertCircle className="w-3 h-3" />;
    case 'Accepted':
    case 'Verified Fixed':
    case 'Fixed': return <CheckCircle className="w-3 h-3" />;
    case 'Not a Bug':
    case 'Rejected': return <X className="w-3 h-3" />;
    default: return <AlertCircle className="w-3 h-3" />;
  }
}

type BugQueueType = 'new' | 'my_reports' | 'in_progress' | 'pending_test' | 'closed';

// --- Component Props ---

interface BugTicketQueueProps {
  currentUser: UserProfile;
  users: UserProfile[];
  bugReports: BugReport[];
  setBugReports: React.Dispatch<React.SetStateAction<BugReport[]>>;
  updateBugReport: (id: number, updates: Partial<BugReport>) => Promise<void>;
  createBugReport?: (reportObj: Partial<BugReport>) => Promise<BugReport | null>;
  deleteBugReport?: (id: number) => Promise<void>;
  // legacy shape: the pages build this with an untyped `new Promise(...)`, so
  // its resolved value types as `unknown`; keeping `any` avoids fighting them.
  handleAttachReportFile?: (type: 'video' | 'file') => Promise<any>;
  onNavigateToTab?: (tab: string) => void;
  uploadFileToStorage?: (file: File, folder: string) => Promise<string | null>;
  /**
   * When true, prepend a synthetic, non-persisted demo bug in
   * 'Fixed Pending to test' and auto-select it so the onboarding tour can
   * spotlight the Pass/Fail verification controls. Never touches the DB.
   */
  tourDemo?: boolean;
}

/** Synthetic id for the tutorial-only demo bug (never persisted). */
const DEMO_BUG_ID = -1;

// --- Main Component ---

export function BugTicketQueue({
  currentUser,
  users,
  bugReports,
  setBugReports,
  updateBugReport,
  createBugReport,
  deleteBugReport,
  handleAttachReportFile,
  onNavigateToTab,
  uploadFileToStorage,
  tourDemo = false,
}: BugTicketQueueProps) {
  const isTester = currentUser.role === 'Tester';
  const isAdmin = currentUser.role === 'Admin';
  // Scripters own the fix workflow: they manage bug states with the same
  // controls as an admin. Every other non-admin role (plain devs included)
  // verifies bugs exactly like a tester.
  const isScripter = !isAdmin && !isTester && (currentUser.role || '').toLowerCase().includes('script');
  const actsAsTester = isTester || (!isAdmin && !isScripter);
  const hasWorkflowControls = isAdmin || isScripter;

  // State
  const [activeQueue, setActiveQueue] = useState<BugQueueType>(hasWorkflowControls ? 'new' : 'my_reports');
  const [selectedBugId, setSelectedBugId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [isSendingComment, setIsSendingComment] = useState(false);
  const [isAttachingFile, setIsAttachingFile] = useState(false);
  const [isSubmittingDeny, setIsSubmittingDeny] = useState(false);
  const [showFeedbackPanel, setShowFeedbackPanel] = useState(false);
  const [mobileView, setMobileView] = useState<'queues' | 'list' | 'detail'>('queues');
  const commentsEndRef = useRef<HTMLDivElement>(null);

  // Create report form
  const [newReport, setNewReport] = useState({
    title: '', description: '', severity: 'Moderate', platform: 'Desktop',
    type: 'Bug' as 'Bug', files: [] as TaskFile[],
  });

  // Deny modal
  const [isDenyModalOpen, setIsDenyModalOpen] = useState(false);
  const [denyFeedback, setDenyFeedback] = useState('');
  
  // Custom fixed warning modal states
  const [showFixedWarning, setShowFixedWarning] = useState(false);
  const [pendingFixedStatus, setPendingFixedStatus] = useState<string | null>(null);
  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);
  const [showReopenWarning, setShowReopenWarning] = useState(false);
  const [pendingReopenBugId, setPendingReopenBugId] = useState<number | null>(null);
  const [reopenCommentInput, setReopenCommentInput] = useState('');

  // Auto-scroll comments
  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedBugId, bugReports]);

  // Tutorial-only demo bug: render memory only, never persisted. Sits in
  // 'Fixed Pending to test' so the Pass/Fail verification controls render for
  // the tour spotlight.
  const demoBug: BugReport = useMemo(() => ({
    id: DEMO_BUG_ID,
    title: 'Example Bug — Tutorial',
    description:
      'Practice report for the walkthrough. A developer marked it "Fixed Pending to test"; your job as a tester is to verify the fix. Nothing here is saved.',
    type: 'Bug',
    status: 'Fixed Pending to test',
    reporterId: currentUser.id,
    severity: 'Moderate',
    platform: 'Desktop',
    files: [],
    adminComment: null,
    adminId: null,
    createdAt: new Date().toISOString(),
  }), [currentUser.id]);

  // Activate / clean up the demo when the tour flag flips.
  useEffect(() => {
    if (tourDemo) {
      setActiveQueue('pending_test');
      setSelectedBugId(DEMO_BUG_ID);
      // Start on the list so the first spotlight (#tour-bug-row) is mounted.
      // Subsequent steps drive the mobile view via the tour bridge below.
      setMobileView('list');
    } else {
      setSelectedBugId(prev => (prev === DEMO_BUG_ID ? null : prev));
    }
  }, [tourDemo]);

  // Tour bridge: on mobile, only one column is mounted at a time, so the
  // InteractiveTutorial tells us which column a given step needs before it
  // tries to spotlight an element living in it. No-op off-tour / on desktop.
  useEffect(() => {
    if (!tourDemo) return;
    const onSetView = (e: Event) => {
      const view = (e as CustomEvent<{ view?: 'queues' | 'list' | 'detail' }>).detail?.view;
      if (view === 'queues' || view === 'list' || view === 'detail') {
        if (view === 'detail') setSelectedBugId(DEMO_BUG_ID);
        setMobileView(view);
      }
    };
    window.addEventListener('devhub:tour-mobile-view', onSetView);
    return () => window.removeEventListener('devhub:tour-mobile-view', onSetView);
  }, [tourDemo]);

  // Derived
  const getReporterName = (reporterId: string | null | undefined) => {
    const u = users.find(x => x.id === reporterId);
    return u ? u.username : 'Unknown';
  };

  // Queue counts
  const counts = useMemo(() => {
    const bugs = bugReports.filter(b => b.type !== 'Feedback');
    return {
      new: bugs.filter(b => b.status === 'New' || b.status === 'Reopened').length,
      my_reports: bugs.filter(b => b.reporterId === currentUser.id && !['Verified Fixed', 'Not a Bug', 'Rejected'].includes(b.status)).length,
      in_progress: bugs.filter(b => b.status === 'In Progress').length,
      pending_test: bugs.filter(b => b.status === 'Fixed Pending to test').length,
      closed: bugs.filter(b => ['Verified Fixed', 'Fixed', 'Not a Bug', 'Rejected'].includes(b.status)).length,
    };
  }, [bugReports, currentUser.id]);

  // Filtered list for active queue
  const bugList = useMemo(() => {
    let list = [...bugReports];

    switch (activeQueue) {
      case 'new':
        list = list.filter(b => b.type !== 'Feedback' && (b.status === 'New' || b.status === 'Reopened'));
        break;
      case 'my_reports':
        list = list.filter(b => b.reporterId === currentUser.id && !['Verified Fixed', 'Not a Bug', 'Rejected'].includes(b.status));
        break;
      case 'in_progress':
        list = list.filter(b => b.type !== 'Feedback' && b.status === 'In Progress');
        break;
      case 'pending_test':
        list = list.filter(b => b.type !== 'Feedback' && b.status === 'Fixed Pending to test');
        break;
      case 'closed':
        list = list.filter(b => b.type !== 'Feedback' && ['Verified Fixed', 'Fixed', 'Not a Bug', 'Rejected'].includes(b.status));
        break;
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(b =>
        b.title?.toLowerCase().includes(q) ||
        b.description?.toLowerCase().includes(q) ||
        String(b.id).includes(q)
      );
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    // In tour mode, surface the demo bug at the top (render-only, excluded from
    // the real queues and counts).
    if (tourDemo) return [demoBug, ...list];
    return list;
  }, [bugReports, activeQueue, currentUser.id, searchQuery, tourDemo, demoBug]);

  const selectedBug = (tourDemo && selectedBugId === DEMO_BUG_ID)
    ? demoBug
    : (bugReports.find(b => b.id === selectedBugId) || null);

  // --- Handlers ---

  const submitComment = async (bugId: number, nextStatus?: string) => {
    if (isSendingComment) return;
    if (bugId === DEMO_BUG_ID) {
      setCommentInput('');
      toast.info('Demo only — changes are not saved in the tutorial');
      return;
    }
    const bug = bugReports.find(b => b.id === bugId);
    if (!bug) return;

    const existingComments = bug.adminComment || '';
    let updatedComments = existingComments;

    if (commentInput.trim()) {
      updatedComments = appendComment(updatedComments, commentInput.trim(), currentUser.username, currentUser.role);
    }

    const finalStatus = nextStatus || bug.status || 'New';
    if (nextStatus && nextStatus !== bug.status) {
      updatedComments = appendComment(updatedComments, `${currentUser.username} updated status to ${nextStatus}`, 'System', 'Log');
    }

    setIsSendingComment(true);
    try {
      await updateBugReport(bugId, {
        status: finalStatus,
        adminComment: updatedComments,
        adminId: currentUser.id,
      });

      setBugReports(prev => prev.map(b => b.id === bugId ? {
        ...b, status: finalStatus, adminComment: updatedComments, adminId: currentUser.id,
      } : b));

      setCommentInput('');
      if (nextStatus) toast.success(`Status → ${nextStatus}`);
    } finally {
      setIsSendingComment(false);
    }
  };

  const handleVote = async (bug: BugReport, voteType: 'yes' | 'deny', denyText?: string) => {
    if (bug.id === DEMO_BUG_ID) {
      toast.info('Demo only — votes are not saved in the tutorial');
      return;
    }
    let updated = saveBugReaction(bug.adminComment, currentUser.username, voteType);
    const parsedReactions = getBugReactions(updated);
    const isFixedState = ['Fixed Pending to test', 'Fixed'].includes(bug.status || '');

    if (denyText) {
      updated = appendComment(updated, `Verification Denied: ${denyText}`, currentUser.username, currentUser.role);
    }

    // Auto-resolve on 3 positive votes
    if (voteType === 'yes' && isFixedState && parsedReactions.yes.length >= 3) {
      toast.loading('Bug verified! Removing...');
      if (bug.files?.length) {
        const urls = bug.files.filter((f) => f.url).map((f) => f.url);
        if (urls.length) try { await deleteFilesFromStorage(urls); } catch {}
      }
      const del = deleteBugReport || deleteBugReportDb;
      await del(bug.id);
      setBugReports(prev => prev.filter(b => b.id !== bug.id));
      setSelectedBugId(null);
      toast.dismiss();
      toast.success('Bug verified and removed');
      return;
    }

    // Auto-reopen on 3 negative votes
    if (voteType === 'deny' && isFixedState && parsedReactions.deny.length >= 3) {
      updated = appendComment(updated, 'Bug automatically reopened due to 3 negative votes.', 'System', 'Log');
      await updateBugReport(bug.id, { status: 'Reopened', adminComment: updated, adminId: currentUser.id });
      setBugReports(prev => prev.map(b => b.id === bug.id ? { ...b, status: 'Reopened', adminComment: updated } : b));

      if (bug.adminId) {
        await sendMessageDB({
          senderId: currentUser.id, senderName: currentUser.username, senderRole: currentUser.role,
          text: `System Alert: Bug "${bug.title}" reopened due to 3 negative votes. Feedback: ${denyText || 'No details'}`,
          receiverId: bug.adminId, imageUrl: null,
        });
      }
      toast.error('Bug reopened');
      return;
    }

    await updateBugReport(bug.id, { adminComment: updated });
    setBugReports(prev => prev.map(b => b.id === bug.id ? { ...b, adminComment: updated } : b));
    toast.success('Vote recorded');
  };

  const onAttachFile = async (type: 'video' | 'file') => {
    if (handleAttachReportFile && !isAttachingFile) {
      setIsAttachingFile(true);
      toast.loading(`Attaching ${type}...`);
      try {
        const fileObj = await handleAttachReportFile(type);
        toast.dismiss();
        if (fileObj) {
          setNewReport(prev => ({ ...prev, files: [...prev.files, fileObj] }));
        }
      } finally {
        setIsAttachingFile(false);
      }
    }
  };

  const submitNewReport = async () => {
    if (isSubmittingReport) return;
    const title = newReport.title.trim();
    if (title.length < 4) {
      return toast.warning('Title must be at least 4 characters long');
    }
    if (title.length > 200) {
      return toast.warning('Title must be 200 characters or fewer');
    }
    if (!newReport.description.trim()) {
      return toast.warning('Steps to reproduce are required');
    }
    if (createBugReport) {
      setIsSubmittingReport(true);
      try {
        await createBugReport({
          title,
          description: newReport.description,
          type: newReport.type,
          status: 'New',
          reporterId: currentUser.id,
          severity: newReport.type === 'Bug' ? newReport.severity : null,
          platform: newReport.type === 'Bug' ? newReport.platform : null,
          files: newReport.files,
        });
        setIsCreating(false);
        setNewReport({ title: '', description: '', severity: 'Moderate', platform: 'Desktop', type: 'Bug', files: [] });
        toast.success('Report submitted');
      } finally {
        setIsSubmittingReport(false);
      }
    }
  };

  // --- Queue definitions ---
  const queues: { id: BugQueueType; label: string; icon: React.ReactNode; count: number }[] = [
    { id: 'new', label: 'New Reports', icon: <AlertCircle className="w-4 h-4" />, count: counts.new },
    ...(!isAdmin ? [{ id: 'my_reports' as BugQueueType, label: 'My Submissions', icon: <Inbox className="w-4 h-4" />, count: counts.my_reports }] : []),
    { id: 'in_progress', label: 'In Progress', icon: <Clock className="w-4 h-4" />, count: counts.in_progress },
    { id: 'pending_test', label: 'Pending Test', icon: <Bug className="w-4 h-4" />, count: counts.pending_test },
    { id: 'closed', label: 'Closed / Fixed', icon: <CheckCircle className="w-4 h-4" />, count: counts.closed },
  ];

  // ====== QUEUE SIDEBAR ======
  const renderQueueSidebar = () => (
    <div className="w-full md:w-[200px] shrink-0 border-r border-border/60 bg-background flex flex-col h-full overflow-y-auto">
      <div className="h-12 flex items-center justify-between px-3 border-b border-border/60 shrink-0">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Bug Queues</span>
        <div className="flex gap-1">
          <button
            onClick={() => setShowFeedbackPanel(!showFeedbackPanel)}
            className={`w-6 h-6 flex items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${showFeedbackPanel ? 'bg-primary text-primary-foreground' : 'hover:bg-accent text-muted-foreground hover:text-foreground'}`}
            title="Feedback Panel"
            aria-label="Toggle feedback panel"
          >
            <Lightbulb className="w-3.5 h-3.5" />
          </button>
          {!isAdmin && createBugReport && (
            <button
              id="tour-report-bug-btn"
              onClick={() => setIsCreating(true)}
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              title="Report bug"
              aria-label="Report bug"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 py-1">
        {queues.map(q => (
          <button
            key={q.id}
            onClick={() => {
              setActiveQueue(q.id);
              setSelectedBugId(null);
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
                q.id === 'new' ? 'bg-red-500/15 text-red-500' :
                q.id === 'pending_test' ? 'bg-yellow-500/15 text-yellow-500' :
                q.id === 'closed' ? 'bg-muted text-muted-foreground' :
                'bg-foreground/10 text-foreground'
              }`}>
                {q.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );

  // ====== BUG LIST ======
  const renderBugList = () => (
    <div className="w-full flex flex-col h-full overflow-hidden bg-background">
      <div className="h-12 flex items-center gap-2 px-3 border-b border-border/60 shrink-0">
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
            placeholder="Search bugs..."
            className="w-full h-7 bg-transparent border-none text-xs text-foreground pl-7 pr-2 placeholder:text-muted-foreground/50 focus:outline-none"
          />
        </div>
        <span className="text-[10px] text-muted-foreground font-medium tabular-nums shrink-0">{bugList.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {bugList.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 select-none">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-border/60 bg-card">
              <Bug className="w-5 h-5 stroke-[1.2] text-muted-foreground" aria-hidden="true" />
            </div>
            <h4 className="text-sm font-semibold text-foreground">Queue is clear</h4>
            <p className="mt-1 max-w-[200px] text-xs leading-relaxed text-muted-foreground">
              {searchQuery ? 'No reports match your search.' : 'No reports in this queue right now.'}
            </p>
          </div>
        ) : (
          bugList.map((bug, idx) => (
            <button
              key={bug.id}
              id={idx === 0 ? 'tour-bug-row' : undefined}
              onClick={() => {
                setSelectedBugId(bug.id);
                setMobileView('detail');
              }}
              className={`w-full text-left flex items-start gap-2.5 px-3 py-2.5 border-b border-border/50 transition-colors ${
                selectedBugId === bug.id ? 'bg-accent' : 'hover:bg-accent/50'
              }`}
            >
              <div className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${severityDot(bug.severity || 'Moderate')}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-foreground truncate flex-1">
                    {bug.title}
                  </span>
                  <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                    {bug.createdAt ? timeAgo(bug.createdAt) : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className={`text-[10px] flex items-center gap-1 ${statusColor(bug.status || 'New')}`}>
                    {statusIcon(bug.status || 'New')}
                    {bug.status || 'New'}
                  </span>
                  <span className="text-[10px] text-muted-foreground">·</span>
                  <span className="text-[10px] text-muted-foreground truncate">
                    {bug.type === 'Feedback' ? 'Feedback' : `#${bug.id}`}
                  </span>
                  <span className="text-[10px] text-muted-foreground">·</span>
                  <span className="text-[10px] text-muted-foreground truncate">
                    {getReporterName(bug.reporterId)}
                  </span>
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  // ====== BUG DETAIL ======
  const renderBugDetail = () => {
    if (!selectedBug) {
      return (
        <div className="flex-1 flex items-center justify-center bg-background select-none">
          <div className="flex flex-col items-center text-center px-4">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-border/60 bg-card">
              <Bug className="w-5 h-5 stroke-[1.2] text-muted-foreground" aria-hidden="true" />
            </div>
            <h4 className="text-sm font-semibold text-foreground">No report selected</h4>
            <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-muted-foreground">
              Pick a report from the list to see its details, evidence and timeline.
            </p>
          </div>
        </div>
      );
    }

    const bugStatus = selectedBug.status || 'New';
    const parsedCommentsList = parseComments(selectedBug.adminComment || '');
    const reactions = getBugReactions(selectedBug.adminComment || '');
    const isBugActive = ['New', 'In Progress', 'Reopened', 'Fixed Pending to test'].includes(bugStatus);
    const isFixedState = ['Fixed Pending to test', 'Fixed'].includes(bugStatus);
    const userVotedYes = reactions.yes.includes(currentUser.username);
    const userVotedDeny = reactions.deny.includes(currentUser.username);

    // Vote strip / Consensus Check — rendered once, either in the header
    // (right under Pass/Fail when pending test) or in the body for other states.
    const renderVoteStrip = (compact: boolean) => (
      <div
        className={`${
          compact
            ? 'inline-flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4'
            : 'flex flex-col sm:flex-row sm:items-center justify-between gap-2'
        } border border-border/60 rounded-md px-3 py-2`}
      >
        <p className="text-[11px] text-muted-foreground">
          {isFixedState ? 'Fix verification' : 'Bug verification'} ·{' '}
          <span className="text-green-600 font-semibold tabular-nums">{reactions.yes.length} confirmations</span> ·{' '}
          <span className="text-red-500 font-semibold tabular-nums">{reactions.deny.length} denials</span>
        </p>
        {actsAsTester ? (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handleVote(selectedBug, 'yes')}
              aria-label={isFixedState ? 'Confirm the fix works' : 'Confirm the bug reproduces'}
              className={`flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                userVotedYes
                  ? 'bg-green-600/15 text-green-600 border-green-600/30 font-semibold'
                  : 'border-green-600/30 text-green-600 hover:bg-green-600/10'
              }`}
            >
              <ThumbsUp className="w-3 h-3" />
              <span>{isFixedState ? 'Confirm Fix' : 'Reproduce'}</span>
            </button>
            <button
              onClick={() => {
                setIsDenyModalOpen(true);
                setDenyFeedback('');
              }}
              aria-label="Deny the fix with a reason"
              className={`flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                userVotedDeny
                  ? 'bg-red-500/15 text-red-500 border-red-500/30 font-semibold'
                  : 'border-red-500/30 text-red-500 hover:bg-red-500/10'
              }`}
            >
              <ThumbsDown className="w-3 h-3" />
              <span>Deny Fix</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className={`w-1.5 h-1.5 rounded-full ${reactions.yes.length >= 3 ? 'bg-green-500' : 'bg-yellow-500'}`} aria-hidden="true" />
            <span>
              Tester verification: <span className="font-semibold text-foreground tabular-nums">{Math.min(reactions.yes.length, 3)}/3</span>
            </span>
          </div>
        )}
      </div>
    );

    return (
      <div className="flex-1 flex flex-col h-full bg-background overflow-hidden min-w-0">
        {/* Sticky Header */}
        <div className="shrink-0 border-b border-border/60 bg-card p-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setMobileView('list')}
                  aria-label="Back to report list"
                  className="md:hidden w-6 h-6 flex items-center justify-center rounded hover:bg-accent text-muted-foreground shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[10px] text-muted-foreground font-mono font-medium">#{selectedBug.id}</span>
                <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {selectedBug.type === 'Feedback' ? 'Feedback' : 'Bug'}
                </span>
                <span className={`text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded flex items-center gap-1 ${statusColor(bugStatus)} bg-current/10`}>
                  {statusIcon(bugStatus)}
                  {bugStatus}
                </span>
                {selectedBug.severity && selectedBug.type !== 'Feedback' && (
                  <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-medium">
                    <span className={`w-1.5 h-1.5 rounded-full ${severityDot(selectedBug.severity)}`} />
                    {selectedBug.severity}
                  </span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-foreground leading-snug break-words">{selectedBug.title}</h3>
              <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <User className="w-3 h-3" aria-hidden="true" />
                  {getReporterName(selectedBug.reporterId)}
                </span>
                {selectedBug.platform && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{selectedBug.platform}</span>
                  </>
                )}
                {selectedBug.createdAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {new Date(selectedBug.createdAt).toLocaleDateString()}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
              {/* Testers and plain devs: Verify */}
              {actsAsTester && bugStatus === 'Fixed Pending to test' && (
                <>
                  <Button
                    id="tour-verify-pass-btn"
                    onClick={() => {
                      const r = getBugReactions(selectedBug.adminComment || '');
                      if (r.yes.length < 3) {
                        setPendingFixedBugId(selectedBug.id);
                        setPendingFixedStatus('Verified Fixed');
                        setShowFixedWarning(true);
                      } else {
                        submitComment(selectedBug.id, 'Verified Fixed');
                      }
                    }}
                    className="h-8 px-3.5 text-xs font-semibold rounded-md bg-green-600 hover:bg-green-600/90 text-white transition-colors"
                  >
                    Pass
                  </Button>
                  <Button
                    id="tour-verify-fail-btn"
                    onClick={() => submitComment(selectedBug.id, 'Reopened')}
                    variant="outline"
                    className="h-8 px-3.5 text-xs font-semibold rounded-md border-red-500/30 text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    Fail
                  </Button>
                </>
              )}

                            {/* Reopen Button */}
              {bugStatus === 'Verified Fixed' && (
                <Button
                  onClick={() => {
                    setPendingReopenBugId(selectedBug.id);
                    setShowReopenWarning(true);
                  }}
                  variant="outline"
                  className="h-8 px-3.5 text-xs font-semibold rounded-md border-yellow-500/30 text-yellow-500 hover:bg-yellow-500/10 transition-colors mr-1"
                >
                  Reopen
                </Button>
              )}

              {/* Admin & Scripter: workflow override */}
              {hasWorkflowControls && isBugActive && (
                <Select onValueChange={(v) => {
                  if (v === 'Verified Fixed') {
                    const r = getBugReactions(selectedBug.adminComment || '');
                    if (r.yes.length < 3) {
                      setPendingFixedBugId(selectedBug.id);
                      setPendingFixedStatus(v);
                      setShowFixedWarning(true);
                      return;
                    }
                  }
                  submitComment(selectedBug.id, v);
                }}>
                  <SelectTrigger className="h-8 w-auto min-w-[110px] text-xs border-border/60 bg-transparent px-2.5 rounded-md">
                    <SelectValue placeholder="Set status..." />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedBug.type === 'Feedback' ? (
                      <>
                        <SelectItem value="Accepted">Accept</SelectItem>
                        <SelectItem value="Rejected">Reject</SelectItem>
                      </>
                    ) : (
                      <>
                        <SelectItem value="In Progress">In Progress</SelectItem>
                        <SelectItem value="Fixed Pending to test">Send to Test</SelectItem>
                        <SelectItem value="Verified Fixed">Close</SelectItem>
                        <SelectItem value="Not a Bug">Not a Bug</SelectItem>
                      </>
                    )}
                  </SelectContent>
                </Select>
              )}

              {/* Admin: Delete */}
              {isAdmin && deleteBugReport && (
                <button
                  onClick={() => { if (confirm('Delete this report?')) { deleteBugReport(selectedBug.id); setSelectedBugId(null); } }}
                  aria-label="Delete report"
                  title="Delete report"
                  className="w-8 h-8 flex items-center justify-center rounded-md hover:bg-red-500/10 text-muted-foreground hover:text-red-500 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Consensus check, right below Pass/Fail where the tester decides */}
          {bugStatus === 'Fixed Pending to test' && (
            <div className="flex justify-end">
              {renderVoteStrip(true)}
            </div>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          
          {/* Description */}
          {selectedBug.description && (
            <div className="border-l-2 border-border/60 pl-3 space-y-1.5">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide block">Description / Steps to Reproduce</span>
              <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap font-normal">
                {selectedBug.description}
              </p>
            </div>
          )}

          {/* Attachments / Files (videos & images preview inline, others download) */}
          {selectedBug.files && selectedBug.files.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide block">Attached Evidence</span>
              <AttachmentChips key={selectedBug.id} files={selectedBug.files} />
            </div>
          )}

          {/* Vote strip / Consensus Check (moved to header while pending test) */}
          {isBugActive && bugStatus !== 'Fixed Pending to test' && bugStatus !== 'Not a Bug' && renderVoteStrip(false)}

          {/* Activity / Comments Timeline */}
          <div className="pt-2 space-y-3">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide tabular-nums block border-b border-border/40 pb-2 mb-2">
              Timeline & Comments ({parsedCommentsList.length})
            </span>
            {parsedCommentsList.length === 0 ? (
              <p className="text-xs text-muted-foreground italic text-center py-4">No activity or comments logged yet.</p>
            ) : (
              <div className="space-y-3.5">
                {(() => {
                  // Filter and Group Logic
                  // legacy shape: persisted comments mix CommentObj with older
                  // entries carrying `author`/`timestamp` fields, plus the
                  // synthetic status_group wrappers, so `any` stays here.
                  const filtered = parsedCommentsList.filter((c: any) => {
                    if (c.user === 'Reactions' && c.role === 'System') return false;
                    return true;
                  });
                  
                  const grouped: any[] = [];
                  let currentGroup: any = null;
                  
                  filtered.forEach((c: any) => {
                    const isStatusUpdate = (c.role === 'System' || c.role === 'Log') && c.text && c.text.includes('updated status to');
                    if (isStatusUpdate) {
                      if (!currentGroup) {
                        currentGroup = { type: 'status_group', items: [c], expanded: false };
                        grouped.push(currentGroup);
                      } else {
                        currentGroup.items.push(c);
                      }
                    } else {
                      currentGroup = null;
                      grouped.push(c);
                    }
                  });
                  
                  return grouped.map((item: any, gIndex: number) => {
                    if (item.type === 'status_group') {
                      if (item.items.length < 2) {
                        // Render as normal if only 1
                        const c = item.items[0];
                        return (
                          <div key={`g-${gIndex}`} className="flex items-center gap-2 py-1">
                            <div className="flex-1 h-px bg-border/40" />
                            <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1.5 font-medium">
                              <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
                              <span>{c.text}</span>
                              <span className="text-muted-foreground/45 font-normal tabular-nums">{c.timestamp || c.date}</span>
                            </span>
                            <div className="flex-1 h-px bg-border/40" />
                          </div>
                        );
                      }
                      
                      return (
                        <div key={`g-${gIndex}`} className="py-1">
                          <details className="group">
                            <summary className="flex items-center gap-2 cursor-pointer list-none select-none">
                              <div className="flex-1 h-px bg-border/40 group-open:bg-border/60 transition-colors" />
                              <span className="text-[10px] text-muted-foreground bg-muted/30 hover:bg-muted/50 px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1.5 font-medium transition-colors border border-border/30">
                                <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
                                <span>{item.items.length} status updates</span>
                                <ChevronDown className="w-3 h-3 text-muted-foreground/60 group-open:rotate-180 transition-transform" />
                              </span>
                              <div className="flex-1 h-px bg-border/40 group-open:bg-border/60 transition-colors" />
                            </summary>
                            <div className="mt-2 space-y-1.5 pl-4 border-l-2 border-border/40 ml-[4px]">
                              {item.items.map((c: any, i: number) => (
                                <div key={i} className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                                  <ArrowRight className="w-2.5 h-2.5 text-muted-foreground/40" />
                                  <span>{c.text}</span>
                                  <span className="text-muted-foreground/45 font-normal tabular-nums ml-auto">{c.timestamp || c.date}</span>
                                </div>
                              ))}
                            </div>
                          </details>
                        </div>
                      );
                    }
                    
                    const c = item;
                    const isSystem = c.role === 'System' || c.role === 'Log';
                    if (isSystem) {
                      return (
                        <div key={`c-${gIndex}`} className="flex items-center gap-2 py-1">
                          <div className="flex-1 h-px bg-border/40" />
                          <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1.5 font-medium">
                            <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
                            <span>{c.text}</span>
                            <span className="text-muted-foreground/45 font-normal tabular-nums">{c.timestamp || c.date}</span>
                          </span>
                          <div className="flex-1 h-px bg-border/40" />
                        </div>
                      );
                    }
                    return (
                      <div key={`c-${gIndex}`} className="flex gap-3 items-start">
                        {getAvatar(c.author || c.user, users) ? (
                          <img src={getAvatar(c.author || c.user, users) || undefined} alt={c.author || c.user} className="w-8 h-8 rounded-full object-cover shrink-0 border border-border/40" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground shrink-0 border border-border/40">
                            {getInitials(c.author || c.user)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xs font-semibold text-foreground">{c.author || c.user}</span>
                            <span className="text-[10px] text-muted-foreground/60 tabular-nums">{c.timestamp || c.date}</span>
                          </div>
                          <div className="bg-card border border-border/60 rounded-lg px-3.5 py-2.5 text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words">
                            {c.text}
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            )}
            <div ref={commentsEndRef} />
          </div>
        </div>

        {/* Input Bar */}
        {isBugActive && (
          <div className="shrink-0 border-t border-border/60 px-3 py-3 flex items-center gap-2 bg-card">
            <input
              type="text"
              value={commentInput}
              onChange={e => setCommentInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment(selectedBug.id); } }}
              placeholder="Add a comment or note..."
              className="flex-1 h-10 bg-background border border-border/60 rounded-lg px-3.5 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <button
              onClick={() => submitComment(selectedBug.id)}
              disabled={!commentInput.trim() || isSendingComment}
              aria-label="Send comment"
              className="w-10 h-10 flex items-center justify-center rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-30 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {isSendingComment ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>
    );
  };

  // ====== CREATE BUG MODAL ======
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
              <DialogPrimitive.Title className="text-sm font-semibold text-foreground">Report Bug</DialogPrimitive.Title>
              <DialogPrimitive.Close aria-label="Close" className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </DialogPrimitive.Close>
            </div>

            <div className="p-4 space-y-3">
              <div className="space-y-1">
                <Label htmlFor="create-bug-title" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Title</Label>
                <Input
                  id="create-bug-title"
                  value={newReport.title}
                  onChange={e => setNewReport({ ...newReport, title: e.target.value })}
                  placeholder="Short description"
                  className="h-8 text-xs bg-background border-border rounded"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="create-bug-description" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Steps to Reproduce</Label>
                <textarea
                  id="create-bug-description"
                  value={newReport.description}
                  onChange={e => setNewReport({ ...newReport, description: e.target.value })}
                  placeholder="1. Go to...&#10;2. Click on...&#10;3. Observe..."
                  className="w-full bg-background border border-border text-xs p-2.5 h-24 rounded focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 resize-none text-foreground"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="create-bug-severity" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Severity</Label>
                  <Select value={newReport.severity} onValueChange={(v) => setNewReport({ ...newReport, severity: v })}>
                    <SelectTrigger id="create-bug-severity" className="h-8 text-xs bg-background border-border rounded">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Critical">Critical</SelectItem>
                      <SelectItem value="High">High</SelectItem>
                      <SelectItem value="Moderate">Moderate</SelectItem>
                      <SelectItem value="Low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="create-bug-platform" className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Platform</Label>
                  <Select value={newReport.platform} onValueChange={v => setNewReport({ ...newReport, platform: v })}>
                    <SelectTrigger id="create-bug-platform" className="h-8 text-xs bg-background border-border rounded">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Desktop">Desktop</SelectItem>
                      <SelectItem value="Mobile">Mobile</SelectItem>
                      <SelectItem value="Console">Console</SelectItem>
                      <SelectItem value="VR">VR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {/* Attachments */}
              <div className="space-y-1.5">
                <Label className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Evidence</Label>
                <button
                  onClick={() => onAttachFile('video')}
                  disabled={isAttachingFile}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                >
                  {isAttachingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
                  {isAttachingFile ? 'Attaching…' : 'Attach file'}
                </button>
                {newReport.files.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {newReport.files.map((f, i) => (
                      <span key={i} className="flex items-center gap-1 bg-background border border-border rounded px-2 py-1 text-[10px]">
                        {f.type === 'video' ? <Video className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                        <span className="truncate max-w-[120px]">{f.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-border flex justify-end gap-2">
              <Button onClick={() => setIsCreating(false)} variant="outline" className="h-8 px-3 text-xs font-medium rounded border-border">
                Cancel
              </Button>
              <Button
                id="tour-submit-bug-btn"
                onClick={submitNewReport}
                disabled={isSubmittingReport || isAttachingFile}
                className="h-8 px-3 text-xs font-medium rounded bg-foreground text-background hover:bg-foreground/90"
              >
                {isSubmittingReport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Submit'}
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  };

  // ====== DENY MODAL ======
  const renderDenyModal = () => {
    if (!selectedBug) return null;
    const closeDeny = () => { setIsDenyModalOpen(false); setDenyFeedback(''); };
    return (
      <DialogPrimitive.Root open={isDenyModalOpen} onOpenChange={(open) => { if (!open) closeDeny(); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 bg-card border border-border rounded max-w-md w-[calc(100%-2rem)] overflow-hidden focus:outline-none"
          >
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <DialogPrimitive.Title className="text-sm font-semibold text-foreground">Deny Verification</DialogPrimitive.Title>
              <DialogPrimitive.Close aria-label="Close" className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </DialogPrimitive.Close>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Explain why this fix doesn't resolve the issue. 3 negative votes will automatically reopen the bug.
              </p>
              <textarea
                value={denyFeedback}
                onChange={e => setDenyFeedback(e.target.value)}
                aria-label="Reason for denying the fix"
                placeholder="Describe the remaining issue..."
                className="w-full bg-background border border-border text-xs p-2.5 h-20 rounded focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 resize-none text-foreground"
              />
            </div>
            <div className="px-4 py-3 border-t border-border flex justify-end gap-2">
              <Button onClick={closeDeny} variant="outline" className="h-8 px-3 text-xs rounded border-border">
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  if (!denyFeedback.trim()) { toast.warning('Provide a reason'); return; }
                  if (isSubmittingDeny) return;
                  setIsSubmittingDeny(true);
                  try {
                    await handleVote(selectedBug, 'deny', denyFeedback);
                    setIsDenyModalOpen(false);
                    setDenyFeedback('');
                  } finally {
                    setIsSubmittingDeny(false);
                  }
                }}
                disabled={isSubmittingDeny}
                className="h-8 px-3 text-xs font-medium rounded bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/20"
              >
                {isSubmittingDeny ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Submit Denial'}
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  };

  // ====== MAIN LAYOUT ======
  return (
    <div className="flex w-full overflow-hidden relative">
      {renderCreateModal()}
      {renderDenyModal()}

      <div className="flex-1 flex flex-col gap-0 w-full min-w-0">
        {/* Desktop Layout */}
        <div className="hidden md:flex h-[calc(100vh-140px)] md:h-[calc(100vh-160px)] border border-border/60 rounded-lg overflow-hidden bg-background">
          <div className="shrink-0">
            {renderQueueSidebar()}
          </div>
          <div className="w-[240px] lg:w-[260px] shrink-0 border-r border-border/60 bg-background h-full">
            {renderBugList()}
          </div>
          <div className="flex-1 min-w-0 bg-background h-full flex flex-col">
            {renderBugDetail()}
          </div>
        </div>

        {/* Mobile Layout */}
        <div className="md:hidden h-[calc(100vh-140px)] border border-border/60 rounded-lg overflow-hidden bg-background relative">
          {mobileView === 'queues' && renderQueueSidebar()}
          {mobileView === 'list' && renderBugList()}
          {mobileView === 'detail' && renderBugDetail()}
        </div>
      </div>
      
      {/* Desktop Feedback Panel */}
      {showFeedbackPanel && (
        <div className="h-[calc(100vh-140px)] md:h-[calc(100vh-160px)] ml-4 rounded-lg overflow-hidden shadow-sm hidden md:block border border-border/60">
          <FeedbackPanel 
            currentUser={currentUser}
            bugReports={bugReports}
            createBugReport={createBugReport}
            updateBugReport={updateBugReport}
            onClose={() => setShowFeedbackPanel(false)}
          />
        </div>
      )}
      
      {/* Mobile Feedback Overlay */}
      {showFeedbackPanel && (
        <div className="md:hidden fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm">
          <div className="absolute right-0 top-0 bottom-0 w-full max-w-sm h-full flex shadow-2xl">
            <FeedbackPanel 
              currentUser={currentUser}
              bugReports={bugReports}
              createBugReport={createBugReport}
              updateBugReport={updateBugReport}
              onClose={() => setShowFeedbackPanel(false)}
            />
          </div>
        </div>
      )}
      {/* Fixed Warning Modal */}
      <DialogPrimitive.Root
        open={showFixedWarning}
        onOpenChange={(open) => {
          if (!open) {
            setShowFixedWarning(false);
            setPendingFixedBugId(null);
            setPendingFixedStatus(null);
          }
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-black/60 z-[100] animate-in fade-in duration-200" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-[100] -translate-x-1/2 -translate-y-1/2 bg-card border border-border rounded-xl shadow-2xl max-w-md w-[calc(100%-2rem)] overflow-hidden scale-in-95 focus:outline-none"
          >
            <div className="px-5 py-4 border-b border-border flex items-center gap-3 bg-red-500/10">
              <AlertCircle className="w-5 h-5 text-red-500" />
              <DialogPrimitive.Title className="text-sm font-bold text-foreground">Missing Tester Confirmations</DialogPrimitive.Title>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                Are you sure you want to mark this issue as <strong className="text-foreground">{pendingFixedStatus}</strong>?
                <br /><br />
                This bug hasn't been agreed upon by 3 or more testers. Proceeding will override the verification protocol.
              </p>
            </div>
            <div className="px-5 py-4 bg-muted/30 border-t border-border flex items-center justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setShowFixedWarning(false);
                  setPendingFixedBugId(null);
                  setPendingFixedStatus(null);
                }}
                className="h-9 text-xs"
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (pendingFixedBugId && pendingFixedStatus) {
                    submitComment(pendingFixedBugId, pendingFixedStatus);
                  }
                  setShowFixedWarning(false);
                  setPendingFixedBugId(null);
                  setPendingFixedStatus(null);
                }}
                className="h-9 text-xs bg-red-600 hover:bg-red-700 text-white border-none"
              >
                Mark as Fixed Anyway
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      {/* Reopen Modal */}
      <DialogPrimitive.Root
        open={showReopenWarning}
        onOpenChange={(open) => {
          if (!open) {
            setShowReopenWarning(false);
            setPendingReopenBugId(null);
            setReopenCommentInput('');
          }
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-black/60 z-[100] animate-in fade-in duration-200" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-[100] -translate-x-1/2 -translate-y-1/2 bg-card border border-border rounded-xl shadow-2xl max-w-md w-[calc(100%-2rem)] overflow-hidden scale-in-95 focus:outline-none"
          >
            <div className="px-5 py-4 border-b border-border flex items-center gap-3 bg-yellow-500/10">
              <AlertCircle className="w-5 h-5 text-yellow-500" />
              <DialogPrimitive.Title className="text-sm font-bold text-foreground">Reopen Bug Report</DialogPrimitive.Title>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                You are about to reopen this issue. Please provide a reason so the team knows why it's not actually fixed.
              </p>
              <textarea
                className="w-full h-24 bg-background border border-border rounded-lg p-3 text-xs text-foreground resize-none focus:outline-none focus:border-yellow-500/50"
                placeholder="Reason for reopening..."
                aria-label="Reason for reopening"
                value={reopenCommentInput}
                onChange={(e) => setReopenCommentInput(e.target.value)}
              />
            </div>
            <div className="px-5 py-4 bg-muted/30 border-t border-border flex items-center justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setShowReopenWarning(false);
                  setPendingReopenBugId(null);
                  setReopenCommentInput('');
                }}
                className="h-9 text-xs"
              >
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  if (pendingReopenBugId && reopenCommentInput.trim()) {
                    const b = bugReports.find((x) => x.id === pendingReopenBugId);
                    if (!b) return;
                    let updatedComments = b.adminComment || '';
                    updatedComments = appendComment(updatedComments, reopenCommentInput.trim(), currentUser.username, currentUser.role);
                    updatedComments = appendComment(updatedComments, `${currentUser.username} updated status to Reopened`, 'System', 'Log');
                    await updateBugReport(pendingReopenBugId, {
                      status: 'Reopened',
                      adminComment: updatedComments,
                      adminId: currentUser.id
                    });
                    setBugReports((prev) => prev.map(x => x.id === pendingReopenBugId ? { ...x, status: 'Reopened', adminComment: updatedComments, adminId: currentUser.id } : x));
                  }
                  setShowReopenWarning(false);
                  setPendingReopenBugId(null);
                  setReopenCommentInput('');
                  toast.success('Bug reopened successfully.');
                }}
                disabled={!reopenCommentInput.trim()}
                className="h-9 text-xs bg-yellow-600 hover:bg-yellow-700 text-white border-none disabled:opacity-50"
              >
                Confirm Reopen
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
