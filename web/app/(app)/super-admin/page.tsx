'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, Users, FolderKanban, Mail, ArrowRight, Activity, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';

interface OverviewStats {
  totalOrganisations: number;
  activeOrganisations: number;
  suspendedOrganisations: number;
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  pendingInvitations: number;
  totalProjects: number;
  totalClients: number;
}

interface OrgSummaryRow {
  id: string;
  name: string;
  slug: string;
  ownerEmail: string;
  memberCount: number;
  status: 'active' | 'suspended';
}

interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  actorEmail: string | null;
  actorRole: string;
  createdAt: string | null;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function SuperAdminOverviewPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [recentOrgs, setRecentOrgs] = useState<OrgSummaryRow[]>([]);
  const [activity, setActivity] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const token = await user.getIdToken();
        const headers = { Authorization: `Bearer ${token}` };
        const [ovRes, orgRes] = await Promise.all([
          fetch('/api/super-admin/overview', { headers }),
          fetch('/api/super-admin/organisations', { headers }),
        ]);
        if (ovRes.ok) {
          const data = await ovRes.json();
          setStats(data.stats);
          setActivity(data.recentActivity || []);
        }
        if (orgRes.ok) {
          const od = await orgRes.json();
          setRecentOrgs((od.organisations || []).slice(0, 6));
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  const firstName = user?.displayName?.split(' ')[0] || 'Admin';

  if (loading || !stats) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div className="skeleton" style={{ height: 92, borderRadius: 18 }} />
        <div className="stats-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16 }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton" style={{ height: 112, borderRadius: 16 }} />
          ))}
        </div>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Organisations',
      value: stats.totalOrganisations,
      badge: `${stats.activeOrganisations} active`,
      color: '#06b6d4',
      Icon: Building2,
      href: '/super-admin/organisations',
    },
    {
      label: 'Total Users',
      value: stats.totalUsers,
      badge: `${stats.activeUsers} active`,
      color: '#8b5cf6',
      Icon: Users,
      href: '/super-admin/users',
    },
    {
      label: 'Pending Invites',
      value: stats.pendingInvitations,
      badge: stats.suspendedOrganisations > 0 ? `${stats.suspendedOrganisations} suspended` : 'All healthy',
      color: '#10b981',
      Icon: Mail,
      href: '/super-admin/organisations',
    },
    {
      label: 'Projects & Clients',
      value: stats.totalProjects,
      badge: `${stats.totalClients} clients`,
      color: '#f59e0b',
      Icon: FolderKanban,
      href: '/clients',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Welcome Banner (matching main dashboard style) */}
      <div
        className="dashboard-banner"
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: 18,
          padding: '22px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={firstName}
              referrerPolicy="no-referrer"
              style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--border)' }}
            />
          ) : (
            <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--accent)', color: '#022c22', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={24} />
            </div>
          )}
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-1)', letterSpacing: '-0.02em', margin: 0 }}>
              {getGreeting()}, {firstName}
            </h1>
            <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 4 }}>
              Managing {stats.totalOrganisations} organisation{stats.totalOrganisations === 1 ? '' : 's'}, {stats.totalUsers} user{stats.totalUsers === 1 ? '' : 's'}, and {stats.totalProjects} project{stats.totalProjects === 1 ? '' : 's'}.
            </p>
          </div>
        </div>

        <Link href="/super-admin/organisations" className="btn btn-primary dashboard-banner-btn" style={{ padding: '10px 18px', fontSize: 13.5, fontWeight: 700, borderRadius: 10, textDecoration: 'none' }}>
          Manage Organisations
          <ArrowRight size={15} />
        </Link>
      </div>

      {/* 4 Admin KPI Cards */}
      <div className="stats-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16 }}>
        {statCards.map(({ label, value, badge, color, Icon, href }) => (
          <Link
            key={label}
            href={href}
            className="stat-card"
            style={{
              padding: 20,
              textDecoration: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: `${color}18`,
                  color,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={18} strokeWidth={1.9} />
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: 99,
                  background: `${color}1a`,
                  color,
                  whiteSpace: 'nowrap',
                }}
              >
                {badge}
              </span>
            </div>
            <div>
              <h3 style={{ fontSize: 28, fontWeight: 800, color: 'var(--text-1)', margin: 0 }}>{value}</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 2 }}>{label}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* 2-Column Main Area: Organisations + Recent Audit Activity */}
      <div className="dashboard-row-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.45fr) minmax(0, 1fr)', gap: 16 }}>
        <div className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)', margin: 0 }}>Organisations</h2>
            <Link href="/super-admin/organisations" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>
              View all →
            </Link>
          </div>
          {recentOrgs.length === 0 ? (
            <div style={{ padding: '44px 16px', textAlign: 'center', fontSize: 13.5, color: 'var(--text-3)' }}>
              No organisations registered yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentOrgs.map((org) => (
                <Link
                  key={org.id}
                  href="/super-admin/organisations"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    textDecoration: 'none',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }} className="truncate-1">{org.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)' }} className="truncate-1">{org.ownerEmail} · {org.memberCount} member{org.memberCount === 1 ? '' : 's'}</div>
                  </div>
                  <span className={`lp-status ${org.status === 'active' ? 'lp-status-available' : 'lp-status-partial'}`}>
                    {org.status}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)', margin: 0, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <Activity size={16} style={{ color: 'var(--accent)' }} />
              Platform Activity
            </h2>
            <Link href="/super-admin/audit-logs" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>
              View all →
            </Link>
          </div>
          {activity.length === 0 ? (
            <div style={{ padding: '44px 16px', textAlign: 'center', fontSize: 13.5, color: 'var(--text-3)' }}>
              No recent platform events.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activity.slice(0, 7).map((item) => (
                <div key={item.id} style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)', fontSize: 12.5 }}>
                  <div className="mono" style={{ fontWeight: 600, color: 'var(--text-1)' }}>{item.action}</div>
                  <div style={{ color: 'var(--text-3)', marginTop: 2 }}>
                    {item.actorEmail || item.actorRole} · {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
