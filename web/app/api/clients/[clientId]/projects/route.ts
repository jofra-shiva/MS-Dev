import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requirePlatformAdmin, jsonError } from '@/lib/server/auth';
import { createClientProjectSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog } from '@/lib/server/audit';

export async function POST(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'clients:createProject', limit: 15, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const { clientId } = await context.params;
  if (!clientId) return jsonError('Missing clientId', 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = createClientProjectSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  const data = parsed.data;

  try {
    const clientRef = adminDb.collection('clients').doc(clientId);
    const clientSnap = await clientRef.get();
    if (!clientSnap.exists) {
      return jsonError('Client not found', 404);
    }

    // Build members map reusing existing MSDev Project schema
    const members: Record<string, Record<string, unknown>> = {
      [user.uid]: {
        role: 'admin',
        displayName: user.displayName,
        photoURL: '',
        email: user.email || '',
        joinedAt: admin.firestore.Timestamp.now(),
      },
    };

    const userIdsToFetch = Array.from(new Set([...data.managerUids, ...data.assigneeUids])).filter(
      (uid) => uid !== user.uid
    );

    if (userIdsToFetch.length > 0) {
      const userSnaps = await Promise.all(
        userIdsToFetch.map((uid) => adminDb.collection('users').doc(uid).get())
      );
      const managerSet = new Set(data.managerUids);
      for (const snap of userSnaps) {
        if (!snap.exists) continue;
        const u = snap.data() || {};
        members[snap.id] = {
          role: managerSet.has(snap.id) ? 'task_assigner' : 'member',
          displayName: String(u.displayName || u.email || 'Member'),
          photoURL: String(u.photoURL || ''),
          email: String(u.email || ''),
          joinedAt: admin.firestore.Timestamp.now(),
        };
      }
    }

    const derivedPrefix =
      data.taskPrefix ||
      data.name
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 5)
        .toUpperCase() ||
      'PRJ';

    const projectRef = adminDb.collection('projects').doc();
    const projectDoc = {
      id: projectRef.id,
      name: data.name,
      description: data.description || '',
      ownerId: user.uid,
      taskPrefix: derivedPrefix,
      status: 'active',
      completionPercentage: 0,
      members,
      github: {
        connected: false,
        repoOwner: '',
        repoName: '',
        repoUrl: '',
        webhookId: null,
        installationId: null,
        connectedAt: null,
      },
      stats: {
        totalTasks: 0,
        completedTasks: 0,
        inProgressTasks: 0,
        pendingTasks: 0,
        totalCommits: 0,
        totalMembers: Object.keys(members).length,
      },
      color: data.color,
      liveUrl: data.liveUrl || '',
      clientId,
      clientPortal: {
        enabled: true,
        clientVisibleName: data.clientVisibleName || data.name,
        clientVisibleDescription: data.clientVisibleDescription || '',
        expectedDeliveryDate: data.expectedDeliveryDate || null,
        completionStatus: 'not_started',
        overallProgress: 0,
        visibility: {
          showTimeline: true,
          showMilestones: true,
          showDeliverables: true,
          showDeliveryDate: true,
        },
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    const batch = adminDb.batch();
    batch.set(projectRef, projectDoc);
    batch.update(clientRef, {
      projectIds: admin.firestore.FieldValue.arrayUnion(projectRef.id),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    for (const memberUid of Object.keys(members)) {
      batch.set(
        adminDb.collection('users').doc(memberUid),
        { projectIds: admin.firestore.FieldValue.arrayUnion(projectRef.id) },
        { merge: true }
      );
    }

    await batch.commit();

    await writeAuditLog({
      action: 'project.created_for_client',
      entityType: 'project',
      entityId: projectRef.id,
      projectId: projectRef.id,
      clientId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: {
        name: data.name,
        memberCount: Object.keys(members).length,
        expectedDeliveryDate: data.expectedDeliveryDate || null,
      },
    });

    return NextResponse.json(
      {
        projectId: projectRef.id,
        name: data.name,
        clientId,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/clients/[clientId]/projects] Error:', error);
    return jsonError('Failed to create client project', 500);
  }
}
