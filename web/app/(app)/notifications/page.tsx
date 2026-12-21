'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  ListChecks,
  FolderKanban,
  MessageSquare,
  CalendarDays,
  GitBranch,
  PanelsTopLeft,
  Building2,
  ShieldCheck,
  MailOpen,
  Mail,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import {
  subscribeToNotifications,
  markNotificationRead,
  markNotificationUnread,
  markAllNotificationsRead,
  deleteNotification,
  clearAllNotifications,
  subscribeToMyInvitations,
  acceptInvitation,
  declineInvitation,
  approveTaskMovePermission,
  declineTaskMovePermission,
} from '@/lib/firebase/firestore';

type ReadFilter = 'all' | 'unread' | 'read';
type CategoryFilter =
  | 'all'
  | 'tasks'
  | 'projects'
  | 'messages'
  | 'meetings'
  | 'github'
  | 'client_portal'
  | 'organisation';

const CATEGORIES: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'projects', label: 'Projects' },
  { id: 'messages', label: 'Messages' },
  { id: 'meetings', label: 'Meetings' },
  { id: 'github', label: 'GitHub' },
  { id: 'client_portal', label: 'Client Portal' },
  { id: 'organisation', label: 'Organisation' },
];

const CATEGORY_META: Record<string, { Icon: typeof Bell; color: string; label: string }> = {
  tasks: { Icon: ListChecks, color: '#8b5cf6', label: 'Tasks' },
  projects: { Icon: FolderKanban, color: '#38bdf8', label: 'Projects' },
  messages: { Icon: MessageSquare, color: '#f59e0b', label: 'Messages' },
  meetings: { Icon: CalendarDays, color: '#0ea5e9', label: 'Meetings' },
  github: { Icon: GitBranch, color: '#10b981', label: 'GitHub' },
  client_portal: { Icon: PanelsTopLeft, color: '#ec4899', label: 'Client Portal' },
  organisation: { Icon: Building2, color: '#34d399', label: 'Organisation' },
  security: { Icon: ShieldCheck, color: '#ef4444', label: 'Security' },
};

function inferCategory(n: any): string {
  if (n.category && CATEGORY_META[n.category]) return n.category;
  const t = String(n.type || '');
  if (t.startsWith('task_') || t === 'deadline' || t === 'mention') return 'tasks';
  if (t.startsWith('project_') || t.startsWith('milestone_')) return 'projects';
  if (t.startsWith('message_')) return 'messages';
  if (t.startsWith('meeting_')) return 'meetings';
  if (t === 'commit' || t.startsWith('github_')) return 'github';
  if (t.startsWith('client_')) return 'client_portal';
  if (t.startsWith('org_')) return 'organisation';
  return 'projects';
}

function getIsRead(n: any): boolean {
  return Boolean(n.isRead ?? n.read);
}

function formatWhen(createdAt: any): string {
  if (!createdAt) return '';
  try {
    if (typeof createdAt.toDate === 'function') {
      return formatDistanceToNow(createdAt.toDate(), { addSuffix: true });
    }
    const d = new Date(createdAt);
    if (!Number.isNaN(d.getTime())) {
      return formatDistanceToNow(d, { addSuffix: true });
    }
  } catch {
    // Ignore invalid date
  }
  return '';
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [notifs, setNotifs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [limitCount, setLimitCount] = useState(30);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  useEffect(() => {
    if (!user) return;
    const unsubNotifs = subscribeToNotifications(
      user.uid,
      (n) => {
        setNotifs(n as any[]);
        setLoading(false);
      },
      limitCount
    );
    const unsubInvites = user.email
      ? subscribeToMyInvitations(user.email.toLowerCase(), (inv) => setInvitations(inv))
      : () => {};

    return () => {
      unsubNotifs();
      unsubInvites();
    };
  }, [user, limitCount]);

  const unreadCount = useMemo(
    () => notifs.filter((n) => !getIsRead(n)).length + invitations.length,
    [notifs, invitations]
  );

  const filteredNotifs = useMemo(() => {
    return notifs.filter((n) => {
      const read = getIsRead(n);
      if (readFilter === 'unread' && read) return false;
      if (readFilter === 'read' && !read) return false;
      if (categoryFilter !== 'all' && inferCategory(n) !== categoryFilter) return false;
      return true;
    });
  }, [notifs, readFilter, categoryFilter]);

  const handleOpen = async (n: any) => {
    if (!user) return;
    if (!getIsRead(n) && n.type !== 'task_move_request') {
      await markNotificationRead(user.uid, n.id).catch(() => {});
    }
    const target = n.actionUrl || n.link;
    if (typeof target === 'string' && target.startsWith('/')) {
      router.push(target);
    }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    await markAllNotificationsRead(user.uid);
    toast.success('All notifications marked as read');
  };

  const handleClearAll = async () => {
    if (!user) return;
    if (!window.confirm('Clear all notifications? This cannot be undone.')) return;
    await clearAllNotifications(user.uid);
    toast.success('Notifications cleared');
  };

  const handleAccept = async (inv: any) => {
    if (!user || !user.email) return;
    try {
      await acceptInvitation(inv.id, user.uid, user.displayName || 'User', user.photoURL || '', user.email);
      toast.success(`Joined ${inv.projectName}!`);
    } catch {
      toast.error('Failed to accept invitation');
    }
  };

  const handleDecline = async (inv: any) => {
    try {
      await declineInvitation(inv.id);
      toast.success(`Declined invitation to ${inv.projectName}`);
    } catch {
      toast.error('Failed to decline invitation');
    }
  };

  const handleApproveMoveRequest = async (n: any) => {
    if (!user) return;
    const requesterId = n.metadata?.requesterId;
    if (!requesterId || !n.projectId || !n.taskId) return toast.error('Missing approval details');
    setApprovingId(n.id);
    try {
      await approveTaskMovePermission(n.projectId, n.taskId, requesterId, n.metadata?.taskTitle || 'Unknown');
      await markNotificationRead(user.uid, n.id);
      toast.success('Permission granted.');
    } catch {
      toast.error('Failed to approve move request');
    } finally {
      setApprovingId(null);
    }
  };

  const handleDeclineMoveRequest = async (n: any) => {
    if (!user) return;
    const requesterId = n.metadata?.requesterId;
    if (!requesterId || !n.projectId || !n.taskId) return toast.error('Missing request details');
    setApprovingId(n.id);
    try {
      await declineTaskMovePermission(n.projectId, n.taskId, requesterId, n.metadata?.taskTitle || 'Unknown');
      await markNotificationRead(user.uid, n.id);
      toast.success('Request declined.');
    } catch {
      toast.error('Failed to decline move request');
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <div className="animate-fadeIn w-full max-w-[900px] mx-auto py-4 px-2 sm:px-6">
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24, gap: 14 }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-1)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Bell size={24} style={{ color: 'var(--accent)' }} />
            Notifications
          </h1>
          <p style={{ color: 'var(--text-2)', fontSize: 13.5, marginTop: 4 }}>
            {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : 'You are all caught up.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {unreadCount > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleMarkAllRead}>
              <CheckCheck size={14} /> Mark all read
            </button>
          )}
          {notifs.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={handleClearAll}>
              <Trash2 size={14} /> Clear all
            </button>
          )}
        </div>
      </div>

      {/* Read/Unread Tabs & Category Filter Pills */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 22 }}>
        <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid var(--border-subtle)', paddingBottom: 10 }}>
          {(['all', 'unread', 'read'] as ReadFilter[]).map((tab) => {
            const active = readFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setReadFilter(tab)}
                className={active ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                style={{ textTransform: 'capitalize', borderRadius: 99 }}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                style={{
                  padding: '5px 12px',
                  borderRadius: 99,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                  background: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-2)',
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending Project Invitations */}
      {invitations.length > 0 && readFilter !== 'read' && (categoryFilter === 'all' || categoryFilter === 'projects') && (
        <section style={{ marginBottom: 22 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
            Pending Project Invitations
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {invitations.map((inv: any) => (
              <div key={inv.id} className="card" style={{ padding: 18, border: '1px solid var(--accent)' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-1)' }}>
                  Project Invitation: {inv.projectName}
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 4 }}>
                  <strong>{inv.invitedByName}</strong> invited you as <strong style={{ textTransform: 'capitalize' }}>{inv.role}</strong>.
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAccept(inv)}>Accept</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDecline(inv)}>Decline</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Notification Feed */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton" style={{ height: 82, borderRadius: 14 }} />
          ))}
        </div>
      ) : filteredNotifs.length === 0 ? (
        <div className="card" style={{ padding: 56, textAlign: 'center', color: 'var(--text-3)' }}>
          <Bell size={34} style={{ margin: '0 auto 12px', opacity: 0.45 }} />
          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)', marginBottom: 4 }}>No notifications match</div>
          <div style={{ fontSize: 13.5 }}>New task, message, project, meeting, GitHub, and client updates appear here in real time.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <AnimatePresence>
            {filteredNotifs.map((n: any) => {
              const cat = inferCategory(n);
              const meta = CATEGORY_META[cat] || CATEGORY_META.projects;
              const CatIcon = meta.Icon;
              const isRead = getIsRead(n);
              const message = n.message || n.body || '';

              return (
                <motion.div
                  key={n.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  onClick={() => handleOpen(n)}
                  style={{
                    padding: '15px 18px',
                    background: isRead ? 'var(--bg-card)' : 'var(--bg-elevated)',
                    border: `1px solid ${isRead ? 'var(--border-subtle)' : 'var(--border)'}`,
                    borderLeft: `3px solid ${isRead ? 'transparent' : meta.color}`,
                    borderRadius: 14,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 14,
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      background: `${meta.color}18`,
                      color: meta.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <CatIcon size={17} strokeWidth={1.9} />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ fontSize: 14, fontWeight: isRead ? 600 : 800, color: 'var(--text-1)' }}>
                        {n.title}
                      </div>
                      <span style={{ fontSize: 11.5, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                        {formatWhen(n.createdAt)}
                      </span>
                    </div>

                    <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 4, lineHeight: 1.5 }}>
                      {message}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text-3)' }}>
                        <span style={{ padding: '2px 8px', borderRadius: 99, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                          {meta.label}
                        </span>
                        {n.actorName && <span>by {n.actorName}</span>}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title={isRead ? 'Mark as unread' : 'Mark as read'}
                          onClick={() => (isRead ? markNotificationUnread(user!.uid, n.id) : markNotificationRead(user!.uid, n.id))}
                        >
                          {isRead ? <Mail size={14} /> : <MailOpen size={14} />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Delete notification"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => deleteNotification(user!.uid, n.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {!isRead && n.type === 'task_move_request' && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 12 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={approvingId === n.id}
                          onClick={() => handleApproveMoveRequest(n)}
                        >
                          <Check size={14} /> Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={approvingId === n.id}
                          onClick={() => handleDeclineMoveRequest(n)}
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {notifs.length >= limitCount && (
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLimitCount((c) => c + 30)}>
                Load more notifications
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
