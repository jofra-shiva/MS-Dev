import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireProjectMember, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { formatZodError } from '@/lib/server/schemas';
import {
  dispatchTaskEmailNotifications,
} from '@/lib/server/email/taskNotifications';

// Notice: client-supplied recipient emails are intentionally NOT accepted in this schema.
// All recipient addresses are resolved strictly server-side from Firebase Auth / Firestore.
const taskEventSchema = z.object({
  projectId: z.string().trim().min(1).max(128),
  taskId: z.string().trim().min(1).max(128),
  event: z.enum([
    'created',
    'reassigned',
    'due_date_changed',
    'completed',
    'approved',
    'overdue',
  ]),
  previousAssigneeId: z.string().trim().max(128).nullable().optional(),
  previousDueDate: z.string().trim().max(64).nullable().optional(),
  eventNonce: z.string().trim().max(128).optional(),
});

export async function POST(req: Request) {
  const limited = checkRateLimit(req, {
    bucket: 'notifications:task-event',
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = taskEventSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  const { projectId, taskId, event, previousAssigneeId, previousDueDate, eventNonce } =
    parsed.data;

  // Enforce strict project membership and role permissions
  const allowedRoles =
    event === 'approved'
      ? (['platform_admin', 'admin', 'task_assigner'] as const)
      : (['platform_admin', 'admin', 'task_assigner', 'member'] as const);

  const authResult = await requireProjectMember(req, projectId, [...allowedRoles]);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  try {
    const reqUrl = new URL(req.url);
    const outcomes = await dispatchTaskEmailNotifications({
      projectId,
      taskId,
      event,
      actorUid: user.uid,
      previousAssigneeId: previousAssigneeId ?? null,
      previousDueDate: previousDueDate ?? null,
      eventNonce,
      appBaseUrl: reqUrl.origin,
    });

    return NextResponse.json({
      success: true,
      event,
      outcomes,
    });
  } catch (error) {
    console.error('[POST /api/notifications/task-event] Error:', error);
    // Do not expose internal stack traces
    return NextResponse.json(
      { success: false, error: 'Failed to dispatch task notification emails' },
      { status: 500 }
    );
  }
}
