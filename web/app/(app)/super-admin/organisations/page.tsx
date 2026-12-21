'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building2, ExternalLink, RotateCcw, Ban, Search, Plus, CheckCircle2, XCircle, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import type { OrganisationRegistrationRequest } from '@/types';

interface OrgRow {
  id: string;
  name: string;
  slug: string;
  industry: string;
  ownerEmail: string;
  memberCount: number;
  status: 'active' | 'suspended';
  onboardingCompleted: boolean;
  createdAt: string | null;
}

function SuperAdminOrgsContent() {
  const { user, setActiveOrganisation } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<'organisations' | 'requests'>(() =>
    searchParams.get('tab') === 'requests' ? 'requests' : 'organisations'
  );
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [requests, setRequests] = useState<OrganisationRegistrationRequest[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async (q = '', showSpinner = false) => {
    if (!user) return;
    if (showSpinner) setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/super-admin/organisations?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setOrgs(data.organisations || []);
        setRequests(data.requests || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (active) await loadData('', false);
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadData]);

  const pendingCount = requests.filter((r) => r.status === 'pending_approval').length;

  const performOrgAction = async (org: OrgRow, action: 'suspend' | 'restore' | 'enter_workspace') => {
    if (!user) return;
    if (action === 'suspend' && !window.confirm(`Suspend "${org.name}"?`)) return;
    setBusyId(org.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/super-admin/organisations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orgId: org.id, action }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Action failed');
      if (action === 'enter_workspace') {
        await setActiveOrganisation(org.id);
        router.push(data.redirectUrl || `/organisations/${org.id}`);
        return;
      }
      toast.success(action === 'suspend' ? 'Organisation suspended' : 'Organisation restored');
      void loadData(query, false);
    } finally {
      setBusyId(null);
    }
  };

  const performRequestAction = async (reqRow: OrganisationRegistrationRequest, action: 'approve_request' | 'reject_request') => {
    if (!user) return;
    let reason = '';
    if (action === 'reject_request') {
      const input = window.prompt(`Optional reason for rejecting "${reqRow.name}":`, '');
      if (input === null) return;
      reason = input.trim();
    } else if (!window.confirm(`Approve "${reqRow.name}" for ${reqRow.ownerEmail}?`)) {
      return;
    }

    setBusyId(reqRow.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/super-admin/organisations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ requestId: reqRow.id, action, reason }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Action failed');
      toast.success(
        action === 'approve_request'
          ? `"${reqRow.name}" approved and created!`
          : `Request for "${reqRow.name}" rejected.`
      );
      void loadData(query, false);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Building2 size={22} style={{ color: 'var(--accent)' }} /> Organisations
        </h1>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadData(query, true);
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search org name, owner..." style={{ width: 230 }} />
            <button type="submit" className="btn btn-secondary btn-sm"><Search size={14} /> Search</button>
          </form>
          <Link href="/onboarding?mode=create" className="btn btn-primary btn-sm">
            <Plus size={14} /> Create Organisation
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border-subtle)', paddingBottom: 10 }}>
        <button
          type="button"
          className={tab === 'organisations' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          onClick={() => setTab('organisations')}
          style={{ borderRadius: 99 }}
        >
          <Building2 size={13} /> Active &amp; All ({orgs.length})
        </button>
        <button
          type="button"
          className={tab === 'requests' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          onClick={() => setTab('requests')}
          style={{ borderRadius: 99 }}
        >
          <Clock size={13} /> Approval Requests
          {pendingCount > 0 && (
            <span
              style={{
                marginLeft: 4,
                padding: '1px 7px',
                borderRadius: 99,
                fontSize: 11,
                fontWeight: 800,
                background: tab === 'requests' ? 'rgba(0,0,0,0.22)' : '#f59e0b',
                color: tab === 'requests' ? '#04120c' : '#111827',
              }}
            >
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)' }}>Loading...</div>
      ) : tab === 'requests' ? (
        requests.length === 0 ? (
          <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 14 }}>
            No organisation approval requests yet.
          </div>
        ) : (
          <div className="card data-table-wrap" style={{ padding: 0, overflow: 'auto' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-3)', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px' }}>Organisation</th>
                  <th style={{ padding: '12px 16px' }}>Owner</th>
                  <th style={{ padding: '12px 16px' }}>Details</th>
                  <th style={{ padding: '12px 16px' }}>Status</th>
                  <th style={{ padding: '12px 16px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-1)' }}>{r.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{r.organisationType} · Team {r.teamSize}</div>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-1)' }}>{r.ownerName}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-2)' }}>
                        {r.ownerEmail}{' '}
                        {r.emailVerified && (
                          <span style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 700 }}>✓ Verified</span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-2)' }}>
                      {r.phone && <div>{r.phone}</div>}
                      {r.website && <div>{r.website}</div>}
                      {r.description && <div style={{ maxWidth: 240, color: 'var(--text-3)' }}>{r.description}</div>}
                      {!r.phone && !r.website && !r.description && '—'}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span
                        className={`lp-status ${
                          r.status === 'approved'
                            ? 'lp-status-available'
                            : r.status === 'rejected'
                              ? 'lp-status-partial'
                              : 'lp-status-upcoming'
                        }`}
                      >
                        {r.status === 'pending_approval' ? 'pending' : r.status}
                      </span>
                      {r.rejectionReason && (
                        <div style={{ fontSize: 11, color: 'var(--danger)', marginTop: 4 }}>{r.rejectionReason}</div>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {r.status === 'pending_approval' ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            className="btn btn-primary btn-sm"
                            onClick={() => performRequestAction(r, 'approve_request')}
                          >
                            <CheckCircle2 size={13} /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--danger)' }}
                            onClick={() => performRequestAction(r, 'reject_request')}
                          >
                            <XCircle size={13} /> Reject
                          </button>
                        </div>
                      ) : r.approvedOrgId ? (
                        <Link href={`/organisations/${r.approvedOrgId}`} className="btn btn-secondary btn-sm">
                          <ExternalLink size={13} /> Open Org
                        </Link>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Reviewed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="card data-table-wrap" style={{ padding: 0, overflow: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-3)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px' }}>Organisation</th>
                <th style={{ padding: '12px 16px' }}>Owner</th>
                <th style={{ padding: '12px 16px' }}>Members</th>
                <th style={{ padding: '12px 16px' }}>Status</th>
                <th style={{ padding: '12px 16px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((org) => (
                <tr key={org.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-1)' }}>{org.name}</div>
                    <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{org.slug}</div>
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-2)' }}>{org.ownerEmail}</td>
                  <td style={{ padding: '12px 16px' }}>{org.memberCount}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span className={`lp-status ${org.status === 'active' ? 'lp-status-available' : 'lp-status-partial'}`}>
                      {org.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" disabled={busyId === org.id} className="btn btn-secondary btn-sm" onClick={() => performOrgAction(org, 'enter_workspace')}>
                        <ExternalLink size={13} /> Enter
                      </button>
                      {org.status === 'active' ? (
                        <button type="button" disabled={busyId === org.id} className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => performOrgAction(org, 'suspend')}>
                          <Ban size={13} /> Suspend
                        </button>
                      ) : (
                        <button type="button" disabled={busyId === org.id} className="btn btn-primary btn-sm" onClick={() => performOrgAction(org, 'restore')}>
                          <RotateCcw size={13} /> Restore
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function SuperAdminOrgsPage() {
  return (
    <Suspense fallback={<div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)' }}>Loading...</div>}>
      <SuperAdminOrgsContent />
    </Suspense>
  );
}
