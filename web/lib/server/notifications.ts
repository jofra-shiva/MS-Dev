import crypto from 'crypto';
import { adminDb, admin } from '@/lib/firebase/admin';

export type NotificationCategory =
  | 'tasks'
  | 'projects'
  | 'messages'
  | 'meetings'
  | 'github'
  | 'client_portal'
  | 'organisation'
  | 'security';

export interface NotificationPrefs {
  tasks?: boolean;
  projects?: boolean;
  messages?: boolean;
  meetings?: boolean;
  github?: boolean;
  client_portal?: boolean;
  organisation?: boolean;
}

export interface SendInAppNotificationInput {
  recipientUserId: string;
  orgId?: string | null;
  actorUserId?: string | null;
  actorName?: string | null;
  actorPhotoURL?: string | null;
  type: string;
  category: NotificationCategory;
  title: string;
  message: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  actionUrl?: string | null;
  metadata?: Record<string, unknown>;
  idempotencyKey?: string;
  allowSelf?: boolean;
}

function makeDocId(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 32);
}

async function isCategoryAllowed(uid: string, category: NotificationCategory): Promise<boolean> {
  if (category === 'security') return true; // Critical security alerts can never be disabled
  if (!adminDb) return true;
  try {
    const snap = await adminDb.collection('users').doc(uid).get();
    if (!snap.exists) return true;
    const prefs = (snap.data()?.notificationPreferences || {}) as NotificationPrefs;
    return prefs[category] !== false;
  } catch {
    return true;
  }
}

/**
 * Trusted server-side in-app notification writer using Firebase Admin SDK.
 * Writes both standardized fields (message, isRead, actionUrl, category, orgId, actor*)
 * and legacy compatibility fields (body, read, link, projectId, taskId).
 */
export async function sendInAppNotification(
  input: SendInAppNotificationInput
): Promise<{ sent: boolean; notificationId?: string; skippedReason?: string }> {
  if (!adminDb) return { sent: false, skippedReason: 'admin_unconfigured' };
  const recipientUid = (input.recipientUserId || '').trim();
  if (!recipientUid) return { sent: false, skippedReason: 'missing_recipient' };

  if (!input.allowSelf && input.actorUserId && input.actorUserId === recipientUid) {
    return { sent: false, skippedReason: 'self_action' };
  }

  const allowed = await isCategoryAllowed(recipientUid, input.category);
  if (!allowed) {
    return { sent: false, skippedReason: 'disabled_by_preference' };
  }

  try {
    const colRef = adminDb.collection('notifications').doc(recipientUid).collection('items');
    const docId = input.idempotencyKey ? makeDocId(`${recipientUid}:${input.idempotencyKey}`) : undefined;
    const ref = docId ? colRef.doc(docId) : colRef.doc();

    // Idempotency guard: if deterministic doc already exists, do not overwrite/duplicate
    if (docId) {
      const existing = await ref.get();
      if (existing.exists) {
        return { sent: false, notificationId: docId, skippedReason: 'duplicate' };
      }
    }

    const actionUrl = input.actionUrl || null;
    await ref.set({
      notificationId: ref.id,
      orgId: input.orgId ?? null,
      recipientUserId: recipientUid,
      actorUserId: input.actorUserId ?? null,
      actorName: input.actorName || 'MSDev',
      actorPhotoURL: input.actorPhotoURL || '',
      type: input.type,
      category: input.category,
      title: input.title,
      message: input.message,
      // Legacy compatibility aliases used by existing web & mobile readers
      body: input.message,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
      projectId: input.projectId ?? null,
      taskId: input.taskId ?? null,
      actionUrl,
      link: actionUrl,
      metadata: input.metadata ?? {},
      isRead: false,
      read: false,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      readAt: null,
    });

    return { sent: true, notificationId: ref.id };
  } catch (err) {
    console.error('[Notifications] Failed to write notification:', err);
    return { sent: false, skippedReason: 'write_error' };
  }
}

export async function sendInAppNotificationsBatch(
  recipientIds: string[],
  input: Omit<SendInAppNotificationInput, 'recipientUserId'>
): Promise<number> {
  const unique = Array.from(new Set(recipientIds.map((id) => id.trim()).filter(Boolean)));
  let sentCount = 0;
  for (const uid of unique) {
    const res = await sendInAppNotification({ ...input, recipientUserId: uid });
    if (res.sent) sentCount += 1;
  }
  return sentCount;
}

export async function getProjectMemberUids(
  projectId: string,
  roles?: string[]
): Promise<{ uids: string[]; orgId: string | null; projectName: string }> {
  if (!adminDb) return { uids: [], orgId: null, projectName: 'Project' };
  const snap = await adminDb.collection('projects').doc(projectId).get();
  if (!snap.exists) return { uids: [], orgId: null, projectName: 'Project' };
  const data = snap.data() || {};
  const members = (data.members || {}) as Record<string, { role?: string } | null>;
  const uids = Object.entries(members)
    .filter(([, m]) => m && (!roles || (m.role && roles.includes(m.role))))
    .map(([uid]) => uid);
  return {
    uids,
    orgId: data.orgId ? String(data.orgId) : null,
    projectName: String(data.name || 'Project'),
  };
}

export async function getOrgAdminUids(orgId: string): Promise<string[]> {
  if (!adminDb) return [];
  const snap = await adminDb
    .collection('organisations')
    .doc(orgId)
    .collection('members')
    .where('role', 'in', ['owner', 'admin'])
    .get();
  return snap.docs.map((d) => d.id);
}
