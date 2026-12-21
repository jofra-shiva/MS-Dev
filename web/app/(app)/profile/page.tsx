'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import { syncGoogleProfilePhoto } from '@/lib/firebase/auth';

export default function ProfilePage() {
  const { user, accountMeta, refreshAccountMeta } = useAuth();
  const [syncing, setSyncing] = useState(false);

  const photoUrl = user?.photoURL || accountMeta?.photoURL || null;
  const hasGoogleLinked = Boolean(
    user?.providerData?.some((p) => p.providerId === 'google.com')
  );

  const handleSyncGooglePhoto = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const updated = await syncGoogleProfilePhoto(user);
      await refreshAccountMeta();
      if (updated) {
        toast.success('Google profile picture synced!');
      } else {
        toast.error('No profile picture was returned by Google.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/credential-already-in-use')) {
        toast.error('That Google account is already linked to another MSDev login.');
      } else if (msg.includes('auth/popup-closed-by-user')) {
        // User cancelled
      } else {
        toast.error(msg || 'Could not sync Google profile picture.');
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="animate-fadeIn" style={{ maxWidth: 640, margin: '0 auto' }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 6, letterSpacing: '-0.02em' }}>
        My Profile
      </h1>
      <p style={{ color: 'var(--text-2)', fontSize: 14, marginBottom: 32 }}>
        Manage your account information.
      </p>

      {/* Profile card */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <div style={{
              width: 72, height: 72, borderRadius: '50%',
              border: '3px solid var(--accent)',
              overflow: 'hidden', flexShrink: 0,
              background: 'linear-gradient(135deg, var(--accent), var(--accent2))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 28, fontWeight: 800, color: '#0d1117',
            }}>
              {photoUrl
                ? <img src={photoUrl} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} referrerPolicy="no-referrer" />
                : (user?.displayName || user?.email || 'U')[0].toUpperCase()
              }
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-1)' }}>
                {user?.displayName || 'User'}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 2 }}>{user?.email}</div>
            </div>
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncGooglePhoto}
            className="btn btn-secondary btn-sm"
            style={{ gap: 8 }}
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : undefined} />
            {syncing
              ? 'Syncing...'
              : hasGoogleLinked
                ? 'Sync Google Photo'
                : 'Use Google Photo'}
          </button>
        </div>

        {!hasGoogleLinked && (
          <div style={{ marginBottom: 18, padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.5 }}>
            Email/password accounts don&apos;t include a Google photo automatically. Click <strong>Use Google Photo</strong> to link your Google account and pull your profile picture.
          </div>
        )}

        {/* Info rows */}
        {[
          { label: 'Display Name', value: user?.displayName || '—' },
          { label: 'Email', value: user?.email || '—' },
          { label: 'Google Linked', value: hasGoogleLinked ? 'Yes' : 'No' },
          { label: 'Provider', value: user?.providerData?.map((p) => p.providerId).join(', ') || '—' },
        ].map(row => (
          <div key={row.label} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '12px 0',
            borderBottom: '1px solid var(--border-subtle)',
          }}>
            <span style={{ fontSize: 13, color: 'var(--text-2)', fontWeight: 500 }}>{row.label}</span>
            <span style={{ fontSize: 13, color: 'var(--text-1)', fontWeight: 600 }}>{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
