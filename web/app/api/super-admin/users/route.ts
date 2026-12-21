import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminAuth, adminDb, admin } from '@/lib/firebase/admin';
import { requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { sendAccountStatusEmail } from '@/lib/server/email/accountStatus';

const updateUserSchema = z.object({
  uid: z.string().trim().min(1).max(128),
  action: z.enum(['suspend', 'disable', 'restore']),
  reason: z.string().trim().max(400).optional().default(''),
});

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:users:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const url = new URL(req.url);
    const search = (url.searchParams.get('q') || '').trim().toLowerCase();

    const snap = await adminDb.collection('users').limit(300).get();
    const users = snap.docs
      .map((doc) => {
        const d = doc.data() || {};
        const rawStatus = String(d.status || 'active');
        const status =
          rawStatus === 'suspended' || rawStatus === 'disabled' || rawStatus === 'deleted'
            ? rawStatus
            : 'active';
        const scb = d.statusChangedBy as Record<string, unknown> | undefined;
        return {
          uid: doc.id,
          email: String(d.email || ''),
          displayName: String(d.displayName || ''),
          photoURL: String(d.photoURL || ''),
          status,
          statusChangedBy: scb
            ? {
                name: String(scb.name || 'Admin'),
                role: String(scb.role || 'Admin'),
                reason: String(scb.reason || ''),
                organisationName: scb.organisationName ? String(scb.organisationName) : null,
                at: serializeTimestamp(scb.at),
              }
            : null,
          organisationCount: Array.isArray(d.organisationIds) ? d.organisationIds.length : 0,
          projectCount: Array.isArray(d.projectIds) ? d.projectIds.length : 0,
          emailVerified: Boolean(d.emailVerified),
          lastActive: serializeTimestamp(d.lastActive),
          createdAt: serializeTimestamp(d.createdAt),
        };
      })
      .filter(
        (u) =>
          !search ||
          u.email.toLowerCase().includes(search) ||
          u.displayName.toLowerCase().includes(search) ||
          u.uid.toLowerCase() === search
      );

    return NextResponse.json({ users });
  } catch (error) {
    console.error('[GET /api/super-admin/users] Error:', error);
    return jsonError('Failed to load users', 500);
  }
}

export async function PATCH(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:users:patch', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) return jsonError('Invalid request payload', 400);

  const { uid, action, reason } = parsed.data;
  if (uid === user.uid) {
    return jsonError('You cannot suspend or disable your own Super Admin account', 400);
  }

  try {
    const userRef = adminDb.collection('users').doc(uid);
    const targetSnap = await userRef.get();
    const targetData = targetSnap.exists ? targetSnap.data() || {} : {};
    const targetEmail = String(targetData.email || '');
    const targetName = String(targetData.displayName || targetEmail.split('@')[0] || 'User');

    const nextStatus =
      action === 'suspend' ? 'suspended' : action === 'disable' ? 'disabled' : 'active';

    const actorInfo = {
      uid: user.uid,
      name: user.displayName,
      email: user.email || '',
      role: 'Super Admin',
      reason: reason || '',
      organisationName: null,
      at: new Date().toISOString(),
    };

    await userRef.set(
      {
        status: nextStatus,
        statusChangedBy: nextStatus === 'active' ? null : actorInfo,
        suspendedReason: nextStatus === 'active' ? null : reason || `${nextStatus} by Super Admin`,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    // Revoke refresh tokens & disable/re-enable Auth login accordingly
    if (action === 'suspend' || action === 'disable') {
      await adminAuth.revokeRefreshTokens(uid).catch(() => {});
    }

    // Send transactional email notifying the user who performed the action
    let emailSent = false;
    let emailError: string | null = null;
    if (targetEmail) {
      const emailRes = await sendAccountStatusEmail({
        to: targetEmail,
        recipientName: targetName,
        action: action === 'suspend' ? 'suspended' : action === 'disable' ? 'disabled' : 'restored',
        actorName: user.displayName,
        actorRole: 'Super Admin',
        reason,
      });
      emailSent = emailRes.success;
      emailError = emailRes.success ? null : emailRes.errorMessage;
    }

    await writeAuditLog({
      action:
        action === 'suspend'
          ? 'user.suspended'
          : action === 'disable'
            ? 'user.disabled'
            : 'user.restored',
      entityType: 'organisation_member',
      entityId: uid,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'super_admin',
      details: { reason, targetEmail, emailSent },
    });

    return NextResponse.json({
      ok: true,
      uid,
      status: nextStatus,
      statusChangedBy: nextStatus === 'active' ? null : actorInfo,
      emailSent,
      emailError,
    });
  } catch (error) {
    console.error('[PATCH /api/super-admin/users] Error:', error);
    return jsonError('Failed to update user status', 500);
  }
}

export async function DELETE(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:users:delete', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const url = new URL(req.url);
  const uid = (url.searchParams.get('uid') || '').trim();
  const reason = (url.searchParams.get('reason') || '').trim();
  if (!uid) return jsonError('User uid is required', 400);
  if (uid === user.uid) {
    return jsonError('You cannot delete your own Super Admin account', 400);
  }

  try {
    const userRef = adminDb.collection('users').doc(uid);
    const targetSnap = await userRef.get();
    const targetData = targetSnap.exists ? targetSnap.data() || {} : {};
    const targetEmail = String(targetData.email || '');
    const targetName = String(targetData.displayName || targetEmail.split('@')[0] || 'User');
    const orgIds = Array.isArray(targetData.organisationIds)
      ? targetData.organisationIds.filter((v): v is string => typeof v === 'string')
      : [];

    const actorInfo = {
      uid: user.uid,
      name: user.displayName,
      email: user.email || '',
      role: 'Super Admin',
      reason: reason || '',
      organisationName: null,
      at: new Date().toISOString(),
    };

    // Preserve ALL previous activities/tasks/commits/audit logs — soft-delete user doc
    // and remove from active organisation memberships.
    const batch = adminDb.batch();
    batch.set(
      userRef,
      {
        status: 'deleted',
        statusChangedBy: actorInfo,
        deletedAt: admin.firestore.FieldValue.serverTimestamp(),
        organisationIds: [],
        activeOrganisationId: null,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    for (const orgId of orgIds) {
      const orgRef = adminDb.collection('organisations').doc(orgId);
      const memRef = orgRef.collection('members').doc(uid);
      const memSnap = await memRef.get();
      if (memSnap.exists) {
        batch.delete(memRef);
        batch.update(orgRef, {
          memberCount: admin.firestore.FieldValue.increment(-1),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
    }
    await batch.commit();

    // Remove Firebase Auth login so user cannot sign back in
    await adminAuth.deleteUser(uid).catch(() => {});

    let emailSent = false;
    let emailError: string | null = null;
    if (targetEmail) {
      const emailRes = await sendAccountStatusEmail({
        to: targetEmail,
        recipientName: targetName,
        action: 'deleted',
        actorName: user.displayName,
        actorRole: 'Super Admin',
        reason,
      });
      emailSent = emailRes.success;
      emailError = emailRes.success ? null : emailRes.errorMessage;
    }

    await writeAuditLog({
      action: 'user.deleted',
      entityType: 'organisation_member',
      entityId: uid,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'super_admin',
      details: { targetEmail, reason, preservedHistory: true, emailSent },
    });

    return NextResponse.json({ deleted: true, uid, emailSent, emailError });
  } catch (error) {
    console.error('[DELETE /api/super-admin/users] Error:', error);
    return jsonError('Failed to delete user account', 500);
  }
}
