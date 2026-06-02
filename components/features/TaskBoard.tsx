import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { 
  Plus, ClipboardCheck, Video, FileText, Download, UploadCloud, Search, 
  Filter, Play, AlertTriangle, AlertCircle, CheckCircle, ListTodo, History, 
  HelpCircle, User, MessageCircle, RefreshCw, Inbox
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';

interface TaskBoardProps {
  currentUser: any;
  users: any[];
  tasks: any[];
  setTasks: React.Dispatch<React.SetStateAction<any[]>>;
  updateSingleTask: (id: number, updates: any) => Promise<any>;
  handleCreateTask?: (taskObj: any) => Promise<any>;
  handleApprove?: (taskId: number) => Promise<any>;
  handleReject?: (taskId: number, feedbackMsg: string) => Promise<any>;
  handlePingDev?: (taskId: number, pingMsg: string) => void;
  handleUploadProgress?: (taskId: number, currentDevFiles: any[]) => void;
  onNavigateToTab?: (tab: string) => void;
}

export function TaskBoard({
  currentUser,
  users,
  tasks,
  setTasks,
  updateSingleTask,
  handleCreateTask,
  handleApprove,
  handleReject,
  handlePingDev,
  handleUploadProgress,
  onNavigateToTab
}: TaskBoardProps) {
  const isAdmin = currentUser.role === 'Admin';
  
  // Tab states
  const [taskSubTab, setTaskSubTab] = useState<any>(isAdmin ? 'assign' : 'active');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [devFilter, setDevFilter] = useState('All');
  
  // Admin creations states
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskForm, setNewTaskForm] = useState({
    title: '',
    description: '',
    devId: 'none',
    priority: 'Medium',
    dueDate: '',
    adminFiles: [] as any[]
  });
  
  // Rejections feedback state
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [expandedActiveTaskId, setExpandedActiveTaskId] = useState<number | null>(null);
  const [feedbackInput, setFeedbackInput] = useState('');
  const [pingInput, setPingInput] = useState('Please upload any progress so far (video or .rbxm).');
  
  // Revision modal states
  const [isRevisionModalOpen, setIsRevisionModalOpen] = useState(false);
  const [revisionModalTaskId, setRevisionModalTaskId] = useState<number | null>(null);
  const [revisionFeedback, setRevisionFeedback] = useState('');

  const getDevName = (devId: string) => {
    const dev = users.find(u => u.id === devId);
    return dev ? dev.username : 'Unknown Dev';
  };

  const handleDownload = (fileName: string, url?: string) => {
    if (url) window.open(url, '_blank');
    else toast.success(`Simulating download of ${fileName}...`);
  };

  // 1. Task Filtering Logic
  let filteredTasks = [...tasks];

  if (isAdmin) {
    if (taskSubTab === 'assign') {
      filteredTasks = filteredTasks.filter(t => t.status !== 'Completed' && t.status !== 'In Review');
    } else if (taskSubTab === 'review') {
      filteredTasks = filteredTasks.filter(t => t.status === 'In Review');
    } else if (taskSubTab === 'history') {
      filteredTasks = filteredTasks.filter(t => t.status === 'Completed');
    }
  } else {
    // Developers only see their own tasks
    filteredTasks = filteredTasks.filter(t => t.devId === currentUser.id);
    if (taskSubTab === 'active') {
      filteredTasks = filteredTasks.filter(t => ['Todo', 'In Progress', 'Needs Revision'].includes(t.status));
    } else if (taskSubTab === 'review') {
      filteredTasks = filteredTasks.filter(t => t.status === 'In Review');
    } else if (taskSubTab === 'completed') {
      filteredTasks = filteredTasks.filter(t => t.status === 'Completed');
    }
  }

  // Apply queries & dropdown filters
  filteredTasks = filteredTasks.filter(t => {
    const matchesSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          getDevName(t.devId).toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPriority = priorityFilter === 'All' || t.priority === priorityFilter;
    const matchesDev = devFilter === 'All' || t.devId === devFilter;
    return matchesSearch && matchesPriority && matchesDev;
  });

  // Priority sorting
  const priorityWeight: any = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
  filteredTasks.sort((a, b) => priorityWeight[b.priority || 'Medium'] - priorityWeight[a.priority || 'Medium']);

  const renderPriorityBadge = (priority: string) => {
    const p = priority || 'Medium';
    return (
      <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
        p === 'Critical' ? 'bg-[#a05a50]/15 text-[#a05a50] border-[#a05a50]/20' :
        p === 'High' ? 'bg-[#b8956a]/15 text-[#b8956a] border-[#b8956a]/20' :
        p === 'Low' ? 'bg-muted text-muted-foreground border-border' :
        'bg-[#7a8da0]/15 text-[#7a8da0] border-[#7a8da0]/20'
      }`}>
        {p}
      </span>
    );
  };

  const submitNewTask = async () => {
    if (!newTaskForm.title || newTaskForm.devId === 'none' || !newTaskForm.dueDate) {
      return toast.warning("Title, Developer select, and Due Date are required.");
    }
    if (handleCreateTask) {
      await handleCreateTask(newTaskForm);
      setIsAddingTask(false);
      setNewTaskForm({
        title: '',
        description: '',
        devId: 'none',
        priority: 'Medium',
        dueDate: '',
        adminFiles: []
      });
    }
  };

  return (
    <div className="space-y-6 select-none">
      
      {/* Descriptive UX Header */}
      <div className="bg-card/90 backdrop-blur-md border border-border/60 p-5 rounded-xl shadow-[0_4px_14px_0_rgba(184,149,106,0.08)]">
        <h2 className="text-base font-extrabold tracking-tight text-foreground">
          {!isAdmin 
            ? "Collaborate on your assigned tasks and submit evidence" 
            : "Oversee progress, assign tasks, and evaluate quality control"}
        </h2>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {!isAdmin 
            ? "Use this dynamic board to start your assigned tasks, upload Roblox Studio files (.rbxm), and submit them for quality control."
            : "Create tasks for developers, send real-time progress update pings, and approve or reject QA evidence."}
        </p>
      </div>
      
      {/* 1. Header Toolbar (Sub-Tabs & Filtering Controls) */}
      <div className="bg-card/90 backdrop-blur-md border border-border/60 p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex bg-[#1c1917]/25 p-1 rounded-lg border border-border/80 self-start shrink-0">
          {isAdmin ? (
            <>
              <button onClick={() => setTaskSubTab('assign')} className={`px-4 py-1.5 rounded text-xs font-semibold transition-colors ${taskSubTab === 'assign' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>Assign Board</button>
              <button onClick={() => setTaskSubTab('review')} className={`px-4 py-1.5 rounded text-xs font-semibold relative transition-colors ${taskSubTab === 'review' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>
                In Review
                {tasks.filter(t => t.status === 'In Review').length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#b8956a] text-black text-[9px] font-bold rounded-full flex items-center justify-center ring-1 ring-background">
                    {tasks.filter(t => t.status === 'In Review').length}
                  </span>
                )}
              </button>
              <button onClick={() => setTaskSubTab('history')} className={`px-4 py-1.5 rounded text-xs font-semibold transition-colors ${taskSubTab === 'history' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>Task History</button>
            </>
          ) : (
            <>
              <button onClick={() => setTaskSubTab('active')} className={`px-4 py-1.5 rounded text-xs font-semibold relative transition-colors ${taskSubTab === 'active' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>
                Active Tasks
                {tasks.filter(t => t.devId === currentUser.id && ['Todo', 'In Progress', 'Needs Revision'].includes(t.status)).length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#b8956a] text-black text-[9px] font-bold rounded-full flex items-center justify-center ring-1 ring-background">
                    {tasks.filter(t => t.devId === currentUser.id && ['Todo', 'In Progress', 'Needs Revision'].includes(t.status)).length}
                  </span>
                )}
              </button>
              <button onClick={() => setTaskSubTab('review')} className={`px-4 py-1.5 rounded text-xs font-semibold transition-colors ${taskSubTab === 'review' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>Submitted QA</button>
              <button onClick={() => setTaskSubTab('completed')} className={`px-4 py-1.5 rounded text-xs font-semibold transition-colors ${taskSubTab === 'completed' ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground/80'}`}>Completed</button>
            </>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 flex-1 justify-end min-w-0">
          <div className="relative flex-1 max-w-[200px] min-w-[120px]">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-3" />
            <Input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..." 
              className="bg-background border-border text-foreground h-9 pl-8 rounded text-xs placeholder:text-muted-foreground/60 w-full"
            />
          </div>

          <div className="w-28 shrink-0">
            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger className="h-9 text-xs bg-background border-border">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Priorities</SelectItem>
                <SelectItem value="Critical">Critical</SelectItem>
                <SelectItem value="High">High</SelectItem>
                <SelectItem value="Medium">Medium</SelectItem>
                <SelectItem value="Low">Low</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isAdmin && (
            <div className="w-36 shrink-0">
              <Select value={devFilter} onValueChange={setDevFilter}>
                <SelectTrigger className="h-9 text-xs bg-background border-border">
                  <SelectValue placeholder="Developer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Members</SelectItem>
                  {users.filter(u => u.role !== 'Admin').map(u => (
                    <SelectItem key={u.id} value={u.id}>{u.username}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {isAdmin && taskSubTab === 'assign' && (
            <Button 
              onClick={() => setIsAddingTask(true)} 
              className="bg-[#b8956a] hover:bg-[#b8956a]/85 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-black h-9 px-4 text-xs font-extrabold tracking-tight rounded-full shrink-0 shadow-[0_4px_14px_0_rgba(184,149,106,0.25)] flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 font-bold" />
              <span>Create Task</span>
            </Button>
          )}
        </div>
      </div>

      {/* 2. Admin Create Task Modal Drawer */}
      <AnimatePresence>
        {isAddingTask && isAdmin && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card/95 backdrop-blur-lg border border-border/60 rounded-2xl max-w-md w-full overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.3)]"
            >
              <div className="p-5 border-b border-border bg-[#1c1917]/10 flex items-center justify-between">
                <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <ListTodo className="w-4 h-4 text-[#b8956a]" />
                  <span>Assign New Workspace Task</span>
                </h3>
              </div>

              <div className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="task-title" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Task Title</Label>
                  <Input 
                    id="task-title"
                    type="text" 
                    value={newTaskForm.title}
                    onChange={(e) => setNewTaskForm({ ...newTaskForm, title: e.target.value })}
                    className="bg-background border-border text-foreground text-xs h-9 rounded"
                    placeholder="Enter short descriptive title"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="task-desc" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Detailed Specifications</Label>
                  <textarea 
                    id="task-desc"
                    value={newTaskForm.description}
                    onChange={(e) => setNewTaskForm({ ...newTaskForm, description: e.target.value })}
                    className="bg-background border border-border text-foreground text-xs p-3 h-24 w-full rounded focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground/60 resize-none"
                    placeholder="Write details, Roblox Studio coordinates, asset requirements..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Assignee</Label>
                    <Select 
                      value={newTaskForm.devId} 
                      onValueChange={(val) => setNewTaskForm({ ...newTaskForm, devId: val })}
                    >
                      <SelectTrigger className="h-9 text-xs bg-background border-border">
                        <SelectValue placeholder="Select Dev" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Choose Assignee</SelectItem>
                        {users.filter(u => u.role !== 'Admin').map(u => (
                          <SelectItem key={u.id} value={u.id}>{u.username} ({u.role})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Priority Weight</Label>
                    <Select 
                      value={newTaskForm.priority} 
                      onValueChange={(val) => setNewTaskForm({ ...newTaskForm, priority: val })}
                    >
                      <SelectTrigger className="h-9 text-xs bg-background border-border">
                        <SelectValue placeholder="Priority" />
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

                <div className="space-y-1.5">
                  <Label htmlFor="task-due" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Target Deadline</Label>
                  <Input 
                    id="task-due"
                    type="date" 
                    value={newTaskForm.dueDate}
                    onChange={(e) => setNewTaskForm({ ...newTaskForm, dueDate: e.target.value })}
                    className="bg-background border-border text-foreground text-xs h-9 rounded"
                  />
                </div>
              </div>

              <div className="p-4 border-t border-border flex items-center justify-end gap-2 bg-[#1c1917]/5">
                <Button 
                  onClick={() => setIsAddingTask(false)} 
                  variant="outline"
                  className="border-border/80 text-foreground hover:bg-muted/70 active:scale-95 transition-all duration-200 h-9 px-4 text-xs font-semibold rounded"
                >
                  Cancel
                </Button>
                <Button 
                  onClick={submitNewTask} 
                  className="bg-primary text-primary-foreground hover:bg-primary/95 active:scale-95 transition-all duration-200 h-9 px-4 text-xs font-bold rounded shadow-md shadow-primary/10"
                >
                  Assign Task
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 3. Tasks Listings Area */}
      <div className="space-y-3">
        {filteredTasks.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-card/40 border border-border/80 p-12 rounded-md flex flex-col items-center justify-center text-center select-none shadow-offset"
          >
            <div className="relative mb-4 flex items-center justify-center">
              <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-[#b8956a]/15 to-[#7a9e7e]/15 blur-xl opacity-50" />
              <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center shadow-md relative z-10">
                <Inbox className="w-7 h-7 text-[#b8956a] stroke-[1.25]" />
              </div>
            </div>
            <h4 className="text-xs font-bold text-foreground">No tasks matching filters</h4>
            <p className="text-[10px] text-muted-foreground max-w-[260px] mt-1.5 leading-relaxed">
              Everything is caught up, approved, or currently filtered out. Keep up the amazing work!
            </p>
            
            {/* Active Empty State Triggers */}
            <div className="mt-4">
              {!isAdmin ? (
                onNavigateToTab && (
                  <Button 
                    onClick={() => onNavigateToTab('chat')}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-9 px-5 text-xs font-bold rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)] flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Go to Team Chat</span>
                  </Button>
                )
              ) : (
                taskSubTab === 'assign' ? (
                  <Button 
                    onClick={() => setIsAddingTask(true)}
                    className="bg-[#b8956a] hover:bg-[#b8956a]/85 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-black h-9 px-5 text-xs font-bold rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.25)] flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create your First Task</span>
                  </Button>
                ) : (
                  onNavigateToTab && (
                    <Button 
                      onClick={() => onNavigateToTab('team')}
                      className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-9 px-5 text-xs font-bold rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)] flex items-center gap-1.5"
                    >
                      <User className="w-4 h-4" />
                      <span>Manage Team Members</span>
                    </Button>
                  )
                )
              )}
            </div>
          </motion.div>
        ) : (
          filteredTasks.map(task => {
            const isTaskReview = task.status === 'In Review';
            const isTaskTodo = task.status === 'Todo';
            const isTaskProgress = task.status === 'In Progress';
            const isTaskRevision = task.status === 'Needs Revision';

            return (
              <div 
                key={task.id} 
                className="bg-card/90 backdrop-blur-md border border-border/60 rounded-xl overflow-hidden hover:shadow-lg hover:-translate-y-0.5 hover:border-border/80 transition-all duration-200"
              >
                {/* Main Row */}
                <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                        task.status === 'Completed' ? 'bg-[#7a9e7e]/15 text-[#7a9e7e]' :
                        task.status === 'In Review' ? 'bg-[#7a8da0]/15 text-[#7a8da0]' :
                        task.status === 'Needs Revision' ? 'bg-[#a05a50]/15 text-[#a05a50]' :
                        'bg-[#b8956a]/15 text-[#b8956a]'
                      }`}>
                        {task.status}
                      </span>
                      {renderPriorityBadge(task.priority)}
                      <h4 className="font-bold text-xs text-foreground truncate">{task.title}</h4>
                    </div>

                    <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed max-w-2xl">{task.description}</p>
                    
                    <div className="flex flex-wrap items-center gap-4 text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <User className="w-3 h-3 text-[#b8956a]" />
                        <span>Developer: <strong className="text-foreground/80 font-bold">{getDevName(task.devId)}</strong></span>
                      </span>
                      <span>•</span>
                      <span>Target: <strong className="text-foreground/80 font-bold">{task.dueDate}</strong></span>
                    </div>

                    {/* Admin Warnings / Return Notes */}
                    {task.feedback && (isTaskRevision || isTaskTodo || isTaskProgress) && (
                      <div className="bg-[#a05a50]/10 border border-[#a05a50]/20 p-2.5 rounded text-[10px] text-[#a05a50] flex items-start gap-2 max-w-xl">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <strong className="font-bold">Revision Feedback:</strong> {task.feedback}
                        </div>
                      </div>
                    )}

                    {/* Developer Progress Request Alerts */}
                    {!isAdmin && task.progressMessage && (isTaskTodo || isTaskProgress) && (
                      <div className="bg-[#b8956a]/10 border border-[#b8956a]/20 p-2.5 rounded text-[10px] text-[#b8956a] flex items-start gap-2 max-w-xl">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 animate-pulse" />
                        <div>
                          <strong className="font-bold">Admin Progress Ping:</strong> {task.progressMessage}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Dynamic Action Buttons based on status & role */}
                  <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
                    
                    {/* A. ADMIN PANEL ACTIONS */}
                    {isAdmin && (
                      <>
                        {isTaskReview && (
                          <Button 
                            onClick={() => setExpandedTaskId(expandedTaskId === task.id ? null : task.id)}
                            className="bg-[#b8956a] hover:bg-[#b8956a]/85 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-black h-8 px-3.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.2)] flex items-center gap-1.5"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Evaluate Proof</span>
                          </Button>
                        )}
                        {!isTaskReview && task.status !== 'Completed' && (
                          <Button
                            onClick={() => setExpandedTaskId(expandedTaskId === task.id ? null : task.id)}
                            variant="outline"
                            className="border-border/80 text-foreground hover:bg-muted/70 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-8 px-4 text-xs font-semibold rounded-full"
                          >
                            <span>Ping Dev</span>
                          </Button>
                        )}
                      </>
                    )}

                    {/* B. DEVELOPER PANEL ACTIONS */}
                    {!isAdmin && (
                      <>
                        {isTaskTodo && (
                          <Button
                            onClick={() => {
                              if(confirm("Start working on this task?")) {
                                updateSingleTask(task.id, { status: 'In Progress' });
                                toast.success("Task moved to In Progress!");
                              }
                            }}
                            className="bg-[#7a9e7e] hover:bg-[#7a9e7e]/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-zinc-950 h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(122,158,126,0.2)]"
                          >
                            Start Task
                          </Button>
                        )}

                        {isTaskRevision && (
                          <Button
                            onClick={() => {
                              updateSingleTask(task.id, { status: 'In Progress' });
                              toast.info("Resuming progress. Status set to In Progress!");
                            }}
                            className="bg-[#b8956a] hover:bg-[#b8956a]/85 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 text-black h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.2)]"
                          >
                            Resolve Revision
                          </Button>
                        )}

                        {isTaskProgress && handleUploadProgress && (
                          <Button
                            onClick={() => handleUploadProgress(task.id, task.devFiles)}
                            className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-8 px-4.5 text-xs font-extrabold tracking-tight rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)] flex items-center gap-1.5"
                          >
                            <UploadCloud className="w-3.5 h-3.5" />
                            <span>Upload Proof</span>
                          </Button>
                        )}

                        {isTaskProgress && task.devFiles && task.devFiles.length > 0 && (
                          <Button
                            onClick={() => {
                              if(confirm("Submit task to Admin for QA review?")) {
                                updateSingleTask(task.id, { status: 'In Review' });
                                toast.success("Task submitted for review successfully!");
                              }
                            }}
                            variant="outline"
                            className="border-[#7a9e7e]/60 text-[#7a9e7e] hover:bg-[#7a9e7e]/10 hover:-translate-y-0.5 active:scale-97 transition-all duration-200 h-8 px-4 text-xs font-extrabold tracking-tight rounded-full"
                          >
                            Submit Review
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Expanded Proof/Ping Panel */}
                <AnimatePresence>
                  {expandedTaskId === task.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-border bg-[#1c1917]/10"
                    >
                      <div className="p-4 space-y-4">
                        {/* 1. Admin Evaluation proof */}
                        {isAdmin && isTaskReview && (
                          <div className="space-y-4">
                            <h5 className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Developer Uploaded Evidence</h5>
                            {task.devFiles && task.devFiles.length > 0 ? (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {task.devFiles.map((file: any, index: number) => (
                                  <div key={index} className="bg-card border border-border p-3 rounded flex items-center justify-between text-xs gap-3">
                                    <div className="flex items-center gap-2 truncate">
                                      {file.type === 'video' ? <Video className="w-4 h-4 text-[#b8956a] shrink-0" /> : <FileText className="w-4 h-4 text-[#7a8da0] shrink-0" />}
                                      <span className="font-semibold truncate">{file.name}</span>
                                    </div>
                                    <div className="flex gap-2">
                                      {file.url && (
                                        <button 
                                          onClick={() => handleDownload(file.name, file.url)}
                                          className="text-[#b8956a] hover:text-[#b8956a]/80 font-bold flex items-center gap-1 select-none"
                                        >
                                          <Play className="w-3 h-3" />
                                          <span>Play</span>
                                        </button>
                                      )}
                                      <button 
                                        onClick={() => handleDownload(file.name, file.url)}
                                        className="text-muted-foreground hover:text-foreground text-[10px] font-medium"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground italic">No physical files uploaded. Code-only changes verified.</p>
                            )}
                             {/* Evaluation actions */}
                             <div className="flex flex-col gap-2 pt-2">
                               <div className="flex justify-end gap-2 pt-1">
                                 <Button 
                                   onClick={() => {
                                     setRevisionModalTaskId(task.id);
                                     setIsRevisionModalOpen(true);
                                   }}
                                   className="bg-transparent border border-[#a05a50]/40 text-[#a05a50] hover:bg-[#a05a50]/10 active:scale-95 transition-all duration-200 h-8 px-4 text-xs font-bold rounded"
                                 >
                                   Needs Revision
                                 </Button>
                                 <Button 
                                   onClick={async () => {
                                     if(handleApprove) {
                                       await handleApprove(task.id);
                                       setExpandedTaskId(null);
                                     }
                                   }}
                                   className="bg-[#7a9e7e] hover:bg-[#7a9e7e]/85 active:scale-95 transition-all duration-200 text-black font-bold h-8 px-4.5 text-xs rounded shadow-md shadow-[#7a9e7e]/15"
                                 >
                                   Approve & Complete
                                 </Button>
                               </div>
                             </div>
                          </div>
                        )}

                        {/* 2. Admin Progress Ping Panel */}
                        {isAdmin && !isTaskReview && task.status !== 'Completed' && (
                          <div className="space-y-3">
                            <Label htmlFor="ping-msg" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">Request Progress Update</Label>
                            <div className="flex gap-2">
                              <Input
                                id="ping-msg"
                                type="text"
                                value={pingInput}
                                onChange={(e) => setPingInput(e.target.value)}
                                className="bg-background border-border h-9 rounded text-xs flex-1 focus-visible:ring-1 focus-visible:ring-[#b8956a]"
                              />
                              <Button
                                onClick={() => {
                                  if (handlePingDev) {
                                    handlePingDev(task.id, pingInput);
                                    setExpandedTaskId(null);
                                    setPingInput('Please upload any progress so far (video or .rbxm).');
                                  }
                                }}
                                className="bg-primary text-primary-foreground hover:bg-primary/95 active:scale-95 transition-all duration-200 h-9 px-4 text-xs font-bold rounded shrink-0 shadow-sm"
                              >
                                Send Ping
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
      {/* Needs Revision Modal Overlay */}
      <AnimatePresence>
        {isRevisionModalOpen && revisionModalTaskId !== null && (
          <div className="fixed inset-0 bg-black/60 z-[999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-card/95 backdrop-blur-lg border border-border/60 rounded-2xl max-w-md w-full overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.3)]"
            >
              <div className="p-5 border-b border-border bg-[#1c1917]/10 flex items-center justify-between">
                <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#a05a50]" />
                  <span>Request Task Revision</span>
                </h3>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Provide detailed instructions or feedback describing what needs to be changed. The developer will be notified and the task status will return to <strong className="text-[#a05a50]">Needs Revision</strong>.
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="modal-feedback" className="text-[10px] text-muted-foreground uppercase font-bold tracking-wide">QA Evaluator Feedback</Label>
                  <textarea
                    id="modal-feedback"
                    value={revisionFeedback}
                    onChange={(e) => setRevisionFeedback(e.target.value)}
                    className="bg-background border border-border text-foreground text-xs p-3 h-24 w-full rounded focus:outline-none focus:ring-1 focus:ring-[#a05a50] placeholder:text-muted-foreground/60 resize-none"
                    placeholder="Enter what requires changes (e.g. correct studio coordinate alignments, fix local variables memory leaks)..."
                  />
                </div>
              </div>

              <div className="p-4 border-t border-border flex items-center justify-end gap-2 bg-[#1c1917]/5">
                <Button
                  onClick={() => {
                    setIsRevisionModalOpen(false);
                    setRevisionModalTaskId(null);
                    setRevisionFeedback('');
                  }}
                  variant="outline"
                  className="border-border/80 text-foreground h-9 px-4 text-xs font-semibold rounded hover:bg-muted"
                >
                  Cancel
                </Button>
                <Button
                  onClick={async () => {
                    if (!revisionFeedback.trim()) {
                      toast.warning("Please provide feedback for the revision.");
                      return;
                    }
                    if (handleReject) {
                      await handleReject(revisionModalTaskId, revisionFeedback);
                      setIsRevisionModalOpen(false);
                      setRevisionModalTaskId(null);
                      setRevisionFeedback('');
                      setExpandedTaskId(null);
                    }
                  }}
                  className="bg-[#a05a50]/15 text-[#a05a50] border border-[#a05a50]/20 hover:bg-[#a05a50]/25 active:scale-95 transition-all duration-200 h-9 px-4 text-xs font-bold rounded shadow"
                >
                  Reject & Return Task
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
