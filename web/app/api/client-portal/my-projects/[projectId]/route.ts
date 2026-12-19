import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { buildClientPortalPayload } from '@/lib/server/clientProjection';

/**
 * Fetches a single project for an authenticated client account.
 * Strictly verifies `client.authUid === user.uid` AND `project.clientId === client.id`.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, {
    bucket: 'client-portal:my-project',
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const { projectId } = await context.params;
  if (!projectId) return jsonError('Missing projectId', 400);

  try {
    const projectSnap = await adminDb.collection('projects').doc(projectId).get();
    if (!projectSnap.exists) return jsonError('Project not found', 404);

    const pd = projectSnap.data() || {};
    const clientId = pd.clientId ? String(pd.clientId) : null;
    if (!clientId || !pd.clientPortal?.enabled) {
      return jsonError('Forbidden: You do not have access to this project', 403);
    }

    const clientSnap = await adminDb.collection('clients').doc(clientId).get();
    if (!clientSnap.exists) {
      return jsonError('Forbidden: You do not have access to this project', 403);
    }

    const cd = clientSnap.data() || {};
    if (cd.status === 'inactive' || String(cd.authUid || '') !== user.uid) {
      return jsonError('Forbidden: You do not have access to this project', 403);
    }

    const payload = await buildClientPortalPayload(projectId, null);
    if (!payload) return jsonError('Project not found', 404);

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store, private, max-age=0' },
    });
  } catch (error) {
    console.error('[GET /api/client-portal/my-projects/[projectId]] Error:', error);
    return jsonError('Failed to load client project', 500);
  }
}
