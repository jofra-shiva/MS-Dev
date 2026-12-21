import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { serializeTimestamp } from '@/lib/server/audit';

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:audit:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const url = new URL(req.url);
    const filter = (url.searchParams.get('q') || '').trim().toLowerCase();

    const snap = await adminDb
      .collection('audit_logs')
      .orderBy('createdAt', 'desc')
      .limit(120)
      .get();

    const logs = snap.docs
      .map((doc) => {
        const d = doc.data() || {};
        return {
          id: doc.id,
          action: String(d.action || ''),
          entityType: String(d.entityType || ''),
          entityId: String(d.entityId || ''),
          organisationId: d.organisationId ? String(d.organisationId) : null,
          projectId: d.projectId ? String(d.projectId) : null,
          actorEmail: d.actorEmail ? String(d.actorEmail) : null,
          actorRole: String(d.actorRole || ''),
          details: (d.details || {}) as Record<string, unknown>,
          createdAt: serializeTimestamp(d.createdAt),
        };
      })
      .filter(
        (log) =>
          !filter ||
          log.action.toLowerCase().includes(filter) ||
          (log.actorEmail || '').toLowerCase().includes(filter) ||
          log.entityType.toLowerCase().includes(filter)
      );

    return NextResponse.json({ logs });
  } catch (error) {
    console.error('[GET /api/super-admin/audit-logs] Error:', error);
    return jsonError('Failed to load audit logs', 500);
  }
}
