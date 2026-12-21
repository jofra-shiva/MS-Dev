'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Building2, User as UserIcon, Mail, Lock } from 'lucide-react';
import {
  completeGoogleRedirect,
  registerWithEmail,
  sendPasswordReset,
  sendVerificationFallback,
  setUserAccountType,
  signInWithEmail,
  signInWithGoogle,
} from '@/lib/firebase/auth';
import { getSafeNextPath } from '@/lib/safeRedirect';
import toast from 'react-hot-toast';
import type { User } from 'firebase/auth';

type AuthTab = 'signin' | 'signup';
type AccountIntent = 'individual' | 'organisation';

function friendlyAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Invalid email or password.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Please sign in.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Popup was blocked by your browser. Please allow pop-ups for this site and click Continue with Google again — or sign in with Email & Password.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'This domain is not authorized in Firebase Auth. Please add it in Firebase Console → Authorized domains.';
  }
  return raw || 'Authentication failed. Please try again.';
}

function LoginCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get('next'), '/dashboard');

  const [tab, setTab] = useState<AuthTab>(() =>
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin'
  );
  const [accountIntent, setAccountIntent] = useState<AccountIntent>('organisation');
  const [orgName, setOrgName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showReset, setShowReset] = useState(false);
  const [loading, setLoading] = useState(false);

  const routeAfterAuth = async (signedInUser: User) => {
    // Unverified email/password accounts must verify their email first.
    if (!signedInUser.emailVerified) {
      router.replace(
        `/onboarding?verify=1&intent=${encodeURIComponent(accountIntent)}`
      );
      return;
    }

    if (searchParams.get('next')) {
      router.replace(nextPath);
      return;
    }

    try {
      const idToken = await signedInUser.getIdToken();
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const meta = await res.json();
        const orgs = Array.isArray(meta.organisations) ? meta.organisations : [];
        const pending = Array.isArray(meta.pendingInvitations) ? meta.pendingInvitations : [];

        if (meta.accountStatus && meta.accountStatus !== 'active' && !meta.isSuperAdmin) {
          router.replace('/account-disabled');
          return;
        }
        if (meta.accountRole === 'client') {
          router.replace('/client-portal');
          return;
        }
        if (meta.isSuperAdmin) {
          router.replace('/super-admin');
          return;
        }
        if (
          orgs.length === 0 &&
          !meta.hasExistingProjects &&
          meta.pendingOrgRequest?.status === 'pending_approval'
        ) {
          router.replace('/onboarding?mode=pending');
          return;
        }
        if (orgs.length > 1) {
          router.replace('/onboarding?mode=select');
          return;
        }
        if (orgs.length === 1) {
          const first = orgs[0];
          if (first.onboardingCompleted === false && first.role === 'owner' && pending.length === 0) {
            router.replace(`/onboarding?orgId=${encodeURIComponent(first.id)}`);
            return;
          }
          router.replace(pending.length > 0 ? '/onboarding?mode=select' : '/dashboard');
          return;
        }
        if (meta.accountType === 'individual') {
          router.replace('/dashboard');
          return;
        }
        if (!meta.isPlatformAdmin && !meta.hasExistingProjects) {
          router.replace('/onboarding');
          return;
        }
      }
    } catch {
      // Fallback cleanly to default destination
    }

    router.replace(nextPath);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const redirectedUser = await completeGoogleRedirect();
        if (redirectedUser && active) {
          setLoading(true);
          await routeAfterAuth(redirectedUser);
        }
      } catch (e: unknown) {
        if (active) toast.error(friendlyAuthError(e));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogle = async () => {
    setLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (!signedInUser) {
        toast('Popup blocked — redirecting to Google Sign-In...');
        return;
      }
      await routeAfterAuth(signedInUser);
    } catch (e: unknown) {
      toast.error(friendlyAuthError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error('Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      if (tab === 'signin') {
        const signedInUser = await signInWithEmail(email.trim(), password);
        await routeAfterAuth(signedInUser);
        return;
      }

      if (accountIntent === 'organisation' && orgName.trim().length < 2) {
        toast.error('Please enter your organisation name.');
        setLoading(false);
        return;
      }
      if (!fullName.trim()) {
        toast.error(
          accountIntent === 'organisation'
            ? 'Please enter the owner / creator name.'
            : 'Please enter your full name.'
        );
        setLoading(false);
        return;
      }
      if (password.length < 6) {
        toast.error('Password must be at least 6 characters.');
        setLoading(false);
        return;
      }

      const trimmedOrgName = accountIntent === 'organisation' ? orgName.trim() : '';
      const newUser = await registerWithEmail(email.trim(), password, fullName.trim());
      await setUserAccountType(newUser.uid, accountIntent, trimmedOrgName);

      // Try sending branded MSDev verification email via server; fall back to Firebase native sender.
      let sentViaServer = false;
      try {
        const token = await newUser.getIdToken();
        const res = await fetch('/api/auth/send-verification', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ intent: accountIntent, orgName: trimmedOrgName }),
        });
        const data = await res.json();
        sentViaServer = Boolean(res.ok && data.sent);
      } catch {
        sentViaServer = false;
      }

      const orgQuery = trimmedOrgName ? `&orgName=${encodeURIComponent(trimmedOrgName)}` : '';
      if (!sentViaServer) {
        const continueUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}/onboarding?verified=1&intent=${encodeURIComponent(accountIntent)}${orgQuery}`
            : undefined;
        await sendVerificationFallback(newUser, continueUrl).catch(() => {});
      }

      toast.success('Account created! Please check your email to verify your address.');
      router.replace(`/onboarding?verify=1&intent=${encodeURIComponent(accountIntent)}${orgQuery}`);
    } catch (err: unknown) {
      toast.error(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('Enter your email address first.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordReset(email.trim());
      toast.success('Password reset link sent! Check your inbox.');
      setShowReset(false);
    } catch (err: unknown) {
      toast.error(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg">
      <motion.div
        className="auth-card"
        style={{ maxWidth: 460 }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, overflow: 'hidden', boxShadow: '0 0 30px rgba(52,211,153,0.22)' }}>
            <img src="/logo.png" alt="MSDEV" width={46} height={46} style={{ display: 'block', objectFit: 'cover' }} />
          </div>
        </div>

        <h1 style={{ fontSize: 28, fontWeight: 800, color: 'var(--text-1)', letterSpacing: '-0.03em', marginBottom: 6 }}>
          {showReset
            ? 'Reset password'
            : tab === 'signup'
              ? 'Create your account'
              : 'Welcome back'}
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginBottom: 22, lineHeight: 1.55 }}>
          {showReset
            ? 'Enter your email and we will send you a password reset link.'
            : tab === 'signup'
              ? 'Sign up as an Individual or register an Organisation for Super Admin approval.'
              : 'Sign in with email and password or continue with Google.'}
        </p>

        {!showReset && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 6,
              padding: 4,
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              marginBottom: 20,
            }}
          >
            {(['signin', 'signup'] as AuthTab[]).map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  style={{
                    height: 36,
                    borderRadius: 8,
                    border: 'none',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: active ? 'var(--accent)' : 'transparent',
                    color: active ? '#04120c' : 'var(--text-2)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {t === 'signin' ? 'Sign In' : 'Create Account'}
                </button>
              );
            })}
          </div>
        )}

        {showReset ? (
          <form onSubmit={handlePasswordReset} style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 5 }}>
                Email Address
              </label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </div>
            <button type="submit" disabled={loading} className="btn btn-primary" style={{ justifyContent: 'center', height: 44, marginTop: 4 }}>
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
            <button type="button" onClick={() => setShowReset(false)} className="btn btn-ghost btn-sm" style={{ justifyContent: 'center' }}>
              Back to Sign In
            </button>
          </form>
        ) : (
          <>
            <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
              {tab === 'signup' && (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                      Account Type
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => setAccountIntent('organisation')}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: `1.5px solid ${accountIntent === 'organisation' ? 'var(--accent)' : 'var(--border)'}`,
                          background: accountIntent === 'organisation' ? 'rgba(52,211,153,0.09)' : 'var(--bg-elevated)',
                          color: 'var(--text-1)',
                          cursor: 'pointer',
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <Building2 size={16} style={{ color: accountIntent === 'organisation' ? 'var(--accent)' : 'var(--text-3)', flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 700 }}>Organisation</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-3)' }}>Needs approval</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAccountIntent('individual')}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: `1.5px solid ${accountIntent === 'individual' ? 'var(--accent)' : 'var(--border)'}`,
                          background: accountIntent === 'individual' ? 'rgba(52,211,153,0.09)' : 'var(--bg-elevated)',
                          color: 'var(--text-1)',
                          cursor: 'pointer',
                          textAlign: 'left',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <UserIcon size={16} style={{ color: accountIntent === 'individual' ? 'var(--accent)' : 'var(--text-3)', flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 700 }}>Individual</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-3)' }}>Personal / invite</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {accountIntent === 'organisation' && (
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 5 }}>
                        Organisation Name *
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Building2 size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }} />
                        <input
                          type="text"
                          className="input"
                          style={{ paddingLeft: 36 }}
                          value={orgName}
                          onChange={(e) => setOrgName(e.target.value)}
                          placeholder="e.g. Acme Software Labs"
                          required
                          minLength={2}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 5 }}>
                      {accountIntent === 'organisation' ? 'Your Name (Owner / Creator) *' : 'Full Name *'}
                    </label>
                    <div style={{ position: 'relative' }}>
                      <UserIcon size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }} />
                      <input
                        type="text"
                        className="input"
                        style={{ paddingLeft: 36 }}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={accountIntent === 'organisation' ? 'e.g. Arun Kumar' : 'Your full name'}
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 5 }}>
                  {tab === 'signup'
                    ? accountIntent === 'organisation'
                      ? 'Organisation / Work Email *'
                      : 'Email Address *'
                    : 'Email Address'}
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }} />
                  <input
                    type="email"
                    className="input"
                    style={{ paddingLeft: 36 }}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      tab === 'signup' && accountIntent === 'organisation'
                        ? 'admin@company.com'
                        : 'you@example.com'
                    }
                    required
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)' }}>
                    Password
                  </label>
                  {tab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => setShowReset(true)}
                      style={{ background: 'none', border: 'none', padding: 0, fontSize: 11.5, color: 'var(--accent)', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }} />
                  <input
                    type="password"
                    className="input"
                    style={{ paddingLeft: 36 }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'signup' ? 'At least 6 characters' : 'Enter password'}
                    required
                    minLength={tab === 'signup' ? 6 : 1}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{ width: '100%', height: 44, justifyContent: 'center', marginTop: 4 }}
              >
                {loading
                  ? tab === 'signup'
                    ? 'Creating account...'
                    : 'Signing in...'
                  : tab === 'signup'
                    ? accountIntent === 'organisation'
                      ? 'Create Organisation Account'
                      : 'Create Individual Account'
                    : 'Sign In'}
              </button>
              {tab === 'signup' && (
                <div style={{ fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.45, textAlign: 'center' }}>
                  {accountIntent === 'organisation'
                    ? 'Verify your email first, then submit your organisation details for Super Admin approval.'
                    : 'Verify your email to open your personal workspace or accept an organisation invite.'}
                </div>
              )}
            </form>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0' }}>
              <div style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
              <span style={{ fontSize: 11.5, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>or</span>
              <div style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              style={{
                width: '100%', height: 44,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                borderRadius: 10, border: '1px solid var(--border)',
                background: 'var(--bg-elevated)', color: 'var(--text-1)',
                fontSize: 13.5, fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                const el = e.currentTarget as HTMLButtonElement;
                el.style.background = 'var(--bg-hover)';
                el.style.borderColor = 'var(--accent)';
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget as HTMLButtonElement;
                el.style.background = 'var(--bg-elevated)';
                el.style.borderColor = 'var(--border)';
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>
          </>
        )}

        <div style={{ marginTop: 22, fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.55 }}>
          By continuing, you agree to our{' '}
          <Link href="/terms" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link href="/privacy" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
            Privacy Policy
          </Link>
          .
        </div>

        <div style={{ marginTop: 14 }}>
          <Link href="/" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)', textDecoration: 'none' }}>
            ← Back to Home
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="auth-bg">
          <div className="animate-spin" style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
        </div>
      }
    >
      <LoginCard />
    </Suspense>
  );
}
