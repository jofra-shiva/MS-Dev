import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/;

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'orgs:slug-check', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;

  const url = new URL(req.url);
  const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();
  const orgId = (url.searchParams.get('orgId') || '').trim();

  if (!SLUG_REGEX.test(slug)) {
    return NextResponse.json({ available: false, reason: 'Use 3–48 lowercase letters, numbers, or hyphens.' });
  }

  try {
    const snap = await adminDb.collection('organisation_slugs').doc(slug).get();
    if (!snap.exists) {
      return NextResponse.json({ available: true });
    }
    const ownerOrgId = String(snap.data()?.orgId || '');
    if (orgId && ownerOrgId === orgId) {
      return NextResponse.json({ available: true });
    }
    return NextResponse.json({ available: false, reason: 'This workspace URL is already taken.' });
  } catch (error) {
    console.error('[GET /api/organisations/slug-check] Error:', error);
    return jsonError('Failed to check slug availability', 500);
  }
}
