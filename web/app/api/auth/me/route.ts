import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import {
  getPendingOrgInvitationsForEmail,
  getUserOrganisations,
} from '@/lib/server/organisations';
import { getDefaultPermissionsForRole } from '@/lib/server/permissions';
import { serializeTimestamp } from '@/lib/server/audit';

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'auth:me', limit: 120, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req, { allowSuspended: true });
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  // Suspended / disabled / deleted accounts receive ONLY status info — zero workspace data.
  if (!user.isSuperAdmin && user.accountStatus !== 'active') {
    return NextResponse.json({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      displayName: user.displayName,
      photoURL: '',
      isSuperAdmin: false,
      isPlatformAdmin: false,
      accountRole: 'staff',
      accountType: null,
      pendingOrgName: null,
      accountStatus: user.accountStatus,
      statusChangedBy: user.statusChangedBy || null,
      hasExistingProjects: false,
      activeOrganisationId: null,
      activeOrganisationRole: null,
      organisations: [],
      pendingInvitations: [],
    });
  }

  try {
    const [userDoc, organisations, clientByUidSnap, projectsAsMemberSnap, pendingInvitations, orgRequestsSnap] =
      await Promise.all([
        adminDb.collection('users').doc(user.uid).get(),
        getUserOrganisations(user.uid),
        adminDb.collection('clients').where('authUid', '==', user.uid).limit(1).get(),
        adminDb
          .collection('projects')
          .where(`members.${user.uid}.role`, 'in', ['admin', 'member', 'viewer', 'task_assigner'])
          .limit(1)
          .get(),
        user.emailVerified ? getPendingOrgInvitationsForEmail(user.email) : Promise.resolve([]),
        adminDb.collection('organisation_requests').where('ownerUid', '==', user.uid).limit(5).get(),
      ]);

    const latestOrgRequest = orgRequestsSnap.docs
      .map((doc) => {
        const d = doc.data() || {};
        return {
          id: doc.id,
          name: String(d.name || ''),
          slug: String(d.slug || doc.id),
          organisationType: String(d.organisationType || 'Software Company'),
          teamSize: String(d.teamSize || '1-5'),
          phone: d.phone ? String(d.phone) : null,
          website: d.website ? String(d.website) : null,
          description: d.description ? String(d.description) : null,
          ownerUid: String(d.ownerUid || ''),
          ownerName: String(d.ownerName || ''),
          ownerEmail: String(d.ownerEmail || ''),
          emailVerified: Boolean(d.emailVerified),
          status:
            d.status === 'approved'
              ? ('approved' as const)
              : d.status === 'rejected'
                ? ('rejected' as const)
                : ('pending_approval' as const),
          rejectionReason: d.rejectionReason ? String(d.rejectionReason) : null,
          approvedOrgId: d.approvedOrgId ? String(d.approvedOrgId) : null,
          reviewedBy: d.reviewedBy ? String(d.reviewedBy) : null,
          reviewedAt: serializeTimestamp(d.reviewedAt),
          createdAt: serializeTimestamp(d.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0] || null;

    const pendingOrgRequest =
      latestOrgRequest && latestOrgRequest.status !== 'approved' ? latestOrgRequest : null;

    const userData = userDoc.exists ? userDoc.data() || {} : {};
    const hasClientRecord = !clientByUidSnap.empty || user.claims.role === 'client';
    const hasExistingProjects = !projectsAsMemberSnap.empty;

    let accountRole: 'super_admin' | 'admin' | 'client' | 'staff' = 'staff';
    if (user.isSuperAdmin) {
      accountRole = 'super_admin';
    } else if (user.isPlatformAdmin) {
      accountRole = 'admin';
    } else if (hasClientRecord && !hasExistingProjects && organisations.length === 0) {
      accountRole = 'client';
    }

    const activeOrgId =
      typeof userData.activeOrganisationId === 'string' &&
      organisations.some((o) => o.id === userData.activeOrganisationId)
        ? String(userData.activeOrganisationId)
        : organisations[0]?.id || null;

    const activeOrgRole = activeOrgId
      ? organisations.find((o) => o.id === activeOrgId)?.role || null
      : null;

    const effectiveRole = user.isSuperAdmin
      ? 'super_admin'
      : accountRole === 'client'
        ? 'client'
        : activeOrgRole || (hasExistingProjects ? 'member' : null);

    const effectivePermissions = getDefaultPermissionsForRole(effectiveRole);

    const accountType =
      userData.accountType === 'individual' || userData.accountType === 'organisation'
        ? userData.accountType
        : null;
    const pendingOrgName =
      typeof userData.pendingOrgName === 'string' && userData.pendingOrgName.trim()
        ? userData.pendingOrgName.trim()
        : null;

    return NextResponse.json({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      displayName: user.displayName,
      photoURL: typeof userData.photoURL === 'string' ? userData.photoURL : '',
      isSuperAdmin: user.isSuperAdmin,
      isPlatformAdmin: user.isPlatformAdmin,
      accountRole,
      accountType,
      pendingOrgName,
      accountStatus: 'active',
      statusChangedBy: null,
      hasExistingProjects,
      activeOrganisationId: activeOrgId,
      activeOrganisationRole: activeOrgRole,
      effectivePermissions,
      organisations,
      pendingInvitations,
      pendingOrgRequest,
    });
  } catch (error) {
    console.error('[GET /api/auth/me] Error:', error);
    return jsonError('Failed to load account profile', 500);
  }
}
