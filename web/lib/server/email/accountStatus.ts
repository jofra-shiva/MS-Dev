import { sendTransactionalEmail } from '@/lib/server/email/provider';
import { escapeHtml } from '@/lib/server/organisations';

export type AccountStatusAction = 'suspended' | 'disabled' | 'restored' | 'deleted' | 'removed';

export interface SendAccountStatusEmailInput {
  to: string;
  recipientName: string;
  action: AccountStatusAction;
  actorName: string;
  actorRole: string; // e.g. "Super Admin" or "Organisation Admin"
  organisationName?: string | null;
  reason?: string | null;
}

const COPY: Record<AccountStatusAction, { subject: string; heading: string; summary: string; color: string }> = {
  suspended: {
    subject: 'Your MSDev Account Has Been Suspended',
    heading: 'Account Suspended',
    summary: 'Your access to MSDev has been temporarily suspended.',
    color: '#f59e0b',
  },
  disabled: {
    subject: 'Your MSDev Account Has Been Disabled',
    heading: 'Account Disabled',
    summary: 'Your MSDev account has been disabled by an administrator.',
    color: '#ef4444',
  },
  restored: {
    subject: 'Your MSDev Account Has Been Restored',
    heading: 'Account Restored',
    summary: 'Your access to MSDev has been restored. You can sign in again.',
    color: '#34d399',
  },
  deleted: {
    subject: 'Your MSDev Account Has Been Deleted',
    heading: 'Account Deleted',
    summary: 'Your MSDev login account has been removed from the platform.',
    color: '#ef4444',
  },
  removed: {
    subject: 'Your Organisation Membership Was Updated',
    heading: 'Removed from Organisation',
    summary: 'You have been removed from an organisation workspace on MSDev.',
    color: '#f59e0b',
  },
};

export async function sendAccountStatusEmail(input: SendAccountStatusEmailInput) {
  const c = COPY[input.action];
  const scopeText = input.organisationName
    ? `Organisation: ${input.organisationName}`
    : 'Scope: MSDev Platform';
  const reasonLine = input.reason?.trim() ? input.reason.trim() : null;

  const subject = input.organisationName
    ? `${c.subject} – ${input.organisationName}`
    : c.subject;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0a0f1e;color:#f0faf7;border-radius:12px;border:1px solid #1e3250;">
      <h2 style="margin:0 0 12px;color:${c.color};">${escapeHtml(c.heading)}</h2>
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        Hello ${escapeHtml(input.recipientName || 'User')},
      </p>
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        ${escapeHtml(c.summary)}
      </p>
      <div style="margin:18px 0;padding:14px 16px;border-radius:8px;background:#131f35;border:1px solid #1e3250;font-size:13px;line-height:1.7;color:#e2e8f0;">
        <div><strong>Action by:</strong> ${escapeHtml(input.actorName)} (${escapeHtml(input.actorRole)})</div>
        <div><strong>${escapeHtml(scopeText)}</strong></div>
        ${reasonLine ? `<div><strong>Reason:</strong> ${escapeHtml(reasonLine)}</div>` : ''}
      </div>
      <p style="font-size:12px;line-height:1.5;color:#94a3b8;">
        Your previous project activity records remain preserved for audit integrity.
        If you believe this was a mistake, please contact your administrator.
      </p>
    </div>
  `;

  const text = [
    `Hello ${input.recipientName || 'User'},`,
    '',
    c.summary,
    '',
    `Action by: ${input.actorName} (${input.actorRole})`,
    scopeText,
    reasonLine ? `Reason: ${reasonLine}` : '',
    '',
    'Your previous project activity records remain preserved for audit integrity.',
    'If you believe this was a mistake, please contact your administrator.',
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail({
    to: input.to,
    subject,
    html,
    text,
  });
}
