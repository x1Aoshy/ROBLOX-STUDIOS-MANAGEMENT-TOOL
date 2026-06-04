import os

def process_bug_ticket_queue():
    filepath = 'components/features/BugTicketQueue.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. State Injection
    # Look for: const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);
    state_injection = "  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);"
    new_state = """  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);
  const [showReopenWarning, setShowReopenWarning] = useState(false);
  const [pendingReopenBugId, setPendingReopenBugId] = useState<number | null>(null);
  const [reopenCommentInput, setReopenCommentInput] = useState('');"""
    
    if "const [showReopenWarning" not in content:
        content = content.replace(state_injection, new_state)

    # 2. Button Injection in BugTicketQueue
    # Search for: {/* Admin: Override */}
    admin_override_marker = "{/* Admin: Override */}"
    reopen_btn = """              {/* Reopen Button */}
              {bugStatus === 'Verified Fixed' && (
                <Button
                  onClick={() => {
                    setPendingReopenBugId(selectedBug.id);
                    setShowReopenWarning(true);
                  }}
                  variant="outline"
                  className="h-8 px-3.5 text-xs font-semibold rounded-lg border-yellow-500/30 text-yellow-500 hover:bg-yellow-500/10 transition-colors mr-1"
                >
                  Reopen
                </Button>
              )}

              {/* Admin: Override */}"""
    
    if "{/* Reopen Button */}" not in content:
        content = content.replace(admin_override_marker, reopen_btn)

    # 3. Modal Injection
    modal_ui = """      {/* Reopen Modal */}
      {showReopenWarning && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full overflow-hidden scale-in-95">
            <div className="px-5 py-4 border-b border-border flex items-center gap-3 bg-yellow-500/10">
              <AlertCircle className="w-5 h-5 text-yellow-500" />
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
}"""
    if "{/* Reopen Modal */}" not in content:
        content = content.replace("    </div>\n  );\n}", modal_ui)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

def process_bug_tracker():
    filepath = 'components/features/BugTracker.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. State Injection
    state_injection = "  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);"
    new_state = """  const [pendingFixedBugId, setPendingFixedBugId] = useState<number | null>(null);
  const [showReopenWarning, setShowReopenWarning] = useState(false);
  const [pendingReopenBugId, setPendingReopenBugId] = useState<number | null>(null);
  const [reopenCommentInput, setReopenCommentInput] = useState('');"""
    
    if "const [showReopenWarning" not in content:
        content = content.replace(state_injection, new_state)

    # 2. Button Injection
    univ_log = "{/* Universal log append */}"
    reopen_btn = """{/* 4. REOPEN ACTION */}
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

                              {/* Universal log append */}"""
                              
    if "{/* 4. REOPEN ACTION */}" not in content:
        content = content.replace(univ_log, reopen_btn)

    # 3. Modal Injection
    modal_ui = """      {/* Reopen Modal */}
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
}"""
    if "{/* Reopen Modal */}" not in content:
        content = content.replace("    </div>\n  );\n}", modal_ui)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

if __name__ == '__main__':
    process_bug_ticket_queue()
    process_bug_tracker()
    print("Injected Reopen modal logic")
