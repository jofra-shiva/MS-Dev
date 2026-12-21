import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  increment,
  writeBatch,
  arrayUnion,
  arrayRemove,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './config';
import { Project, Task, ActivityLog, ActivityType, Comment } from '@/types';
import { sendProjectSystemMessage } from './chat';

function toIsoDate(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

/**
 * Non-blocking fire-and-forget notification trigger.
 * Never passes recipient emails from the client and never blocks task creation/updates
 * if the email provider is temporarily unavailable or unconfigured.
 */
function triggerTaskEmailEvent(payload: {
  projectId: string;
  taskId: string;
  event: 'created' | 'reassigned' | 'due_date_changed' | 'completed' | 'approved' | 'overdue';
  previousAssigneeId?: string | null;
  previousDueDate?: string | null;
  eventNonce?: string;
}) {
  if (typeof window === 'undefined') return;
  (async () => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const currentUser = auth?.currentUser;
      if (currentUser) {
        const token = await currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }
      await fetch('/api/notifications/task-event', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('[TaskEmail] Background notification dispatch skipped:', err);
    }
  })();
}

/**
 * Non-blocking authenticated call to the centralized server notification engine.
 * Routes notifications through Firebase Admin SDK so Firestore security rules remain
 * strictly locked to the recipient owner (eliminating cross-user permission-denied).
 */
export function triggerInAppNotificationEvent(payload: {
  event:
    | 'task_created'
    | 'task_assigned'
    | 'task_reassigned'
    | 'task_status_changed'
    | 'task_priority_changed'
    | 'task_due_date_changed'
    | 'task_completed'
    | 'task_reopened'
    | 'task_deleted'
    | 'task_comment'
    | 'task_move_request'
    | 'task_move_approved'
    | 'task_move_declined'
    | 'project_updated'
    | 'project_member_added'
    | 'project_member_removed'
    | 'project_completed'
    | 'project_invitation'
    | 'message_received'
    | 'meeting_scheduled'
    | 'meeting_updated'
    | 'meeting_cancelled';
  projectId?: string;
  taskId?: string;
  chatId?: string;
  meetingId?: string;
  recipientUserId?: string;
  recipientEmail?: string;
  title?: string;
  message?: string;
  metadata?: Record<string, unknown>;
  eventNonce?: string;
}) {
  if (typeof window === 'undefined') return;
  (async () => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const currentUser = auth?.currentUser;
      if (!currentUser) return;
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
      await fetch('/api/notifications/event', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('[Notifications] Background dispatch skipped:', err);
    }
  })();
}

// ─────────────────────────────────────────────
// PROJECTS
// ─────────────────────────────────────────────

export const createProject = async (
  data: Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'stats' | 'completionPercentage'>,
  userId: string
) => {
  const projectRef = doc(collection(db, 'projects'));
  const batch = writeBatch(db);

  batch.set(projectRef, {
    ...data,
    id: projectRef.id,
    completionPercentage: 0,
    stats: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, pendingTasks: 0, totalCommits: 0, totalMembers: 1 },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Add projectId to user's projectIds array
  batch.update(doc(db, 'users', userId), {
    projectIds: arrayUnion(projectRef.id),
  });

  await batch.commit();
  return projectRef.id;
};

export const getProject = async (projectId: string) => {
  const snap = await getDoc(doc(db, 'projects', projectId));
  return snap.exists() ? { ...snap.data(), id: snap.id } as Project : null;
};

export const updateProject = async (projectId: string, data: Partial<Project>) => {
  await updateDoc(doc(db, 'projects', projectId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

export const deleteProject = async (projectId: string) => {
  // Delete subcollections BEFORE deleting the project doc so Firestore rules
  // that call getProject(projectId) can still authorize the cleanup.
  const tasksSnap = await getDocs(collection(db, `projects/${projectId}/tasks`));
  for (const taskDoc of tasksSnap.docs) {
    try {
      const commentsSnap = await getDocs(
        collection(db, `projects/${projectId}/tasks/${taskDoc.id}/comments`)
      );
      for (const commentDoc of commentsSnap.docs) {
        await deleteDoc(commentDoc.ref).catch(() => {});
      }
    } catch {
      // Ignore comment cleanup failures (e.g. non-author comments)
    }
    await deleteDoc(taskDoc.ref).catch(() => {});
  }

  try {
    const meetingsSnap = await getDocs(collection(db, `projects/${projectId}/meetings`));
    for (const meetingDoc of meetingsSnap.docs) {
      await deleteDoc(meetingDoc.ref).catch(() => {});
    }
  } catch {
    // Non-critical cleanup
  }

  try {
    const invitesSnap = await getDocs(
      query(collection(db, 'invitations'), where('projectId', '==', projectId))
    );
    for (const inviteDoc of invitesSnap.docs) {
      await deleteDoc(inviteDoc.ref).catch(() => {});
    }
  } catch {
    // Non-critical cleanup
  }

  // Delete the project document itself (activity & github_events remain immutable per rules).
  await deleteDoc(doc(db, 'projects', projectId));
};

export const addCustomModule = async (projectId: string, moduleName: string) => {
  await updateDoc(doc(db, 'projects', projectId), {
    customModules: arrayUnion(moduleName),
  });
};

export const subscribeToProject = (
  projectId: string,
  callback: (project: Project) => void
): Unsubscribe => {
  return onSnapshot(
    doc(db, 'projects', projectId),
    (snap) => {
      if (snap.exists()) callback({ ...snap.data(), id: snap.id } as Project);
    },
    (err) => {
      console.warn(`[Firestore] Unable to subscribe to project ${projectId}:`, err.code, err.message);
    }
  );
};

export const subscribeToUserProjects = (
  userId: string,
  callback: (projects: Project[]) => void,
  _email?: string | null
): Unsubscribe => {
  void _email;
  const q = query(
    collection(db, 'projects'),
    where(`members.${userId}.role`, 'in', ['admin', 'member', 'viewer', 'task_assigner'])
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...d.data(), id: d.id } as Project)));
    },
    (err) => {
      console.warn('[Firestore] Unable to subscribe to user projects:', err.code, err.message);
      callback([]);
    }
  );
};

// ─────────────────────────────────────────────
// TASKS
// ─────────────────────────────────────────────

export async function createTask(projectId: string, data: Omit<Task, 'id' | 'projectId' | 'createdAt' | 'updatedAt' | 'completedAt' | 'ticketId'>) {
  const projectRef = doc(db, 'projects', projectId);
  const projectSnap = await getDoc(projectRef);
  const projectData = projectSnap.data();
  
  const reusableTokens: number[] = projectData?.stats?.reusableTokens || [];
  let tokenToReuse: number | null = null;
  let currentCount: number;

  if (reusableTokens.length > 0) {
    tokenToReuse = Math.min(...reusableTokens);
    currentCount = tokenToReuse;
  } else {
    currentCount = (projectData?.stats?.taskCounters?.token || 0) + 1;
  }
  
  const ticketId = `TOKEN-${currentCount}`;
  
  // Use a generic UUID or timestamp-based ID for the actual document ID to avoid conflicts 
  // if multiple users create tasks at the exact same millisecond. But for simplicity, we can use ticketId if conflicts are rare.
  // Let's use ticketId as the document ID for cleaner URLs.
  const taskId = ticketId;
  const ref = doc(db, 'projects', projectId, 'tasks', taskId);
  
  await setDoc(ref, {
    ...data,
    id: taskId,
    projectId,
    ticketId,
    meetingId: data.meetingId || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    completedAt: null
  });
  
  // Also increment project task count and the specific counter
  const updates: any = {
    'stats.totalTasks': increment(1),
    'stats.pendingTasks': increment(data.status === 'pending' ? 1 : 0),
    'stats.inProgressTasks': increment(data.status === 'in_progress' ? 1 : 0),
    'stats.testingTasks': increment(data.status === 'testing' ? 1 : 0),
    'stats.completedTasks': increment(data.status === 'completed' ? 1 : 0),
    updatedAt: serverTimestamp()
  };

  if (tokenToReuse !== null) {
    updates['stats.reusableTokens'] = arrayRemove(tokenToReuse);
  } else {
    updates['stats.taskCounters.token'] = increment(1);
  }

  await updateDoc(projectRef, updates);
  
  if (data.assigneeId) {
    await sendProjectSystemMessage(
      projectId, 
      'task_assignment', 
      `Assigned [Task: ${taskId}] to ${data.assigneeName}`, 
      { taskId, title: data.title, assigneeId: data.assigneeId, assigneeName: data.assigneeName },
      data.createdBy
    );
  }

  // Trigger automated email + real-time in-app notifications without blocking task creation
  triggerTaskEmailEvent({
    projectId,
    taskId,
    event: 'created',
  });

  if (data.assigneeId) {
    triggerInAppNotificationEvent({
      event: 'task_assigned',
      projectId,
      taskId,
      recipientUserId: data.assigneeId,
      title: `New task assigned: ${data.title}`,
      message: `Priority: ${data.priority}${data.dueDate ? ` · Due ${toIsoDate(data.dueDate)?.slice(0, 10) || ''}` : ''}`,
    });
  }

  return taskId;
}

export const updateTask = async (
  projectId: string,
  taskId: string,
  data: Partial<Task>
) => {
  const taskRef = doc(db, `projects/${projectId}/tasks/${taskId}`);
  const oldSnap = await getDoc(taskRef);
  const oldTask = oldSnap.exists() ? (oldSnap.data() as Task) : null;

  const updates: Record<string, unknown> = {
    ...data,
    updatedAt: serverTimestamp(),
  };
  if (data.status === 'completed' || data.status === 'deployed') {
    updates.completedAt = serverTimestamp();
    updates.progress = 100;
  } else if (data.status) {
    updates.completedAt = null;
    updates.completedBy = null;
  }
  await updateDoc(taskRef, updates);

  if (oldTask) {
    if (data.status && oldTask.status !== data.status) {
      const actorId = data.lastMovedBy?.uid || data.completedBy?.uid || undefined;
      await sendProjectSystemMessage(
        projectId,
        'task_update',
        `Moved [Task: ${taskId}] to ${data.status.replace('_', ' ')}`,
        { taskId, title: data.title || oldTask.title, from: oldTask.status, to: data.status },
        actorId
      );

      if (data.status === 'completed' || data.status === 'deployed') {
        triggerTaskEmailEvent({
          projectId,
          taskId,
          event: 'completed',
        });
        triggerInAppNotificationEvent({
          event: 'task_completed',
          projectId,
          taskId,
          recipientUserId: oldTask.assigneeId || undefined,
          title: `Task completed: ${oldTask.title}`,
          message: `Marked as ${data.status.replace('_', ' ')}.`,
        });
      } else if (oldTask.status === 'completed' || oldTask.status === 'deployed') {
        triggerInAppNotificationEvent({
          event: 'task_reopened',
          projectId,
          taskId,
          recipientUserId: oldTask.assigneeId || undefined,
          title: `Task reopened: ${oldTask.title}`,
          message: `Moved back to ${data.status.replace('_', ' ')}.`,
        });
      } else {
        triggerInAppNotificationEvent({
          event: 'task_status_changed',
          projectId,
          taskId,
          recipientUserId: oldTask.assigneeId || undefined,
          title: `Task status updated: ${oldTask.title}`,
          message: `Moved from ${oldTask.status.replace('_', ' ')} to ${data.status.replace('_', ' ')}.`,
        });
      }
    }

    if (data.priority && oldTask.priority !== data.priority) {
      triggerInAppNotificationEvent({
        event: 'task_priority_changed',
        projectId,
        taskId,
        recipientUserId: oldTask.assigneeId || undefined,
        title: `Task priority changed: ${oldTask.title}`,
        message: `Priority updated from ${oldTask.priority} to ${data.priority}.`,
      });
    }
    
    if (data.assigneeId !== undefined && oldTask.assigneeId !== data.assigneeId) {
      if (data.assigneeId) {
        await sendProjectSystemMessage(
          projectId,
          'task_assignment',
          `Reassigned [Task: ${taskId}] to ${data.assigneeName}`,
          { taskId, title: data.title || oldTask.title, assigneeId: data.assigneeId, assigneeName: data.assigneeName },
          data.lastMovedBy?.uid
        );
        triggerInAppNotificationEvent({
          event: 'task_reassigned',
          projectId,
          taskId,
          recipientUserId: data.assigneeId,
          title: `Task assigned to you: ${data.title || oldTask.title}`,
          message: `You were assigned to "${data.title || oldTask.title}".`,
        });
      }
      if (oldTask.assigneeId && oldTask.assigneeId !== data.assigneeId) {
        triggerInAppNotificationEvent({
          event: 'task_reassigned',
          projectId,
          taskId,
          recipientUserId: oldTask.assigneeId,
          title: `Task reassigned: ${data.title || oldTask.title}`,
          message: `"${data.title || oldTask.title}" is no longer assigned to you.`,
        });
      }

      triggerTaskEmailEvent({
        projectId,
        taskId,
        event: 'reassigned',
        previousAssigneeId: oldTask.assigneeId || null,
      });
    }

    if (data.dueDate !== undefined) {
      const prevDue = toIsoDate(oldTask.dueDate);
      const nextDue = toIsoDate(data.dueDate);
      if (prevDue !== nextDue) {
        triggerTaskEmailEvent({
          projectId,
          taskId,
          event: 'due_date_changed',
          previousDueDate: prevDue,
        });
        if (data.assigneeId || oldTask.assigneeId) {
          triggerInAppNotificationEvent({
            event: 'task_due_date_changed',
            projectId,
            taskId,
            recipientUserId: (data.assigneeId || oldTask.assigneeId) || undefined,
            title: `Due date updated: ${oldTask.title}`,
            message: nextDue ? `New due date: ${nextDue.slice(0, 10)}` : 'Due date was cleared.',
          });
        }
      }
    }
  }
};

export const deleteTask = async (projectId: string, taskId: string) => {
  if (taskId.startsWith('TOKEN-')) {
    const tokenNum = parseInt(taskId.replace('TOKEN-', ''), 10);
    if (!isNaN(tokenNum)) {
      await updateDoc(doc(db, 'projects', projectId), {
        'stats.reusableTokens': arrayUnion(tokenNum)
      });
    }
  }
  await deleteDoc(doc(db, `projects/${projectId}/tasks/${taskId}`));
};



export const subscribeToTasks = (
  projectId: string,
  callback: (tasks: Task[]) => void
): Unsubscribe => {
  const q = query(
    collection(db, `projects/${projectId}/tasks`),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...d.data(), id: d.id } as Task)));
    },
    (err) => {
      console.warn(`[Firestore] Unable to subscribe to tasks for project ${projectId}:`, err.code, err.message);
      callback([]);
    }
  );
};

export const requestTaskMovePermission = async (
  projectId: string,
  taskId: string,
  requesterId: string,
  requesterName: string,
  assigneeId: string,
  assigneeEmail?: string,
  taskTitle?: string
) => {
  const taskRef = doc(db, `projects/${projectId}/tasks/${taskId}`);
  await updateDoc(taskRef, {
    moveRequests: arrayUnion(requesterId)
  });

  // Create in-app notification via trusted server endpoint
  triggerInAppNotificationEvent({
    event: 'task_move_request',
    projectId,
    taskId,
    recipientUserId: assigneeId,
    title: 'Task Move Permission Requested',
    message: `${requesterName} wants to move your task "${taskTitle || 'Unknown'}". Please review and approve.`,
    metadata: {
      requesterId,
      requesterName,
      assigneeId,
      taskTitle: taskTitle || 'Unknown',
    },
  });

  // Send email if assigneeEmail is provided
  if (assigneeEmail) {
    try {
      await fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: assigneeEmail,
          subject: `Permission Request: Move Task`,
          html: `
            <div style="font-family: sans-serif; padding: 20px;">
              <h2>Permission Request</h2>
              <p><strong>${requesterName}</strong> has requested permission to move the task <strong>"${taskTitle || 'Unknown'}"</strong> which is currently assigned to you.</p>
              <p>Log in to your dashboard to approve or ignore this request.</p>
            </div>
          `
        })
      });
    } catch (e) {
      console.error('Failed to send permission email:', e);
    }
  }
};

export const approveTaskMovePermission = async (
  projectId: string,
  taskId: string,
  requesterId: string,
  taskTitle?: string
) => {
  const taskRef = doc(db, `projects/${projectId}/tasks/${taskId}`);
  await updateDoc(taskRef, {
    moveRequests: arrayRemove(requesterId),
    approvedMovers: arrayUnion(requesterId)
  });

  // Notify the requester via trusted server endpoint
  triggerInAppNotificationEvent({
    event: 'task_move_approved',
    projectId,
    taskId,
    recipientUserId: requesterId,
    title: 'Permission Granted',
    message: `You have been granted permission to move the task "${taskTitle || 'Unknown'}".`,
  });

  triggerTaskEmailEvent({
    projectId,
    taskId,
    event: 'approved',
  });
};

export const declineTaskMovePermission = async (
  projectId: string,
  taskId: string,
  requesterId: string,
  taskTitle?: string
) => {
  const taskRef = doc(db, `projects/${projectId}/tasks/${taskId}`);
  await updateDoc(taskRef, {
    moveRequests: arrayRemove(requesterId)
  });

  // Notify the requester via trusted server endpoint
  triggerInAppNotificationEvent({
    event: 'task_move_declined',
    projectId,
    taskId,
    recipientUserId: requesterId,
    title: 'Permission Declined',
    message: `Your request to move the task "${taskTitle || 'Unknown'}" was declined.`,
  });
};

export const getProjectModules = async (projectId: string): Promise<string[]> => {
  const snap = await getDocs(collection(db, `projects/${projectId}/tasks`));
  const modules = new Set<string>();
  snap.forEach((d) => {
    const m = d.data().module;
    if (m && typeof m === 'string' && m.trim()) modules.add(m.trim());
  });
  return Array.from(modules);
};

// ─────────────────────────────────────────────
// COMMENTS
// ─────────────────────────────────────────────

export const addComment = async (
  projectId: string,
  taskId: string,
  data: Omit<Comment, 'id' | 'createdAt'>
) => {
  await addDoc(collection(db, `projects/${projectId}/tasks/${taskId}/comments`), {
    ...data,
    createdAt: serverTimestamp(),
  });

  // Look up task assignee and fire real-time comment + @mention notifications
  try {
    const taskSnap = await getDoc(doc(db, `projects/${projectId}/tasks/${taskId}`));
    const taskData = taskSnap.exists() ? taskSnap.data() : null;
    triggerInAppNotificationEvent({
      event: 'task_comment',
      projectId,
      taskId,
      recipientUserId: taskData?.assigneeId || undefined,
      title: `New comment on ${taskData?.title || taskId}`,
      message: data.text,
    });
  } catch {
    // Non-blocking
  }
};

export const subscribeToComments = (
  projectId: string,
  taskId: string,
  callback: (comments: Comment[]) => void
): Unsubscribe => {
  const q = query(
    collection(db, `projects/${projectId}/tasks/${taskId}/comments`),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...d.data(), id: d.id } as Comment)));
    },
    (err) => {
      console.warn(`[Firestore] Unable to subscribe to comments for task ${taskId}:`, err.code, err.message);
      callback([]);
    }
  );
};

// ─────────────────────────────────────────────
// ACTIVITY
// ─────────────────────────────────────────────

export const logActivity = async (
  projectId: string,
  data: Omit<ActivityLog, 'id' | 'createdAt'>
) => {
  await addDoc(collection(db, `projects/${projectId}/activity`), {
    ...data,
    createdAt: serverTimestamp(),
  });
};

export const subscribeToActivity = (
  projectId: string,
  callback: (activity: ActivityLog[]) => void,
  maxItems = 50
): Unsubscribe => {
  const q = query(
    collection(db, `projects/${projectId}/activity`),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...d.data(), id: d.id } as ActivityLog)));
    },
    (err) => {
      console.warn(`[Firestore] Unable to subscribe to activity for project ${projectId}:`, err.code, err.message);
      callback([]);
    }
  );
};

// ─────────────────────────────────────────────
// NOTIFICATIONS
// ─────────────────────────────────────────────

export const createNotification = async (
  userId: string,
  data: {
    type: 'task_assigned' | 'task_completed' | 'deadline' | 'commit' | 'mention' | 'project_update' | 'task_move_request' | 'task_move_approved' | 'permission_request' | 'system_announcement';
    title: string;
    body: string;
    link?: string;
    projectId?: string;
    taskId?: string;
    metadata?: any;
  }
) => {
  // Route cross-user notifications through the trusted server endpoint
  const currentUid = auth?.currentUser?.uid;
  if (typeof window !== 'undefined' && currentUid && currentUid !== userId && data.projectId) {
    triggerInAppNotificationEvent({
      event: data.type === 'task_assigned' ? 'task_assigned' : data.type === 'task_completed' ? 'task_completed' : 'project_updated',
      projectId: data.projectId,
      taskId: data.taskId,
      recipientUserId: userId,
      title: data.title,
      message: data.body,
      metadata: data.metadata,
    });
    return;
  }
  await addDoc(collection(db, `notifications/${userId}/items`), {
    ...data,
    message: data.body,
    actionUrl: data.link || null,
    isRead: false,
    read: false,
    readAt: null,
    createdAt: serverTimestamp(),
  });
};

export const subscribeToNotifications = (
  userId: string,
  callback: (notifs: unknown[]) => void,
  limitCount = 50
): Unsubscribe => {
  const q = query(
    collection(db, `notifications/${userId}/items`),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
    },
    (err) => {
      console.warn(`[Firestore] Unable to subscribe to notifications for user ${userId}:`, err.code, err.message);
      callback([]);
    }
  );
};

export const markNotificationRead = async (userId: string, notifId: string) => {
  await updateDoc(doc(db, `notifications/${userId}/items/${notifId}`), {
    read: true,
    isRead: true,
    readAt: serverTimestamp(),
  });
};

export const markNotificationUnread = async (userId: string, notifId: string) => {
  await updateDoc(doc(db, `notifications/${userId}/items/${notifId}`), {
    read: false,
    isRead: false,
    readAt: null,
  });
};

export const markAllNotificationsRead = async (userId: string) => {
  const snap = await getDocs(collection(db, `notifications/${userId}/items`));
  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    const data = d.data();
    if (!data.read || !data.isRead) {
      batch.update(d.ref, { read: true, isRead: true, readAt: serverTimestamp() });
    }
  });
  await batch.commit();
};

export const deleteNotification = async (userId: string, notifId: string) => {
  await deleteDoc(doc(db, `notifications/${userId}/items/${notifId}`));
};

export const clearAllNotifications = async (userId: string) => {
  const snap = await getDocs(collection(db, `notifications/${userId}/items`));
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
};

// ─────────────────────────────────────────────
// MEMBERS / INVITATIONS
// ─────────────────────────────────────────────

export const inviteMember = async (
  projectId: string,
  projectName: string,
  email: string,
  role: 'member' | 'viewer' | 'task_assigner',
  invitedBy: string,
  invitedByName: string
) => {
  const invRef = doc(collection(db, 'invitations'));
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await setDoc(invRef, {
    id: invRef.id,
    projectId,
    projectName,
    invitedEmail: email,
    invitedBy,
    invitedByName,
    role,
    status: 'pending',
    createdAt: serverTimestamp(),
    expiresAt,
  });

  // Route cross-user notification through the trusted Admin SDK endpoint
  triggerInAppNotificationEvent({
    event: 'project_invitation',
    projectId,
    recipientEmail: email,
    title: 'New Project Invitation',
    message: `${invitedByName} invited you to join ${projectName}.`,
    eventNonce: invRef.id,
  });
};

export const subscribeToMyInvitations = (
  email: string,
  callback: (invitations: unknown[]) => void
): Unsubscribe => {
  const q = query(
    collection(db, 'invitations'),
    where('invitedEmail', '==', email),
    where('status', '==', 'pending')
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
    },
    (err) => {
      console.warn('[Firestore] Unable to subscribe to invitations:', err.code, err.message);
      callback([]);
    }
  );
};

export const getPendingInvitations = async (email: string) => {
  const q = query(
    collection(db, 'invitations'),
    where('invitedEmail', '==', email),
    where('status', '==', 'pending')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
};

export const acceptInvitation = async (
  invitationId: string,
  userId: string,
  displayName: string,
  photoURL: string,
  email: string
) => {
  const invSnap = await getDoc(doc(db, 'invitations', invitationId));
  if (!invSnap.exists()) throw new Error('Invitation not found');

  const inv = invSnap.data();
  const batch = writeBatch(db);

  // Add user to project members
  batch.update(doc(db, 'projects', inv.projectId), {
    [`members.${userId}`]: {
      role: inv.role,
      displayName,
      photoURL,
      email,
      joinedAt: serverTimestamp(),
    },
    'stats.totalMembers': increment(1),
  });

  // Add project to user's list
  batch.update(doc(db, 'users', userId), {
    projectIds: arrayUnion(inv.projectId),
  });

  // Mark invitation accepted
  batch.update(doc(db, 'invitations', invitationId), { status: 'accepted' });

  await batch.commit();
};

export const declineInvitation = async (invitationId: string) => {
  await updateDoc(doc(db, 'invitations', invitationId), { status: 'declined' });
};

// ============================================================
// Meetings (Subcollection under Project)
// ============================================================

export async function createMeeting(projectId: string, data: Omit<import('@/types').Meeting, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>) {
  const ref = doc(collection(db, 'projects', projectId, 'meetings'));
  await setDoc(ref, {
    ...data,
    id: ref.id,
    projectId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Notify all project members via trusted server endpoint
  triggerInAppNotificationEvent({
    event: 'meeting_scheduled',
    projectId,
    meetingId: ref.id,
    title: `Meeting scheduled: ${data.name}`,
    message: `A new meeting "${data.name}" has been scheduled.`,
  });

  // Send meeting invite to group chat
  await sendProjectSystemMessage(
    projectId,
    'meeting_invite',
    `Scheduled a meeting: ${data.name}`,
    { meetingId: ref.id, name: data.name, date: data.date, link: data.link, createdBy: data.createdBy, attendees: data.attendees },
    data.createdBy
  );

  return ref.id;
}

export async function updateMeeting(projectId: string, meetingId: string, data: Partial<import('@/types').Meeting>) {
  const ref = doc(db, 'projects', projectId, 'meetings', meetingId);
  await updateDoc(ref, {
    ...data,
    updatedAt: serverTimestamp(),
  });
  triggerInAppNotificationEvent({
    event: 'meeting_updated',
    projectId,
    meetingId,
    title: `Meeting updated: ${data.name || 'Meeting'}`,
    message: data.link ? 'Meeting details or link were updated.' : 'Meeting schedule or details were updated.',
  });
}

export async function deleteMeeting(projectId: string, meetingId: string) {
  await deleteDoc(doc(db, 'projects', projectId, 'meetings', meetingId));
  triggerInAppNotificationEvent({
    event: 'meeting_cancelled',
    projectId,
    meetingId,
    title: 'Meeting cancelled',
    message: 'A scheduled project meeting was cancelled.',
  });
}

export function subscribeToMeetings(projectId: string, callback: (meetings: import('@/types').Meeting[]) => void) {
  const q = query(collection(db, 'projects', projectId, 'meetings'), orderBy('date', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const res: import('@/types').Meeting[] = [];
      snap.forEach(d => {
        const data = d.data();
        res.push({
          ...data,
          date: data.date?.toDate() || new Date(),
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          endedAt: data.endedAt ? (typeof data.endedAt === 'string' ? new Date(data.endedAt) : data.endedAt.toDate()) : undefined,
        } as import('@/types').Meeting);
      });
      callback(res);
    },
    (err) => {
      console.warn(`[Firestore] Unable to subscribe to meetings for project ${projectId}:`, err.code, err.message);
      callback([]);
    }
  );
}

export async function endMeetingGlobally(projectId: string, meetingId: string) {
  // 1. Update Meeting Doc
  const ref = doc(db, 'projects', projectId, 'meetings', meetingId);
  const nowStr = new Date().toISOString();
  await updateDoc(ref, {
    endedAt: nowStr,
    updatedAt: serverTimestamp(),
  });

  // 2. Find and update the chat message
  const chatId = `project_${projectId}`;
  const messagesRef = collection(db, `chats/${chatId}/messages`);
  const qSnap = await getDocs(query(messagesRef, where('systemType', '==', 'meeting_invite')));
  
  for (const m of qSnap.docs) {
    const data = m.data();
    if (data.systemData?.meetingId === meetingId) {
      await updateDoc(m.ref, {
        'systemData.endedAt': nowStr
      });
      break;
    }
  }
}
