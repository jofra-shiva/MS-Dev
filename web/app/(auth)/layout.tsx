'use client';
import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { getSafeNextPath } from '@/lib/safeRedirect';

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, accountMeta, accountMetaLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitNext = searchParams.get('next');
  const nextPath = getSafeNextPath(explicitNext, '/dashboard');

  useEffect(() => {
    if (loading || !user) return;
    if (explicitNext) {
      router.replace(nextPath);
      return;
    }
    if (accountMetaLoading) return;
    if (accountMeta) {
      if (accountMeta.accountStatus && accountMeta.accountStatus !== 'active' && !accountMeta.isSuperAdmin) {
        router.replace('/account-disabled');
        return;
      }
      if (!accountMeta.isSuperAdmin && !accountMeta.emailVerified) {
        router.replace('/onboarding?verify=1');
        return;
      }
      if (accountMeta.accountRole === 'client') {
        router.replace('/client-portal');
        return;
      }
      if (accountMeta.isSuperAdmin) {
        router.replace('/super-admin');
        return;
      }
      if (
        accountMeta.organisations.length === 0 &&
        !accountMeta.hasExistingProjects &&
        accountMeta.pendingOrgRequest?.status === 'pending_approval'
      ) {
        router.replace('/onboarding?mode=pending');
        return;
      }
      if (accountMeta.organisations.length > 1) {
        router.replace('/onboarding?mode=select');
        return;
      }
      if (accountMeta.organisations.length === 1) {
        const org = accountMeta.organisations[0];
        if (accountMeta.pendingInvitations?.length) {
          router.replace('/onboarding?mode=select');
          return;
        }
        if (org.onboardingCompleted === false && org.role === 'owner') {
          router.replace(`/onboarding?orgId=${encodeURIComponent(org.id)}`);
          return;
        }
        router.replace('/dashboard');
        return;
      }
      if (
        !accountMeta.isPlatformAdmin &&
        !accountMeta.hasExistingProjects &&
        accountMeta.accountType !== 'individual'
      ) {
        router.replace('/onboarding');
        return;
      }
    }
    router.replace(nextPath);
  }, [user, loading, accountMeta, accountMetaLoading, router, nextPath, explicitNext]);

  if (loading) return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
      <div className="animate-spin" style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
    </div>
  );
  if (user) return null;
  return <>{children}</>;
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
          <div className="animate-spin" style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
        </div>
      }
    >
      <AuthGuard>{children}</AuthGuard>
    </Suspense>
  );
}
