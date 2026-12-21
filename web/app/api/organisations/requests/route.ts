import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireAuth, getSuperAdminEmails, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { escapeHtml, getAppBaseUrl, slugifyOrgName } from '@/lib/server/organisations';
import { sendInAppNotification } from '@/lib/server/notifications';
import {
  sendOrgRequestAdminAlertEmail,
  sendOrgRequestSubmittedEmail,
} from '@/lib/server/email/onboarding';

const requestSchema = z.object({
  name: z.string().trim().min(2, 'Organisation name must be at least 2 characters').max(100),
  organisationType: z
    .enum(['Software Company', 'Digital Agency', 'Freelancer', 'College / Student Team', 'Other'])
    .default('Software Company'),
  teamSize: z.enum(['1-5', '6-20', '21-50', '50+']).default('1-5'),
  phone: z.string().trim().max(30).optional().default(''),
  website: z.string().trim().max(250).optional().default(''),
  description: z.string().trim().max(600).optional().default(''),
  acceptTerms: z.literal(true, { message: 'Please accept the Terms of Service' }),
  acceptPrivacy: z.literal(true, { message: 'Please accept the Privacy Policy' }),
});

function serializeRequest(id: string, d: Record<string, unknown>) {
  return {
    id,
    name: String(d.name || ''),
    slug: String(d.slug || id),
    organisationType: String(d.organisationType || 'Software Company'),
    teamSize: String(d.teamSize || '1-5'),
    phone: d.phone ? String(d.phone) : null,
    website: d.website ? String(d.website) : null,
    description: d.description ? String(d.description) : null,
    ownerUid: String(d.ownerUid || ''),
    ownerName: String(d.ownerName || ''),
    ownerEmail: String(d.ownerEmail || ''),
    emailVerified: Boolean(d.emailVerified),
    status:
      d.status === 'approved'
        ? 'approved'
        : d.status === 'rejected'
          ? 'rejected'
          : 'pending_approval',
    rejectionReason: d.rejectionReason ? String(d.rejectionReason) : null,
    approvedOrgId: d.approvedOrgId ? String(d.approvedOrgId) : null,
    reviewedBy: d.reviewedBy ? String(d.reviewedBy) : null,
    reviewedAt: serializeTimestamp(d.reviewedAt),
    createdAt: serializeTimestamp(d.createdAt),
  };
}

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'org-req:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  try {
    const snap = await adminDb
      .collection('organisation_requests')
      .where('ownerUid', '==', user.uid)
      .limit(10)
      .get();

    const requests = snap.docs
      .map((doc) => serializeRequest(doc.id, (doc.data() || {}) as Record<string, unknown>))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    return NextResponse.json({ requests });
  } catch (error) {
    console.error('[GET /api/organisations/requests] Error:', error);
    return jsonError('Failed to fetch organisation requests', 500);
  }
}

export async function POST(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'org-req:create', limit: 10, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  if (!user.emailVerified) {
    return jsonError('Please verify your email address before submitting an organisation request.', 403);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || 'Invalid request data', 400);
  }

  const data = parsed.data;
  try {
    // Prevent duplicate pending approval requests from the same user
    const existingSnap = await adminDb
      .collection('organisation_requests')
      .where('ownerUid', '==', user.uid)
      .where('status', '==', 'pending_approval')
      .limit(1)
      .get();

    if (!existingSnap.empty) {
      return jsonError(
        'You already have an organisation request pending Super Admin approval.',
        409
      );
    }

    const reqRef = adminDb.collection('organisation_requests').doc();
    const baseSlug = slugifyOrgName(data.name);
    const nowTs = admin.firestore.FieldValue.serverTimestamp();
    const payload = {
      id: reqRef.id,
      name: data.name,
      slug: baseSlug.length >= 3 ? baseSlug : `${baseSlug}-${reqRef.id.slice(0, 4).toLowerCase()}`,
      organisationType: data.organisationType,
      teamSize: data.teamSize,
      phone: data.phone || null,
      website: data.website || null,
      description: data.description || null,
      ownerUid: user.uid,
      ownerName: user.displayName,
      ownerEmail: user.email || '',
      emailVerified: true,
      termsAcceptedAt: nowTs,
      privacyAcceptedAt: nowTs,
      status: 'pending_approval',
      rejectionReason: null,
      approvedOrgId: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: nowTs,
      updatedAt: nowTs,
    };

    await reqRef.set(payload);

    await writeAuditLog({
      action: 'organisation_request.submitted',
      entityType: 'organisation_request',
      entityId: reqRef.id,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'user',
      details: { name: data.name, organisationType: data.organisationType, teamSize: data.teamSize },
    });

    // Mirror incoming organisation request directly into Super Admin Emails -> Received (Inbox)
    const appBaseUrl = getAppBaseUrl(req);
    const reviewUrl = `${appBaseUrl}/super-admin/organisations?tab=requests`;
    const inboxTasks: Promise<unknown>[] = [
      adminDb.collection('email_logs').add({
        direction: 'received',
        from: `${user.displayName} <${user.email || 'unknown'}>`,
        to: 'Super Admin Inbox',
        subject: `Organisation Approval Request: ${data.name}`,
        text: [
          `Organisation: ${data.name}`,
          `Type: ${data.organisationType}`,
          `Team Size: ${data.teamSize}`,
          `Owner: ${user.displayName} (${user.email || ''})`,
          data.phone ? `Phone: ${data.phone}` : '',
          data.website ? `Website: ${data.website}` : '',
          data.description ? `Notes: ${data.description}` : '',
          '',
          `Review & Approve: ${reviewUrl}`,
        ]
          .filter(Boolean)
          .join('\n'),
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0a0f1e;color:#f0faf7;border-radius:12px;border:1px solid #1e3250;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#f59e0b;text-transform:uppercase;margin-bottom:8px;">Incoming Request</div>
            <h2 style="margin:0 0 12px;color:#34d399;font-size:20px;">${escapeHtml(data.name)}</h2>
            <div style="padding:14px 16px;border-radius:8px;background:#131f35;border:1px solid #1e3250;font-size:13px;line-height:1.8;color:#e2e8f0;">
              <div><strong>Type:</strong> ${escapeHtml(data.organisationType)}</div>
              <div><strong>Team Size:</strong> ${escapeHtml(data.teamSize)}</div>
              <div><strong>Owner:</strong> ${escapeHtml(user.displayName)} (${escapeHtml(user.email || '')}) ✓ Verified</div>
              ${data.phone ? `<div><strong>Phone:</strong> ${escapeHtml(data.phone)}</div>` : ''}
              ${data.website ? `<div><strong>Website:</strong> ${escapeHtml(data.website)}</div>` : ''}
              ${data.description ? `<div><strong>Notes:</strong> ${escapeHtml(data.description)}</div>` : ''}
            </div>
            <div style="margin-top:18px;">
              <a href="${escapeHtml(reviewUrl)}" style="display:inline-block;padding:10px 18px;background:#34d399;color:#04120c;font-weight:700;font-size:13px;text-decoration:none;border-radius:8px;">
                Review in Organisations &rarr;
              </a>
            </div>
          </div>
        `,
        provider: 'msdev_portal',
        deliveryStatus: 'received',
        relatedRequestId: reqRef.id,
        messageId: null,
        attempts: 1,
        errorMessage: null,
        createdAt: nowTs,
      }),
    ];

    if (user.email) {
      inboxTasks.push(
        sendOrgRequestSubmittedEmail({
          to: user.email,
          ownerName: user.displayName,
          orgName: data.name,
        })
      );
    }

    const superAdminEmails = Array.from(getSuperAdminEmails());
    for (const adminEmail of superAdminEmails) {
      inboxTasks.push(
        sendOrgRequestAdminAlertEmail({
          to: adminEmail,
          orgName: data.name,
          ownerName: user.displayName,
          ownerEmail: user.email || '',
          organisationType: data.organisationType,
          teamSize: data.teamSize,
          baseUrl: appBaseUrl,
        })
      );
    }

    // Resolve all Super Admin UIDs (both platform_roles.platformRole and email fallback)
    const superAdminUids = new Set<string>();
    const [rolesSnap, usersByEmailSnaps] = await Promise.all([
      adminDb.collection('platform_roles').where('platformRole', '==', 'super_admin').limit(20).get(),
      Promise.all(
        superAdminEmails.map((em) =>
          adminDb.collection('users').where('email', '==', em).limit(2).get()
        )
      ),
    ]);
    rolesSnap.docs.forEach((d) => superAdminUids.add(d.id));
    usersByEmailSnaps.forEach((s) => s.docs.forEach((d) => superAdminUids.add(d.id)));

    for (const adminUid of superAdminUids) {
      inboxTasks.push(
        sendInAppNotification({
          recipientUserId: adminUid,
          actorUserId: user.uid,
          actorName: user.displayName,
          type: 'organisation_request_submitted',
          category: 'organisation',
          title: 'New Organisation Approval Request',
          message: `${user.displayName} requested approval for "${data.name}".`,
          relatedEntityType: 'organisation_request',
          relatedEntityId: reqRef.id,
          actionUrl: '/super-admin/organisations?tab=requests',
          idempotencyKey: `org-req:${reqRef.id}`,
          allowSelf: true,
        })
      );
    }

    await Promise.allSettled(inboxTasks);

    const createdSnap = await reqRef.get();
    return NextResponse.json(
      { request: serializeRequest(reqRef.id, (createdSnap.data() || {}) as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/organisations/requests] Error:', error);
    return jsonError('Failed to submit organisation request', 500);
  }
}
