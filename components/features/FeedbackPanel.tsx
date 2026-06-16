import React, { useState } from 'react';
import { Lightbulb, Plus, CheckCircle, XCircle, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BugReport, UserProfile } from '@/lib/types';

interface FeedbackPanelProps {
  currentUser: UserProfile;
  bugReports: BugReport[];
  createBugReport?: (reportObj: Partial<BugReport>) => Promise<BugReport | null>;
  updateBugReport: (id: number, updates: Partial<BugReport>) => Promise<void>;
  onClose?: () => void;
}

export function FeedbackPanel({ currentUser, bugReports, createBugReport, updateBugReport, onClose }: FeedbackPanelProps) {
  const [activeTab, setActiveTab] = useState<'new' | 'accepted' | 'rejected'>('new');
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const feedbacks = bugReports.filter(b => b.type === 'Feedback');
  const newFeedbacks = feedbacks.filter(f => f.status === 'New' || !f.status);
  const acceptedFeedbacks = feedbacks.filter(f => f.status === 'Accepted');
  const rejectedFeedbacks = feedbacks.filter(f => f.status === 'Rejected');

  const displayedList = 
    activeTab === 'new' ? newFeedbacks : 
    activeTab === 'accepted' ? acceptedFeedbacks : 
    rejectedFeedbacks;

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) return;
    if (createBugReport) {
      await createBugReport({
        title,
        description,
        type: 'Feedback',
        status: 'New',
        reporterId: currentUser.id,
      });
      setTitle('');
      setDescription('');
      setIsCreating(false);
      setActiveTab('new');
    }
  };

  const handleUpdateStatus = async (id: number, newStatus: string) => {
    await updateBugReport(id, { status: newStatus });
  };

  return (
    <div className="flex flex-col h-full bg-card border-l border-border w-full max-w-sm shrink-0 shadow-xl overflow-hidden relative">
      {/* Header */}
      <div className="h-14 border-b border-border flex items-center justify-between px-4 bg-background shrink-0">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-primary" />
          <h2 className="font-semibold text-sm text-foreground">User Feedback</h2>
        </div>
        <div className="flex items-center gap-2">
          {!isCreating && (
            <button
              onClick={() => setIsCreating(true)}
              aria-label="Add feedback"
              className="p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground rounded transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close feedback panel"
              className="p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto bg-muted/10">
        {isCreating ? (
          <div className="p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Submit Feedback</h3>
            <div className="space-y-3">
              <Input 
                placeholder="Feedback Title" 
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="bg-background text-xs h-9"
              />
              <textarea 
                placeholder="Describe your suggestion or feedback..." 
                value={description}
                onChange={e => setDescription(e.target.value)}
                className="w-full h-32 bg-background border border-border rounded-md p-3 text-xs resize-none focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <div className="flex gap-2 justify-end">
                <Button variant="outline" size="sm" onClick={() => setIsCreating(false)} className="h-8 text-xs">Cancel</Button>
                <Button onClick={handleSubmit} size="sm" className="h-8 text-xs gap-1.5">
                  <Send className="w-3.5 h-3.5" /> Submit
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            <div className="flex border-b border-border bg-background p-2 gap-1 shrink-0">
              <button 
                onClick={() => setActiveTab('new')}
                className={`flex-1 text-[10px] font-semibold py-1.5 rounded transition-colors ${activeTab === 'new' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}
              >
                New ({newFeedbacks.length})
              </button>
              <button 
                onClick={() => setActiveTab('accepted')}
                className={`flex-1 text-[10px] font-semibold py-1.5 rounded transition-colors ${activeTab === 'accepted' ? 'bg-green-500 text-white' : 'text-muted-foreground hover:bg-accent'}`}
              >
                Accepted
              </button>
              <button 
                onClick={() => setActiveTab('rejected')}
                className={`flex-1 text-[10px] font-semibold py-1.5 rounded transition-colors ${activeTab === 'rejected' ? 'bg-red-500 text-white' : 'text-muted-foreground hover:bg-accent'}`}
              >
                Rejected
              </button>
            </div>

            <div className="p-3 space-y-3">
              {displayedList.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Lightbulb className="w-8 h-8 opacity-20 mx-auto mb-2" />
                  <p className="text-xs">No feedback in this category.</p>
                </div>
              ) : (
                displayedList.map(f => (
                  <div key={f.id} className="bg-background border border-border rounded-md p-3 shadow-sm flex flex-col gap-2 relative group hover:border-primary/30 transition-colors">
                    <h4 className="font-semibold text-xs text-foreground pr-4">{f.title}</h4>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">{f.description}</p>
                    
                    {activeTab === 'new' && (currentUser.role === 'Admin' || currentUser.role === 'Tester') && (
                      <div className="flex gap-2 mt-2 pt-2 border-t border-border/50">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          onClick={() => handleUpdateStatus(f.id, 'Accepted')}
                          className="flex-1 h-7 text-[10px] text-green-500 hover:text-green-600 hover:bg-green-500/10 gap-1"
                        >
                          <CheckCircle className="w-3 h-3" /> Accept
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          onClick={() => handleUpdateStatus(f.id, 'Rejected')}
                          className="flex-1 h-7 text-[10px] text-red-500 hover:text-red-600 hover:bg-red-500/10 gap-1"
                        >
                          <XCircle className="w-3 h-3" /> Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
