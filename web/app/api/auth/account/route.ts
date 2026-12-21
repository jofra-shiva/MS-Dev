import { NextResponse } from 'next/server';
import { adminAuth, adminDb, admin } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog } from '@/lib/server/audit';

export async function DELETE(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'auth:delete-account', limit: 5, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  try {
    // Safety guard: prevent orphan organisations if user is sole owner with other members
    const userDoc = await adminDb.collection('users').doc(user.uid).get();
    const orgIdsRaw = userDoc.exists ? userDoc.data()?.organisationIds : [];
    const orgIds = Array.isArray(orgIdsRaw)
      ? orgIdsRaw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [];

    for (const orgId of orgIds) {
      const orgRef = adminDb.collection('organisations').doc(orgId);
      const orgSnap = await orgRef.get();
      if (!orgSnap.exists) continue;
      if (String(orgSnap.data()?.ownerUid || '') === user.uid) {
        const membersSnap = await orgRef.collection('members').get();
        if (membersSnap.size > 1) {
          return jsonError(
            `You own "${orgSnap.data()?.name || orgId}" which has other members. Remove other members or transfer ownership before deleting your account.`,
            409
          );
        }
      }
    }

    // Remove memberships from organisations where user is not sole owner
    const batch = adminDb.batch();
    for (const orgId of orgIds) {
      const orgRef = adminDb.collection('organisations').doc(orgId);
      const orgSnap = await orgRef.get();
      if (!orgSnap.exists) continue;
      if (String(orgSnap.data()?.ownerUid || '') !== user.uid) {
        batch.delete(orgRef.collection('members').doc(user.uid));
        batch.update(orgRef, {
          memberCount: admin.firestore.FieldValue.increment(-1),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
    }
    batch.delete(adminDb.collection('users').doc(user.uid));
    await batch.commit();

    await writeAuditLog({
      action: 'account.deleted',
      entityType: 'organisation_member',
      entityId: user.uid,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: user.isPlatformAdmin ? 'platform_admin' : 'user',
      details: { orgCount: orgIds.length },
    });

    await adminAuth.deleteUser(user.uid);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('[DELETE /api/auth/account] Error:', error);
    return jsonError('Failed to delete account. Please sign out, sign in again, and retry.', 500);
  }
}
