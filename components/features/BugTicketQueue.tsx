import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Inbox, Search, Plus, ChevronLeft, Send,
  Clock, AlertCircle, CheckCircle, Bug, FileText, Video,
  Download, User, MoreHorizontal, Paperclip, ThumbsUp, ThumbsDown,
  X, Hash, Lightbulb, ArrowRight, Filter
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { parseComments, appendComment, getBugReactions, saveBugReaction } from '@/lib/comments';
import {
  deleteBugReport as deleteBugReportDb,
  deleteFilesFromStorage,
  sendMessageDB
} from '@/lib/db';
import { FeedbackPanel } from './FeedbackPanel';

// --- Helpers ---

function timeAgo(dateStr: string): string {
  if (!dateStr) return '';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = now - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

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

const getInitials = (name: string) => {
  if (!name) return '?';
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

type BugQueueType = 'new' | 'my_reports' | 'in_progress' | 'pending_test' | 'closed';

// --- Component Props ---

interface BugTicketQueueProps {
  currentUser: any;
  users: any[];
  bugReports: any[];
  setBugReports: React.Dispatch<React.SetStateAction<any[]>>;
  updateBugReport: (id: number, updates: any) => Promise<any>;
  createBugReport?: (reportObj: any) => Promise<any>;
  deleteBugReport?: (id: number) => Promise<any>;
  handleAttachReportFile?: (type: 'video' | 'file') => Promise<any>;
  onNavigateToTab?: (tab: string) => void;
  uploadFileToStorage?: (file: File, folder: string) => Promise<string | null>;
}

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
}: BugTicketQueueProps) {
  const isTester = currentUser.role === 'Tester';
  const isAdmin = currentUser.role === 'Admin';
  const isDev = !isTester && !isAdmin;

  // State
  const [activeQueue, setActiveQueue] = useState<BugQueueType>(isTester ? 'my_reports' : 'new');
  const [selectedBugId, setSelectedBugId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [showFeedbackPanel, setShowFeedbackPanel] = useState(false);
  const [mobileView, setMobileView] = useState<'queues' | 'list' | 'detail'>('queues');
  const commentsEndRef = useRef<HTMLDivElement>(null);

  // Create report form
  const [newReport, setNewReport] = useState({
    title: '', description: '', severity: 'Moderate', platform: 'Desktop',
    type: 'Bug' as 'Bug', files: [] as any[],
  });

  // Deny modal
  const [isDenyModalOpen, setIsDenyModalOpen] = useState(false);
  const [denyFeedback, setDenyFeedback] = useState('');

  // Auto-scroll comments
  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedBugId, bugReports]);

  // Derived
  const getReporterName = (reporterId: string) => {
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
    return list;
  }, [bugReports, activeQueue, currentUser.id, searchQuery]);

  const selectedBug = bugReports.find(b => b.id === selectedBugId) || null;

  // --- Handlers ---

  const submitComment = async (bugId: number, nextStatus?: string) => {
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
  };

  const handleVote = async (bug: any, voteType: 'yes' | 'deny', denyText?: string) => {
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
        const urls = bug.files.filter((f: any) => f.url).map((f: any) => f.url);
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
    if (handleAttachReportFile) {
      toast.loading(`Attaching ${type}...`);
      const fileObj = await handleAttachReportFile(type);
      toast.dismiss();
      if (fileObj) {
        setNewReport(prev => ({ ...prev, files: [...prev.files, fileObj] }));
      }
    }
  };

  const submitNewReport = async () => {
    if (!newReport.title || !newReport.description) {
      return toast.warning('Title and description required');
    }
    if (createBugReport) {
      await createBugReport({
        title: newReport.title,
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
    }
  };

  // --- Queue definitions ---
  const queues: { id: BugQueueType; label: string; icon: React.ReactNode; count: number }[] = [
    { id: 'new', label: 'New Reports', icon: <AlertCircle className="w-4 h-4" />, count: counts.new },
    ...(isTester ? [{ id: 'my_reports' as BugQueueType, label: 'My Submissions', icon: <Inbox className="w-4 h-4" />, count: counts.my_reports }] : []),
    { id: 'in_progress', label: 'In Progress', icon: <Clock className="w-4 h-4" />, count: counts.in_progress },
    { id: 'pending_test', label: 'Pending Test', icon: <Bug className="w-4 h-4" />, count: counts.pending_test },
    { id: 'closed', label: 'Closed / Fixed', icon: <CheckCircle className="w-4 h-4" />, count: counts.closed },
  ];

  // ====== QUEUE SIDEBAR ======
  const renderQueueSidebar = () => (
    <div className="w-full md:w-[200px] shrink-0 border-r border-border bg-background flex flex-col h-full overflow-y-auto">
      <div className="h-11 flex items-center justify-between px-3 border-b border-border shrink-0">
        <span className="text-xs font-semibold text-foreground">Bug Queues</span>
        <div className="flex gap-1">
          <button
            onClick={() => setShowFeedbackPanel(!showFeedbackPanel)}
            className={`w-6 h-6 flex items-center justify-center rounded transition-colors ${showFeedbackPanel ? 'bg-primary text-primary-foreground' : 'hover:bg-accent text-muted-foreground hover:text-foreground'}`}
            title="Feedback Panel"
          >
            <Lightbulb className="w-3.5 h-3.5" />
          </button>
          {isTester && createBugReport && (
            <button
              onClick={() => setIsCreating(true)}
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
              title="Report bug"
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
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs transition-colors ${
              activeQueue === q.id
                ? 'bg-accent text-foreground font-medium'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
            }`}
          >
            <span className={activeQueue === q.id ? 'text-foreground' : 'text-muted-foreground'}>{q.icon}</span>
            <span className="flex-1 text-left truncate">{q.label}</span>
            {q.count > 0 && (
              <span className={`px-2 py-0.5 rounded text-xs font-semibold
                ${q.id === activeQueue ? 'bg-background text-foreground shadow-sm' :
                q.id === 'new' && q.count > 0 ? 'bg-red-500/15 text-red-500' :
                q.id === 'pending_test' ? 'bg-yellow-500/15 text-yellow-500' :
                'bg-foreground/10 text-foreground'}
              `}>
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
    <div className="w-full md:w-[320px] shrink-0 border-r border-border bg-background flex flex-col h-full overflow-hidden">
      <div className="h-11 flex items-center gap-2 px-3 border-b border-border shrink-0">
        <button
          onClick={() => setMobileView('queues')}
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
        <span className="text-[10px] text-muted-foreground font-medium shrink-0">{bugList.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {bugList.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <Bug className="w-5 h-5 text-muted-foreground mb-2" />
            <p className="text-xs text-muted-foreground">No bugs in this queue</p>
          </div>
        ) : (
          bugList.map(bug => (
            <button
              key={bug.id}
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
                  <span className="text-[10px] text-muted-foreground shrink-0">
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
                    {bug.type === 'Feedback' ? '💡' : `#${bug.id}`}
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
        <div className="flex-1 flex items-center justify-center bg-background">
          <div className="text-center">
            <Bug className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
            <p className="text-xs text-muted-foreground">Select a bug report</p>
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

    return (
      <div className="flex-1 flex flex-col bg-background overflow-hidden min-w-0">
        {/* Header */}
        <div className="shrink-0 border-b border-border px-4 py-2.5">
          <div className="flex items-start gap-3">
            <button
              onClick={() => setMobileView('list')}
              className="md:hidden w-6 h-6 flex items-center justify-center rounded hover:bg-accent text-muted-foreground mt-0.5"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] text-muted-foreground font-mono">#{selectedBug.id}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                  selectedBug.type === 'Feedback'
                    ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                    : 'bg-red-500/10 text-red-400 border-red-500/20'
                }`}>
                  {selectedBug.type === 'Feedback' ? 'Feedback' : 'Bug'}
                </span>
                <h3 className="text-sm font-semibold text-foreground truncate">{selectedBug.title}</h3>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                {/* Status */}
                <span className={`text-[10px] flex items-center gap-1 font-medium ${statusColor(bugStatus)}`}>
                  {statusIcon(bugStatus)}
                  {bugStatus}
                </span>

                {/* Severity */}
                {selectedBug.type !== 'Feedback' && (
                  <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                    <span className={`w-1.5 h-1.5 rounded-full ${severityDot(selectedBug.severity || 'Moderate')}`} />
                    {selectedBug.severity || 'Moderate'}
                  </span>
                )}

                {/* Platform */}
                {selectedBug.platform && (
                  <span className="text-[10px] text-muted-foreground">{selectedBug.platform}</span>
                )}

                {/* Reporter */}
                <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <User className="w-3 h-3" />
                  {getReporterName(selectedBug.reporterId)}
                </span>

                {/* Date */}
                {selectedBug.createdAt && (
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(selectedBug.createdAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              {/* Dev: Accept & Fix */}
              {isDev && isBugActive && bugStatus !== 'In Progress' && (
                <Button
                  onClick={() => submitComment(selectedBug.id, 'In Progress')}
                  className="h-7 px-3 text-[11px] font-medium rounded bg-foreground text-background hover:bg-foreground/90"
                >
                  Accept & Fix
                </Button>
              )}
              {/* Dev: Mark Fixed */}
              {isDev && isBugActive && (
                <Button
                  onClick={() => submitComment(selectedBug.id, 'Fixed Pending to test')}
                  className="h-7 px-3 text-[11px] font-medium rounded bg-green-600 text-white hover:bg-green-600/90"
                >
                  Mark Fixed
                </Button>
              )}

              {/* Tester: Verify */}
              {isTester && bugStatus === 'Fixed Pending to test' && (
                <>
                  <Button
                    onClick={() => submitComment(selectedBug.id, 'Verified Fixed')}
                    className="h-7 px-3 text-[11px] font-medium rounded bg-green-600 text-white hover:bg-green-600/90"
                  >
                    Pass
                  </Button>
                  <Button
                    onClick={() => submitComment(selectedBug.id, 'Reopened')}
                    variant="outline"
                    className="h-7 px-3 text-[11px] font-medium rounded border-red-500/30 text-red-400 hover:bg-red-500/10"
                  >
                    Fail
                  </Button>
                </>
              )}

              {/* Admin: Override */}
              {isAdmin && isBugActive && (
                <Select onValueChange={(v) => submitComment(selectedBug.id, v)}>
                  <SelectTrigger className="h-7 w-auto min-w-[100px] text-[11px] border-border bg-transparent px-2 rounded">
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
                  className="w-7 h-7 flex items-center justify-center rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Description */}
          {selectedBug.description && (
            <p className="text-[11px] text-muted-foreground mt-2 leading-relaxed border-t border-border/50 pt-2 whitespace-pre-wrap">
              {selectedBug.description}
            </p>
          )}

          {/* Files */}
          {selectedBug.files?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-border/50">
              {selectedBug.files.map((file: any, idx: number) => (
                <button
                  key={idx}
                  onClick={() => file.url && window.open(file.url, '_blank')}
                  className="flex items-center gap-1.5 bg-card border border-border rounded px-2 py-1 text-[10px] text-foreground hover:border-foreground/20 transition-colors max-w-[180px]"
                >
                  {file.type === 'video' ? <Video className="w-3 h-3 shrink-0" /> : <FileText className="w-3 h-3 shrink-0" />}
                  <span className="truncate">{file.name}</span>
                  <Download className="w-3 h-3 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Vote bar (for Pending Test bugs) */}
        {isBugActive && bugStatus !== 'Not a Bug' && (
          <div className="shrink-0 border-b border-border px-4 py-2 flex items-center justify-between gap-3">
            <span className="text-[10px] text-muted-foreground font-medium">
              {isFixedState ? 'Fix Verification' : 'Bug Verification'}
              <span className="ml-2 text-muted-foreground/60">{reactions.yes.length}↑ {reactions.deny.length}↓</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={!isTester}
                onClick={() => handleVote(selectedBug, 'yes')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium rounded border transition-colors ${
                  userVotedYes
                    ? 'bg-green-500/15 text-green-500 border-green-500/30'
                    : 'border-border hover:bg-accent text-muted-foreground'
                } ${!isTester ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <ThumbsUp className="w-3 h-3" />
                {isFixedState ? 'Confirm' : 'Reproducible'}
              </button>
              <button
                disabled={!isTester}
                onClick={() => {
                  if (!isTester) return;
                  setIsDenyModalOpen(true);
                  setDenyFeedback('');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium rounded border transition-colors ${
                  userVotedDeny
                    ? 'bg-red-500/15 text-red-400 border-red-500/30'
                    : 'border-border hover:bg-accent text-muted-foreground'
                } ${!isTester ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <ThumbsDown className="w-3 h-3" />
                Deny
              </button>
            </div>
          </div>
        )}

        {/* Comment Timeline */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
          {parsedCommentsList.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <p className="text-xs text-muted-foreground">No activity yet</p>
            </div>
          )}
          {parsedCommentsList.map((c: any, index: number) => {
            const isSystem = c.role === 'System' || c.role === 'Log';
            return (
              <div key={index} className="py-1.5">
                {isSystem ? (
                  <div className="flex items-center gap-2 py-1">
                    <div className="flex-1 h-px bg-border/50" />
                    <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1.5">
                      <ArrowRight className="w-3 h-3" />
                      <span>Deny Tester Verification Fix</span>
                      <span className="text-muted-foreground/50">{c.timestamp}</span>
                    </span>
                    <div className="flex-1 h-px bg-border/50" />
                  </div>
                ) : (
                  <div className={`flex items-start gap-2 ${c.author === currentUser.username ? 'flex-row-reverse' : ''}`}>
                    <div className="w-5 h-5 rounded bg-muted flex items-center justify-center text-[8px] font-bold shrink-0 mt-0.5">
                      {getInitials(c.author)}
                    </div>
                    <div className={`flex-1 min-w-0 ${c.author === currentUser.username ? 'text-right' : ''}`}>
                      <div className={`flex items-baseline gap-2 ${c.author === currentUser.username ? 'justify-end' : ''}`}>
                        <span className="text-[11px] font-medium text-foreground">{c.author}</span>
                        <span className="text-[10px] text-muted-foreground/50">{c.timestamp}</span>
                      </div>
                      <div className={`mt-0.5 inline-block rounded px-2.5 py-1.5 max-w-[80%] text-left ${
                        c.author === currentUser.username
                          ? 'bg-foreground/10 text-foreground'
                          : 'bg-card border border-border text-foreground'
                      }`}>
                        <p className="text-[11px] leading-relaxed whitespace-pre-wrap break-words">{c.text}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={commentsEndRef} />
        </div>

        {/* Input bar */}
        {isBugActive && (
          <div className="shrink-0 border-t border-border px-3 py-2 flex items-center gap-2 bg-background">
            <input
              type="text"
              value={commentInput}
              onChange={e => setCommentInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment(selectedBug.id); } }}
              placeholder="Add a comment..."
              className="flex-1 h-8 bg-card border border-border rounded px-3 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <button
              onClick={() => submitComment(selectedBug.id)}
              disabled={!commentInput.trim()}
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  // ====== CREATE BUG MODAL ======
  const renderCreateModal = () => {
    if (!isCreating) return null;
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded max-w-md w-full overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Report Bug</h3>
            <button onClick={() => setIsCreating(false)} className="text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3">
            {/* Type toggle */}
            <div className="flex gap-1 bg-accent/30 p-0.5 rounded">
              <button
                onClick={() => setNewReport({ ...newReport, type: 'Bug' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                  newReport.type === 'Bug' ? 'bg-card text-foreground' : 'text-muted-foreground'
                }`}
              >
                Bug Report
              </button>
              <button
                onClick={() => setNewReport({ ...newReport, type: 'Feedback' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                  newReport.type === 'Feedback' ? 'bg-card text-foreground' : 'text-muted-foreground'
                }`}
              >
                Feedback
              </button>
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Title</Label>
              <Input
                value={newReport.title}
                onChange={e => setNewReport({ ...newReport, title: e.target.value })}
                placeholder="Short description"
                className="h-8 text-xs bg-background border-border rounded"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Steps to Reproduce</Label>
              <textarea
                value={newReport.description}
                onChange={e => setNewReport({ ...newReport, description: e.target.value })}
                placeholder="1. Go to...&#10;2. Click on...&#10;3. Observe..."
                className="w-full bg-background border border-border text-xs p-2.5 h-24 rounded focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 resize-none text-foreground"
              />
            </div>

            {newReport.type === 'Bug' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Severity</Label>
                  <Select value={newReport.severity} onValueChange={(v) => setNewReport({ ...newReport, severity: v })}>
                    <SelectTrigger className="h-8 text-xs bg-background border-border rounded">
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
                  <Label className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Platform</Label>
                  <Select value={newReport.platform} onValueChange={v => setNewReport({ ...newReport, platform: v })}>
                    <SelectTrigger className="h-8 text-xs bg-background border-border rounded">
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
            )}

            {/* Attachments */}
            <div className="space-y-1.5">
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wide">Evidence</Label>
              <button
                onClick={() => onAttachFile('video')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
              >
                <Paperclip className="w-3.5 h-3.5" />
                Attach file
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
            <Button onClick={submitNewReport} className="h-8 px-3 text-xs font-medium rounded bg-foreground text-background hover:bg-foreground/90">
              Submit
            </Button>
          </div>
        </div>
      </div>
    );
  };

  // ====== DENY MODAL ======
  const renderDenyModal = () => {
    if (!isDenyModalOpen || !selectedBug) return null;
    return (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
        <div className="bg-card border border-border rounded max-w-md w-full overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Deny Verification</h3>
            <button onClick={() => { setIsDenyModalOpen(false); setDenyFeedback(''); }} className="text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 space-y-3">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Explain why this fix doesn't resolve the issue. 3 negative votes will automatically reopen the bug.
            </p>
            <textarea
              value={denyFeedback}
              onChange={e => setDenyFeedback(e.target.value)}
              placeholder="Describe the remaining issue..."
              className="w-full bg-background border border-border text-xs p-2.5 h-20 rounded focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 resize-none text-foreground"
            />
          </div>
          <div className="px-4 py-3 border-t border-border flex justify-end gap-2">
            <Button onClick={() => { setIsDenyModalOpen(false); setDenyFeedback(''); }} variant="outline" className="h-8 px-3 text-xs rounded border-border">
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (!denyFeedback.trim()) { toast.warning('Provide a reason'); return; }
                await handleVote(selectedBug, 'deny', denyFeedback);
                setIsDenyModalOpen(false);
                setDenyFeedback('');
              }}
              className="h-8 px-3 text-xs font-medium rounded bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/20"
            >
              Submit Denial
            </Button>
          </div>
        </div>
      </div>
    );
  };

  // ====== MAIN LAYOUT ======
  return (
    <div className="flex w-full overflow-hidden h-[calc(100vh-140px)] md:h-[calc(100vh-160px)] relative">
      {renderCreateModal()}
      {renderDenyModal()}

      <div className="flex-1 flex bg-card border border-border rounded-md overflow-hidden relative transition-all">
        {/* Layout */}
        <div className={`h-full ${mobileView === 'queues' ? 'block' : 'hidden'} md:block shrink-0 border-r border-border`}>
          {renderQueueSidebar()}
        </div>
        <div className={`h-full flex-1 min-w-0 ${mobileView === 'list' ? 'block' : 'hidden'} md:block border-r border-border`}>
          {renderBugList()}
        </div>
        <div className={`h-full w-full md:w-[350px] lg:w-[450px] xl:w-[600px] shrink-0 ${mobileView === 'detail' ? 'block absolute inset-0 z-10' : 'hidden'} md:block`}>
          {renderBugDetail()}
        </div>
      </div>
      
      {/* Feedback Panel */}
      {showFeedbackPanel && (
        <div className="h-full ml-4 rounded-md overflow-hidden shadow-sm hidden md:block">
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
    </div>
  );
}
