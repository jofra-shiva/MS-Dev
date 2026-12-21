'use client';

import { useCallback, useEffect, useState } from 'react';
import { Users, Search, Ban, ShieldOff, RotateCcw, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';

interface StatusChangedBy {
  name: string;
  role: string;
  reason?: string;
  organisationName?: string | null;
  at?: string | null;
}

interface UserRow {
  uid: string;
  email: string;
  displayName: string;
  status: 'active' | 'suspended' | 'disabled' | 'deleted';
  statusChangedBy?: StatusChangedBy | null;
  organisationCount: number;
  projectCount: number;
  emailVerified: boolean;
}

const STATUS_BADGE: Record<UserRow['status'], { cls: string; label: string }> = {
  active: { cls: 'lp-status-available', label: 'ACTIVE' },
  suspended: { cls: 'lp-status-partial', label: 'SUSPENDED' },
  disabled: { cls: 'lp-status-partial', label: 'DISABLED' },
  deleted: { cls: 'lp-status-upcoming', label: 'DELETED' },
};

export default function SuperAdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const loadUsers = useCallback(async (q = '') => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/super-admin/users?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadUsers('');
  }, [loadUsers]);

  const handleStatusChange = async (u: UserRow, action: 'suspend' | 'disable' | 'restore') => {
    if (!user) return;
    let reason = '';
    if (action !== 'restore') {
      const input = window.prompt(
        `Optional reason to ${action} ${u.email} (sent via email):`,
        ''
      );
      if (input === null) return;
      reason = input.trim();
    }
    setBusyUid(u.uid);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/super-admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ uid: u.uid, action, reason }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Action failed');
      const emailNote = data.emailSent ? ' Email sent.' : '';
      toast.success(
        action === 'suspend'
          ? `User suspended.${emailNote}`
          : action === 'disable'
            ? `User disabled.${emailNote}`
            : `User restored.${emailNote}`
      );
      void loadUsers(query);
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteUser = async (u: UserRow) => {
    if (!user) return;
    const confirmed = window.confirm(
      `Delete login account for "${u.email}"? Their previous project activities and logs will remain preserved.`
    );
    if (!confirmed) return;
    const reason = window.prompt('Optional reason (sent to user via email):', '')?.trim() || '';
    setBusyUid(u.uid);
    try {
      const token = await user.getIdToken();
      const res = await fetch(
        `/api/super-admin/users?uid=${encodeURIComponent(u.uid)}&reason=${encodeURIComponent(reason)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Delete failed');
      toast.success(`User deleted (previous activity preserved).${data.emailSent ? ' Email sent.' : ''}`);
      void loadUsers(query);
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Users size={22} style={{ color: 'var(--accent)' }} /> Platform Users ({users.length})
        </h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadUsers(query);
          }}
          style={{ display: 'flex', gap: 8 }}
        >
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search email, name, UID..." style={{ width: 250 }} />
          <button type="submit" className="btn btn-secondary btn-sm"><Search size={14} /> Search</button>
        </form>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)' }}>Loading users...</div>
      ) : (
        <div className="card data-table-wrap" style={{ padding: 0, overflow: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-3)', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px' }}>User</th>
                <th style={{ padding: '12px 16px' }}>Orgs</th>
                <th style={{ padding: '12px 16px' }}>Projects</th>
                <th style={{ padding: '12px 16px' }}>Status</th>
                <th style={{ padding: '12px 16px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const badge = STATUS_BADGE[u.status] || STATUS_BADGE.active;
                const isSelf = u.uid === user?.uid;
                const isBusy = busyUid === u.uid;
                return (
                  <tr key={u.uid} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-1)' }}>{u.displayName || 'Unnamed'}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{u.email}</div>
                    </td>
                    <td style={{ padding: '12px 16px' }}>{u.organisationCount}</td>
                    <td style={{ padding: '12px 16px' }}>{u.projectCount}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span className={`lp-status ${badge.cls}`}>{badge.label}</span>
                      {u.status !== 'active' && u.statusChangedBy?.name && (
                        <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                          by {u.statusChangedBy.name} ({u.statusChangedBy.role})
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      {isSelf ? (
                        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Current Admin</span>
                      ) : u.status === 'deleted' ? (
                        <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>History preserved</span>
                      ) : (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {u.status === 'active' ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                className="btn btn-ghost btn-sm"
                                style={{ color: '#f59e0b' }}
                                onClick={() => handleStatusChange(u, 'suspend')}
                              >
                                <Ban size={13} /> Suspend
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                className="btn btn-ghost btn-sm"
                                style={{ color: 'var(--danger)' }}
                                onClick={() => handleStatusChange(u, 'disable')}
                              >
                                <ShieldOff size={13} /> Disable
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              className="btn btn-primary btn-sm"
                              onClick={() => handleStatusChange(u, 'restore')}
                            >
                              <RotateCcw size={13} /> Restore
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--danger)' }}
                            onClick={() => handleDeleteUser(u)}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
