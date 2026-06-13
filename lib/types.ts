// --- Core Entity Types ---

/** Presence status used by the realtime sync hook and the sidebar rail. */
export type PresenceStatus = 'online' | 'dnd' | 'snooze';

/**
 * Row from the `users` table.
 * Named UserProfile (not User) to avoid clashing with the `User` type
 * exported by @supabase/supabase-js.
 *
 * `avatarUrl`/`avatarurl` deliberately omit `null` from their type: pages
 * render `u.avatarUrl || u.avatarurl` straight into `<img src>`, which only
 * accepts `string | undefined`. Runtime nulls still behave correctly since
 * the properties are optional.
 */
export interface UserProfile {
  id: string;
  auth_id?: string | null;
  username: string;
  /** Stripped out by fetchUsers(); only present on raw rows / create payloads. */
  password?: string;
  role: string;
  avatarUrl?: string;
  adminNotes?: string | null;
  email?: string | null;
  is_first_login?: boolean | null;
  /** Legacy lowercase column still present on some rows. */
  avatarurl?: string;
}

/** Attachment stored in tasks' devFiles/adminFiles and bug reports' files. */
export interface TaskFile {
  name: string;
  type: 'video' | 'file';
  url: string;
}

/** Row from the `tasks` table. */
export interface Task {
  id: number;
  title: string;
  description?: string | null;
  devId?: string | null;
  priority?: string;
  status: string;
  dueDate?: string | null;
  feedback?: string | null;
  /** Either a plain legacy message or a JSON-serialized TimelineEvent[]. */
  progressMessage?: string | null;
  devFiles?: TaskFile[] | null;
  adminFiles?: TaskFile[] | null;
  timeline?: TimelineEvent[] | null;
  /**
   * Required (not optional) on purpose: pages call `new Date(t.createdAt)`
   * unguarded, which would not compile against `string | undefined`.
   */
  createdAt: string;
  updatedAt?: string;
}

/** Row from the `bug_reports` table (camelCase view after lib/db.ts mapping). */
export interface BugReport {
  id: number;
  title: string;
  description?: string | null;
  type?: 'Bug' | 'Feedback' | string;
  status: string;
  reporterId?: string | null;
  severity?: string | null;
  platform?: string | null;
  files?: TaskFile[] | null;
  adminComment?: string | null;
  adminId?: string | null;
  /**
   * Required (not optional) on purpose: pages call `new Date(b.createdAt)`
   * unguarded, which would not compile against `string | undefined`.
   */
  createdAt: string;
  // Legacy lowercase columns: raw Postgres rows arrive with these names and
  // lib/db.ts / useRealtimeSync map them onto the camelCase fields above.
  reporterid?: string | null;
  admincomment?: string | null;
  adminid?: string | null;
  createdat?: string;
}

/** Row from the `messages` table. */
export interface ChatMessage {
  id: number;
  senderId: string;
  senderName: string;
  senderRole: string;
  text?: string | null;
  /** 'global' for the team channel, a user id for DMs. */
  receiverId?: string | null;
  imageUrl?: string | null;
  reactions?: Record<string, number> | null;
  createdAt?: string;
}

// --- Queue System Types ---

export type TicketStatus = 'Open' | 'Waiting Approval' | 'Snoozed' | 'Done';

export type QueueType = 'my_inbox' | 'waiting_test' | 'bugs' | 'solved';

export interface TimelineEvent {
  id: string;
  type: 'message' | 'status_change' | 'file_upload' | 'assignment' | 'system';
  actor: string;       // userId
  actorName: string;
  actorRole: string;
  content: string;
  metadata?: {
    oldStatus?: string;
    newStatus?: string;
    files?: { name: string; type: string; url: string }[];
    fileName?: string;
    fileUrl?: string;
  };
  createdAt: string;
}

export interface Ticket {
  id: number;
  title: string;
  description: string;
  devId: string | null;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  status: TicketStatus;
  dueDate: string;
  feedback: string;
  progressMessage: string;
  devFiles: { name: string; type: string; url: string }[];
  adminFiles: { name: string; type: string; url: string }[];
  timeline: TimelineEvent[];
  snoozedUntil?: string | null;
  createdAt?: string;
}

// Map legacy statuses to new queue statuses
export function mapLegacyStatus(status: string): TicketStatus {
  switch (status) {
    case 'Todo':
    case 'In Progress':
    case 'Needs Revision':
      return 'Open';
    case 'In Review':
    case 'Waiting on Test':
      return 'Waiting Approval';
    case 'Completed':
    case 'Done':
    case 'Solved':
      return 'Done';
    default:
      // Already a new status or unknown
      if (['Open', 'Waiting Approval', 'Snoozed', 'Done'].includes(status)) {
        return status as TicketStatus;
      }
      return 'Open';
  }
}

// Generate unique timeline event ID
export function createTimelineId(): string {
  return `evt_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}
