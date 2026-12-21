'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AuraOrb } from '@/components/ui/AuraOrb';
import { useAuth } from '@/lib/hooks/useAuth';
import Sidebar from '@/components/ui/Sidebar';
import Topbar from '@/components/ui/Topbar';
import VSCodePopup from '@/components/ui/VSCodePopup';
import MobileAppPopup from '@/components/ui/MobileAppPopup';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, accountMeta, accountMetaLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const intended = `${pathname}${search}`;
      const target =
        intended && intended !== '/dashboard'
          ? `/login?next=${encodeURIComponent(intended)}`
          : '/login';
      router.replace(target);
    }
  }, [user, loading, pathname, router]);

  useEffect(() => {
    if (loading || !user || accountMetaLoading || !accountMeta) return;

    // Suspended / disabled / deleted users see ONLY the status screen — zero workspace data.
    if (
      !accountMeta.isSuperAdmin &&
      accountMeta.accountStatus &&
      accountMeta.accountStatus !== 'active'
    ) {
      router.replace('/account-disabled');
      return;
    }

    // Email/password accounts must verify their email before entering the workspace.
    if (!accountMeta.isSuperAdmin && !accountMeta.emailVerified) {
      router.replace('/onboarding?verify=1');
      return;
    }

    // Users waiting on Super Admin approval for their organisation stay on onboarding status screen.
    if (
      !accountMeta.isSuperAdmin &&
      accountMeta.organisations.length === 0 &&
      !accountMeta.hasExistingProjects &&
      accountMeta.pendingOrgRequest?.status === 'pending_approval'
    ) {
      router.replace('/onboarding?mode=pending');
      return;
    }

    // Clients must never see the internal MSDev workspace or sidebar.
    if (accountMeta.accountRole === 'client') {
      router.replace('/client-portal');
      return;
    }

    // Users with no organisation, no legacy projects, and not opted into Individual mode go to onboarding.
    if (
      !accountMeta.isPlatformAdmin &&
      accountMeta.organisations.length === 0 &&
      !accountMeta.hasExistingProjects &&
      accountMeta.accountType !== 'individual' &&
      !pathname.startsWith('/organisations')
    ) {
      router.replace('/onboarding');
    }
  }, [loading, user, accountMetaLoading, accountMeta, pathname, router]);

  // Close sidebar when resizing to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) setSidebarOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (loading) return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
      <AuraOrb subtitle="Workspace" />
    </div>
  );
  if (!user) return null;

  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="main-content">
        <Topbar onMenuClick={() => setSidebarOpen(v => !v)} />
        <main className="page-content">{children}</main>
      </div>
      <MobileAppPopup />
      <VSCodePopup />
    </div>
  );
}
