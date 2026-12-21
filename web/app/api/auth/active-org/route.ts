import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { getOrgRoleForUser } from '@/lib/server/organisations';

const schema = z.object({
  orgId: z.string().trim().min(1).max(128).nullable(),
});

export async function PATCH(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'auth:active-org', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonError('Invalid organisation ID', 400);
  }

  const { orgId } = parsed.data;

  try {
    if (orgId) {
      const { role, orgData } = await getOrgRoleForUser(orgId, user);
      if (!orgData || !role) {
        return jsonError('Forbidden: You are not a member of this organisation', 403);
      }
    }

    await adminDb
      .collection('users')
      .doc(user.uid)
      .set({ activeOrganisationId: orgId }, { merge: true });

    return NextResponse.json({ activeOrganisationId: orgId });
  } catch (error) {
    console.error('[PATCH /api/auth/active-org] Error:', error);
    return jsonError('Failed to save active organisation', 500);
  }
}
