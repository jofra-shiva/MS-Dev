'use client';

import { useCallback, useEffect, useState } from 'react';
import { Mail, Search, Send, AlertTriangle, Inbox, X, RefreshCw } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';

interface EmailRow {
  id: string;
  source: 'email_logs' | 'task_email_logs';
  direction: 'sent' | 'received';
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  provider: string;
  deliveryStatus: string;
  messageId: string | null;
  errorMessage: string | null;
  createdAt: string | null;
}

interface EmailStats {
  totalSent: number;
  totalFailed: number;
  totalSkipped: number;
  taskLogsCount: number;
  receivedCount: number;
}

type MailTab = 'all' | 'sent' | 'failed' | 'task_logs' | 'received';

export default function SuperAdminEmailsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<MailTab>('all');
  const [query, setQuery] = useState('');
  const [stats, setStats] = useState<EmailStats>({
    totalSent: 0,
    totalFailed: 0,
    totalSkipped: 0,
    taskLogsCount: 0,
    receivedCount: 0,
  });
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [taskLogs, setTaskLogs] = useState<EmailRow[]>([]);
  const [selected, setSelected] = useState<EmailRow | null>(null);
  const [viewMode, setViewMode] = useState<'html' | 'text'>('html');
  const [loading, setLoading] = useState(true);

  const loadEmails = useCallback(async (q = '', showSpinner = false) => {
    if (!user) return;
    if (showSpinner) setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/super-admin/emails?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setStats(data.stats);
        setEmails(data.emails || []);
        setTaskLogs(data.taskLogs || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (active) await loadEmails('', false);
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadEmails]);

  const rows = (() => {
    if (tab === 'task_logs') return taskLogs;
    if (tab === 'received') return emails.filter((e) => e.direction === 'received');
    if (tab === 'sent') return emails.filter((e) => e.direction === 'sent' && e.deliveryStatus === 'sent');
    if (tab === 'failed') return emails.filter((e) => e.direction === 'sent' && (e.deliveryStatus === 'failed' || e.deliveryStatus === 'skipped'));
    return emails.filter((e) => e.direction === 'sent');
  })();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Mail size={22} style={{ color: 'var(--accent)' }} /> Emails
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 3 }}>
            Inspect every outgoing MSDev email, delivery status, and full message preview right here.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadEmails(query, true);
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search recipient or subject..." style={{ width: 240 }} />
            <button type="submit" className="btn btn-secondary btn-sm"><Search size={14} /> Search</button>
          </form>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => loadEmails(query, true)} title="Refresh">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* KPI Chips */}
      <div className="stats-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
        <div className="stat-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Sent</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--accent)' }}>{stats.totalSent}</div>
        </div>
        <div className="stat-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Failed / Skipped</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: stats.totalFailed > 0 ? 'var(--danger)' : 'var(--text-1)' }}>
            {stats.totalFailed + stats.totalSkipped}
          </div>
        </div>
        <div className="stat-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Task Email Logs</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--text-1)' }}>{stats.taskLogsCount}</div>
        </div>
        <div className="stat-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Received (Inbox)</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--text-1)' }}>{stats.receivedCount}</div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 10 }}>
        {[
          { id: 'all', label: 'All Outbound', Icon: Mail },
          { id: 'sent', label: 'Sent', Icon: Send },
          { id: 'failed', label: 'Failed / Skipped', Icon: AlertTriangle },
          { id: 'task_logs', label: 'Task Delivery Logs', Icon: Mail },
          { id: 'received', label: 'Received (Inbox)', Icon: Inbox },
        ].map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as MailTab)}
              className={active ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{ borderRadius: 99 }}
            >
              <Icon size={13} /> {label}
            </button>
          );
        })}
      </div>

      {/* List */}
      {loading ? (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-3)' }}>Loading emails...</div>
      ) : tab === 'received' && rows.length === 0 ? (
        <div className="card" style={{ padding: 44, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Inbox size={34} style={{ color: 'var(--text-3)' }} />
          <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)' }}>Incoming Inbox Sync Not Configured</h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)', maxWidth: 500, lineHeight: 1.6 }}>
            Incoming MSDev portal messages (like Organisation Approval Requests) appear here automatically.
            To also sync external Gmail replies, connect an inbound webhook or Gmail API / IMAP reader separately.
          </p>
        </div>
      ) : rows.length === 0 ? (
        <div className="card" style={{ padding: 44, textAlign: 'center', color: 'var(--text-3)', fontSize: 14 }}>
          No emails recorded yet. New invitations, task alerts, and account-status emails will appear here automatically.
        </div>
      ) : (
        <div className="card data-table-wrap" style={{ padding: 0, overflow: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-3)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px' }}>{tab === 'received' ? 'From' : 'Recipient'}</th>
                <th style={{ padding: '12px 16px' }}>Subject</th>
                <th style={{ padding: '12px 16px' }}>Status</th>
                <th style={{ padding: '12px 16px' }}>Provider</th>
                <th style={{ padding: '12px 16px' }}>Time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr
                  key={`${e.source}-${e.id}`}
                  onClick={() => {
                    setSelected(e);
                    setViewMode(e.html ? 'html' : 'text');
                  }}
                  style={{ borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                >
                  <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--text-1)' }}>
                    {tab === 'received' ? e.from || '—' : e.to || '—'}
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-2)' }}>{e.subject}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      className={`lp-status ${
                        e.deliveryStatus === 'sent'
                          ? 'lp-status-available'
                          : e.deliveryStatus === 'failed'
                            ? 'lp-status-partial'
                            : 'lp-status-upcoming'
                      }`}
                    >
                      {e.deliveryStatus}
                    </span>
                  </td>
                  <td className="mono" style={{ padding: '12px 16px', fontSize: 11.5, color: 'var(--text-3)' }}>{e.provider}</td>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                    {e.createdAt ? new Date(e.createdAt).toLocaleString() : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Email Preview Modal */}
      {selected && (
        <div
          className="modal-overlay"
          style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setSelected(null)}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 680, maxHeight: 'calc(100dvh - 48px)', overflow: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)' }}>{selected.subject}</h2>
                <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 4 }}>
                  {selected.from ? <><strong>From:</strong> {selected.from} · </> : null}
                  <strong>To:</strong> {selected.to}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>
                <X size={16} />
              </button>
            </div>

            {selected.errorMessage && (
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: 'var(--danger)', fontSize: 12.5 }}>
                <strong>Error:</strong> {selected.errorMessage}
              </div>
            )}

            {selected.html && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={viewMode === 'html' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'} onClick={() => setViewMode('html')}>
                  Formatted Preview
                </button>
                <button type="button" className={viewMode === 'text' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'} onClick={() => setViewMode('text')}>
                  Plain Text
                </button>
              </div>
            )}

            {viewMode === 'html' && selected.html ? (
              <iframe
                title="Email Preview"
                sandbox=""
                srcDoc={selected.html}
                style={{ width: '100%', height: 380, borderRadius: 12, border: '1px solid var(--border)', background: '#0a0f1e' }}
              />
            ) : (
              <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6, padding: 14, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-2)', margin: 0 }}>
                {selected.text || 'No body content stored for this log entry.'}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
