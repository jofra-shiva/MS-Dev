'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  Globe,
  KanbanSquare,
  LayoutDashboard,
  Menu,
  PanelsTopLeft,
  Settings,
  X,
} from 'lucide-react';
import type { Project } from '@/types';
import styles from './ProjectWorkspaceNav.module.css';

const ICON_SIZE = 16;
const ICON_STROKE = 1.8;

function GithubIcon({
  size = ICON_SIZE,
  strokeWidth = ICON_STROKE,
}: {
  size?: number;
  strokeWidth?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

type NavItemKey =
  | 'overview'
  | 'kanban'
  | 'tracker'
  | 'analytics'
  | 'activity'
  | 'meetings'
  | 'github'
  | 'client-portal'
  | 'settings';

type NavGroupKey = 'project' | 'workspace' | 'insights' | 'collaboration' | 'configuration';

interface NavItem {
  key: NavItemKey;
  label: string;
  description: string;
  Icon: typeof LayoutDashboard | typeof GithubIcon;
  path: string;
}

interface NavGroup {
  key: NavGroupKey;
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    key: 'project',
    label: 'Project',
    items: [
      {
        key: 'overview',
        label: 'Overview',
        description: 'Summary, status and milestones',
        Icon: LayoutDashboard,
        path: '',
      },
    ],
  },
  {
    key: 'workspace',
    label: 'Workspace',
    items: [
      {
        key: 'kanban',
        label: 'Workboard',
        description: 'Manage tasks across stages',
        Icon: KanbanSquare,
        path: '/kanban',
      },
      {
        key: 'tracker',
        label: 'Task Tracker',
        description: 'Track progress and deadlines',
        Icon: ClipboardList,
        path: '/tracker',
      },
    ],
  },
  {
    key: 'insights',
    label: 'Insights',
    items: [
      {
        key: 'analytics',
        label: 'Analytics',
        description: 'Velocity, risks and metrics',
        Icon: ChartNoAxesCombined,
        path: '/analytics',
      },
      {
        key: 'activity',
        label: 'Activity',
        description: 'Recent updates and audit trail',
        Icon: Activity,
        path: '/activity',
      },
    ],
  },
  {
    key: 'collaboration',
    label: 'Collaboration',
    items: [
      {
        key: 'meetings',
        label: 'Meetings',
        description: 'Notes and action items',
        Icon: CalendarDays,
        path: '/meetings',
      },
      {
        key: 'github',
        label: 'GitHub',
        description: 'Commits and repo activity',
        Icon: GithubIcon,
        path: '/github',
      },
      {
        key: 'client-portal',
        label: 'Client Portal',
        description: 'External visibility and links',
        Icon: PanelsTopLeft,
        path: '/client-portal',
      },
    ],
  },
  {
    key: 'configuration',
    label: 'Configuration',
    items: [
      {
        key: 'settings',
        label: 'Settings',
        description: 'Members, URLs and permissions',
        Icon: Settings,
        path: '/settings',
      },
    ],
  },
];

interface ProjectWorkspaceNavProps {
  projectId: string;
  project: Project | null;
  isFullAdmin: boolean;
  isManager: boolean;
  isDeveloper: boolean;
}

export default function ProjectWorkspaceNav({
  projectId,
  project,
  isFullAdmin,
  isManager,
  isDeveloper,
}: ProjectWorkspaceNavProps) {
  const pathname = usePathname();
  const basePath = `/projects/${projectId}`;
  const navRef = useRef<HTMLElement>(null);

  const [openDropdown, setOpenDropdown] = useState<NavGroupKey | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedMobileGroups, setExpandedMobileGroups] = useState<Record<string, boolean>>({});

  const visibleGroups = useMemo<NavGroup[]>(() => {
    const canSee = (key: NavItemKey): boolean => {
      if (isFullAdmin) return true;
      switch (key) {
        case 'overview':
        case 'tracker':
        case 'activity':
          return true;
        case 'kanban':
        case 'meetings':
        case 'github':
          return isDeveloper;
        case 'analytics':
          return isManager;
        case 'client-portal':
        case 'settings':
          return isFullAdmin;
        default:
          return isFullAdmin;
      }
    };

    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => canSee(item.key)),
    })).filter((group) => group.items.length > 0);
  }, [isFullAdmin, isManager, isDeveloper]);

  const activeInfo = (() => {
    for (const group of visibleGroups) {
      for (const item of group.items) {
        const href = `${basePath}${item.path}`;
        const matches =
          item.path === ''
            ? pathname === basePath || pathname === `${basePath}/`
            : pathname === href || pathname.startsWith(`${href}/`);
        if (matches) {
          return { group, item };
        }
      }
    }
    return null;
  })();

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const projectGroup = visibleGroups.find((g) => g.key === 'project');
  const dropdownGroups = visibleGroups.filter(
    (g) => g.key === 'workspace' || g.key === 'insights' || g.key === 'collaboration'
  );
  const configGroup = visibleGroups.find((g) => g.key === 'configuration');

  const isRouteActive = (path: string) => {
    const href = `${basePath}${path}`;
    return path === ''
      ? pathname === basePath || pathname === `${basePath}/`
      : pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleTriggerKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    groupKey: NavGroupKey
  ) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setOpenDropdown((prev) => (prev === groupKey && event.key !== 'ArrowDown' ? null : groupKey));
      requestAnimationFrame(() => {
        const menu = navRef.current?.querySelector(`[data-menu-for="${groupKey}"]`);
        const firstLink = menu?.querySelector('a') as HTMLElement | null;
        if (event.key === 'ArrowDown') firstLink?.focus();
      });
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const links = Array.from(event.currentTarget.querySelectorAll('a')) as HTMLElement[];
    if (links.length === 0) return;
    const currentIndex = links.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      links[(currentIndex + 1) % links.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      links[(currentIndex - 1 + links.length) % links.length]?.focus();
    }
  };

  const toggleMobileMenu = () => {
    setMobileMenuOpen((prev) => {
      const next = !prev;
      if (next && activeInfo) {
        setExpandedMobileGroups((curr) => ({ ...curr, [activeInfo.group.key]: true }));
      }
      return next;
    });
  };

  const closeAllMenus = () => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  };

  return (
    <nav
      ref={navRef}
      aria-label="Project workspace navigation"
      className={styles.navBar}
    >
      {/* Desktop & Tablet Navigation */}
      <div className={styles.desktop}>
        {projectGroup?.items.map(({ key, label, Icon, path }) => {
          const href = `${basePath}${path}`;
          const active = isRouteActive(path);
          return (
            <Link
              key={key}
              href={href}
              onClick={closeAllMenus}
              aria-current={active ? 'page' : undefined}
              className={`${styles.link}${active ? ` ${styles.linkActive}` : ''}`}
            >
              <Icon size={ICON_SIZE} strokeWidth={ICON_STROKE} />
              <span>{label}</span>
            </Link>
          );
        })}

        {dropdownGroups.length > 0 && <span className={styles.divider} aria-hidden="true" />}

        <div className={styles.groups}>
          {dropdownGroups.map((group) => {
            const isOpen = openDropdown === group.key;
            const isGroupActive = activeInfo?.group.key === group.key;
            const GroupLeadIcon =
              isGroupActive && activeInfo ? activeInfo.item.Icon : group.items[0].Icon;

            return (
              <div key={group.key} className={styles.group}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenDropdown((prev) => (prev === group.key ? null : group.key))
                  }
                  onKeyDown={(e) => handleTriggerKeyDown(e, group.key)}
                  className={`${styles.trigger}${isGroupActive ? ` ${styles.triggerActive}` : ''}${isOpen ? ` ${styles.triggerOpen}` : ''}`}
                >
                  <GroupLeadIcon size={ICON_SIZE} strokeWidth={ICON_STROKE} />
                  <span>{group.label}</span>
                  {isGroupActive && activeInfo && (
                    <span className={styles.activeChip}>{activeInfo.item.label}</span>
                  )}
                  <ChevronDown
                    size={14}
                    strokeWidth={2}
                    className={`${styles.chevron}${isOpen ? ` ${styles.chevronRotated}` : ''}`}
                  />
                </button>

                {isOpen && (
                  <div
                    role="menu"
                    aria-label={`${group.label} navigation`}
                    data-menu-for={group.key}
                    onKeyDown={handleMenuKeyDown}
                    className={styles.dropdown}
                  >
                    <div className={styles.dropdownLabel}>{group.label}</div>
                    {group.items.map(({ key, label, description, Icon, path }) => {
                      const href = `${basePath}${path}`;
                      const active = isRouteActive(path);
                      return (
                        <Link
                          key={key}
                          href={href}
                          role="menuitem"
                          onClick={closeAllMenus}
                          aria-current={active ? 'page' : undefined}
                          className={`${styles.menuItem}${active ? ` ${styles.menuItemActive}` : ''}`}
                        >
                          <span className={styles.menuIcon}>
                            <Icon size={ICON_SIZE} strokeWidth={ICON_STROKE} />
                          </span>
                          <span className={styles.menuCopy}>
                            <span className={styles.menuTitle}>{label}</span>
                            <span className={styles.menuDesc}>{description}</span>
                          </span>
                          {active && <span className={styles.menuDot} aria-hidden="true" />}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className={styles.actions}>
          {configGroup?.items.map(({ key, label, Icon, path }) => {
            const href = `${basePath}${path}`;
            const active = isRouteActive(path);
            return (
              <Link
                key={key}
                href={href}
                onClick={closeAllMenus}
                aria-current={active ? 'page' : undefined}
                className={`${styles.link} ${styles.settingsLink}${active ? ` ${styles.linkActive}` : ''}`}
                title={label}
              >
                <Icon size={ICON_SIZE} strokeWidth={ICON_STROKE} />
                <span className={styles.settingsLabel}>{label}</span>
              </Link>
            );
          })}

          {project?.liveUrl && (
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noreferrer"
              className={styles.liveBtn}
              title="Open Live Project"
            >
              <Globe size={14} strokeWidth={ICON_STROKE} />
              <span>Live Preview</span>
            </a>
          )}
        </div>
      </div>

      {/* Mobile Collapsible Navigation */}
      <div className={styles.mobile}>
        <div className={styles.mobileBar}>
          <button
            type="button"
            onClick={toggleMobileMenu}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle project navigation menu"
            className={styles.mobileToggle}
          >
            {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
            <span className={styles.mobileCurrent}>
              {activeInfo ? (
                <>
                  <span className={styles.mobileGroupLabel}>{activeInfo.group.label}</span>
                  <span className={styles.mobileSep}>/</span>
                  <span className={styles.mobilePage}>{activeInfo.item.label}</span>
                </>
              ) : (
                <span className={styles.mobilePage}>Project Menu</span>
              )}
            </span>
            <ChevronDown
              size={15}
              className={`${styles.chevron}${mobileMenuOpen ? ` ${styles.chevronRotated}` : ''}`}
            />
          </button>

          {project?.liveUrl && (
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noreferrer"
              className={`${styles.liveBtn} ${styles.liveBtnCompact}`}
              title="Open Live Project"
              aria-label="Open Live Project"
            >
              <Globe size={14} strokeWidth={ICON_STROKE} />
            </a>
          )}
        </div>

        {mobileMenuOpen && (
          <div className={styles.mobileDrawer}>
            {visibleGroups.map((group) => {
              const isSingleDirect = group.items.length === 1;
              const isGroupActive = activeInfo?.group.key === group.key;
              const isExpanded = expandedMobileGroups[group.key] ?? isGroupActive;

              if (isSingleDirect) {
                const { key, label, Icon, path } = group.items[0];
                const href = `${basePath}${path}`;
                const active = isRouteActive(path);
                return (
                  <div key={group.key} className={styles.mobileSection}>
                    <div className={styles.mobileEyebrow}>{group.label}</div>
                    <Link
                      href={href}
                      onClick={closeAllMenus}
                      aria-current={active ? 'page' : undefined}
                      className={`${styles.mobileItem}${active ? ` ${styles.mobileItemActive}` : ''}`}
                      data-key={key}
                    >
                      <Icon size={ICON_SIZE} strokeWidth={ICON_STROKE} />
                      <span className={styles.mobileItemLabel}>{label}</span>
                      {active && <span className={styles.menuDot} aria-hidden="true" />}
                    </Link>
                  </div>
                );
              }

              return (
                <div key={group.key} className={styles.mobileSection}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedMobileGroups((prev) => ({
                        ...prev,
                        [group.key]: !(prev[group.key] ?? isGroupActive),
                      }))
                    }
                    className={`${styles.mobileAccordion}${isGroupActive ? ` ${styles.mobileAccordionActive}` : ''}`}
                  >
                    <span className={styles.mobileEyebrow} style={{ padding: 0, margin: 0 }}>
                      {group.label}
                    </span>
                    <ChevronDown
                      size={14}
                      className={`${styles.chevron}${isExpanded ? ` ${styles.chevronRotated}` : ''}`}
                    />
                  </button>
                  {isExpanded && (
                    <div className={styles.mobileItems}>
                      {group.items.map(({ key, label, Icon, path }) => {
                        const href = `${basePath}${path}`;
                        const active = isRouteActive(path);
                        return (
                          <Link
                            key={key}
                            href={href}
                            onClick={closeAllMenus}
                            aria-current={active ? 'page' : undefined}
                            className={`${styles.mobileItem}${active ? ` ${styles.mobileItemActive}` : ''}`}
                          >
                            <Icon size={ICON_SIZE} strokeWidth={ICON_STROKE} />
                            <span className={styles.mobileItemLabel}>{label}</span>
                            {active && <span className={styles.menuDot} aria-hidden="true" />}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </nav>
  );
}
