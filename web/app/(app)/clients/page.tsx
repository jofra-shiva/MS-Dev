'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api/client';
import type { ClientRecord } from '@/types';
import { Plus, Users, X } from 'lucide-react';

interface ClientWithSummary extends ClientRecord {
  summary?: {
    projectCount: number;
    completedProjects: number;
    activePortals: number;
    avgCompletion: number;
  };
}

const ACCENT_COLORS = ['#ec4899', '#6366f1', '#10b981', '#06b6d4', '#f59e0b', '#8b5cf6'];

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientWithSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Create Client modal
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [notes, setNotes] = useState('');
  const [authUid, setAuthUid] = useState('');
  const [createAuthAccount, setCreateAuthAccount] = useState(false);
  const [initialPassword, setInitialPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadClients = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ clients: ClientWithSummary[] }>('/api/clients');
      setClients(res.clients || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load clients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const normalizePhoneInput = (raw: string) => {
    const noSpaces = raw.replace(/\s+/g, '');
    if (!noSpaces || noSpaces === '+' || noSpaces === '+9') return '+91';
    const digitsOnly = noSpaces.replace(/^\+?91/, '').replace(/\D/g, '').slice(0, 10);
    return `+91${digitsOnly}`;
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = phone.replace(/\s+/g, '');
    const phoneToSave = cleanedPhone === '+91' ? '' : cleanedPhone;
    if (phoneToSave && !/^\+91[0-9]{10}$/.test(phoneToSave)) {
      toast.error('Phone number must be +91 followed by 10 digits with no spaces');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          company: company.trim(),
          email: email.trim(),
          phone: phoneToSave,
          notes: notes.trim(),
          authUid: authUid.trim() || null,
          createAuthAccount,
          initialPassword: createAuthAccount ? initialPassword : undefined,
        }),
      });
      toast.success('Client created');
      setShowCreate(false);
      setName('');
      setCompany('');
      setEmail('');
      setPhone('+91');
      setNotes('');
      setAuthUid('');
      setCreateAuthAccount(false);
      setInitialPassword('');
      await loadClients();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create client');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (filter !== 'all' && c.status !== filter) return false;
      if (!q) return true;
      return (
        c.company.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [clients, search, filter]);

  return (
    <div className="animate-fadeIn">
      {/* Header matching /projects */}
      <div className="projects-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Clients</h1>
          <p style={{ color: 'var(--text-2)', fontSize: 13, marginTop: 3 }}>
            {clients.length} client{clients.length === 1 ? '' : 's'} — click a client card to manage profile, projects, and portal access
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> New Client
        </button>
      </div>

      {/* Filters matching /projects */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200, position: 'relative' }}>
          <svg
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }}
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            className="input"
            style={{ paddingLeft: 36 }}
            placeholder="Search clients..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div
          className="projects-filter-tabs"
          style={{ display: 'flex', gap: 6, background: 'var(--bg-elevated)', padding: 4, borderRadius: 8, border: '1px solid var(--border-subtle)' }}
        >
          {(['all', 'active', 'inactive'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                padding: '5px 14px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
                background: filter === f ? 'var(--accent)' : 'transparent',
                color: filter === f ? 'var(--btn-primary-text)' : 'var(--text-2)',
                transition: 'all 0.15s',
              }}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="projects-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(320px,1fr))', gap: 16 }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 170, borderRadius: 16 }} />
          ))}
        </div>
      ) : error ? (
        <div className="card" style={{ padding: 28, color: 'var(--danger)' }}>
          <strong>Unable to access Clients</strong>
          <p style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>{error}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 60 }}>
          <Users size={40} style={{ color: 'var(--text-3)', margin: '0 auto 12px' }} />
          <div style={{ fontWeight: 700, marginBottom: 6 }}>{search ? 'No clients found' : 'No clients yet'}</div>
          <div style={{ color: 'var(--text-2)', fontSize: 13, marginBottom: 20 }}>
            {search ? 'Try a different search term' : 'Create your first client to manage projects and client portals'}
          </div>
          {!search && (
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
              Create Client
            </button>
          )}
        </div>
      ) : (
        <div className="projects-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(320px,1fr))', gap: 16 }}>
          {filtered.map((c, i) => {
            const accent = ACCENT_COLORS[i % ACCENT_COLORS.length];
            const projectCount = c.summary?.projectCount ?? c.projectIds.length;
            const completedProjects = c.summary?.completedProjects ?? 0;
            const activePortals = c.summary?.activePortals ?? 0;
            const completion = c.summary?.avgCompletion ?? 0;
            const initials = (c.company || c.name || 'C').slice(0, 2).toUpperCase();

            return (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <Link href={`/clients/${c.id}`} style={{ textDecoration: 'none' }}>
                  <div
                    className="card"
                    style={{
                      cursor: 'pointer',
                      borderLeft: `4px solid ${accent}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                      <h3 style={{ fontSize: 15, fontWeight: 700, color: accent }} className="truncate-1">
                        {c.company || c.name}
                      </h3>
                      <span
                        className={`badge ${c.status === 'active' ? 'badge-completed' : 'badge-pending'}`}
                        style={{ flexShrink: 0, marginLeft: 8 }}
                      >
                        {c.status}
                      </span>
                    </div>

                    <p style={{ fontSize: 12.5, color: 'var(--text-2)', marginBottom: 14, lineHeight: 1.5 }} className="truncate-2">
                      {c.name}{c.email ? ` · ${c.email}` : ''}
                    </p>

                    <div style={{ marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-2)', marginBottom: 5 }}>
                        <span>Completion</span>
                        <span style={{ fontWeight: 700, color: 'var(--text-1)' }}>{completion}%</span>
                      </div>
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${completion}%` }} />
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--text-3)' }}>
                        <span>📁 {projectCount} projects</span>
                        <span>✅ {completedProjects} done</span>
                        <span>🔐 {activePortals} portal</span>
                      </div>
                      <div style={{ display: 'flex', marginLeft: 'auto' }}>
                        <div
                          title={c.name}
                          className="avatar-placeholder"
                          style={{
                            width: 24,
                            height: 24,
                            fontSize: 9,
                            border: '2px solid var(--bg-card)',
                            background: accent,
                          }}
                        >
                          {initials}
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Create Client Modal (portaled above topbar/sidebar) */}
      {showCreate && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-overlay"
          style={{ zIndex: 1000, alignItems: 'center', padding: 20 }}
          onClick={() => setShowCreate(false)}
        >
          <div
            className="modal"
            style={{ maxWidth: 520, maxHeight: 'calc(100dvh - 40px)', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Create Client</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Close modal"
                onClick={() => setShowCreate(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateClient} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="input-group">
                <label className="input-label">Contact Name</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="input-group">
                <label className="input-label">Company</label>
                <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} required />
              </div>
              <div className="input-group">
                <label className="input-label">Email</label>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="input-group">
                <label className="input-label">Phone (optional)</label>
                <input
                  className="input"
                  type="tel"
                  inputMode="numeric"
                  placeholder="+919876543210"
                  maxLength={13}
                  value={phone}
                  onKeyDown={(e) => {
                    if (e.key === ' ') e.preventDefault();
                  }}
                  onChange={(e) => setPhone(normalizePhoneInput(e.target.value))}
                />
              </div>
              <div className="input-group">
                <label className="input-label">Internal Notes (never visible to client)</label>
                <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={createAuthAccount} onChange={(e) => setCreateAuthAccount(e.target.checked)} />
                Create Firebase Auth login account for this client
              </label>
              {createAuthAccount ? (
                <div className="input-group">
                  <label className="input-label">Initial Password (min 8 chars)</label>
                  <input className="input" type="password" minLength={8} value={initialPassword} onChange={(e) => setInitialPassword(e.target.value)} required />
                </div>
              ) : (
                <div className="input-group">
                  <label className="input-label">Existing Auth UID (optional)</label>
                  <input className="input" value={authUid} onChange={(e) => setAuthUid(e.target.value)} placeholder="Leave blank for token-only access" />
                </div>
              )}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create Client'}</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
