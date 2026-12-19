'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { ClientPortalPayload, MilestoneStatus, PaymentMethod } from '@/types';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  ShieldAlert,
  Wallet,
} from 'lucide-react';

const STATUS_META: Record<MilestoneStatus, { label: string; color: string; bg: string }> = {
  not_started: { label: 'Not Started', color: '#94a3b8', bg: 'rgba(148,163,184,0.16)' },
  in_progress: { label: 'In Progress', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
  under_review: { label: 'Under Review', color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
  completed: { label: 'Completed', color: '#10b981', bg: 'rgba(16,185,129,0.15)' },
  delayed: { label: 'Delayed', color: '#ef4444', bg: 'rgba(239,68,68,0.15)' },
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
  card: 'Card',
  other: 'Other',
};

function formatDate(value: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatMoney(amount: number, currency = 'INR') {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${currency} ${(amount || 0).toFixed(2)}`;
  }
}

export default function ClientPortalTokenPage() {
  const { token } = useParams<{ token: string }>();
  const [payload, setPayload] = useState<ClientPortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payment action states
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeAction, setActiveAction] = useState<'none' | 'issue' | 'due' | 'pay'>('none');
  const [issueNote, setIssueNote] = useState('');

  const [dueAmount, setDueAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueNote, setDueNote] = useState('');

  const [payTargetId, setPayTargetId] = useState<string | undefined>(undefined);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('upi');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/client-portal/${encodeURIComponent(token)}`, {
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (active) setError(data.error || 'Unable to load this project portal.');
          return;
        }
        if (active) setPayload(data as ClientPortalPayload);
      } catch {
        if (active) setError('Network error while loading the project portal.');
      } finally {
        if (active) setLoading(false);
      }
    }
    if (token) load();
    return () => {
      active = false;
    };
  }, [token]);

  const sendPaymentAction = async (body: Record<string, unknown>, successMsg: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/client-portal/${encodeURIComponent(token)}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Action failed. Please try again.' });
        return false;
      }
      setPayload(data as ClientPortalPayload);
      setFeedback({ type: 'ok', text: successMsg });
      setActiveAction('none');
      return true;
    } catch {
      setFeedback({ type: 'err', text: 'Network error. Please try again.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div className="animate-spin" style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%' }} />
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'var(--bg-primary)' }}>
        <div className="card" style={{ maxWidth: 460, width: '100%', textAlign: 'center', padding: 36 }}>
          <div style={{ display: 'inline-flex', padding: 12, borderRadius: '50%', background: 'rgba(239,68,68,0.12)', color: 'var(--danger)', marginBottom: 16 }}>
            <ShieldAlert size={28} />
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Access Unavailable</h1>
          <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6 }}>
            {error || 'This client portal link is invalid, expired, or has been revoked.'}
          </p>
        </div>
      </div>
    );
  }

  const { project, milestones, progressTimeline, deliverables, visibility, payments, meta } = payload;
  const completedMilestones = milestones.filter((m) => m.status === 'completed');
  const upcomingMilestones = milestones.filter((m) => m.status !== 'completed');
  const projStatus = STATUS_META[project.status] || STATUS_META.in_progress;
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg-primary)', color: 'var(--text-1)' }}>
      <header style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-card)', padding: '14px 24px' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/logo.png" alt="MSDev" width={30} height={30} style={{ borderRadius: 8, objectFit: 'cover' }} />
            <span style={{ fontSize: 15, fontWeight: 800 }}>MSDev Client Portal</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-3)' }}>
            <Lock size={13} />
            <span>Approved project view</span>
            {meta.expiresAt && <span>· Valid until {formatDate(meta.expiresAt)}</span>}
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 24px 56px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Project Overview */}
        <section className="card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
            <div style={{ maxWidth: 720 }}>
              <span className="badge" style={{ background: projStatus.bg, color: projStatus.color, marginBottom: 10 }}>
                {projStatus.label}
              </span>
              <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 8 }}>
                {project.name}
              </h1>
              {project.description && (
                <p style={{ fontSize: 14.5, color: 'var(--text-2)', lineHeight: 1.65 }}>
                  {project.description}
                </p>
              )}
            </div>

            {visibility.showDeliveryDate && project.expectedDeliveryDate && (
              <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: '12px 16px', minWidth: 190 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', marginBottom: 4 }}>
                  <Calendar size={12} /> Expected Delivery
                </div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{formatDate(project.expectedDeliveryDate)}</div>
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 13 }}>
              <span style={{ color: 'var(--text-2)', fontWeight: 600 }}>Overall Project Completion</span>
              <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent)' }}>{project.overallProgress}%</span>
            </div>
            <div className="progress-bar" style={{ height: 10 }}>
              <div className="progress-fill" style={{ width: `${project.overallProgress}%` }} />
            </div>
          </div>
        </section>

        {/* Payment Summary, Confirmation & Due Schedule */}
        {visibility.showPayments !== false && payments && (
          <section className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Wallet size={19} style={{ color: 'var(--accent)' }} />
                <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Payment Summary &amp; Due Schedule</h2>
              </div>
              <span
                className={`badge ${
                  payments.summary.paymentStatus === 'paid'
                    ? 'badge-completed'
                    : payments.summary.paymentStatus === 'partial'
                      ? 'badge-in_progress'
                      : 'badge-urgent'
                }`}
              >
                {payments.summary.paymentStatus} · {payments.summary.paymentProgress}%
              </span>
            </div>

            <div className="stats-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
              <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>Agreed Total</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{formatMoney(payments.summary.totalAmount, payments.summary.currency)}</div>
              </div>
              <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>Paid So Far</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--success)' }}>{formatMoney(payments.summary.paidAmount, payments.summary.currency)}</div>
              </div>
              <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>Remaining Due</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: payments.summary.pendingAmount > 0 ? 'var(--warning)' : 'var(--success)' }}>
                  {payments.summary.pendingAmount > 0
                    ? formatMoney(payments.summary.pendingAmount, payments.summary.currency)
                    : 'Fully Paid'}
                </div>
              </div>
              <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>Awaiting Check</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--info)' }}>
                  {formatMoney(payments.summary.awaitingVerificationAmount, payments.summary.currency)}
                </div>
              </div>
            </div>

            <div className="progress-bar" style={{ height: 8 }}>
              <div className="progress-fill" style={{ width: `${payments.summary.paymentProgress}%` }} />
            </div>

            {/* Confirmation Prompt */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 12,
                background:
                  payments.summary.clientAck.status === 'confirmed'
                    ? 'rgba(16,185,129,0.08)'
                    : payments.summary.clientAck.status === 'disputed'
                      ? 'rgba(239,68,68,0.08)'
                      : 'var(--bg-elevated)',
                border: `1px solid ${
                  payments.summary.clientAck.status === 'confirmed'
                    ? 'rgba(16,185,129,0.3)'
                    : payments.summary.clientAck.status === 'disputed'
                      ? 'rgba(239,68,68,0.3)'
                      : 'var(--border)'
                }`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                {payments.summary.clientAck.status === 'confirmed' ? (
                  <>
                    <strong style={{ color: 'var(--success)' }}>✓ You confirmed these payment details are correct.</strong>
                    {payments.summary.clientAck.updatedAt && (
                      <span style={{ color: 'var(--text-3)', marginLeft: 8, fontSize: 12 }}>
                        ({formatDate(payments.summary.clientAck.updatedAt)})
                      </span>
                    )}
                  </>
                ) : payments.summary.clientAck.status === 'disputed' ? (
                  <>
                    <strong style={{ color: 'var(--danger)' }}>Query sent to Admin:</strong>{' '}
                    <span style={{ color: 'var(--text-2)' }}>{payments.summary.clientAck.note}</span>
                  </>
                ) : (
                  <span>Please confirm if the agreed amount, paid amount, and remaining balance above match your records.</span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {payments.summary.clientAck.status !== 'confirmed' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy}
                    onClick={() =>
                      sendPaymentAction(
                        { action: 'confirm_summary' },
                        'Thank you! Payment summary confirmed.'
                      )
                    }
                  >
                    <Check size={14} /> Looks Correct
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setIssueNote(payments.summary.clientAck.note || '');
                    setActiveAction(activeAction === 'issue' ? 'none' : 'issue');
                  }}
                >
                  <AlertTriangle size={14} /> Report Issue
                </button>
              </div>
            </div>

            {/* Client Payment Actions */}
            {payments.summary.pendingAmount > 0 && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setDueAmount(String(payments.summary.pendingAmount));
                    setDueDate('');
                    setDueNote('');
                    setActiveAction(activeAction === 'due' ? 'none' : 'due');
                  }}
                >
                  <Calendar size={14} /> Schedule Due Date
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setPayTargetId(undefined);
                    setPayAmount(String(payments.summary.pendingAmount));
                    setPayDate(todayIso);
                    setPayMethod('upi');
                    setPayRef('');
                    setPayNote('');
                    setActiveAction(activeAction === 'pay' ? 'none' : 'pay');
                  }}
                >
                  <Wallet size={14} /> I Have Paid (Submit Reference)
                </button>
              </div>
            )}

            {feedback && (
              <div
                style={{
                  fontSize: 13,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: feedback.type === 'ok' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                  color: feedback.type === 'ok' ? 'var(--success)' : 'var(--danger)',
                }}
              >
                {feedback.text}
              </div>
            )}

            {/* Inline Action Forms */}
            {activeAction === 'issue' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendPaymentAction(
                    { action: 'report_issue', note: issueNote.trim() },
                    'Your payment query has been shared with the Admin.'
                  );
                }}
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <label className="input-label">Describe the discrepancy or question</label>
                <textarea className="input" rows={2} value={issueNote} onChange={(e) => setIssueNote(e.target.value)} required placeholder="e.g. We paid ₹100 on Dec 15 via UPI, please check." />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveAction('none')}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Send to Admin</button>
                </div>
              </form>
            )}

            {activeAction === 'due' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendPaymentAction(
                    { action: 'promise_due', amount: Number(dueAmount), dueDate, note: dueNote.trim() },
                    'Due date scheduled! We will remind you as the date approaches.'
                  );
                }}
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 12, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}
              >
                <div className="input-group">
                  <label className="input-label">Amount ({payments.summary.currency})</label>
                  <input className="input" type="number" min="1" step="0.01" value={dueAmount} onChange={(e) => setDueAmount(e.target.value)} required />
                </div>
                <div className="input-group">
                  <label className="input-label">When will you pay?</label>
                  <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
                </div>
                <div className="input-group">
                  <label className="input-label">Note (optional)</label>
                  <input className="input" placeholder="e.g. Final installment" value={dueNote} onChange={(e) => setDueNote(e.target.value)} />
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveAction('none')}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Save Due Date</button>
                </div>
              </form>
            )}

            {activeAction === 'pay' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendPaymentAction(
                    {
                      action: 'submit_payment',
                      paymentId: payTargetId,
                      amount: Number(payAmount),
                      date: payDate,
                      method: payMethod,
                      reference: payRef.trim(),
                      note: payNote.trim(),
                    },
                    'Payment reference submitted! Admin will verify and mark it Paid.'
                  );
                }}
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 12, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}
              >
                <div className="input-group">
                  <label className="input-label">Amount Paid ({payments.summary.currency})</label>
                  <input className="input" type="number" min="1" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
                </div>
                <div className="input-group">
                  <label className="input-label">Payment Date</label>
                  <input className="input" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required />
                </div>
                <div className="input-group">
                  <label className="input-label">Method</label>
                  <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="input-group">
                  <label className="input-label">UTR / Transaction Ref *</label>
                  <input className="input" placeholder="e.g. 412345678901" value={payRef} onChange={(e) => setPayRef(e.target.value)} required />
                </div>
                <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="input-label">Note (optional)</label>
                  <input className="input" placeholder="Any extra details for Admin verification" value={payNote} onChange={(e) => setPayNote(e.target.value)} />
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveAction('none')}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Submit for Verification</button>
                </div>
              </form>
            )}

            {/* Payment & Due History */}
            {payments.history.length > 0 && (
              <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 12 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date / Due</th>
                      <th>Method</th>
                      <th>Reference</th>
                      <th>Note</th>
                      <th>Status</th>
                      <th>Amount</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.history.map((item) => {
                      const isOverdue =
                        (item.status === 'promised' || item.status === 'pending') &&
                        item.dueDate &&
                        item.dueDate < todayIso;
                      return (
                        <tr key={item.id}>
                          <td style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>
                            {formatDate(item.dueDate || item.date)}
                            {isOverdue && (
                              <span style={{ color: 'var(--danger)', fontSize: 11, fontWeight: 700, marginLeft: 6 }}>
                                Overdue
                              </span>
                            )}
                          </td>
                          <td style={{ fontSize: 12.5 }}>{item.status === 'promised' ? 'Scheduled Due' : METHOD_LABEL[item.method]}</td>
                          <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{item.reference || '—'}</td>
                          <td style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{item.note || '—'}</td>
                          <td>
                            <span
                              className={`badge ${
                                item.status === 'paid'
                                  ? 'badge-completed'
                                  : item.status === 'submitted'
                                    ? 'badge-testing'
                                    : isOverdue
                                      ? 'badge-urgent'
                                      : 'badge-in_progress'
                              }`}
                            >
                              {item.status === 'submitted'
                                ? 'verifying'
                                : item.status === 'promised'
                                  ? 'due scheduled'
                                  : item.status}
                            </span>
                          </td>
                          <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {formatMoney(item.amount, payments.summary.currency)}
                          </td>
                          <td>
                            {(item.status === 'promised' || item.status === 'pending') && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  setPayTargetId(item.id);
                                  setPayAmount(String(item.amount));
                                  setPayDate(todayIso);
                                  setPayMethod('upi');
                                  setPayRef('');
                                  setPayNote(item.note || '');
                                  setActiveAction('pay');
                                }}
                              >
                                Pay Now
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Milestones */}
        {visibility.showMilestones && (
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={17} style={{ color: 'var(--success)' }} />
                  Completed Milestones
                </h2>
                <span className="badge badge-completed">{completedMilestones.length}</span>
              </div>
              {completedMilestones.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)' }}>No completed milestones published yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {completedMilestones.map((m) => (
                    <div key={m.id} style={{ padding: 14, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                        <strong style={{ fontSize: 14 }}>{m.title}</strong>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--success)' }}>100%</span>
                      </div>
                      {m.description && <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5, marginBottom: 6 }}>{m.description}</p>}
                      <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                        Completed · Target {formatDate(m.expectedCompletionDate)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <h2 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={17} style={{ color: 'var(--warning)' }} />
                  Upcoming &amp; Active Milestones
                </h2>
                <span className="badge badge-in_progress">{upcomingMilestones.length}</span>
              </div>
              {upcomingMilestones.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)' }}>No upcoming milestones scheduled.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {upcomingMilestones.map((m) => {
                    const st = STATUS_META[m.status] || STATUS_META.not_started;
                    return (
                      <div key={m.id} style={{ padding: 14, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <strong style={{ fontSize: 14 }}>{m.title}</strong>
                          <span className="badge" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                        </div>
                        {m.description && <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5, marginBottom: 8 }}>{m.description}</p>}
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-3)', marginBottom: 6 }}>
                          <span>Target: {formatDate(m.expectedCompletionDate)}</span>
                          <span style={{ fontWeight: 700, color: 'var(--text-1)' }}>{m.completionPercentage}%</span>
                        </div>
                        <div className="progress-bar" style={{ height: 5 }}>
                          <div className="progress-fill" style={{ width: `${m.completionPercentage}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Approved Progress Timeline & Deliverables */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
          {visibility.showTimeline && (
            <div className="card">
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Approved Progress Timeline</h2>
              {progressTimeline.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)' }}>No published updates yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {progressTimeline.map((entry) => (
                    <div key={entry.id} style={{ borderLeft: '2px solid var(--accent)', paddingLeft: 14, paddingBottom: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-3)' }}>
                          {formatDate(entry.publishedAt)}
                        </span>
                        {entry.milestoneTitle && (
                          <span className="badge badge-testing" style={{ textTransform: 'none' }}>{entry.milestoneTitle}</span>
                        )}
                      </div>
                      <p style={{ fontSize: 13.5, color: 'var(--text-1)', lineHeight: 1.6 }}>{entry.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {visibility.showDeliverables && (
            <div className="card">
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Approved Deliverables</h2>
              {deliverables.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)' }}>No approved deliverables published yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {deliverables.map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: 13,
                        borderRadius: 12,
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        textDecoration: 'none',
                        color: 'var(--text-1)',
                      }}
                    >
                      <span style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--bg-card)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                        <FileText size={16} />
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }} className="truncate-1">{item.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-3)' }} className="truncate-1">
                          {item.description || `${item.fileType} · ${formatDate(item.publishedAt)}`}
                        </div>
                      </div>
                      <ExternalLink size={15} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
