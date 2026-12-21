import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { createOrgInvitationSchema, formatZodError } from '@/lib/server/schemas';
import { writeAuditLog } from '@/lib/server/audit';
import { sendTransactionalEmail } from '@/lib/server/email/provider';
import {
  escapeHtml,
  generateOrgInviteToken,
  getAppBaseUrl,
  requireOrgAdmin,
  serializeOrgInvitation,
} from '@/lib/server/organisations';

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-invites:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  try {
    const snap = await adminDb
      .collection('organisations')
      .doc(orgId)
      .collection('invitations')
      .orderBy('createdAt', 'desc')
      .limit(100)
      .get();

    const invitations = snap.docs.map((doc) =>
      serializeOrgInvitation(doc.id, (doc.data() || {}) as Record<string, unknown>)
    );

    return NextResponse.json({ invitations });
  } catch (error) {
    console.error('[GET /api/organisations/[orgId]/invitations] Error:', error);
    return jsonError('Failed to load invitations', 500);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-invites:create', limit: 20, windowMs: 60_000 });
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

  const parsed = createOrgInvitationSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const normalizedEmail = parsed.data.email.toLowerCase();
    const { role, expiresInDays } = parsed.data;
    const orgName = String(access.orgData.name || 'MSDev Organisation');

    if (role === 'admin' && access.role !== 'owner' && access.role !== 'platform_admin') {
      return jsonError('Only the Organisation Owner can invite an Admin', 403);
    }

    const invitesCol = adminDb.collection('organisations').doc(orgId).collection('invitations');
    const existingPending = await invitesCol
      .where('email', '==', normalizedEmail)
      .where('status', '==', 'pending')
      .limit(5)
      .get();

    // Revoke any superseded pending invite for the same email to avoid duplicate valid tokens
    if (!existingPending.empty) {
      const revokeBatch = adminDb.batch();
      for (const doc of existingPending.docs) {
        revokeBatch.update(doc.ref, { status: 'revoked' });
      }
      await revokeBatch.commit();
    }

    const { rawToken, tokenHash } = generateOrgInviteToken();
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
    const inviteRef = invitesCol.doc();

    await inviteRef.set({
      id: inviteRef.id,
      orgId,
      orgName,
      email: normalizedEmail,
      role,
      tokenHash,
      status: 'pending',
      invitedBy: access.user.uid,
      invitedByName: access.user.displayName,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      expiresAt,
      acceptedAt: null,
      acceptedBy: null,
    });

    const baseUrl = getAppBaseUrl(req);
    const inviteLink = `${baseUrl}/onboarding?invite=${encodeURIComponent(rawToken)}`;

    // Non-blocking best-effort email delivery (never log raw tokens)
    const emailResult = await sendTransactionalEmail({
      to: normalizedEmail,
      subject: `You're invited to join ${orgName} on MSDev`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0a0f1e;color:#f0faf7;border-radius:12px;border:1px solid #1e3250;">
          <h2 style="margin:0 0 12px;color:#34d399;">Join ${escapeHtml(orgName)} on MSDev</h2>
          <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
            <strong>${escapeHtml(access.user.displayName)}</strong> invited you to join <strong>${escapeHtml(orgName)}</strong> as a <strong>${escapeHtml(role)}</strong>.
          </p>
          <p style="margin:24px 0;">
            <a href="${escapeHtml(inviteLink)}" style="display:inline-block;padding:12px 20px;background:#34d399;color:#022c22;text-decoration:none;border-radius:8px;font-weight:700;font-size:14px;">
              Accept Invitation
            </a>
          </p>
          <p style="font-size:12px;color:#94a3b8;">
            This invitation expires in ${expiresInDays} day${expiresInDays === 1 ? '' : 's'}. If you were not expecting this invitation, you can ignore this email.
          </p>
        </div>
      `,
      text: `${access.user.displayName} invited you to join ${orgName} on MSDev as a ${role}.\n\nAccept invitation: ${inviteLink}\n\nThis link expires in ${expiresInDays} days.`,
    });

    await writeAuditLog({
      action: 'organisation_invitation.created',
      entityType: 'organisation_invitation',
      entityId: inviteRef.id,
      organisationId: orgId,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: {
        email: normalizedEmail,
        role,
        expiresInDays,
        emailSent: emailResult.success,
      },
    });

    const createdSnap = await inviteRef.get();
    return NextResponse.json(
      {
        invitation: serializeOrgInvitation(inviteRef.id, (createdSnap.data() || {}) as Record<string, unknown>),
        inviteToken: rawToken,
        inviteLink,
        emailSent: emailResult.success,
        emailError: emailResult.success ? null : emailResult.errorMessage,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/organisations/[orgId]/invitations] Error:', error);
    return jsonError('Failed to create invitation', 500);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-invites:revoke', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  const url = new URL(req.url);
  const inviteId = (url.searchParams.get('id') || '').trim();
  if (!inviteId) return jsonError('Invitation id is required', 400);

  try {
    const ref = adminDb.collection('organisations').doc(orgId).collection('invitations').doc(inviteId);
    const snap = await ref.get();
    if (!snap.exists) return jsonError('Invitation not found', 404);
    await ref.update({ status: 'revoked' });

    await writeAuditLog({
      action: 'organisation_invitation.revoked',
      entityType: 'organisation_invitation',
      entityId: inviteId,
      organisationId: orgId,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: {},
    });

    return NextResponse.json({ revoked: true, id: inviteId });
  } catch (error) {
    console.error('[DELETE /api/organisations/[orgId]/invitations] Error:', error);
    return jsonError('Failed to revoke invitation', 500);
  }
}
