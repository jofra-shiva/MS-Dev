'use client';

import { useRouter } from 'next/navigation';
import { ShieldOff, LogOut } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { signOutUser } from '@/lib/firebase/auth';

export default function AccountDisabledPage() {
  const { user, accountMeta, loading } = useAuth();
  const router = useRouter();

  const status = accountMeta?.accountStatus || 'disabled';
  const changedBy = accountMeta?.statusChangedBy;
  const heading =
    status === 'suspended'
      ? 'Your Account Is Suspended'
      : status === 'deleted'
        ? 'Your Account Has Been Removed'
        : 'Your Account Is Disabled';

  const handleSignOut = async () => {
    await signOutUser();
    router.replace('/login');
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div className="animate-spin" style={{ width: 28, height: 28, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', padding: 24 }}>
      <div className="card" style={{ width: '100%', maxWidth: 460, padding: '36px 32px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: 'rgba(239,68,68,0.14)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ShieldOff size={26} />
        </div>

        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-1)', letterSpacing: '-0.02em', marginBottom: 8 }}>
            {heading}
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6 }}>
            Access to your workspace is currently turned off. Please contact your administrator if you need help restoring your account.
          </p>
        </div>

        {(changedBy?.name || user?.email) && (
          <div style={{ width: '100%', textAlign: 'left', padding: '14px 16px', borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', fontSize: 13, lineHeight: 1.65, color: 'var(--text-2)' }}>
            {user?.email && (
              <div>
                <strong style={{ color: 'var(--text-1)' }}>Account:</strong> {user.email}
              </div>
            )}
            {changedBy?.name && (
              <div>
                <strong style={{ color: 'var(--text-1)' }}>Action by:</strong> {changedBy.name}
                {changedBy.role ? ` (${changedBy.role})` : ''}
              </div>
            )}
            {changedBy?.organisationName && (
              <div>
                <strong style={{ color: 'var(--text-1)' }}>Organisation:</strong> {changedBy.organisationName}
              </div>
            )}
            {changedBy?.reason && (
              <div>
                <strong style={{ color: 'var(--text-1)' }}>Reason:</strong> {changedBy.reason}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleSignOut}
          className="btn btn-secondary"
          style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
        >
          <LogOut size={15} /> Sign Out
        </button>
      </div>
    </div>
  );
}
