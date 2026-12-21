'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Plus, UserPlus, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';
import type { OrganisationSummary } from '@/types';

export default function OrganisationsPage() {
  const router = useRouter();
  const { user, accountMeta } = useAuth();
  const isSuperAdmin = Boolean(accountMeta?.isSuperAdmin);
  const [orgs, setOrgs] = useState<OrganisationSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/organisations', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && active) {
          const data = await res.json();
          const list = (data.organisations || []) as OrganisationSummary[];
          if (!isSuperAdmin && list.length === 1) {
            router.replace(`/organisations/${encodeURIComponent(list[0].id)}`);
            return;
          }
          setOrgs(list);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, isSuperAdmin, router]);

  return (
    <div className="animate-fadeIn" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-1)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Building2 size={24} style={{ color: 'var(--accent)' }} />
            Organisations
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 4 }}>
            Manage your organisation workspace, members, invitations, and access requests.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/onboarding?mode=join" className="btn btn-secondary">
            <UserPlus size={16} />
            Join Organisation
          </Link>
          {isSuperAdmin && (
            <Link href="/onboarding?mode=create" className="btn btn-primary">
              <Plus size={16} />
              Create Organisation
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-3)' }}>
          Loading organisations...
        </div>
      ) : orgs.length === 0 ? (
        <div className="card" style={{ padding: 44, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <Building2 size={34} style={{ color: 'var(--text-3)' }} />
          <h2 style={{ fontSize: 19, fontWeight: 700, color: 'var(--text-1)' }}>
            You&apos;re not part of an organisation yet.
          </h2>
          <p style={{ fontSize: 14, color: 'var(--text-2)', maxWidth: 460 }}>
            {isSuperAdmin
              ? 'Create an organisation workspace or join an existing one using an invitation.'
              : 'Submit your organisation details for Super Admin approval, or join an existing organisation using an invitation.'}
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {isSuperAdmin ? (
              <Link href="/onboarding?mode=create" className="btn btn-primary">
                Create an Organisation
              </Link>
            ) : (
              <Link href="/onboarding?mode=request" className="btn btn-primary">
                Request Organisation Approval
              </Link>
            )}
            <Link href="/onboarding?mode=join" className="btn btn-secondary">
              Join an Organisation
            </Link>
          </div>
        </div>
      ) : (
        <div className="projects-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {orgs.map((org) => (
            <Link
              key={org.id}
              href={`/organisations/${org.id}`}
              className="card"
              style={{
                padding: 22,
                textDecoration: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {org.logoUrl ? (
                    <img
                      src={org.logoUrl}
                      alt={org.name}
                      style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border)' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--accent)',
                        fontWeight: 800,
                      }}
                    >
                      {org.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>{org.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{org.industry}</div>
                  </div>
                </div>
                <span className="lp-role-badge" style={{ textTransform: 'uppercase' }}>
                  {org.role === 'owner' && <ShieldCheck size={12} style={{ marginRight: 4 }} />}
                  {org.role}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--text-3)', marginTop: 'auto' }}>
                <span className="mono">{org.slug}</span>
                <span style={{ color: 'var(--accent)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Manage <ArrowRight size={14} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
