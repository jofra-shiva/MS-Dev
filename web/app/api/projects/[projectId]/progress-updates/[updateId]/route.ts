import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectAdmin, jsonError } from '@/lib/server/auth';
import { reviewProgressUpdateSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string; updateId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'progress-updates:review', limit: 40, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId, updateId } = await context.params;
  // Strictly Admin-only: PM/Developers cannot approve, reject, or publish client-visible updates
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;
  const { user, role, projectData } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = reviewProgressUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const ref = adminDb
      .collection('projects')
      .doc(projectId)
      .collection('progress_updates')
      .doc(updateId);

    const snap = await ref.get();
    if (!snap.exists) return jsonError('Progress update not found', 404);

    const current = snap.data() || {};
    const { action, clientSummary, rejectionReason } = parsed.data;
    const updates: Record<string, unknown> = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (clientSummary !== undefined) {
      updates.clientSummary = clientSummary;
    }

    let auditAction = 'progress_update.modified';

    if (action === 'approve') {
      updates.status = 'approved';
      updates.reviewedBy = user.uid;
      updates.reviewedByName = user.displayName;
      updates.reviewedAt = admin.firestore.FieldValue.serverTimestamp();
      updates.rejectionReason = null;
      auditAction = 'progress_update.approved';
    } else if (action === 'reject') {
      updates.status = 'rejected';
      updates.reviewedBy = user.uid;
      updates.reviewedByName = user.displayName;
      updates.reviewedAt = admin.firestore.FieldValue.serverTimestamp();
      updates.rejectionReason = rejectionReason || 'Needs revision before publishing';
      auditAction = 'progress_update.rejected';
    } else if (action === 'publish') {
      const finalSummary = (clientSummary ?? String(current.clientSummary || '')).trim();
      if (!finalSummary) {
        return jsonError('A client-facing summary is required before publishing', 400);
      }
      updates.clientSummary = finalSummary;
      updates.status = 'published';
      if (!current.reviewedBy) {
        updates.reviewedBy = user.uid;
        updates.reviewedByName = user.displayName;
        updates.reviewedAt = admin.firestore.FieldValue.serverTimestamp();
      }
      updates.publishedBy = user.uid;
      updates.publishedAt = admin.firestore.FieldValue.serverTimestamp();
      updates.rejectionReason = null;
      auditAction = 'progress_update.published';
    }

    await ref.update(updates);

    await writeAuditLog({
      action: auditAction,
      entityType: 'progress_update',
      entityId: updateId,
      projectId,
      clientId: (projectData.clientId as string) || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: {
        previousStatus: current.status || 'submitted',
        nextStatus: updates.status || current.status,
        clientSummaryEdited: clientSummary !== undefined,
        rejectionReason: action === 'reject' ? updates.rejectionReason : undefined,
      },
    });

    const refreshed = await ref.get();
    const d = refreshed.data() || {};
    return NextResponse.json({
      update: {
        ...d,
        id: refreshed.id,
        submittedAt: serializeTimestamp(d.submittedAt),
        reviewedAt: serializeTimestamp(d.reviewedAt),
        publishedAt: serializeTimestamp(d.publishedAt),
        updatedAt: serializeTimestamp(d.updatedAt),
      },
    });
  } catch (error) {
    console.error('[PATCH /api/projects/[projectId]/progress-updates/[updateId]] Error:', error);
    return jsonError('Failed to review progress update', 500);
  }
}
