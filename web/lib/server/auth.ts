import { NextResponse } from 'next/server';
import { adminAuth, adminDb, isAdminConfigured, admin } from '@/lib/firebase/admin';
import type { UserRole } from '@/types';

const DEFAULT_SUPER_ADMINS = [
  'jofrashivaa@gmail.com',
];

export function getSuperAdminEmails(): Set<string> {
  const fromEnv = (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_SUPER_ADMINS, ...fromEnv]);
}

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  isSuperAdmin: boolean;
  isPlatformAdmin: boolean;
  accountStatus: 'active' | 'suspended' | 'disabled' | 'deleted';
  statusChangedBy?: {
    uid?: string;
    name?: string;
    email?: string;
    role?: string;
    reason?: string;
    organisationName?: string | null;
    at?: string | null;
  } | null;
  claims: Record<string, unknown>;
}

/**
 * Trusted server-side bootstrap: assigns Firebase custom claims and records
 * protected `platform_roles/{uid}` ONLY for verified designated platform owner emails.
 * Never trusts frontend role values.
 */
async function ensureSuperAdminBootstrap(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  claims: Record<string, unknown>
): Promise<boolean> {
  if (!adminAuth || !adminDb || !email || !emailVerified) return false;
  const superAdmins = getSuperAdminEmails();
  if (!superAdmins.has(email)) return false;

  try {
    if (claims.superAdmin !== true || claims.role !== 'super_admin') {
      await adminAuth.setCustomUserClaims(uid, {
        ...claims,
        superAdmin: true,
        admin: true,
        role: 'super_admin',
      });
    }
    await adminDb.collection('platform_roles').doc(uid).set(
      {
        uid,
        email,
        platformRole: 'super_admin',
        bootstrappedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('[Auth] Super Admin bootstrap failed:', err);
    return true; // Still verified against server-side email list
  }
}

export type ProjectAccessRole = UserRole | 'platform_admin' | 'client' | null;

function extractToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = req.headers.get('cookie') || '';
  if (cookieHeader) {
    const cookies = cookieHeader.split(';');
    for (const part of cookies) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      if (name === '__session' || name === 'firebaseToken') {
        const value = decodeURIComponent(part.slice(idx + 1).trim());
        if (value) return value;
      }
    }
  }

  return null;
}

export function adminUnavailableResponse(): NextResponse {
  return NextResponse.json(
    {
      error:
        'Server authentication service is not configured. Set FIREBASE_SERVICE_ACCOUNT_KEY in the server environment.',
    },
    { status: 503 }
  );
}

export function jsonError(message: string, status: number): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

export async function requireAuth(
  req: Request,
  options?: { allowSuspended?: boolean }
): Promise<{ user: AuthUser } | { response: NextResponse }> {
  if (!isAdminConfigured || !adminAuth || !adminDb) {
    return { response: adminUnavailableResponse() };
  }

  const token = extractToken(req);
  if (!token) {
    return { response: jsonError('Authentication required', 401) };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token, true);
    const email = decoded.email ? decoded.email.toLowerCase() : null;
    const emailVerified = Boolean(decoded.email_verified);
    const superAdmins = getSuperAdminEmails();

    let displayName =
      typeof decoded.name === 'string' && decoded.name
        ? decoded.name
        : email?.split('@')[0] || 'User';

    let isSuperAdmin = Boolean(
      decoded.superAdmin === true ||
        decoded.role === 'super_admin' ||
        (email && emailVerified && superAdmins.has(email))
    );

    if (email && emailVerified && superAdmins.has(email)) {
      const ok = await ensureSuperAdminBootstrap(decoded.uid, email, emailVerified, decoded);
      if (ok) isSuperAdmin = true;
    }

    let isPlatformAdmin = Boolean(isSuperAdmin || decoded.role === 'admin' || decoded.admin === true);

    let accountStatus: AuthUser['accountStatus'] = 'active';
    let statusChangedBy: AuthUser['statusChangedBy'] = null;

    const userDoc = await adminDb.collection('users').doc(decoded.uid).get();
    if (userDoc.exists) {
      const uData = userDoc.data() || {};
      if (uData.displayName && typeof uData.displayName === 'string') {
        displayName = uData.displayName;
      }
      const rawStatus = String(uData.status || 'active');
      if (rawStatus === 'suspended' || rawStatus === 'disabled' || rawStatus === 'deleted') {
        accountStatus = rawStatus;
        statusChangedBy = (uData.statusChangedBy as AuthUser['statusChangedBy']) || null;
      }
      // Enforce account suspension/disablement server-side (Super Admin cannot be locked out)
      if (!isSuperAdmin && accountStatus !== 'active' && !options?.allowSuspended) {
        return {
          response: jsonError(
            `Your account is ${accountStatus}. Please contact the administrator.`,
            403
          ),
        };
      }
      if (!isPlatformAdmin && uData.platformRole === 'admin') {
        isPlatformAdmin = true;
      }
    }

    if (!isSuperAdmin) {
      const prDoc = await adminDb.collection('platform_roles').doc(decoded.uid).get();
      if (prDoc.exists && prDoc.data()?.platformRole === 'super_admin') {
        isSuperAdmin = true;
        isPlatformAdmin = true;
      }
    }

    return {
      user: {
        uid: decoded.uid,
        email,
        emailVerified,
        displayName,
        isSuperAdmin,
        isPlatformAdmin,
        accountStatus: isSuperAdmin ? 'active' : accountStatus,
        statusChangedBy: isSuperAdmin ? null : statusChangedBy,
        claims: decoded,
      },
    };
  } catch {
    return { response: jsonError('Invalid or expired authentication token', 401) };
  }
}

export async function requirePlatformAdmin(
  req: Request
): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult;

  if (!authResult.user.isPlatformAdmin) {
    return { response: jsonError('Forbidden: Admin access required', 403) };
  }

  return authResult;
}

export async function requireSuperAdmin(
  req: Request
): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult;

  if (!authResult.user.isSuperAdmin) {
    return { response: jsonError('Forbidden: Global Super Admin access required', 403) };
  }

  return authResult;
}

export async function getProjectRoleForUser(
  projectId: string,
  user: AuthUser
): Promise<{ role: ProjectAccessRole; projectData: Record<string, unknown> | null }> {
  if (!adminDb) return { role: null, projectData: null };

  const projectSnap = await adminDb.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) {
    return { role: null, projectData: null };
  }

  const data = (projectSnap.data() || {}) as Record<string, unknown>;
  if (user.isPlatformAdmin) {
    return { role: 'platform_admin', projectData: data };
  }

  const members = (data.members || {}) as Record<string, { role?: UserRole } | null | undefined>;
  const member = members[user.uid];
  if (member && member.role) {
    return { role: member.role, projectData: data };
  }

  return { role: null, projectData: data };
}

export async function requireProjectMember(
  req: Request,
  projectId: string,
  allowedRoles: Array<UserRole | 'platform_admin'> = ['platform_admin', 'admin', 'task_assigner', 'member']
): Promise<
  | { user: AuthUser; role: Exclude<ProjectAccessRole, 'client' | null>; projectData: Record<string, unknown> }
  | { response: NextResponse }
> {
  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult;

  const { role, projectData } = await getProjectRoleForUser(projectId, authResult.user);
  if (!projectData) {
    return { response: jsonError('Project not found', 404) };
  }
  if (!role || role === 'client' || !allowedRoles.includes(role)) {
    return { response: jsonError('Forbidden: Insufficient project permissions', 403) };
  }

  return { user: authResult.user, role, projectData };
}

export async function requireProjectAdmin(
  req: Request,
  projectId: string
): Promise<
  | { user: AuthUser; role: 'platform_admin' | 'admin'; projectData: Record<string, unknown> }
  | { response: NextResponse }
> {
  const result = await requireProjectMember(req, projectId, ['platform_admin', 'admin']);
  if ('response' in result) return result;
  return result as { user: AuthUser; role: 'platform_admin' | 'admin'; projectData: Record<string, unknown> };
}
