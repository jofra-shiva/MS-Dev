import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectAdmin, jsonError } from '@/lib/server/auth';
import { generateAccessTokenSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import {
  generateRawAccessToken,
  hashAccessToken,
  getTokenDisplayPrefix,
} from '@/lib/server/tokens';

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'tokens:list', limit: 40, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId } = await context.params;
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;

  try {
    const snap = await adminDb
      .collection('client_access_tokens')
      .where('projectId', '==', projectId)
      .orderBy('createdAt', 'desc')
      .get();

    const now = Date.now();
    // Never return tokenHash or raw tokens
    const tokens = snap.docs.map((doc) => {
      const d = doc.data() || {};
      const expiresAt = serializeTimestamp(d.expiresAt) || '';
      const revokedAt = serializeTimestamp(d.revokedAt);
      return {
        id: doc.id,
        tokenPrefix: String(d.tokenPrefix || ''),
        clientId: String(d.clientId || ''),
        projectId: String(d.projectId || ''),
        label: String(d.label || ''),
        expiresAt,
        revokedAt,
        revokedBy: d.revokedBy ? String(d.revokedBy) : null,
        createdBy: String(d.createdBy || ''),
        createdAt: serializeTimestamp(d.createdAt) || '',
        lastUsedAt: serializeTimestamp(d.lastUsedAt),
        useCount: Number(d.useCount ?? 0),
        isExpired: expiresAt ? Date.parse(expiresAt) <= now : true,
        isRevoked: Boolean(revokedAt),
      };
    });

    return NextResponse.json({ tokens });
  } catch (error) {
    console.error('[GET /api/projects/[projectId]/tokens] Error:', error);
    return jsonError('Failed to load access tokens', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'tokens:create', limit: 15, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId } = await context.params;
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;
  const { user, role, projectData } = authResult;

  const clientId = projectData.clientId ? String(projectData.clientId) : null;
  if (!clientId) {
    return jsonError('Link a client to this project before generating an access link', 400);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = generateAccessTokenSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const rawToken = generateRawAccessToken();
    const tokenHash = hashAccessToken(rawToken);
    const tokenPrefix = getTokenDisplayPrefix(rawToken);
    const expiresAtDate = new Date(Date.now() + parsed.data.expiresInDays * 86_400_000);

    const ref = adminDb.collection('client_access_tokens').doc();
    await ref.set({
      id: ref.id,
      tokenHash,
      tokenPrefix,
      clientId,
      projectId,
      label: parsed.data.label,
      expiresAt: admin.firestore.Timestamp.fromDate(expiresAtDate),
      revokedAt: null,
      revokedBy: null,
      createdBy: user.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      lastUsedAt: null,
      useCount: 0,
    });

    await writeAuditLog({
      action: 'access_token.created',
      entityType: 'access_token',
      entityId: ref.id,
      projectId,
      clientId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: {
        label: parsed.data.label,
        tokenPrefix,
        expiresAt: expiresAtDate.toISOString(),
      },
    });

    // Return the raw token ONCE — only the SHA-256 hash is stored in Firestore.
    return NextResponse.json(
      {
        token: rawToken,
        portalPath: `/client-portal/${rawToken}`,
        meta: {
          id: ref.id,
          tokenPrefix,
          clientId,
          projectId,
          label: parsed.data.label,
          expiresAt: expiresAtDate.toISOString(),
          revokedAt: null,
          revokedBy: null,
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
          lastUsedAt: null,
          useCount: 0,
          isExpired: false,
          isRevoked: false,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/projects/[projectId]/tokens] Error:', error);
    return jsonError('Failed to generate access token', 500);
  }
}
