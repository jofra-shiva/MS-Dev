import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requirePlatformAdmin, jsonError } from '@/lib/server/auth';
import {
  createClientPaymentSchema,
  updateClientBillingSchema,
  formatZodError,
} from '@/lib/server/schemas';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import type { BillingAckStatus, ClientBillingAck, ClientBillingSummary, ClientPaymentRecord } from '@/types';

function computeBillingSummary(
  totalAmount: number,
  currency: string,
  payments: ClientPaymentRecord[],
  clientAck: ClientBillingAck
): ClientBillingSummary {
  const safeTotal = Number.isFinite(totalAmount) && totalAmount >= 0 ? totalAmount : 0;
  const paidAmount = payments
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.amount, 0);
  const awaitingVerificationAmount = payments
    .filter((p) => p.status === 'submitted')
    .reduce((sum, p) => sum + p.amount, 0);
  const scheduledPendingAmount = payments
    .filter((p) => p.status === 'pending' || p.status === 'promised')
    .reduce((sum, p) => sum + p.amount, 0);
  const pendingAmount = Math.max(0, safeTotal - paidAmount);
  const overpaidAmount = Math.max(0, paidAmount - safeTotal);
  const paymentProgress =
    safeTotal > 0 ? Math.min(100, Math.round((paidAmount / safeTotal) * 100)) : 0;
  const paymentStatus: ClientBillingSummary['paymentStatus'] =
    safeTotal > 0 && paidAmount >= safeTotal
      ? 'paid'
      : paidAmount > 0
        ? 'partial'
        : 'unpaid';

  return {
    totalAmount: safeTotal,
    currency: currency || 'INR',
    paidAmount,
    pendingAmount,
    overpaidAmount,
    scheduledPendingAmount,
    awaitingVerificationAmount,
    paymentProgress,
    paymentStatus,
    clientAck,
  };
}

export async function GET(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'payments:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  // Strictly Admin-only: never visible to Clients, Developers, or PMs
  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;

  const { clientId } = await context.params;
  if (!clientId) return jsonError('Missing clientId', 400);

  try {
    const clientRef = adminDb.collection('clients').doc(clientId);
    const clientSnap = await clientRef.get();
    if (!clientSnap.exists) return jsonError('Client not found', 404);

    const cd = clientSnap.data() || {};
    const totalAmount = Number(cd.totalAmount ?? 0);
    const currency = String(cd.currency || 'INR');
    const rawAck = (cd.billingAck || {}) as Record<string, unknown>;
    const clientAck: ClientBillingAck = {
      status: (rawAck.status === 'confirmed' || rawAck.status === 'disputed'
        ? rawAck.status
        : 'pending') as BillingAckStatus,
      note: String(rawAck.note || ''),
      updatedAt: serializeTimestamp(rawAck.updatedAt),
    };

    const [paymentsSnap, projectsSnap] = await Promise.all([
      clientRef.collection('payments').orderBy('date', 'desc').get(),
      adminDb.collection('projects').where('clientId', '==', clientId).get(),
    ]);

    const projectNameMap = new Map<string, string>();
    for (const p of projectsSnap.docs) {
      projectNameMap.set(p.id, String(p.data()?.name || 'Project'));
    }

    const payments: ClientPaymentRecord[] = paymentsSnap.docs.map((doc) => {
      const d = doc.data() || {};
      const pid = d.projectId ? String(d.projectId) : null;
      const status =
        d.status === 'pending' || d.status === 'promised' || d.status === 'submitted'
          ? d.status
          : 'paid';
      return {
        id: doc.id,
        clientId,
        projectId: pid,
        projectName: pid ? projectNameMap.get(pid) || null : null,
        amount: Number(d.amount ?? 0),
        date: String(d.date || ''),
        dueDate: d.dueDate ? String(d.dueDate) : null,
        method: (d.method || 'upi') as ClientPaymentRecord['method'],
        status,
        reference: String(d.reference || ''),
        note: String(d.note || ''),
        submittedByClient: Boolean(d.submittedByClient),
        createdBy: String(d.createdBy || ''),
        createdAt: serializeTimestamp(d.createdAt) || '',
        updatedAt: serializeTimestamp(d.updatedAt) || '',
      };
    });

    const billing = computeBillingSummary(totalAmount, currency, payments, clientAck);

    return NextResponse.json(
      { billing, payments },
      { headers: { 'Cache-Control': 'no-store, private, max-age=0' } }
    );
  } catch (error) {
    console.error('[GET /api/clients/[clientId]/payments] Error:', error);
    return jsonError('Failed to load client payments', 500);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'payments:billing', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const { clientId } = await context.params;
  if (!clientId) return jsonError('Missing clientId', 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = updateClientBillingSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const clientRef = adminDb.collection('clients').doc(clientId);
    const snap = await clientRef.get();
    if (!snap.exists) return jsonError('Client not found', 404);

    await clientRef.update({
      totalAmount: parsed.data.totalAmount,
      currency: parsed.data.currency,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    await writeAuditLog({
      action: 'client.billing_updated',
      entityType: 'client',
      entityId: clientId,
      clientId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: {
        totalAmount: parsed.data.totalAmount,
        currency: parsed.data.currency,
      },
    });

    return NextResponse.json({
      success: true,
      totalAmount: parsed.data.totalAmount,
      currency: parsed.data.currency,
    });
  } catch (error) {
    console.error('[PATCH /api/clients/[clientId]/payments] Error:', error);
    return jsonError('Failed to update billing total', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'payments:create', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const { clientId } = await context.params;
  if (!clientId) return jsonError('Missing clientId', 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = createClientPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const clientRef = adminDb.collection('clients').doc(clientId);
    const snap = await clientRef.get();
    if (!snap.exists) return jsonError('Client not found', 404);

    const data = parsed.data;
    if (data.projectId) {
      const pSnap = await adminDb.collection('projects').doc(data.projectId).get();
      if (!pSnap.exists || pSnap.data()?.clientId !== clientId) {
        return jsonError('Selected project does not belong to this client', 400);
      }
    }

    const payRef = clientRef.collection('payments').doc();
    const record = {
      id: payRef.id,
      clientId,
      projectId: data.projectId || null,
      amount: data.amount,
      date: data.date,
      dueDate: data.dueDate ?? null,
      method: data.method,
      status: data.status,
      reference: data.reference || '',
      note: data.note || '',
      submittedByClient: false,
      createdBy: user.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    await payRef.set(record);

    await writeAuditLog({
      action: 'payment.created',
      entityType: 'client',
      entityId: payRef.id,
      clientId,
      projectId: data.projectId || null,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: {
        amount: data.amount,
        method: data.method,
        status: data.status,
        date: data.date,
      },
    });

    const now = new Date().toISOString();
    return NextResponse.json(
      {
        payment: {
          ...record,
          createdAt: now,
          updatedAt: now,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/clients/[clientId]/payments] Error:', error);
    return jsonError('Failed to record payment', 500);
  }
}
