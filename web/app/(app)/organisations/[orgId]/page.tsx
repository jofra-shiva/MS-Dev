'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  Copy,
  LayoutDashboard,
  Mail,
  Pencil,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import type {
  Organisation,
  OrganisationInvitation,
  OrganisationJoinRequest,
  OrganisationMember,
  OrganisationRole,
} from '@/types';

const INVITABLE_ROLES: Array<Exclude<OrganisationRole, 'owner'>> = ['admin', 'manager', 'member', 'viewer'];
type OrgTab = 'overview' | 'members' | 'invitations' | 'requests' | 'settings';

export default function OrganisationDetailPage({
  params,
}: {
  params: Promise<{ orgId: string }> | { orgId: string };
}) {
  const resolved = 'then' in params ? use(params) : params;
  const orgId = resolved.orgId;
  const { user, accountMeta, refreshAccountMeta, setActiveOrganisation } = useAuth();
  const showBackLink =
    Boolean(accountMeta?.isSuperAdmin) || (accountMeta?.organisations?.length ?? 0) > 1;

  const [tab, setTab] = useState<OrgTab>('overview');
  const [org, setOrg] = useState<Organisation | null>(null);
  const [myRole, setMyRole] = useState<string>('');
  const [members, setMembers] = useState<OrganisationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganisationInvitation[]>([]);
  const [requests, setRequests] = useState<OrganisationJoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Settings view/edit mode
  const [editingSettings, setEditingSettings] = useState(false);
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [website, setWebsite] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [allowJoinRequests, setAllowJoinRequests] = useState(true);
  const [saving, setSaving] = useState(false);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<OrganisationRole, 'owner'>>('member');
  const [inviting, setInviting] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);

  const canManage = myRole === 'owner' || myRole === 'admin' || myRole === 'platform_admin';
  const pendingJoinCount = requests.filter((r) => r.status === 'pending').length;
  const pendingInviteCount = invitations.filter((i) => i.status === 'pending').length;

  const hydrateSettingsForm = (o: Organisation) => {
    setName(o.name);
    setIndustry(o.industry);
    setLogoUrl(o.logoUrl || '');
    setWebsite(o.website || '');
    setContactInfo(o.contactInfo || '');
    setAllowJoinRequests(Boolean(o.allowJoinRequests));
  };

  const loadData = useCallback(async (showSpinner = false) => {
    if (!user) return;
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };

      const orgRes = await fetch(`/api/organisations/${orgId}`, { headers });
      const orgData = await orgRes.json();
      if (!orgRes.ok) {
        setError(orgData.error || 'Unable to load organisation');
        return;
      }

      const o = orgData.organisation as Organisation;
      setOrg(o);
      void setActiveOrganisation(o.id);
      setMyRole(orgData.role);
      hydrateSettingsForm(o);

      const memRes = await fetch(`/api/organisations/${orgId}/members`, { headers });
      if (memRes.ok) {
        const md = await memRes.json();
        setMembers(md.members || []);
      }

      if (orgData.role === 'owner' || orgData.role === 'admin' || orgData.role === 'platform_admin') {
        const [invRes, reqRes] = await Promise.all([
          fetch(`/api/organisations/${orgId}/invitations`, { headers }),
          fetch(`/api/organisations/${orgId}/join-requests`, { headers }),
        ]);
        if (invRes.ok) {
          const id = await invRes.json();
          setInvitations(id.invitations || []);
        }
        if (reqRes.ok) {
          const rd = await reqRes.json();
          setRequests(rd.requests || []);
        }
      }
    } catch {
      setError('Network error loading organisation');
    } finally {
      setLoading(false);
    }
  }, [user, orgId, setActiveOrganisation]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!active) return;
      await loadData(false);
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/organisations/${orgId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name, industry, logoUrl, website, contactInfo, allowJoinRequests }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Update failed');
        return;
      }
      setOrg(data.organisation);
      hydrateSettingsForm(data.organisation);
      setEditingSettings(false);
      await refreshAccountMeta();
      toast.success('Organisation settings saved');
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/organisations/${orgId}/invitations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not send invitation');
        return;
      }
      setInviteEmail('');
      setLastInviteLink(data.inviteLink || null);
      if (data.emailSent) {
        toast.success('Invitation email sent');
      } else {
        toast('Invitation created. Copy the invite link below (email provider not configured).');
      }
      void loadData(false);
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (memberUid: string, nextRole: Exclude<OrganisationRole, 'owner'>) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/organisations/${orgId}/members`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ uid: memberUid, role: nextRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Role update failed');
      return;
    }
    toast.success('Member role updated');
    void loadData(false);
  };

  const handleMemberStatus = async (member: OrganisationMember, action: 'suspend' | 'disable' | 'restore') => {
    if (!user) return;
    let reason = '';
    if (action !== 'restore') {
      const input = window.prompt(`Optional reason to ${action} ${member.email} (sent via email):`, '');
      if (input === null) return;
      reason = input.trim();
    }
    const token = await user.getIdToken();
    const res = await fetch(`/api/organisations/${orgId}/members`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ uid: member.uid, action, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Action failed');
      return;
    }
    toast.success(
      `Member ${action === 'suspend' ? 'suspended' : action === 'disable' ? 'disabled' : 'restored'}.${data.emailSent ? ' Email sent.' : ''}`
    );
    void loadData(false);
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!user) return;
    const reason = window.prompt('Optional reason for removing this member (previous activity is preserved):', '')?.trim() || '';
    const token = await user.getIdToken();
    const res = await fetch(
      `/api/organisations/${orgId}/members?uid=${encodeURIComponent(memberUid)}&reason=${encodeURIComponent(reason)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Could not remove member');
      return;
    }
    toast.success(`Member removed.${data.emailSent ? ' Email sent.' : ''}`);
    void loadData(false);
  };

  const handleReviewRequest = async (requestId: string, action: 'approve' | 'reject') => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/organisations/${orgId}/join-requests`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ requestId, action, role: 'member' }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || 'Action failed');
      return;
    }
    toast.success(action === 'approve' ? 'Request approved' : 'Request rejected');
    void loadData(false);
  };

  if (loading) {
    return <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-3)' }}>Loading organisation...</div>;
  }

  if (error || !org) {
    return (
      <div className="card" style={{ padding: 36, textAlign: 'center' }}>
        <p style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: 14 }}>{error || 'Organisation not found'}</p>
        <Link href="/organisations" className="btn btn-secondary btn-sm">Back to Organisations</Link>
      </div>
    );
  }

  const tabs: Array<{ key: OrgTab; label: string; Icon: typeof LayoutDashboard; badge?: number; adminOnly?: boolean }> = [
    { key: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { key: 'members', label: 'Members', Icon: Users, badge: members.length },
    { key: 'invitations', label: 'Invitations', Icon: Mail, badge: pendingInviteCount || undefined, adminOnly: true },
    { key: 'requests', label: 'Join Requests', Icon: UserPlus, badge: pendingJoinCount || undefined, adminOnly: true },
    { key: 'settings', label: 'Settings', Icon: Settings, adminOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || canManage);

  return (
    <div className="animate-fadeIn">
      {/* Persistent Top Horizontal Tab Bar (matches Project Workspace layout) */}
      <div
        className="project-tabs-container"
        style={{
          display: 'flex',
          gap: 2,
          borderBottom: '1px solid var(--border-subtle)',
          overflowX: 'auto',
          position: 'sticky',
          top: 60,
          zIndex: 20,
          background: 'var(--bg-primary)',
          paddingTop: 20,
          margin: '-28px -28px 24px -28px',
          paddingLeft: 28,
          paddingRight: 28,
        }}
      >
        {visibleTabs.map(({ key, label, Icon, badge }) => {
          const isActive = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                if (key !== 'settings') setEditingSettings(false);
              }}
              style={{
                padding: '9px 15px',
                border: 'none',
                borderRadius: '8px 8px 0 0',
                fontSize: 13,
                fontWeight: isActive ? 700 : 600,
                background: isActive ? 'var(--bg-elevated)' : 'transparent',
                color: isActive ? 'var(--text-1)' : 'var(--text-3)',
                borderBottom: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                cursor: 'pointer',
                transition: 'color 0.2s, background 0.2s, border-color 0.2s',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.color = 'var(--text-1)';
                  e.currentTarget.style.background = 'var(--bg-hover)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.color = 'var(--text-3)';
                  e.currentTarget.style.background = 'transparent';
                }
              }}
            >
              <Icon
                size={16}
                strokeWidth={1.8}
                style={{ color: isActive ? 'var(--accent)' : 'inherit', flexShrink: 0 }}
              />
              <span>{label}</span>
              {typeof badge === 'number' && badge > 0 && (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 99,
                    background: key === 'requests' ? 'rgba(245,158,11,0.18)' : 'var(--bg-card)',
                    color: key === 'requests' ? '#f59e0b' : 'var(--text-3)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Back Link (only when user has multiple orgs or is Super Admin) */}
      {showBackLink && (
        <div style={{ marginBottom: 16 }}>
          <Link href="/organisations" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-2)', textDecoration: 'none', fontSize: 13 }}>
            <ArrowLeft size={14} /> Back to Organisations
          </Link>
        </div>
      )}

      {/* ── OVERVIEW TAB ── */}
      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card" style={{ padding: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {org.logoUrl ? (
                <img src={org.logoUrl} alt={org.name} style={{ width: 54, height: 54, borderRadius: 12, objectFit: 'cover', border: '1px solid var(--border)' }} />
              ) : (
                <div style={{ width: 54, height: 54, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
                  <Building2 size={24} />
                </div>
              )}
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-1)', letterSpacing: '-0.02em' }}>{org.name}</h1>
                <div style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 3 }}>
                  {org.industry} · <span className="mono">{org.slug}</span>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {canManage && org.onboardingCompleted === false && (
                <Link href={`/onboarding?orgId=${encodeURIComponent(org.id)}`} className="btn btn-primary btn-sm">
                  Resume Setup Wizard
                </Link>
              )}
              <span className="lp-role-badge" style={{ textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <ShieldCheck size={12} /> {myRole}
              </span>
            </div>
          </div>

          <div className="stats-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
            <button type="button" onClick={() => setTab('members')} className="stat-card" style={{ padding: 18, textAlign: 'left', cursor: 'pointer', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 4 }}>Members</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--text-1)' }}>{members.length}</div>
            </button>
            <button
              type="button"
              onClick={() => canManage && setTab('invitations')}
              className="stat-card"
              style={{ padding: 18, textAlign: 'left', cursor: canManage ? 'pointer' : 'default', border: '1px solid var(--border)' }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 4 }}>Pending Invites</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent)' }}>{pendingInviteCount}</div>
            </button>
            <button
              type="button"
              onClick={() => canManage && setTab('requests')}
              className="stat-card"
              style={{ padding: 18, textAlign: 'left', cursor: canManage ? 'pointer' : 'default', border: '1px solid var(--border)' }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 4 }}>Join Requests</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: pendingJoinCount > 0 ? '#f59e0b' : 'var(--text-1)' }}>{pendingJoinCount}</div>
            </button>
            <div className="stat-card" style={{ padding: 18, textAlign: 'left', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 4 }}>Join Policy</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)', marginTop: 6 }}>
                {org.allowJoinRequests ? 'Open Requests' : 'Invite Only'}
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>Organisation Details</h2>
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    hydrateSettingsForm(org);
                    setEditingSettings(true);
                    setTab('settings');
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  <Pencil size={13} /> Edit Details
                </button>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {[
                { label: 'Organisation Name', value: org.name },
                { label: 'Industry / Type', value: org.industry || '—' },
                { label: 'Workspace Slug', value: org.slug },
                { label: 'Website', value: org.website || '—' },
                { label: 'Contact Information', value: org.contactInfo || '—' },
                { label: 'Access Policy', value: org.allowJoinRequests ? 'Users can request access (Admin approval required)' : 'Invite only' },
              ].map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 16,
                    padding: '12px 0',
                    borderBottom: '1px solid var(--border-subtle)',
                    fontSize: 13.5,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ color: 'var(--text-3)', fontWeight: 500 }}>{row.label}</span>
                  <span style={{ color: 'var(--text-1)', fontWeight: 600 }}>{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── MEMBERS TAB ── */}
      {tab === 'members' && (
        <section className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Members ({members.length})</h2>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 2 }}>
                Manage roles, account access, and team membership.
              </p>
            </div>
            {canManage && (
              <button type="button" onClick={() => setTab('invitations')} className="btn btn-primary btn-sm">
                <Mail size={14} /> Invite Member
              </button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {members.map((m) => (
              <div
                key={m.uid}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>{m.displayName || m.email}</span>
                    {m.status && m.status !== 'active' && (
                      <span className="lp-status lp-status-partial">{m.status}</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{m.email}</div>
                  {m.status !== 'active' && m.statusChangedBy?.name && (
                    <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 3 }}>
                      {m.status} by {m.statusChangedBy.name} ({m.statusChangedBy.role})
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {canManage && m.role !== 'owner' ? (
                    <>
                      <select
                        className="input"
                        style={{ height: 34, padding: '0 10px', fontSize: 12.5, width: 130 }}
                        value={m.role}
                        onChange={(e) => handleRoleChange(m.uid, e.target.value as Exclude<OrganisationRole, 'owner'>)}
                      >
                        {INVITABLE_ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                      {m.status === 'active' ? (
                        <>
                          <button type="button" className="btn btn-ghost btn-sm" style={{ color: '#f59e0b' }} onClick={() => handleMemberStatus(m, 'suspend')}>
                            Suspend
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => handleMemberStatus(m, 'disable')}>
                            Disable
                          </button>
                        </>
                      ) : (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleMemberStatus(m, 'restore')}>
                          Restore
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Remove ${m.displayName}`}
                        onClick={() => handleRemoveMember(m.uid)}
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  ) : (
                    <span className="lp-role-badge" style={{ textTransform: 'uppercase' }}>{m.role}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── INVITATIONS TAB ── */}
      {tab === 'invitations' && canManage && (
        <section className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Mail size={18} style={{ color: 'var(--accent)' }} /> Invite Team Members
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 2 }}>
              Send role-based email invitations to add employees to {org.name}.
            </p>
          </div>
          <form onSubmit={handleInvite} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="email"
              className="input"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@company.com"
              required
              style={{ flex: '1 1 220px' }}
            />
            <select
              className="input"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<OrganisationRole, 'owner'>)}
              style={{ width: 150 }}
            >
              {INVITABLE_ROLES.filter((r) => r !== 'admin' || myRole === 'owner' || myRole === 'platform_admin').map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <button type="submit" disabled={inviting} className="btn btn-primary">
              {inviting ? 'Sending...' : 'Send Invite'}
            </button>
          </form>

          {lastInviteLink && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                flexWrap: 'wrap',
              }}
            >
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-2)', wordBreak: 'break-all', flex: 1 }}>
                {lastInviteLink}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(lastInviteLink);
                  toast.success('Invite link copied');
                }}
              >
                <Copy size={14} /> Copy Link
              </button>
            </div>
          )}

          {invitations.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--text-3)' }}>No invitations sent yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {invitations.map((inv) => (
                <div key={inv.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 13, padding: '10px 14px', borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                  <div>
                    <strong>{inv.email}</strong> <span style={{ color: 'var(--text-3)' }}>· {inv.role}</span>
                  </div>
                  <span className="lp-role-badge" style={{ textTransform: 'uppercase' }}>{inv.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── JOIN REQUESTS TAB ── */}
      {tab === 'requests' && canManage && (
        <section className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Join Requests ({pendingJoinCount} pending)</h2>
            <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 2 }}>
              Approve or decline users requesting to join {org.name}.
            </p>
          </div>
          {requests.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--text-3)' }}>No join requests yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {requests.map((r) => (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px', borderRadius: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      {r.displayName} <span style={{ fontWeight: 400, color: 'var(--text-3)', fontSize: 12.5 }}>({r.email})</span>
                    </div>
                    {r.message && <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 2 }}>{r.message}</div>}
                  </div>
                  {r.status === 'pending' ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={() => handleReviewRequest(r.id, 'approve')} className="btn btn-primary btn-sm">
                        <UserCheck size={14} /> Approve
                      </button>
                      <button type="button" onClick={() => handleReviewRequest(r.id, 'reject')} className="btn btn-secondary btn-sm">
                        <UserX size={14} /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="lp-role-badge" style={{ textTransform: 'uppercase' }}>{r.status}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── SETTINGS TAB (Read-Only by Default, Edit on Demand) ── */}
      {tab === 'settings' && canManage && (
        <section className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Organisation Settings</h2>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 2 }}>
                {editingSettings ? 'Update your organisation profile and click Save Changes.' : 'View your organisation configuration. Click Edit Settings to make changes.'}
              </p>
            </div>
            {!editingSettings ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  hydrateSettingsForm(org);
                  setEditingSettings(true);
                }}
              >
                <Pencil size={14} /> Edit Settings
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  hydrateSettingsForm(org);
                  setEditingSettings(false);
                }}
              >
                <X size={14} /> Cancel
              </button>
            )}
          </div>

          {!editingSettings ? (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {[
                { label: 'Name', value: org.name },
                { label: 'Industry', value: org.industry || '—' },
                { label: 'Workspace Slug', value: org.slug },
                { label: 'Logo URL', value: org.logoUrl || 'Not set' },
                { label: 'Website', value: org.website || 'Not set' },
                { label: 'Contact Information', value: org.contactInfo || 'Not set' },
                {
                  label: 'Join Requests',
                  value: org.allowJoinRequests
                    ? 'Allowed (Admin approval required)'
                    : 'Disabled (Invite only)',
                },
              ].map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 16,
                    padding: '13px 0',
                    borderBottom: '1px solid var(--border-subtle)',
                    fontSize: 13.5,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ color: 'var(--text-3)', fontWeight: 500 }}>{row.label}</span>
                  <span style={{ color: 'var(--text-1)', fontWeight: 600, wordBreak: 'break-word' }}>{row.value}</span>
                </div>
              ))}
            </div>
          ) : (
            <form onSubmit={handleSaveOrg} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="lp-grid-2">
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6, fontSize: 12, color: 'var(--text-2)' }}>Name</label>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6, fontSize: 12, color: 'var(--text-2)' }}>Industry</label>
                  <input className="input" value={industry} onChange={(e) => setIndustry(e.target.value)} required />
                </div>
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6, fontSize: 12, color: 'var(--text-2)' }}>Logo URL</label>
                  <input className="input" type="url" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." />
                </div>
                <div>
                  <label className="label" style={{ display: 'block', marginBottom: 6, fontSize: 12, color: 'var(--text-2)' }}>Website</label>
                  <input className="input" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." />
                </div>
              </div>
              <div>
                <label className="label" style={{ display: 'block', marginBottom: 6, fontSize: 12, color: 'var(--text-2)' }}>Contact Information</label>
                <input className="input" value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} placeholder="Email, phone, or address" />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-2)', cursor: 'pointer' }}>
                <input type="checkbox" checked={allowJoinRequests} onChange={(e) => setAllowJoinRequests(e.target.checked)} />
                Allow users to search for and request access to this organisation (Admin approval required)
              </label>
              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <button type="submit" disabled={saving} className="btn btn-primary">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    hydrateSettingsForm(org);
                    setEditingSettings(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
