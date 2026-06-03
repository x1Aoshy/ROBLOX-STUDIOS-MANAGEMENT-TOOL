import { supabase } from './supabase';
import { TimelineEvent, createTimelineId } from './types';

// --- SEGURIDAD Y USUARIOS ---
export const loginUser = async (username: string, password: string) => {
  const { data, error } = await supabase.from('users').select('*').ilike('username', username).eq('password', password).maybeSingle();
  if (error) console.error("Error Supabase:", error.message);
  return { user: data, error };
};

export const fetchUsers = async () => {
  const { data } = await supabase.from('users').select('*').order('username', { ascending: true });
  return data || [];
};

export const createUserDB = async (newUser: any) => {
  const { data, error } = await supabase.from('users').insert([newUser]).select();
  if (error) console.error("Error creating user:", error);
  return data ? data[0] : null;
};

export const updateUserDB = async (id: string, updates: any) => {
  const { error } = await supabase.from('users').update(updates).eq('id', id);
  if (error) console.error("Error updating user:", error);
};

export const deleteUserDB = async (id: string) => {
  await supabase.from('tasks').delete().eq('devId', id);
  const { error } = await supabase.from('users').delete().eq('id', id);
  if (error) console.error("Error deleting user:", error);
};

// --- TAREAS ---
export const fetchTasks = async () => {
  const { data } = await supabase.from('tasks').select('*').order('id', { ascending: false });
  return data || [];
};

export const updateTaskDB = async (taskId: number, updates: any) => {
  const { error } = await supabase.from('tasks').update(updates).eq('id', taskId);
  if (error) console.error("Error updating task:", error);
};

export const createTaskDB = async (newTask: any) => {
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
  const taskUpdates: any = { status: newStatus, timeline: updated };
  
  // Set snoozedUntil for Snoozed status (24h auto-unsnooze)
  if (newStatus === 'Snoozed') {
    taskUpdates.snoozedUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  } else {
    taskUpdates.snoozedUntil = null;
  }
  
  await updateTaskDB(taskId, taskUpdates);
  return evt;
};

// --- CHAT EN TIEMPO REAL (WEBSOCKETS) ---
export const fetchMessages = async () => {
  // Traemos los últimos 50 mensajes del servidor
  const { data } = await supabase.from('messages').select('*').order('createdAt', { ascending: false }).limit(50);
  return data ? data.reverse() : [];
};

export const sendMessageDB = async (message: any) => {
  const { data, error } = await supabase.from('messages').insert([message]).select();
  if (error) console.error("Error sending message:", error);
  return data ? data[0] : null;
};

export const deleteMessageDB = async (messageId: string | number) => {
  const { error } = await supabase.from('messages').update({ text: 'This message was deleted', imageUrl: null }).eq('id', messageId);
  if (error) console.error("Error deleting message:", error);
};

// --- BUG REPORTS ---
export const fetchBugReports = async () => {
  const { data, error } = await supabase.from('bug_reports').select('*');
  if (error) console.error("Error fetching bugs:", error);
  const arr = data || [];
  return arr.map((b: any) => ({
    ...b,
    reporterId: b.reporterId || b.reporterid,
    adminComment: b.adminComment || b.admincomment,
    adminId: b.adminId || b.adminid,
    createdAt: b.createdAt || b.createdat
  })).sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
};

export const createBugReport = async (report: any) => {
  const payload = { ...report, reporterid: report.reporterId };
  delete payload.reporterId;
  const { data, error } = await supabase.from('bug_reports').insert([payload]).select();
  if (error) console.error("Error creating bug report:", error);
  if (data && data[0]) {
    const b = data[0];
    return { ...b, reporterId: b.reporterId || b.reporterid, adminComment: b.adminComment || b.admincomment, createdAt: b.createdAt || b.createdat };
  }
  return null;
};

export const updateBugReport = async (id: number, updates: any) => {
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
export const uploadFileToStorage = async (file: File, folder: string = 'uploads') => {
  try {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
    const filePath = `${folder}/${fileName}`;

    const { error: uploadError } = await supabase.storage.from('task-files').upload(filePath, file);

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