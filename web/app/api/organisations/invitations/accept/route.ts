import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import {
  acceptOrgInvitationSchema,
  acceptPendingInviteByIdSchema,
  formatZodError,
} from '@/lib/server/schemas';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { hashOrgInviteToken, serializeOrganisation } from '@/lib/server/organisations';

export async function POST(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'org-invites:accept', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  try {
    let inviteDoc: FirebaseFirestore.DocumentSnapshot | null = null;

    if (typeof body.orgId === 'string' && typeof body.inviteId === 'string') {
      const parsedById = acceptPendingInviteByIdSchema.safeParse(body);
      if (!parsedById.success) {
        return jsonError(formatZodError(parsedById.error), 400);
      }
      if (!user.emailVerified || !user.email) {
        return jsonError('A verified email address is required to accept an invitation by ID', 403);
      }
      const ref = adminDb
        .collection('organisations')
        .doc(parsedById.data.orgId)
        .collection('invitations')
        .doc(parsedById.data.inviteId);
      const snap = await ref.get();
      if (!snap.exists) {
        return jsonError('Invitation not found', 404);
      }
      inviteDoc = snap;
    } else {
      const parsed = acceptOrgInvitationSchema.safeParse(body);
      if (!parsed.success) {
        return jsonError(formatZodError(parsed.error), 400);
      }
      const tokenHash = hashOrgInviteToken(parsed.data.token);
      const snap = await adminDb
        .collectionGroup('invitations')
        .where('tokenHash', '==', tokenHash)
        .limit(1)
        .get();

      if (snap.empty) {
        return jsonError('Invitation not found or invalid', 404);
      }
      inviteDoc = snap.docs[0];
    }

    const inviteData = (inviteDoc.data() || {}) as Record<string, unknown>;
    const orgId = String(inviteData.orgId || '');
    const status = String(inviteData.status || '');
    const invitedEmail = String(inviteData.email || '').toLowerCase();
    const expiresAtIso = serializeTimestamp(inviteData.expiresAt);

    if (status !== 'pending') {
      return jsonError(`This invitation is no longer active (${status})`, 400);
    }
    if (expiresAtIso && new Date(expiresAtIso).getTime() < Date.now()) {
      await inviteDoc.ref.update({ status: 'expired' });
      return jsonError('This invitation has expired', 410);
    }
    if (!user.email || user.email.toLowerCase() !== invitedEmail) {
      return jsonError('Please sign in with the exact email address this invitation was sent to', 403);
    }

    const orgRef = adminDb.collection('organisations').doc(orgId);
    const orgSnap = await orgRef.get();
    if (!orgSnap.exists) {
      return jsonError('Organisation no longer exists', 404);
    }

    const memberRef = orgRef.collection('members').doc(user.uid);
    const existingMember = await memberRef.get();
    const userDoc = await adminDb.collection('users').doc(user.uid).get();
    const userPhoto =
      userDoc.exists && typeof userDoc.data()?.photoURL === 'string'
        ? String(userDoc.data()?.photoURL)
        : '';

    const assignedRole = String(inviteData.role || 'member');
    const batch = adminDb.batch();

    if (!existingMember.exists) {
      batch.set(memberRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: userPhoto,
        role: assignedRole,
        status: 'active',
        joinedAt: admin.firestore.FieldValue.serverTimestamp(),
        invitedBy: inviteData.invitedBy || null,
      });
      batch.update(orgRef, {
        memberCount: admin.firestore.FieldValue.increment(1),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    batch.update(inviteDoc.ref, {
      status: 'accepted',
      acceptedBy: user.uid,
      acceptedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    batch.set(
      adminDb.collection('users').doc(user.uid),
      {
        organisationIds: admin.firestore.FieldValue.arrayUnion(orgId),
        activeOrganisationId: orgId,
      },
      { merge: true }
    );
    await batch.commit();

    if (!existingMember.exists) {
      try {
        const { getOrgAdminUids, sendInAppNotificationsBatch } = await import('@/lib/server/notifications');
        const adminUids = await getOrgAdminUids(orgId);
        await sendInAppNotificationsBatch(adminUids, {
          orgId,
          actorUserId: user.uid,
          actorName: user.displayName,
          actorPhotoURL: userPhoto,
          type: 'org_member_joined',
          category: 'organisation',
          title: 'New member joined organisation',
          message: `${user.displayName} accepted an invitation and joined ${String(orgSnap.data()?.name || 'your organisation')} as ${assignedRole}.`,
          relatedEntityType: 'organisation',
          relatedEntityId: orgId,
          actionUrl: `/organisations/${encodeURIComponent(orgId)}`,
          idempotencyKey: `org:join:${orgId}:${user.uid}`,
        });
      } catch {
        // Non-blocking
      }
    }

    await writeAuditLog({
      action: 'organisation_invitation.accepted',
      entityType: 'organisation_invitation',
      entityId: inviteDoc.id,
      organisationId: orgId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: assignedRole,
      details: { alreadyMember: existingMember.exists },
    });

    return NextResponse.json({
      organisation: serializeOrganisation(orgId, (orgSnap.data() || {}) as Record<string, unknown>),
      role: existingMember.exists ? String(existingMember.data()?.role || assignedRole) : assignedRole,
    });
  } catch (error) {
    console.error('[POST /api/organisations/invitations/accept] Error:', error);
    return jsonError('Failed to accept invitation', 500);
  }
}
