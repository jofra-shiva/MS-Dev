import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { serializeTimestamp } from '@/lib/server/audit';

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:overview', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const [orgsSnap, usersSnap, projectsSnap, clientsSnap, auditSnap] = await Promise.all([
      adminDb.collection('organisations').get(),
      adminDb.collection('users').get(),
      adminDb.collection('projects').get(),
      adminDb.collection('clients').get(),
      adminDb.collection('audit_logs').orderBy('createdAt', 'desc').limit(25).get(),
    ]);

    let pendingInvitations = 0;
    try {
      const invSnap = await adminDb
        .collectionGroup('invitations')
        .where('status', '==', 'pending')
        .count()
        .get();
      pendingInvitations = invSnap.data().count;
    } catch {
      pendingInvitations = 0;
    }

    const totalOrganisations = orgsSnap.size;
    const suspendedOrganisations = orgsSnap.docs.filter(
      (d) => d.data()?.status === 'suspended'
    ).length;
    const activeOrganisations = totalOrganisations - suspendedOrganisations;

    const totalUsers = usersSnap.size;
    const suspendedUsers = usersSnap.docs.filter((d) => {
      const s = d.data()?.status;
      return s === 'suspended' || s === 'disabled' || s === 'deleted';
    }).length;
    const activeUsers = totalUsers - suspendedUsers;

    const recentActivity = auditSnap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        action: String(d.action || ''),
        entityType: String(d.entityType || ''),
        entityId: String(d.entityId || ''),
        organisationId: d.organisationId ? String(d.organisationId) : null,
        actorEmail: d.actorEmail ? String(d.actorEmail) : null,
        actorRole: String(d.actorRole || ''),
        createdAt: serializeTimestamp(d.createdAt),
      };
    });

    return NextResponse.json({
      stats: {
        totalOrganisations,
        activeOrganisations,
        suspendedOrganisations,
        totalUsers,
        activeUsers,
        suspendedUsers,
        pendingInvitations,
        totalProjects: projectsSnap.size,
        totalClients: clientsSnap.size,
      },
      recentActivity,
    });
  } catch (error) {
    console.error('[GET /api/super-admin/overview] Error:', error);
    return jsonError('Failed to load platform overview', 500);
  }
}
