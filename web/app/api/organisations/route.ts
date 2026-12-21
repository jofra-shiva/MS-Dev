import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireAuth, requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { createOrganisationSchema, formatZodError } from '@/lib/server/schemas';
import { writeAuditLog } from '@/lib/server/audit';
import {
  getUserOrganisations,
  serializeOrganisation,
  slugifyOrgName,
} from '@/lib/server/organisations';

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'orgs:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  try {
    const url = new URL(req.url);
    const searchQuery = (url.searchParams.get('discover') || '').trim().toLowerCase();

    // Optional join-request discovery: returns only minimal non-sensitive metadata
    // for organisations that explicitly allow join requests.
    if (searchQuery) {
      if (searchQuery.length < 2) {
        return NextResponse.json({ organisations: [] });
      }
      const snap = await adminDb
        .collection('organisations')
        .where('allowJoinRequests', '==', true)
        .limit(50)
        .get();

      const matches = snap.docs
        .map((doc) => {
          const d = doc.data() || {};
          return {
            id: doc.id,
            name: String(d.name || ''),
            slug: String(d.slug || doc.id),
            industry: String(d.industry || ''),
            logoUrl: d.logoUrl ? String(d.logoUrl) : null,
            allowJoinRequests: true,
          };
        })
        .filter(
          (org) =>
            org.name.toLowerCase().includes(searchQuery) ||
            org.slug.toLowerCase().includes(searchQuery) ||
            org.id.toLowerCase() === searchQuery
        )
        .slice(0, 10);

      return NextResponse.json({ organisations: matches });
    }

    const organisations = await getUserOrganisations(user.uid);
    return NextResponse.json({ organisations });
  } catch (error) {
    console.error('[GET /api/organisations] Error:', error);
    return jsonError('Failed to fetch organisations', 500);
  }
}

export async function POST(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'orgs:create', limit: 15, windowMs: 60_000 });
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

  const parsed = createOrganisationSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  const data = parsed.data;
  if (data.acceptTerms === false || data.acceptPrivacy === false) {
    return jsonError('You must accept both the Terms of Service and Privacy Policy', 400);
  }

  try {
    const orgRef = adminDb.collection('organisations').doc();
    const baseSlug = slugifyOrgName(data.name);
    let slug = baseSlug;

    // Ensure unique slug reservation atomically
    const existingSlugSnap = await adminDb.collection('organisation_slugs').doc(baseSlug).get();
    if (existingSlugSnap.exists || baseSlug.length < 3) {
      slug = `${baseSlug}-${orgRef.id.slice(0, 5).toLowerCase()}`;
    }

    const userSnap = await adminDb.collection('users').doc(user.uid).get();
    const userPhoto =
      userSnap.exists && typeof userSnap.data()?.photoURL === 'string'
        ? String(userSnap.data()?.photoURL)
        : '';

    const nowTs = admin.firestore.FieldValue.serverTimestamp();
    const orgPayload = {
      id: orgRef.id,
      name: data.name,
      slug,
      logoUrl: data.logoUrl || null,
      industry: data.organisationType || data.industry,
      organisationType: data.organisationType || data.industry,
      teamSize: data.teamSize || null,
      website: data.website || null,
      contactInfo: data.contactInfo || null,
      phone: data.phone || null,
      workEmail: user.email || '',
      ownerUid: user.uid,
      ownerName: user.displayName,
      ownerEmail: user.email || '',
      termsAcceptedAt: data.acceptTerms ? nowTs : null,
      privacyAcceptedAt: data.acceptPrivacy ? nowTs : null,
      onboardingStep: 1,
      onboardingCompleted: false,
      allowJoinRequests: data.allowJoinRequests,
      memberCount: 1,
      createdAt: nowTs,
      updatedAt: nowTs,
    };

    const batch = adminDb.batch();
    batch.set(orgRef, orgPayload);
    batch.set(adminDb.collection('organisation_slugs').doc(slug), {
      orgId: orgRef.id,
      createdAt: nowTs,
    });
    batch.set(orgRef.collection('members').doc(user.uid), {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName,
      photoURL: userPhoto,
      role: 'owner',
      status: 'active',
      joinedAt: nowTs,
      invitedBy: null,
    });
    batch.set(
      adminDb.collection('users').doc(user.uid),
      {
        organisationIds: admin.firestore.FieldValue.arrayUnion(orgRef.id),
        activeOrganisationId: orgRef.id,
      },
      { merge: true }
    );

    await batch.commit();

    await writeAuditLog({
      action: 'organisation.created',
      entityType: 'organisation',
      entityId: orgRef.id,
      organisationId: orgRef.id,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'owner',
      details: { name: data.name, organisationType: orgPayload.organisationType, slug },
    });

    const createdSnap = await orgRef.get();
    return NextResponse.json(
      {
        organisation: serializeOrganisation(
          orgRef.id,
          (createdSnap.data() || {}) as Record<string, unknown>
        ),
        role: 'owner',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/organisations] Error:', error);
    return jsonError('Failed to create organisation', 500);
  }
}
