import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectAdmin, requireProjectMember, jsonError } from '@/lib/server/auth';
import {
  updateMilestoneSchema,
  requestMilestoneReviewSchema,
  formatZodError,
} from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { recalculateAndSyncProjectProgress } from '@/lib/server/progress';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; milestoneId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'milestones:update', limit: 40, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId, milestoneId } = await context.params;
  const authResult = await requireProjectMember(req, projectId, [
    'platform_admin',
    'admin',
    'task_assigner',
    'member',
  ]);
  if ('response' in authResult) return authResult.response;
  const { user, role, projectData } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const ref = adminDb
    .collection('projects')
    .doc(projectId)
    .collection('milestones')
    .doc(milestoneId);

  const isAdminRole = role === 'platform_admin' || role === 'admin';

  try {
    const snap = await ref.get();
    if (!snap.exists) return jsonError('Milestone not found', 404);

    if (!isAdminRole) {
      // PM / Developer can only submit status / completion review requests — never approve or publish.
      const parsed = requestMilestoneReviewSchema.safeParse(body);
      if (!parsed.success) {
        return jsonError(
          `Only Admins can edit milestone fields or approve milestones. ${formatZodError(parsed.error)}`,
          403
        );
      }

      await ref.update({
        status: parsed.data.status,
        reviewNote: parsed.data.note || '',
        reviewRequestedBy: user.uid,
        reviewRequestedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      await writeAuditLog({
        action: 'milestone.review_requested',
        entityType: 'milestone',
        entityId: milestoneId,
        projectId,
        clientId: (projectData.clientId as string) || null,
        actorUid: user.uid,
        actorEmail: user.email,
        actorRole: role,
        details: { requestedStatus: parsed.data.status, note: parsed.data.note || '' },
      });

      const updated = await ref.get();
      return NextResponse.json({
        milestone: {
          ...(updated.data() || {}),
          id: updated.id,
          createdAt: serializeTimestamp(updated.data()?.createdAt),
          updatedAt: serializeTimestamp(updated.data()?.updatedAt),
        },
      });
    }

    // Admin full update + deterministic weighted recalculation
    const parsed = updateMilestoneSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(formatZodError(parsed.error), 400);
    }

    const updates: Record<string, unknown> = {
      ...parsed.data,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (parsed.data.status === 'completed') {
      updates.completionPercentage = 100;
    }

    if (parsed.data.approvalStatus === 'approved') {
      updates.approvedBy = user.uid;
      updates.approvedAt = admin.firestore.FieldValue.serverTimestamp();
    } else if (parsed.data.approvalStatus === 'rejected') {
      updates.clientVisible = false;
    }

    await ref.update(updates);
    const overallProgress = await recalculateAndSyncProjectProgress(projectId);

    await writeAuditLog({
      action:
        parsed.data.approvalStatus === 'approved'
          ? 'milestone.approved'
          : parsed.data.approvalStatus === 'rejected'
            ? 'milestone.rejected'
            : 'milestone.updated',
      entityType: 'milestone',
      entityId: milestoneId,
      projectId,
      clientId: (projectData.clientId as string) || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: { updatedFields: Object.keys(parsed.data), overallProgress },
    });

    const updated = await ref.get();
    const d = updated.data() || {};
    return NextResponse.json({
      milestone: {
        ...d,
        id: updated.id,
        plannedStartDate: serializeTimestamp(d.plannedStartDate),
        expectedCompletionDate: serializeTimestamp(d.expectedCompletionDate),
        createdAt: serializeTimestamp(d.createdAt),
        updatedAt: serializeTimestamp(d.updatedAt),
        approvedAt: serializeTimestamp(d.approvedAt),
      },
      overallProgress,
    });
  } catch (error) {
    console.error('[PATCH /api/projects/[projectId]/milestones/[milestoneId]] Error:', error);
    return jsonError('Failed to update milestone', 500);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ projectId: string; milestoneId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'milestones:delete', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId, milestoneId } = await context.params;
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;
  const { user, role, projectData } = authResult;

  try {
    const ref = adminDb
      .collection('projects')
      .doc(projectId)
      .collection('milestones')
      .doc(milestoneId);

    const snap = await ref.get();
    if (!snap.exists) return jsonError('Milestone not found', 404);
    const title = String(snap.data()?.title || '');

    await ref.delete();
    const overallProgress = await recalculateAndSyncProjectProgress(projectId);

    await writeAuditLog({
      action: 'milestone.deleted',
      entityType: 'milestone',
      entityId: milestoneId,
      projectId,
      clientId: (projectData.clientId as string) || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: { title, overallProgress },
    });

    return NextResponse.json({ deleted: true, milestoneId, overallProgress });
  } catch (error) {
    console.error('[DELETE /api/projects/[projectId]/milestones/[milestoneId]] Error:', error);
    return jsonError('Failed to delete milestone', 500);
  }
}
