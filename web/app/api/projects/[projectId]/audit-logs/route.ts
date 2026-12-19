import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireProjectAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { serializeTimestamp } from '@/lib/server/audit';

export async function GET(
  req: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'audit-logs:list', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { projectId } = await context.params;
  const authResult = await requireProjectAdmin(req, projectId);
  if ('response' in authResult) return authResult.response;

  try {
    const snap = await adminDb
      .collection('audit_logs')
      .where('projectId', '==', projectId)
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get();

    const logs = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        action: String(d.action || ''),
        entityType: String(d.entityType || 'project'),
        entityId: String(d.entityId || ''),
        projectId: d.projectId ? String(d.projectId) : null,
        clientId: d.clientId ? String(d.clientId) : null,
        actorUid: String(d.actorUid || ''),
        actorEmail: d.actorEmail ? String(d.actorEmail) : null,
        actorRole: String(d.actorRole || ''),
        details: (d.details || {}) as Record<string, unknown>,
        createdAt: serializeTimestamp(d.createdAt) || '',
      };
    });

    return NextResponse.json({ logs });
  } catch (error) {
    console.error('[GET /api/projects/[projectId]/audit-logs] Error:', error);
    return jsonError('Failed to load audit logs', 500);
  }
}
