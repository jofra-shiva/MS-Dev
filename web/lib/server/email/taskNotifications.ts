import crypto from 'crypto';
import { adminDb, adminAuth, admin } from '@/lib/firebase/admin';
import { sendTransactionalEmail, isValidEmailAddress } from './provider';
import {
  renderTaskNotificationEmail,
  type TaskEmailAttachment,
  type TaskEmailContext,
  type TaskNotificationType,
} from './templates';
import { serializeTimestamp } from '@/lib/server/audit';

export type TaskEventKind =
  | 'created'
  | 'reassigned'
  | 'due_date_changed'
  | 'completed'
  | 'approved'
  | 'overdue';

export interface DispatchTaskEventInput {
  projectId: string;
  taskId: string;
  event: TaskEventKind;
  actorUid: string;
  previousAssigneeId?: string | null;
  previousDueDate?: string | null;
  /** Optional idempotency salt override (e.g. YYYY-MM-DD for overdue reminders). */
  eventNonce?: string;
  /** Base origin for task links (validated to http/https). */
  appBaseUrl?: string;
}

export interface NotificationDispatchOutcome {
  notificationId: string;
  recipientUid: string;
  notificationType: TaskNotificationType;
  deliveryStatus: 'sent' | 'failed' | 'skipped' | 'duplicate';
  providerMessageId?: string | null;
  errorMessage?: string | null;
}

interface ResolvedUser {
  uid: string;
  email: string | null;
  displayName: string;
}

function getAppBaseUrl(override?: string): string {
  const candidates = [
    override,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.APP_URL,
    'http://localhost:3000',
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }
  return 'http://localhost:3000';
}

function formatReadableDate(value: unknown): string | null {
  const iso = serializeTimestamp(value);
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function computeIdempotencyKey(
  projectId: string,
  taskId: string,
  type: TaskNotificationType,
  recipientUid: string,
  salt: string
): string {
  return crypto
    .createHash('sha256')
    .update(`${projectId}:${taskId}:${type}:${recipientUid}:${salt}`)
    .digest('hex');
}

/**
 * Resolves a user's authoritative email and display name strictly server-side
 * from Firebase Auth -> Firestore `users/{uid}` -> project `members.{uid}`.
 * Never trusts client-provided email strings.
 */
async function resolveRecipientUser(
  uid: string | null | undefined,
  projectMembers: Record<string, Record<string, unknown> | null | undefined>
): Promise<ResolvedUser | null> {
  if (!uid || !adminDb) return null;

  const memberEntry = projectMembers[uid];
  let email: string | null = null;
  let displayName =
    memberEntry && typeof memberEntry.displayName === 'string' && memberEntry.displayName.trim()
      ? memberEntry.displayName.trim()
      : '';

  // 1. Primary source: Firebase Auth
  if (adminAuth) {
    try {
      const authUser = await adminAuth.getUser(uid);
      if (isValidEmailAddress(authUser.email)) {
        email = authUser.email.trim().toLowerCase();
      }
      if (!displayName && authUser.displayName) {
        displayName = authUser.displayName.trim();
      }
    } catch {
      // User may not exist in Auth or Auth lookup unavailable; fall back to Firestore
    }
  }

  // 2. Fallback: Firestore users/{uid}
  if (!email || !displayName) {
    try {
      const userSnap = await adminDb.collection('users').doc(uid).get();
      if (userSnap.exists) {
        const u = userSnap.data() || {};
        if (!email && isValidEmailAddress(u.email as string | undefined)) {
          email = String(u.email).trim().toLowerCase();
        }
        if (!displayName && typeof u.displayName === 'string' && u.displayName.trim()) {
          displayName = u.displayName.trim();
        }
      }
    } catch {
      // Ignore fallback read failure
    }
  }

  // 3. Last fallback: project members map
  if (!email && memberEntry && isValidEmailAddress(memberEntry.email as string | undefined)) {
    email = String(memberEntry.email).trim().toLowerCase();
  }

  if (!displayName) {
    displayName = email ? email.split('@')[0] : 'Team Member';
  }

  return { uid, email, displayName };
}

function getProjectAdminAndPmUids(
  members: Record<string, Record<string, unknown> | null | undefined>
): string[] {
  return Object.entries(members)
    .filter(([, m]) => m && (m.role === 'admin' || m.role === 'task_assigner'))
    .map(([uid]) => uid);
}

async function claimAndSendEmail(params: {
  projectId: string;
  taskId: string;
  notificationType: TaskNotificationType;
  recipient: ResolvedUser;
  salt: string;
  context: TaskEmailContext;
}): Promise<NotificationDispatchOutcome> {
  const { projectId, taskId, notificationType, recipient, salt, context } = params;
  const notificationId = computeIdempotencyKey(
    projectId,
    taskId,
    notificationType,
    recipient.uid,
    salt
  );
  const logRef = adminDb.collection('task_email_logs').doc(notificationId);

  // Atomically claim the idempotency slot before sending so retries/duplicates never resend
  try {
    await logRef.create({
      notificationId,
      taskId,
      projectId,
      recipientUid: recipient.uid,
      recipientEmail: recipient.email || null,
      notificationType,
      deliveryStatus: 'pending',
      provider: null,
      providerMessageId: null,
      attempts: 0,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      sentAt: null,
      errorMessage: null,
    });
  } catch (err: unknown) {
    const code = (err as { code?: number | string })?.code;
    // ALREADY_EXISTS (6 / 'already-exists') => duplicate event blocked cleanly
    if (code === 6 || code === 'already-exists') {
      return {
        notificationId,
        recipientUid: recipient.uid,
        notificationType,
        deliveryStatus: 'duplicate',
      };
    }
    console.error('[TaskEmail] Failed to claim log slot:', err);
    return {
      notificationId,
      recipientUid: recipient.uid,
      notificationType,
      deliveryStatus: 'failed',
      errorMessage: err instanceof Error ? err.message : 'Unable to persist notification log',
    };
  }

  if (!isValidEmailAddress(recipient.email)) {
    const msg = 'Recipient does not have a valid verified email address';
    await logRef.update({
      deliveryStatus: 'skipped',
      errorMessage: msg,
    });
    return {
      notificationId,
      recipientUid: recipient.uid,
      notificationType,
      deliveryStatus: 'skipped',
      errorMessage: msg,
    };
  }

  const rendered = renderTaskNotificationEmail(notificationType, context);
  const sendResult = await sendTransactionalEmail({
    to: recipient.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });

  const deliveryStatus: 'sent' | 'failed' | 'skipped' = sendResult.success
    ? 'sent'
    : sendResult.skipped
      ? 'skipped'
      : 'failed';

  await logRef.update({
    deliveryStatus,
    provider: sendResult.provider,
    providerMessageId: sendResult.messageId,
    attempts: sendResult.attempts,
    sentAt: sendResult.success ? admin.firestore.FieldValue.serverTimestamp() : null,
    errorMessage: sendResult.errorMessage,
  });

  return {
    notificationId,
    recipientUid: recipient.uid,
    notificationType,
    deliveryStatus,
    providerMessageId: sendResult.messageId,
    errorMessage: sendResult.errorMessage,
  };
}

/**
 * Authoritative backend dispatcher for all task email notification events.
 * Shared by Next.js Web and Flutter Mobile via POST /api/notifications/task-event.
 */
export async function dispatchTaskEmailNotifications(
  input: DispatchTaskEventInput
): Promise<NotificationDispatchOutcome[]> {
  if (!adminDb) return [];

  const { projectId, taskId, event, actorUid, previousAssigneeId, previousDueDate, eventNonce } =
    input;

  const [projectSnap, taskSnap] = await Promise.all([
    adminDb.collection('projects').doc(projectId).get(),
    adminDb.collection('projects').doc(projectId).collection('tasks').doc(taskId).get(),
  ]);

  if (!projectSnap.exists || !taskSnap.exists) {
    throw new Error('Project or task not found');
  }

  const projectData = projectSnap.data() || {};
  const taskData = taskSnap.data() || {};
  const members = (projectData.members || {}) as Record<
    string,
    Record<string, unknown> | null | undefined
  >;

  // Resolve meeting source name if linked
  let meetingSource: string | null = null;
  if (taskData.meetingId && typeof taskData.meetingId === 'string') {
    try {
      const mSnap = await adminDb
        .collection('projects')
        .doc(projectId)
        .collection('meetings')
        .doc(taskData.meetingId)
        .get();
      if (mSnap.exists) {
        meetingSource = String(mSnap.data()?.name || '') || null;
      }
    } catch {
      meetingSource = null;
    }
  }

  const assigneeId = taskData.assigneeId ? String(taskData.assigneeId) : null;
  const creatorId = taskData.createdBy ? String(taskData.createdBy) : actorUid;

  const [assignee, previousAssignee, actor, creator] = await Promise.all([
    resolveRecipientUser(assigneeId, members),
    resolveRecipientUser(previousAssigneeId || null, members),
    resolveRecipientUser(actorUid, members),
    resolveRecipientUser(creatorId, members),
  ]);

  const rawAttachments = Array.isArray(taskData.attachments) ? taskData.attachments : [];
  const attachments: TaskEmailAttachment[] = rawAttachments
    .filter((a: Record<string, unknown>) => a && typeof a.url === 'string')
    .map((a: Record<string, unknown>) => ({
      name: String(a.name || 'Attachment'),
      url: String(a.url),
    }));

  const baseUrl = getAppBaseUrl(input.appBaseUrl);
  const taskUrl = `${baseUrl}/projects/${encodeURIComponent(projectId)}/kanban?task=${encodeURIComponent(taskId)}`;
  const dueDateReadable = formatReadableDate(taskData.dueDate);
  const dueDateIsoSalt = serializeTimestamp(taskData.dueDate) || 'none';

  const baseContext: TaskEmailContext = {
    projectId,
    projectName: String(projectData.name || 'MSDev Project'),
    taskId: String(taskData.ticketId || taskId),
    title: String(taskData.title || 'Untitled Task'),
    description: String(taskData.description || ''),
    module: String(taskData.module || ''),
    priority: String(taskData.priority || 'medium'),
    status: String(taskData.status || 'pending'),
    meetingSource,
    dueDate: dueDateReadable,
    previousDueDate: formatReadableDate(previousDueDate),
    assigneeName: assignee?.displayName || (taskData.assigneeName ? String(taskData.assigneeName) : null),
    previousAssigneeName: previousAssignee?.displayName || null,
    assignedByName: actor?.displayName || creator?.displayName || null,
    tags: Array.isArray(taskData.tags) ? taskData.tags.map(String).filter(Boolean) : [],
    attachments,
    taskUrl,
  };

  const outcomes: NotificationDispatchOutcome[] = [];
  const jobs: Array<Promise<NotificationDispatchOutcome>> = [];

  if (event === 'created') {
    const salt = eventNonce || 'created';
    if (assignee) {
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_assigned',
          recipient: assignee,
          salt,
          context: baseContext,
        })
      );
    }
    if (creator && creator.uid !== assignee?.uid) {
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_created_confirmation',
          recipient: creator,
          salt,
          context: baseContext,
        })
      );
    }
  } else if (event === 'reassigned') {
    const salt = eventNonce || `${previousAssigneeId || 'none'}->${assigneeId || 'none'}`;
    if (assignee && assignee.uid !== previousAssigneeId) {
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_reassigned_new',
          recipient: assignee,
          salt,
          context: baseContext,
        })
      );
    }
    if (previousAssignee && previousAssignee.uid !== assigneeId) {
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_reassigned_previous',
          recipient: previousAssignee,
          salt,
          context: baseContext,
        })
      );
    }
  } else if (event === 'due_date_changed') {
    if (assignee) {
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_due_date_changed',
          recipient: assignee,
          salt: eventNonce || dueDateIsoSalt,
          context: baseContext,
        })
      );
    }
  } else if (event === 'completed') {
    const targetUids = Array.from(new Set(getProjectAdminAndPmUids(members))).filter(
      (uid) => uid !== actorUid
    );
    const recipients = await Promise.all(
      targetUids.map((uid) => resolveRecipientUser(uid, members))
    );
    const completedSalt = eventNonce || serializeTimestamp(taskData.completedAt) || 'completed';
    for (const r of recipients) {
      if (!r) continue;
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_completed',
          recipient: r,
          salt: completedSalt,
          context: baseContext,
        })
      );
    }
  } else if (event === 'approved') {
    if (assignee) {
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_approved',
          recipient: assignee,
          salt: eventNonce || new Date().toISOString().slice(0, 10),
          context: baseContext,
        })
      );
    }
  } else if (event === 'overdue') {
    const todaySalt = eventNonce || new Date().toISOString().slice(0, 10);
    const recipientIds = new Set<string>(getProjectAdminAndPmUids(members));
    if (assigneeId) recipientIds.add(assigneeId);
    const recipients = await Promise.all(
      Array.from(recipientIds).map((uid) => resolveRecipientUser(uid, members))
    );
    for (const r of recipients) {
      if (!r) continue;
      jobs.push(
        claimAndSendEmail({
          projectId,
          taskId,
          notificationType: 'task_overdue',
          recipient: r,
          salt: todaySalt,
          context: baseContext,
        })
      );
    }
  }

  const results = await Promise.all(jobs);
  outcomes.push(...results);
  return outcomes;
}
