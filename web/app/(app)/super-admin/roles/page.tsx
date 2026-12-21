'use client';

import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import type { ModuleKey, ModulePermission, PermissionMatrix } from '@/lib/server/permissions';

interface ModuleDef {
  key: ModuleKey;
  label: string;
  scope: 'workspace' | 'platform';
}

interface RoleItem {
  id: string;
  name: string;
  description?: string;
  isSystem: boolean;
  permissions: PermissionMatrix;
}

export default function SuperAdminRolesPage() {
  const { user } = useAuth();
  const [modules, setModules] = useState<ModuleDef[]>([]);
  const [systemRoles, setSystemRoles] = useState<RoleItem[]>([]);
  const [customRoles, setCustomRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [draftPerms, setDraftPerms] = useState<Record<string, ModulePermission>>({});
  const [creating, setCreating] = useState(false);

  const loadRoles = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/super-admin/roles', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const mods: ModuleDef[] = data.modules || [];
        setModules(mods);
        setSystemRoles(data.systemTemplates || []);
        setCustomRoles(data.customRoles || []);
        setDraftPerms((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const init: Record<string, ModulePermission> = {};
          mods.forEach((m) => {
            init[m.key] = { read: m.key === 'overview', create: false, update: false, delete: false };
          });
          return init;
        });
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const togglePerm = (modKey: string, action: keyof ModulePermission) => {
    setDraftPerms((prev) => ({
      ...prev,
      [modKey]: {
        ...(prev[modKey] || { read: false, create: false, update: false, delete: false }),
        [action]: !prev[modKey]?.[action],
      },
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    setCreating(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/super-admin/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim(), permissions: draftPerms }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Could not create role');
      setNewName('');
      setNewDesc('');
      toast.success('Custom role created');
      void loadRoles();
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user || !window.confirm('Delete this custom role?')) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/super-admin/roles?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      toast.success('Role deleted');
      void loadRoles();
    }
  };

  if (loading) {
    return <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)' }}>Loading roles...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <KeyRound size={22} style={{ color: 'var(--accent)' }} /> Roles &amp; Custom Permissions
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 4 }}>
          Configure granular read, create, update, and delete permissions across workspace and platform modules.
        </p>
      </div>

      {/* Create Custom Role */}
      <form onSubmit={handleCreate} className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Plus size={16} style={{ color: 'var(--accent)' }} /> Create Custom Role
        </h2>
        <div className="lp-grid-2">
          <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Role name (e.g. QA Lead)" required />
          <input className="input" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Short description (optional)" />
        </div>

        <div className="data-table-wrap">
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-3)', textAlign: 'left' }}>
                <th style={{ padding: '8px 12px' }}>Module</th>
                <th style={{ padding: '8px 12px' }}>Read</th>
                <th style={{ padding: '8px 12px' }}>Create</th>
                <th style={{ padding: '8px 12px' }}>Update</th>
                <th style={{ padding: '8px 12px' }}>Delete</th>
              </tr>
            </thead>
            <tbody>
              {modules.filter((m) => m.scope === 'workspace').map((m) => {
                const p = draftPerms[m.key] || { read: false, create: false, update: false, delete: false };
                return (
                  <tr key={m.key} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '8px 12px', fontWeight: 600 }}>{m.label}</td>
                    {(['read', 'create', 'update', 'delete'] as const).map((act) => (
                      <td key={act} style={{ padding: '8px 12px' }}>
                        <input
                          type="checkbox"
                          checked={p[act]}
                          onChange={() => togglePerm(m.key, act)}
                          style={{ accentColor: 'var(--accent)' }}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <button type="submit" disabled={creating} className="btn btn-primary" style={{ width: 'fit-content' }}>
          {creating ? 'Creating...' : 'Create Custom Role'}
        </button>
      </form>

      {/* Existing Custom Roles */}
      {customRoles.length > 0 && (
        <div className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>Custom Roles ({customRoles.length})</h2>
          {customRoles.map((r) => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'var(--bg-elevated)', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{r.name}</div>
                {r.description && <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{r.description}</div>}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(r.id)}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          ))}
        </div>
      )}

      {/* System Role Templates */}
      <div className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700 }}>Built-in System Roles (Protected)</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {systemRoles.map((r) => (
            <span key={r.id} className="lp-role-badge" style={{ textTransform: 'uppercase', padding: '6px 12px' }}>
              {r.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
