import { NextResponse } from 'next/server';
import { adminDb, isAdminConfigured } from '@/lib/firebase/admin';
import { requirePlatformAdmin, adminUnavailableResponse, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { dispatchTaskEmailNotifications } from '@/lib/server/email/taskNotifications';
import { serializeTimestamp } from '@/lib/server/audit';

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.get('x-cron-secret') || req.headers.get('authorization');
  return header === secret || header === `Bearer ${secret}`;
}

/**
 * Daily overdue task notification sweep.
 * Callable by Vercel/Cloud Scheduler with `x-cron-secret: $CRON_SECRET`
 * OR by an authenticated Platform Admin.
 * Uses daily idempotency keys (YYYY-MM-DD) so repeated runs never send duplicates.
 */
export async function POST(req: Request) {
  const limited = checkRateLimit(req, {
    bucket: 'notifications:overdue-sweep',
    limit: 10,
    windowMs: 60_000,
  });
  if (limited) return limited;

  if (!isAdminConfigured || !adminDb) {
    return adminUnavailableResponse();
  }

  let actorUid = 'system_cron';
  if (!isAuthorizedCron(req)) {
    const authResult = await requirePlatformAdmin(req);
    if ('response' in authResult) return authResult.response;
    actorUid = authResult.user.uid;
  }

  try {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const todaySalt = startOfToday.toISOString().slice(0, 10);
    const reqUrl = new URL(req.url);

    const projectsSnap = await adminDb
      .collection('projects')
      .where('status', '==', 'active')
      .get();

    let scanned = 0;
    let overdueCount = 0;
    let sentCount = 0;

    for (const projectDoc of projectsSnap.docs) {
      const tasksSnap = await adminDb
        .collection('projects')
        .doc(projectDoc.id)
        .collection('tasks')
        .where('status', 'in', ['pending', 'in_progress', 'testing'])
        .get();

      for (const taskDoc of tasksSnap.docs) {
        scanned++;
        const task = taskDoc.data() || {};
        const dueIso = serializeTimestamp(task.dueDate);
        if (!dueIso) continue;
        const due = new Date(dueIso);
        if (Number.isNaN(due.getTime()) || due >= startOfToday) continue;

        overdueCount++;
        const outcomes = await dispatchTaskEmailNotifications({
          projectId: projectDoc.id,
          taskId: taskDoc.id,
          event: 'overdue',
          actorUid,
          eventNonce: todaySalt,
          appBaseUrl: reqUrl.origin,
        });
        sentCount += outcomes.filter((o) => o.deliveryStatus === 'sent').length;
      }
    }

    return NextResponse.json({
      success: true,
      date: todaySalt,
      scanned,
      overdueTasks: overdueCount,
      emailsSent: sentCount,
    });
  } catch (error) {
    console.error('[POST /api/notifications/overdue-sweep] Error:', error);
    return jsonError('Overdue notification sweep failed', 500);
  }
}
