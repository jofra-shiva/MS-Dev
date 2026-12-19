import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requirePlatformAdmin, jsonError } from '@/lib/server/auth';
import { updateClientPaymentSchema, formatZodError } from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ clientId: string; paymentId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'payments:update', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const { clientId, paymentId } = await context.params;
  if (!clientId || !paymentId) return jsonError('Missing parameters', 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = updateClientPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const payRef = adminDb
      .collection('clients')
      .doc(clientId)
      .collection('payments')
      .doc(paymentId);

    const snap = await payRef.get();
    if (!snap.exists) return jsonError('Payment not found', 404);

    if (parsed.data.projectId) {
      const pSnap = await adminDb.collection('projects').doc(parsed.data.projectId).get();
      if (!pSnap.exists || pSnap.data()?.clientId !== clientId) {
        return jsonError('Selected project does not belong to this client', 400);
      }
    }

    await payRef.update({
      ...parsed.data,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    await writeAuditLog({
      action: 'payment.updated',
      entityType: 'client',
      entityId: paymentId,
      clientId,
      projectId: parsed.data.projectId ?? (snap.data()?.projectId || null),
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: { updatedFields: Object.keys(parsed.data) },
    });

    const refreshed = await payRef.get();
    const d = refreshed.data() || {};
    return NextResponse.json({
      payment: {
        ...d,
        id: refreshed.id,
        createdAt: serializeTimestamp(d.createdAt) || '',
        updatedAt: serializeTimestamp(d.updatedAt) || '',
      },
    });
  } catch (error) {
    console.error('[PATCH /api/clients/[clientId]/payments/[paymentId]] Error:', error);
    return jsonError('Failed to update payment', 500);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ clientId: string; paymentId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'payments:delete', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const { clientId, paymentId } = await context.params;
  if (!clientId || !paymentId) return jsonError('Missing parameters', 400);

  try {
    const payRef = adminDb
      .collection('clients')
      .doc(clientId)
      .collection('payments')
      .doc(paymentId);

    const snap = await payRef.get();
    if (!snap.exists) return jsonError('Payment not found', 404);
    const amount = Number(snap.data()?.amount ?? 0);

    await payRef.delete();

    await writeAuditLog({
      action: 'payment.deleted',
      entityType: 'client',
      entityId: paymentId,
      clientId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: { amount },
    });

    return NextResponse.json({ deleted: true, paymentId });
  } catch (error) {
    console.error('[DELETE /api/clients/[clientId]/payments/[paymentId]] Error:', error);
    return jsonError('Failed to delete payment', 500);
  }
}
