'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  FolderKanban,
  ListChecks,
  MessageSquare,
  Sparkles,
  CalendarClock,
  UserCheck,
  GitBranch,
  BarChart3,
  Shield,
  Mail,
  Lock,
  Check,
  KeyRound,
  FileCheck2,
  ClipboardCheck,
  FileText,
  Server,
  ShieldCheck,
  UserCog,
  Terminal,
  Eye,
  Database,
  Globe,
  Smartphone,
  Monitor,
  Bell,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import LandingNavbar from './LandingNavbar';
import DashboardPreview from './DashboardPreview';

const REVEAL = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.12 as const },
  transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};

type FeatureStatus = 'available' | 'partial' | 'upcoming';

const STATUS_LABEL: Record<FeatureStatus, string> = {
  available: 'Available',
  partial: 'Partial',
  upcoming: 'Upcoming',
};

const PLATFORM_MODULES: Array<{
  title: string;
  status: FeatureStatus;
  description: string;
  Icon: typeof FolderKanban;
}> = [
  {
    title: 'Project Management',
    status: 'available',
    description:
      'Create projects with custom prefixes, modules, status tracking, live URLs, email invitations, and Admin confirmation-protected deletion.',
    Icon: FolderKanban,
  },
  {
    title: 'Task Management',
    status: 'available',
    description:
      'Drag-and-drop Kanban board and AG Grid spreadsheet tracker with ticket IDs, priorities, due dates, tags, attachments, and move approvals.',
    Icon: ListChecks,
  },
  {
    title: 'Team Collaboration',
    status: 'available',
    description:
      'Real-time direct and group chat, system event messages, threaded task comments, and in-app notifications synced across clients.',
    Icon: MessageSquare,
  },
  {
    title: 'AI Task Creation',
    status: 'available',
    description:
      'Shared backend AI service for Web and Flutter converting casual English, Tamil, or Tanglish input into Zod-validated structured tasks.',
    Icon: Sparkles,
  },
  {
    title: 'Meeting-to-Tasks',
    status: 'partial',
    description:
      'Schedule project meetings, link tasks to meetings, and let AI match recent meeting names. Full transcript-to-multi-task extraction is planned.',
    Icon: CalendarClock,
  },
  {
    title: 'Smart Developer Assignment',
    status: 'upcoming',
    description:
      'AI currently matches member names mentioned in task prompts. Automated skill-based developer assignment recommendations are planned.',
    Icon: UserCheck,
  },
  {
    title: 'GitHub Commit Verification',
    status: 'available',
    description:
      'HMAC-verified GitHub webhooks match commits to open tasks using ticket IDs and AI heuristics, reflected in Analytics verification summaries.',
    Icon: GitBranch,
  },
  {
    title: 'Sprint Delay & Workload Risk Analytics',
    status: 'upcoming',
    description:
      'Current analytics cover status, priority, module, and assignee completion charts. Predictive delay and workload risk insights are planned.',
    Icon: BarChart3,
  },
  {
    title: 'Client Portal',
    status: 'available',
    description:
      'Dedicated read-only client portal with weighted milestones, approval-gated progress publishing, approved deliverables, and revocable access links.',
    Icon: Shield,
  },
  {
    title: 'Email Notifications',
    status: 'available',
    description:
      'Automated transactional emails with HTML and plain-text templates, retries, duplicate prevention, and delivery logging across task lifecycle events.',
    Icon: Mail,
  },
];

const AI_CAPABILITIES: Array<{
  title: string;
  status: FeatureStatus;
  description: string;
}> = [
  {
    title: 'AI-Assisted Task Creation',
    status: 'available',
    description:
      'Converts natural-language prompts (including Tamil, Tanglish, and English) into structured titles, descriptions, types, priorities, modules, due dates, and tags via a shared server-side endpoint for Web and Flutter.',
  },
  {
    title: 'GitHub Commit Analysis & Verification',
    status: 'available',
    description:
      'Matches incoming repository commits to open project tasks by ticket ID, changed file paths, and commit message semantics to link commit-backed completion state.',
  },
  {
    title: 'Meeting-Linked Task Extraction',
    status: 'partial',
    description:
      'AI Task Creation can associate a drafted task with a recent project meeting when mentioned. Automated multi-task generation from full meeting transcripts is upcoming.',
  },
  {
    title: 'Skill-Based Developer Assignment',
    status: 'upcoming',
    description:
      'Today, explicitly named members in a prompt are matched to project teammates. Automated skill-matrix recommendations are on the roadmap.',
  },
  {
    title: 'Sprint Delay & Workload Risk Insights',
    status: 'upcoming',
    description:
      'Predictive risk scoring for sprint slips and developer overload is planned and not yet enabled in the Analytics view.',
  },
];

const CLIENT_PORTAL_ITEMS = [
  {
    title: 'Secure Project Access',
    description: 'Unique expiring, revocable access links validated server-side, plus optional authenticated client accounts.',
    Icon: KeyRound,
  },
  {
    title: 'Project Progress Overview',
    description: 'Deterministic completion percentage calculated from weighted, Admin-approved milestones—never AI guesses.',
    Icon: BarChart3,
  },
  {
    title: 'Milestone Tracking',
    description: 'Clear view of completed and upcoming approved milestones with target dates and current statuses.',
    Icon: ClipboardCheck,
  },
  {
    title: 'Expected Delivery Dates',
    description: 'Display planned delivery dates only when enabled by the project Admin.',
    Icon: CalendarClock,
  },
  {
    title: 'Approved Deliverables',
    description: 'Share documents, designs, and build links only after explicit Admin approval.',
    Icon: FileCheck2,
  },
  {
    title: 'Strict Visibility Isolation',
    description: 'Internal tasks, discussions, meeting notes, source code, and team analytics are excluded from client responses.',
    Icon: Lock,
  },
];

const EMAIL_EVENTS = [
  { title: 'Task Assignment', detail: 'Emails the assigned developer and sends a creation confirmation to the task creator.', Icon: Mail },
  { title: 'Task Reassignment', detail: 'Notifies the new developer and informs the previous developer they are unassigned.', Icon: UserCheck },
  { title: 'Due-Date Changes', detail: 'Alerts the currently assigned developer whenever a task due date is updated.', Icon: CalendarClock },
  { title: 'Task Completion', detail: 'Notifies relevant project Admins and Task Assigners when work is marked complete.', Icon: Check },
  { title: 'Task Approval', detail: 'Notifies the assigned developer when a move permission or task action is approved.', Icon: FileCheck2 },
  { title: 'Overdue Task Alerts', detail: 'Daily deduplicated overdue reminder job alerting the assignee and project leadership.', Icon: AlertTriangle },
];

const SECURITY_ITEMS = [
  {
    title: 'Firebase Authentication',
    description: 'Google Sign-In and Firebase ID token verification for both web sessions and mobile API requests.',
    Icon: ShieldCheck,
  },
  {
    title: 'Role-Based Access Control',
    description: 'Enforced project-level roles (Admin, Task Assigner, Member, Viewer, and read-only Client access).',
    Icon: UserCog,
  },
  {
    title: 'Hashed Client Access Tokens',
    description: 'Only SHA-256 hashes are stored server-side. Tokens support expiration, instant revocation, and timing-safe validation.',
    Icon: KeyRound,
  },
  {
    title: 'Server-Side Validation',
    description: 'Zod schema validation on API inputs and AI outputs, plus grounding checks against real project members and meetings.',
    Icon: Server,
  },
  {
    title: 'Protected API Endpoints',
    description: 'Server-side authorization, rate limiting, and secret-only environment configuration—zero AI or email keys in clients.',
    Icon: Lock,
  },
  {
    title: 'Audit Logging & Data Rules',
    description: 'Append-only server audit logs for client portal actions, delivery logs for task emails, and strict Firestore rules.',
    Icon: Database,
  },
];

const WORKFLOW_STEPS = [
  { step: '01', title: 'Create Project', description: 'Set up workspace details, task prefixes, modules, repository links, and optional client linkage.' },
  { step: '02', title: 'Assign Team', description: 'Invite teammates with Admin, Project Manager (Task Assigner), Developer, or Viewer roles.' },
  { step: '03', title: 'Manage Tasks', description: 'Create tickets manually or with AI assistance, organize on Kanban or Tracker, and send automatic emails.' },
  { step: '04', title: 'Track Progress', description: 'Follow commits, VS Code editing activity, status transitions, and completion analytics.' },
  { step: '05', title: 'Review Deliverables', description: 'Inspect submitted progress updates and deliverables before approving client-facing summaries.' },
  { step: '06', title: 'Share with Clients', description: 'Publish approved milestones and updates to the read-only Client Portal using expiring access links.' },
];

const USER_ROLES = [
  {
    name: 'Admin',
    roleKey: 'admin',
    summary: 'Central authority for projects, members, client accounts, approvals, and portal links.',
    Icon: ShieldCheck,
    items: [
      'Create clients, projects, and weighted milestones',
      'Assign managers, developers, and visibility settings',
      'Approve, edit, reject, or publish client updates',
      'Generate and revoke expiring client access links',
    ],
  },
  {
    name: 'Project Manager',
    roleKey: 'task_assigner',
    summary: 'Coordinates sprint execution, assignments, meetings, and progress reporting.',
    Icon: UserCog,
    items: [
      'Create and assign tasks across project modules',
      'Link tasks to meetings and track deadlines',
      'Submit progress updates and deliverables for review',
      'Request milestone status reviews (cannot self-publish)',
    ],
  },
  {
    name: 'Developer',
    roleKey: 'member',
    summary: 'Builds and ships assigned work inside the internal engineering workspace.',
    Icon: Terminal,
    items: [
      'Work on assigned tasks across Kanban and Tracker',
      'Collaborate via chat, comments, and notifications',
      'Sync task progress through GitHub and VS Code',
      'Submit work summaries and deliverables for Admin review',
    ],
  },
  {
    name: 'Client',
    roleKey: 'client (read-only)',
    summary: 'Restricted read-only portal access strictly limited to approved project information.',
    Icon: Eye,
    items: [
      'View project name, approved description, and status',
      'Track overall completion % and approved milestones',
      'See target delivery date and published updates',
      'Download or open Admin-approved deliverables only',
    ],
  },
];

export default function LandingPage() {
  const currentYear = new Date().getFullYear();

  return (
    <div className="lp-page">
      <LandingNavbar />

      <main>
        {/* Hero Section */}
        <section id="home" className="lp-hero">
          <div className="lp-hero-grid-bg" aria-hidden="true" />
          <div className="lp-container">
            <motion.div
              className="lp-hero-content"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="lp-eyebrow">
                <Sparkles size={13} />
                MSDev · Project &amp; Team Management Platform
              </div>

              <h1 className="lp-hero-title">
                Manage Projects Smarter.{' '}
                <span className="lp-hero-accent">Build Faster. Deliver Better.</span>
              </h1>

              <p className="lp-hero-description">
                MSDev brings project management, team collaboration, AI-powered task intelligence,
                GitHub activity insights, and client progress tracking together in one unified
                platform.
              </p>

              <div className="lp-hero-actions">
                <Link href="/login" className="btn btn-primary btn-lg">
                  Get Started
                  <ArrowRight size={17} />
                </Link>
                <a href="#features" className="btn btn-secondary btn-lg">
                  Explore Features
                </a>
                <Link href="/login" className="btn btn-ghost btn-lg">
                  Login
                </Link>
              </div>

              <div className="lp-hero-meta" aria-label="Supported clients">
                <span className="lp-hero-meta-item">
                  <Globe size={14} /> Next.js Web App
                </span>
                <span className="lp-hero-meta-item">
                  <Smartphone size={14} /> Flutter Mobile App
                </span>
                <span className="lp-hero-meta-item">
                  <Monitor size={14} /> VS Code Extension
                </span>
                <span className="lp-hero-meta-item">
                  <GitBranch size={14} /> GitHub Integration
                </span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            >
              <DashboardPreview initialTab="workspace" showTabs />
            </motion.div>
          </div>
        </section>

        {/* Platform Overview */}
        <section id="features" className="lp-section lp-section-alt">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">Platform Overview</div>
              <h2 className="lp-section-title">Ten modules built around accurate delivery status</h2>
              <p className="lp-section-subtitle">
                Each module below is labeled honestly according to what is implemented in the
                MSDev codebase today versus what is still on the roadmap.
              </p>
            </motion.div>

            <div className="lp-features-grid">
              {PLATFORM_MODULES.map(({ title, status, description, Icon }) => (
                <motion.article key={title} className="lp-feature-card" {...REVEAL}>
                  <div className="lp-feature-head">
                    <div className="lp-icon-box">
                      <Icon size={19} />
                    </div>
                    <span className={`lp-status lp-status-${status}`}>
                      {STATUS_LABEL[status]}
                    </span>
                  </div>
                  <h3 className="lp-feature-title">{title}</h3>
                  <p className="lp-feature-desc">{description}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* AI-Powered Intelligence */}
        <section id="ai" className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">AI-Powered Intelligence</div>
              <h2 className="lp-section-title">Practical AI today, transparent roadmap ahead</h2>
              <p className="lp-section-subtitle">
                All AI calls run server-side through a shared backend service with Zod validation,
                free-tier provider support, timeouts, and usage logging.
              </p>
            </motion.div>

            <div className="lp-grid-2">
              {AI_CAPABILITIES.map((item) => (
                <motion.div key={item.title} className="card" {...REVEAL} style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--text-1)' }}>{item.title}</h3>
                    <span className={`lp-status lp-status-${item.status}`}>
                      {STATUS_LABEL[item.status]}
                    </span>
                  </div>
                  <p style={{ fontSize: 14, lineHeight: 1.62, color: 'var(--text-2)' }}>{item.description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Client Portal */}
        <section id="client-portal" className="lp-section lp-section-alt">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">Client Portal</div>
              <h2 className="lp-section-title">A separate, read-only window for client transparency</h2>
              <p className="lp-section-subtitle">
                Clients track approved project progress, milestones, delivery dates, and
                deliverables without ever seeing internal operations or confidential team records.
              </p>
            </motion.div>

            <div className="lp-grid-3">
              {CLIENT_PORTAL_ITEMS.map(({ title, description, Icon }) => (
                <motion.div key={title} className="lp-feature-card" {...REVEAL}>
                  <div className="lp-icon-box">
                    <Icon size={19} />
                  </div>
                  <h3 className="lp-feature-title">{title}</h3>
                  <p className="lp-feature-desc">{description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Smart Email Notifications */}
        <section id="notifications" className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">Smart Notifications</div>
              <h2 className="lp-section-title">Automated emails for every task lifecycle change</h2>
              <p className="lp-section-subtitle">
                Recipient emails are resolved server-side from registered accounts, formatted in
                responsive HTML with plain-text fallback, retried safely, and deduplicated per event.
              </p>
            </motion.div>

            <div className="lp-grid-3">
              {EMAIL_EVENTS.map(({ title, detail, Icon }) => (
                <motion.div key={title} className="card" {...REVEAL} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="lp-icon-box" style={{ width: 36, height: 36 }}>
                      <Icon size={17} />
                    </span>
                    <h3 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-1)' }}>{title}</h3>
                  </div>
                  <p style={{ fontSize: 13.5, lineHeight: 1.58, color: 'var(--text-2)' }}>{detail}</p>
                </motion.div>
              ))}
            </div>

            <div style={{ marginTop: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-3)', display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Bell size={14} /> Duplicate prevention via idempotency keys
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} /> Non-blocking background dispatch
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FileText size={14} /> Delivery status logging
              </span>
            </div>
          </div>
        </section>

        {/* Security & Reliability */}
        <section id="security" className="lp-section lp-section-alt">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">Security &amp; Reliability</div>
              <h2 className="lp-section-title">Defense-in-depth built into the backend</h2>
              <p className="lp-section-subtitle">
                Every protected control below reflects implemented authentication, validation,
                token hashing, and Firestore rule boundaries.
              </p>
            </motion.div>

            <div className="lp-grid-3">
              {SECURITY_ITEMS.map(({ title, description, Icon }) => (
                <motion.div key={title} className="lp-feature-card" {...REVEAL}>
                  <div className="lp-icon-box">
                    <Icon size={19} />
                  </div>
                  <h3 className="lp-feature-title">{title}</h3>
                  <p className="lp-feature-desc">{description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* How MSDev Works */}
        <section id="how-it-works" className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">How MSDev Works</div>
              <h2 className="lp-section-title">One structured flow from kickoff to client delivery</h2>
              <p className="lp-section-subtitle">
                Create Project → Assign Team → Manage Tasks → Track Progress → Review Deliverables → Share Progress with Clients.
              </p>
            </motion.div>

            <div className="lp-steps-6">
              {WORKFLOW_STEPS.map((item) => (
                <motion.div key={item.step} className="lp-step-card" {...REVEAL}>
                  <div className="lp-step-number">{item.step}</div>
                  <h3 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-1)' }}>{item.title}</h3>
                  <p style={{ fontSize: 13.5, lineHeight: 1.58, color: 'var(--text-2)' }}>{item.description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* User Roles */}
        <section id="roles" className="lp-section lp-section-alt">
          <div className="lp-container">
            <motion.div className="lp-section-header" {...REVEAL}>
              <div className="lp-eyebrow">User Roles</div>
              <h2 className="lp-section-title">Clear responsibilities across every workspace role</h2>
              <p className="lp-section-subtitle">
                Internal teams and external clients operate under distinct, enforced permissions.
                An internal read-only <span className="mono">viewer</span> role is also supported for stakeholders.
              </p>
            </motion.div>

            <div className="lp-roles-grid">
              {USER_ROLES.map(({ name, roleKey, summary, Icon, items }) => (
                <motion.div key={roleKey} className="lp-role-card" {...REVEAL}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div className="lp-icon-box">
                      <Icon size={19} />
                    </div>
                    <span className="lp-role-badge">{roleKey}</span>
                  </div>

                  <div>
                    <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 6 }}>
                      {name}
                    </h3>
                    <p style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-2)' }}>{summary}</p>
                  </div>

                  <hr className="divider" style={{ margin: '2px 0' }} />

                  <ul className="lp-role-list">
                    {items.map((item) => (
                      <li key={item}>
                        <Check size={15} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="lp-section">
          <div className="lp-container">
            <motion.div className="lp-cta-card" {...REVEAL}>
              <div className="lp-eyebrow">Get Started</div>
              <h2 className="lp-section-title" style={{ maxWidth: 620, margin: '0 auto 14px' }}>
                Ready to organize your team and client delivery?
              </h2>
              <p className="lp-section-subtitle" style={{ maxWidth: 560, margin: '0 auto 30px' }}>
                Sign in to access your MSDev workspace, manage projects and tasks, and publish
                approved progress updates to clients.
              </p>
              <div className="lp-hero-actions" style={{ marginBottom: 0 }}>
                <Link href="/login" className="btn btn-primary btn-lg">
                  Get Started
                  <ArrowRight size={17} />
                </Link>
                <a href="#features" className="btn btn-secondary btn-lg">
                  Explore Features
                </a>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div style={{ maxWidth: 380 }}>
              <Link href="#home" className="lp-brand" style={{ marginBottom: 14 }}>
                <span className="lp-brand-logo">
                  <img src="/logo.png" alt="MSDev logo" width={34} height={34} />
                </span>
                <span className="lp-brand-name">MSDev</span>
              </Link>
              <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--text-2)', marginTop: 12 }}>
                Project management, team collaboration, AI-assisted task creation, GitHub commit
                verification, automated email notifications, and read-only client progress tracking.
              </p>
            </div>

            <div>
              <h3 className="lp-footer-heading">Platform</h3>
              <ul className="lp-footer-links">
                <li><a href="#features">Platform Overview</a></li>
                <li><a href="#ai">AI Intelligence</a></li>
                <li><a href="#client-portal">Client Portal</a></li>
                <li><a href="#notifications">Email Notifications</a></li>
              </ul>
            </div>

            <div>
              <h3 className="lp-footer-heading">Access</h3>
              <ul className="lp-footer-links">
                <li><a href="#security">Security</a></li>
                <li><a href="#how-it-works">How It Works</a></li>
                <li><a href="#roles">User Roles</a></li>
                <li><Link href="/login">Login</Link></li>
                <li><a href="/msdev.apk" download>Android App (APK)</a></li>
              </ul>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <span>© {currentYear} MSDev. All rights reserved.</span>
            <span>Built for software development teams.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
