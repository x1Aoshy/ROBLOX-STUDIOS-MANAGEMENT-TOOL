import os
import re

def process_bug_ticket_queue():
    filepath = 'components/features/BugTicketQueue.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. Add state for Fixed Warning Modal
    state_injection = """  const [isDenyModalOpen, setIsDenyModalOpen] = useState(false);
  const [denyFeedback, setDenyFeedback] = useState('');"""
    
    new_state = """  const [isDenyModalOpen, setIsDenyModalOpen] = useState(false);
  const [denyFeedback, setDenyFeedback] = useState('');
  
  // Custom fixed warning modal states
  const [showFixedWarning, setShowFixedWarning] = useState(false);
  const [pendingFixedStatus, setPendingFixedStatus] = useState<string | null>(null);
  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);"""
    
    content = content.replace(state_injection, new_state)

    # 2. Add avatar helper
    avatar_helper = """const getInitials = (name: string) => {
  if (!name) return '?';
  const parts = name.trim().split(/[\\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};"""

    new_avatar_helper = """const getInitials = (name: string) => {
  if (!name) return '?';
  const parts = name.trim().split(/[\\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

const getAvatar = (name: string, usersList: any[]) => {
  const u = usersList.find((x: any) => x.username === name);
  return u?.avatar_url || null;
};"""

    content = content.replace(avatar_helper, new_avatar_helper)

    # 3. Intercept "Mark Fixed" clicks
    # Find Dev: Mark Fixed button
    old_dev_fixed = """              {/* Dev: Mark Fixed */}
              {isDev && isBugActive && (
                <Button
                  onClick={() => submitComment(selectedBug.id, 'Fixed Pending to test')}
                  className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-600/90 transition-colors"
                >
                  Mark Fixed
                </Button>
              )}"""
              
    new_dev_fixed = """              {/* Dev: Mark Fixed */}
              {isDev && isBugActive && (
                <Button
                  onClick={() => {
                    const r = getBugReactions(selectedBug.adminComment || '');
                    if (r.yes.length < 3) {
                      setPendingFixedBugId(selectedBug.id);
                      setPendingFixedStatus('Fixed Pending to test');
                      setShowFixedWarning(true);
                    } else {
                      submitComment(selectedBug.id, 'Fixed Pending to test');
                    }
                  }}
                  className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-600/90 transition-colors"
                >
                  Mark Fixed
                </Button>
              )}"""
    content = content.replace(old_dev_fixed, new_dev_fixed)

    old_tester_fixed = """                  <Button
                    onClick={() => submitComment(selectedBug.id, 'Verified Fixed')}
                    className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-600/90 transition-colors"
                  >
                    Pass
                  </Button>"""

    new_tester_fixed = """                  <Button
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
                    className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-600/90 transition-colors"
                  >
                    Pass
                  </Button>"""
    content = content.replace(old_tester_fixed, new_tester_fixed)

    old_admin_select = """                        <SelectItem value="Verified Fixed">Close</SelectItem>"""
    new_admin_select = """                        <SelectItem value="Verified Fixed">Close</SelectItem>"""
    # Wait, the select trigger calls submitComment directly: `onValueChange={(v) => submitComment(selectedBug.id, v)}`
    old_admin_on_change = """<Select onValueChange={(v) => submitComment(selectedBug.id, v)}>"""
    new_admin_on_change = """<Select onValueChange={(v) => {
                  if (v === 'Verified Fixed' || v === 'Fixed Pending to test') {
                    const r = getBugReactions(selectedBug.adminComment || '');
                    if (r.yes.length < 3) {
                      setPendingFixedBugId(selectedBug.id);
                      setPendingFixedStatus(v);
                      setShowFixedWarning(true);
                      return;
                    }
                  }
                  submitComment(selectedBug.id, v);
                }}>"""
    content = content.replace(old_admin_on_change, new_admin_on_change)

    # 4. Group and filter timeline
    # Before the rendering of comments
    old_timeline_block = """            {parsedCommentsList.length === 0 ? (
              <p className="text-xs text-muted-foreground italic text-center py-4">No activity or comments logged yet.</p>
            ) : (
              <div className="space-y-3.5">
                {parsedCommentsList.map((c: any, index: number) => {"""
    
    new_timeline_block = """            {parsedCommentsList.length === 0 ? (
              <p className="text-xs text-muted-foreground italic text-center py-4">No activity or comments logged yet.</p>
            ) : (
              <div className="space-y-3.5">
                {(() => {
                  // Filter and Group Logic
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
                              <span className="text-muted-foreground/45 font-normal">{c.timestamp || c.date}</span>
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
                                  <span className="text-muted-foreground/45 font-normal ml-auto">{c.timestamp || c.date}</span>
                                </div>
                              ))}
                            </div>
                          </details>
                        </div>
                      );
                    }
                    
                    const c = item;
                    const isSystem = c.role === 'System' || c.role === 'Log';"""

    content = content.replace(old_timeline_block, new_timeline_block)

    # 5. Render profile image
    old_avatar_block = """                    <div key={index} className="flex gap-3 items-start">
                      <div className="w-8 h-8 rounded bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground shrink-0 border border-border/40">
                        {getInitials(c.author)}
                      </div>"""
    
    new_avatar_block = """                    <div key={`c-${gIndex}`} className="flex gap-3 items-start">
                      {getAvatar(c.author || c.user, users) ? (
                        <img src={getAvatar(c.author || c.user, users)} alt={c.author || c.user} className="w-8 h-8 rounded-full object-cover shrink-0 border border-border/40" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground shrink-0 border border-border/40">
                          {getInitials(c.author || c.user)}
                        </div>
                      )}"""

    content = content.replace(old_avatar_block, new_avatar_block)
    
    # Fix the author mapping (the older code used `c.author`, but comments.ts sets `c.user`)
    old_author_text = """<span className="text-xs font-semibold text-foreground">{c.author}</span>"""
    new_author_text = """<span className="text-xs font-semibold text-foreground">{c.author || c.user}</span>"""
    content = content.replace(old_author_text, new_author_text)
    
    old_timestamp = """<span className="text-[10px] text-muted-foreground/60">{c.timestamp}</span>"""
    new_timestamp = """<span className="text-[10px] text-muted-foreground/60">{c.timestamp || c.date}</span>"""
    content = content.replace(old_timestamp, new_timestamp)
    
    # Close the IIFE at the end of the loop
    old_close_loop = """                })}
              </div>
            )}"""
    
    new_close_loop = """                  });
                })()}
              </div>
            )}"""
    
    # Need to match the exact end
    content = content.replace("                  return (\n                    <div key={index} className=\"flex items-center gap-2 py-1\">", 
                              "                  return (\n                    <div key={`c-${gIndex}`} className=\"flex items-center gap-2 py-1\">")
                              
    content = content.replace("""                })}
              </div>
            )}
            <div ref={commentsEndRef} />""", """                })()}
              </div>
            )}
            <div ref={commentsEndRef} />""")

    # 6. Add Custom Tailwind Modal at the end of render
    modal_ui = """      {/* Fixed Warning Modal */}
      {showFixedWarning && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full overflow-hidden scale-in-95">
            <div className="px-5 py-4 border-b border-border flex items-center gap-3 bg-red-500/10">
              <AlertCircle className="w-5 h-5 text-red-500" />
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
          </div>
        </div>
      )}
    </div>
  );
}"""
    
    # Replace the final `    </div>\n  );\n}\n`
    content = content.replace("    </div>\n  );\n}", modal_ui)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

# Process BugTracker.tsx
def process_bug_tracker():
    filepath = 'components/features/BugTracker.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Same state injection
    new_state = """  const [isDenyModalOpen, setIsDenyModalOpen] = useState(false);
  const [denyBugId, setDenyBugId] = useState<number | null>(null);
  const [denyFeedback, setDenyFeedback] = useState('');
  
  const [showFixedWarning, setShowFixedWarning] = useState(false);
  const [pendingFixedStatus, setPendingFixedStatus] = useState<string | null>(null);
  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);"""
    
    content = content.replace("""  const [isDenyModalOpen, setIsDenyModalOpen] = useState(false);
  const [denyBugId, setDenyBugId] = useState<number | null>(null);
  const [denyFeedback, setDenyFeedback] = useState('');""", new_state)

    # Avatar helper
    new_avatar_helper = """const getAvatar = (name: string, usersList: any[]) => {
  const u = usersList.find((x: any) => x.username === name);
  return u?.avatar_url || null;
};
"""
    # Insert before BugTracker function
    content = content.replace("export function BugTracker({", new_avatar_helper + "\nexport function BugTracker({")
    
    # The initials are not defined in BugTracker. Let's define it.
    new_avatar_helper += """
const getInitials = (name: string) => {
  if (!name) return '?';
  const parts = name.trim().split(/[\\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};
"""
    content = content.replace("export function BugTracker({", new_avatar_helper + "\nexport function BugTracker({")

    # Replace Comments rendering
    old_timeline_block = """                            <div className="bg-card border border-border p-4 rounded-md space-y-3 max-h-60 overflow-y-auto">
                              {parsedComments.length === 0 ? (
                                <p className="text-xs text-muted-foreground italic select-none">No activity logs recorded yet. Start the discussion below.</p>
                              ) : (
                                parsedComments.map((c: any, index: number) => {
                                  const isSystem = c.role === 'System' || c.role === 'Log';
                                  return (
                                    <div key={index} className={`p-2.5 rounded border leading-relaxed text-xs ${
                                      isSystem ? 'bg-muted/40 border-border/30 text-muted-foreground italic text-[11px]' : 'bg-background/90 border-border text-foreground'
                                    }`}>
                                      <div className="flex items-center justify-between gap-2 mb-1 text-[10px] font-bold">
                                        <span className="text-foreground/80">{c.author} <span className="text-muted-foreground font-normal">({c.role})</span></span>
                                        <span className="text-muted-foreground font-normal text-[9px]">{c.timestamp}</span>
                                      </div>
                                      <p className="select-text">{c.text}</p>
                                    </div>
                                  );
                                })
                              )}
                            </div>"""

    new_timeline_block = """                            <div className="bg-card border border-border p-4 rounded-md space-y-3 max-h-60 overflow-y-auto">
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
                            </div>"""

    content = content.replace(old_timeline_block, new_timeline_block)
    
    # Intercept actions
    # This file has "submitStatusUpdate(bugId, nextStatus)" calls in buttons
    # Wait, the admin uses a dropdown to change status, but testers might use reactions directly.
    # Where is "Mark Fixed" or "Verified Fixed"? BugTracker.tsx might not have a direct "Verified Fixed" button, 
    # it seems BugTicketQueue is the main place, but we can patch submitStatusUpdate directly here.
    
    old_submit_status = """  const submitStatusUpdate = async (bugId: number, nextStatus: string) => {
    toast.loading(`Updating Tester status to ${nextStatus}...`);"""
    
    new_submit_status = """  const submitStatusUpdate = async (bugId: number, nextStatus: string) => {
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
    toast.loading(`Updating Tester status to ${nextStatus}...`);"""

    content = content.replace(old_submit_status, new_submit_status)
    
    # Add Modal
    modal_ui = """      {/* Fixed Warning Modal */}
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
    </div>
  );
}"""
    content = content.replace("    </div>\n  );\n}", modal_ui)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

# Process TicketQueue.tsx
def process_ticket_queue():
    filepath = 'components/features/TicketQueue.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Avatar helper
    new_avatar_helper = """const getAvatar = (name: string, usersList: any[]) => {
  const u = usersList.find((x: any) => x.username === name);
  return u?.avatar_url || null;
};"""
    content = content.replace("const getInitials = (name: string) => {", new_avatar_helper + "\nconst getInitials = (name: string) => {")

    # Group timeline items and avatar in TicketQueue
    old_timeline_block = """            {timeline.length === 0 ? (
              <p className="text-xs text-muted-foreground italic text-center py-4">No activity logged.</p>
            ) : (
              <div className="space-y-3.5">
                {timeline.map((c: any, index: number) => {
                  const isSystem = c.type === 'system' || c.type === 'status_change';
                  if (isSystem) {
                    return (
                      <div key={index} className="flex items-center gap-2 py-1">
                        <div className="flex-1 h-px bg-border/40" />
                        <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1.5 font-medium">
                          <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
                          <span>{c.content}</span>
                          <span className="text-muted-foreground/45 font-normal">{timeAgo(c.createdAt)}</span>
                        </span>
                        <div className="flex-1 h-px bg-border/40" />
                      </div>
                    );
                  }
                  return (
                    <div key={index} className="flex gap-3 items-start">
                      <div className="w-8 h-8 rounded bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground shrink-0 border border-border/40">
                        {getInitials(c.actorName)}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs font-semibold text-foreground">{c.actorName}</span>
                          <span className="text-[10px] text-muted-foreground/60">{timeAgo(c.createdAt)}</span>
                        </div>
                        <div className="bg-card border border-border/60 rounded-lg px-3.5 py-2.5 text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words">
                          {c.content}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}"""

    new_timeline_block = """            {timeline.length === 0 ? (
              <p className="text-xs text-muted-foreground italic text-center py-4">No activity logged.</p>
            ) : (
              <div className="space-y-3.5">
                {(() => {
                  const grouped: any[] = [];
                  let currentGroup: any = null;
                  
                  timeline.forEach((c: any) => {
                    const isStatusUpdate = c.type === 'status_change' || (c.type === 'system' && c.content && c.content.includes('Status changed'));
                    if (isStatusUpdate) {
                      if (!currentGroup) {
                        currentGroup = { type: 'status_group', items: [c] };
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
                          <div key={`g-${gIndex}`} className="flex items-center gap-2 py-1">
                            <div className="flex-1 h-px bg-border/40" />
                            <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1.5 font-medium">
                              <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
                              <span>{c.content}</span>
                              <span className="text-muted-foreground/45 font-normal">{timeAgo(c.createdAt)}</span>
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
                                  <span>{c.content}</span>
                                  <span className="text-muted-foreground/45 font-normal ml-auto">{timeAgo(c.createdAt)}</span>
                                </div>
                              ))}
                            </div>
                          </details>
                        </div>
                      );
                    }
                    
                    const c = item;
                    const isSystem = c.type === 'system';
                    if (isSystem) {
                      return (
                        <div key={`c-${gIndex}`} className="flex items-center gap-2 py-1">
                          <div className="flex-1 h-px bg-border/40" />
                          <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1.5 font-medium">
                            <ArrowRight className="w-3 h-3 text-muted-foreground/60" />
                            <span>{c.content}</span>
                            <span className="text-muted-foreground/45 font-normal">{timeAgo(c.createdAt)}</span>
                          </span>
                          <div className="flex-1 h-px bg-border/40" />
                        </div>
                      );
                    }
                    
                    return (
                      <div key={`c-${gIndex}`} className="flex gap-3 items-start">
                        {getAvatar(c.actorName, users) ? (
                          <img src={getAvatar(c.actorName, users)} alt={c.actorName} className="w-8 h-8 rounded-full object-cover shrink-0 border border-border/40" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold text-foreground shrink-0 border border-border/40">
                            {getInitials(c.actorName)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xs font-semibold text-foreground">{c.actorName}</span>
                            <span className="text-[10px] text-muted-foreground/60">{timeAgo(c.createdAt)}</span>
                          </div>
                          <div className="bg-card border border-border/60 rounded-lg px-3.5 py-2.5 text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words">
                            {c.content}
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            )}"""

    content = content.replace(old_timeline_block, new_timeline_block)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

if __name__ == '__main__':
    process_bug_ticket_queue()
    process_bug_tracker()
    process_ticket_queue()
    print("Done applying modifications!")
