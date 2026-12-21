import crypto from 'crypto';
import type { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { jsonError, requireAuth, type AuthUser } from '@/lib/server/auth';
import { serializeTimestamp } from '@/lib/server/audit';
import type {
  Organisation,
  OrganisationInvitation,
  OrganisationJoinRequest,
  OrganisationMember,
  OrganisationRole,
  OrganisationSummary,
} from '@/types';

const ORG_INVITE_PREFIX = 'msdev_org_';

export function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'workspace';
}

export function generateOrgInviteToken(): { rawToken: string; tokenHash: string } {
  const secret = crypto.randomBytes(24).toString('base64url');
  const rawToken = `${ORG_INVITE_PREFIX}${secret}`;
  const tokenHash = hashOrgInviteToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashOrgInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function serializeOrganisation(id: string, data: Record<string, unknown>): Organisation {
  return {
    id,
    name: String(data.name || ''),
    slug: String(data.slug || id),
    logoUrl: data.logoUrl ? String(data.logoUrl) : null,
    industry: String(data.industry || ''),
    organisationType: data.organisationType ? String(data.organisationType) : undefined,
    teamSize: data.teamSize ? String(data.teamSize) : null,
    website: data.website ? String(data.website) : null,
    contactInfo: data.contactInfo ? String(data.contactInfo) : null,
    phone: data.phone ? String(data.phone) : null,
    workEmail: data.workEmail ? String(data.workEmail) : null,
    ownerName: data.ownerName ? String(data.ownerName) : null,
    ownerEmail: data.ownerEmail ? String(data.ownerEmail) : null,
    country: data.country ? String(data.country) : null,
    timezone: data.timezone ? String(data.timezone) : null,
    githubOrgName: data.githubOrgName ? String(data.githubOrgName) : null,
    termsAcceptedAt: serializeTimestamp(data.termsAcceptedAt),
    privacyAcceptedAt: serializeTimestamp(data.privacyAcceptedAt),
    onboardingStep: typeof data.onboardingStep === 'number' ? data.onboardingStep : undefined,
    onboardingCompleted: data.onboardingCompleted !== false,
    portalDefaults: (data.portalDefaults as Organisation['portalDefaults']) ?? null,
    billing: (data.billing as Organisation['billing']) ?? null,
    ownerUid: String(data.ownerUid || ''),
    allowJoinRequests: data.allowJoinRequests !== false,
    memberCount: typeof data.memberCount === 'number' ? data.memberCount : undefined,
    createdAt: serializeTimestamp(data.createdAt),
    updatedAt: serializeTimestamp(data.updatedAt),
  };
}

export function serializeOrgMember(uid: string, data: Record<string, unknown>): OrganisationMember {
  const rawStatus = String(data.status || 'active');
  const status: OrganisationMember['status'] =
    rawStatus === 'suspended' || rawStatus === 'disabled' ? rawStatus : 'active';
  const scb = data.statusChangedBy as Record<string, unknown> | undefined;
  return {
    uid,
    email: String(data.email || ''),
    displayName: String(data.displayName || ''),
    photoURL: String(data.photoURL || ''),
    role: (String(data.role || 'member') as OrganisationRole),
    status,
    statusChangedBy: scb
      ? {
          name: String(scb.name || 'Admin'),
          role: String(scb.role || 'Organisation Admin'),
          reason: String(scb.reason || ''),
          organisationName: scb.organisationName ? String(scb.organisationName) : null,
          at: serializeTimestamp(scb.at),
        }
      : null,
    joinedAt: serializeTimestamp(data.joinedAt),
    invitedBy: data.invitedBy ? String(data.invitedBy) : null,
  };
}

export function serializeOrgInvitation(id: string, data: Record<string, unknown>): OrganisationInvitation {
  const expiresAtIso = serializeTimestamp(data.expiresAt);
  const rawStatus = String(data.status || 'pending') as OrganisationInvitation['status'];
  const isExpired =
    rawStatus === 'pending' && expiresAtIso !== null && new Date(expiresAtIso).getTime() < Date.now();
  return {
    id,
    orgId: String(data.orgId || ''),
    orgName: String(data.orgName || ''),
    email: String(data.email || ''),
    role: (String(data.role || 'member') as Exclude<OrganisationRole, 'owner'>),
    status: isExpired ? 'expired' : rawStatus,
    invitedBy: String(data.invitedBy || ''),
    invitedByName: String(data.invitedByName || ''),
    createdAt: serializeTimestamp(data.createdAt),
    expiresAt: expiresAtIso,
    acceptedAt: serializeTimestamp(data.acceptedAt),
  };
}

export function serializeJoinRequest(id: string, data: Record<string, unknown>): OrganisationJoinRequest {
  return {
    id,
    orgId: String(data.orgId || ''),
    uid: String(data.uid || ''),
    email: String(data.email || ''),
    displayName: String(data.displayName || ''),
    photoURL: String(data.photoURL || ''),
    message: String(data.message || ''),
    status: (String(data.status || 'pending') as OrganisationJoinRequest['status']),
    createdAt: serializeTimestamp(data.createdAt),
    reviewedBy: data.reviewedBy ? String(data.reviewedBy) : null,
    reviewedAt: serializeTimestamp(data.reviewedAt),
  };
}

export async function getUserOrganisations(uid: string): Promise<OrganisationSummary[]> {
  if (!adminDb) return [];
  const userDoc = await adminDb.collection('users').doc(uid).get();
  const orgIdsRaw = userDoc.exists ? userDoc.data()?.organisationIds : [];
  const orgIds = Array.isArray(orgIdsRaw)
    ? Array.from(new Set(orgIdsRaw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)))
    : [];

  if (orgIds.length === 0) return [];

  const summaries: OrganisationSummary[] = [];
  for (const orgId of orgIds.slice(0, 50)) {
    const orgRef = adminDb.collection('organisations').doc(orgId);
    const [orgSnap, memberSnap] = await Promise.all([
      orgRef.get(),
      orgRef.collection('members').doc(uid).get(),
    ]);
    if (!orgSnap.exists || !memberSnap.exists) continue;
    const od = (orgSnap.data() || {}) as Record<string, unknown>;
    const md = (memberSnap.data() || {}) as Record<string, unknown>;
    summaries.push({
      id: orgSnap.id,
      name: String(od.name || ''),
      slug: String(od.slug || orgSnap.id),
      logoUrl: od.logoUrl ? String(od.logoUrl) : null,
      industry: String(od.industry || ''),
      organisationType: od.organisationType ? String(od.organisationType) : undefined,
      onboardingStep: typeof od.onboardingStep === 'number' ? od.onboardingStep : undefined,
      onboardingCompleted: od.onboardingCompleted !== false,
      role: (String(md.role || 'member') as OrganisationRole),
      ownerUid: String(od.ownerUid || ''),
      allowJoinRequests: od.allowJoinRequests !== false,
    });
  }

  return summaries;
}

/**
 * Returns non-sensitive metadata for pending organisation invitations sent to
 * the authenticated user's verified email address (never exposes tokenHash).
 */
export async function getPendingOrgInvitationsForEmail(email: string | null): Promise<OrganisationInvitation[]> {
  if (!adminDb || !email) return [];
  try {
    const normalized = email.trim().toLowerCase();
    const snap = await adminDb
      .collectionGroup('invitations')
      .where('email', '==', normalized)
      .where('status', '==', 'pending')
      .limit(20)
      .get();

    return snap.docs
      .map((doc) => serializeOrgInvitation(doc.id, (doc.data() || {}) as Record<string, unknown>))
      .filter((inv) => inv.status === 'pending' && Boolean(inv.orgId));
  } catch {
    // Gracefully degrade if composite collectionGroup index isn't deployed yet
    return [];
  }
}

export async function getOrgRoleForUser(
  orgId: string,
  user: AuthUser
): Promise<{
  role: OrganisationRole | 'platform_admin' | null;
  orgData: Record<string, unknown> | null;
  memberData: Record<string, unknown> | null;
}> {
  if (!adminDb) return { role: null, orgData: null, memberData: null };
  const orgRef = adminDb.collection('organisations').doc(orgId);
  const [orgSnap, memberSnap] = await Promise.all([
    orgRef.get(),
    orgRef.collection('members').doc(user.uid).get(),
  ]);
  if (!orgSnap.exists) {
    return { role: null, orgData: null, memberData: null };
  }
  const orgData = (orgSnap.data() || {}) as Record<string, unknown>;
  if (memberSnap.exists) {
    const memberData = (memberSnap.data() || {}) as Record<string, unknown>;
    return {
      role: (String(memberData.role || 'member') as OrganisationRole),
      orgData,
      memberData,
    };
  }
  if (user.isPlatformAdmin) {
    return { role: 'platform_admin', orgData, memberData: null };
  }
  return { role: null, orgData, memberData: null };
}

export async function requireOrgAccess(
  req: Request,
  orgId: string,
  allowedRoles: Array<OrganisationRole | 'platform_admin'> = ['platform_admin', 'owner', 'admin', 'manager', 'member', 'viewer']
): Promise<
  | {
      user: AuthUser;
      role: OrganisationRole | 'platform_admin';
      orgData: Record<string, unknown>;
    }
  | { response: NextResponse }
> {
  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult;

  const { role, orgData } = await getOrgRoleForUser(orgId, authResult.user);
  if (!orgData) {
    return { response: jsonError('Organisation not found', 404) };
  }
  if (!role || !allowedRoles.includes(role)) {
    return { response: jsonError('Forbidden: You do not have permission for this organisation', 403) };
  }

  return { user: authResult.user, role, orgData };
}

export async function requireOrgAdmin(req: Request, orgId: string) {
  return requireOrgAccess(req, orgId, ['platform_admin', 'owner', 'admin']);
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getAppBaseUrl(req: Request): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  }
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const proto = req.headers.get('x-forwarded-proto') || (host?.startsWith('localhost') ? 'http' : 'https');
  if (host) return `${proto}://${host}`;
  return 'http://localhost:3000';
}
