import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectMember, jsonError } from '@/lib/server/auth';
import { submitProgressUpdateSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'progress-updates:list', limit: 60, windowMs: 60_000 });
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
      .collection('progress_updates')
      .orderBy('submittedAt', 'desc')
      .get();

    const updates = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        projectId,
        milestoneId: d.milestoneId ? String(d.milestoneId) : null,
        milestoneTitle: d.milestoneTitle ? String(d.milestoneTitle) : null,
        completedWorkSummary: String(d.completedWorkSummary || ''),
        clientSummary: String(d.clientSummary || ''),
        status: String(d.status || 'submitted'),
        submittedBy: String(d.submittedBy || ''),
        submittedByName: String(d.submittedByName || ''),
        submittedAt: serializeTimestamp(d.submittedAt) || '',
        reviewedBy: d.reviewedBy ? String(d.reviewedBy) : null,
        reviewedByName: d.reviewedByName ? String(d.reviewedByName) : null,
        reviewedAt: serializeTimestamp(d.reviewedAt),
        rejectionReason: d.rejectionReason ? String(d.rejectionReason) : null,
        publishedBy: d.publishedBy ? String(d.publishedBy) : null,
        publishedAt: serializeTimestamp(d.publishedAt),
        updatedAt: serializeTimestamp(d.updatedAt) || '',
      };
    });

    return NextResponse.json({ updates });
  } catch (error) {
    console.error('[GET /api/projects/[projectId]/progress-updates] Error:', error);
    return jsonError('Failed to load progress updates', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'progress-updates:create', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId } = await context.params;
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

  const parsed = submitProgressUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const data = parsed.data;
    let milestoneTitle: string | null = null;
    if (data.milestoneId) {
      const mSnap = await adminDb
        .collection('projects')
        .doc(projectId)
        .collection('milestones')
        .doc(data.milestoneId)
        .get();
      if (!mSnap.exists) {
        return jsonError('Selected milestone not found in this project', 404);
      }
      milestoneTitle = String(mSnap.data()?.title || '');
    }

    // Progress updates are ALWAYS created as 'submitted' — never auto-published to clients.
    const ref = adminDb
      .collection('projects')
      .doc(projectId)
      .collection('progress_updates')
      .doc();

    const record = {
      id: ref.id,
      projectId,
      milestoneId: data.milestoneId || null,
      milestoneTitle,
      completedWorkSummary: data.completedWorkSummary,
      clientSummary: data.clientSummary || data.completedWorkSummary,
      status: 'submitted' as const,
      submittedBy: user.uid,
      submittedByName: user.displayName,
      submittedAt: admin.firestore.FieldValue.serverTimestamp(),
      reviewedBy: null,
      reviewedByName: null,
      reviewedAt: null,
      rejectionReason: null,
      publishedBy: null,
      publishedAt: null,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    await ref.set(record);

    await writeAuditLog({
      action: 'progress_update.submitted',
      entityType: 'progress_update',
      entityId: ref.id,
      projectId,
      clientId: (projectData.clientId as string) || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: { milestoneId: record.milestoneId, milestoneTitle },
    });

    const now = new Date().toISOString();
    return NextResponse.json(
      {
        update: {
          ...record,
          submittedAt: now,
          updatedAt: now,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/projects/[projectId]/progress-updates] Error:', error);
    return jsonError('Failed to submit progress update', 500);
  }
}
