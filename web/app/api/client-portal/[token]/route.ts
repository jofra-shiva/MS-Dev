import { NextResponse } from 'next/server';
import { isAdminConfigured } from '@/lib/firebase/admin';
import { validateClientAccessToken } from '@/lib/server/tokens';
import { buildClientPortalPayload } from '@/lib/server/clientProjection';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { adminUnavailableResponse, jsonError } from '@/lib/server/auth';

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  // Rate-limit token lookup to mitigate brute-force probing
  const limited = checkRateLimit(req, {
    bucket: 'client-portal:token',
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  if (!isAdminConfigured) {
    return adminUnavailableResponse();
  }

  const { token } = await context.params;
  const headerToken = req.headers.get('x-client-token');
  const rawToken = headerToken || token;

  // Reject any attempt to override the project via query parameter
  const url = new URL(req.url);
  const requestedProjectId = url.searchParams.get('projectId') || undefined;

  try {
    const validation = await validateClientAccessToken(rawToken, requestedProjectId);
    if (!validation.ok) {
      return jsonError(validation.error, validation.status);
    }

    const payload = await buildClientPortalPayload(
      validation.data.projectId,
      validation.data.expiresAt
    );

    if (!payload) {
      return jsonError('Project not found', 404);
    }

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'no-store, private, max-age=0',
      },
    });
  } catch (error) {
    console.error('[GET /api/client-portal/[token]] Error:', error);
    return jsonError('Failed to load client portal', 500);
  }
}
