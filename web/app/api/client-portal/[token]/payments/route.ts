import { NextResponse } from 'next/server';
import { adminDb, admin, isAdminConfigured } from '@/lib/firebase/admin';
import { validateClientAccessToken } from '@/lib/server/tokens';
import { buildClientPortalPayload } from '@/lib/server/clientProjection';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { clientPaymentActionSchema, formatZodError } from '@/lib/server/schemas';
import { writeAuditLog } from '@/lib/server/audit';
import { adminUnavailableResponse, jsonError } from '@/lib/server/auth';

/**
 * Allows a validated Client (via expiring, non-revoked access token) to:
 * - confirm_summary: Confirm that agreed total, paid, and remaining balance are accurate.
 * - report_issue: Raise a query/discrepancy note for Admin review.
 * - promise_due: Schedule a promised due date & amount they intend to pay.
 * - submit_payment: Submit a payment reference/UTR for Admin verification.
 *
 * SECURITY: Clients can NEVER modify totalAmount, delete payments, or mark a payment as 'paid'.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const limited = checkRateLimit(req, {
    bucket: 'client-portal:payment-action',
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  if (!isAdminConfigured || !adminDb) {
    return adminUnavailableResponse();
  }

  const { token } = await context.params;
  const headerToken = req.headers.get('x-client-token');
  const rawToken = headerToken || token;

  const validation = await validateClientAccessToken(rawToken);
  if (!validation.ok) {
    return jsonError(validation.error, validation.status);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = clientPaymentActionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  const { clientId, projectId, tokenId, expiresAt } = validation.data;

  try {
    // Ensure showPayments is enabled for this project before accepting payment actions
    const projSnap = await adminDb.collection('projects').doc(projectId).get();
    if (projSnap.data()?.clientPortal?.visibility?.showPayments === false) {
      return jsonError('Payment view is currently disabled for this portal', 403);
    }

    const clientRef = adminDb.collection('clients').doc(clientId);
    const data = parsed.data;

    if (data.action === 'confirm_summary') {
      await clientRef.update({
        billingAck: {
          status: 'confirmed',
          note: data.note || 'Confirmed by client',
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      await writeAuditLog({
        action: 'client.billing_confirmed',
        entityType: 'client',
        entityId: clientId,
        clientId,
        projectId,
        actorUid: `token:${tokenId}`,
        actorRole: 'client',
        details: { note: data.note || '' },
      });
    } else if (data.action === 'report_issue') {
      await clientRef.update({
        billingAck: {
          status: 'disputed',
          note: data.note,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      await writeAuditLog({
        action: 'client.billing_disputed',
        entityType: 'client',
        entityId: clientId,
        clientId,
        projectId,
        actorUid: `token:${tokenId}`,
        actorRole: 'client',
        details: { note: data.note },
      });
    } else if (data.action === 'promise_due') {
      const payRef = clientRef.collection('payments').doc();
      await payRef.set({
        id: payRef.id,
        clientId,
        projectId,
        amount: data.amount,
        date: data.dueDate,
        dueDate: data.dueDate,
        method: 'upi',
        status: 'promised',
        reference: '',
        note: data.note || 'Scheduled due payment promised by client',
        submittedByClient: true,
        createdBy: `token:${tokenId}`,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      await writeAuditLog({
        action: 'client.payment_due_promised',
        entityType: 'client',
        entityId: payRef.id,
        clientId,
        projectId,
        actorUid: `token:${tokenId}`,
        actorRole: 'client',
        details: { amount: data.amount, dueDate: data.dueDate },
      });
    } else if (data.action === 'submit_payment') {
      let targetRef = clientRef.collection('payments').doc();
      if (data.paymentId) {
        const existingRef = clientRef.collection('payments').doc(data.paymentId);
        const existingSnap = await existingRef.get();
        if (
          existingSnap.exists &&
          ['promised', 'pending'].includes(String(existingSnap.data()?.status || ''))
        ) {
          targetRef = existingRef;
          await targetRef.update({
            amount: data.amount,
            date: data.date,
            method: data.method,
            status: 'submitted',
            reference: data.reference,
            note: data.note || String(existingSnap.data()?.note || ''),
            submittedByClient: true,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        } else {
          return jsonError('Referenced due payment cannot be updated', 400);
        }
      } else {
        await targetRef.set({
          id: targetRef.id,
          clientId,
          projectId,
          amount: data.amount,
          date: data.date,
          dueDate: null,
          method: data.method,
          status: 'submitted',
          reference: data.reference,
          note: data.note || 'Submitted by client — awaiting Admin verification',
          submittedByClient: true,
          createdBy: `token:${tokenId}`,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }

      await writeAuditLog({
        action: 'client.payment_submitted',
        entityType: 'client',
        entityId: targetRef.id,
        clientId,
        projectId,
        actorUid: `token:${tokenId}`,
        actorRole: 'client',
        details: {
          amount: data.amount,
          date: data.date,
          method: data.method,
          reference: data.reference,
        },
      });
    }

    // Notify project admins about client portal payment/billing action
    try {
      const { getProjectMemberUids, sendInAppNotificationsBatch } = await import('@/lib/server/notifications');
      const { uids: adminUids, orgId, projectName } = await getProjectMemberUids(projectId, ['admin']);
      const clientSnap = await clientRef.get();
      const clientLabel = String(clientSnap.data()?.company || clientSnap.data()?.name || 'Client');
      const actionLabels: Record<string, { title: string; msg: string }> = {
        confirm_summary: {
          title: `Client confirmed billing summary`,
          msg: `${clientLabel} confirmed the billing summary for ${projectName}.`,
        },
        report_issue: {
          title: `Client reported a billing query`,
          msg: `${clientLabel} flagged an issue on ${projectName}: "${data.action === 'report_issue' ? data.note : ''}"`,
        },
        promise_due: {
          title: `Client scheduled a due payment`,
          msg: `${clientLabel} promised a payment update on ${projectName}.`,
        },
        submit_payment: {
          title: `Client submitted payment reference`,
          msg: `${clientLabel} submitted a payment on ${projectName} awaiting Admin verification.`,
        },
      };
      const meta = actionLabels[data.action] || {
        title: `Client portal update`,
        msg: `${clientLabel} updated billing information for ${projectName}.`,
      };
      await sendInAppNotificationsBatch(adminUids, {
        orgId,
        actorUserId: `token:${tokenId}`,
        actorName: clientLabel,
        type: 'client_update',
        category: 'client_portal',
        title: meta.title,
        message: meta.msg,
        relatedEntityType: 'client',
        relatedEntityId: clientId,
        projectId,
        actionUrl: `/clients/${encodeURIComponent(clientId)}`,
        allowSelf: true,
      });
    } catch {
      // Non-blocking
    }

    const updatedPayload = await buildClientPortalPayload(projectId, expiresAt);
    return NextResponse.json(updatedPayload, {
      headers: { 'Cache-Control': 'no-store, private, max-age=0' },
    });
  } catch (error) {
    console.error('[POST /api/client-portal/[token]/payments] Error:', error);
    return jsonError('Failed to process payment action', 500);
  }
}
