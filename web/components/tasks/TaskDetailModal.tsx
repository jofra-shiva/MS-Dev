'use client';
import { useState, useEffect } from 'react';
import { Task, Comment, Meeting, TaskStatus } from '@/types';
import { updateTask, deleteTask, subscribeToComments, addComment, logActivity, subscribeToMeetings, approveTaskMovePermission, declineTaskMovePermission } from '@/lib/firebase/firestore';
import { useAuth } from '@/lib/hooks/useAuth';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

interface Props { task: Task; projectId: string; onClose: () => void; }

// ── Stage pipeline definition ─────────────────────────────────────────────────
const STAGES: { id: TaskStatus; label: string; emoji: string; color: string }[] = [
  { id: 'pending',       label: 'Pending',       emoji: '📌', color: '#64748B' },
  { id: 'in_progress',   label: 'In Progress',   emoji: '🔄', color: '#F59E0B' },
  { id: 'testing',       label: 'Testing',       emoji: '🧪', color: '#3B82F6' },
  { id: 'github_pushed', label: 'GitHub',        emoji: '🐙', color: '#8B5CF6' },
  { id: 'deployed',      label: 'Deployed',      emoji: '🚀', color: '#EC4899' },
  { id: 'completed',     label: 'Completed',     emoji: '✅', color: '#10B981' },
];

const PRIORITY_COLOR: Record<string, string> = { low: '#22c55e', medium: '#3B82F6', high: '#F59E0B', urgent: '#EF4444' };
const TYPE_ICON: Record<string, string>       = { bug: '🐛', feature: '✨', improvement: '🔧' };

export default function TaskDetailModal({ task, projectId, onClose }: Props) {
  const { user } = useAuth();
  const [comments, setComments]           = useState<Comment[]>([]);
  const [meetings, setMeetings]           = useState<Meeting[]>([]);
  const [newComment, setNewComment]       = useState('');
  const [editing, setEditing]             = useState(false);
  const [movingTo, setMovingTo]           = useState<TaskStatus | null>(null);
  const [form, setForm] = useState({
    title:       task.title,
    description: task.description,
    progress:    task.progress,
    status:      task.status,
    priority:    task.priority,
    type:        task.type || 'feature',
    meetingId:   task.meetingId || 'none',
  });
  const [saving,          setSaving]          = useState(false);
  const [commenting,      setCommenting]      = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [previewImage,    setPreviewImage]    = useState<string | null>(null);

  useEffect(() => {
    const u1 = subscribeToComments(projectId, task.id, setComments);
    const u2 = subscribeToMeetings(projectId, setMeetings);
    return () => { u1(); u2(); };
  }, [projectId, task.id]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const toDate = (v: any) => {
    if (!v) return null;
    return typeof v?.toDate === 'function' ? v.toDate() : new Date(v);
  };
  const fmtDate = (v: any) => {
    const d = toDate(v);
    if (!d || isNaN(d.getTime())) return '—';
    return `${d.toLocaleDateString('en-GB')} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };
  const currentStageIdx = STAGES.findIndex(s => s.id === task.status);
  const currentStage    = STAGES[currentStageIdx] ?? STAGES[0];
  const prevStage       = STAGES[currentStageIdx - 1] ?? null;
  const nextStage       = STAGES[currentStageIdx + 1] ?? null;

  const isAssignee   = user?.uid === task.assigneeId;
  const isSuperAdmin = user?.email === 'shivaprakash3115@gmail.com';

  // ── Move stage ─────────────────────────────────────────────────────────────
  const handleMoveStage = async (targetStatus: TaskStatus) => {
    if (!user) return;
    setMovingTo(targetStatus);
    try {
      const isUnassigned = !task.assigneeId;
      const selfAssign = isUnassigned ? {
        assigneeId:    user.uid,
        assigneeName:  user.displayName || 'Unknown',
        assigneePhoto: user.photoURL    || '',
      } : {};
      const targetStage = STAGES.find(s => s.id === targetStatus)!;
      const progressMap: Record<string, number> = {
        pending: 0, in_progress: 30, testing: 75, github_pushed: 100, deployed: 100, completed: 100,
      };
      await updateTask(projectId, task.id, {
        status:   targetStatus,
        progress: progressMap[targetStatus] ?? task.progress,
        ...selfAssign,
        lastMovedBy: { uid: user.uid, name: user.displayName || 'Unknown', photo: user.photoURL || '', date: new Date() },
        ...(targetStatus === 'completed' && task.status !== 'completed' ? {
          completedBy: { uid: user.uid, name: user.displayName || 'Unknown', photo: user.photoURL || '', date: new Date() }
        } : {}),
        ...(targetStatus !== 'completed' && task.status === 'completed' ? { completedBy: null } : {}),
      });
      await logActivity(projectId, {
        type: targetStatus === 'completed' ? 'task_completed' : 'task_updated',
        userId: user.uid, userName: user.displayName || '', userPhoto: user.photoURL || '',
        taskId: task.id, taskTitle: task.title,
        metadata: { from: task.status, to: targetStatus },
      });
      toast.success(`${targetStage.emoji} Moved to ${targetStage.label}!`);
      onClose();
    } catch { toast.error('Failed to move task'); }
    finally { setMovingTo(null); }
  };

  // ── Save edit ──────────────────────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true);
    try {
      await updateTask(projectId, task.id, {
        ...form,
        meetingId: form.meetingId === 'none' ? null : form.meetingId,
        lastMovedBy: { uid: user!.uid, name: user!.displayName || 'Unknown', photo: user!.photoURL || '', date: new Date() },
        ...(form.status === 'completed' && task.status !== 'completed' ? {
          completedBy: { uid: user!.uid, name: user!.displayName || 'Unknown', photo: user!.photoURL || '', date: new Date() }
        } : {}),
        ...(form.status !== 'completed' && task.status === 'completed' ? { completedBy: null } : {}),
      });
      await logActivity(projectId, { type: 'task_updated', userId: user!.uid, userName: user!.displayName || '', userPhoto: user!.photoURL || '', taskId: task.id, taskTitle: form.title, metadata: {} });
      toast.success('Task updated');
      setEditing(false);
    } catch { toast.error('Update failed'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    await deleteTask(projectId, task.id);
    toast.success('Task deleted');
    onClose();
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !user) return;
    setCommenting(true);
    try {
      await addComment(projectId, task.id, { authorId: user.uid, authorName: user.displayName || '', authorPhoto: user.photoURL || '', text: newComment.trim(), attachments: [] });
      setNewComment('');
    } finally { setCommenting(false); }
  };

  const handleApproveMove  = async (id: string) => { try { await approveTaskMovePermission(projectId, task.id, id, task.title); toast.success('Permission granted!'); } catch { toast.error('Failed'); } };
  const handleDeclineMove  = async (id: string) => { try { await declineTaskMovePermission(projectId, task.id, id, task.title); toast.success('Declined.'); } catch { toast.error('Failed'); } };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <AnimatePresence>
      <div
        key="task-detail-overlay"
        onClick={e => e.target === e.currentTarget && onClose()}
        style={{
          position: 'fixed', inset: 0, zIndex: 500,
          display: 'flex', alignItems: 'flex-end',
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)',
        }}
      >
        {/* ── Sheet on mobile, centered modal on desktop ── */}
        <motion.div
          key="task-detail-modal"
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          onClick={e => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: 700,
            maxHeight: '94dvh',
            margin: '0 auto',
            borderRadius: '20px 20px 0 0',
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            boxShadow: '0 -20px 60px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* ── Drag handle (mobile cue) ── */}
          <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 0' }}>
            <div style={{ width: 36, height: 4, borderRadius: 99, background: 'var(--border)' }} />
          </div>

          {/* ── Hero status banner ── */}
          <div style={{
            margin: '12px 16px 0',
            borderRadius: 14,
            padding: '14px 16px',
            background: `linear-gradient(135deg, ${currentStage.color}22 0%, ${currentStage.color}10 100%)`,
            border: `1px solid ${currentStage.color}35`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
          }}>
            {/* Stage pipeline visual */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {STAGES.map((s, i) => {
                const isCurrent = s.id === task.status;
                const isPast    = i < currentStageIdx;
                return (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <div style={{
                      fontSize: isCurrent ? 13 : 11,
                      fontWeight: isCurrent ? 800 : 500,
                      padding: isCurrent ? '4px 10px' : '2px 7px',
                      borderRadius: 99,
                      background: isCurrent ? s.color : isPast ? `${s.color}20` : 'transparent',
                      color: isCurrent ? '#fff' : isPast ? s.color : 'var(--text-3)',
                      border: isCurrent ? 'none' : `1px solid ${isPast ? s.color + '40' : 'var(--border)'}`,
                      transition: 'all 0.2s',
                      whiteSpace: 'nowrap',
                    }}>
                      {s.emoji} {s.label}
                    </div>
                    {i < STAGES.length - 1 && (
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={isPast ? currentStage.color : 'var(--border)'} strokeWidth="2.5">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
            {/* Close button */}
            <button
              onClick={onClose}
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid var(--border)', color: 'var(--text-2)', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          {/* ── Scrollable body ── */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 16px 0' }}>

            {/* Title + badges */}
            <div style={{ marginBottom: 16 }}>
              {editing
                ? <input className="input" style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
                : <h2 style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.3, marginBottom: 10, color: 'var(--text-1)' }}>{task.title}</h2>
              }
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 800, background: '#8B5CF615', color: '#a78bfa', padding: '3px 9px', borderRadius: 6 }}>{task.ticketId || 'TOKEN'}</span>
                <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 99, background: `${PRIORITY_COLOR[task.priority]}20`, color: PRIORITY_COLOR[task.priority], fontWeight: 700 }}>{task.priority.toUpperCase()}</span>
                <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 99, background: 'var(--bg-elevated)', color: 'var(--text-2)', fontWeight: 600 }}>{TYPE_ICON[task.type]} {task.type}</span>
                {task.module && <span style={{ fontSize: 11, background: 'var(--bg-elevated)', color: 'var(--text-3)', padding: '3px 9px', borderRadius: 99 }}>📦 {task.module}</span>}
                {task.githubRef?.lastCommitSha && <span style={{ fontSize: 11, background: 'rgba(16,185,129,0.12)', color: 'var(--success)', padding: '3px 9px', borderRadius: 99, fontFamily: 'monospace' }}>⚡ {task.githubRef.lastCommitSha.slice(0, 7)}</span>}
              </div>
            </div>

            {/* Permission requests */}
            {isAssignee && task.moveRequests && task.moveRequests.length > 0 && (
              <div style={{ marginBottom: 16, padding: 14, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#F59E0B', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  🛡️ Permission Requests
                </div>
                {task.moveRequests.map(reqId => (
                  <div key={reqId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-elevated)', padding: '8px 12px', borderRadius: 8, marginTop: 8 }}>
                    <span style={{ fontSize: 13, color: 'var(--text-1)' }}>Someone requested to move this task.</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => handleDeclineMove(reqId)}>Decline</button>
                      <button className="btn btn-primary btn-sm" onClick={() => handleApproveMove(reqId)}>Approve</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Info grid — 2-col on desktop, 1-col on mobile */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 190px', gap: 16 }} className="task-detail-grid">
              {/* ── LEFT: main content ── */}
              <div>
                {/* Description */}
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Description</div>
                  {editing
                    ? <textarea className="input" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={4} style={{ width: '100%' }} />
                    : <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.7, background: 'var(--bg-elevated)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border-subtle)', margin: 0 }}>{task.description || 'No description.'}</p>
                  }
                </div>

                {/* Progress */}
                <div style={{ marginBottom: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Progress</span>
                    <span style={{ fontSize: 11, fontWeight: 800, color: currentStage.color }}>{editing ? form.progress : task.progress}%</span>
                  </div>
                  {editing
                    ? <input type="range" min={0} max={100} step={5} value={form.progress} onChange={e => setForm(f => ({ ...f, progress: Number(e.target.value) }))} style={{ width: '100%', accentColor: currentStage.color }} />
                    : (
                      <div style={{ height: 8, background: 'var(--bg-elevated)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ height: '100%', borderRadius: 99, background: `linear-gradient(90deg, ${currentStage.color}, ${currentStage.color}cc)`, width: `${task.progress}%`, transition: 'width 0.5s ease' }} />
                      </div>
                    )
                  }
                </div>

                {/* GitHub commit */}
                {task.githubRef?.lastCommitMessage && (
                  <div style={{ marginBottom: 16, padding: '12px 14px', background: 'rgba(16,185,129,0.08)', borderRadius: 10, borderLeft: '3px solid var(--success)' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--success)', textTransform: 'uppercase', marginBottom: 6 }}>Latest Commit</div>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.5 }}>{task.githubRef.lastCommitMessage}</div>
                  </div>
                )}

                {/* Audit trail */}
                <div style={{ marginBottom: 16, padding: '12px 14px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Audit Trail</div>
                  {[
                    { label: 'Created',      value: fmtDate(task.createdAt) },
                    { label: 'Last updated', value: fmtDate(task.updatedAt) },
                    { label: 'Updated by',   value: task.lastMovedBy ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {task.lastMovedBy.photo && <img src={task.lastMovedBy.photo} style={{ width: 16, height: 16, borderRadius: '50%' }} alt="" />}
                        {task.lastMovedBy.name}
                      </span>
                    ) : '—' },
                    { label: 'Completed',    value: task.completedAt ? fmtDate(task.completedAt) : 'Not completed yet' },
                    { label: 'Completed by', value: task.completedBy ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {task.completedBy.photo && <img src={task.completedBy.photo} style={{ width: 16, height: 16, borderRadius: '50%' }} alt="" />}
                        {task.completedBy.name}
                      </span>
                    ) : '—' },
                  ].map(({ label, value }) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '6px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontSize: 12, color: 'var(--text-3)', flexShrink: 0 }}>{label}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-1)', textAlign: 'right' }}>{value}</span>
                    </div>
                  ))}
                </div>

                {/* Attachments */}
                {task.attachments?.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Screenshots</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 10 }}>
                      {task.attachments.map((a, i) => (
                        <div key={i} onClick={() => setPreviewImage(a.url)} style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border-subtle)', aspectRatio: '16/9', cursor: 'zoom-in', background: 'var(--bg-elevated)' }}>
                          <img src={a.url} alt={`Screenshot ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Comments */}
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>Comments ({comments.length})</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
                    {comments.map(c => (
                      <div key={c.id} style={{ display: 'flex', gap: 10 }}>
                        {c.authorPhoto
                          ? <img src={c.authorPhoto} className="avatar avatar-sm" style={{ flexShrink: 0 }} alt="" />
                          : <div className="avatar-placeholder" style={{ width: 28, height: 28, fontSize: 9, flexShrink: 0 }}>{c.authorName.slice(0, 2).toUpperCase()}</div>
                        }
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                            <span style={{ fontSize: 12, fontWeight: 700 }}>{c.authorName}</span>
                            <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{(c.createdAt as any)?.toDate ? formatDistanceToNow((c.createdAt as any).toDate(), { addSuffix: true }) : ''}</span>
                          </div>
                          <div style={{ fontSize: 13, color: 'var(--text-2)', background: 'var(--bg-elevated)', padding: '9px 13px', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>{c.text}</div>
                        </div>
                      </div>
                    ))}
                    {comments.length === 0 && <div style={{ color: 'var(--text-3)', fontSize: 13, fontStyle: 'italic' }}>No comments yet.</div>}
                  </div>
                  <form onSubmit={handleComment} style={{ display: 'flex', gap: 8 }}>
                    <input className="input" placeholder="Add a comment…" value={newComment} onChange={e => setNewComment(e.target.value)} style={{ flex: 1 }} />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!newComment.trim() || commenting}>Send</button>
                  </form>
                </div>
              </div>

              {/* ── RIGHT: sidebar meta ── */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Assignee */}
                <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 7 }}>Assignee</div>
                  {task.assigneeName ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {task.assigneePhoto
                        ? <img src={task.assigneePhoto} style={{ width: 28, height: 28, borderRadius: '50%', border: `2px solid ${currentStage.color}60` }} alt="" />
                        : <div className="avatar-placeholder" style={{ width: 28, height: 28, fontSize: 9 }}>{task.assigneeName.slice(0, 2).toUpperCase()}</div>
                      }
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{task.assigneeName}</span>
                    </div>
                  ) : <span style={{ fontSize: 13, color: 'var(--text-3)' }}>Unassigned</span>}
                </div>

                {/* Due date */}
                <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5 }}>Due Date</div>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{task.dueDate ? new Date((task.dueDate as any).toDate?.() || task.dueDate).toLocaleDateString('en-GB') : '—'}</span>
                </div>

                {/* Meeting */}
                {task.meetingId && (
                  <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5 }}>Meeting</div>
                    <span style={{ fontSize: 13 }}>📅 {meetings.find(m => m.id === task.meetingId)?.name || 'Linked'}</span>
                  </div>
                )}

                {/* Created */}
                <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5 }}>Created</div>
                  <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{(task.createdAt as any)?.toDate ? formatDistanceToNow((task.createdAt as any).toDate(), { addSuffix: true }) : '—'}</span>
                </div>

                {/* Tags */}
                {task.tags?.length > 0 && (
                  <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 7 }}>Tags</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {task.tags.map(t => <span key={t} style={{ fontSize: 10, background: 'rgba(99,102,241,0.12)', color: 'var(--accent)', padding: '2px 8px', borderRadius: 99 }}>#{t}</span>)}
                    </div>
                  </div>
                )}

                {/* Edit fields (shown when editing) */}
                {editing && (
                  <>
                    <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', marginBottom: 6 }}>Status</div>
                      <select className="input" style={{ fontSize: 12 }} value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as any }))}>
                        {STAGES.map(s => <option key={s.id} value={s.id}>{s.emoji} {s.label}</option>)}
                      </select>
                    </div>
                    <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', marginBottom: 6 }}>Priority</div>
                      <select className="input" style={{ fontSize: 12 }} value={form.priority} onChange={e => setForm(f => ({ ...f, priority: e.target.value as any }))}>
                        <option value="low">Low</option><option value="medium">Medium</option>
                        <option value="high">High</option><option value="urgent">Urgent</option>
                      </select>
                    </div>
                    <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', marginBottom: 6 }}>Meeting</div>
                      <select className="input" style={{ fontSize: 12 }} value={form.meetingId} onChange={e => setForm(f => ({ ...f, meetingId: e.target.value }))}>
                        <option value="none">No Meeting</option>
                        {meetings.map(m => <option key={m.id} value={m.id}>{m.name || 'Unnamed'}</option>)}
                      </select>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* ── Sticky bottom bar ─────────────────────────────────────────── */}
          <div style={{
            padding: '12px 16px 16px',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            flexShrink: 0,
          }}>
            {/* ── Stage navigation (always visible on mobile) ── */}
            {!editing && (
              <div style={{ display: 'flex', gap: 8 }}>
                {prevStage && (
                  <button
                    onClick={() => handleMoveStage(prevStage.id)}
                    disabled={!!movingTo}
                    style={{
                      flex: 1, padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700,
                      background: 'var(--bg-elevated)', border: `1px solid var(--border)`,
                      color: 'var(--text-2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: 'all 0.15s',
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                    {prevStage.emoji} {prevStage.label}
                  </button>
                )}
                {nextStage && (
                  <button
                    onClick={() => handleMoveStage(nextStage.id)}
                    disabled={!!movingTo}
                    style={{
                      flex: nextStage && prevStage ? 1.4 : 1, padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700,
                      background: `linear-gradient(135deg, ${nextStage.color}, ${nextStage.color}bb)`,
                      border: 'none', color: '#fff', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                      boxShadow: `0 4px 14px ${nextStage.color}50`, transition: 'all 0.15s',
                      opacity: movingTo ? 0.7 : 1,
                    }}
                  >
                    {movingTo === nextStage.id ? '⟳' : `${nextStage.emoji} Move to ${nextStage.label}`}
                    {movingTo !== nextStage.id && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>}
                  </button>
                )}
                {!nextStage && task.status === 'completed' && (
                  <div style={{ flex: 1, padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', color: 'var(--success)', textAlign: 'center' }}>
                    ✅ Task Complete!
                  </div>
                )}
              </div>
            )}

            {/* ── Action buttons row ── */}
            <div style={{ display: 'flex', gap: 8 }}>
              {editing ? (
                <>
                  <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={saving} style={{ flex: 1 }}>{saving ? 'Saving…' : 'Save Changes'}</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>Cancel</button>
                </>
              ) : (
                <>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)} style={{ flex: 1 }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: 5 }}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    Edit
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => setShowDeleteConfirm(true)}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: 5 }}><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* ── Delete Confirm ── */}
      {showDeleteConfirm && (
        <div key="delete-modal" style={{ position: 'fixed', inset: 0, zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }} onClick={() => setShowDeleteConfirm(false)}>
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} onClick={e => e.stopPropagation()}
            style={{ background: 'var(--bg-card)', padding: 24, borderRadius: 16, border: '1px solid var(--border)', boxShadow: '0 20px 40px rgba(0,0,0,0.4)', maxWidth: 400, width: '90%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(239,68,68,0.1)', color: 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Delete Task?</h3>
            </div>
            <p style={{ color: 'var(--text-2)', fontSize: 14, marginBottom: 24, lineHeight: 1.5 }}>This action cannot be undone.</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
              <button className="btn btn-danger" onClick={handleDelete}>Delete Task</button>
            </div>
          </motion.div>
        </div>
      )}

      {/* ── Image lightbox ── */}
      {previewImage && (
        <div key="lightbox" style={{ position: 'fixed', inset: 0, zIndex: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(6px)' }} onClick={() => setPreviewImage(null)}>
          <button onClick={() => setPreviewImage(null)} style={{ position: 'absolute', top: 20, right: 20, background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', width: 40, height: 40, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          <motion.img initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} src={previewImage} alt="Preview" style={{ maxWidth: '90vw', maxHeight: '90vh', objectFit: 'contain', borderRadius: 10, boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }} onClick={e => e.stopPropagation()} />
        </div>
      )}
    </AnimatePresence>
  );
}
