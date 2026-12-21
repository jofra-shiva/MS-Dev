'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  Building2,
  Users,
  FolderKanban,
  ListChecks,
  GitBranch,
  BarChart3,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Lock,
  Mail,
  Sparkles,
  CalendarClock,
  FileCheck2,
  ExternalLink,
  Check,
  Monitor,
} from 'lucide-react';

interface StoryStep {
  id: string;
  num: string;
  shortLabel: string;
  title: string;
  description: string;
  caption: string;
  Icon: typeof Building2;
}

const STEPS: StoryStep[] = [
  {
    id: 'organisation',
    num: '01',
    shortLabel: 'Organisation',
    title: 'Create Organisation',
    description:
      'Launch an isolated workspace with essential company details. The creator automatically becomes the Organisation Owner.',
    caption: 'Independent org setup · Owner authority assigned',
    Icon: Building2,
  },
  {
    id: 'team',
    num: '02',
    shortLabel: 'Team',
    title: 'Invite Team Members',
    description:
      'Add developers and project managers through expiring invitations or Admin-approved join requests—never auto-join on signup.',
    caption: 'Role-based access · Approval-gated membership',
    Icon: Users,
  },
  {
    id: 'projects',
    num: '03',
    shortLabel: 'Projects',
    title: 'Create Project',
    description:
      'Configure project prefix, custom modules, target deadline, and team assignments inside your organisation.',
    caption: 'Structured setup · Scoped permissions',
    Icon: FolderKanban,
  },
  {
    id: 'tasks',
    num: '04',
    shortLabel: 'Tasks',
    title: 'Create and Assign Tasks',
    description:
      'Organize work on the Workboard across To Do, In Progress, Review, and Done with clear owners and automated email alerts.',
    caption: 'Workboard execution · Assignee notifications',
    Icon: ListChecks,
  },
  {
    id: 'development',
    num: '05',
    shortLabel: 'Development',
    title: 'Development Workflow',
    description:
      'Developers ship code while HMAC-verified GitHub webhooks and the VS Code extension link commits back to matching tasks.',
    caption: 'GitHub verification · Editor activity tracking',
    Icon: GitBranch,
  },
  {
    id: 'monitoring',
    num: '06',
    shortLabel: 'Monitoring',
    title: 'Project Monitoring',
    description:
      'Track deterministic weighted milestones, completion breakdowns, and AI-assisted task creation inside the Admin workspace.',
    caption: 'Milestones & analytics · AI task drafting',
    Icon: BarChart3,
  },
  {
    id: 'client-portal',
    num: '07',
    shortLabel: 'Client Approval',
    title: 'Client Portal',
    description:
      'Admins review and approve progress updates before publishing. Clients see only approved milestones, dates, and deliverables.',
    caption: 'Approval-gated · Internal work stays private',
    Icon: ShieldCheck,
  },
  {
    id: 'delivery',
    num: '08',
    shortLabel: 'Delivery',
    title: 'Project Delivery',
    description:
      'Finalize milestones, share approved deliverables, and complete the end-to-end delivery lifecycle with full audit trails.',
    caption: 'Verified completion · Ready for handoff',
    Icon: CheckCircle2,
  },
];

const TOTAL_STAGES = STEPS.length + 1; // 0..7 steps + index 8 completion summary

function StepVisual({ index }: { index: number }) {
  switch (index) {
    case 0:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">New Organisation Workspace</span>
            <span className="sc-pill">Step 1 of 8</span>
          </div>
          <div className="sc-form-grid">
            <div className="sc-field">
              <span className="sc-field-label">Organisation Name</span>
              <div className="sc-field-value">Acme Product Labs</div>
            </div>
            <div className="sc-field">
              <span className="sc-field-label">Industry / Type</span>
              <div className="sc-field-value">Software Development</div>
            </div>
            <div className="sc-field">
              <span className="sc-field-label">Workspace Slug</span>
              <div className="sc-field-value mono">acme-product-labs</div>
            </div>
            <div className="sc-field">
              <span className="sc-field-label">Initial Role</span>
              <div className="sc-field-value sc-accent-text">Organisation Owner</div>
            </div>
          </div>
          <div className="sc-inline-status">
            <CheckCircle2 size={15} />
            <span>Isolated organisation record &amp; owner membership created server-side</span>
          </div>
        </div>
      );

    case 1:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">Team Invitations &amp; Access Requests</span>
            <span className="sc-pill">RBAC Active</span>
          </div>
          <div className="sc-list">
            {[
              { name: 'Priya S.', email: 'priya@example.com', role: 'manager', status: 'Invited', tone: 'warn' },
              { name: 'Karthik R.', email: 'karthik@example.com', role: 'member', status: 'Active', tone: 'ok' },
              { name: 'Ananya M.', email: 'ananya@example.com', role: 'member', status: 'Pending Approval', tone: 'info' },
            ].map((m) => (
              <div key={m.email} className="sc-list-row">
                <div>
                  <div className="sc-row-title">{m.name}</div>
                  <div className="sc-row-sub">{m.email}</div>
                </div>
                <div className="sc-row-right">
                  <span className="lp-role-badge">{m.role}</span>
                  <span className={`sc-badge sc-badge-${m.tone}`}>{m.status}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="sc-inline-status">
            <Mail size={14} />
            <span>Expiring invite links stored as SHA-256 hashes · Admin approves join requests</span>
          </div>
        </div>
      );

    case 2:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">Create Project</span>
            <span className="sc-pill mono">ACME-WEB</span>
          </div>
          <div className="sc-form-grid">
            <div className="sc-field span-2">
              <span className="sc-field-label">Project Name</span>
              <div className="sc-field-value">Customer Portal v2</div>
            </div>
            <div className="sc-field span-2">
              <span className="sc-field-label">Description</span>
              <div className="sc-field-value muted">Rebuild onboarding, billing visibility, and milestone tracking.</div>
            </div>
            <div className="sc-field">
              <span className="sc-field-label">Target Delivery</span>
              <div className="sc-field-value">Q1 Milestone Target</div>
            </div>
            <div className="sc-field">
              <span className="sc-field-label">Assigned Team</span>
              <div className="sc-field-value">1 PM · 3 Developers</div>
            </div>
          </div>
          <div className="sc-chip-row">
            {['Auth', 'Dashboard', 'API', 'Client Portal', 'QA'].map((mod) => (
              <span key={mod} className="lp-pv-chip">{mod}</span>
            ))}
          </div>
        </div>
      );

    case 3:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">Workboard · Customer Portal v2</span>
            <span className="sc-pill">Illustrative</span>
          </div>
          <div className="sc-board-4">
            {[
              { col: 'To Do', dot: '#64748b', id: 'T-12', title: 'Draft API error states', owner: 'Ananya' },
              { col: 'In Progress', dot: '#f59e0b', id: 'T-09', title: 'Build invite acceptance', owner: 'Karthik' },
              { col: 'Review', dot: '#38bdf8', id: 'T-07', title: 'Verify role guard rules', owner: 'Priya' },
              { col: 'Done', dot: '#34d399', id: 'T-04', title: 'Org schema setup', owner: 'Karthik' },
            ].map((c) => (
              <div key={c.col} className="sc-board-col">
                <div className="sc-board-col-head">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: c.dot }} />
                    {c.col}
                  </span>
                </div>
                <div className="sc-task-card" style={{ borderLeftColor: c.dot }}>
                  <span className="mono sc-task-id">{c.id}</span>
                  <div className="sc-task-title">{c.title}</div>
                  <div className="sc-task-owner">{c.owner}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="sc-progress-row">
            <span>Sprint task progress (illustrative)</span>
            <div className="sc-progress-track">
              <motion.div
                className="sc-progress-fill"
                initial={{ width: '28%' }}
                animate={{ width: '58%' }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            <strong className="mono">58%</strong>
          </div>
        </div>
      );

    case 4:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">GitHub &amp; Editor Activity</span>
            <span className="sc-pill">HMAC Verified</span>
          </div>
          <div className="sc-list">
            {[
              { sha: 'a91c4f2', msg: 'T-09 add org invite token validation', meta: 'Matched to T-09 · In Progress → Review' },
              { sha: '4d2e8b0', msg: 'T-07 enforce owner-only admin demotion', meta: 'Matched to T-07 · Review → Done' },
            ].map((c) => (
              <div key={c.sha} className="sc-list-row">
                <div>
                  <div className="sc-row-title">
                    <span className="mono sc-accent-text" style={{ marginRight: 8 }}>{c.sha}</span>
                    {c.msg}
                  </div>
                  <div className="sc-row-sub">{c.meta}</div>
                </div>
                <GitBranch size={16} style={{ color: 'var(--lp-green, var(--accent))', flexShrink: 0 }} />
              </div>
            ))}
          </div>
          <div className="sc-inline-status">
            <Monitor size={14} />
            <span>VS Code extension tracks active branch &amp; file edits tied to project tasks</span>
          </div>
        </div>
      );

    case 5:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">Monitoring &amp; Milestones</span>
            <span className="sc-pill">Admin View</span>
          </div>
          <div className="sc-milestones">
            {[
              { label: 'Discovery & Architecture', pct: 100 },
              { label: 'Core Workspace & RBAC', pct: 85 },
              { label: 'Client Portal QA', pct: 45 },
            ].map((m) => (
              <div key={m.label} className="sc-ms-row">
                <div className="sc-ms-head">
                  <span>{m.label}</span>
                  <span className="mono">{m.pct}%</span>
                </div>
                <div className="sc-progress-track">
                  <motion.div
                    className="sc-progress-fill"
                    initial={{ width: 0 }}
                    animate={{ width: `${m.pct}%` }}
                    transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="sc-inline-status">
            <Sparkles size={14} />
            <span>AI Task Creation: <strong>Available</strong> · Predictive risk scoring: Upcoming</span>
          </div>
        </div>
      );

    case 6:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">Admin Approval → Client Portal</span>
            <span className="sc-pill">Read-Only</span>
          </div>
          <div className="sc-portal-split">
            <div className="sc-split-col">
              <div className="sc-split-head" style={{ color: 'var(--lp-green, var(--accent))' }}>
                <CheckCircle2 size={14} /> Visible to Client
              </div>
              <ul className="sc-mini-list">
                <li>Approved milestone status &amp; %</li>
                <li>Published progress summary</li>
                <li>Expected delivery date</li>
                <li>Released deliverables</li>
              </ul>
            </div>
            <div className="sc-split-col">
              <div className="sc-split-head" style={{ color: 'var(--text-3)' }}>
                <Lock size={14} /> Kept Internal
              </div>
              <ul className="sc-mini-list muted">
                <li>✕ Task details &amp; internal chat</li>
                <li>✕ Private meeting notes</li>
                <li>✕ GitHub diffs &amp; source code</li>
                <li>✕ Analytics &amp; employee records</li>
              </ul>
            </div>
          </div>
          <div className="sc-inline-status">
            <FileCheck2 size={14} />
            <span>Update status: Submitted → Approved → Published (audit logged)</span>
          </div>
        </div>
      );

    case 7:
      return (
        <div className="sc-ui-card">
          <div className="sc-ui-bar">
            <span className="sc-ui-bar-title">Project Delivery Summary</span>
            <span className="sc-badge sc-badge-ok">Completed</span>
          </div>
          <div className="sc-delivery-grid">
            <div className="sc-field">
              <span className="sc-field-label">Overall Completion</span>
              <div className="sc-field-value sc-accent-text mono" style={{ fontSize: 22 }}>100%</div>
            </div>
            <div className="sc-field">
              <span className="sc-field-label">Approved Deliverables</span>
              <div className="sc-field-value">Web Build · Docs · Guide</div>
            </div>
            <div className="sc-field span-2">
              <span className="sc-field-label">Client Visibility</span>
              <div className="sc-field-value" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CalendarClock size={15} style={{ color: 'var(--lp-green, var(--accent))' }} />
                Final approved report published via expiring read-only portal link
              </div>
            </div>
          </div>
          <div className="sc-inline-status">
            <ExternalLink size={14} />
            <span>Full delivery audit trail preserved inside your organisation workspace</span>
          </div>
        </div>
      );

    default:
      return (
        <div className="sc-ui-card sc-complete-card">
          <div className="sc-complete-icon">
            <CheckCircle2 size={28} />
          </div>
          <h3 className="sc-complete-title">Every step connected inside one workspace.</h3>
          <p className="sc-complete-desc">
            MSDev brings organisation management, team collaboration, project execution, GitHub
            visibility, and approval-gated client delivery together—without switching tools.
          </p>
          <div className="sc-complete-tags">
            {STEPS.map((s) => (
              <span key={s.id} className="sc-done-pill">
                <Check size={12} /> {s.shortLabel}
              </span>
            ))}
          </div>
          <div className="sc-complete-actions">
            <Link href="/login?next=/onboarding" className="lp-btn-primary lp-btn-lg">
              Get Started
              <ArrowRight size={16} />
            </Link>
            <a href="#platform" className="lp-btn-secondary lp-btn-lg">
              Explore MSDev
            </a>
          </div>
        </div>
      );
  }
}

export default function ScrollProductShowcase() {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 961px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const { scrollYProgress } = useScroll({
    target: scrollContainerRef,
    offset: ['start start', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    mass: 0.4,
  });

  const pipelineScaleY = useTransform(smoothProgress, [0, 0.94], [0, 1]);
  const topProgressScaleX = useTransform(smoothProgress, [0, 1], [0, 1]);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (!isDesktop || prefersReduced) return;
    const raw = Math.floor(latest * TOTAL_STAGES);
    const next = Math.max(0, Math.min(TOTAL_STAGES - 1, raw));
    setActiveIndex((prev) => (prev === next ? prev : next));
  });

  const jumpToStage = (idx: number) => {
    if (!isDesktop || prefersReduced || !scrollContainerRef.current) {
      setActiveIndex(idx);
      return;
    }
    const el = scrollContainerRef.current;
    const rect = el.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetProgress = (idx + 0.25) / TOTAL_STAGES;
    window.scrollTo({
      top: docTop + scrollable * Math.min(0.99, targetProgress),
      behavior: 'smooth',
    });
  };

  const isComplete = activeIndex >= STEPS.length;
  const currentStep = isComplete ? STEPS[STEPS.length - 1] : STEPS[activeIndex];

  return (
    <section id="how-it-works" className="sc-section lp-section-alt">
      <div className="lp-container sc-intro">
        <div className="lp-eyebrow">Interactive Product Walkthrough</div>
        <h2 className="lp-section-title">How one organisation runs end to end in MSDev</h2>
        <p className="lp-section-subtitle">
          {isDesktop && !prefersReduced
            ? 'Scroll down to step through the full workflow—from creating your organisation to final client delivery.'
            : 'Select any step below to explore how an organisation runs from setup to final client delivery.'}
        </p>
      </div>

      {/* Desktop sticky scroll-driven showcase */}
      <div
        ref={scrollContainerRef}
        className={`sc-scroll-track${isDesktop && !prefersReduced ? ' is-sticky' : ''}`}
      >
        <div className="sc-sticky-stage">
          <div className="lp-container sc-stage-inner">
            {/* Subtle top scroll progress bar */}
            <div className="sc-top-bar" aria-hidden="true">
              {isDesktop && !prefersReduced ? (
                <motion.div className="sc-top-bar-fill" style={{ scaleX: topProgressScaleX }} />
              ) : (
                <div
                  className="sc-top-bar-fill"
                  style={{
                    transform: `scaleX(${(activeIndex + 1) / TOTAL_STAGES})`,
                    transition: 'transform 0.28s ease',
                  }}
                />
              )}
            </div>

            <div className="sc-grid">
              {/* Left: Continuous Workflow Pipeline */}
              <div className="sc-pipeline" role="tablist" aria-label="MSDev workflow steps">
                <div className="sc-pipeline-track" aria-hidden="true">
                  {isDesktop && !prefersReduced ? (
                    <motion.div className="sc-pipeline-fill" style={{ scaleY: pipelineScaleY }} />
                  ) : (
                    <div
                      className="sc-pipeline-fill"
                      style={{
                        transform: `scaleY(${Math.min(1, activeIndex / (STEPS.length - 1))})`,
                        transition: 'transform 0.28s ease',
                      }}
                    />
                  )}
                </div>

                {STEPS.map((step, idx) => {
                  const done = isComplete || idx < activeIndex;
                  const active = !isComplete && idx === activeIndex;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`sc-pipe-node${active ? ' active' : ''}${done ? ' done' : ''}`}
                      onClick={() => jumpToStage(idx)}
                    >
                      <span className="sc-pipe-dot">
                        {done ? <Check size={12} /> : <span>{step.num}</span>}
                      </span>
                      <span className="sc-pipe-label">{step.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Right: Animated Product Showcase */}
              <div className="sc-display">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeIndex}
                    initial={{ opacity: 0, y: 14, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -12, scale: 0.99 }}
                    transition={{ duration: prefersReduced ? 0.01 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="sc-display-inner"
                  >
                    {!isComplete ? (
                      <div className="sc-copy">
                        <div className="sc-step-meta">
                          <span className="mono sc-step-num">STEP {currentStep.num}</span>
                          <span className="sc-demo-tag">Illustrative Demo</span>
                        </div>
                        <h3 className="sc-step-title">{currentStep.title}</h3>
                        <p className="sc-step-desc">{currentStep.description}</p>
                        <div className="sc-step-caption">{currentStep.caption}</div>
                      </div>
                    ) : (
                      <div className="sc-copy">
                        <div className="sc-step-meta">
                          <span className="mono sc-step-num">WORKFLOW COMPLETE</span>
                          <span className="sc-demo-tag">End-to-End</span>
                        </div>
                        <h3 className="sc-step-title">One connected platform from kickoff to handoff.</h3>
                        <p className="sc-step-desc">
                          Organisation, team, projects, Workboard, GitHub verification, monitoring,
                          and client delivery working in sync.
                        </p>
                      </div>
                    )}

                    <StepVisual index={activeIndex} />
                  </motion.div>
                </AnimatePresence>

                {/* Mobile/fallback quick step controls */}
                {(!isDesktop || prefersReduced) && (
                  <div className="sc-mobile-controls">
                    <button
                      type="button"
                      className="lp-btn-secondary lp-btn-sm"
                      disabled={activeIndex === 0}
                      onClick={() => setActiveIndex((v) => Math.max(0, v - 1))}
                    >
                      Previous
                    </button>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {isComplete ? 'Done' : `${activeIndex + 1} / ${STEPS.length}`}
                    </span>
                    <button
                      type="button"
                      className="lp-btn-primary lp-btn-sm"
                      onClick={() =>
                        setActiveIndex((v) => (v >= TOTAL_STAGES - 1 ? 0 : v + 1))
                      }
                    >
                      {activeIndex >= TOTAL_STAGES - 1 ? 'Replay' : 'Next Step'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
