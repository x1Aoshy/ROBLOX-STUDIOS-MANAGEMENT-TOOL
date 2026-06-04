import os

def fix_imports(filepath, missing_icons):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # find lucide-react import
    # e.g., import { AlertCircle, FileIcon, Search, CheckCircle2, Copy } from 'lucide-react';
    import_idx = content.find("from 'lucide-react'")
    if import_idx != -1:
        # find the opening brace before it
        end_brace = content.rfind("}", 0, import_idx)
        if end_brace != -1:
            for icon in missing_icons:
                if f"{icon}" not in content[:end_brace]:
                    # insert it
                    content = content[:end_brace] + f", {icon} " + content[end_brace:]
    else:
        # if no lucide react, add it at top
        content = f"import {{ {', '.join(missing_icons)} }} from 'lucide-react';\n" + content
        
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

fix_imports('components/features/BugTicketQueue.tsx', ['ChevronDown', 'ArrowRight', 'AlertCircle'])
fix_imports('components/features/BugTracker.tsx', ['ChevronDown', 'ArrowLeft', 'AlertTriangle'])
fix_imports('components/features/TicketQueue.tsx', ['ChevronDown', 'ArrowRight'])
print("Imports fixed")
