import re
import os

def process_file(file_path, has_tasks):
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()

    if has_tasks:
        # Add states
        content = re.sub(
            r"const \[activeTab, setActiveTab\] = useState\('home'\);",
            "const [activeTab, setActiveTab] = useState('home');\n  const [taskSubTab, setTaskSubTab] = useState<'active' | 'review' | 'completed'>('active');\n  const [testerSubTab, setTesterSubTab] = useState<'bugs' | 'testing' | 'feedback'>('bugs');",
            content
        )
    else:
        # For tester/page.tsx
        content = re.sub(
            r"const \[activeTab, setActiveTab\] = useState\<'home' \| 'bugs' \| 'testing' \| 'feedback' \| 'chat' \| 'settings'\>\('home'\);",
            "const [activeTab, setActiveTab] = useState<'home' | 'tester_center' | 'chat' | 'settings'>('home');\n  const [testerSubTab, setTesterSubTab] = useState<'bugs' | 'testing' | 'feedback'>('bugs');",
            content
        )
        content = re.sub(
            r"const \[activeTab, setActiveTab\] = useState\('home'\);",
            "const [activeTab, setActiveTab] = useState('home');\n  const [testerSubTab, setTesterSubTab] = useState<'bugs' | 'testing' | 'feedback'>('bugs');",
            content
        )

    # Sidebar Mobile mapping
    if has_tasks:
        content = re.sub(
            r"\{ id: 'active', icon: ListTodo, label: 'Active Tasks' \},\s*\{ id: 'review', icon: Clock, label: 'Sent for Review' \},\s*\{ id: 'completed', icon: CheckCircle, label: 'Completed' \},\s*\{ id: 'bugs', icon: Bug, label: 'QA Center' \},\s*\{ id: 'testing', icon: CheckCircle, label: 'Testing Desk', [^\}]+\},\s*\{ id: 'feedback', icon: Inbox, label: 'Feedback Desk', [^\}]+\},",
            "{ id: 'tasks', icon: ListTodo, label: 'Task Management' },\n                  { id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: bugReports.filter(b => b.status === 'New' || b.status === 'Reopened' || b.status === 'Fixed Pending to test').length },",
            content
        )
    else:
        content = re.sub(
            r"\{ id: 'bugs', icon: Bug, label: 'QA Center' \},\s*\{ id: 'testing', icon: CheckCircle, label: 'Testing Desk', [^\}]+\},\s*\{ id: 'feedback', icon: Inbox, label: 'Feedback Desk'[^\}]*\},",
            "{ id: 'tester_center', icon: ShieldAlert, label: 'Tester Center', badge: bugReports.filter(b => b.status === 'New' || b.status === 'Reopened' || b.status === 'Fixed Pending to test').length },",
            content
        )

    # Header label
    content = re.sub(
        r"activeTab === 'bugs' \? 'QA Center' : activeTab === 'testing' \? 'Testing Desk' : activeTab === 'feedback' \? 'Feedback Desk'",
        "activeTab === 'tester_center' ? 'Tester Center'",
        content
    )
    if has_tasks:
        content = re.sub(
            r"activeTab === 'active' \? 'Active Tasks' : activeTab === 'review' \? 'Sent for Review' : activeTab === 'completed' \? 'Completed Tasks'",
            "activeTab === 'tasks' ? 'Task Management'",
            content
        )

    # Active tasks blocks replacement
    if has_tasks:
        content = re.sub(
            r"\{activeTab === 'active' && \(",
            """{activeTab === 'tasks' && (
            <div className="w-full space-y-6">
              <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-1 gap-1 max-w-md mx-auto mb-8 mt-2">
                {[
                  { id: 'active', label: 'Active Tasks', icon: ListTodo },
                  { id: 'review', label: 'Sent for Review', icon: Clock },
                  { id: 'completed', label: 'Completed', icon: CheckCircle }
                ].map(tab => (
                  <button key={tab.id} onClick={() => setTaskSubTab(tab.id as any)} className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold uppercase tracking-wider rounded transition-all duration-300 ${taskSubTab === tab.id ? 'bg-card border border-border shadow-sm text-foreground' : 'text-muted-foreground opacity-60 hover:opacity-100'}`}>
                    <tab.icon className="w-4 h-4"/> {tab.label}
                  </button>
                ))}
              </div>
              {taskSubTab === 'active' && (""",
            content
        )
        content = re.sub(r"\{activeTab === 'review' && \(", "{taskSubTab === 'review' && (", content)
        content = re.sub(r"\{activeTab === 'completed' && \(", "{taskSubTab === 'completed' && (", content)

        # Close tasks block at end of completed. completed ends with `)} </div> )} ` or similar.
        # It's better to just inject a closing div for tasks block right before `{activeTab === 'bugs' && (` or `{activeTab === 'tester_center'`
        content = re.sub(r"(\{activeTab === 'bugs' && \()", r"</div>\n          )}\n\n          \1", content)
    

    # Tester center replacement
    content = re.sub(
        r"\{activeTab === 'bugs' && \(",
        """{activeTab === 'tester_center' && (
            <div className="w-full space-y-6">
              <div className="flex bg-[#3a3530]/50 border border-border/80 rounded-md p-1 gap-1 max-w-lg mx-auto mb-8 mt-2">
                {[
                  { id: 'bugs', label: 'QA Center', icon: Bug },
                  { id: 'testing', label: 'Testing Desk', icon: CheckCircle },
                  { id: 'feedback', label: 'Feedback Desk', icon: Inbox }
                ].map(tab => (
                  <button key={tab.id} onClick={() => setTesterSubTab(tab.id as any)} className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold uppercase tracking-wider rounded transition-all duration-300 ${testerSubTab === tab.id ? 'bg-card border border-border shadow-sm text-foreground' : 'text-muted-foreground opacity-60 hover:opacity-100'}`}>
                    <tab.icon className="w-4 h-4"/> {tab.label}
                  </button>
                ))}
              </div>
              {testerSubTab === 'bugs' && (""",
        content
    )
    content = re.sub(r"\{activeTab === 'testing' && \(", "{testerSubTab === 'testing' && (", content)
    
    # tester/page.tsx has `activeTab === 'feedback' && (() => {`
    # dashboard/page.tsx has `activeTab === 'feedback' && (() => {`
    content = re.sub(r"\{activeTab === 'feedback' && \(\(\) => \{", "{testerSubTab === 'feedback' && (() => {", content)

    # Close tester block at end of feedback, which is right before `{activeTab === 'chat' && (`
    content = re.sub(r"(\{activeTab === 'chat' && \()", r"</div>\n          )}\n\n          \1", content)

    with open(file_path, 'w', encoding='utf-8') as f:
        f.write(content)

process_file('c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/dashboard/page.tsx', True)
process_file('c:/Users/Aoshy´/Desktop/yes/roblox-dev-hub/app/tester/page.tsx', False)

print("Done python refactor")
