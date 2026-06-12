"use client"

import React from 'react';
import { LogOut, Moon, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTheme } from 'next-themes';

export interface SidebarTab {
  id: string;
  icon: LucideIcon;
  label: string;
  /** Numeric badge count — rendered as a small dot when > 0 (count is shown in the tooltip). */
  badge?: number;
}

interface AppSidebarProps {
  tabs: SidebarTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onLogout: () => void;
  onOpenSettings: () => void;
  settingsActive?: boolean;
  avatarUrl?: string | null;
  username?: string;
}

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

/** Minimal tooltip shown to the right of a rail icon on hover (pure CSS). */
function RailTooltip({ label }: { label: string }) {
  return (
    <span className="pointer-events-none absolute left-full top-1/2 z-[60] ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm group-hover:block">
      {label}
    </span>
  );
}

/** 2px active indicator pinned to the left edge of the rail. */
function ActiveIndicator() {
  return <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary" />;
}

/**
 * Static icon-only left rail (Zendesk/Kustomer style).
 * Always visible, never expands. Logo on top, role-specific tabs in the
 * middle, account actions (theme, settings/avatar, logout) at the bottom.
 */
export function AppSidebar({
  tabs,
  activeTab,
  onTabChange,
  onLogout,
  onOpenSettings,
  settingsActive = false,
  avatarUrl,
  username = "",
}: AppSidebarProps) {
  const { theme, setTheme } = useTheme();

  return (
    <aside className="fixed inset-y-0 left-0 z-50 flex w-14 flex-col bg-background border-r border-border/60">
      {/* Logo */}
      <div className="relative group flex h-12 shrink-0 items-center justify-center border-b border-border/60">
        <div className="flex h-7 w-7 items-center justify-center rounded bg-foreground">
          <span className="text-xs font-bold text-background">ZD</span>
        </div>
        <RailTooltip label="ZeroDown Hub" />
      </div>

      {/* Tabs */}
      <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto py-3">
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <div key={tab.id} className="relative group flex w-full justify-center">
              {isActive && <ActiveIndicator />}
              <button
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex h-10 w-10 items-center justify-center rounded-md transition-colors ${
                  isActive
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <tab.icon className="h-5 w-5" />
                {(tab.badge ?? 0) > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-background" />
                )}
              </button>
              <RailTooltip label={(tab.badge ?? 0) > 0 ? `${tab.label} (${tab.badge})` : tab.label} />
            </div>
          );
        })}
      </nav>

      {/* Bottom actions */}
      <div className="flex shrink-0 flex-col items-center gap-1 border-t border-border/60 py-3">
        <div className="relative group flex w-full justify-center">
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label="Toggle theme"
            className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground"
          >
            <Sun className="h-5 w-5 dark:hidden" />
            <Moon className="hidden h-5 w-5 dark:block" />
          </button>
          <RailTooltip label="Toggle theme" />
        </div>

        <div className="relative group flex w-full justify-center">
          {settingsActive && <ActiveIndicator />}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors ${
              settingsActive ? 'bg-accent' : 'hover:bg-accent/50'
            }`}
          >
            <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded bg-accent border border-border text-[10px] font-semibold text-foreground/90">
              {avatarUrl
                ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                : getInitials(username)}
            </span>
          </button>
          <RailTooltip label="Settings" />
        </div>

        <div className="relative group flex w-full justify-center">
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-400/10 hover:text-red-400"
          >
            <LogOut className="h-5 w-5" />
          </button>
          <RailTooltip label="Log Out" />
        </div>
      </div>
    </aside>
  );
}
