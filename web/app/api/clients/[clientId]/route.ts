import { NextResponse } from 'next/server';
import { adminDb, adminAuth, admin } from '@/lib/firebase/admin';
import { requirePlatformAdmin, jsonError } from '@/lib/server/auth';
import { updateClientSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function GET(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'clients:get', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;

  const { clientId } = await context.params;
  if (!clientId) return jsonError('Missing clientId', 400);

  try {
    const snap = await adminDb.collection('clients').doc(clientId).get();
    if (!snap.exists) return jsonError('Client not found', 404);

    const d = snap.data() || {};
    const projectsSnap = await adminDb
      .collection('projects')
      .where('clientId', '==', clientId)
      .get();

    const projects = projectsSnap.docs.map((p) => {
      const pd = p.data() || {};
      const portal = (pd.clientPortal || {}) as Record<string, unknown>;
      return {
        id: p.id,
        name: String(pd.name || ''),
        description: String(pd.description || ''),
        liveUrl: String(pd.liveUrl || ''),
        color: String(pd.color || ''),
        status: String(pd.status || 'active'),
        clientPortalEnabled: Boolean(portal.enabled),
        overallProgress: Number(portal.overallProgress ?? pd.completionPercentage ?? 0),
        completionStatus: String(portal.completionStatus || 'in_progress'),
        expectedDeliveryDate: serializeTimestamp(portal.expectedDeliveryDate),
      };
    });

    return NextResponse.json({
      client: {
        id: snap.id,
        name: String(d.name || ''),
        company: String(d.company || ''),
        email: String(d.email || ''),
        phone: String(d.phone || ''),
        notes: String(d.notes || ''),
        authUid: d.authUid ? String(d.authUid) : null,
        status: d.status === 'inactive' ? 'inactive' : 'active',
        projectIds: Array.isArray(d.projectIds) ? d.projectIds.map(String) : [],
        createdBy: String(d.createdBy || ''),
        createdAt: serializeTimestamp(d.createdAt) || '',
        updatedAt: serializeTimestamp(d.updatedAt) || '',
      },
      projects,
    });
  } catch (error) {
    console.error('[GET /api/clients/[clientId]] Error:', error);
    return jsonError('Failed to load client', 500);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'clients:update', limit: 30, windowMs: 60_000 });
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

  const parsed = updateClientSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const ref = adminDb.collection('clients').doc(clientId);
    const snap = await ref.get();
    if (!snap.exists) return jsonError('Client not found', 404);

    const updates: Record<string, unknown> = {
      ...parsed.data,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (typeof parsed.data.email === 'string') {
      updates.email = parsed.data.email.toLowerCase();
    }

    if (parsed.data.authUid) {
      try {
        const userRec = await adminAuth.getUser(parsed.data.authUid);
        const existingClaims = userRec.customClaims || {};
        if (!existingClaims.role) {
          await adminAuth.setCustomUserClaims(userRec.uid, { ...existingClaims, role: 'client' });
        }
      } catch {
        return jsonError('Referenced Firebase Auth UID does not exist', 400);
      }
    }

    await ref.update(updates);

    await writeAuditLog({
      action: 'client.updated',
      entityType: 'client',
      entityId: clientId,
      clientId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: { updatedFields: Object.keys(parsed.data) },
    });

    const refreshed = await ref.get();
    const d = refreshed.data() || {};
    return NextResponse.json({
      client: {
        id: refreshed.id,
        name: String(d.name || ''),
        company: String(d.company || ''),
        email: String(d.email || ''),
        phone: String(d.phone || ''),
        notes: String(d.notes || ''),
        authUid: d.authUid ? String(d.authUid) : null,
        status: d.status === 'inactive' ? 'inactive' : 'active',
        projectIds: Array.isArray(d.projectIds) ? d.projectIds.map(String) : [],
        createdBy: String(d.createdBy || ''),
        createdAt: serializeTimestamp(d.createdAt) || '',
        updatedAt: serializeTimestamp(d.updatedAt) || '',
      },
    });
  } catch (error) {
    console.error('[PATCH /api/clients/[clientId]] Error:', error);
    return jsonError('Failed to update client', 500);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'clients:delete', limit: 15, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const { clientId } = await context.params;
  if (!clientId) return jsonError('Missing clientId', 400);

  try {
    const clientRef = adminDb.collection('clients').doc(clientId);
    const snap = await clientRef.get();
    if (!snap.exists) return jsonError('Client not found', 404);

    const clientData = snap.data() || {};

    // 1. Revoke all active access tokens belonging to this client
    const tokensSnap = await adminDb
      .collection('client_access_tokens')
      .where('clientId', '==', clientId)
      .get();
    const batch = adminDb.batch();
    let revokedTokens = 0;
    for (const tokDoc of tokensSnap.docs) {
      if (!tokDoc.data()?.revokedAt) {
        batch.update(tokDoc.ref, {
          revokedAt: admin.firestore.FieldValue.serverTimestamp(),
          revokedBy: user.uid,
        });
        revokedTokens++;
      }
    }

    // 2. Unlink projects and disable their client portal (never destroys internal project work)
    const projectsSnap = await adminDb
      .collection('projects')
      .where('clientId', '==', clientId)
      .get();
    for (const projDoc of projectsSnap.docs) {
      batch.set(
        projDoc.ref,
        {
          clientId: null,
          clientPortal: {
            enabled: false,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
        },
        { merge: true }
      );
    }

    // 3. Remove client payment records before deleting client doc
    const paymentsSnap = await clientRef.collection('payments').get();
    for (const payDoc of paymentsSnap.docs) {
      batch.delete(payDoc.ref);
    }

    // 4. Delete the client record itself
    batch.delete(clientRef);
    await batch.commit();

    await writeAuditLog({
      action: 'client.deleted',
      entityType: 'client',
      entityId: clientId,
      clientId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: {
        company: String(clientData.company || ''),
        unlinkedProjects: projectsSnap.size,
        revokedTokens,
      },
    });

    return NextResponse.json({
      deleted: true,
      clientId,
      unlinkedProjects: projectsSnap.size,
      revokedTokens,
    });
  } catch (error) {
    console.error('[DELETE /api/clients/[clientId]] Error:', error);
    return jsonError('Failed to delete client', 500);
  }
}
