import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { updateOrganisationSchema, formatZodError } from '@/lib/server/schemas';
import { writeAuditLog } from '@/lib/server/audit';
import {
  requireOrgAccess,
  requireOrgAdmin,
  serializeOrganisation,
} from '@/lib/server/organisations';

export async function GET(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'orgs:get', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAccess(req, orgId);
  if ('response' in access) return access.response;

  return NextResponse.json({
    organisation: serializeOrganisation(orgId, access.orgData),
    role: access.role,
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'orgs:update', limit: 40, windowMs: 60_000 });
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

  const parsed = updateOrganisationSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const data = parsed.data;
    const ref = adminDb.collection('organisations').doc(orgId);
    const oldSlug = String(access.orgData.slug || '');

    const updates: Record<string, unknown> = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (data.name !== undefined) updates.name = data.name;
    if (data.logoUrl !== undefined) updates.logoUrl = data.logoUrl || null;
    if (data.industry !== undefined) updates.industry = data.industry;
    if (data.organisationType !== undefined) {
      updates.organisationType = data.organisationType;
      updates.industry = data.organisationType;
    }
    if (data.teamSize !== undefined) updates.teamSize = data.teamSize;
    if (data.phone !== undefined) updates.phone = data.phone || null;
    if (data.website !== undefined) updates.website = data.website || null;
    if (data.contactInfo !== undefined) updates.contactInfo = data.contactInfo || null;
    if (data.country !== undefined) updates.country = data.country || null;
    if (data.timezone !== undefined) updates.timezone = data.timezone || null;
    if (data.githubOrgName !== undefined) updates.githubOrgName = data.githubOrgName || null;
    if (data.allowJoinRequests !== undefined) updates.allowJoinRequests = data.allowJoinRequests;
    if (data.onboardingStep !== undefined) updates.onboardingStep = data.onboardingStep;
    if (data.onboardingCompleted !== undefined) updates.onboardingCompleted = data.onboardingCompleted;
    if (data.portalDefaults !== undefined) updates.portalDefaults = data.portalDefaults;

    // Atomically swap unique workspace slug if changed
    if (data.slug !== undefined && data.slug !== oldSlug) {
      const nextSlug = data.slug;
      await adminDb.runTransaction(async (tx) => {
        const nextSlugRef = adminDb.collection('organisation_slugs').doc(nextSlug);
        const existing = await tx.get(nextSlugRef);
        if (existing.exists && existing.data()?.orgId !== orgId) {
          throw new Error('SLUG_TAKEN');
        }
        tx.set(nextSlugRef, {
          orgId,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        if (oldSlug) {
          tx.delete(adminDb.collection('organisation_slugs').doc(oldSlug));
        }
        tx.update(ref, { ...updates, slug: nextSlug });
      });
    } else {
      await ref.update(updates);
    }

    await writeAuditLog({
      action: 'organisation.updated',
      entityType: 'organisation',
      entityId: orgId,
      organisationId: orgId,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: { updatedFields: Object.keys(data) },
    });

    const updatedSnap = await ref.get();
    return NextResponse.json({
      organisation: serializeOrganisation(orgId, (updatedSnap.data() || {}) as Record<string, unknown>),
      role: access.role,
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'SLUG_TAKEN') {
      return jsonError('That workspace URL slug is already taken. Choose another.', 409);
    }
    console.error('[PATCH /api/organisations/[orgId]] Error:', error);
    return jsonError('Failed to update organisation', 500);
  }
}
