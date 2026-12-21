import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_AUTH_PATHS = ['/login', '/register'];
const DEV_REDIRECT_HOSTS = new Set(['10.251.251.120']);

export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV === 'development' && DEV_REDIRECT_HOSTS.has(request.nextUrl.hostname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.hostname = 'localhost';
    return NextResponse.redirect(redirectUrl);
  }

  const { pathname, search } = request.nextUrl;
  const isPublicPage =
    pathname === '/' ||
    pathname === '/download' ||
    pathname === '/privacy' ||
    pathname === '/terms';
  // Token-based read-only client portal links are validated strictly server-side by the API.
  const isTokenClientPortal = pathname.startsWith('/client-portal/');
  const isPublicAuth = PUBLIC_AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Real ID token cookie OR long-lived non-secret restoration marker so browser restarts
  // after >1h let Firebase restore local persistence instead of flashing /login prematurely.
  // All API endpoints and Firestore Security Rules always verify the real Firebase ID token.
  const hasSessionCookie = Boolean(
    request.cookies.get('__session')?.value ||
      request.cookies.get('firebaseToken')?.value ||
      request.cookies.get('msdev_auth')?.value
  );

  if (isPublicPage || isTokenClientPortal) {
    return NextResponse.next();
  }

  if (!isPublicAuth && !hasSessionCookie) {
    const loginUrl = new URL('/login', request.url);
    const intended = `${pathname}${search}`;
    if (intended && intended !== '/dashboard') {
      loginUrl.searchParams.set('next', intended);
    }
    return NextResponse.redirect(loginUrl);
  }

  // Only auto-redirect away from /login if a non-expired-looking session hint exists AND
  // the user didn't pass an explicit redirect destination.
  if (isPublicAuth && hasSessionCookie && !request.nextUrl.searchParams.has('next')) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icons|images|logo\\.png|avatar_.*\\.png|msdev\\.apk|.*\\.vsix|.*\\.svg).*)'],
};
