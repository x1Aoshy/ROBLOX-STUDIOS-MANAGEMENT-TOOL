import { supabase } from './supabase';
import {
  TimelineEvent, createTimelineId,
  UserProfile, Task, BugReport, ChatMessage,
} from './types';

// --- SEGURIDAD Y USUARIOS ---
export const fetchUsers = async (): Promise<UserProfile[]> => {
  const { data } = await supabase.from('users').select('*').order('username', { ascending: true });
  // Never let credential material reach component state / the DOM.
  // NOTE: the real fix is RLS + dropping the plaintext column; see SECURITY.md.
  return (data || []).map(({ password, ...u }: UserProfile) => u);
};

// Privileged user mutations now route through /api/admin/users, which verifies
// the caller is an Admin server-side and executes with the service role (so RLS
// can lock these tables down — see SECURITY.md #2 and supabase/migrations).
// If the route is not configured (no SUPABASE_SERVICE_ROLE_KEY -> 503) or it
// fails, we fall back to the legacy direct anon path so the app keeps working
// PRE-migration. Signatures are unchanged; only the implementations moved.

// Returns true if the server route handled it, false to signal "use fallback".
const adminUsersRequest = async (
  method: 'POST' | 'PATCH' | 'DELETE',
  payload: unknown
): Promise<{ handled: boolean; json: any }> => {
  try {
    const res = await fetch('/api/admin/users', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status === 503) {
      // not_configured -> degrade to the anon path
      return { handled: false, json: null };
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      console.error(`admin users ${method} failed (${res.status}):`, json?.error);
      return { handled: false, json: null };
    }
    return { handled: true, json };
  } catch (err) {
    console.warn(`admin users ${method} request errored, falling back:`, err);
    return { handled: false, json: null };
  }
};

export const createUserDB = async (newUser: Partial<UserProfile>): Promise<UserProfile | null> => {
  const { handled, json } = await adminUsersRequest('POST', { user: newUser });
  if (handled) return (json?.user as UserProfile) ?? null;

  // Fallback (pre-RLS): direct anon insert.
  const { data, error } = await supabase.from('users').insert([newUser]).select();
  if (error) console.error("Error creating user:", error);
  return data ? data[0] : null;
};

export const updateUserDB = async (id: string, updates: Partial<UserProfile>): Promise<void> => {
  const { handled } = await adminUsersRequest('PATCH', { id, updates });
  if (handled) return;

  // Fallback (pre-RLS): direct anon update.
  const { error } = await supabase.from('users').update(updates).eq('id', id);
  if (error) console.error("Error updating user:", error);
};

export const deleteUserDB = async (id: string): Promise<void> => {
  const { handled } = await adminUsersRequest('DELETE', { id });
  if (handled) return;

  // Fallback (pre-RLS): direct anon delete (tasks first, then the user row).
  await supabase.from('tasks').delete().eq('devId', id);
  const { error } = await supabase.from('users').delete().eq('id', id);
  if (error) console.error("Error deleting user:", error);
};

// --- TAREAS ---
export const fetchTasks = async (): Promise<Task[]> => {
  const { data } = await supabase.from('tasks').select('*').order('id', { ascending: false });
  return data || [];
};

export const updateTaskDB = async (taskId: number, updates: Partial<Task>): Promise<void> => {
  const { error } = await supabase.from('tasks').update(updates).eq('id', taskId);
  if (error) console.error("Error updating task:", error);
};

export const createTaskDB = async (newTask: Partial<Task>): Promise<Task | null> => {
  const { data, error } = await supabase.from('tasks').insert([newTask]).select();
  if (error) console.error("Error creating task:", error);
  return data ? data[0] : null;
};

// --- QUEUE SYSTEM HELPERS ---

export const addTimelineEvent = async (
  taskId: number,
  currentTimeline: TimelineEvent[],
  event: Omit<TimelineEvent, 'id' | 'createdAt'>
): Promise<TimelineEvent> => {
  const fullEvent: TimelineEvent = {
    ...event,
    id: createTimelineId(),
    createdAt: new Date().toISOString(),
  };
  const updated = [...(currentTimeline || []), fullEvent];
  await updateTaskDB(taskId, { timeline: updated });
  return fullEvent;
};

export const claimTask = async (
  taskId: number,
  userId: string,
  userName: string,
  userRole: string,
  currentTimeline: TimelineEvent[]
) => {
  const evt: TimelineEvent = {
    id: createTimelineId(),
    type: 'assignment',
    actor: userId,
    actorName: userName,
    actorRole: userRole,
    content: `${userName} claimed this ticket`,
    createdAt: new Date().toISOString(),
  };
  const updated = [...(currentTimeline || []), evt];
  await updateTaskDB(taskId, { devId: userId, status: 'Open', timeline: updated });
  return evt;
};

export const updateTaskStatus = async (
  taskId: number,
  newStatus: string,
  actor: { id: string; name: string; role: string },
  currentTimeline: TimelineEvent[],
  oldStatus: string
) => {
  const evt: TimelineEvent = {
    id: createTimelineId(),
    type: 'status_change',
    actor: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    content: `Status changed from ${oldStatus} to ${newStatus}`,
    metadata: { oldStatus, newStatus },
    createdAt: new Date().toISOString(),
  };
  const updated = [...(currentTimeline || []), evt];
  const taskUpdates: Partial<Task> = { status: newStatus, timeline: updated };
  await updateTaskDB(taskId, taskUpdates);
  return evt;
};

// --- CHAT EN TIEMPO REAL (WEBSOCKETS) ---
export const fetchMessages = async (): Promise<ChatMessage[]> => {
  // Traemos los últimos 50 mensajes del servidor
  const { data } = await supabase.from('messages').select('*').order('createdAt', { ascending: false }).limit(50);
  return data ? data.reverse() : [];
};

export const sendMessageDB = async (message: Partial<ChatMessage>): Promise<ChatMessage | null> => {
  const { data, error } = await supabase.from('messages').insert([message]).select();
  if (error) console.error("Error sending message:", error);
  return data ? data[0] : null;
};

export const deleteMessageDB = async (messageId: string | number): Promise<void> => {
  const { error } = await supabase.from('messages').update({ text: 'This message was deleted', imageUrl: null }).eq('id', messageId);
  if (error) console.error("Error deleting message:", error);
};

// --- BUG REPORTS ---
export const fetchBugReports = async (): Promise<BugReport[]> => {
  const { data, error } = await supabase.from('bug_reports').select('*');
  if (error) console.error("Error fetching bugs:", error);
  const arr: BugReport[] = data || [];
  return arr.map((b) => ({
    ...b,
    reporterId: b.reporterId || b.reporterid,
    adminComment: b.adminComment || b.admincomment,
    adminId: b.adminId || b.adminid,
    // Cast: legacy rows may genuinely lack both columns at runtime, but the
    // shared type keeps createdAt required for the pages' unguarded Date math.
    createdAt: (b.createdAt || b.createdat) as string
  })).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
};

export const createBugReport = async (report: Partial<BugReport>): Promise<BugReport | null> => {
  const payload = { ...report, reporterid: report.reporterId };
  delete payload.reporterId;
  const { data, error } = await supabase.from('bug_reports').insert([payload]).select();
  if (error) console.error("Error creating bug report:", error);
  if (data && data[0]) {
    const b: BugReport = data[0];
    return { ...b, reporterId: b.reporterId || b.reporterid, adminComment: b.adminComment || b.admincomment, createdAt: (b.createdAt || b.createdat) as string };
  }
  return null;
};

export const updateBugReport = async (id: number, updates: Partial<BugReport>): Promise<void> => {
  const payload = { ...updates };
  if (updates.status) payload.status = updates.status;
  if (updates.adminComment !== undefined) {
    payload.admincomment = updates.adminComment;
    delete payload.adminComment;
  }
  if (updates.adminId !== undefined) {
    payload.adminid = updates.adminId;
    delete payload.adminId;
  }
  const { error } = await supabase.from('bug_reports').update(payload).eq('id', id);
  if (error) console.error("Error updating bug report:", error);
};

export const deleteBugReport = async (id: number) => {
  const { error } = await supabase.from('bug_reports').delete().eq('id', id);
  if (error) console.error("Error deleting bug report:", error);
};

// --- STORAGE ---
/**
 * Upload validation (SECURITY.md #6).
 *
 * `.svg` and `.html` are deliberately absent. Both are active content: an SVG
 * can carry <script>, and either one opened in a new tab executes on the storage
 * origin. Everything here is a format the browser renders inertly.
 */
const ALLOWED_UPLOAD_TYPES: Record<string, string[]> = {
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/gif': ['gif'],
  'image/webp': ['webp'],
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
};

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/**
 * Leading bytes for each accepted format.
 *
 * The MIME type and the extension both come from the client and are trivially
 * spoofed — renaming `payload.html` to `pic.png` defeats a check that trusts
 * either. Reading the actual header is what makes the allowlist mean something.
 */
const MAGIC_BYTES: { type: string; offset: number; bytes: number[] }[] = [
  { type: 'image/png', offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] },
  { type: 'image/jpeg', offset: 0, bytes: [0xff, 0xd8, 0xff] },
  { type: 'image/gif', offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] },
  // WEBP and MP4 share a container shape: a fixed tag a few bytes in.
  { type: 'image/webp', offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
  { type: 'video/mp4', offset: 4, bytes: [0x66, 0x74, 0x79, 0x70] },
];

async function sniffedTypeMatches(file: File, declaredType: string): Promise<boolean> {
  // WEBM is a Matroska container; its EBML header is generic enough that the
  // extension + MIME check carries it.
  if (declaredType === 'video/webm') return true;

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer());

  return MAGIC_BYTES.some(
    (sig) =>
      sig.type === declaredType &&
      sig.bytes.every((byte, i) => header[sig.offset + i] === byte)
  );
}

/**
 * Uploads a file to the `task-files` bucket, or returns null with a console
 * error if it fails validation.
 *
 * RESIDUAL RISK: this runs in the browser, so it protects the app's own upload
 * paths but not a caller that talks to Supabase Storage directly with the anon
 * key. Closing that needs a Storage policy (or a server route holding the
 * service role) — tracked in SECURITY.md #6.
 */
export const uploadFileToStorage = async (file: File, folder: string = 'uploads') => {
  try {
    if (file.size === 0) {
      console.error('Upload rejected: empty file.');
      return null;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      console.error(`Upload rejected: ${file.size} bytes exceeds the ${MAX_UPLOAD_BYTES} byte limit.`);
      return null;
    }

    const declaredType = (file.type || '').toLowerCase();
    const allowedExts = ALLOWED_UPLOAD_TYPES[declaredType];
    if (!allowedExts) {
      console.error(`Upload rejected: content type "${file.type}" is not allowed.`);
      return null;
    }

    const fileExt = (file.name.split('.').pop() || '').toLowerCase();
    if (!allowedExts.includes(fileExt)) {
      console.error(`Upload rejected: extension ".${fileExt}" does not match ${declaredType}.`);
      return null;
    }

    if (!(await sniffedTypeMatches(file, declaredType))) {
      console.error(`Upload rejected: file contents do not look like ${declaredType}.`);
      return null;
    }

    const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
    const filePath = `${folder}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('task-files')
      .upload(filePath, file, {
        // Pin the stored content type instead of letting it be inferred, and
        // never overwrite an existing object.
        contentType: declaredType,
        upsert: false,
      });

    if (uploadError) {
      console.error("Error uploading file:", uploadError.message);
      return null;
    }

    const { data } = supabase.storage.from('task-files').getPublicUrl(filePath);
    return data.publicUrl;
  } catch (error) {
    console.error("Storage Error:", error);
    return null;
  }
};

export const deleteFilesFromStorage = async (urls: string[]) => {
  try {
    const paths = urls.map(url => {
      const parts = url.split('/task-files/');
      return parts.length === 2 ? parts[1] : null;
    }).filter(Boolean) as string[];

    if (paths.length > 0) {
      const { error } = await supabase.storage.from('task-files').remove(paths);
      if (error) console.error("Error deleting files:", error.message);
    }
  } catch (error) {
    console.error("Storage Delete Error:", error);
  }
};