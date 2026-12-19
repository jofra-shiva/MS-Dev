import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectMember, jsonError } from '@/lib/server/auth';
import { createDeliverableSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'deliverables:list', limit: 60, windowMs: 60_000 });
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
      .collection('project_deliverables')
      .orderBy('createdAt', 'desc')
      .get();

    const deliverables = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        projectId,
        milestoneId: d.milestoneId ? String(d.milestoneId) : null,
        updateId: d.updateId ? String(d.updateId) : null,
        title: String(d.title || ''),
        description: String(d.description || ''),
        url: String(d.url || ''),
        fileType: String(d.fileType || 'link'),
        approvalStatus: String(d.approvalStatus || 'pending'),
        clientVisible: Boolean(d.clientVisible),
        uploadedBy: String(d.uploadedBy || ''),
        uploadedByName: String(d.uploadedByName || ''),
        createdAt: serializeTimestamp(d.createdAt) || '',
        reviewedBy: d.reviewedBy ? String(d.reviewedBy) : null,
        reviewedAt: serializeTimestamp(d.reviewedAt),
      };
    });

    return NextResponse.json({ deliverables });
  } catch (error) {
    console.error('[GET /api/projects/[projectId]/deliverables] Error:', error);
    return jsonError('Failed to load deliverables', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'deliverables:create', limit: 30, windowMs: 60_000 });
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

  const parsed = createDeliverableSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const data = parsed.data;
    if (data.milestoneId) {
      const mSnap = await adminDb
        .collection('projects')
        .doc(projectId)
        .collection('milestones')
        .doc(data.milestoneId)
        .get();
      if (!mSnap.exists) return jsonError('Selected milestone not found', 404);
    }

    // Deliverables ALWAYS start pending and hidden from clients until Admin approves.
    const ref = adminDb
      .collection('projects')
      .doc(projectId)
      .collection('project_deliverables')
      .doc();

    const record = {
      id: ref.id,
      projectId,
      milestoneId: data.milestoneId || null,
      updateId: data.updateId || null,
      title: data.title,
      description: data.description || '',
      url: data.url,
      fileType: data.fileType || 'link',
      approvalStatus: 'pending' as const,
      clientVisible: false,
      uploadedBy: user.uid,
      uploadedByName: user.displayName,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      reviewedBy: null,
      reviewedAt: null,
    };

    await ref.set(record);

    await writeAuditLog({
      action: 'deliverable.submitted',
      entityType: 'deliverable',
      entityId: ref.id,
      projectId,
      clientId: (projectData.clientId as string) || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: { title: data.title, fileType: data.fileType },
    });

    return NextResponse.json(
      { deliverable: { ...record, createdAt: new Date().toISOString() } },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/projects/[projectId]/deliverables] Error:', error);
    return jsonError('Failed to submit deliverable', 500);
  }
}
