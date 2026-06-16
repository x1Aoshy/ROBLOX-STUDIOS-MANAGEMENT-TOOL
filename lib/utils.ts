import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Two-letter initials from a name; splits on whitespace/underscore. */
export function getInitials(name?: string | null): string {
  if (!name) return "U"
  const parts = name.trim().split(/[\s_]+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name.substring(0, 2).toUpperCase()
}

/** Compact relative time ("now", "5m", "3h", "2d", "4mo"). */
export function timeAgo(dateStr?: string | null): string {
  if (!dateStr) return ""
  const then = new Date(dateStr).getTime()
  if (isNaN(then)) return ""
  const mins = Math.floor((Date.now() - then) / 60000)
  if (mins < 1) return "now"
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d`
  return `${Math.floor(days / 30)}mo`
}

/**
 * Resolve a user's avatar URL by display name. Reads the legacy snake_case
 * `avatar_url` field present on some rows; returns null when absent.
 */
export function getAvatar(name: string, usersList: { username?: string; avatar_url?: string | null; avatarUrl?: string | null }[]): string | null {
  const u = usersList.find(x => x.username === name)
  return u?.avatar_url || u?.avatarUrl || null
}

