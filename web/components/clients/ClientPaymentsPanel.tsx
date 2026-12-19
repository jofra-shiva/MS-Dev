'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { apiFetch } from '@/lib/api/client';
import type {
  ClientBillingSummary,
  ClientPaymentRecord,
  PaymentMethod,
  PaymentRecordStatus,
} from '@/types';
import { CheckCircle2, Edit3, Lock, Plus, Trash2, Wallet, X } from 'lucide-react';

interface ProjectOption {
  id: string;
  name: string;
}

interface ClientPaymentsPanelProps {
  clientId: string;
  projects: ProjectOption[];
}

const METHOD_LABEL: Record<PaymentMethod, string> = {
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
  card: 'Card',
  other: 'Other',
};

function formatCurrency(amount: number, currency = 'INR') {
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

export default function ClientPaymentsPanel({ clientId, projects }: ClientPaymentsPanelProps) {
  const [billing, setBilling] = useState<ClientBillingSummary | null>(null);
  const [payments, setPayments] = useState<ClientPaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit total amount modal
  const [showBillingModal, setShowBillingModal] = useState(false);
  const [totalInput, setTotalInput] = useState('');
  const [currencyInput, setCurrencyInput] = useState('INR');
  const [savingBilling, setSavingBilling] = useState(false);

  // Add / Edit payment modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState<ClientPaymentRecord | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [methodInput, setMethodInput] = useState<PaymentMethod>('upi');
  const [statusInput, setStatusInput] = useState<PaymentRecordStatus>('paid');
  const [projectInput, setProjectInput] = useState('');
  const [referenceInput, setReferenceInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        billing: ClientBillingSummary;
        payments: ClientPaymentRecord[];
      }>(`/api/clients/${clientId}/payments`);
      setBilling(res.billing);
      setPayments(res.payments || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load payment details');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (clientId) loadPayments();
  }, [clientId, loadPayments]);

  const openBillingModal = () => {
    setTotalInput(String(billing?.totalAmount ?? 0));
    setCurrencyInput(billing?.currency || 'INR');
    setShowBillingModal(true);
  };

  const handleSaveBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(totalInput);
    if (!Number.isFinite(numeric) || numeric < 0) {
      toast.error('Enter a valid non-negative amount');
      return;
    }
    setSavingBilling(true);
    try {
      await apiFetch(`/api/clients/${clientId}/payments`, {
        method: 'PATCH',
        body: JSON.stringify({
          totalAmount: numeric,
          currency: currencyInput.trim().toUpperCase() || 'INR',
        }),
      });
      toast.success('Total amount updated');
      setShowBillingModal(false);
      await loadPayments();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update total amount');
    } finally {
      setSavingBilling(false);
    }
  };

  const openNewPayment = () => {
    setEditingPayment(null);
    setAmountInput('');
    setDateInput(new Date().toISOString().slice(0, 10));
    setMethodInput('upi');
    setStatusInput('paid');
    setProjectInput(projects.length === 1 ? projects[0].id : '');
    setReferenceInput('');
    setNoteInput('');
    setShowPaymentModal(true);
  };

  const openEditPayment = (p: ClientPaymentRecord) => {
    setEditingPayment(p);
    setAmountInput(String(p.amount));
    setDateInput(p.date ? p.date.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setMethodInput(p.method);
    setStatusInput(p.status);
    setProjectInput(p.projectId || '');
    setReferenceInput(p.reference || '');
    setNoteInput(p.note || '');
    setShowPaymentModal(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountInput);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast.error('Enter a payment amount greater than 0');
      return;
    }
    setSavingPayment(true);
    try {
      const payload = {
        amount: numeric,
        date: dateInput,
        method: methodInput,
        status: statusInput,
        projectId: projectInput || null,
        reference: referenceInput.trim(),
        note: noteInput.trim(),
      };

      if (editingPayment) {
        await apiFetch(`/api/clients/${clientId}/payments/${editingPayment.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast.success('Payment updated');
      } else {
        await apiFetch(`/api/clients/${clientId}/payments`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Payment recorded');
      }
      setShowPaymentModal(false);
      await loadPayments();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save payment');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleMarkPaid = async (p: ClientPaymentRecord) => {
    try {
      await apiFetch(`/api/clients/${clientId}/payments/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'paid' }),
      });
      toast.success('Marked as paid');
      await loadPayments();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDeletePayment = async (p: ClientPaymentRecord) => {
    try {
      await apiFetch(`/api/clients/${clientId}/payments/${p.id}`, { method: 'DELETE' });
      toast.success('Payment removed');
      await loadPayments();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete payment');
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: 24 }}>
        <div style={{ fontSize: 13, color: 'var(--text-3)' }}>Loading payment summary...</div>
      </div>
    );
  }

  if (error || !billing) {
    return null; // Non-admins receive 403 -> payment section stays completely hidden
  }

  const currency = billing.currency || 'INR';
  const statusBadgeClass =
    billing.paymentStatus === 'paid'
      ? 'badge-completed'
      : billing.paymentStatus === 'partial'
        ? 'badge-in_progress'
        : 'badge-urgent';

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Wallet size={18} style={{ color: 'var(--accent)' }} />
            Payments
          </h2>
          <span
            className="badge"
            style={{
              background: 'var(--bg-elevated)',
              color: 'var(--text-3)',
              border: '1px solid var(--border-subtle)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Lock size={10} /> Admin &amp; Client Only
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={openBillingModal}>
            <Edit3 size={13} /> Set Total Amount
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openNewPayment}>
            <Plus size={14} /> Record Payment
          </button>
        </div>
      </div>

      {/* Summary Cards + Progress Bar inside one cohesive card */}
      <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="stats-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>
              Total Amount
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: 'var(--text-1)' }}>
              {formatCurrency(billing.totalAmount, currency)}
            </div>
          </div>

          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>
              Paid So Far
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: 'var(--success)' }}>
              {formatCurrency(billing.paidAmount, currency)}
            </div>
          </div>

          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>
              Remaining Due
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: billing.pendingAmount > 0 ? 'var(--warning)' : 'var(--success)' }}>
              {billing.pendingAmount > 0 ? formatCurrency(billing.pendingAmount, currency) : 'Settled'}
            </div>
          </div>

          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-3)', marginBottom: 6 }}>
              Payment Status
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={`badge ${statusBadgeClass}`}>{billing.paymentStatus}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>{billing.paymentProgress}%</span>
            </div>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-2)', marginBottom: 6 }}>
            <span>
              Collection Progress
              {billing.scheduledPendingAmount > 0 && (
                <span style={{ color: 'var(--text-3)' }}>
                  {' '}· {formatCurrency(billing.scheduledPendingAmount, currency)} pending confirmation
                </span>
              )}
              {billing.overpaidAmount > 0 && (
                <span style={{ color: 'var(--info)' }}>
                  {' '}· {formatCurrency(billing.overpaidAmount, currency)} overpaid
                </span>
              )}
            </span>
            <strong style={{ color: 'var(--text-1)' }}>{billing.paymentProgress}%</strong>
          </div>
          <div className="progress-bar" style={{ height: 7 }}>
            <div className="progress-fill" style={{ width: `${billing.paymentProgress}%` }} />
          </div>
        </div>

        {/* Client Confirmation Status */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            padding: '11px 14px',
            borderRadius: 10,
            background:
              billing.clientAck.status === 'confirmed'
                ? 'rgba(16, 185, 129, 0.08)'
                : billing.clientAck.status === 'disputed'
                  ? 'rgba(239, 68, 68, 0.08)'
                  : 'var(--bg-elevated)',
            border: `1px solid ${
              billing.clientAck.status === 'confirmed'
                ? 'rgba(16, 185, 129, 0.28)'
                : billing.clientAck.status === 'disputed'
                  ? 'rgba(239, 68, 68, 0.28)'
                  : 'var(--border-subtle)'
            }`,
            fontSize: 12.5,
          }}
        >
          <div>
            <strong
              style={{
                color:
                  billing.clientAck.status === 'confirmed'
                    ? 'var(--success)'
                    : billing.clientAck.status === 'disputed'
                      ? 'var(--danger)'
                      : 'var(--text-2)',
              }}
            >
              {billing.clientAck.status === 'confirmed'
                ? '✓ Confirmed by Client'
                : billing.clientAck.status === 'disputed'
                  ? '⚠ Client Raised a Payment Query'
                  : 'Awaiting Client Confirmation'}
            </strong>
            {billing.clientAck.note && (
              <span style={{ color: 'var(--text-2)', marginLeft: 8 }}>{billing.clientAck.note}</span>
            )}
          </div>
          {billing.awaitingVerificationAmount > 0 && (
            <span className="badge badge-testing">
              {formatCurrency(billing.awaitingVerificationAmount, currency)} awaiting verification
            </span>
          )}
        </div>
      </div>

      {/* Payment History Table */}
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Project</th>
              <th>Method</th>
              <th>Reference</th>
              <th>Note</th>
              <th>Status</th>
              <th>Amount</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{p.date ? new Date(p.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
                <td style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{p.projectName || 'General'}</td>
                <td style={{ fontSize: 12.5 }}>{METHOD_LABEL[p.method] || p.method}</td>
                <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{p.reference || '—'}</td>
                <td style={{ fontSize: 12.5, color: 'var(--text-2)', maxWidth: 200 }}>{p.note || '—'}</td>
                <td>
                  <span
                    className={`badge ${
                      p.status === 'paid'
                        ? 'badge-completed'
                        : p.status === 'submitted'
                          ? 'badge-testing'
                          : p.status === 'promised'
                            ? 'badge-in_progress'
                            : 'badge-pending'
                    }`}
                  >
                    {p.status === 'submitted' ? 'verify' : p.status === 'promised' ? 'due promised' : p.status}
                  </span>
                </td>
                <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatCurrency(p.amount, currency)}</td>
                <td>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'nowrap' }}>
                    {p.status !== 'paid' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        title="Verify & Mark as Paid"
                        onClick={() => handleMarkPaid(p)}
                      >
                        <CheckCircle2 size={13} /> {p.status === 'submitted' ? 'Verify' : 'Paid'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Edit payment"
                      onClick={() => openEditPayment(p)}
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Delete payment"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => handleDeletePayment(p)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-3)', padding: 28 }}>
                  No payments recorded yet. Set a total amount and record each payment received.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Set Total Amount Modal */}
      {showBillingModal && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-overlay"
          style={{ zIndex: 1000, alignItems: 'center', padding: 20 }}
          onClick={() => setShowBillingModal(false)}
        >
          <div className="modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Set Total Amount</h3>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowBillingModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveBilling} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="input-group">
                <label className="input-label">Total Agreed Amount</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 50000"
                  value={totalInput}
                  onChange={(e) => setTotalInput(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="input-group">
                <label className="input-label">Currency</label>
                <select className="input" value={currencyInput} onChange={(e) => setCurrencyInput(e.target.value)}>
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowBillingModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingBilling}>
                  {savingBilling ? 'Saving...' : 'Save Total'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Record / Edit Payment Modal */}
      {showPaymentModal && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-overlay"
          style={{ zIndex: 1000, alignItems: 'center', padding: 20 }}
          onClick={() => setShowPaymentModal(false)}
        >
          <div className="modal" style={{ maxWidth: 480, maxHeight: 'calc(100dvh - 40px)', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>
                {editingPayment ? 'Edit Payment' : 'Record Payment'}
              </h3>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowPaymentModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSavePayment} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="input-group">
                  <label className="input-label">Amount ({currency}) *</label>
                  <input
                    className="input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="e.g. 15000"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    required
                    autoFocus
                  />
                </div>
                <div className="input-group">
                  <label className="input-label">Date *</label>
                  <input
                    className="input"
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="input-group">
                  <label className="input-label">Payment Method</label>
                  <select className="input" value={methodInput} onChange={(e) => setMethodInput(e.target.value as PaymentMethod)}>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="input-group">
                  <label className="input-label">Status</label>
                  <select className="input" value={statusInput} onChange={(e) => setStatusInput(e.target.value as PaymentRecordStatus)}>
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="promised">Promised Due</option>
                    <option value="submitted">Awaiting Verification</option>
                  </select>
                </div>
              </div>

              <div className="input-group">
                <label className="input-label">Project (optional)</label>
                <select className="input" value={projectInput} onChange={(e) => setProjectInput(e.target.value)}>
                  <option value="">General / All Projects</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="input-group">
                <label className="input-label">Reference / UTR (optional)</label>
                <input
                  className="input"
                  placeholder="Transaction ID or receipt no."
                  value={referenceInput}
                  onChange={(e) => setReferenceInput(e.target.value)}
                />
              </div>

              <div className="input-group">
                <label className="input-label">Note (optional)</label>
                <textarea
                  className="input"
                  rows={2}
                  placeholder="e.g. Advance payment, Milestone 1 installment"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPaymentModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingPayment}>
                  {savingPayment ? 'Saving...' : editingPayment ? 'Update Payment' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}
