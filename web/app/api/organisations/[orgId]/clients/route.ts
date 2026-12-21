import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { createOrgClientSchema, formatZodError } from '@/lib/server/schemas';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { requireOrgAdmin } from '@/lib/server/organisations';

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-clients:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  try {
    const snap = await adminDb
      .collection('clients')
      .where('orgId', '==', orgId)
      .limit(100)
      .get();

    const clients = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        orgId,
        company: String(d.company || ''),
        name: String(d.name || ''),
        email: String(d.email || ''),
        phone: String(d.phone || ''),
        notes: String(d.notes || ''),
        status: d.status === 'inactive' ? 'inactive' : 'active',
        createdAt: serializeTimestamp(d.createdAt),
      };
    });

    return NextResponse.json({ clients });
  } catch (error) {
    console.error('[GET /api/organisations/[orgId]/clients] Error:', error);
    return jsonError('Failed to load organisation clients', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-clients:create', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = createOrgClientSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const data = parsed.data;
    const normalizedEmail = data.email.toLowerCase();

    // Prevent duplicate client email inside the same organisation
    const dupSnap = await adminDb
      .collection('clients')
      .where('orgId', '==', orgId)
      .where('email', '==', normalizedEmail)
      .limit(1)
      .get();

    if (!dupSnap.empty) {
      return jsonError('A client with this contact email already exists in your organisation', 409);
    }

    const docRef = adminDb.collection('clients').doc();
    const record = {
      id: docRef.id,
      orgId,
      company: data.company,
      name: data.name,
      email: normalizedEmail,
      phone: data.phone || '',
      notes: data.notes || '',
      authUid: null,
      status: 'active' as const,
      projectIds: [] as string[],
      createdBy: access.user.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    await docRef.set(record);

    await writeAuditLog({
      action: 'client.created',
      entityType: 'client',
      entityId: docRef.id,
      clientId: docRef.id,
      organisationId: orgId,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: { company: data.company, email: normalizedEmail },
    });

    return NextResponse.json(
      {
        client: {
          ...record,
          createdAt: new Date().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/organisations/[orgId]/clients] Error:', error);
    return jsonError('Failed to create client', 500);
  }
}
