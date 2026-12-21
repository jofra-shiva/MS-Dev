'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  FolderKanban,
  ListChecks,
  MessageSquare,
  Sparkles,
  GitBranch,
  BarChart3,
  ShieldCheck,
  UserCog,
  Terminal,
  Eye,
  KeyRound,
  Lock,
  Server,
  Database,
  Check,
  UserPlus,
  Smartphone,
  Monitor,
  CheckCircle2,
  Clock,
  FileCheck2,
  CalendarClock,
} from 'lucide-react';
import LandingNavbar from './LandingNavbar';
import DashboardPreview from './DashboardPreview';
import AmbientCursorField from './AmbientCursorField';
import ScrollProductShowcase from './ScrollProductShowcase';

const REVEAL = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.14 as const },
  transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};

type FeatureStatus = 'available' | 'partial' | 'upcoming';

const STATUS_LABEL: Record<FeatureStatus, string> = {
  available: 'Available',
  partial: 'Partial',
  upcoming: 'Upcoming',
};

const CONNECTED_MODULES: Array<{
  id: string;
  label: string;
  title: string;
  status: FeatureStatus;
  summary: string;
  points: string[];
  Icon: typeof FolderKanban;
}> = [
  {
    id: 'projects',
    label: 'Projects',
    title: 'Structured project delivery',
    status: 'available',
    summary:
      'Create projects with custom ticket prefixes, modules, status tracking, live URLs, team invitations, and confirmation-protected deletion.',
    points: [
      'Separate project-level roles (Admin, Task Assigner, Member, Viewer)',
      'Custom modules and optional client-portal linkage per project',
      'Synchronized across Web dashboard and Flutter mobile app',
    ],
    Icon: FolderKanban,
  },
  {
    id: 'tasks',
    label: 'Tasks',
    title: 'Workboard and spreadsheet precision',
    status: 'available',
    summary:
      'Switch between drag-and-drop Workboard columns and an AG Grid tracker with priorities, due dates, tags, attachments, and move approvals.',
    points: [
      'Automated transactional email alerts on task lifecycle events',
      'Server-side recipient lookup with retry and duplicate prevention',
      'Ticket-based workflows keeping status transitions auditable',
    ],
    Icon: ListChecks,
  },
  {
    id: 'team',
    label: 'Team',
    title: 'Real-time collaboration inside your workspace',
    status: 'available',
    summary:
      'Keep discussions connected to work with direct and group project chats, system event messages, threaded comments, and notifications.',
    points: [
      'Project-scoped conversations created directly for active teams',
      'In-app notifications paired with email updates',
      'Meeting scheduling linked directly to project tasks',
    ],
    Icon: MessageSquare,
  },
  {
    id: 'ai',
    label: 'AI',
    title: 'Practical, server-side AI assistance',
    status: 'available',
    summary:
      'Turn natural-language prompts in English, Tamil, or Tanglish into structured, Zod-validated tasks through one shared backend endpoint.',
    points: [
      'Shared /api/ai-task service used by both Web and Flutter',
      'Free-tier provider support with fallbacks, timeouts & usage logging',
      'Grounding checks against real project members and meetings',
    ],
    Icon: Sparkles,
  },
  {
    id: 'github',
    label: 'GitHub',
    title: 'Commit verification tied back to tasks',
    status: 'available',
    summary:
      'Connect repositories via HMAC-verified webhooks to match incoming commits to open tasks using ticket IDs and commit heuristics.',
    points: [
      'Verified webhook signatures before event ingestion',
      'Links commit metadata directly to matching project work',
      'Pairs with the VS Code extension for editing activity context',
    ],
    Icon: GitBranch,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    title: 'Clear completion and activity visibility',
    status: 'partial',
    summary:
      'Inspect task completion by status, priority, module, assignee, and GitHub-verified activity. Predictive delay and overload risk scoring are planned.',
    points: [
      'Available: Completion charts, module progress & GitHub verification counts',
      'Upcoming: Predictive sprint delay & workload risk alerts',
      'Strictly internal—never leaked into client-facing views',
    ],
    Icon: BarChart3,
  },
];

const ROLE_SHOWCASE = [
  {
    title: 'Organisation Owner & Admin',
    badge: 'owner / admin',
    description:
      'Hold central control over organisation details, administrators, team invitations, join-request approvals, client access, and publishing.',
    Icon: ShieldCheck,
    points: [
      'Configure organisation workspace & access policies',
      'Invite members and approve or reject join requests',
      'Approve, edit, or publish client-facing updates',
    ],
  },
  {
    title: 'Project Manager',
    badge: 'task_assigner',
    description:
      'Coordinate delivery across projects without granting unrestricted global organisation control.',
    Icon: UserCog,
    points: [
      'Create and assign tasks across modules & meetings',
      'Track deadlines, status flow, and team progress',
      'Submit milestone reviews for Admin approval',
    ],
  },
  {
    title: 'Developer / Member',
    badge: 'member',
    description:
      'Focus on shipping assigned engineering work across Web, Flutter mobile, GitHub, and VS Code.',
    Icon: Terminal,
    points: [
      'Update assigned tasks on Workboard or Tracker',
      'Collaborate in project chats and task comments',
      'Submit work summaries without self-publishing to clients',
    ],
  },
  {
    title: 'Client',
    badge: 'client (read-only)',
    description:
      'Access a completely separate, read-only Client Portal displaying only explicitly approved progress.',
    Icon: Eye,
    points: [
      'Track overall completion % and approved milestones',
      'Check expected delivery dates and released deliverables',
      'Never see internal tasks, code, chats, or analytics',
    ],
  },
];

const AI_ITEMS: Array<{ title: string; status: FeatureStatus; description: string }> = [
  {
    title: 'AI-Assisted Task Creation',
    status: 'available',
    description:
      'Drafts structured task titles, descriptions, types, priorities, modules, tags, and due dates from casual prompts across Web and Flutter.',
  },
  {
    title: 'GitHub Commit Analysis & Verification',
    status: 'available',
    description:
      'Matches incoming commits to open tasks using ticket references, file paths, and commit message semantics.',
  },
  {
    title: 'Meeting-Linked Task Extraction',
    status: 'partial',
    description:
      'Tasks can be linked to scheduled meetings and AI matches recent meeting names. Full transcript-to-multi-task extraction is upcoming.',
  },
  {
    title: 'Skill-Based Developer Assignment',
    status: 'upcoming',
    description:
      'Currently matches teammates explicitly mentioned in prompts. Automated skill-matrix assignment recommendations are planned.',
  },
  {
    title: 'Sprint Delay & Workload Risk Insights',
    status: 'upcoming',
    description:
      'Predictive scoring for sprint delays and developer workload risk is planned and not yet enabled in production.',
  },
];

const SECURITY_CONTROLS = [
  {
    title: 'Authentication',
    description: 'Google Sign-In and Firebase ID token verification for both web sessions and mobile API requests.',
    Icon: ShieldCheck,
  },
  {
    title: 'Role-Based Access Control',
    description: 'Separate organisation roles, project-level roles, and read-only Client Portal boundaries enforced server-side.',
    Icon: UserCog,
  },
  {
    title: 'Organisation Data Isolation',
    description: 'Strict membership verification on every organisation API route and Firestore rule—no cross-org data leaks.',
    Icon: Building2,
  },
  {
    title: 'Secure Client Access',
    description: 'Expiring, revocable client access tokens stored only as SHA-256 hashes with timing-safe verification.',
    Icon: KeyRound,
  },
  {
    title: 'Server-Side Validation',
    description: 'Zod schema validation on API payloads and AI outputs, rate limiting, and secret-only server environment keys.',
    Icon: Server,
  },
  {
    title: 'Audit Logging',
    description: 'Append-only server audit logs for organisation, client portal, milestone, approval, and token actions.',
    Icon: Database,
  },
];

export default function LandingPage() {
  const [activeModuleId, setActiveModuleId] = useState<string>(CONNECTED_MODULES[0].id);
  const activeModule = CONNECTED_MODULES.find((m) => m.id === activeModuleId) || CONNECTED_MODULES[0];
  const currentYear = new Date().getFullYear();

  return (
    <div className="lp-page">
      <LandingNavbar />

      <main>
        {/* ── 1. HERO ── */}
        <section id="home" className="lp-hero">
          <AmbientCursorField />

          <div className="lp-container">
            <motion.div
              className="lp-hero-content"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="lp-eyebrow">MSDEV · YOUR ORGANISATION WORKSPACE</div>

              <h1 className="lp-hero-title">
                Your Team. Your Projects.{' '}
                <span className="lp-hero-accent">One Workspace.</span>
              </h1>

              <p className="lp-hero-subheading">
                Everything Connected. Everyone Aligned.
              </p>

              <p className="lp-hero-description">
                Bring your organisation, people, projects and client delivery together in one
                intelligent workspace. Manage work, collaborate with your team and deliver with
                confidence.
              </p>

              <div className="lp-hero-actions">
                <Link href="/login?next=/onboarding" className="lp-btn-primary lp-btn-lg">
                  Create Your Workspace
                  <ArrowRight size={17} />
                </Link>
                <a href="#platform" className="lp-btn-secondary lp-btn-lg">
                  Explore Platform
                </a>
                <Link href="/login" className="lp-text-link">
                  Sign In
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              <DashboardPreview />
            </motion.div>
          </div>
        </section>

        {/* ── 2. ORGANISATION WORKSPACE ── */}
        <section id="organisation" className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-section-header left" {...REVEAL}>
              <div className="lp-eyebrow">Organisation-First Architecture</div>
              <h2 className="lp-section-title">Built for independent organisations, not just task lists.</h2>
              <p className="lp-section-subtitle">
                Every company operates inside its own workspace—managing people, permissions,
                projects, and clients with clear isolation and approval-based membership.
              </p>
            </motion.div>

            <div className="lp-org-pillars">
              {[
                {
                  num: '01',
                  title: 'Create a New Organisation',
                  description:
                    'Sign in, enter your organisation name and industry, and launch your workspace immediately. The creator becomes the Organisation Owner.',
                  Icon: Building2,
                },
                {
                  num: '02',
                  title: 'Join With Approval',
                  description:
                    'Team members join only through an Admin-issued invitation or an approved join request—never automatically on sign-up.',
                  Icon: UserPlus,
                },
                {
                  num: '03',
                  title: 'Control Everything Centrally',
                  description:
                    'Owners and Admins manage members, assign roles, link projects, oversee clients, and decide exactly what gets published externally.',
                  Icon: ShieldCheck,
                },
              ].map(({ num, title, description, Icon }) => (
                <motion.article key={num} className="lp-pillar" {...REVEAL}>
                  <div className="lp-pillar-top">
                    <span className="lp-icon-box">
                      <Icon size={18} />
                    </span>
                    <span className="mono lp-pillar-num">{num}</span>
                  </div>
                  <h3 className="lp-pillar-title">{title}</h3>
                  <p className="lp-pillar-desc">{description}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* ── 3. CONNECTED PLATFORM (Interactive Showcase) ── */}
        <section id="platform" className="lp-section lp-section-alt">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">Connected Platform</div>
              <h2 className="lp-section-title">Six connected capabilities. Zero clutter.</h2>
              <p className="lp-section-subtitle">
                Explore how MSDev links project planning, execution, collaboration, AI, GitHub, and analytics inside your organisation.
              </p>
            </motion.div>

            <div className="lp-platform-shell">
              <div className="lp-platform-tabs" role="tablist" aria-label="Platform capabilities">
                {CONNECTED_MODULES.map((mod) => {
                  const active = mod.id === activeModuleId;
                  const ModIcon = mod.Icon;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`lp-platform-tab${active ? ' active' : ''}`}
                      onClick={() => setActiveModuleId(mod.id)}
                    >
                      <ModIcon size={16} />
                      <span>{mod.label}</span>
                      {active && (
                        <motion.span
                          layoutId="lp-platform-indicator"
                          className="lp-platform-indicator"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="lp-platform-panel">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeModule.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="lp-platform-content"
                  >
                    <div className="lp-platform-copy">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className="lp-icon-box">
                          <activeModule.Icon size={19} />
                        </span>
                        <span className={`lp-status lp-status-${activeModule.status}`}>
                          {STATUS_LABEL[activeModule.status]}
                        </span>
                      </div>
                      <h3 className="lp-platform-title">{activeModule.title}</h3>
                      <p className="lp-platform-summary">{activeModule.summary}</p>
                    </div>

                    <ul className="lp-platform-points">
                      {activeModule.points.map((pt) => (
                        <li key={pt}>
                          <Check size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        {/* ── 4. DESIGNED FOR EVERY ROLE ── */}
        <section id="solutions" className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">Designed for Every Role</div>
              <h2 className="lp-section-title">Clear boundaries across every seat</h2>
              <p className="lp-section-subtitle">
                Organisation roles and project roles stay cleanly separated—and an internal read-only{' '}
                <span className="mono">viewer</span> role is supported for non-editing stakeholders.
              </p>
            </motion.div>

            <div className="lp-roles-grid">
              {ROLE_SHOWCASE.map(({ title, badge, description, Icon, points }) => (
                <motion.article key={badge} className="lp-role-card" {...REVEAL}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span className="lp-icon-box">
                      <Icon size={18} />
                    </span>
                    <span className="lp-role-badge">{badge}</span>
                  </div>
                  <div>
                    <h3 className="lp-role-title">{title}</h3>
                    <p className="lp-role-desc">{description}</p>
                  </div>
                  <ul className="lp-role-list">
                    {points.map((p) => (
                      <li key={p}>
                        <Check size={14} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* ── 5. AI-POWERED PRODUCTIVITY ── */}
        <section id="ai" className="lp-section lp-section-alt">
          <div className="lp-container">
            <div className="lp-split-section">
              <motion.div className="lp-split-intro" {...REVEAL}>
                <div className="lp-eyebrow">AI-Powered Productivity</div>
                <h2 className="lp-section-title">Honest AI capabilities built for real teams.</h2>
                <p className="lp-section-subtitle">
                  Every AI capability runs server-side with Zod validation, timeouts, and usage
                  logging. We label what ships today, what is partial, and what is still upcoming.
                </p>
              </motion.div>

              <div className="lp-ai-list">
                {AI_ITEMS.map((item) => (
                  <motion.div key={item.title} className="lp-ai-row" {...REVEAL}>
                    <div className="lp-ai-row-head">
                      <h3>{item.title}</h3>
                      <span className={`lp-status lp-status-${item.status}`}>
                        {STATUS_LABEL[item.status]}
                      </span>
                    </div>
                    <p>{item.description}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── 6. CLIENT PORTAL ── */}
        <section id="client-portal" className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">Client Portal</div>
              <h2 className="lp-section-title">Share progress clearly. Keep operations private.</h2>
              <p className="lp-section-subtitle">
                Publish approved milestones, delivery dates, and deliverables to a dedicated
                read-only portal without exposing internal team activity or source code.
              </p>
            </motion.div>

            <div className="lp-portal-compare">
              <motion.div className="lp-portal-box allowed" {...REVEAL}>
                <div className="lp-portal-box-head">
                  <CheckCircle2 size={18} style={{ color: 'var(--accent)' }} />
                  <h3>Approved for Clients</h3>
                </div>
                <ul className="lp-portal-list">
                  <li><Clock size={15} /> Project status &amp; weighted completion percentage</li>
                  <li><CalendarClock size={15} /> Completed, upcoming &amp; expected delivery dates</li>
                  <li><FileCheck2 size={15} /> Admin-approved progress updates &amp; deliverables</li>
                  <li><KeyRound size={15} /> Expiring, revocable project-specific access links</li>
                </ul>
              </motion.div>

              <motion.div className="lp-portal-box private" {...REVEAL}>
                <div className="lp-portal-box-head">
                  <Lock size={18} style={{ color: 'var(--text-3)' }} />
                  <h3>Always Kept Internal</h3>
                </div>
                <ul className="lp-portal-list">
                  <li><span className="lp-x-mark">✕</span> Internal tasks, subtasks &amp; developer discussions</li>
                  <li><span className="lp-x-mark">✕</span> Private meeting notes &amp; internal reports</li>
                  <li><span className="lp-x-mark">✕</span> GitHub commit diffs, branches &amp; source code</li>
                  <li><span className="lp-x-mark">✕</span> Employee details, analytics &amp; other clients&apos; data</li>
                </ul>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ── 7. INTERACTIVE SCROLL-DRIVEN PRODUCT SHOWCASE ── */}
        <ScrollProductShowcase />

        {/* ── 8. SECURITY ── */}
        <section id="security" className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-section-header left" {...REVEAL}>
              <div className="lp-eyebrow">Security</div>
              <h2 className="lp-section-title">Verified controls across every boundary.</h2>
              <p className="lp-section-subtitle">
                Only implemented safeguards are listed here—backed by Firebase Auth, server-side
                Admin SDK routes, Zod validation, and strict Firestore rules.
              </p>
            </motion.div>

            <div className="lp-security-grid">
              {SECURITY_CONTROLS.map(({ title, description, Icon }) => (
                <motion.div key={title} className="lp-security-item" {...REVEAL}>
                  <span className="lp-icon-box">
                    <Icon size={18} />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 9. FINAL CTA ── */}
        <section className="lp-section lp-section-alt">
          <div className="lp-container">
            <motion.div className="lp-cta-card" {...REVEAL}>
              <h2 className="lp-cta-title">Your Organisation Deserves a Better Workspace.</h2>
              <p className="lp-cta-desc">
                Bring your team and projects together with MSDev.
              </p>
              <div className="lp-hero-actions" style={{ marginBottom: 0 }}>
                <Link href="/login?next=/onboarding" className="lp-btn-primary lp-btn-lg">
                  Create Your Workspace
                  <ArrowRight size={17} />
                </Link>
                <Link href="/login" className="lp-btn-secondary lp-btn-lg">
                  Sign In
                </Link>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* ── FOOTER ── */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div style={{ maxWidth: 340 }}>
              <Link href="#home" className="lp-brand">
                <span className="lp-brand-logo">
                  <img src="/logo.png" alt="MSDev logo" width={30} height={30} />
                </span>
                <span className="lp-brand-name">MSDev</span>
              </Link>
              <p style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-2)', marginTop: 14 }}>
                Organisation-first project and team management connecting people, engineering
                delivery, AI-assisted task creation, GitHub insights, and client portals.
              </p>
            </div>

            <div>
              <h3 className="lp-footer-heading">Platform</h3>
              <ul className="lp-footer-links">
                <li><Link href="/features">All Features</Link></li>
                <li><Link href="/features/project-management">Project Management</Link></li>
                <li><Link href="/features/task-management">Task Management &amp; Workboard</Link></li>
                <li><Link href="/features/ai-task-creation">AI Task Creation</Link></li>
                <li><Link href="/features/github-integration">GitHub Integration</Link></li>
                <li><Link href="/features/client-portal">Client Portal</Link></li>
                <li><Link href="/features/analytics">Progress &amp; Analytics</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="lp-footer-heading">Resources</h3>
              <ul className="lp-footer-links">
                <li><a href="#solutions">Solutions &amp; Roles</a></li>
                <li><a href="#how-it-works">How It Works</a></li>
                <li><a href="#security">Security</a></li>
                <li><Link href="/login">Sign In</Link></li>
                <li><Link href="/login?next=/onboarding">Create Workspace</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="lp-footer-heading">Apps &amp; Downloads</h3>
              <ul className="lp-footer-links">
                <li>
                  <Link href="/download">Download Center</Link>
                </li>
                <li>
                  <a href="/msdev.apk" download style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Smartphone size={14} /> Android App (APK)
                  </a>
                </li>
                <li>
                  <a href="/msdev-tasks-1.0.4.vsix" download style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Monitor size={14} /> VS Code Extension (.vsix)
                  </a>
                </li>
                <li>
                  <a href="https://msdev-eight.vercel.app" target="_blank" rel="noopener noreferrer">
                    Open Web App
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <span>© {currentYear} MSDev. All rights reserved.</span>
            <span style={{ display: 'inline-flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <Link href="/privacy" style={{ color: 'var(--text-3)', textDecoration: 'none' }}>Privacy Policy</Link>
              <Link href="/terms" style={{ color: 'var(--text-3)', textDecoration: 'none' }}>Terms of Service</Link>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
