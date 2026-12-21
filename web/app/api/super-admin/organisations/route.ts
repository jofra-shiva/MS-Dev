import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { getAppBaseUrl, slugifyOrgName } from '@/lib/server/organisations';
import { sendOrgRequestDecisionEmail } from '@/lib/server/email/onboarding';
import { sendInAppNotification } from '@/lib/server/notifications';

const actionSchema = z.object({
  orgId: z.string().trim().max(128).optional().default(''),
  requestId: z.string().trim().max(128).optional().default(''),
  action: z.enum(['suspend', 'restore', 'enter_workspace', 'approve_request', 'reject_request']),
  reason: z.string().trim().max(400).optional().default(''),
});

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:orgs:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const url = new URL(req.url);
    const search = (url.searchParams.get('q') || '').trim().toLowerCase();

    const [snap, reqSnap] = await Promise.all([
      adminDb.collection('organisations').orderBy('createdAt', 'desc').limit(200).get(),
      adminDb.collection('organisation_requests').orderBy('createdAt', 'desc').limit(200).get(),
    ]);
    const organisations = snap.docs
      .map((doc) => {
        const d = doc.data() || {};
        return {
          id: doc.id,
          name: String(d.name || ''),
          slug: String(d.slug || doc.id),
          industry: String(d.organisationType || d.industry || ''),
          ownerEmail: String(d.ownerEmail || d.workEmail || ''),
          ownerName: String(d.ownerName || ''),
          memberCount: Number(d.memberCount ?? 1),
          status: d.status === 'suspended' ? 'suspended' : 'active',
          onboardingCompleted: d.onboardingCompleted !== false,
          createdAt: serializeTimestamp(d.createdAt),
        };
      })
      .filter(
        (org) =>
          !search ||
          org.name.toLowerCase().includes(search) ||
          org.slug.toLowerCase().includes(search) ||
          org.ownerEmail.toLowerCase().includes(search)
      );

    const requests = reqSnap.docs
      .map((doc) => {
        const d = doc.data() || {};
        return {
          id: doc.id,
          name: String(d.name || ''),
          slug: String(d.slug || doc.id),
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
          createdAt: serializeTimestamp(d.createdAt),
        };
      })
      .filter(
        (r) =>
          !search ||
          r.name.toLowerCase().includes(search) ||
          r.ownerEmail.toLowerCase().includes(search) ||
          r.ownerName.toLowerCase().includes(search)
      );

    return NextResponse.json({ organisations, requests });
  } catch (error) {
    console.error('[GET /api/super-admin/organisations] Error:', error);
    return jsonError('Failed to load organisations', 500);
  }
}

export async function PATCH(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:orgs:patch', limit: 30, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return jsonError('Invalid request payload', 400);

  const { orgId, requestId, action, reason } = parsed.data;
  try {
    if (action === 'approve_request' || action === 'reject_request') {
      if (!requestId) return jsonError('requestId is required', 400);
      const reqRef = adminDb.collection('organisation_requests').doc(requestId);
      const reqSnap = await reqRef.get();
      if (!reqSnap.exists) return jsonError('Organisation request not found', 404);
      const reqData = reqSnap.data() || {};
      if (reqData.status !== 'pending_approval') {
        return jsonError('This request has already been reviewed.', 409);
      }

      const ownerUid = String(reqData.ownerUid || '');
      const ownerEmail = String(reqData.ownerEmail || '');
      const ownerName = String(reqData.ownerName || 'Owner');
      const orgName = String(reqData.name || 'Organisation');
      const nowTs = admin.firestore.FieldValue.serverTimestamp();

      if (action === 'reject_request') {
        await reqRef.update({
          status: 'rejected',
          rejectionReason: reason || 'Not approved by Super Admin',
          reviewedBy: user.uid,
          reviewedAt: nowTs,
          updatedAt: nowTs,
        });

        await writeAuditLog({
          action: 'organisation_request.rejected',
          entityType: 'organisation_request',
          entityId: requestId,
          actorUid: user.uid,
          actorEmail: user.email,
          actorRole: 'super_admin',
          details: { orgName, ownerEmail, reason },
        });

        const rejectTasks: Promise<unknown>[] = [];
        if (ownerEmail) {
          rejectTasks.push(
            sendOrgRequestDecisionEmail({
              to: ownerEmail,
              ownerName,
              orgName,
              decision: 'rejected',
              reason,
              baseUrl: getAppBaseUrl(req),
            })
          );
        }
        if (ownerUid) {
          rejectTasks.push(
            sendInAppNotification({
              recipientUserId: ownerUid,
              actorUserId: user.uid,
              actorName: user.displayName,
              type: 'organisation_request_rejected',
              category: 'organisation',
              title: 'Organisation Request Update',
              message: `Your request for "${orgName}" was not approved.${reason ? ` Reason: ${reason}` : ''}`,
              relatedEntityType: 'organisation_request',
              relatedEntityId: requestId,
              actionUrl: '/onboarding',
              idempotencyKey: `org-req-reject:${requestId}`,
            })
          );
        }
        await Promise.allSettled(rejectTasks);

        return NextResponse.json({ ok: true, requestId, status: 'rejected' });
      }

      // Approve: atomically create real organisation + slug + owner membership
      const orgRef = adminDb.collection('organisations').doc();
      const baseSlug = slugifyOrgName(orgName);
      let slug = baseSlug;
      const slugSnap = await adminDb.collection('organisation_slugs').doc(baseSlug).get();
      if (slugSnap.exists || baseSlug.length < 3) {
        slug = `${baseSlug}-${orgRef.id.slice(0, 5).toLowerCase()}`;
      }

      const ownerUserSnap = ownerUid ? await adminDb.collection('users').doc(ownerUid).get() : null;
      const ownerPhoto =
        ownerUserSnap?.exists && typeof ownerUserSnap.data()?.photoURL === 'string'
          ? String(ownerUserSnap.data()?.photoURL)
          : '';

      const batch = adminDb.batch();
      batch.set(orgRef, {
        id: orgRef.id,
        name: orgName,
        slug,
        logoUrl: null,
        industry: String(reqData.organisationType || 'Software Company'),
        organisationType: String(reqData.organisationType || 'Software Company'),
        teamSize: String(reqData.teamSize || '1-5'),
        website: reqData.website || null,
        contactInfo: reqData.description || null,
        phone: reqData.phone || null,
        workEmail: ownerEmail,
        ownerUid,
        ownerName,
        ownerEmail,
        termsAcceptedAt: reqData.termsAcceptedAt || nowTs,
        privacyAcceptedAt: reqData.privacyAcceptedAt || nowTs,
        onboardingStep: 1,
        onboardingCompleted: false,
        allowJoinRequests: false,
        memberCount: 1,
        status: 'active',
        approvedBy: user.uid,
        approvedAt: nowTs,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      batch.set(adminDb.collection('organisation_slugs').doc(slug), {
        orgId: orgRef.id,
        createdAt: nowTs,
      });
      if (ownerUid) {
        batch.set(orgRef.collection('members').doc(ownerUid), {
          uid: ownerUid,
          email: ownerEmail,
          displayName: ownerName,
          photoURL: ownerPhoto,
          role: 'owner',
          status: 'active',
          joinedAt: nowTs,
          invitedBy: user.uid,
        });
        batch.set(
          adminDb.collection('users').doc(ownerUid),
          {
            organisationIds: admin.firestore.FieldValue.arrayUnion(orgRef.id),
            activeOrganisationId: orgRef.id,
          },
          { merge: true }
        );
      }
      batch.update(reqRef, {
        status: 'approved',
        approvedOrgId: orgRef.id,
        reviewedBy: user.uid,
        reviewedAt: nowTs,
        updatedAt: nowTs,
      });
      await batch.commit();

      await writeAuditLog({
        action: 'organisation_request.approved',
        entityType: 'organisation',
        entityId: orgRef.id,
        organisationId: orgRef.id,
        actorUid: user.uid,
        actorEmail: user.email,
        actorRole: 'super_admin',
        details: { requestId, orgName, ownerEmail, slug },
      });

      const approveTasks: Promise<unknown>[] = [];
      if (ownerEmail) {
        approveTasks.push(
          sendOrgRequestDecisionEmail({
            to: ownerEmail,
            ownerName,
            orgName,
            decision: 'approved',
            orgId: orgRef.id,
            baseUrl: getAppBaseUrl(req),
          })
        );
      }
      if (ownerUid) {
        approveTasks.push(
          sendInAppNotification({
            recipientUserId: ownerUid,
            actorUserId: user.uid,
            actorName: user.displayName,
            type: 'organisation_request_approved',
            category: 'organisation',
            title: `Welcome to MSDev — ${orgName} is Live!`,
            message: `Congratulations! "${orgName}" is approved. Open your workspace to invite employees, add clients, and launch projects.`,
            relatedEntityType: 'organisation',
            relatedEntityId: orgRef.id,
            actionUrl: `/onboarding?orgId=${encodeURIComponent(orgRef.id)}&welcome=1`,
            idempotencyKey: `org-req-approve:${requestId}`,
          })
        );
      }
      await Promise.allSettled(approveTasks);

      return NextResponse.json({ ok: true, requestId, status: 'approved', orgId: orgRef.id });
    }

    if (!orgId) return jsonError('orgId is required', 400);
    const ref = adminDb.collection('organisations').doc(orgId);
    const snap = await ref.get();
    if (!snap.exists) return jsonError('Organisation not found', 404);

    if (action === 'enter_workspace') {
      await adminDb
        .collection('users')
        .doc(user.uid)
        .set({ activeOrganisationId: orgId }, { merge: true });

      await writeAuditLog({
        action: 'super_admin.entered_org_workspace',
        entityType: 'organisation',
        entityId: orgId,
        organisationId: orgId,
        actorUid: user.uid,
        actorEmail: user.email,
        actorRole: 'super_admin',
        details: { orgName: String(snap.data()?.name || '') },
      });

      return NextResponse.json({ ok: true, redirectUrl: `/organisations/${orgId}` });
    }

    const nextStatus = action === 'suspend' ? 'suspended' : 'active';
    await ref.update({
      status: nextStatus,
      suspendedReason: action === 'suspend' ? reason || 'Suspended by Super Admin' : null,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    await writeAuditLog({
      action: action === 'suspend' ? 'organisation.suspended' : 'organisation.restored',
      entityType: 'organisation',
      entityId: orgId,
      organisationId: orgId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'super_admin',
      details: { reason },
    });

    return NextResponse.json({ ok: true, orgId, status: nextStatus });
  } catch (error) {
    console.error('[PATCH /api/super-admin/organisations] Error:', error);
    return jsonError('Failed to update organisation', 500);
  }
}
