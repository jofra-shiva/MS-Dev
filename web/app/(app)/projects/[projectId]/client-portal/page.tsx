'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api/client';
import type {
  AuditLogEntry,
  ClientAccessTokenMeta,
  ClientRecord,
  Milestone,
  MilestoneStatus,
  ProgressUpdate,
  ProjectClientPortalConfig,
  ProjectDeliverable,
} from '@/types';
import { Check, Copy, KeyRound, Plus, Shield, Trash2 } from 'lucide-react';

type SubTab = 'settings' | 'milestones' | 'updates' | 'deliverables' | 'tokens' | 'audit';

export default function ProjectClientPortalPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [tab, setTab] = useState<SubTab>('milestones');
  const [role, setRole] = useState<string>('');
  const [clientId, setClientId] = useState<string | null>(null);
  const [portal, setPortal] = useState<ProjectClientPortalConfig | null>(null);
  const [allClients, setAllClients] = useState<ClientRecord[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [updates, setUpdates] = useState<ProgressUpdate[]>([]);
  const [deliverables, setDeliverables] = useState<ProjectDeliverable[]>([]);
  const [tokens, setTokens] = useState<ClientAccessTokenMeta[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = role === 'platform_admin' || role === 'admin';

  // Milestone creation form (Admin)
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mStart, setMStart] = useState('');
  const [mEnd, setMEnd] = useState('');
  const [mWeight, setMWeight] = useState('1');
  const [mProgress, setMProgress] = useState('0');
  const [mStatus, setMStatus] = useState<MilestoneStatus>('not_started');

  // Progress update submission form (PM / Dev / Admin)
  const [uMilestoneId, setUMilestoneId] = useState('');
  const [uSummary, setUSummary] = useState('');
  const [uClientDraft, setUClientDraft] = useState('');
  const [editingSummary, setEditingSummary] = useState<Record<string, string>>({});

  // Deliverable submission form
  const [dTitle, setDTitle] = useState('');
  const [dDesc, setDDesc] = useState('');
  const [dUrl, setDUrl] = useState('');
  const [dType, setDType] = useState('document');
  const [dMilestoneId, setDMilestoneId] = useState('');

  // Token generation form (Admin)
  const [tLabel, setTLabel] = useState('');
  const [tDays, setTDays] = useState('30');
  const [newlyGeneratedLink, setNewlyGeneratedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settingsRes, msRes, updRes, delRes] = await Promise.all([
        apiFetch<{ role: string; clientId: string | null; clientPortal: ProjectClientPortalConfig }>(
          `/api/projects/${projectId}/client-settings`
        ),
        apiFetch<{ milestones: Milestone[] }>(`/api/projects/${projectId}/milestones`),
        apiFetch<{ updates: ProgressUpdate[] }>(`/api/projects/${projectId}/progress-updates`),
        apiFetch<{ deliverables: ProjectDeliverable[] }>(`/api/projects/${projectId}/deliverables`),
      ]);
      setRole(settingsRes.role);
      setClientId(settingsRes.clientId);
      setPortal(settingsRes.clientPortal);
      setMilestones(msRes.milestones || []);
      setUpdates(updRes.updates || []);
      setDeliverables(delRes.deliverables || []);

      if (settingsRes.role === 'platform_admin' || settingsRes.role === 'admin') {
        const [tokRes, logRes] = await Promise.all([
          apiFetch<{ tokens: ClientAccessTokenMeta[] }>(`/api/projects/${projectId}/tokens`),
          apiFetch<{ logs: AuditLogEntry[] }>(`/api/projects/${projectId}/audit-logs`),
        ]);
        setTokens(tokRes.tokens || []);
        setLogs(logRes.logs || []);
        apiFetch<{ clients: ClientRecord[] }>('/api/clients')
          .then((r) => setAllClients(r.clients || []))
          .catch(() => {});
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load client portal data');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal) return;
    try {
      await apiFetch(`/api/projects/${projectId}/client-settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          clientId: clientId || null,
          enabled: portal.enabled,
          clientVisibleName: portal.clientVisibleName,
          clientVisibleDescription: portal.clientVisibleDescription,
          expectedDeliveryDate: portal.expectedDeliveryDate || null,
          completionStatus: portal.completionStatus,
          visibility: portal.visibility,
        }),
      });
      toast.success('Client portal settings saved');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/projects/${projectId}/milestones`, {
        method: 'POST',
        body: JSON.stringify({
          title: mTitle,
          clientDescription: mDesc,
          plannedStartDate: mStart || null,
          expectedCompletionDate: mEnd || null,
          weight: Number(mWeight) || 1,
          completionPercentage: Number(mProgress) || 0,
          status: mStatus,
          approvalStatus: 'approved',
          clientVisible: true,
        }),
      });
      toast.success('Milestone created & progress recalculated');
      setMTitle(''); setMDesc(''); setMStart(''); setMEnd(''); setMWeight('1'); setMProgress('0');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create milestone');
    }
  };

  const handleUpdateMilestone = async (id: string, body: Record<string, unknown>, msg: string) => {
    try {
      await apiFetch(`/api/projects/${projectId}/milestones/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      toast.success(msg);
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleDeleteMilestone = async (id: string) => {
    try {
      await apiFetch(`/api/projects/${projectId}/milestones/${id}`, { method: 'DELETE' });
      toast.success('Milestone deleted');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSubmitUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/projects/${projectId}/progress-updates`, {
        method: 'POST',
        body: JSON.stringify({
          milestoneId: uMilestoneId || null,
          completedWorkSummary: uSummary,
          clientSummary: uClientDraft || undefined,
        }),
      });
      toast.success('Progress update submitted for Admin review');
      setUSummary(''); setUClientDraft(''); setUMilestoneId('');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit update');
    }
  };

  const handleReviewUpdate = async (updateId: string, action: 'approve' | 'reject' | 'publish' | 'edit') => {
    const edited = editingSummary[updateId];
    const rejectionReason = action === 'reject' ? 'Needs revision before publishing to client' : undefined;
    try {
      await apiFetch(`/api/projects/${projectId}/progress-updates/${updateId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          clientSummary: edited && edited.trim() ? edited.trim() : undefined,
          rejectionReason,
        }),
      });
      toast.success(`Update ${action === 'edit' ? 'saved' : `${action}d`}`);
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Review failed');
    }
  };

  const handleCreateDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/projects/${projectId}/deliverables`, {
        method: 'POST',
        body: JSON.stringify({
          title: dTitle,
          description: dDesc,
          url: dUrl,
          fileType: dType,
          milestoneId: dMilestoneId || null,
        }),
      });
      toast.success('Deliverable submitted for Admin approval');
      setDTitle(''); setDDesc(''); setDUrl(''); setDMilestoneId('');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit deliverable');
    }
  };

  const handleReviewDeliverable = async (id: string, body: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/projects/${projectId}/deliverables/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      toast.success('Deliverable updated');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update deliverable');
    }
  };

  const handleGenerateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ token: string; portalPath: string }>(
        `/api/projects/${projectId}/tokens`,
        {
          method: 'POST',
          body: JSON.stringify({ label: tLabel, expiresInDays: Number(tDays) || 30 }),
        }
      );
      const fullUrl = `${window.location.origin}${res.portalPath}`;
      setNewlyGeneratedLink(fullUrl);
      setTLabel('');
      toast.success('Access link generated — copy it now, it is only shown once');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate access link');
    }
  };

  const handleRevokeToken = async (tokenId: string) => {
    try {
      await apiFetch(`/api/projects/${projectId}/tokens/${tokenId}`, { method: 'DELETE' });
      toast.success('Access link revoked');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to revoke link');
    }
  };

  if (loading) {
    return <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-2)' }}>Loading client portal...</div>;
  }

  if (error || !portal) {
    return (
      <div className="card" style={{ padding: 28, color: 'var(--danger)' }}>
        <strong>Client Portal unavailable</strong>
        <p style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>{error}</p>
      </div>
    );
  }

  const tabs: Array<{ key: SubTab; label: string; adminOnly?: boolean }> = [
    { key: 'milestones', label: `Milestones (${milestones.length})` },
    { key: 'updates', label: `Progress Updates (${updates.length})` },
    { key: 'deliverables', label: `Deliverables (${deliverables.length})` },
    { key: 'tokens', label: 'Access Links', adminOnly: true },
    { key: 'settings', label: 'Portal Settings', adminOnly: true },
    { key: 'audit', label: 'Audit Log', adminOnly: true },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Summary Header */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <Shield size={18} style={{ color: 'var(--accent)' }} />
            <h1 style={{ fontSize: 18, fontWeight: 800 }}>Client Portal Management</h1>
            <span className={`badge ${portal.enabled ? 'badge-completed' : 'badge-pending'}`}>
              {portal.enabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
            Only Admin-approved milestones, published updates, and visible deliverables appear to clients.
          </p>
        </div>
        <div style={{ minWidth: 180 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
            <span style={{ color: 'var(--text-3)' }}>Weighted Progress</span>
            <strong style={{ color: 'var(--accent)' }}>{portal.overallProgress}%</strong>
          </div>
          <div className="progress-bar" style={{ height: 6 }}>
            <div className="progress-fill" style={{ width: `${portal.overallProgress}%` }} />
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {tabs
          .filter((t) => !t.adminOnly || isAdmin)
          .map((t) => (
            <button
              key={t.key}
              className={`btn btn-sm ${tab === t.key ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
      </div>

      {/* MILESTONES */}
      {tab === 'milestones' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isAdmin && (
            <form onSubmit={handleCreateMilestone} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <input className="input" placeholder="Milestone title" value={mTitle} onChange={(e) => setMTitle(e.target.value)} required />
              <input className="input" placeholder="Client-visible description" value={mDesc} onChange={(e) => setMDesc(e.target.value)} />
              <input className="input" type="date" value={mStart} onChange={(e) => setMStart(e.target.value)} title="Planned start date" />
              <input className="input" type="date" value={mEnd} onChange={(e) => setMEnd(e.target.value)} title="Expected completion date" />
              <input className="input" type="number" min="0.1" step="0.1" placeholder="Weight" value={mWeight} onChange={(e) => setMWeight(e.target.value)} />
              <input className="input" type="number" min="0" max="100" placeholder="%" value={mProgress} onChange={(e) => setMProgress(e.target.value)} />
              <select className="input" value={mStatus} onChange={(e) => setMStatus(e.target.value as MilestoneStatus)}>
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="under_review">Under Review</option>
                <option value="completed">Completed</option>
                <option value="delayed">Delayed</option>
              </select>
              <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Milestone</button>
            </form>
          )}

          <div className="card" style={{ overflowX: 'auto', padding: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th>Weight</th>
                  <th>Approval</th>
                  <th>Client Visible</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {milestones.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{m.title}</div>
                      {m.clientDescription && <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{m.clientDescription}</div>}
                    </td>
                    <td><span className={`badge badge-${m.status === 'completed' ? 'completed' : m.status === 'delayed' ? 'urgent' : 'in_progress'}`}>{m.status.replace('_', ' ')}</span></td>
                    <td style={{ fontWeight: 700 }}>{m.completionPercentage}%</td>
                    <td>{m.weight}</td>
                    <td><span className={`badge ${m.approvalStatus === 'approved' ? 'badge-completed' : m.approvalStatus === 'rejected' ? 'badge-urgent' : 'badge-pending'}`}>{m.approvalStatus}</span></td>
                    <td>{m.clientVisible ? 'Yes' : 'Hidden'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {isAdmin ? (
                          <>
                            <button className="btn btn-secondary btn-sm" onClick={() => handleUpdateMilestone(m.id, { approvalStatus: 'approved', clientVisible: true }, 'Milestone approved')}>Approve</button>
                            <button className="btn btn-secondary btn-sm" onClick={() => handleUpdateMilestone(m.id, { status: 'completed', completionPercentage: 100 }, 'Milestone completed')}>Complete</button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleDeleteMilestone(m.id)}><Trash2 size={13} /></button>
                          </>
                        ) : (
                          <button className="btn btn-secondary btn-sm" onClick={() => handleUpdateMilestone(m.id, { status: 'under_review' }, 'Review requested')}>
                            Request Review
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {milestones.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-3)', padding: 24 }}>No milestones created yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PROGRESS UPDATES */}
      {tab === 'updates' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleSubmitUpdate} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700 }}>Submit Progress Update (Requires Admin Approval)</h3>
            <select className="input" value={uMilestoneId} onChange={(e) => setUMilestoneId(e.target.value)}>
              <option value="">General Project Update</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
            <textarea className="input" rows={3} placeholder="Internal completed work summary" value={uSummary} onChange={(e) => setUSummary(e.target.value)} required />
            <textarea className="input" rows={2} placeholder="Proposed client-facing summary (optional — Admin can edit before publishing)" value={uClientDraft} onChange={(e) => setUClientDraft(e.target.value)} />
            <div><button type="submit" className="btn btn-primary">Submit for Review</button></div>
          </form>

          {updates.map((u) => (
            <div key={u.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`badge ${u.status === 'published' ? 'badge-completed' : u.status === 'rejected' ? 'badge-urgent' : 'badge-testing'}`}>{u.status}</span>
                  <strong style={{ fontSize: 13 }}>{u.submittedByName}</strong>
                  {u.milestoneTitle && <span style={{ fontSize: 12, color: 'var(--text-3)' }}>· {u.milestoneTitle}</span>}
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{u.submittedAt ? new Date(u.submittedAt).toLocaleString() : ''}</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-2)' }}><strong>Internal:</strong> {u.completedWorkSummary}</div>
              {isAdmin ? (
                <>
                  <textarea
                    className="input"
                    rows={2}
                    value={editingSummary[u.id] ?? u.clientSummary}
                    onChange={(e) => setEditingSummary((prev) => ({ ...prev, [u.id]: e.target.value }))}
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleReviewUpdate(u.id, 'edit')}>Save Summary</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleReviewUpdate(u.id, 'approve')}>Approve</button>
                    <button className="btn btn-primary btn-sm" onClick={() => handleReviewUpdate(u.id, 'publish')}>Publish to Client</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleReviewUpdate(u.id, 'reject')}>Reject</button>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--text-1)' }}><strong>Client Summary:</strong> {u.clientSummary}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* DELIVERABLES */}
      {tab === 'deliverables' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleCreateDeliverable} className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <input className="input" placeholder="Deliverable title" value={dTitle} onChange={(e) => setDTitle(e.target.value)} required />
            <input className="input" type="url" placeholder="https://..." value={dUrl} onChange={(e) => setDUrl(e.target.value)} required />
            <input className="input" placeholder="Short description" value={dDesc} onChange={(e) => setDDesc(e.target.value)} />
            <select className="input" value={dType} onChange={(e) => setDType(e.target.value)}>
              <option value="document">Document</option>
              <option value="design">Design</option>
              <option value="build">Build / Preview</option>
              <option value="link">Link</option>
            </select>
            <select className="input" value={dMilestoneId} onChange={(e) => setDMilestoneId(e.target.value)}>
              <option value="">No milestone</option>
              {milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
            <button type="submit" className="btn btn-primary"><Plus size={15} /> Submit</button>
          </form>

          <div className="card" style={{ overflowX: 'auto', padding: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Client Visible</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {deliverables.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <a href={d.url} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>{d.title}</a>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{d.description}</div>
                    </td>
                    <td>{d.fileType}</td>
                    <td><span className={`badge ${d.approvalStatus === 'approved' ? 'badge-completed' : d.approvalStatus === 'rejected' ? 'badge-urgent' : 'badge-pending'}`}>{d.approvalStatus}</span></td>
                    <td>{d.clientVisible ? 'Yes' : 'Hidden'}</td>
                    {isAdmin && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-primary btn-sm" onClick={() => handleReviewDeliverable(d.id, { approvalStatus: 'approved', clientVisible: true })}>Approve & Show</button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleReviewDeliverable(d.id, { approvalStatus: 'rejected', clientVisible: false })}>Reject</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {deliverables.length === 0 && (
                  <tr><td colSpan={isAdmin ? 5 : 4} style={{ textAlign: 'center', color: 'var(--text-3)', padding: 24 }}>No deliverables yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ACCESS TOKENS */}
      {tab === 'tokens' && isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleGenerateToken} className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Link label (e.g. Executive Review Link)" value={tLabel} onChange={(e) => setTLabel(e.target.value)} required />
            <input className="input" type="number" min={1} max={365} style={{ width: 120 }} value={tDays} onChange={(e) => setTDays(e.target.value)} title="Expires in days" />
            <button type="submit" className="btn btn-primary"><KeyRound size={15} /> Generate Link</button>
          </form>

          {newlyGeneratedLink && (
            <div className="card" style={{ borderColor: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>Copy this link now (stored hashed — will not be shown again)</div>
                <code className="mono" style={{ fontSize: 12, wordBreak: 'break-all' }}>{newlyGeneratedLink}</code>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(newlyGeneratedLink);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}

          <div className="card" style={{ overflowX: 'auto', padding: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Token Prefix</th>
                  <th>Expires</th>
                  <th>Uses</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((tok) => (
                  <tr key={tok.id}>
                    <td style={{ fontWeight: 600 }}>{tok.label}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{tok.tokenPrefix}</td>
                    <td style={{ fontSize: 12 }}>{tok.expiresAt ? new Date(tok.expiresAt).toLocaleDateString() : '—'}</td>
                    <td>{tok.useCount}</td>
                    <td>
                      <span className={`badge ${tok.isRevoked ? 'badge-urgent' : tok.isExpired ? 'badge-pending' : 'badge-completed'}`}>
                        {tok.isRevoked ? 'Revoked' : tok.isExpired ? 'Expired' : 'Active'}
                      </span>
                    </td>
                    <td>
                      {!tok.isRevoked && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleRevokeToken(tok.id)}>Revoke</button>
                      )}
                    </td>
                  </tr>
                ))}
                {tokens.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-3)', padding: 24 }}>No access links generated yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && isAdmin && (
        <form onSubmit={handleSaveSettings} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 680 }}>
          <div className="input-group">
            <label className="input-label">Linked Client</label>
            <select className="input" value={clientId || ''} onChange={(e) => setClientId(e.target.value || null)}>
              <option value="">No client linked</option>
              {allClients.map((c) => <option key={c.id} value={c.id}>{c.company} — {c.name}</option>)}
            </select>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600 }}>
            <input type="checkbox" checked={portal.enabled} onChange={(e) => setPortal({ ...portal, enabled: e.target.checked })} />
            Enable read-only Client Portal
          </label>
          <div className="input-group">
            <label className="input-label">Client-Visible Project Name</label>
            <input className="input" value={portal.clientVisibleName} onChange={(e) => setPortal({ ...portal, clientVisibleName: e.target.value })} required />
          </div>
          <div className="input-group">
            <label className="input-label">Client-Approved Description</label>
            <textarea className="input" rows={3} value={portal.clientVisibleDescription} onChange={(e) => setPortal({ ...portal, clientVisibleDescription: e.target.value })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="input-group">
              <label className="input-label">Project Status</label>
              <select className="input" value={portal.completionStatus} onChange={(e) => setPortal({ ...portal, completionStatus: e.target.value as MilestoneStatus })}>
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="under_review">Under Review</option>
                <option value="completed">Completed</option>
                <option value="delayed">Delayed</option>
              </select>
            </div>
            <div className="input-group">
              <label className="input-label">Expected Delivery Date</label>
              <input className="input" type="date" value={portal.expectedDeliveryDate ? portal.expectedDeliveryDate.slice(0, 10) : ''} onChange={(e) => setPortal({ ...portal, expectedDeliveryDate: e.target.value || null })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {([
              ['showMilestones', 'Show Approved Milestones'],
              ['showTimeline', 'Show Progress Timeline'],
              ['showDeliverables', 'Show Approved Deliverables'],
              ['showDeliveryDate', 'Show Delivery Date'],
              ['showPayments', 'Show Payment Summary to Client'],
            ] as const).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={Boolean(portal.visibility[key])}
                  onChange={(e) => setPortal({ ...portal, visibility: { ...portal.visibility, [key]: e.target.checked } })}
                />
                {label}
              </label>
            ))}
          </div>
          <div><button type="submit" className="btn btn-primary">Save Settings</button></div>
        </form>
      )}

      {/* AUDIT LOG */}
      {tab === 'audit' && isAdmin && (
        <div className="card" style={{ overflowX: 'auto', padding: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Role</th>
                <th>Entity</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</td>
                  <td className="mono" style={{ fontSize: 12 }}>{log.action}</td>
                  <td style={{ fontSize: 12.5 }}>{log.actorEmail || log.actorUid}</td>
                  <td><span className="badge badge-pending">{log.actorRole}</span></td>
                  <td className="mono" style={{ fontSize: 11.5 }}>{log.entityType}:{log.entityId.slice(0, 8)}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-3)', padding: 24 }}>No audit entries yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
