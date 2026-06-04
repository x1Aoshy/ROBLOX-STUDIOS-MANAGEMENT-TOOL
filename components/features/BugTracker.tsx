import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { 
  Bug, Lightbulb, Search, Filter, AlertTriangle, Clock, 
  MessageSquare, ChevronDown, ChevronUp, Plus, Trash2, Send, 
  Paperclip, Video, FileText, CheckCircle, XCircle, ArrowLeft, Gamepad,
  ThumbsUp, ThumbsDown
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { parseComments, appendComment, getBugReactions, saveBugReaction } from '@/lib/comments';
import { 
  deleteBugReport as deleteBugReportDb, 
  deleteFilesFromStorage, 
  sendMessageDB 
} from '@/lib/db';

interface BugTrackerProps {
  currentUser: any;
  users: any[];
  bugReports: any[];
  setBugReports: React.Dispatch<React.SetStateAction<any[]>>;
  updateBugReport: (id: number, updates: any) => Promise<any>;
  createBugReport?: (reportObj: any) => Promise<any>;
  deleteBugReport?: (id: number) => Promise<any>;
  handleAttachReportFile?: (type: 'video' | 'file') => Promise<any>;
  onNavigateToTab?: (tab: string) => void;
}

const getAvatar = (name: string, usersList: any[]) => {
  const u = usersList.find((x: any) => x.username === name);
  return u?.avatar_url || null;
};



const getInitials = (name: string) => {
  if (!name) return '?';
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

export function BugTracker({
  currentUser,
  users,
  bugReports,
  setBugReports,
  updateBugReport,
  createBugReport,
  deleteBugReport,
  handleAttachReportFile,
  onNavigateToTab
}: BugTrackerProps) {
  const isTester = currentUser.role === 'Tester';
  const isAdmin = currentUser.role === 'Admin';
  const isDev = !isTester && !isAdmin;

  // Tracker Tabs
  const [activeSubTab, setActiveSubTab] = useState<'active' | 'report' | 'feedback'>('active');
  const [bugFilterScope, setBugFilterScope] = useState<'global' | 'my'>('global');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('Open');
  const [platformFilter, setPlatformFilter] = useState('All');

  // New report form states
  const [newReport, setNewReport] = useState({
    title: '',
    description: '',
    type: 'Bug' as 'Bug' | 'Feedback',
    files: [] as any[],
    severity: 'Moderate',
    platform: 'Desktop'
  });

  // Comments & expansions
  const [expandedBugId, setExpandedBugId] = useState<number | null>(null);
  const [bugCommentInput, setBugCommentInput] = useState('');
  
  // Denial modal states
  const [isDenyModalOpen, setIsDenyModalOpen] = useState(false);
  const [denyBugId, setDenyBugId] = useState<number | null>(null);
  const [denyFeedback, setDenyFeedback] = useState('');
  
  const [showFixedWarning, setShowFixedWarning] = useState(false);
  const [pendingFixedStatus, setPendingFixedStatus] = useState<string | null>(null);
  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);
  const [showReopenWarning, setShowReopenWarning] = useState(false);
  const [pendingReopenBugId, setPendingReopenBugId] = useState<number | null>(null);
  const [reopenCommentInput, setReopenCommentInput] = useState('');

  const getReporterName = (reporterId: string) => {
    const u = users.find(x => x.id === reporterId);
    return u ? u.username : 'Unknown Tester';
  };

  const getSeverityBadge = (sev: string) => {
    const s = sev || 'Moderate';
    return (
      <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border shrink-0 ${
        s === 'Critical' ? 'bg-[#a05a50]/15 text-[#a05a50] border-[#a05a50]/20' :
        s === 'High' ? 'bg-[#b8956a]/15 text-[#b8956a] border-[#b8956a]/20' :
        s === 'Low' ? 'bg-muted text-muted-foreground border-border' :
        'bg-[#7a8da0]/15 text-[#7a8da0] border-[#7a8da0]/20'
      }`}>
        {s} Severity
      </span>
    );
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Fixed':
      case 'Verified Fixed':
        return 'text-[#7a9e7e] bg-[#7a9e7e]/10 border-[#7a9e7e]/20';
      case 'In Progress':
        return 'text-[#7a8da0] bg-[#7a8da0]/10 border-[#7a8da0]/20';
      case 'Reopened':
        return 'text-[#a05a50] bg-[#a05a50]/10 border-[#a05a50]/20';
      case 'Not a Bug':
      case 'Rejected':
        return 'text-muted-foreground bg-card/50 border-border';
      default:
        return 'text-[#b8956a] bg-[#b8956a]/10 border-[#b8956a]/20';
    }
  };

  // 1. Bug Filtering logic
  let filteredBugs = bugReports.filter(b => {
    if (activeSubTab === 'feedback') {
      return b.type === 'Feedback';
    }
    return b.type === 'Bug' || !b.type;
  });

  // Apply scope (Global vs My reports for Testers)
  if (isTester && bugFilterScope === 'my') {
    filteredBugs = filteredBugs.filter(b => b.reporterId === currentUser.id);
  }

  // Filter queries
  filteredBugs = filteredBugs.filter(b => {
    const matchesSearch = b.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (b.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSeverity = severityFilter === 'All' || b.severity === severityFilter;
    const matchesPlatform = platformFilter === 'All' || b.platform === platformFilter;
    
    // Status logic
    let matchesStatus = true;
    if (activeSubTab !== 'feedback') {
      if (statusFilter === 'Open') {
        matchesStatus = ['New', 'In Progress', 'Reopened', 'Fixed Pending to test'].includes(b.status || 'New');
      } else if (statusFilter === 'Closed') {
        matchesStatus = ['Fixed', 'Verified Fixed', 'Not a Bug', 'Rejected'].includes(b.status);
      } else {
        matchesStatus = b.status === statusFilter;
      }
    } else {
      // Feedback statuses
      if (statusFilter === 'Open') {
        matchesStatus = b.status === 'New' || b.status === 'Open' || !b.status;
      } else if (statusFilter === 'Closed') {
        matchesStatus = b.status === 'Accepted' || b.status === 'Rejected' || b.status === 'Closed';
      }
    }

    return matchesSearch && matchesSeverity && matchesPlatform && matchesStatus;
  });

  // Sort by date created
  filteredBugs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // 2. Report Submissions
  const onAttachFile = async (type: 'video' | 'file') => {
    if (handleAttachReportFile) {
      toast.loading(`Attaching ${type}...`);
      const fileObj = await handleAttachReportFile(type);
      toast.dismiss();
      if (fileObj) {
        setNewReport(prev => ({
          ...prev,
          files: [...prev.files, fileObj]
        }));
      }
    } else {
      // Simulating attachments for standalone usage
      const input = document.createElement('input');
      input.type = 'file';
      input.onchange = (e: any) => {
        const file = e.target.files[0];
        if (file) {
          toast.success(`${file.name} attached successfully (legacy fallback)!`);
          setNewReport(prev => ({
            ...prev,
            files: [...prev.files, { name: file.name, type: file.type.includes('video') ? 'video' : 'file', url: '#' }]
          }));
        }
      };
      input.click();
    }
  };

  const submitReport = async () => {
    if (!newReport.title || !newReport.description) {
      return toast.warning("Title and description are required.");
    }
    const reportType = activeSubTab === 'feedback' ? 'Feedback' : 'Bug';
    
    if (createBugReport) {
      const payload = {
        title: newReport.title,
        description: newReport.description,
        type: reportType,
        status: 'New',
        reporterId: currentUser.id,
        severity: reportType === 'Bug' ? newReport.severity : null,
        platform: reportType === 'Bug' ? newReport.platform : null,
        files: newReport.files
      };

      await createBugReport(payload);
      setNewReport({
        title: '',
        description: '',
        type: 'Bug',
        files: [],
        severity: 'Moderate',
        platform: 'Desktop'
      });
      setActiveSubTab('active');
    }
  };

  // 3. Comments & Status Update Logic
  const submitStatusUpdate = async (bugId: number, nextStatus: string) => {
    const bug = bugReports.find(b => b.id === bugId);
    if ((nextStatus === 'Verified Fixed' || nextStatus === 'Fixed Pending to test') && bug) {
      const r = getBugReactions(bug.adminComment || '');
      if (r.yes.length < 3) {
        setPendingFixedBugId(bug.id);
        setPendingFixedStatus(nextStatus);
        setShowFixedWarning(true);
        return;
      }
    }
    toast.loading(`Updating Tester status to ${nextStatus}...`);
    try {
      const bug = bugReports.find(b => b.id === bugId);
      const existingComments = bug ? bug.adminComment || '' : '';
      
      let updatedComments = existingComments;
      if (bugCommentInput.trim()) {
        updatedComments = appendComment(existingComments, bugCommentInput.trim(), currentUser.username, currentUser.role);
      }

      // Append system log comment
      const logText = `${currentUser.username} updated status to ${nextStatus}`;
      updatedComments = appendComment(updatedComments, logText, 'System', 'Log');

      await updateBugReport(bugId, {
        status: nextStatus,
        adminComment: updatedComments,
        adminId: currentUser.id
      });

      // Optimistic state sync
      setBugReports(prev => prev.map(b => b.id === bugId ? {
        ...b,
        status: nextStatus,
        adminComment: updatedComments,
        adminId: currentUser.id
      } : b));

      setBugCommentInput('');
      setExpandedBugId(null);
      toast.dismiss();
      toast.success(`Tester status successfully set to ${nextStatus}.`);
    } catch (err) {
      toast.dismiss();
      toast.error("Failed to update report status.");
    }
  };

  return (
    <div className="space-y-6 select-none">
      
      {/* Descriptive UX Header */}
      <div className="bg-card border border-border p-5 rounded-xl">
        <h2 className="text-base font-extrabold tracking-tight text-foreground">
          {isTester 
            ? "Verify and report scripting bugs on the Roblox server" 
            : isAdmin 
              ? "Oversee bug logs, audit Tester comments, and approve fixes"
              : "Investigate assigned bug reports and submit corrections"}
        </h2>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {isTester 
            ? "Report incidents, attach screenshots or video evidence from Roblox Studio, and track issues until developers fix them."
            : isAdmin 
              ? "Manage the inventory of bug reports, verify manual corrections, and reject or approve completed patches."
              : "Review active bug reports, reproduce them in Roblox Studio, and mark them as solved once the patch is live."}
        </p>
      </div>
      
      {/* 1. Header Toolbar (Subtabs & Tester Filters) */}
      <div className="bg-card border border-border p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex bg-[#1c1917]/25 p-1 rounded border border-border/80 self-start shrink-0">
          <button 
            onClick={() => setActiveSubTab('active')} 
            className={`px-4 py-1.5 rounded text-xs font-semibold relative transition-colors ${activeSubTab === 'active' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}
          >
            Tester Bug Reports
            {bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'Fixed Pending to test'].includes(b.status)).length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#b8956a] text-black text-[9px] font-bold rounded-full flex items-center justify-center ring-1 ring-background">
                {bugReports.filter(b => b.type !== 'Feedback' && ['New', 'Reopened', 'Fixed Pending to test'].includes(b.status)).length}
              </span>
            )}
          </button>
          
          {isTester && (
            <button 
              onClick={() => setActiveSubTab('report')} 
              className={`px-4 py-1.5 rounded text-xs font-semibold transition-colors ${activeSubTab === 'report' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}
            >
              Submit Bug/Tester
            </button>
          )}

          <button 
            onClick={() => setActiveSubTab('feedback')} 
            className={`px-4 py-1.5 rounded text-xs font-semibold relative transition-colors ${activeSubTab === 'feedback' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}
          >
            Feature Feedback
            {bugReports.filter(b => b.type === 'Feedback' && (b.status === 'New' || !b.status)).length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#b8956a] text-black text-[9px] font-bold rounded-full flex items-center justify-center ring-1 ring-background">
                {bugReports.filter(b => b.type === 'Feedback' && (b.status === 'New' || !b.status)).length}
              </span>
            )}
          </button>
        </div>

        {/* Global vs My Scope for Tester Testers */}
        {isTester && activeSubTab !== 'report' && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground border-r border-border pr-4">
            <button 
              onClick={() => setBugFilterScope('global')}
              className={`px-2.5 py-1 rounded transition-colors ${bugFilterScope === 'global' ? 'bg-muted text-foreground font-semibold' : 'hover:text-foreground'}`}
            >
              All Workspace Bugs
            </button>
            <button 
              onClick={() => setBugFilterScope('my')}
              className={`px-2.5 py-1 rounded transition-colors ${bugFilterScope === 'my' ? 'bg-muted text-foreground font-semibold' : 'hover:text-foreground'}`}
            >
              My Reports
            </button>
          </div>
        )}

        {/* Filtering Controls */}
        {activeSubTab !== 'report' && (
          <div className="flex flex-wrap items-center gap-3 flex-1 justify-end min-w-0">
            <div className="relative flex-1 max-w-[180px] min-w-[100px]">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-3" />
              <Input 
                type="text" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Tester logs..." 
                className="bg-background border-border text-foreground h-9 pl-8 rounded text-xs placeholder:text-muted-foreground/60 w-full"
              />
            </div>

            <div className="w-28 shrink-0">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 text-xs bg-background border-border">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Open">Open Issues</SelectItem>
                  <SelectItem value="Closed">Closed / Fixed</SelectItem>
                  {activeSubTab !== 'feedback' ? (
                    <>
                      <SelectItem value="New">New</SelectItem>
                      <SelectItem value="In Progress">In Progress</SelectItem>
                      <SelectItem value="Fixed Pending to test">Tester Pending</SelectItem>
                      <SelectItem value="Verified Fixed">Verified Fixed</SelectItem>
                      <SelectItem value="Not a Bug">Not a Bug</SelectItem>
                    </>
                  ) : (
                    <>
                      <SelectItem value="New">Pending</SelectItem>
                      <SelectItem value="Accepted">Accepted</SelectItem>
                      <SelectItem value="Rejected">Rejected</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            {activeSubTab !== 'feedback' && (
              <>
                <div className="w-24 shrink-0">
                  <Select value={severityFilter} onValueChange={setSeverityFilter}>
                    <SelectTrigger className="h-9 text-xs bg-background border-border">
                      <SelectValue placeholder="Severity" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All">Severities</SelectItem>
                      <SelectItem value="Critical">Critical</SelectItem>
                      <SelectItem value="High">High</SelectItem>
                      <SelectItem value="Moderate">Moderate</SelectItem>
                      <SelectItem value="Low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="w-24 shrink-0">
                  <Select value={platformFilter} onValueChange={setPlatformFilter}>
                    <SelectTrigger className="h-9 text-xs bg-background border-border">
                      <SelectValue placeholder="Platform" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="All">Platforms</SelectItem>
                      <SelectItem value="Desktop">Desktop</SelectItem>
                      <SelectItem value="Mobile">Mobile</SelectItem>
                      <SelectItem value="Console">Console</SelectItem>
                      <SelectItem value="VR">VR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* 2. New Bug Report Submission UI (Step Form) */}
      {activeSubTab === 'report' && isTester && (
        <div className="bg-card border border-border p-6 rounded-md space-y-4 max-w-xl">
          <h3 className="font-bold text-sm text-foreground flex items-center gap-2 border-b border-border pb-3">
            <Bug className="w-4 h-4 text-[#b8956a]" />
            <span>Submit Tester Bug Report</span>
          </h3>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bug-title" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Bug / Feature Title</Label>
              <Input 
                id="bug-title"
                type="text" 
                value={newReport.title}
                onChange={(e) => setNewReport({ ...newReport, title: e.target.value })}
                className="bg-background border-border text-foreground text-xs h-9 rounded"
                placeholder="E.g., LocalScript memory leak in weapon loading mechanism"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bug-desc" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Steps to Reproduce & Expected Behavior</Label>
              <textarea 
                id="bug-desc"
                value={newReport.description}
                onChange={(e) => setNewReport({ ...newReport, description: e.target.value })}
                className="bg-background border border-border text-foreground text-xs p-3 h-28 w-full rounded focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground/60 resize-none"
                placeholder="1. Walk into shop zone&#10;2. Spam purchase button&#10;3. UI freezes and local currency decreases below zero..."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Severity Level</Label>
                <Select 
                  value={newReport.severity} 
                  onValueChange={(val) => setNewReport({ ...newReport, severity: val })}
                >
                  <SelectTrigger className="h-9 text-xs bg-background border-border">
                    <SelectValue placeholder="Severity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Critical">Critical (Game Crash / Exploit)</SelectItem>
                    <SelectItem value="High">High (Core Feature Blocked)</SelectItem>
                    <SelectItem value="Moderate">Moderate (Glitch with workaround)</SelectItem>
                    <SelectItem value="Low">Low (Visual / Minor Polish)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Platform Platform</Label>
                <Select 
                  value={newReport.platform} 
                  onValueChange={(val) => setNewReport({ ...newReport, platform: val })}
                >
                  <SelectTrigger className="h-9 text-xs bg-background border-border">
                    <SelectValue placeholder="Platform" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Desktop">Desktop Client</SelectItem>
                    <SelectItem value="Mobile">Mobile App</SelectItem>
                    <SelectItem value="Console">Console Play</SelectItem>
                    <SelectItem value="VR">VR headset</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Proof attachments */}
            <div className="space-y-2">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide block">Screenshots / Media Proof</span>
              
              <div className="flex gap-2">
                <Button 
                  onClick={() => onAttachFile('video')}
                  variant="outline"
                  className="border-border/80 text-foreground hover:bg-muted/70 active:scale-95 transition-all duration-200 h-9 text-xs font-semibold rounded flex items-center gap-1.5"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Attach Video/Image</span>
                </Button>
              </div>

              {newReport.files.length > 0 && (
                <div className="grid grid-cols-2 gap-2 pt-1 select-none">
                  {newReport.files.map((file, idx) => (
                    <div key={idx} className="bg-background border border-border p-2 rounded text-[11px] truncate flex items-center gap-1.5">
                      {file.type === 'video' ? <Video className="w-3.5 h-3.5 text-[#b8956a] shrink-0" /> : <FileText className="w-3.5 h-3.5 text-[#7a8da0] shrink-0" />}
                      <span className="truncate">{file.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/80">
            <Button 
              onClick={() => setActiveSubTab('active')} 
              variant="outline"
              className="border-border/80 text-foreground hover:bg-muted/70 active:scale-95 transition-all duration-200"
            >
              Cancel
            </Button>
            <Button 
              onClick={submitReport} 
              className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-9 px-5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)]"
            >
              File Bug Report
            </Button>
          </div>
        </div>
      )}

      {/* 3. Reports List (Tester Bug reports or Feedback list) */}
      {activeSubTab !== 'report' && (
        <div className="space-y-3">
          {filteredBugs.length === 0 ? (
            <motion.div 
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-card border border-border p-12 rounded-md flex flex-col items-center justify-center text-center select-none shadow-sm"
            >
              <div className="relative mb-4 flex items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center shadow-sm relative z-10">
                  <Gamepad className="w-6 h-6 text-[#7a9e7e] stroke-[1.2]" />
                </div>
              </div>
              <h4 className="text-xs font-bold text-foreground">No bug logs match these filters</h4>
              <p className="text-[10px] text-muted-foreground max-w-[280px] mt-1.5 leading-relaxed">
                Excellent! The workspace registry is currently clean, verified, and fully operational.
              </p>
              
              {/* Active Empty State Triggers */}
              <div className="mt-4">
                {isTester ? (
                  <Button 
                    onClick={() => setActiveSubTab('report')}
                    className="bg-[#b8956a] hover:bg-[#b8956a]/85 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-black h-9 px-4 text-xs font-bold rounded-md shadow-sm flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Report your First Bug</span>
                  </Button>
                ) : (
                  onNavigateToTab && (
                    <Button 
                      onClick={() => onNavigateToTab('chat')}
                      className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-9 px-5 text-xs font-bold rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)] flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Go to Team Chat</span>
                    </Button>
                  )
                )}
              </div>
            </motion.div>
          ) : (
            filteredBugs.map(bug => {
              const parsedComments = parseComments(bug.adminComment || '');
              const statusColor = getStatusColor(bug.status || 'New');
              const isBugActive = ['New', 'In Progress', 'Reopened', 'Fixed Pending to test'].includes(bug.status || 'New');

              return (
                <div key={bug.id} className="bg-card border border-border rounded-xl overflow-hidden hover:shadow-lg hover:-translate-y-0.5 hover:border-border/80 transition-all duration-200">
                  
                  {/* Row content */}
                  <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${statusColor}`}>
                          {bug.status || 'New'}
                        </span>
                        {bug.type === 'Feedback' ? (
                          <span className="text-[9px] bg-[#7a8da0]/15 text-[#7a8da0] border border-[#7a8da0]/20 font-bold uppercase tracking-wider px-2 py-0.5 rounded flex items-center gap-0.5">
                            <Lightbulb className="w-2.5 h-2.5" />
                            <span>Feedback</span>
                          </span>
                        ) : (
                          <>
                            {getSeverityBadge(bug.severity)}
                            <span className="text-[9px] bg-muted border border-border text-muted-foreground font-semibold px-2 py-0.5 rounded">
                              {bug.platform || 'Desktop'}
                            </span>
                          </>
                        )}
                        <h4 className="font-bold text-xs text-foreground truncate">{bug.title}</h4>
                      </div>

                      <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed max-w-2xl">{bug.description}</p>
                      
                      <div className="flex flex-wrap items-center gap-4 text-[10px] text-muted-foreground">
                        <span>Reported by: <strong className="text-foreground/80 font-semibold">{getReporterName(bug.reporterId)}</strong></span>
                        <span>•</span>
                        <span>Date Filed: <strong className="text-foreground/80 font-semibold">{new Date(bug.createdAt).toLocaleDateString()}</strong></span>
                      </div>
                    </div>

                    {/* Expand Details trigger */}
                    <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
                      {isAdmin && deleteBugReport && (
                        <Button 
                          onClick={() => { if(confirm("Permanently delete this Tester log?")) deleteBugReport(bug.id); }}
                          variant="ghost" 
                          className="h-8 w-8 p-0 text-muted-foreground/70 hover:text-[#a05a50] hover:bg-[#a05a50]/10 active:scale-90 transition-all duration-200 rounded-md"
                          title="Delete report log"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                      
                      <Button
                        onClick={() => setExpandedBugId(expandedBugId === bug.id ? null : bug.id)}
                        className="bg-muted/80 text-foreground border border-border hover:bg-card active:scale-97 transition-all duration-200 h-8 px-3.5 text-xs font-semibold rounded-md flex items-center gap-1.5"
                      >
                        <span>View Tester Log</span>
                        {expandedBugId === bug.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  </div>

                  {/* Expanded Comments & Tester Actions */}
                  <AnimatePresence>
                    {expandedBugId === bug.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-t border-border bg-[#1c1917]/10"
                      >
                        <div className="p-5 space-y-5">
                          
                          {/* Attached files */}
                          {bug.files && bug.files.length > 0 && (
                            <div className="space-y-1.5">
                              <h5 className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Tester Evidences & Media</h5>
                              <div className="flex flex-wrap gap-2">
                                {bug.files.map((file: any, index: number) => (
                                  <button
                                    key={index}
                                    onClick={() => file.url && window.open(file.url, '_blank')}
                                    className="bg-card border border-border px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-2 hover:border-[#b8956a] transition-all truncate max-w-[200px]"
                                  >
                                    {file.type === 'video' ? <Video className="w-3.5 h-3.5 text-[#b8956a] shrink-0" /> : <FileText className="w-3.5 h-3.5 text-[#7a8da0] shrink-0" />}
                                    <span className="truncate">{file.name}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Bug/Fix Verification Reactions */}
                          {bug.status !== 'Verified Fixed' && bug.status !== 'Not a Bug' && (() => {
                            const reactions = getBugReactions(bug.adminComment);
                            const userVotedYes = reactions.yes.includes(currentUser.username);
                            const userVotedDeny = reactions.deny.includes(currentUser.username);
                            
                            const isFixedState = ['Fixed Pending to test', 'Fixed'].includes(bug.status || 'New');
                            
                            const title = isFixedState 
                              ? "Fix Verification (Confirm Developer Fix)" 
                              : "Bug Verification (Confirm Bug Presence)";
                              
                            const description = isFixedState
                              ? "Verify if the bug is resolved. 3 positive votes will automatically close and archive the bug; 3 negative votes will return it to Dev."
                              : "Confirm if this bug is reproducible in-game. Green indicates it is reproducible; Red indicates it is not reproducible / invalid.";
                              
                            const yesLabel = isFixedState ? "Confirm Fix" : "Confirm Bugged";
                            const denyLabel = isFixedState ? "Deny Fix" : "Not Reproducible";
                            
                            return (
                              <div className="w-full pt-3 pb-2 border-t border-border/40 space-y-2">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-[10px] font-bold uppercase text-[#b8956a] tracking-wide">{title}</h4>
                                  <span className="text-[9px] text-muted-foreground font-semibold">
                                    Votes: {reactions.yes.length} Y / {reactions.deny.length} N
                                  </span>
                                </div>
                                <p className="text-[10px] text-muted-foreground leading-relaxed">{description}</p>
                                
                                <div className="flex gap-3 w-full">
                                  <div className="flex-1">
                                    <button 
                                      type="button"
                                      disabled={!isTester}
                                      onClick={async () => {
                                        if (!isTester) return;
                                        const updated = saveBugReaction(bug.adminComment, currentUser.username, 'yes');
                                        const parsedReactions = getBugReactions(updated);
                                        
                                        if (isFixedState && parsedReactions.yes.length >= 3) {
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
                                          const actualDelete = deleteBugReport || deleteBugReportDb;
                                          await actualDelete(bug.id);
                                          setBugReports(prev => prev.filter(b => b.id !== bug.id));
                                          toast.dismiss();
                                          toast.success("Bug permanently solved and removed from system!");
                                        } else {
                                          await updateBugReport(bug.id, { adminComment: updated });
                                          setBugReports(prev => prev.map(b => b.id === bug.id ? { ...b, adminComment: updated } : b));
                                          toast.success("Reaction updated!");
                                        }
                                      }}
                                      className={`w-full flex items-center justify-center gap-2 h-9 text-xs font-bold rounded border transition-all select-none ${
                                        userVotedYes 
                                          ? 'bg-[#7a9e7e]/15 text-[#7a9e7e] border-[#7a9e7e]/30' 
                                          : 'bg-background border-border hover:bg-[#3a3530]/20 hover:text-foreground'
                                      } ${!isTester ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer active:scale-95'}`}
                                    >
                                      <ThumbsUp className="w-3.5 h-3.5" />
                                      {yesLabel} ({reactions.yes.length})
                                    </button>
                                  </div>
                                  
                                  <div className="flex-1">
                                    <button 
                                      type="button"
                                      disabled={!isTester}
                                      onClick={() => {
                                        if (!isTester) return;
                                        setDenyBugId(bug.id);
                                        setIsDenyModalOpen(true);
                                        setDenyFeedback('');
                                      }}
                                      className={`w-full flex items-center justify-center gap-2 h-9 text-xs font-bold rounded border transition-all select-none ${
                                        userVotedDeny 
                                          ? 'bg-[#a05a50]/15 text-[#a05a50] border-[#a05a50]/30' 
                                          : 'bg-background border-border hover:bg-[#3a3530]/20 hover:text-foreground'
                                      } ${!isTester ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer active:scale-95'}`}
                                    >
                                      <ThumbsDown className="w-3.5 h-3.5" />
                                      {denyLabel} ({reactions.deny.length})
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Comments log */}
                          <div className="space-y-2">
                            <h5 className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Activity Logs & Tester Discussion</h5>
                            
                            <div className="bg-card border border-border p-4 rounded-md space-y-3 max-h-60 overflow-y-auto">
                              {parsedComments.length === 0 ? (
                                <p className="text-xs text-muted-foreground italic select-none">No activity logs recorded yet. Start the discussion below.</p>
                              ) : (
                                (() => {
                                  // Filter and Group Logic
                                  const filtered = parsedComments.filter((c: any) => {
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
                                        const c = item.items[0];
                                        return (
                                          <div key={`g-${gIndex}`} className="p-2.5 rounded border leading-relaxed text-xs bg-muted/40 border-border/30 text-muted-foreground italic text-[11px]">
                                            <div className="flex items-center justify-between gap-2 mb-1 text-[10px] font-bold">
                                              <span className="text-foreground/80">{c.author || c.user} <span className="text-muted-foreground font-normal">({c.role})</span></span>
                                              <span className="text-muted-foreground font-normal text-[9px]">{c.timestamp || c.date}</span>
                                            </div>
                                            <p className="select-text">{c.text}</p>
                                          </div>
                                        );
                                      }
                                      
                                      return (
                                        <div key={`g-${gIndex}`} className="py-1">
                                          <details className="group">
                                            <summary className="flex items-center gap-2 cursor-pointer list-none select-none">
                                              <div className="flex-1 h-px bg-border/40 group-open:bg-border/60 transition-colors" />
                                              <span className="text-[10px] text-muted-foreground bg-muted/30 hover:bg-muted/50 px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1.5 font-medium transition-colors border border-border/30">
                                                <ArrowLeft className="w-3 h-3 rotate-180 text-muted-foreground/60" />
                                                <span>{item.items.length} status updates</span>
                                                <ChevronDown className="w-3 h-3 text-muted-foreground/60 group-open:rotate-180 transition-transform" />
                                              </span>
                                              <div className="flex-1 h-px bg-border/40 group-open:bg-border/60 transition-colors" />
                                            </summary>
                                            <div className="mt-2 space-y-1.5 pl-4 border-l-2 border-border/40 ml-[4px]">
                                              {item.items.map((c: any, i: number) => (
                                                <div key={i} className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                                                  <ArrowLeft className="w-2.5 h-2.5 rotate-180 text-muted-foreground/40" />
                                                  <span>{c.text}</span>
                                                  <span className="text-muted-foreground/45 font-normal ml-auto">{c.timestamp || c.date}</span>
                                                </div>
                                              ))}
                                            </div>
                                          </details>
                                        </div>
                                      );
                                    }
                                    
                                    const c = item;
                                    const isSystem = c.role === 'System' || c.role === 'Log';
                                    return (
                                      <div key={`c-${gIndex}`} className={`p-3 rounded-lg border leading-relaxed text-xs flex gap-3 items-start ${
                                        isSystem ? 'bg-muted/40 border-border/30 text-muted-foreground italic text-[11px]' : 'bg-background/90 border-border text-foreground'
                                      }`}>
                                        {!isSystem && (
                                          <div className="shrink-0 mt-0.5">
                                            {getAvatar(c.author || c.user, users) ? (
                                              <img src={getAvatar(c.author || c.user, users)} alt={c.author || c.user} className="w-7 h-7 rounded-full object-cover border border-border/40" />
                                            ) : (
                                              <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground border border-border/40">
                                                {getInitials(c.author || c.user)}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center justify-between gap-2 mb-1.5 text-[10px] font-bold">
                                            <span className="text-foreground/80 truncate">{c.author || c.user} <span className="text-muted-foreground font-normal">({c.role})</span></span>
                                            <span className="text-muted-foreground font-normal text-[9px] shrink-0">{c.timestamp || c.date}</span>
                                          </div>
                                          <p className="select-text whitespace-pre-wrap">{c.text}</p>
                                        </div>
                                      </div>
                                    );
                                  });
                                })()
                              )}
                            </div>
                          </div>

                          {/* Dynamic Tester state transitions based on roles */}
                          <div className="space-y-3 pt-2">
                            <Label htmlFor="tester-note" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Append Tester Log Notes</Label>
                            <Input 
                              id="tester-note"
                              type="text"
                              value={bugCommentInput}
                              onChange={(e) => setBugCommentInput(e.target.value)}
                              placeholder="Write steps taken, patch references, or bug questions..."
                              className="bg-background border-border text-xs h-9 rounded"
                            />

                            <div className="flex flex-wrap gap-2 justify-end pt-1">
                              
                              {/* 1. DEVELOPER Tester ACTIONS */}
                              {isDev && isBugActive && (
                                <>
                                  {bug.status !== 'In Progress' && (
                                    <Button
                                      onClick={() => submitStatusUpdate(bug.id, 'In Progress')}
                                      className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)]"
                                    >
                                      Accept & Fix
                                    </Button>
                                  )}
                                  <Button
                                    onClick={() => submitStatusUpdate(bug.id, 'Fixed Pending to test')}
                                    className="bg-[#7a9e7e] hover:bg-[#7a9e7e]/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-zinc-950 h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(122,158,126,0.2)]"
                                  >
                                    Mark Fixed (Pending Tester)
                                  </Button>
                                </>
                              )}

                              {/* 2. Tester TESTER ACTIONS */}
                              {isTester && (
                                <>
                                  {bug.status === 'Fixed Pending to test' && (
                                    <>
                                      <Button
                                        onClick={() => submitStatusUpdate(bug.id, 'Reopened')}
                                        className="bg-card hover:bg-[#a05a50]/15 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-[#a05a50] border border-[#a05a50]/20 h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full"
                                      >
                                        Fail Test (Reopen)
                                      </Button>
                                      <Button
                                        onClick={() => submitStatusUpdate(bug.id, 'Verified Fixed')}
                                        className="bg-[#7a9e7e] hover:bg-[#7a9e7e]/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-zinc-950 h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(122,158,126,0.2)]"
                                      >
                                        Pass Test (Close Bug)
                                      </Button>
                                    </>
                                  )}

                                </>
                              )}

                              {/* 3. ADMIN REVIEW Tester ACTIONS */}
                              {isAdmin && (
                                <>
                                  {bug.status !== 'Fixed Pending to test' && bug.status !== 'Verified Fixed' && bug.status !== 'Fixed' && (
                                    <Button
                                      onClick={() => submitStatusUpdate(bug.id, 'Fixed Pending to test')}
                                      className="bg-[#b8956a] hover:bg-[#b8956a]/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-zinc-950 font-extrabold tracking-tight h-8 px-4.5 text-xs rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)]"
                                    >
                                      Send to Review to Tester
                                    </Button>
                                  )}
                                  {bug.status !== 'Verified Fixed' && bug.status !== 'Fixed' && (
                                    <Button
                                      onClick={() => submitStatusUpdate(bug.id, 'Verified Fixed')}
                                      className="bg-[#7a9e7e] hover:bg-[#7a9e7e]/85 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-black font-extrabold tracking-tight h-8 px-4.5 text-xs rounded-full shadow-[0_4px_14px_0_rgba(122,158,126,0.2)]"
                                    >
                                      Approve & Close
                                    </Button>
                                  )}
                                  <Button
                                    onClick={() => submitStatusUpdate(bug.id, 'Not a Bug')}
                                    variant="outline"
                                    className="border-border/80 text-foreground hover:bg-muted/70 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-8 px-4 text-xs font-semibold rounded-full"
                                  >
                                    Invalid (Not a Bug)
                                  </Button>
                                </>
                              )}

                              {/* 4. REOPEN ACTION */}
                              {bug.status === 'Verified Fixed' && (
                                <Button
                                  onClick={() => {
                                    setPendingReopenBugId(bug.id);
                                    setShowReopenWarning(true);
                                  }}
                                  variant="outline"
                                  className="h-8 px-3.5 text-xs font-semibold rounded-lg border-yellow-500/30 text-yellow-500 hover:bg-yellow-500/10 transition-colors mr-1"
                                >
                                  Reopen (Verification Failed)
                                </Button>
                              )}

                              {/* Universal log append */}
                              <Button
                                onClick={() => submitStatusUpdate(bug.id, bug.status || 'New')}
                                className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)] flex items-center gap-1.5"
                              >
                                <Send className="w-3.5 h-3.5 shrink-0" />
                                <span>Save Comment</span>
                              </Button>
                            </div>
                          </div>

                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Deny Tester Fix Modal Overlay */}
      <AnimatePresence>
        {isDenyModalOpen && denyBugId !== null && (
          <div className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card border border-border rounded-xl max-w-md w-full overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.3)]"
            >
              <div className="p-5 border-b border-border bg-[#1c1917]/10 flex items-center justify-between">
                <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <ThumbsDown className="w-4 h-4 text-[#a05a50]" />
                  <span>Deny Tester Verification Fix</span>
                </h3>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Provide detailed instructions or feedback describing why this fix is denied. 3 negative verification votes will automatically <strong className="text-[#a05a50]">reopen</strong> this bug report.
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="deny-feedback" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Denial Feedback</Label>
                  <textarea
                    id="deny-feedback"
                    value={denyFeedback}
                    onChange={(e) => setDenyFeedback(e.target.value)}
                    className="bg-background border border-border text-foreground text-xs p-3 h-24 w-full rounded focus:outline-none focus:ring-1 focus:ring-[#a05a50] placeholder:text-muted-foreground/60 resize-none"
                    placeholder="Describe reproduction steps of the remaining issue..."
                  />
                </div>
              </div>

              <div className="p-4 border-t border-border flex items-center justify-end gap-2 bg-[#1c1917]/5">
                <Button
                  onClick={() => {
                    setIsDenyModalOpen(false);
                    setDenyBugId(null);
                    setDenyFeedback('');
                  }}
                  variant="outline"
                  className="border-border/80 text-foreground h-9 px-4 text-xs font-semibold rounded hover:bg-muted"
                >
                  Cancel
                </Button>
                <Button
                  onClick={async () => {
                    if (!denyFeedback.trim()) {
                      toast.warning("Please provide a reason for denying the fix.");
                      return;
                    }
                    const bug = bugReports.find(b => b.id === denyBugId);
                    if (!bug) return;

                    const reactions = getBugReactions(bug.adminComment || '');
                    const userVotedDeny = reactions.deny.includes(currentUser.username);
                    const currentDenyCount = reactions.deny.length;

                    const isFixedState = ['Fixed Pending to test', 'Fixed'].includes(bug.status || '');
                    const isReopening = isFixedState && !userVotedDeny && (currentDenyCount + 1 >= 3);

                    let updated = saveBugReaction(bug.adminComment, currentUser.username, 'deny');
                    updated = appendComment(updated, `Verification Denied Feedback: ${denyFeedback}`, currentUser.username, currentUser.role);

                    if (isReopening) {
                      updated = appendComment(updated, `Bug automatically reopened due to 3 negative verification votes.`, 'System', 'Log');
                      await updateBugReport(denyBugId, { 
                        status: 'Reopened', 
                        adminComment: updated,
                        adminId: currentUser.id
                      });
                      setBugReports(prev => prev.map(b => b.id === denyBugId ? { 
                        ...b, 
                        status: 'Reopened', 
                        adminComment: updated,
                        adminId: currentUser.id
                      } : b));
                      
                      if (bug.adminId) {
                        const msgObj = {
                          senderId: currentUser.id,
                          senderName: currentUser.username,
                          senderRole: currentUser.role,
                          text: `System Alert: Bug report "${bug.title}" has been automatically Reopened due to 3 negative verification votes. Feedback from ${currentUser.username}: ${denyFeedback}`,
                          receiverId: bug.adminId,
                          imageUrl: null
                        };
                        await sendMessageDB(msgObj);
                      }
                      
                      toast.error("Bug reopened and developers notified!");
                    } else {
                      await updateBugReport(denyBugId, { adminComment: updated });
                      setBugReports(prev => prev.map(b => b.id === denyBugId ? { ...b, adminComment: updated } : b));
                      toast.success("Reaction updated!");
                    }

                    setIsDenyModalOpen(false);
                    setDenyBugId(null);
                    setDenyFeedback('');
                    setExpandedBugId(null);
                  }}
                  className="bg-[#a05a50]/15 text-[#a05a50] border border-[#a05a50]/20 hover:bg-[#a05a50]/25 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-9 px-4.5 text-xs font-extrabold tracking-tight rounded-md shadow"
                >
                  {denyBugId !== null && ['Fixed Pending to test', 'Fixed'].includes(bugReports.find(b => b.id === denyBugId)?.status || '')
                    ? "Deny Fix & Vote Reopen"
                    : "Submit Negative Reaction"}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Fixed Warning Modal */}
      {showFixedWarning && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full overflow-hidden scale-in-95">
            <div className="px-5 py-4 border-b border-border flex items-center gap-3 bg-red-500/10">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              <h3 className="text-sm font-bold text-foreground">Missing Tester Confirmations</h3>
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
                    // Bypass the check by passing a flag or just doing the raw update.
                    // To bypass in our wrapped submitStatusUpdate, we can just do the raw call here:
                    const performUpdate = async () => {
                      const b = bugReports.find(x => x.id === pendingFixedBugId);
                      if (!b) return;
                      const existingComments = b.adminComment || '';
                      let updatedComments = existingComments;
                      if (bugCommentInput.trim()) {
                        updatedComments = appendComment(existingComments, bugCommentInput.trim(), currentUser.username, currentUser.role);
                      }
                      updatedComments = appendComment(updatedComments, `${currentUser.username} updated status to ${pendingFixedStatus}`, 'System', 'Log');
                      await updateBugReport(pendingFixedBugId, {
                        status: pendingFixedStatus,
                        adminComment: updatedComments,
                        adminId: currentUser.id
                      });
                      setBugReports(prev => prev.map(x => x.id === pendingFixedBugId ? { ...x, status: pendingFixedStatus, adminComment: updatedComments, adminId: currentUser.id } : x));
                      setBugCommentInput('');
                      setExpandedBugId(null);
                      toast.success(`Tester status successfully set to ${pendingFixedStatus}.`);
                    };
                    performUpdate();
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
          </div>
        </div>
      )}
      {/* Reopen Modal */}
      {showReopenWarning && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full overflow-hidden scale-in-95">
            <div className="px-5 py-4 border-b border-border flex items-center gap-3 bg-yellow-500/10">
              <AlertTriangle className="w-5 h-5 text-yellow-500" />
              <h3 className="text-sm font-bold text-foreground">Reopen Bug Report</h3>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                You are about to reopen this issue. Please provide a reason so the team knows why it's not actually fixed.
              </p>
              <textarea
                className="w-full h-24 bg-background border border-border rounded-lg p-3 text-xs text-foreground resize-none focus:outline-none focus:border-yellow-500/50"
                placeholder="Reason for reopening..."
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
                    const b = bugReports.find((x: any) => x.id === pendingReopenBugId);
                    if (!b) return;
                    let updatedComments = b.adminComment || '';
                    updatedComments = appendComment(updatedComments, reopenCommentInput.trim(), currentUser.username, currentUser.role);
                    updatedComments = appendComment(updatedComments, `${currentUser.username} updated status to Reopened`, 'System', 'Log');
                    await updateBugReport(pendingReopenBugId, {
                      status: 'Reopened',
                      adminComment: updatedComments,
                      adminId: currentUser.id
                    });
                    setBugReports((prev: any[]) => prev.map(x => x.id === pendingReopenBugId ? { ...x, status: 'Reopened', adminComment: updatedComments, adminId: currentUser.id } : x));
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
          </div>
        </div>
      )}
    </div>
  );
}
