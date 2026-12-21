'use client';

import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';

interface LogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  organisationId: string | null;
  actorEmail: string | null;
  actorRole: string;
  createdAt: string | null;
}

export default function SuperAdminAuditLogsPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async (q = '') => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/super-admin/audit-logs?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadLogs('');
  }, [loadLogs]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <History size={22} style={{ color: 'var(--accent)' }} /> Global Audit Logs
        </h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadLogs(query);
          }}
          style={{ display: 'flex', gap: 8 }}
        >
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter action, actor, entity..." style={{ width: 250 }} />
          <button type="submit" className="btn btn-secondary btn-sm"><Search size={14} /> Filter</button>
        </form>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)' }}>Loading audit logs...</div>
      ) : (
        <div className="card data-table-wrap" style={{ padding: 0, overflow: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-3)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px' }}>Action</th>
                <th style={{ padding: '12px 16px' }}>Actor</th>
                <th style={{ padding: '12px 16px' }}>Role</th>
                <th style={{ padding: '12px 16px' }}>Entity</th>
                <th style={{ padding: '12px 16px' }}>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td className="mono" style={{ padding: '11px 16px', fontWeight: 600 }}>{log.action}</td>
                  <td style={{ padding: '11px 16px', color: 'var(--text-2)' }}>{log.actorEmail || 'system'}</td>
                  <td style={{ padding: '11px 16px' }}><span className="lp-role-badge">{log.actorRole}</span></td>
                  <td className="mono" style={{ padding: '11px 16px', fontSize: 11.5, color: 'var(--text-3)' }}>{log.entityType}:{log.entityId.slice(0, 10)}</td>
                  <td style={{ padding: '11px 16px', fontSize: 12, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}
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
