'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/hooks/useAuth';
import { apiFetch } from '@/lib/api/client';
import type { ClientPortalPayload } from '@/types';
import { Lock, Calendar, ArrowLeft } from 'lucide-react';

export default function AuthenticatedClientPortalPage() {
  const { user, loading: authLoading } = useAuth();
  const [projects, setProjects] = useState<ClientPortalPayload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    apiFetch<{ projects: ClientPortalPayload[] }>('/api/client-portal/my-projects')
      .then((res) => setProjects(res.projects || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user, authLoading]);

  if (authLoading || loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div className="animate-spin" style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg-primary)', color: 'var(--text-1)' }}>
      <header style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-card)', padding: '14px 24px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/logo.png" alt="MSDev" width={30} height={30} style={{ borderRadius: 8, objectFit: 'cover' }} />
            <span style={{ fontSize: 15, fontWeight: 800 }}>My Client Projects</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: 'var(--text-3)' }}>
            <Lock size={13} /> Read-only
            <Link href="/" style={{ color: 'var(--text-2)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <ArrowLeft size={13} /> Home
            </Link>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {error && <div className="card" style={{ color: 'var(--danger)' }}>{error}</div>}
        {!error && projects.length === 0 && (
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>
            <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>No Assigned Client Projects</h1>
            <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
              No active client projects are linked to this account yet.
            </p>
          </div>
        )}

        {projects.map((payload) => (
          <section key={payload.project.id} className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>{payload.project.name}</h2>
                {payload.project.description && (
                  <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55 }}>{payload.project.description}</p>
                )}
              </div>
              {payload.project.expectedDeliveryDate && (
                <div style={{ fontSize: 12, color: 'var(--text-3)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={14} /> Delivery: {new Date(payload.project.expectedDeliveryDate).toLocaleDateString()}
                </div>
              )}
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                <span style={{ color: 'var(--text-2)' }}>Approved Progress</span>
                <strong>{payload.project.overallProgress}%</strong>
              </div>
              <div className="progress-bar" style={{ height: 8 }}>
                <div className="progress-fill" style={{ width: `${payload.project.overallProgress}%` }} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-2)' }}>
              <span>{payload.milestones.filter((m) => m.status === 'completed').length} / {payload.milestones.length} milestones completed</span>
              <span>{payload.progressTimeline.length} published updates</span>
              <span>{payload.deliverables.length} approved deliverables</span>
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
