import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireProjectAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog } from '@/lib/server/audit';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ projectId: string; tokenId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'tokens:revoke', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId, tokenId } = await context.params;
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;
  const { user, role, projectData } = authResult;

  try {
    const ref = adminDb.collection('client_access_tokens').doc(tokenId);
    const snap = await ref.get();
    if (!snap.exists) return jsonError('Access token not found', 404);

    const data = snap.data() || {};
    if (String(data.projectId || '') !== projectId) {
      return jsonError('Access token does not belong to this project', 403);
    }

    await ref.update({
      revokedAt: admin.firestore.FieldValue.serverTimestamp(),
      revokedBy: user.uid,
    });

    await writeAuditLog({
      action: 'access_token.revoked',
      entityType: 'access_token',
      entityId: tokenId,
      projectId,
      clientId: (projectData.clientId as string) || String(data.clientId || '') || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: role,
      details: { tokenPrefix: String(data.tokenPrefix || ''), label: String(data.label || '') },
    });

    return NextResponse.json({ revoked: true, tokenId });
  } catch (error) {
    console.error('[DELETE /api/projects/[projectId]/tokens/[tokenId]] Error:', error);
    return jsonError('Failed to revoke access token', 500);
  }
}
