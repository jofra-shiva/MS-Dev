'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  FolderKanban,
  Kanban,
  Users,
  Shield,
  GitBranch,
  Lock,
  CheckCircle2,
  Clock,
  FileText,
  Calendar,
  ListTodo,
  MessageSquare,
} from 'lucide-react';

type PreviewTab = 'workspace' | 'projects' | 'kanban' | 'team' | 'portal';

const TABS: Array<{ id: PreviewTab; label: string; Icon: typeof Building2 }> = [
  { id: 'workspace', label: 'Workspace', Icon: Building2 },
  { id: 'projects', label: 'Projects', Icon: FolderKanban },
  { id: 'kanban', label: 'Workboard', Icon: Kanban },
  { id: 'team', label: 'Team', Icon: Users },
  { id: 'portal', label: 'Client Portal', Icon: Shield },
];

const KANBAN_COLUMNS = [
  {
    id: 'pending',
    label: 'Pending',
    dot: '#64748b',
    tasks: [
      { id: 'PRJ-01', title: 'Define milestone approval rules', module: 'Planning', priority: '#3b82f6' },
      { id: 'PRJ-02', title: 'Prepare release checklist', module: 'QA', priority: '#475569' },
    ],
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    dot: '#f59e0b',
    tasks: [
      { id: 'PRJ-03', title: 'Implement org invite acceptance', module: 'Auth', priority: '#f59e0b' },
    ],
  },
  {
    id: 'testing',
    label: 'Testing',
    dot: '#38bdf8',
    tasks: [
      { id: 'PRJ-04', title: 'Verify GitHub webhook signatures', module: 'API', priority: '#3b82f6' },
    ],
  },
  {
    id: 'completed',
    label: 'Completed',
    dot: '#34d399',
    tasks: [
      { id: 'PRJ-05', title: 'Configure role isolation guards', module: 'Security', priority: '#34d399' },
    ],
  },
];

export default function DashboardPreview() {
  const [tab, setTab] = useState<PreviewTab>('workspace');

  return (
    <div className="lp-preview-shell">
      <div className="lp-preview-chrome">
        <div className="lp-preview-meta">
          <div className="lp-preview-dots" aria-hidden="true">
            <span className="lp-preview-dot" />
            <span className="lp-preview-dot" />
            <span className="lp-preview-dot" />
          </div>
          <span className="lp-preview-label">Illustrative Workspace Preview</span>
        </div>

        <div className="lp-preview-tabs" role="tablist" aria-label="MSDev workspace preview views">
          {TABS.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`lp-preview-tab${active ? ' active' : ''}`}
                onClick={() => setTab(id)}
              >
                {active && (
                  <motion.span
                    layoutId="lp-preview-active-tab"
                    className="lp-preview-tab-bg"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="lp-preview-tab-inner">
                  <Icon size={13} />
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lp-preview-body">
        <aside className="lp-preview-sidebar" aria-hidden="true">
          <div className="lp-preview-org-badge">
            <span className="lp-preview-org-dot">O</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-1)' }}>Example Org</div>
              <div style={{ fontSize: 10.5, color: 'var(--text-3)' }}>Isolated Workspace</div>
            </div>
          </div>

          <div className="lp-preview-side-list">
            {TABS.map(({ id, label, Icon }) => (
              <div key={id} className={`lp-preview-sidebar-item${tab === id ? ' active' : ''}`}>
                <Icon size={13} />
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div className="lp-preview-side-note">
            <Lock size={11} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>Org &amp; client access boundaries stay isolated server-side.</span>
          </div>
        </aside>

        <div className="lp-preview-canvas">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              {tab === 'workspace' && (
                <>
                  <div className="lp-pv-header-bar">
                    <div>
                      <div className="lp-pv-title">Organisation Overview</div>
                      <div className="lp-pv-sub">Unified hub for members, projects, permissions, and approved client delivery</div>
                    </div>
                    <span className="lp-status lp-status-available">Illustrative</span>
                  </div>

                  <div className="lp-preview-stats">
                    {[
                      { label: 'Workspace', note: 'Independent org setup', Icon: Building2 },
                      { label: 'Projects', note: 'Prefixes, modules & repos', Icon: FolderKanban },
                      { label: 'Execution', note: 'Workboard + Tracker + Chat', Icon: ListTodo },
                      { label: 'Client Portal', note: 'Approval-gated sharing', Icon: Shield },
                    ].map(({ label, note, Icon }) => (
                      <div key={label} className="lp-pv-tile">
                        <span className="lp-pv-icon">
                          <Icon size={15} />
                        </span>
                        <div className="lp-pv-tile-title">{label}</div>
                        <div className="lp-pv-tile-sub">{note}</div>
                      </div>
                    ))}
                  </div>

                  <div className="lp-preview-lower">
                    <div className="lp-pv-panel">
                      <div className="lp-pv-panel-head">Connected Surfaces</div>
                      <div className="lp-pv-surface-list">
                        {[
                          { name: 'Next.js Web Workspace', desc: 'Organisation control, Workboard, Tracker, Analytics, Admin Portal' },
                          { name: 'Flutter Mobile App', desc: 'Android APK with biometric auth & shared AI backend' },
                          { name: 'VS Code Extension', desc: 'Branch & file edit activity tracking for active developers' },
                        ].map((s) => (
                          <div key={s.name} className="lp-pv-row">
                            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-1)' }}>{s.name}</span>
                            <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{s.desc}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lp-pv-panel">
                      <div className="lp-pv-panel-head">Active Safeguards</div>
                      <div className="lp-pv-chip-list">
                        {[
                          'Firebase Auth',
                          'Org Isolation',
                          'Project RBAC',
                          'Zod Validation',
                          'Hashed Portal Tokens',
                          'Audit Logging',
                        ].map((chip) => (
                          <span key={chip} className="lp-pv-chip">{chip}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {tab === 'projects' && (
                <>
                  <div className="lp-pv-header-bar">
                    <div>
                      <div className="lp-pv-title">Projects Directory Structure</div>
                      <div className="lp-pv-sub">Example cards showing how organisations organize active delivery streams</div>
                    </div>
                    <span className="lp-status lp-status-available">Illustrative</span>
                  </div>

                  <div className="lp-pv-projects-grid">
                    {[
                      { name: 'Core Platform Web', desc: 'Internal dashboard, API layer & workflow engine', tag: 'ACTIVE', meta: 'Overview · Workboard · GitHub' },
                      { name: 'Mobile Companion App', desc: 'Flutter client connected to shared AI & auth APIs', tag: 'ACTIVE', meta: 'Tasks · Biometrics · Alerts' },
                      { name: 'Client Delivery Portal', desc: 'Approval-gated milestone timeline & deliverables', tag: 'PORTAL', meta: 'Milestones · Updates · Links' },
                    ].map((p) => (
                      <div key={p.name} className="lp-pv-project-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-1)' }}>{p.name}</span>
                          <span className="lp-pv-chip">{p.tag}</span>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 }}>{p.desc}</p>
                        <div className="lp-pv-progress-track" aria-hidden="true">
                          <div className="lp-pv-progress-fill" />
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <GitBranch size={12} /> {p.meta}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'kanban' && (
                <>
                  <div className="lp-pv-header-bar">
                    <div>
                      <div className="lp-pv-title">Workboard Workflow</div>
                      <div className="lp-pv-sub">Illustrative tasks showing ticket IDs, priorities, and module organization</div>
                    </div>
                    <span className="lp-status lp-status-available">Drag &amp; Drop</span>
                  </div>

                  <div className="lp-preview-kanban">
                    {KANBAN_COLUMNS.map((col) => (
                      <div key={col.id} className="lp-preview-col">
                        <div className="lp-pv-col-head">
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 7, height: 7, borderRadius: '50%', background: col.dot }} />
                            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>{col.label}</span>
                          </span>
                          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>{col.tasks.length}</span>
                        </div>
                        {col.tasks.map((task) => (
                          <div key={task.id} className="lp-pv-task" style={{ borderLeftColor: task.priority }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                              <span className="mono" style={{ fontSize: 10, color: 'var(--text-3)' }}>{task.id}</span>
                              <span className="lp-pv-chip" style={{ fontSize: 9.5, padding: '1px 6px' }}>{task.module}</span>
                            </div>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-1)', lineHeight: 1.38 }}>
                              {task.title}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'team' && (
                <>
                  <div className="lp-pv-header-bar">
                    <div>
                      <div className="lp-pv-title">Organisation &amp; Project Access</div>
                      <div className="lp-pv-sub">Organisation roles remain separate from project-level permissions and client accounts</div>
                    </div>
                    <span className="lp-status lp-status-available">RBAC</span>
                  </div>

                  <div className="lp-pv-panel">
                    {[
                      { role: 'Organisation Owner', scope: 'Full workspace settings, admins & membership control', badge: 'owner' },
                      { role: 'Organisation Admin', scope: 'Manage projects, teams, invitations, join requests & clients', badge: 'admin' },
                      { role: 'Project Manager', scope: 'Create/assign tasks, meetings & submit progress updates', badge: 'task_assigner' },
                      { role: 'Developer / Member', scope: 'Execute tasks, chat & link GitHub/VS Code activity', badge: 'member' },
                      { role: 'Internal Viewer', scope: 'Read-only access to permitted internal views', badge: 'viewer' },
                    ].map((row) => (
                      <div key={row.badge} className="lp-pv-member-row">
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>{row.role}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{row.scope}</div>
                        </div>
                        <span className="lp-role-badge">{row.badge}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text-3)' }}>
                    <MessageSquare size={13} style={{ color: 'var(--accent)' }} />
                    <span>No user joins an organisation automatically—membership requires an invitation or Admin approval.</span>
                  </div>
                </>
              )}

              {tab === 'portal' && (
                <>
                  <div className="lp-pv-header-bar">
                    <div>
                      <div className="lp-pv-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Lock size={13} style={{ color: 'var(--accent)' }} /> Read-Only Client Portal
                      </div>
                      <div className="lp-pv-sub">Strictly filtered response showing only Admin-approved project items</div>
                    </div>
                    <span className="lp-pv-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Calendar size={12} /> Delivery Date
                    </span>
                  </div>

                  <div className="lp-preview-lower">
                    <div className="lp-pv-panel">
                      <div className="lp-pv-panel-head">Shared With Client</div>
                      {[
                        { label: 'Weighted completion %', sub: 'Calculated from approved milestones', Icon: CheckCircle2 },
                        { label: 'Milestone schedule & status', sub: 'Completed and upcoming items', Icon: Clock },
                        { label: 'Published progress timeline', sub: 'Edited & approved summaries only', Icon: FileText },
                        { label: 'Approved deliverables', sub: 'Documents & links explicitly released', Icon: Shield },
                      ].map(({ label, sub, Icon }) => (
                        <div key={label} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                          <Icon size={14} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-1)' }}>{label}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{sub}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="lp-pv-panel">
                      <div className="lp-pv-panel-head">Kept Strictly Private</div>
                      {[
                        'Internal tasks & descriptions',
                        'Developer chat & discussions',
                        'Private meeting notes',
                        'GitHub diffs & source code',
                        'Employee & performance records',
                        'Other organisations & clients',
                      ].map((item) => (
                        <div key={item} style={{ fontSize: 12, color: 'var(--text-2)', padding: '7px 10px', borderRadius: 8, background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                          ✕ {item}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
