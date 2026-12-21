import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { getAppBaseUrl } from '@/lib/server/organisations';
import { sendVerificationLinkEmail } from '@/lib/server/email/onboarding';

export async function POST(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'auth:verify-email', limit: 6, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  if (!user.email) {
    return jsonError('No email address associated with this account', 400);
  }
  if (user.emailVerified) {
    return NextResponse.json({ ok: true, alreadyVerified: true });
  }

  let intent = 'individual';
  let orgName = '';
  try {
    const body = (await req.json()) as { intent?: unknown; orgName?: unknown };
    if (body?.intent === 'organisation') intent = 'organisation';
    if (typeof body?.orgName === 'string') orgName = body.orgName.trim().slice(0, 100);
  } catch {
    // Optional body
  }

  try {
    if (!adminAuth) {
      return NextResponse.json({ ok: false, fallbackClient: true }, { status: 200 });
    }

    const appUrl = getAppBaseUrl(req);
    const orgQuery = orgName ? `&orgName=${encodeURIComponent(orgName)}` : '';
    const continueUrl = `${appUrl}/onboarding?verified=1&intent=${encodeURIComponent(intent)}${orgQuery}`;
    const verificationLink = await adminAuth.generateEmailVerificationLink(user.email, {
      url: continueUrl,
      handleCodeInApp: false,
    });

    const result = await sendVerificationLinkEmail({
      to: user.email,
      recipientName: user.displayName,
      verificationLink,
    });

    if (!result.success) {
      // If SMTP/Resend isn't configured or fails, let client trigger Firebase's native email sender.
      return NextResponse.json({
        ok: false,
        fallbackClient: true,
        reason: result.errorMessage || (result.skipped ? 'skipped' : 'failed'),
      });
    }

    return NextResponse.json({ ok: true, sent: true });
  } catch (error) {
    console.warn('[POST /api/auth/send-verification] Falling back to client SDK:', error);
    return NextResponse.json({ ok: false, fallbackClient: true });
  }
}
