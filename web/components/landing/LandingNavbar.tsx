'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Menu,
  X,
  FolderKanban,
  ListChecks,
  MessageSquare,
  Sparkles,
  GitBranch,
  BarChart3,
  Shield,
  Building2,
  Users,
  UserCog,
  Eye,
  Workflow,
  Lock,
  Info,
  History,
  Smartphone,
  Monitor,
  Globe,
  Download,
} from 'lucide-react';
import { useAuth } from '@/lib/hooks/useAuth';

type DropdownKey = 'platform' | 'solutions' | 'resources' | 'download';

const NAV_ORDER: DropdownKey[] = ['platform', 'solutions', 'resources', 'download'];

interface DropdownItem {
  label: string;
  description: string;
  href: string;
  Icon: typeof FolderKanban;
  download?: boolean;
  external?: boolean;
  internalRoute?: boolean;
}

const DROPDOWNS: Record<DropdownKey, { label: string; items: DropdownItem[]; footerLink?: { label: string; href: string } }> = {
  platform: {
    label: 'Platform',
    items: [
      { label: 'Project Management', description: 'Prefixes, modules & delivery tracking', href: '/features/project-management', Icon: FolderKanban, internalRoute: true },
      { label: 'Task Management', description: 'Workboard & spreadsheet tracker', href: '/features/task-management', Icon: ListChecks, internalRoute: true },
      { label: 'Team Collaboration', description: 'Real-time chat, comments & alerts', href: '/#platform', Icon: MessageSquare },
      { label: 'AI Intelligence', description: 'Natural-language task drafting', href: '/features/ai-task-creation', Icon: Sparkles, internalRoute: true },
      { label: 'GitHub Integration', description: 'Webhook commit matching', href: '/features/github-integration', Icon: GitBranch, internalRoute: true },
      { label: 'Analytics', description: 'Completion & activity insights', href: '/features/analytics', Icon: BarChart3, internalRoute: true },
      { label: 'Client Portal', description: 'Approval-gated client visibility', href: '/features/client-portal', Icon: Shield, internalRoute: true },
    ],
    footerLink: { label: 'View all platform features', href: '/features' },
  },
  solutions: {
    label: 'Solutions',
    items: [
      { label: 'For Organisations', description: 'Independent workspaces & isolation', href: '/#organisation', Icon: Building2 },
      { label: 'For Development Teams', description: 'Ship work with GitHub & VS Code sync', href: '/#solutions', Icon: Users },
      { label: 'For Project Managers', description: 'Coordinate tasks, deadlines & reviews', href: '/#solutions', Icon: UserCog },
      { label: 'For Clients', description: 'Read-only progress & milestone portal', href: '/#client-portal', Icon: Eye },
    ],
  },
  resources: {
    label: 'Resources',
    items: [
      { label: 'How It Works', description: 'From organisation setup to client delivery', href: '/#how-it-works', Icon: Workflow },
      { label: 'Security', description: 'Auth, RBAC, isolation & audit logging', href: '/#security', Icon: Lock },
      { label: 'Contact / About', description: 'Organisation overview & platform info', href: '/#organisation', Icon: Info },
      { label: 'Changelog', description: 'Current release versions & notes', href: '/download#releases', Icon: History, internalRoute: true },
    ],
  },
  download: {
    label: 'Download',
    items: [
      { label: 'Android App (APK)', description: 'Direct mobile APK · v1.1.0', href: '/msdev.apk', Icon: Smartphone, download: true },
      { label: 'VS Code Extension', description: 'MSDEV Tasks .vsix · v1.0.4', href: '/msdev-tasks-1.0.4.vsix', Icon: Monitor, download: true },
      { label: 'Web App', description: 'Open MSDev in your browser', href: 'https://msdev-eight.vercel.app', Icon: Globe, external: true },
    ],
    footerLink: { label: 'View Download Center', href: '/download' },
  },
};

export default function LandingNavbar() {
  const { user, loading } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<DropdownKey | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<Record<DropdownKey, boolean>>({
    platform: false,
    solutions: false,
    resources: false,
    download: false,
  });
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    const onResize = () => {
      if (window.innerWidth > 900) setMobileOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const toggleMobileSection = (key: DropdownKey) => {
    setMobileExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isSignedIn = !loading && Boolean(user);

  const renderDropdownItem = (
    item: DropdownItem,
    onSelect: () => void,
    className: string
  ) => {
    const { label, description, href, Icon, download, external, internalRoute } = item;
    const inner = (
      <>
        <span className="lp-dropdown-icon">
          <Icon size={16} />
        </span>
        <span>
          <span className="lp-dropdown-title">{label}</span>
          <span className="lp-dropdown-desc">{description}</span>
        </span>
      </>
    );

    if (internalRoute) {
      return (
        <Link key={label} href={href} role="menuitem" className={className} onClick={onSelect}>
          {inner}
        </Link>
      );
    }

    return (
      <a
        key={label}
        href={href}
        role="menuitem"
        download={download || undefined}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className={className}
        onClick={onSelect}
      >
        {inner}
      </a>
    );
  };

  return (
    <>
      <header ref={navRef} className={`lp-navbar${scrolled ? ' scrolled' : ''}`}>
        <div className="lp-container lp-navbar-inner">
          <Link href="/" className="lp-brand" onClick={() => { setOpenMenu(null); setMobileOpen(false); }}>
            <span className="lp-brand-logo">
              <img src="/logo.png" alt="MSDev logo" width={30} height={30} />
            </span>
            <span className="lp-brand-name">MSDev</span>
          </Link>

          <nav className="lp-nav-links" aria-label="Primary navigation">
            {NAV_ORDER.map((key) => {
              const group = DROPDOWNS[key];
              const isOpen = openMenu === key;
              return (
                <div
                  key={key}
                  className="lp-nav-dropdown-wrap"
                  onMouseEnter={() => setOpenMenu(key)}
                  onMouseLeave={() => setOpenMenu(null)}
                >
                  <button
                    type="button"
                    className={`lp-nav-link lp-nav-trigger${isOpen ? ' active' : ''}`}
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => setOpenMenu(isOpen ? null : key)}
                  >
                    {group.label}
                    <ChevronDown
                      size={14}
                      style={{
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.18s ease',
                      }}
                    />
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        className={`lp-dropdown-panel${key === 'platform' ? ' wide' : ''}`}
                        role="menu"
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <div className={`lp-dropdown-grid${key === 'platform' ? ' cols-2' : ''}`}>
                          {group.items.map((item) =>
                            renderDropdownItem(item, () => setOpenMenu(null), 'lp-dropdown-item')
                          )}
                        </div>
                        {group.footerLink && (
                          <div className="lp-dropdown-footer">
                            <Link
                              href={group.footerLink.href}
                              className="lp-dropdown-footer-link"
                              onClick={() => setOpenMenu(null)}
                            >
                              <Download size={14} />
                              <span>{group.footerLink.label}</span>
                              <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
                            </Link>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </nav>

          <div className="lp-nav-actions">
            {isSignedIn ? (
              <Link href="/dashboard" className="lp-btn-primary lp-btn-sm">
                Open Workspace
                <ArrowRight size={14} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="lp-nav-link" style={{ fontWeight: 500 }}>
                  Sign In
                </Link>
                <Link href="/login?next=/onboarding" className="lp-btn-primary lp-btn-sm">
                  Get Started
                  <ArrowRight size={14} />
                </Link>
              </>
            )}
          </div>

          <div className="lp-mobile-right">
            <Link
              href={isSignedIn ? '/dashboard' : '/login?next=/onboarding'}
              className="lp-btn-primary lp-btn-xs"
            >
              {isSignedIn ? 'Open' : 'Get Started'}
            </Link>
            <button
              type="button"
              className="lp-mobile-toggle"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="lp-mobile-menu"
            role="dialog"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18 }}
          >
            <div className="lp-mobile-accordions">
              {NAV_ORDER.map((key) => {
                const group = DROPDOWNS[key];
                const expanded = mobileExpanded[key];
                return (
                  <div key={key} className="lp-accordion-item">
                    <button
                      type="button"
                      className="lp-accordion-trigger"
                      aria-expanded={expanded}
                      onClick={() => toggleMobileSection(key)}
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        size={16}
                        style={{
                          transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.18s ease',
                          color: 'var(--text-3)',
                        }}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          className="lp-accordion-content"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          style={{ overflow: 'hidden' }}
                        >
                          <div className="lp-accordion-list">
                            {group.items.map((item) =>
                              renderDropdownItem(
                                item,
                                () => setMobileOpen(false),
                                'lp-accordion-link'
                              )
                            )}
                            {group.footerLink && (
                              <Link
                                href={group.footerLink.href}
                                className="lp-dropdown-footer-link"
                                style={{ marginTop: 4 }}
                                onClick={() => setMobileOpen(false)}
                              >
                                <Download size={14} />
                                <span>{group.footerLink.label}</span>
                                <ArrowRight size={13} style={{ marginLeft: 'auto' }} />
                              </Link>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            <div className="lp-mobile-menu-actions">
              {isSignedIn ? (
                <Link
                  href="/dashboard"
                  className="lp-btn-primary"
                  style={{ gridColumn: '1 / -1', justifyContent: 'center' }}
                  onClick={() => setMobileOpen(false)}
                >
                  Open Workspace
                  <ArrowRight size={15} />
                </Link>
              ) : (
                <>
                  <Link href="/login" className="lp-btn-secondary" style={{ justifyContent: 'center' }} onClick={() => setMobileOpen(false)}>
                    Sign In
                  </Link>
                  <Link href="/login?next=/onboarding" className="lp-btn-primary" style={{ justifyContent: 'center' }} onClick={() => setMobileOpen(false)}>
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
