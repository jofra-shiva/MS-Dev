'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api/client';
import ClientPaymentsPanel from '@/components/clients/ClientPaymentsPanel';
import type { ClientRecord } from '@/types';
import {
  ArrowLeft,
  Edit3,
  ExternalLink,
  FolderPlus,
  Mail,
  MoreVertical,
  Phone,
  Shield,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

interface ClientProjectCard {
  id: string;
  name: string;
  description: string;
  liveUrl: string;
  color: string;
  status: string;
  clientPortalEnabled: boolean;
  overallProgress: number;
  completionStatus: string;
  expectedDeliveryDate: string | null;
}

const ACCENT_COLORS = ['#ec4899', '#6366f1', '#10b981', '#06b6d4', '#f59e0b', '#8b5cf6'];

export default function ClientProfilePage() {
  const { clientId } = useParams<{ clientId: string }>();
  const router = useRouter();

  const [client, setClient] = useState<ClientRecord | null>(null);
  const [projects, setProjects] = useState<ClientProjectCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Client state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('+91');
  const [editNotes, setEditNotes] = useState('');
  const [editAuthUid, setEditAuthUid] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'inactive'>('active');
  const [savingEdit, setSavingEdit] = useState(false);

  // Create Project modal (exact 3 fields)
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projLiveUrl, setProjLiveUrl] = useState('');
  const [creatingProject, setCreatingProject] = useState(false);

  // 3-dot actions menu
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Delete Client modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const normalizePhoneInput = (raw: string) => {
    const noSpaces = raw.replace(/\s+/g, '');
    if (!noSpaces || noSpaces === '+' || noSpaces === '+9') return '+91';
    const digitsOnly = noSpaces.replace(/^\+?91/, '').replace(/\D/g, '').slice(0, 10);
    return `+91${digitsOnly}`;
  };

  const syncEditForm = (c: ClientRecord) => {
    setEditName(c.name || '');
    setEditCompany(c.company || '');
    setEditEmail(c.email || '');
    setEditPhone(c.phone ? normalizePhoneInput(c.phone) : '+91');
    setEditNotes(c.notes || '');
    setEditAuthUid(c.authUid || '');
    setEditStatus(c.status === 'inactive' ? 'inactive' : 'active');
  };

  const loadClient = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ client: ClientRecord; projects: ClientProjectCard[] }>(
        `/api/clients/${clientId}`
      );
      setClient(res.client);
      setProjects(res.projects || []);
      syncEditForm(res.client);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load client profile');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (clientId) loadClient();
  }, [clientId, loadClient]);

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = editPhone.replace(/\s+/g, '');
    const phoneToSave = cleanedPhone === '+91' ? '' : cleanedPhone;
    if (phoneToSave && !/^\+91[0-9]{10}$/.test(phoneToSave)) {
      toast.error('Phone number must be +91 followed by 10 digits with no spaces');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await apiFetch<{ client: ClientRecord }>(`/api/clients/${clientId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          company: editCompany.trim(),
          email: editEmail.trim(),
          phone: phoneToSave,
          notes: editNotes.trim(),
          authUid: editAuthUid.trim() || null,
          status: editStatus,
        }),
      });
      setClient(res.client);
      syncEditForm(res.client);
      setIsEditing(false);
      toast.success('Client profile updated');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update client');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client) return;
    setCreatingProject(true);
    try {
      const res = await apiFetch<{ projectId: string; name: string }>(
        `/api/clients/${client.id}/projects`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: projName.trim(),
            description: projDesc.trim(),
            liveUrl: projLiveUrl.trim(),
            clientVisibleName: projName.trim(),
          }),
        }
      );
      toast.success(`Project "${res.name}" created for ${client.company}`);
      setShowCreateProject(false);
      setProjName('');
      setProjDesc('');
      setProjLiveUrl('');
      await loadClient();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create project');
    } finally {
      setCreatingProject(false);
    }
  };

  const handleDeleteClient = async () => {
    if (!client) return;
    const expected = (client.company || client.name).trim();
    if (deleteConfirm.trim() !== expected) return;

    setDeleting(true);
    try {
      await apiFetch(`/api/clients/${client.id}`, { method: 'DELETE' });
      toast.success(`Client "${expected}" deleted`);
      setShowDeleteModal(false);
      router.replace('/clients');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete client');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
        <div className="animate-spin" style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
      </div>
    );
  }

  if (error || !client) {
    return (
      <div className="card" style={{ padding: 36, textAlign: 'center' }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Client Profile Unavailable</h2>
        <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 18 }}>{error || 'Client not found.'}</p>
        <Link href="/clients" className="btn btn-secondary">
          <ArrowLeft size={15} /> Back to Clients
        </Link>
      </div>
    );
  }

  const confirmTarget = (client.company || client.name).trim();
  const initials = (client.company || client.name || 'C').slice(0, 2).toUpperCase();

  return (
    <div className="animate-fadeIn" style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 1200, margin: '0 auto', width: '100%' }}>
      {/* Breadcrumb */}
      <div>
        <Link
          href="/clients"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--text-2)',
            textDecoration: 'none',
          }}
        >
          <ArrowLeft size={15} /> Back to Clients
        </Link>
      </div>

      {/* Profile Header + Internal Notes + Edit Form inside one card */}
      <div className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div className="avatar-placeholder" style={{ width: 54, height: 54, fontSize: 18 }}>
              {initials}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>{client.company || client.name}</h1>
                <span className={`badge ${client.status === 'active' ? 'badge-completed' : 'badge-pending'}`}>
                  {client.status}
                </span>
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-2)', marginBottom: 8 }}>{client.name}</div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-3)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Mail size={13} /> {client.email}
                </span>
                {client.phone && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Phone size={13} /> {client.phone}
                  </span>
                )}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: client.authUid ? 'var(--success)' : 'var(--text-3)' }}>
                  <UserCheck size={13} /> {client.authUid ? 'Auth account linked' : 'Token access only'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setProjName('');
                setProjDesc('');
                setProjLiveUrl('');
                setShowCreateProject(true);
              }}
            >
              <FolderPlus size={15} /> New Project
            </button>

            <div ref={menuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                aria-label="Client actions"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                style={{ width: 34, height: 34, padding: 0 }}
              >
                <MoreVertical size={16} />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    right: 0,
                    minWidth: 168,
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 6,
                    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.3)',
                    zIndex: 50,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-ghost btn-sm"
                    style={{ width: '100%', justifyContent: 'flex-start', padding: '8px 10px', fontSize: 13 }}
                    onClick={() => {
                      syncEditForm(client);
                      setIsEditing((prev) => !prev);
                      setMenuOpen(false);
                    }}
                  >
                    <Edit3 size={14} /> {isEditing ? 'Close Edit' : 'Edit Profile'}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-ghost btn-sm"
                    style={{ width: '100%', justifyContent: 'flex-start', padding: '8px 10px', fontSize: 13, color: 'var(--danger)' }}
                    onClick={() => {
                      setDeleteConfirm('');
                      setShowDeleteModal(true);
                      setMenuOpen(false);
                    }}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Edit Profile Form or Internal Notes inside the same card */}
        {isEditing ? (
          <form
            onSubmit={handleSaveClient}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 14,
              paddingTop: 18,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ gridColumn: '1 / -1' }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Edit Client Profile</h2>
            </div>
            <div className="input-group">
              <label className="input-label">Contact Name</label>
              <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div className="input-group">
              <label className="input-label">Company</label>
              <input className="input" value={editCompany} onChange={(e) => setEditCompany(e.target.value)} required />
            </div>
            <div className="input-group">
              <label className="input-label">Email</label>
              <input className="input" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} required />
            </div>
            <div className="input-group">
              <label className="input-label">Phone (optional)</label>
              <input
                className="input"
                type="tel"
                inputMode="numeric"
                placeholder="+919876543210"
                maxLength={13}
                value={editPhone}
                onKeyDown={(e) => {
                  if (e.key === ' ') e.preventDefault();
                }}
                onChange={(e) => setEditPhone(normalizePhoneInput(e.target.value))}
              />
            </div>
            <div className="input-group">
              <label className="input-label">Status</label>
              <select className="input" value={editStatus} onChange={(e) => setEditStatus(e.target.value as 'active' | 'inactive')}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="input-group">
              <label className="input-label">Existing Auth UID (optional)</label>
              <input className="input" value={editAuthUid} onChange={(e) => setEditAuthUid(e.target.value)} placeholder="Leave blank for token-only access" />
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label className="input-label">Internal Notes (never visible to client)</label>
              <textarea className="input" rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsEditing(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          client.notes && (
            <div style={{ paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-3)', marginBottom: 6 }}>
                Internal Notes (Admin Only)
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.6, margin: 0 }}>{client.notes}</p>
            </div>
          )
        )}
      </div>

      {/* Client Projects Section (Card style matching /projects) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Projects ({projects.length})</h2>
        </div>

        {projects.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>No projects assigned to this client</div>
            <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 18 }}>
              Create a project to manage milestones, progress approvals, deliverables, and client access links.
            </p>
            <button
              className="btn btn-primary"
              onClick={() => {
                setProjName('');
                setProjDesc('');
                setProjLiveUrl('');
                setShowCreateProject(true);
              }}
            >
              + Create Project
            </button>
          </div>
        ) : (
          <div className="projects-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(320px,1fr))', gap: 16 }}>
            {projects.map((p, i) => {
              const color = p.color || ACCENT_COLORS[i % ACCENT_COLORS.length];
              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="card"
                  style={{ borderLeft: `4px solid ${color}`, display: 'flex', flexDirection: 'column', gap: 12 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <h3 style={{ fontSize: 15, fontWeight: 700, color }} className="truncate-1">{p.name}</h3>
                    <span className={`badge badge-${p.status}`} style={{ flexShrink: 0, marginLeft: 8 }}>{p.status}</span>
                  </div>

                  <p style={{ fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.5, margin: 0 }} className="truncate-2">
                    {p.description || 'No description provided.'}
                  </p>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-2)', marginBottom: 5 }}>
                      <span>Completion</span>
                      <span style={{ fontWeight: 700, color: 'var(--text-1)' }}>{Math.round(p.overallProgress)}%</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${Math.round(p.overallProgress)}%` }} />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                    <Link href={`/projects/${p.id}/client-portal`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                      <Shield size={13} /> Client Portal
                    </Link>
                    <Link href={`/projects/${p.id}`} className="btn btn-secondary btn-sm">
                      Open Project
                    </Link>
                    {p.liveUrl && (
                      <a href={p.liveUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm" title="Open Live URL">
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin-Only Payment Tracking */}
      <ClientPaymentsPanel
        clientId={client.id}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
      />

      {/* Create Project Modal (only Project Name *, Description, Live URL optional) */}
      {showCreateProject && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-overlay"
          style={{ zIndex: 1000, alignItems: 'center', padding: 20 }}
          onClick={() => setShowCreateProject(false)}
        >
          <div
            className="modal"
            style={{ maxWidth: 520, maxHeight: 'calc(100dvh - 40px)', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>New Project for {client.company || client.name}</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Close modal"
                onClick={() => setShowCreateProject(false)}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-2)', marginBottom: 16 }}>
              Creates an MSDev project with Client Portal enabled.
            </p>
            <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="input-group">
                <label className="input-label">
                  PROJECT NAME <span style={{ color: 'var(--accent)' }}>*</span>
                </label>
                <input
                  className="input"
                  placeholder="e.g. E-Commerce Platform"
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="input-group">
                <label className="input-label">DESCRIPTION</label>
                <textarea
                  className="input"
                  rows={3}
                  placeholder="What is this project about?"
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                />
              </div>
              <div className="input-group">
                <label className="input-label">
                  LIVE URL <span style={{ fontWeight: 400, color: 'var(--text-3)' }}>(optional)</span>
                </label>
                <input
                  className="input"
                  type="url"
                  placeholder="https://..."
                  value={projLiveUrl}
                  onChange={(e) => setProjLiveUrl(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateProject(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={creatingProject || !projName.trim()}>
                  {creatingProject ? 'Creating...' : '+ Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Client Modal */}
      {showDeleteModal && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-overlay"
          style={{ zIndex: 1000, alignItems: 'center', padding: 20 }}
          onClick={() => !deleting && setShowDeleteModal(false)}
        >
          <div
            className="modal"
            style={{ maxWidth: 440, padding: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', padding: 10, borderRadius: '50%' }}>
                <Trash2 size={20} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: 'var(--danger)' }}>Delete Client?</h3>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55, marginBottom: 16 }}>
              This deletes <strong>{confirmTarget}</strong>, revokes all active client portal links, and unlinks any attached projects (internal project work is kept safely).
            </p>
            <div className="input-group" style={{ marginBottom: 18 }}>
              <label className="input-label">Type <strong>{confirmTarget}</strong> to confirm</label>
              <input
                className="input"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder={confirmTarget}
                autoFocus
                disabled={deleting}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" disabled={deleting} onClick={() => setShowDeleteModal(false)}>Cancel</button>
              <button
                type="button"
                className="btn"
                style={{ background: 'var(--danger)', color: 'white', border: 'none' }}
                disabled={deleting || deleteConfirm.trim() !== confirmTarget}
                onClick={handleDeleteClient}
              >
                {deleting ? 'Deleting...' : 'Delete Client'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
