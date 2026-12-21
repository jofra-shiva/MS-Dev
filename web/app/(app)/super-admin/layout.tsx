'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const { accountMeta, accountMetaLoading } = useAuth();

  if (accountMetaLoading || !accountMeta) {
    return (
      <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-3)' }}>
        Verifying platform permissions...
      </div>
    );
  }

  if (!accountMeta.isSuperAdmin) {
    return (
      <div className="card" style={{ padding: 48, textAlign: 'center', maxWidth: 520, margin: '40px auto' }}>
        <ShieldAlert size={36} style={{ color: 'var(--danger)', margin: '0 auto 12px' }} />
        <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-1)', marginBottom: 8 }}>
          Access Denied
        </h1>
        <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6, marginBottom: 20 }}>
          Global Super Admin privileges are required to access platform administration. This
          restriction is also enforced server-side on every API route and Firestore rule.
        </p>
        <Link href="/dashboard" className="btn btn-primary btn-sm">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return <div className="animate-fadeIn">{children}</div>;
}
