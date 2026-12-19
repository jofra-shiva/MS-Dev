import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireProjectMember, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { serializeTimestamp } from '@/lib/server/audit';

export async function GET(req: Request) {
  const limited = checkRateLimit(req, {
    bucket: 'notifications:task-logs',
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(req.url);
  const projectId = (url.searchParams.get('projectId') || '').trim();
  const taskId = (url.searchParams.get('taskId') || '').trim();

  if (!projectId) {
    return jsonError('projectId query parameter is required', 400);
  }

  const authResult = await requireProjectMember(req, projectId, [
    'platform_admin',
    'admin',
    'task_assigner',
  ]);
  if ('response' in authResult) return authResult.response;

  try {
    let q = adminDb
      .collection('task_email_logs')
      .where('projectId', '==', projectId)
      .orderBy('createdAt', 'desc')
      .limit(100);

    if (taskId) {
      q = adminDb
        .collection('task_email_logs')
        .where('projectId', '==', projectId)
        .where('taskId', '==', taskId)
        .orderBy('createdAt', 'desc')
        .limit(50);
    }

    const snap = await q.get();
    const logs = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        notificationId: String(d.notificationId || doc.id),
        taskId: String(d.taskId || ''),
        projectId: String(d.projectId || ''),
        recipientUid: String(d.recipientUid || ''),
        recipientEmail: d.recipientEmail ? String(d.recipientEmail) : null,
        notificationType: String(d.notificationType || ''),
        deliveryStatus: String(d.deliveryStatus || 'pending'),
        provider: d.provider ? String(d.provider) : null,
        providerMessageId: d.providerMessageId ? String(d.providerMessageId) : null,
        attempts: Number(d.attempts ?? 0),
        createdAt: serializeTimestamp(d.createdAt),
        sentAt: serializeTimestamp(d.sentAt),
        errorMessage: d.errorMessage ? String(d.errorMessage) : null,
      };
    });

    return NextResponse.json({ logs });
  } catch (error) {
    console.error('[GET /api/notifications/task-logs] Error:', error);
    return jsonError('Failed to load email notification logs', 500);
  }
}
