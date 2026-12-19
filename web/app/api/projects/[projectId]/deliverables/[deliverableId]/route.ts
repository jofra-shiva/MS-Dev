import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectAdmin, jsonError } from '@/lib/server/auth';
import { reviewDeliverableSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; deliverableId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'deliverables:review', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId, deliverableId } = await context.params;
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;
  const { user, role, projectData } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = reviewDeliverableSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const ref = adminDb
      .collection('projects')
      .doc(projectId)
      .collection('project_deliverables')
      .doc(deliverableId);

    const snap = await ref.get();
    if (!snap.exists) return jsonError('Deliverable not found', 404);

    const updates: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.approvalStatus !== undefined) {
      updates.approvalStatus = parsed.data.approvalStatus;
      updates.reviewedBy = user.uid;
      updates.reviewedAt = admin.firestore.FieldValue.serverTimestamp();
      if (parsed.data.approvalStatus !== 'approved') {
        updates.clientVisible = false;
      }
    }
    if (parsed.data.clientVisible !== undefined) {
      const effectiveStatus = parsed.data.approvalStatus ?? snap.data()?.approvalStatus;
      if (parsed.data.clientVisible && effectiveStatus !== 'approved') {
        return jsonError('Deliverable must be approved before making it client-visible', 400);
      }
      updates.clientVisible = parsed.data.clientVisible;
    }

    await ref.update(updates);

    await writeAuditLog({
      action:
        parsed.data.approvalStatus === 'approved'
          ? 'deliverable.approved'
          : parsed.data.approvalStatus === 'rejected'
            ? 'deliverable.rejected'
            : 'deliverable.updated',
      entityType: 'deliverable',
      entityId: deliverableId,
      projectId,
      clientId: (projectData.clientId as string) || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: { updatedFields: Object.keys(parsed.data) },
    });

    const refreshed = await ref.get();
    const d = refreshed.data() || {};
    return NextResponse.json({
      deliverable: {
        ...d,
        id: refreshed.id,
        createdAt: serializeTimestamp(d.createdAt),
        reviewedAt: serializeTimestamp(d.reviewedAt),
      },
    });
  } catch (error) {
    console.error('[PATCH /api/projects/[projectId]/deliverables/[deliverableId]] Error:', error);
    return jsonError('Failed to update deliverable', 500);
  }
}
