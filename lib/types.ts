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
