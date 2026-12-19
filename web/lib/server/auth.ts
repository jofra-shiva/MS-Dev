import { NextResponse } from 'next/server';
import { adminAuth, adminDb, isAdminConfigured } from '@/lib/firebase/admin';
import type { UserRole } from '@/types';

const DEFAULT_SUPER_ADMINS = ['shivaprakash3115@gmail.com'];

function getSuperAdminEmails(): Set<string> {
  const fromEnv = (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_SUPER_ADMINS, ...fromEnv]);
}

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string;
  isPlatformAdmin: boolean;
  claims: Record<string, unknown>;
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
  req: Request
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
    const superAdmins = getSuperAdminEmails();

    let displayName = typeof decoded.name === 'string' && decoded.name ? decoded.name : email?.split('@')[0] || 'User';
    let isPlatformAdmin = Boolean(
      (email && superAdmins.has(email)) ||
        decoded.role === 'admin' ||
        decoded.admin === true
    );

    // Check Firestore user document for explicit platformRole === 'admin'
    if (!isPlatformAdmin) {
      const userDoc = await adminDb.collection('users').doc(decoded.uid).get();
      if (userDoc.exists) {
        const uData = userDoc.data() || {};
        if (uData.displayName && typeof uData.displayName === 'string') {
          displayName = uData.displayName;
        }
        if (uData.platformRole === 'admin') {
          isPlatformAdmin = true;
        }
      }
    }

    return {
      user: {
        uid: decoded.uid,
        email,
        displayName,
        isPlatformAdmin,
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
