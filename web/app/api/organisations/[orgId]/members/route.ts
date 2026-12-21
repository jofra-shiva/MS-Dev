import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminAuth, adminDb, admin } from '@/lib/firebase/admin';
import { jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { invitableOrganisationRoleSchema } from '@/lib/server/schemas';
import { writeAuditLog } from '@/lib/server/audit';
import { sendAccountStatusEmail } from '@/lib/server/email/accountStatus';
import {
  requireOrgAccess,
  requireOrgAdmin,
  serializeOrgMember,
} from '@/lib/server/organisations';

const patchMemberSchema = z.object({
  uid: z.string().trim().min(1).max(128),
  role: invitableOrganisationRoleSchema.optional(),
  action: z.enum(['suspend', 'disable', 'restore']).optional(),
  reason: z.string().trim().max(400).optional().default(''),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-members:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAccess(req, orgId);
  if ('response' in access) return access.response;

  try {
    const snap = await adminDb
      .collection('organisations')
      .doc(orgId)
      .collection('members')
      .get();

    const members = snap.docs
      .map((doc) => serializeOrgMember(doc.id, (doc.data() || {}) as Record<string, unknown>))
      .sort((a, b) => {
        const order: Record<string, number> = { owner: 0, admin: 1, manager: 2, member: 3, viewer: 4 };
        return (order[a.role] ?? 5) - (order[b.role] ?? 5);
      });

    return NextResponse.json({ members });
  } catch (error) {
    console.error('[GET /api/organisations/[orgId]/members] Error:', error);
    return jsonError('Failed to load organisation members', 500);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-members:update', limit: 30, windowMs: 60_000 });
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

  const parsed = patchMemberSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError('Invalid member update payload', 400);
  }

  try {
    const { uid, role: nextRole, action, reason } = parsed.data;
    const memberRef = adminDb.collection('organisations').doc(orgId).collection('members').doc(uid);
    const memberSnap = await memberRef.get();
    if (!memberSnap.exists) return jsonError('Member not found', 404);

    const memberData = memberSnap.data() || {};
    const currentRole = String(memberData.role || 'member');
    const orgName = String(access.orgData.name || 'Organisation');
    const targetEmail = String(memberData.email || '');
    const targetName = String(memberData.displayName || targetEmail.split('@')[0] || 'Member');
    const actorRoleLabel =
      access.role === 'platform_admin'
        ? 'Super Admin'
        : access.role === 'owner'
          ? 'Organisation Owner'
          : 'Organisation Admin';

    if (currentRole === 'owner') {
      return jsonError('The Organisation Owner cannot be modified or suspended here', 403);
    }

    // ── Suspend / Disable / Restore Member (preserves all previous activities!) ──
    if (action) {
      if (currentRole === 'admin' && access.role !== 'owner' && access.role !== 'platform_admin') {
        return jsonError('Only the Organisation Owner can suspend or disable an Admin', 403);
      }

      const nextStatus =
        action === 'suspend' ? 'suspended' : action === 'disable' ? 'disabled' : 'active';

      const actorInfo = {
        uid: access.user.uid,
        name: access.user.displayName,
        email: access.user.email || '',
        role: actorRoleLabel,
        reason: reason || '',
        organisationName: orgName,
        at: new Date().toISOString(),
      };

      const batch = adminDb.batch();
      batch.update(memberRef, {
        status: nextStatus,
        statusChangedBy: nextStatus === 'active' ? null : actorInfo,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      // Mirror status onto global user doc so logging in shows ONLY the disabled screen
      // (never affects Super Admin accounts).
      const targetUserRef = adminDb.collection('users').doc(uid);
      const targetUserSnap = await targetUserRef.get();
      const targetPlatformRole = String(targetUserSnap.data()?.platformRole || '');
      if (targetPlatformRole !== 'super_admin') {
        batch.set(
          targetUserRef,
          {
            status: nextStatus,
            statusChangedBy: nextStatus === 'active' ? null : actorInfo,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }
      await batch.commit();

      if (action === 'suspend' || action === 'disable') {
        await adminAuth.revokeRefreshTokens(uid).catch(() => {});
      }

      let emailSent = false;
      if (targetEmail) {
        const emailRes = await sendAccountStatusEmail({
          to: targetEmail,
          recipientName: targetName,
          action: action === 'suspend' ? 'suspended' : action === 'disable' ? 'disabled' : 'restored',
          actorName: access.user.displayName,
          actorRole: actorRoleLabel,
          organisationName: orgName,
          reason,
        });
        emailSent = emailRes.success;
      }

      await writeAuditLog({
        action:
          action === 'suspend'
            ? 'organisation_member.suspended'
            : action === 'disable'
              ? 'organisation_member.disabled'
              : 'organisation_member.restored',
        entityType: 'organisation_member',
        entityId: uid,
        organisationId: orgId,
        actorUid: access.user.uid,
        actorEmail: access.user.email,
        actorRole: access.role,
        details: { targetEmail, reason, emailSent, preservedHistory: true },
      });

      const updated = await memberRef.get();
      return NextResponse.json({
        member: serializeOrgMember(uid, (updated.data() || {}) as Record<string, unknown>),
        emailSent,
      });
    }

    // ── Role Change ──
    if (!nextRole) {
      return jsonError('Provide role or action', 400);
    }
    if (nextRole === 'admin' && access.role !== 'owner' && access.role !== 'platform_admin') {
      return jsonError('Only the Organisation Owner can assign the Admin role', 403);
    }

    await memberRef.update({ role: nextRole });

    try {
      const { sendInAppNotification } = await import('@/lib/server/notifications');
      await sendInAppNotification({
        recipientUserId: uid,
        orgId,
        actorUserId: access.user.uid,
        actorName: access.user.displayName,
        type: 'org_role_changed',
        category: 'organisation',
        title: 'Your organisation role changed',
        message: `${access.user.displayName} updated your role in ${orgName} to ${nextRole}.`,
        relatedEntityType: 'organisation',
        relatedEntityId: orgId,
        actionUrl: `/organisations/${encodeURIComponent(orgId)}`,
      });
    } catch {
      // Non-blocking
    }

    await writeAuditLog({
      action: 'organisation_member.role_updated',
      entityType: 'organisation_member',
      entityId: uid,
      organisationId: orgId,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: { previousRole: currentRole, nextRole },
    });

    const updated = await memberRef.get();
    return NextResponse.json({
      member: serializeOrgMember(uid, (updated.data() || {}) as Record<string, unknown>),
    });
  } catch (error) {
    console.error('[PATCH /api/organisations/[orgId]/members] Error:', error);
    return jsonError('Failed to update member', 500);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-members:delete', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  const url = new URL(req.url);
  const targetUid = (url.searchParams.get('uid') || '').trim();
  const reason = (url.searchParams.get('reason') || '').trim();
  if (!targetUid) return jsonError('Member uid is required', 400);

  try {
    const orgRef = adminDb.collection('organisations').doc(orgId);
    const memberRef = orgRef.collection('members').doc(targetUid);
    const memberSnap = await memberRef.get();
    if (!memberSnap.exists) return jsonError('Member not found', 404);

    const memberData = memberSnap.data() || {};
    const targetRole = String(memberData.role || 'member');
    const targetEmail = String(memberData.email || '');
    const targetName = String(memberData.displayName || targetEmail.split('@')[0] || 'Member');
    const orgName = String(access.orgData.name || 'Organisation');
    const actorRoleLabel =
      access.role === 'platform_admin'
        ? 'Super Admin'
        : access.role === 'owner'
          ? 'Organisation Owner'
          : 'Organisation Admin';

    if (targetRole === 'owner') {
      return jsonError('The Organisation Owner cannot be removed', 403);
    }
    if (targetRole === 'admin' && access.role !== 'owner' && access.role !== 'platform_admin') {
      return jsonError('Only the Organisation Owner can remove an Admin', 403);
    }

    const batch = adminDb.batch();
    batch.delete(memberRef);
    batch.update(orgRef, {
      memberCount: admin.firestore.FieldValue.increment(-1),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    batch.set(
      adminDb.collection('users').doc(targetUid),
      {
        organisationIds: admin.firestore.FieldValue.arrayRemove(orgId),
      },
      { merge: true }
    );
    await batch.commit();

    let emailSent = false;
    if (targetEmail) {
      const emailRes = await sendAccountStatusEmail({
        to: targetEmail,
        recipientName: targetName,
        action: 'removed',
        actorName: access.user.displayName,
        actorRole: actorRoleLabel,
        organisationName: orgName,
        reason,
      });
      emailSent = emailRes.success;
    }

    await writeAuditLog({
      action: 'organisation_member.removed',
      entityType: 'organisation_member',
      entityId: targetUid,
      organisationId: orgId,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: { removedRole: targetRole, targetEmail, reason, emailSent, preservedHistory: true },
    });

    return NextResponse.json({ deleted: true, uid: targetUid, emailSent });
  } catch (error) {
    console.error('[DELETE /api/organisations/[orgId]/members] Error:', error);
    return jsonError('Failed to remove member', 500);
  }
}
