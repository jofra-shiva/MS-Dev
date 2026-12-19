import { NextResponse } from 'next/server';
import { adminDb, adminAuth, admin } from '@/lib/firebase/admin';
import { requirePlatformAdmin, jsonError } from '@/lib/server/auth';
import { createClientSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'clients:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const [clientsSnap, projectsSnap] = await Promise.all([
      adminDb.collection('clients').orderBy('createdAt', 'desc').get(),
      adminDb.collection('projects').get(),
    ]);

    const projectsByClient = new Map<
      string,
      Array<{ status: string; progress: number; portalEnabled: boolean }>
    >();
    for (const pDoc of projectsSnap.docs) {
      const pd = pDoc.data() || {};
      const cid = pd.clientId ? String(pd.clientId) : '';
      if (!cid) continue;
      const portal = (pd.clientPortal || {}) as Record<string, unknown>;
      const list = projectsByClient.get(cid) || [];
      list.push({
        status: String(pd.status || 'active'),
        progress: Number(portal.overallProgress ?? pd.completionPercentage ?? 0),
        portalEnabled: Boolean(portal.enabled),
      });
      projectsByClient.set(cid, list);
    }

    const clients = clientsSnap.docs.map((doc) => {
      const d = doc.data() || {};
      const linkedProjects = projectsByClient.get(doc.id) || [];
      const projectCount = linkedProjects.length;
      const completedProjects = linkedProjects.filter(
        (p) => p.status === 'completed' || Math.round(p.progress) >= 100
      ).length;
      const activePortals = linkedProjects.filter((p) => p.portalEnabled).length;
      const avgCompletion =
        projectCount > 0
          ? Math.round(linkedProjects.reduce((sum, p) => sum + p.progress, 0) / projectCount)
          : 0;

      return {
        id: doc.id,
        name: String(d.name || ''),
        company: String(d.company || ''),
        email: String(d.email || ''),
        phone: String(d.phone || ''),
        notes: String(d.notes || ''),
        authUid: d.authUid ? String(d.authUid) : null,
        status: d.status === 'inactive' ? 'inactive' : 'active',
        projectIds: Array.isArray(d.projectIds) ? d.projectIds.map(String) : [],
        summary: {
          projectCount,
          completedProjects,
          activePortals,
          avgCompletion,
        },
        createdBy: String(d.createdBy || ''),
        createdAt: serializeTimestamp(d.createdAt) || '',
        updatedAt: serializeTimestamp(d.updatedAt) || '',
      };
    });

    return NextResponse.json({ clients });
  } catch (error) {
    console.error('[GET /api/clients] Error:', error);
    return jsonError('Failed to load clients', 500);
  }
}

export async function POST(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'clients:create', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  const data = parsed.data;
  const normalizedEmail = data.email.toLowerCase();

  try {
    // Prevent duplicate client email records
    const existingSnap = await adminDb
      .collection('clients')
      .where('email', '==', normalizedEmail)
      .limit(1)
      .get();
    if (!existingSnap.empty) {
      return jsonError('A client with this email already exists', 409);
    }

    let linkedAuthUid: string | null = data.authUid || null;

    if (data.createAuthAccount) {
      if (!data.initialPassword) {
        return jsonError('initialPassword (min 8 chars) is required when createAuthAccount is true', 400);
      }
      const userRecord = await adminAuth.createUser({
        email: normalizedEmail,
        password: data.initialPassword,
        displayName: data.name,
      });
      await adminAuth.setCustomUserClaims(userRecord.uid, { role: 'client' });
      linkedAuthUid = userRecord.uid;
    }

    const docRef = adminDb.collection('clients').doc();
    const record = {
      id: docRef.id,
      name: data.name,
      company: data.company,
      email: normalizedEmail,
      phone: data.phone || '',
      notes: data.notes || '',
      authUid: linkedAuthUid,
      status: 'active' as const,
      projectIds: [] as string[],
      createdBy: user.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    await docRef.set(record);

    await writeAuditLog({
      action: 'client.created',
      entityType: 'client',
      entityId: docRef.id,
      clientId: docRef.id,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: {
        company: data.company,
        email: normalizedEmail,
        authAccountCreated: Boolean(data.createAuthAccount),
      },
    });

    return NextResponse.json(
      {
        client: {
          ...record,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/email-already-exists') {
      return jsonError('A Firebase Auth account with this email already exists', 409);
    }
    console.error('[POST /api/clients] Error:', error);
    return jsonError('Failed to create client', 500);
  }
}
