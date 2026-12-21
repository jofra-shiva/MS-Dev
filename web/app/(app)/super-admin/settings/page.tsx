'use client';

import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';

export default function SuperAdminSettingsPage() {
  const { user } = useAuth();
  const [allowNewOrganisations, setAllowNewOrganisations] = useState(true);
  const [defaultAllowJoinRequests, setDefaultAllowJoinRequests] = useState(true);
  const [clientPortalDefaultExpiryDays, setClientPortalDefaultExpiryDays] = useState(30);
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const token = await user.getIdToken();
      const res = await fetch('/api/super-admin/settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const s = data.settings || {};
        setAllowNewOrganisations(s.allowNewOrganisations !== false);
        setDefaultAllowJoinRequests(s.defaultAllowJoinRequests !== false);
        setClientPortalDefaultExpiryDays(Number(s.clientPortalDefaultExpiryDays || 30));
        setMaintenanceNotice(String(s.maintenanceNotice || ''));
      }
    })();
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/super-admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          allowNewOrganisations,
          defaultAllowJoinRequests,
          clientPortalDefaultExpiryDays,
          maintenanceNotice,
        }),
      });
      if (!res.ok) return toast.error('Failed to save platform settings');
      toast.success('Platform settings saved');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 680 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Settings size={20} style={{ color: 'var(--accent)' }} /> Platform Settings
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 4 }}>
          Global MSDev controls managed exclusively by the Super Admin.
        </p>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: 'var(--text-1)', cursor: 'pointer' }}>
        <input type="checkbox" checked={allowNewOrganisations} onChange={(e) => setAllowNewOrganisations(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
        Allow users to create new organisations
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: 'var(--text-1)', cursor: 'pointer' }}>
        <input type="checkbox" checked={defaultAllowJoinRequests} onChange={(e) => setDefaultAllowJoinRequests(e.target.checked)} style={{ accentColor: 'var(--accent)' }} />
        Allow join requests by default for new organisations
      </label>

      <div>
        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>
          Default Client Portal Link Expiry (days)
        </label>
        <input type="number" min={1} max={365} className="input" value={clientPortalDefaultExpiryDays} onChange={(e) => setClientPortalDefaultExpiryDays(Number(e.target.value))} style={{ width: 140 }} />
      </div>

      <div>
        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>
          Platform Maintenance Notice (optional)
        </label>
        <textarea className="input" rows={3} value={maintenanceNotice} onChange={(e) => setMaintenanceNotice(e.target.value)} placeholder="Leave blank when operating normally." />
      </div>

      <button type="submit" disabled={saving} className="btn btn-primary" style={{ width: 'fit-content' }}>
        {saving ? 'Saving...' : 'Save Platform Settings'}
      </button>
    </form>
  );
}
