import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectAdmin, requireProjectMember, jsonError } from '@/lib/server/auth';
import { createMilestoneSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { recalculateAndSyncProjectProgress } from '@/lib/server/progress';

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'milestones:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId } = await context.params;
  const authResult = await requireProjectMember(req, projectId, [
    'platform_admin',
    'admin',
    'task_assigner',
    'member',
    'viewer',
  ]);
  if ('response' in authResult) return authResult.response;

  try {
    const snap = await adminDb
      .collection('projects')
      .doc(projectId)
      .collection('milestones')
      .orderBy('order', 'asc')
      .get();

    const milestones = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        projectId,
        title: String(d.title || ''),
        clientDescription: String(d.clientDescription || ''),
        plannedStartDate: serializeTimestamp(d.plannedStartDate),
        expectedCompletionDate: serializeTimestamp(d.expectedCompletionDate),
        status: String(d.status || 'not_started'),
        completionPercentage: Number(d.completionPercentage ?? 0),
        weight: Number(d.weight ?? 1),
        approvalStatus: String(d.approvalStatus || 'pending'),
        clientVisible: Boolean(d.clientVisible),
        order: Number(d.order ?? 0),
        createdBy: String(d.createdBy || ''),
        createdAt: serializeTimestamp(d.createdAt) || '',
        updatedAt: serializeTimestamp(d.updatedAt) || '',
        approvedBy: d.approvedBy ? String(d.approvedBy) : null,
        approvedAt: serializeTimestamp(d.approvedAt),
      };
    });

    return NextResponse.json({ milestones });
  } catch (error) {
    console.error('[GET /api/projects/[projectId]/milestones] Error:', error);
    return jsonError('Failed to load milestones', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'milestones:create', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId } = await context.params;
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;
  const { user, role, projectData } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = createMilestoneSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const data = parsed.data;
    const colRef = adminDb.collection('projects').doc(projectId).collection('milestones');
    const existingCountSnap = await colRef.count().get();
    const order = data.order ?? existingCountSnap.data().count;

    const ref = colRef.doc();
    const isApproved = data.approvalStatus === 'approved';
    const record = {
      id: ref.id,
      projectId,
      title: data.title,
      clientDescription: data.clientDescription || '',
      plannedStartDate: data.plannedStartDate ?? null,
      expectedCompletionDate: data.expectedCompletionDate ?? null,
      status: data.status,
      completionPercentage: data.status === 'completed' ? 100 : data.completionPercentage,
      weight: data.weight,
      approvalStatus: data.approvalStatus,
      clientVisible: data.clientVisible,
      order,
      createdBy: user.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      approvedBy: isApproved ? user.uid : null,
      approvedAt: isApproved ? admin.firestore.FieldValue.serverTimestamp() : null,
    };

    await ref.set(record);
    const overallProgress = await recalculateAndSyncProjectProgress(projectId);

    try {
      const { getProjectMemberUids, sendInAppNotificationsBatch } = await import('@/lib/server/notifications');
      const { uids, orgId, projectName } = await getProjectMemberUids(projectId);
      await sendInAppNotificationsBatch(uids, {
        orgId,
        actorUserId: user.uid,
        actorName: user.displayName,
        type: 'milestone_created',
        category: 'projects',
        title: `Milestone added in ${projectName}`,
        message: `"${data.title}" (${data.weight}% weight) was added.`,
        relatedEntityType: 'milestone',
        relatedEntityId: ref.id,
        projectId,
        actionUrl: `/projects/${encodeURIComponent(projectId)}/client-portal`,
        idempotencyKey: `ms:create:${ref.id}`,
      });
    } catch {
      // Non-blocking
    }

    await writeAuditLog({
      action: 'milestone.created',
      entityType: 'milestone',
      entityId: ref.id,
      projectId,
      clientId: (projectData.clientId as string) || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: {
        title: data.title,
        weight: data.weight,
        status: data.status,
        approvalStatus: data.approvalStatus,
        clientVisible: data.clientVisible,
        overallProgress,
      },
    });

    return NextResponse.json(
      {
        milestone: {
          ...record,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          approvedAt: isApproved ? new Date().toISOString() : null,
        },
        overallProgress,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/projects/[projectId]/milestones] Error:', error);
    return jsonError('Failed to create milestone', 500);
  }
}
