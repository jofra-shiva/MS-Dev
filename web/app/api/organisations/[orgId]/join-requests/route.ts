import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import {
  submitJoinRequestSchema,
  reviewJoinRequestSchema,
  formatZodError,
} from '@/lib/server/schemas';
import { writeAuditLog } from '@/lib/server/audit';
import { requireOrgAdmin, serializeJoinRequest } from '@/lib/server/organisations';

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-requests:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  try {
    const snap = await adminDb
      .collection('organisations')
      .doc(orgId)
      .collection('join_requests')
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get();

    const requests = snap.docs.map((doc) =>
      serializeJoinRequest(doc.id, (doc.data() || {}) as Record<string, unknown>)
    );
    return NextResponse.json({ requests });
  } catch (error) {
    console.error('[GET /api/organisations/[orgId]/join-requests] Error:', error);
    return jsonError('Failed to load join requests', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-requests:create', limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = submitJoinRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  const { orgId } = await context.params;
  try {
    const orgRef = adminDb.collection('organisations').doc(orgId);
    const orgSnap = await orgRef.get();
    if (!orgSnap.exists) return jsonError('Organisation not found', 404);
    const orgData = orgSnap.data() || {};
    if (orgData.allowJoinRequests === false) {
      return jsonError('This organisation is not accepting join requests. Ask an Admin for an invitation.', 403);
    }

    const existingMember = await orgRef.collection('members').doc(user.uid).get();
    if (existingMember.exists) {
      return jsonError('You are already a member of this organisation', 409);
    }

    const existingPending = await orgRef
      .collection('join_requests')
      .where('uid', '==', user.uid)
      .where('status', '==', 'pending')
      .limit(1)
      .get();

    if (!existingPending.empty) {
      return jsonError('You already have a pending join request for this organisation', 409);
    }

    const userDoc = await adminDb.collection('users').doc(user.uid).get();
    const userPhoto = userDoc.exists && typeof userDoc.data()?.photoURL === 'string'
      ? String(userDoc.data()?.photoURL)
      : '';

    const requestRef = orgRef.collection('join_requests').doc();
    await requestRef.set({
      id: requestRef.id,
      orgId,
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName,
      photoURL: userPhoto,
      message: parsed.data.message,
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      reviewedBy: null,
      reviewedAt: null,
    });

    await writeAuditLog({
      action: 'organisation_join_request.submitted',
      entityType: 'organisation_join_request',
      entityId: requestRef.id,
      organisationId: orgId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'requester',
      details: {},
    });

    const createdSnap = await requestRef.get();
    return NextResponse.json(
      { request: serializeJoinRequest(requestRef.id, (createdSnap.data() || {}) as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/organisations/[orgId]/join-requests] Error:', error);
    return jsonError('Failed to submit join request', 500);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-requests:review', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = reviewJoinRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const { requestId, action, role } = parsed.data;
    if (action === 'approve' && role === 'admin' && access.role !== 'owner' && access.role !== 'platform_admin') {
      return jsonError('Only the Organisation Owner can approve a member as Admin', 403);
    }

    const orgRef = adminDb.collection('organisations').doc(orgId);
    const reqRef = orgRef.collection('join_requests').doc(requestId);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) return jsonError('Join request not found', 404);
    const reqData = reqSnap.data() || {};
    if (reqData.status !== 'pending') {
      return jsonError('This join request has already been reviewed', 409);
    }

    const targetUid = String(reqData.uid || '');
    const batch = adminDb.batch();
    batch.update(reqRef, {
      status: action === 'approve' ? 'approved' : 'rejected',
      reviewedBy: access.user.uid,
      reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (action === 'approve' && targetUid) {
      const memberRef = orgRef.collection('members').doc(targetUid);
      const existingMember = await memberRef.get();
      if (!existingMember.exists) {
        batch.set(memberRef, {
          uid: targetUid,
          email: String(reqData.email || ''),
          displayName: String(reqData.displayName || 'Member'),
          photoURL: String(reqData.photoURL || ''),
          role,
          status: 'active',
          joinedAt: admin.firestore.FieldValue.serverTimestamp(),
          invitedBy: access.user.uid,
        });
        batch.update(orgRef, {
          memberCount: admin.firestore.FieldValue.increment(1),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
      batch.set(
        adminDb.collection('users').doc(targetUid),
        {
          organisationIds: admin.firestore.FieldValue.arrayUnion(orgId),
          activeOrganisationId: orgId,
        },
        { merge: true }
      );
    }

    await batch.commit();

    try {
      const { sendInAppNotification } = await import('@/lib/server/notifications');
      if (targetUid) {
        await sendInAppNotification({
          recipientUserId: targetUid,
          orgId,
          actorUserId: access.user.uid,
          actorName: access.user.displayName,
          type: action === 'approve' ? 'org_join_approved' : 'org_join_rejected',
          category: 'organisation',
          title: action === 'approve' ? 'Join request approved' : 'Join request declined',
          message:
            action === 'approve'
              ? `Your request to join ${String(access.orgData.name || 'the organisation')} was approved as ${role}.`
              : `Your request to join ${String(access.orgData.name || 'the organisation')} was declined.`,
          relatedEntityType: 'organisation',
          relatedEntityId: orgId,
          actionUrl: action === 'approve' ? `/organisations/${encodeURIComponent(orgId)}` : '/onboarding',
        });
      }
    } catch {
      // Non-blocking
    }

    await writeAuditLog({
      action: action === 'approve' ? 'organisation_join_request.approved' : 'organisation_join_request.rejected',
      entityType: 'organisation_join_request',
      entityId: requestId,
      organisationId: orgId,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: { targetUid, assignedRole: action === 'approve' ? role : null },
    });

    const updatedSnap = await reqRef.get();
    return NextResponse.json({
      request: serializeJoinRequest(requestId, (updatedSnap.data() || {}) as Record<string, unknown>),
    });
  } catch (error) {
    console.error('[PATCH /api/organisations/[orgId]/join-requests] Error:', error);
    return jsonError('Failed to review join request', 500);
  }
}
