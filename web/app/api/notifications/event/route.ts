import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import {
  getProjectMemberUids,
  sendInAppNotification,
  sendInAppNotificationsBatch,
  type NotificationCategory,
} from '@/lib/server/notifications';

const eventSchema = z.object({
  event: z.enum([
    'task_created',
    'task_assigned',
    'task_reassigned',
    'task_status_changed',
    'task_priority_changed',
    'task_due_date_changed',
    'task_completed',
    'task_reopened',
    'task_deleted',
    'task_comment',
    'task_move_request',
    'task_move_approved',
    'task_move_declined',
    'project_updated',
    'project_member_added',
    'project_member_removed',
    'project_completed',
    'project_invitation',
    'message_received',
    'meeting_scheduled',
    'meeting_updated',
    'meeting_cancelled',
  ]),
  projectId: z.string().trim().max(128).optional(),
  taskId: z.string().trim().max(128).optional(),
  chatId: z.string().trim().max(128).optional(),
  meetingId: z.string().trim().max(128).optional(),
  recipientUserId: z.string().trim().max(128).optional(),
  recipientEmail: z.string().trim().email().max(200).optional(),
  title: z.string().trim().max(200).optional(),
  message: z.string().trim().max(800).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  eventNonce: z.string().trim().max(128).optional(),
});

function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9._-]{2,40})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}

export async function POST(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'notif:event', limit: 90, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError('Invalid notification event payload', 400);
  }

  const data = parsed.data;
  const userSnap = await adminDb.collection('users').doc(user.uid).get();
  const actorPhotoURL =
    userSnap.exists && typeof userSnap.data()?.photoURL === 'string'
      ? String(userSnap.data()?.photoURL)
      : '';
  const actorName = user.displayName || user.email?.split('@')[0] || 'Someone';
  const nonce = data.eventNonce || `${Date.now()}`;

  try {
    // ── Chat Message Notifications (strictly chat participants only) ──
    if (data.event === 'message_received') {
      if (!data.chatId) return jsonError('chatId is required', 400);
      const chatSnap = await adminDb.collection('chats').doc(data.chatId).get();
      if (!chatSnap.exists) return jsonError('Chat not found', 404);
      const chatData = chatSnap.data() || {};
      const participants: string[] = Array.isArray(chatData.participants)
        ? chatData.participants.map(String)
        : [];
      if (!participants.includes(user.uid) && !user.isPlatformAdmin) {
        return jsonError('Forbidden: Not a participant of this chat', 403);
      }

      const recipients = participants.filter((uid) => uid !== user.uid);
      const preview = (data.message || 'Sent a message').slice(0, 140);
      const chatLabel = chatData.type === 'group' ? String(chatData.name || 'Group Chat') : actorName;
      const orgId = chatData.orgId ? String(chatData.orgId) : null;

      // Also detect @mentions in message text
      const mentions = extractMentions(preview);
      const sent = await sendInAppNotificationsBatch(recipients, {
        orgId,
        actorUserId: user.uid,
        actorName,
        actorPhotoURL,
        type: mentions.length > 0 ? 'mention' : 'message_received',
        category: 'messages',
        title: chatData.type === 'group' ? `${actorName} in ${chatLabel}` : `New message from ${actorName}`,
        message: preview,
        relatedEntityType: 'chat',
        relatedEntityId: data.chatId,
        projectId: chatData.projectId ? String(chatData.projectId) : null,
        actionUrl: `/messages?chat=${encodeURIComponent(data.chatId)}`,
        idempotencyKey: `msg:${data.chatId}:${nonce}`,
      });

      return NextResponse.json({ ok: true, sent });
    }

    // ── Project Invitation by Email ──
    if (data.event === 'project_invitation' && data.recipientEmail && data.projectId) {
      const { uids: projMembers, projectName, orgId } = await getProjectMemberUids(data.projectId);
      if (!projMembers.includes(user.uid) && !user.isPlatformAdmin) {
        return jsonError('Forbidden', 403);
      }
      const userByEmail = await adminDb
        .collection('users')
        .where('email', '==', data.recipientEmail.toLowerCase())
        .limit(1)
        .get();
      if (userByEmail.empty) {
        return NextResponse.json({ ok: true, sent: 0 });
      }
      const res = await sendInAppNotification({
        recipientUserId: userByEmail.docs[0].id,
        orgId,
        actorUserId: user.uid,
        actorName,
        actorPhotoURL,
        type: 'project_request',
        category: 'projects',
        title: data.title || `Invitation to ${projectName}`,
        message: data.message || `${actorName} invited you to join ${projectName}.`,
        relatedEntityType: 'project',
        relatedEntityId: data.projectId,
        projectId: data.projectId,
        actionUrl: '/notifications',
        idempotencyKey: `invite:${data.projectId}:${userByEmail.docs[0].id}:${nonce}`,
      });
      return NextResponse.json({ ok: true, sent: res.sent ? 1 : 0 });
    }

    // ── Project-scoped events (verify caller is a project member or platform admin) ──
    if (!data.projectId) {
      return jsonError('projectId is required for this event', 400);
    }

    const projectSnap = await adminDb.collection('projects').doc(data.projectId).get();
    if (!projectSnap.exists) return jsonError('Project not found', 404);
    const projectData = projectSnap.data() || {};
    const membersMap = (projectData.members || {}) as Record<string, { role?: string; displayName?: string; email?: string } | null>;
    if (!membersMap[user.uid] && !user.isPlatformAdmin) {
      return jsonError('Forbidden: Not a member of this project', 403);
    }

    const orgId = projectData.orgId ? String(projectData.orgId) : null;
    const projectName = String(projectData.name || 'Project');
    const allMemberUids = Object.entries(membersMap)
      .filter(([, m]) => Boolean(m))
      .map(([uid]) => uid);
    const leaderUids = Object.entries(membersMap)
      .filter(([, m]) => m && (m.role === 'admin' || m.role === 'task_assigner'))
      .map(([uid]) => uid);

    const taskUrl = data.taskId
      ? `/projects/${encodeURIComponent(data.projectId)}/kanban?ticket=${encodeURIComponent(data.taskId)}`
      : `/projects/${encodeURIComponent(data.projectId)}/kanban`;

    const categoryMap: Record<string, NotificationCategory> = {
      task_created: 'tasks',
      task_assigned: 'tasks',
      task_reassigned: 'tasks',
      task_status_changed: 'tasks',
      task_priority_changed: 'tasks',
      task_due_date_changed: 'tasks',
      task_completed: 'tasks',
      task_reopened: 'tasks',
      task_deleted: 'tasks',
      task_comment: 'tasks',
      task_move_request: 'tasks',
      task_move_approved: 'tasks',
      task_move_declined: 'tasks',
      project_updated: 'projects',
      project_member_added: 'projects',
      project_member_removed: 'projects',
      project_completed: 'projects',
      meeting_scheduled: 'meetings',
      meeting_updated: 'meetings',
      meeting_cancelled: 'meetings',
    };

    const category = categoryMap[data.event] || 'tasks';

    // Determine authorized recipients server-side
    let recipients: string[] = [];
    let actionUrl = taskUrl;

    switch (data.event) {
      case 'task_assigned':
      case 'task_reassigned':
      case 'task_move_approved':
      case 'task_move_declined':
      case 'project_member_added':
      case 'project_member_removed':
        if (data.recipientUserId) recipients = [data.recipientUserId];
        if (data.event.startsWith('project_')) {
          actionUrl = `/projects/${encodeURIComponent(data.projectId)}`;
        }
        break;
      case 'task_move_request':
        recipients = leaderUids;
        break;
      case 'task_completed':
      case 'task_reopened':
        recipients = Array.from(new Set([...leaderUids, ...(data.recipientUserId ? [data.recipientUserId] : [])]));
        break;
      case 'task_status_changed':
      case 'task_priority_changed':
      case 'task_due_date_changed':
      case 'task_deleted':
        recipients = data.recipientUserId ? [data.recipientUserId] : leaderUids;
        break;
      case 'task_created':
        recipients = data.recipientUserId ? [data.recipientUserId] : [];
        break;
      case 'task_comment': {
        const mentionTokens = extractMentions(data.message || '');
        const mentionedUids = Object.entries(membersMap)
          .filter(([, m]) => {
            if (!m) return false;
            const dn = (m.displayName || '').toLowerCase().replace(/\s+/g, '');
            const emailPrefix = (m.email || '').split('@')[0]?.toLowerCase() || '';
            return mentionTokens.some(
              (tok) => dn.includes(tok) || (emailPrefix && emailPrefix === tok)
            );
          })
          .map(([uid]) => uid);

        recipients = Array.from(
          new Set([
            ...mentionedUids,
            ...(data.recipientUserId ? [data.recipientUserId] : []),
          ])
        );

        // Send distinct mention notification to mentioned teammates
        let sentMentions = 0;
        if (mentionedUids.length > 0) {
          sentMentions = await sendInAppNotificationsBatch(mentionedUids, {
            orgId,
            actorUserId: user.uid,
            actorName,
            actorPhotoURL,
            type: 'mention',
            category: 'tasks',
            title: `${actorName} mentioned you in ${projectName}`,
            message: (data.message || '').slice(0, 200),
            relatedEntityType: 'task',
            relatedEntityId: data.taskId || null,
            projectId: data.projectId,
            taskId: data.taskId || null,
            actionUrl: taskUrl,
            idempotencyKey: `mention:${data.taskId || data.projectId}:${nonce}`,
          });
        }
        const nonMentioned = recipients.filter((uid) => !mentionedUids.includes(uid));
        const sentComments = await sendInAppNotificationsBatch(nonMentioned, {
          orgId,
          actorUserId: user.uid,
          actorName,
          actorPhotoURL,
          type: 'task_comment',
          category: 'tasks',
          title: data.title || `New comment in ${projectName}`,
          message: (data.message || '').slice(0, 200),
          relatedEntityType: 'task',
          relatedEntityId: data.taskId || null,
          projectId: data.projectId,
          taskId: data.taskId || null,
          actionUrl: taskUrl,
          idempotencyKey: `comment:${data.taskId || data.projectId}:${nonce}`,
        });
        return NextResponse.json({ ok: true, sent: sentMentions + sentComments });
      }
      case 'project_updated':
      case 'project_completed':
        recipients = allMemberUids;
        actionUrl = `/projects/${encodeURIComponent(data.projectId)}`;
        break;
      case 'meeting_scheduled':
      case 'meeting_updated':
      case 'meeting_cancelled':
        recipients = allMemberUids;
        actionUrl = data.meetingId
          ? `/projects/${encodeURIComponent(data.projectId)}/meetings/${encodeURIComponent(data.meetingId)}`
          : `/projects/${encodeURIComponent(data.projectId)}/meetings`;
        break;
    }

    const sent = await sendInAppNotificationsBatch(recipients, {
      orgId,
      actorUserId: user.uid,
      actorName,
      actorPhotoURL,
      type: data.event,
      category,
      title: data.title || `${projectName} update`,
      message: data.message || `${actorName} performed an update in ${projectName}.`,
      relatedEntityType: data.taskId ? 'task' : data.meetingId ? 'meeting' : 'project',
      relatedEntityId: data.taskId || data.meetingId || data.projectId,
      projectId: data.projectId,
      taskId: data.taskId || null,
      actionUrl,
      metadata: data.metadata,
      idempotencyKey: `${data.event}:${data.taskId || data.meetingId || data.projectId}:${nonce}`,
    });

    return NextResponse.json({ ok: true, sent });
  } catch (error) {
    console.error('[POST /api/notifications/event] Error:', error);
    return jsonError('Failed to dispatch notification', 500);
  }
}
