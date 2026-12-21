import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectAdmin, requireProjectMember, jsonError } from '@/lib/server/auth';
import { updateClientPortalSettingsSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'portal-settings:get', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId } = await context.params;
  const authResult = await requireProjectMember(req, projectId, [
    'platform_admin',
    'admin',
    'task_assigner',
    'member',
  ]);
  if ('response' in authResult) return authResult.response;

  const { projectData, role } = authResult;
  const portal = (projectData.clientPortal || {}) as Record<string, unknown>;
  const vis = (portal.visibility || {}) as Record<string, unknown>;

  let clientInfo: { id: string; name: string; company: string; status: string } | null = null;
  if (projectData.clientId && typeof projectData.clientId === 'string') {
    const clientSnap = await adminDb.collection('clients').doc(projectData.clientId).get();
    if (clientSnap.exists) {
      const cd = clientSnap.data() || {};
      clientInfo = {
        id: clientSnap.id,
        name: String(cd.name || ''),
        company: String(cd.company || ''),
        status: String(cd.status || 'active'),
      };
    }
  }

  return NextResponse.json({
    projectId,
    role,
    clientId: projectData.clientId ? String(projectData.clientId) : null,
    client: clientInfo,
    clientPortal: {
      enabled: Boolean(portal.enabled),
      clientVisibleName: String(portal.clientVisibleName || projectData.name || ''),
      clientVisibleDescription: String(portal.clientVisibleDescription || ''),
      expectedDeliveryDate: serializeTimestamp(portal.expectedDeliveryDate),
      completionStatus: String(portal.completionStatus || 'in_progress'),
      overallProgress: Number(portal.overallProgress ?? 0),
      visibility: {
        showTimeline: vis.showTimeline !== false,
        showMilestones: vis.showMilestones !== false,
        showDeliverables: vis.showDeliverables !== false,
        showDeliveryDate: vis.showDeliveryDate !== false,
        showPayments: vis.showPayments !== false,
      },
      updatedAt: serializeTimestamp(portal.updatedAt),
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'portal-settings:update', limit: 30, windowMs: 60_000 });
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

  const parsed = updateClientPortalSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const data = parsed.data;
    const existingPortal = (projectData.clientPortal || {}) as Record<string, unknown>;
    const existingVis = (existingPortal.visibility || {}) as Record<string, unknown>;

    const updates: Record<string, unknown> = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (data.clientId !== undefined) {
      const previousClientId = projectData.clientId ? String(projectData.clientId) : null;

      if (data.clientId) {
        const clientSnap = await adminDb.collection('clients').doc(data.clientId).get();
        if (!clientSnap.exists) return jsonError('Referenced client not found', 404);
        await clientSnap.ref.update({
          projectIds: admin.firestore.FieldValue.arrayUnion(projectId),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }

      // If client was removed or replaced, unlink previous client and revoke its active tokens for this project.
      if (previousClientId && previousClientId !== data.clientId) {
        await adminDb
          .collection('clients')
          .doc(previousClientId)
          .update({
            projectIds: admin.firestore.FieldValue.arrayRemove(projectId),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          })
          .catch(() => {});

        const oldTokens = await adminDb
          .collection('client_access_tokens')
          .where('projectId', '==', projectId)
          .where('clientId', '==', previousClientId)
          .get();

        if (!oldTokens.empty) {
          const revokeBatch = adminDb.batch();
          for (const tDoc of oldTokens.docs) {
            if (!tDoc.data().revokedAt) {
              revokeBatch.update(tDoc.ref, {
                revokedAt: admin.firestore.FieldValue.serverTimestamp(),
                revokedBy: user.uid,
              });
            }
          }
          await revokeBatch.commit();
        }
      }

      updates.clientId = data.clientId;
    }

    const nextPortal: Record<string, unknown> = {
      enabled: data.enabled ?? Boolean(existingPortal.enabled),
      clientVisibleName:
        data.clientVisibleName ?? String(existingPortal.clientVisibleName || projectData.name || ''),
      clientVisibleDescription:
        data.clientVisibleDescription ?? String(existingPortal.clientVisibleDescription || ''),
      expectedDeliveryDate:
        data.expectedDeliveryDate !== undefined
          ? data.expectedDeliveryDate
          : existingPortal.expectedDeliveryDate ?? null,
      completionStatus: data.completionStatus ?? String(existingPortal.completionStatus || 'in_progress'),
      overallProgress: Number(existingPortal.overallProgress ?? 0),
      visibility: {
        showTimeline: data.visibility?.showTimeline ?? existingVis.showTimeline !== false,
        showMilestones: data.visibility?.showMilestones ?? existingVis.showMilestones !== false,
        showDeliverables: data.visibility?.showDeliverables ?? existingVis.showDeliverables !== false,
        showDeliveryDate: data.visibility?.showDeliveryDate ?? existingVis.showDeliveryDate !== false,
        showPayments: data.visibility?.showPayments ?? existingVis.showPayments !== false,
      },
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    updates.clientPortal = nextPortal;

    await adminDb.collection('projects').doc(projectId).set(updates, { merge: true });

    await writeAuditLog({
      action: 'project.client_portal_updated',
      entityType: 'project',
      entityId: projectId,
      projectId,
      clientId: (data.clientId ?? projectData.clientId ?? null) as string | null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: {
        enabled: nextPortal.enabled,
        completionStatus: nextPortal.completionStatus,
        expectedDeliveryDate: nextPortal.expectedDeliveryDate,
        visibility: nextPortal.visibility,
      },
    });

    return NextResponse.json({
      projectId,
      clientId: updates.clientId !== undefined ? updates.clientId : projectData.clientId || null,
      clientPortal: {
        ...nextPortal,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('[PATCH /api/projects/[projectId]/client-settings] Error:', error);
    return jsonError('Failed to update client portal settings', 500);
  }
}
