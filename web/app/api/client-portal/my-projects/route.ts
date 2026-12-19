import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { buildClientPortalPayload } from '@/lib/server/clientProjection';

/**
 * Supports optional authenticated client accounts (Next.js Web & Flutter Mobile).
 * Returns ONLY strictly projected read-only summaries for projects assigned to the
 * authenticated client's `authUid`.
 */
export async function GET(req: Request) {
  const limited = checkRateLimit(req, {
    bucket: 'client-portal:my-projects',
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  try {
    const clientSnap = await adminDb
      .collection('clients')
      .where('authUid', '==', user.uid)
      .where('status', '==', 'active')
      .get();

    if (clientSnap.empty) {
      return NextResponse.json({ projects: [] });
    }

    const clientIds = clientSnap.docs.map((d) => d.id);
    const results = [];

    for (const clientId of clientIds) {
      const projectsSnap = await adminDb
        .collection('projects')
        .where('clientId', '==', clientId)
        .get();

      for (const projDoc of projectsSnap.docs) {
        const pd = projDoc.data() || {};
        if (!pd.clientPortal?.enabled) continue;
        const payload = await buildClientPortalPayload(projDoc.id, null);
        if (payload) results.push(payload);
      }
    }

    return NextResponse.json(
      { projects: results },
      { headers: { 'Cache-Control': 'no-store, private, max-age=0' } }
    );
  } catch (error) {
    console.error('[GET /api/client-portal/my-projects] Error:', error);
    return jsonError('Failed to load client projects', 500);
  }
}
