'use client';

import { useState } from 'react';
import {
  LayoutGrid,
  FolderKanban,
  MessageSquare,
  GitBranch,
  CheckCircle2,
  ListTodo,
  Kanban,
  Shield,
  Users,
  Lock,
  Calendar,
  FileText,
  Clock,
} from 'lucide-react';

type PreviewTab = 'workspace' | 'kanban' | 'portal';

const KANBAN_COLUMNS = [
  {
    id: 'pending',
    label: 'Pending',
    color: '#64748b',
    tasks: [
      { id: 'TASK-01', title: 'Draft milestone schedule', module: 'Planning', priority: 'medium' },
      { id: 'TASK-02', title: 'Prepare review checklist', module: 'QA', priority: 'low' },
    ],
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    color: '#f59e0b',
    tasks: [
      { id: 'TASK-03', title: 'Build API validation schema', module: 'Backend', priority: 'high' },
    ],
  },
  {
    id: 'testing',
    label: 'Testing',
    color: '#3b82f6',
    tasks: [
      { id: 'TASK-04', title: 'Verify webhook signature check', module: 'GitHub', priority: 'medium' },
    ],
  },
  {
    id: 'completed',
    label: 'Completed',
    color: '#10b981',
    tasks: [
      { id: 'TASK-05', title: 'Configure role permissions', module: 'Security', priority: 'high' },
    ],
  },
];

const PRIORITY_BORDER: Record<string, string> = {
  low: '#475569',
  medium: '#3b82f6',
  high: '#f59e0b',
  urgent: '#ef4444',
};

interface DashboardPreviewProps {
  initialTab?: PreviewTab;
  showTabs?: boolean;
}

export default function DashboardPreview({ initialTab = 'workspace', showTabs = true }: DashboardPreviewProps) {
  const [tab, setTab] = useState<PreviewTab>(initialTab);

  const labelByTab: Record<PreviewTab, string> = {
    workspace: 'Internal Workspace Preview (Illustrative)',
    kanban: 'Kanban Board Preview (Illustrative)',
    portal: 'Read-Only Client Portal Preview (Illustrative)',
  };

  return (
    <div className="lp-preview-shell">
      <div className="lp-preview-chrome">
        <div className="lp-preview-dots" aria-hidden="true">
          <span className="lp-preview-dot" />
          <span className="lp-preview-dot" />
          <span className="lp-preview-dot" />
        </div>

        <div className="lp-preview-address">{labelByTab[tab]}</div>

        {showTabs ? (
          <div className="lp-preview-tabs" role="tablist" aria-label="MSDev interface previews">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'workspace'}
              className={`lp-preview-tab${tab === 'workspace' ? ' active' : ''}`}
              onClick={() => setTab('workspace')}
            >
              <LayoutGrid size={13} />
              Workspace
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'kanban'}
              className={`lp-preview-tab${tab === 'kanban' ? ' active' : ''}`}
              onClick={() => setTab('kanban')}
            >
              <Kanban size={13} />
              Kanban
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'portal'}
              className={`lp-preview-tab${tab === 'portal' ? ' active' : ''}`}
              onClick={() => setTab('portal')}
            >
              <Shield size={13} />
              Client Portal
            </button>
          </div>
        ) : (
          <span className="lp-status lp-status-upcoming" style={{ textTransform: 'none', fontWeight: 600 }}>
            Static preview
          </span>
        )}
      </div>

      <div className="lp-preview-app">
        <aside className="lp-preview-sidebar" aria-hidden="true">
          <div className="lp-preview-sidebar-brand">
            <img
              src="/logo.png"
              alt=""
              width={24}
              height={24}
              style={{ borderRadius: 6, objectFit: 'cover', display: 'block' }}
            />
            <span>MS Dev</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div className={`lp-preview-sidebar-item${tab === 'workspace' ? ' active' : ''}`}>
              <LayoutGrid size={14} />
              <span>Dashboard</span>
            </div>
            <div className={`lp-preview-sidebar-item${tab === 'kanban' ? ' active' : ''}`}>
              <FolderKanban size={14} />
              <span>Projects</span>
            </div>
            <div className="lp-preview-sidebar-item">
              <MessageSquare size={14} />
              <span>Messages</span>
            </div>
            <div className={`lp-preview-sidebar-item${tab === 'portal' ? ' active' : ''}`}>
              <Users size={14} />
              <span>Clients</span>
            </div>
          </div>

          <div
            style={{
              marginTop: 'auto',
              padding: '10px',
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              fontSize: 11,
              color: 'var(--text-3)',
              lineHeight: 1.4,
            }}
          >
            Role-based separation between internal operations and read-only client portals.
          </div>
        </aside>

        <div className="lp-preview-main">
          {tab === 'workspace' && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '14px 18px',
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  flexWrap: 'wrap',
                  textAlign: 'left',
                }}
              >
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-1)' }}>
                    Internal Company Workspace
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>
                    Layout preview of projects, tasks, GitHub verification, and team modules
                  </div>
                </div>
                <span className="lp-status lp-status-available">Available</span>
              </div>

              <div className="lp-preview-stats">
                {[
                  { label: 'Projects', note: 'Custom prefixes & modules', color: '#06b6d4', Icon: FolderKanban },
                  { label: 'Tasks', note: 'Kanban + Tracker views', color: '#8b5cf6', Icon: ListTodo },
                  { label: 'GitHub', note: 'Commit matching & webhooks', color: '#10b981', Icon: GitBranch },
                  { label: 'Client Portal', note: 'Approval-gated sharing', color: '#f59e0b', Icon: CheckCircle2 },
                ].map(({ label, note, color, Icon }) => (
                  <div
                    key={label}
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      padding: '14px',
                      textAlign: 'left',
                    }}
                  >
                    <span
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 8,
                        background: `${color}1a`,
                        color,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 10,
                      }}
                    >
                      <Icon size={15} />
                    </span>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>{label}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 4, lineHeight: 1.4 }}>{note}</div>
                  </div>
                ))}
              </div>

              <div className="lp-preview-lower">
                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 15,
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>Project Tabs</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {['Overview', 'Kanban', 'Tracker', 'Analytics', 'Activity', 'Meetings', 'GitHub', 'Client Portal', 'Settings'].map((name) => (
                      <span
                        key={name}
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: name === 'Client Portal' ? 'var(--accent)' : 'var(--text-2)',
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-subtle)',
                          padding: '5px 10px',
                          borderRadius: 8,
                        }}
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.5, marginTop: 4 }}>
                    Every internal module stays isolated from the client-facing portal. Clients only see
                    milestones, updates, and deliverables explicitly approved and published by an Admin.
                  </p>
                </div>

                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 15,
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>Connected Clients</div>
                  {[
                    { name: 'Next.js Web Workspace', desc: 'Dashboard, Kanban, Tracker, Analytics, Admin Portal' },
                    { name: 'Flutter Mobile App', desc: 'Android APK with biometric login & shared AI API' },
                    { name: 'VS Code Extension', desc: 'Branch & file edit activity tracking' },
                  ].map((item) => (
                    <div
                      key={item.name}
                      style={{
                        padding: '9px 11px',
                        borderRadius: 9,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>{item.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>{item.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'kanban' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-1)' }}>Kanban Board Structure</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>Illustrative tasks showing ticket IDs, priorities, and module tags</div>
                </div>
                <span className="lp-status lp-status-available">Drag & Drop</span>
              </div>

              <div className="lp-preview-kanban">
                {KANBAN_COLUMNS.map((col) => (
                  <div key={col.id} className="lp-preview-col">
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingBottom: 8,
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: col.color }} />
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>{col.label}</span>
                      </div>
                      <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>
                        {col.tasks.length}
                      </span>
                    </div>

                    {col.tasks.map((task) => (
                      <div
                        key={task.id}
                        style={{
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border)',
                          borderLeft: `3px solid ${PRIORITY_BORDER[task.priority]}`,
                          borderRadius: 8,
                          padding: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span className="mono" style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-3)' }}>
                            {task.id}
                          </span>
                          <span
                            style={{
                              fontSize: 9.5,
                              fontWeight: 600,
                              color: 'var(--text-2)',
                              background: 'var(--bg-card)',
                              border: '1px solid var(--border-subtle)',
                              padding: '1px 6px',
                              borderRadius: 4,
                            }}
                          >
                            {task.module}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-1)', lineHeight: 1.38 }}>
                          {task.title}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'portal' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 16,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>
                    <Lock size={12} /> Read-Only Approved Client View
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-1)' }}>Example Client Project</div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>
                    Only Admin-approved descriptions, milestones, timeline updates, and deliverables are shown.
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', padding: '7px 11px', borderRadius: 8 }}>
                  <Calendar size={13} /> Target delivery date
                </div>
              </div>

              <div className="lp-preview-lower">
                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-1)' }}>Visible to Clients</div>
                  {[
                    { label: 'Overall completion percentage', detail: 'Weighted formula from approved milestones only', Icon: CheckCircle2 },
                    { label: 'Milestone statuses & dates', detail: 'Completed and upcoming approved milestones', Icon: Clock },
                    { label: 'Approved progress timeline', detail: 'Published client-facing summaries only', Icon: FileText },
                    { label: 'Approved deliverables', detail: 'Documents & links explicitly marked visible', Icon: Shield },
                  ].map(({ label, detail, Icon }) => (
                    <div key={label} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 9, padding: 10 }}>
                      <Icon size={14} style={{ color: 'var(--success)', flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>{label}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{detail}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-1)' }}>Always Excluded</div>
                  {[
                    'Internal task descriptions',
                    'Team chat & discussions',
                    'Private meeting notes',
                    'GitHub commit diffs & source code',
                    'Developer performance metrics',
                    'Internal audit logs & notes',
                  ].map((item) => (
                    <div key={item} style={{ fontSize: 12, color: 'var(--text-2)', padding: '7px 10px', borderRadius: 8, background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                      ✕ {item}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
