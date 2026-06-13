"use client"

import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, HelpCircle, LogOut, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PresenceStatus } from '@/lib/types';

export type BadgeVariant = 'red' | 'amber' | 'split';

export interface SidebarTab {
  id: string;
  icon: LucideIcon;
  label: string;
  /** Numeric badge count — rendered as a small dot when > 0 (count is shown in the tooltip). */
  badge?: number;
  /** Dot color semantics: 'red' (urgent), 'amber' (pending verification), 'split' (both). Defaults to 'red'. */
  badgeVariant?: BadgeVariant | null;
}

export interface RailNotification {
  id: string | number;
  title: string;
  description?: string;
  createdAt?: string | number;
  read?: boolean;
}

// Canonical definition now lives in lib/types; re-exported so existing
// imports from this module keep working.
export type { PresenceStatus };

interface AppSidebarProps {
  tabs: SidebarTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onLogout: () => void;
  onOpenSettings: () => void;
  settingsActive?: boolean;
  avatarUrl?: string | null;
  username?: string;
  /** Role/title shown in the profile menu header. */
  role?: string;
  /** Current presence status ('online' | 'dnd' | 'snooze'). */
  myStatus?: string;
  /** Called when the user picks a presence status from the profile menu. */
  onUpdateStatus?: (status: PresenceStatus) => void;
  /** Notification list rendered in the rail-anchored bell popover. */
  notifications?: RailNotification[];
  onMarkAllNotificationsRead?: () => void;
  onNotificationClick?: (id: RailNotification['id']) => void;
  /**
   * Launches the role-specific interactive tutorial. When provided, a help
   * button is shown in the rail (replacing the old theme toggle, which now
   * lives in Settings). Omit it for roles without a tour (e.g. Admin).
   */
  onStartTutorial?: () => void;
}

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

const STATUS_OPTIONS: { value: PresenceStatus; label: string; dot: string }[] = [
  { value: 'online', label: 'Online', dot: 'bg-green-500' },
  { value: 'dnd', label: 'Do Not Disturb', dot: 'bg-red-500' },
  { value: 'snooze', label: 'Away', dot: 'bg-yellow-500' },
];

const statusDotColor = (status?: string) =>
  status === 'online' ? 'bg-green-500' :
  status === 'dnd' ? 'bg-red-500' :
  status === 'snooze' ? 'bg-yellow-500' :
  'bg-zinc-500/40';

/** Minimal tooltip shown to the right of a rail icon on hover (pure CSS). */
function RailTooltip({ label }: { label: string }) {
  return (
    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-x-0.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs font-medium text-popover-foreground opacity-0 shadow-md transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100">
      {label}
    </span>
  );
}

/** Small status dot badge on a tab icon. 'split' is half red / half amber (both kinds present). */
function TabBadgeDot({ variant }: { variant: BadgeVariant }) {
  const base = "absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-background";
  if (variant === 'split') {
    return (
      <span
        className={base}
        style={{ background: 'linear-gradient(90deg, #ef4444 50%, #f59e0b 50%)' }}
      />
    );
  }
  return <span className={`${base} ${variant === 'amber' ? 'bg-amber-500' : 'bg-red-500'}`} />;
}

/** 2px active indicator pinned to the left edge of the rail. */
function ActiveIndicator() {
  return <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary" />;
}

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Static icon-only left rail (Zendesk/Kustomer style).
 * Always visible, never expands. Logo on top, role-specific tabs in the
 * middle, account actions (theme, notifications, profile, logout) at the bottom.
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
  role = "",
  myStatus,
  onUpdateStatus,
  notifications = [],
  onMarkAllNotificationsRead,
  onNotificationClick,
  onStartTutorial,
}: AppSidebarProps) {
  const [openPopover, setOpenPopover] = useState<'notifications' | 'profile' | null>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Close popovers on outside click (mousedown) and Escape.
  useEffect(() => {
    if (!openPopover) return;
    const handleMouseDown = (e: MouseEvent) => {
      const container = openPopover === 'notifications' ? bellRef.current : profileRef.current;
      if (container && !container.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPopover]);

  const unreadCount = notifications.filter(n => !n.read).length;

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
      <nav className="flex flex-1 flex-col items-center gap-1 py-3">
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          const showDot = (tab.badge ?? 0) > 0;
          return (
            <div key={tab.id} className="relative group flex w-full justify-center">
              {isActive && <ActiveIndicator />}
              <button
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex h-10 w-10 items-center justify-center rounded-md transition-colors ${focusRing} ${
                  isActive
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <tab.icon className="h-5 w-5" />
                {showDot && <TabBadgeDot variant={tab.badgeVariant ?? 'red'} />}
              </button>
              <RailTooltip label={showDot ? `${tab.label} (${tab.badge})` : tab.label} />
            </div>
          );
        })}
      </nav>

      {/* Bottom actions */}
      <div className="flex shrink-0 flex-col items-center gap-1 border-t border-border/60 py-3">
        {/* Interactive tutorial (only for roles that have a tour) */}
        {onStartTutorial && (
          <div className="relative group flex w-full justify-center">
            <button
              type="button"
              onClick={onStartTutorial}
              aria-label="Start tutorial"
              className={`flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground ${focusRing}`}
            >
              <HelpCircle className="h-5 w-5" />
            </button>
            <RailTooltip label="Start tutorial" />
          </div>
        )}

        {/* Notifications */}
        <div ref={bellRef} className="relative group flex w-full justify-center">
          <button
            type="button"
            onClick={() => setOpenPopover(p => p === 'notifications' ? null : 'notifications')}
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
            aria-haspopup="dialog"
            aria-expanded={openPopover === 'notifications'}
            className={`relative flex h-10 w-10 items-center justify-center rounded-md transition-colors ${focusRing} ${
              openPopover === 'notifications'
                ? 'bg-accent text-foreground'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
            }`}
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-background" />
            )}
          </button>
          {openPopover !== 'notifications' && (
            <RailTooltip label={unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications'} />
          )}

          {openPopover === 'notifications' && (
            <div
              role="dialog"
              aria-label="Notifications"
              className="absolute bottom-0 left-full z-50 ml-2 w-80 rounded-md border border-border bg-popover shadow-md"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <span className="text-sm font-semibold text-popover-foreground">System Alerts</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className={`text-[10px] font-semibold text-muted-foreground hover:text-foreground hover:underline rounded ${focusRing}`}
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 divide-y divide-border/50 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                    No recent alerts!
                  </div>
                ) : (
                  notifications.map(n => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onNotificationClick?.(n.id);
                        setOpenPopover(null);
                      }}
                      className={`block w-full px-4 py-3 text-left transition-colors ${focusRing} ${
                        n.read ? 'bg-transparent hover:bg-accent/30' : 'bg-accent/30 hover:bg-accent/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <p className={`text-xs font-semibold ${n.read ? 'text-popover-foreground/80' : 'text-popover-foreground'}`}>{n.title}</p>
                        {!n.read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />}
                      </div>
                      {n.description && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">{n.description}</p>
                      )}
                      {n.createdAt && (
                        <span className="mt-1 block text-[9px] text-muted-foreground/60">{new Date(n.createdAt).toLocaleTimeString()}</span>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile / status menu */}
        <div ref={profileRef} className="relative group flex w-full justify-center">
          {settingsActive && <ActiveIndicator />}
          <button
            type="button"
            onClick={() => setOpenPopover(p => p === 'profile' ? null : 'profile')}
            aria-label="Account menu"
            aria-haspopup="menu"
            aria-expanded={openPopover === 'profile'}
            className={`relative flex h-10 w-10 items-center justify-center rounded-md transition-colors ${focusRing} ${
              settingsActive || openPopover === 'profile' ? 'bg-accent' : 'hover:bg-accent/50'
            }`}
          >
            <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded bg-accent border border-border text-[10px] font-semibold text-foreground/90">
              {avatarUrl
                ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                : getInitials(username)}
            </span>
            {/* Current presence dot, pinned to the avatar corner */}
            <span className={`absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full border-2 border-background ${statusDotColor(myStatus)}`} />
          </button>
          {openPopover !== 'profile' && <RailTooltip label={username || 'Account'} />}

          {openPopover === 'profile' && (
            <div
              role="menu"
              aria-label="Account"
              className="absolute bottom-0 left-full z-50 ml-2 w-56 rounded-md border border-border bg-popover py-1 shadow-md"
            >
              <div className="border-b border-border px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-popover-foreground">{username}</p>
                {role && <p className="truncate text-xs capitalize text-muted-foreground">{role}</p>}
              </div>

              <div className="border-b border-border px-1.5 py-1">
                <p className="px-1.5 pb-1 pt-1.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Status
                </p>
                {STATUS_OPTIONS.map(option => {
                  const isCurrent = myStatus === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isCurrent}
                      onClick={() => onUpdateStatus?.(option.value)}
                      className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors hover:bg-accent ${focusRing} ${
                        isCurrent ? 'text-popover-foreground font-medium' : 'text-popover-foreground/80'
                      }`}
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ${option.dot}`} />
                      <span className="flex-1 text-left">{option.label}</span>
                      {isCurrent && <Check className="h-3.5 w-3.5 text-muted-foreground" />}
                    </button>
                  );
                })}
              </div>

              <div className="px-1.5 py-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenSettings();
                    setOpenPopover(null);
                  }}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-popover-foreground/80 transition-colors hover:bg-accent hover:text-popover-foreground ${focusRing}`}
                >
                  <Settings className="h-3.5 w-3.5" /> Settings
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Logout */}
        <div className="relative group flex w-full justify-center">
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            className={`flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-400/10 hover:text-red-400 ${focusRing}`}
          >
            <LogOut className="h-5 w-5" />
          </button>
          <RailTooltip label="Log Out" />
        </div>
      </div>
    </aside>
  );
}
