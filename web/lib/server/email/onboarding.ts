import { sendTransactionalEmail } from '@/lib/server/email/provider';
import { escapeHtml } from '@/lib/server/organisations';

function resolveBaseUrl(baseUrl?: string): string {
  if (baseUrl) return baseUrl.replace(/\/+$/, '');
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  return 'https://msdev-eight.vercel.app';
}

function wrapEmailHtml(heading: string, headingColor: string, bodyHtml: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0a0f1e;color:#f0faf7;border-radius:12px;border:1px solid #1e3250;">
      <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:#34d399;text-transform:uppercase;margin-bottom:8px;">MSDev</div>
      <h2 style="margin:0 0 12px;color:${headingColor};font-size:20px;">${escapeHtml(heading)}</h2>
      ${bodyHtml}
      <p style="font-size:11.5px;line-height:1.5;color:#64748b;margin-top:24px;border-top:1px solid #1e3250;padding-top:12px;">
        This is an automated message from MSDev. If you did not request this, you can safely ignore it.
      </p>
    </div>
  `;
}

export async function sendVerificationLinkEmail(input: {
  to: string;
  recipientName: string;
  verificationLink: string;
}) {
  const safeName = escapeHtml(input.recipientName || 'there');
  const safeLink = escapeHtml(input.verificationLink);

  const html = wrapEmailHtml(
    'Verify Your Email Address',
    '#34d399',
    `
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        Hello ${safeName},
      </p>
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        Welcome to MSDev! Click the button below to verify your email address and activate your account access.
      </p>
      <div style="margin:22px 0;">
        <a href="${safeLink}" style="display:inline-block;padding:12px 22px;background:#34d399;color:#04120c;font-weight:700;font-size:14px;text-decoration:none;border-radius:8px;">
          Verify Email Address
        </a>
      </div>
      <p style="font-size:12px;line-height:1.5;color:#94a3b8;word-break:break-all;">
        If the button doesn&apos;t work, copy and paste this link into your browser:<br />
        ${safeLink}
      </p>
    `
  );

  const text = [
    `Hello ${input.recipientName || 'there'},`,
    '',
    'Welcome to MSDev! Verify your email address by opening the link below:',
    input.verificationLink,
    '',
    'If you did not create this account, you can safely ignore this email.',
  ].join('\n');

  return sendTransactionalEmail({
    to: input.to,
    subject: 'Verify Your Email – MSDev',
    html,
    text,
  });
}

export async function sendOrgRequestSubmittedEmail(input: {
  to: string;
  ownerName: string;
  orgName: string;
}) {
  const html = wrapEmailHtml(
    'Organisation Request Submitted',
    '#38bdf8',
    `
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        Hello ${escapeHtml(input.ownerName || 'there')},
      </p>
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        We received your request to register <strong>${escapeHtml(input.orgName)}</strong> on MSDev.
      </p>
      <div style="margin:18px 0;padding:14px 16px;border-radius:8px;background:#131f35;border:1px solid #1e3250;font-size:13px;line-height:1.7;color:#e2e8f0;">
        <div><strong>Organisation:</strong> ${escapeHtml(input.orgName)}</div>
        <div><strong>Status:</strong> Pending Super Admin Approval</div>
      </div>
      <p style="font-size:13.5px;line-height:1.6;color:#cbd5e1;">
        Once the Super Admin approves your organisation, we will notify you by email and you can immediately start adding employees, clients, and projects.
      </p>
    `
  );

  const text = [
    `Hello ${input.ownerName || 'there'},`,
    '',
    `We received your request to register "${input.orgName}" on MSDev.`,
    'Status: Pending Super Admin Approval',
    '',
    'Once approved, you will receive an email and can immediately start adding employees, clients, and projects.',
  ].join('\n');

  return sendTransactionalEmail({
    to: input.to,
    subject: `Organisation Request Received – ${input.orgName}`,
    html,
    text,
  });
}

export async function sendOrgRequestAdminAlertEmail(input: {
  to: string;
  orgName: string;
  ownerName: string;
  ownerEmail: string;
  organisationType: string;
  teamSize: string;
  baseUrl?: string;
}) {
  const reviewUrl = `${resolveBaseUrl(input.baseUrl)}/super-admin/organisations?tab=requests`;
  const html = wrapEmailHtml(
    'New Organisation Approval Request',
    '#f59e0b',
    `
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        A verified user has submitted a new organisation registration request awaiting your approval.
      </p>
      <div style="margin:18px 0;padding:14px 16px;border-radius:8px;background:#131f35;border:1px solid #1e3250;font-size:13px;line-height:1.7;color:#e2e8f0;">
        <div><strong>Organisation:</strong> ${escapeHtml(input.orgName)}</div>
        <div><strong>Type:</strong> ${escapeHtml(input.organisationType)}</div>
        <div><strong>Team Size:</strong> ${escapeHtml(input.teamSize)}</div>
        <div><strong>Owner:</strong> ${escapeHtml(input.ownerName)} (${escapeHtml(input.ownerEmail)})</div>
      </div>
      <div style="margin:20px 0;">
        <a href="${escapeHtml(reviewUrl)}" style="display:inline-block;padding:11px 20px;background:#34d399;color:#04120c;font-weight:700;font-size:13.5px;text-decoration:none;border-radius:8px;">
          Review Request
        </a>
      </div>
    `
  );

  const text = [
    'New Organisation Approval Request on MSDev',
    '',
    `Organisation: ${input.orgName}`,
    `Type: ${input.organisationType}`,
    `Team Size: ${input.teamSize}`,
    `Owner: ${input.ownerName} (${input.ownerEmail})`,
    '',
    `Review here: ${reviewUrl}`,
  ].join('\n');

  return sendTransactionalEmail({
    to: input.to,
    subject: `Approval Required: ${input.orgName} – MSDev`,
    html,
    text,
  });
}

export async function sendOrgRequestDecisionEmail(input: {
  to: string;
  ownerName: string;
  orgName: string;
  decision: 'approved' | 'rejected';
  reason?: string | null;
  orgId?: string | null;
  baseUrl?: string;
}) {
  const isApproved = input.decision === 'approved';
  const appUrl = resolveBaseUrl(input.baseUrl);
  const nextUrl =
    isApproved && input.orgId
      ? `${appUrl}/onboarding?orgId=${encodeURIComponent(input.orgId)}&welcome=1`
      : `${appUrl}/onboarding`;
  const hubUrl = isApproved && input.orgId ? `${appUrl}/organisations/${encodeURIComponent(input.orgId)}` : nextUrl;
  const reasonLine = input.reason?.trim() || null;

  if (isApproved) {
    const safeOwner = escapeHtml(input.ownerName || 'Leader');
    const safeOrg = escapeHtml(input.orgName);
    const safeNext = escapeHtml(nextUrl);
    const safeHub = escapeHtml(hubUrl);

    const html = `
      <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;padding:0;background:#070c18;color:#f0faf7;border-radius:16px;overflow:hidden;border:1px solid #1c3252;">
        <div style="background:linear-gradient(135deg,#064e3b 0%,#0b1c36 55%,#0f172a 100%);padding:36px 32px 28px;text-align:center;border-bottom:1px solid rgba(52,211,153,0.28);">
          <div style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(52,211,153,0.16);border:1px solid rgba(52,211,153,0.45);color:#34d399;font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:16px;">
            &#10024; Officially Approved &amp; Live
          </div>
          <h1 style="margin:0 0 10px;font-size:28px;line-height:1.2;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">
            Welcome to MSDev, ${safeOwner}!
          </h1>
          <p style="margin:0 auto;max-width:440px;font-size:14.5px;line-height:1.6;color:#cbd5e1;">
            We are delighted to invite you and your team to your dedicated organisation workspace.
          </p>
        </div>

        <div style="padding:28px 32px 32px;">
          <div style="padding:20px;border-radius:12px;background:#0e192d;border:1px solid rgba(52,211,153,0.32);margin-bottom:24px;text-align:center;">
            <div style="font-size:11px;font-weight:700;color:#94a3b8;letter-spacing:0.1em;text-transform:uppercase;margin-bottom:6px;">
              Your Approved Organisation
            </div>
            <div style="font-size:22px;font-weight:800;color:#34d399;letter-spacing:-0.01em;margin-bottom:8px;">
              ${safeOrg}
            </div>
            <span style="display:inline-block;padding:3px 12px;border-radius:999px;background:rgba(52,211,153,0.14);color:#6ee7b7;font-size:11px;font-weight:700;letter-spacing:0.06em;">
              ROLE: ORGANISATION OWNER
            </span>
          </div>

          <div style="font-size:12px;font-weight:700;color:#94a3b8;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:12px;">
            Your Workspace Is Ready — Start In 3 Simple Steps
          </div>

          <table style="width:100%;border-collapse:separate;border-spacing:0 10px;margin-bottom:24px;">
            <tr>
              <td style="padding:12px 14px;border-radius:10px;background:#111d34;border:1px solid #1e3250;font-size:13.5px;color:#e2e8f0;line-height:1.5;">
                <strong style="color:#34d399;">01. Invite Your Employees</strong><br />
                <span style="color:#94a3b8;font-size:12.5px;">Onboard admins, project managers, developers, and viewers with role-based access.</span>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 14px;border-radius:10px;background:#111d34;border:1px solid #1e3250;font-size:13.5px;color:#e2e8f0;line-height:1.5;">
                <strong style="color:#34d399;">02. Add Your Clients</strong><br />
                <span style="color:#94a3b8;font-size:12.5px;">Manage client profiles privately and share secure, read-only Client Portals.</span>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 14px;border-radius:10px;background:#111d34;border:1px solid #1e3250;font-size:13.5px;color:#e2e8f0;line-height:1.5;">
                <strong style="color:#34d399;">03. Launch Projects &amp; Track Progress</strong><br />
                <span style="color:#94a3b8;font-size:12.5px;">Run Workboards, AI-powered tasks, milestones, GitHub sync, and delivery reports.</span>
              </td>
            </tr>
          </table>

          <div style="text-align:center;margin:28px 0 18px;">
            <a href="${safeNext}" style="display:inline-block;padding:14px 30px;background:linear-gradient(135deg,#34d399 0%,#10b981 100%);color:#04120c;font-weight:800;font-size:15px;text-decoration:none;border-radius:10px;letter-spacing:0.01em;">
              Enter Your Workspace &rarr;
            </a>
          </div>
          <div style="text-align:center;">
            <a href="${safeHub}" style="color:#6ee7b7;font-size:12.5px;text-decoration:underline;">
              Open Organisation Hub directly
            </a>
          </div>

          <div style="margin-top:28px;padding-top:16px;border-top:1px solid #1e3250;font-size:12.5px;line-height:1.6;color:#94a3b8;text-align:center;">
            We&apos;re thrilled to have <strong style="color:#e2e8f0;">${safeOrg}</strong> on MSDev.<br />
            Warm regards,<br />
            <strong style="color:#f0faf7;">The MSDev Team</strong>
          </div>
        </div>
      </div>
    `;

    const text = [
      `Congratulations & Welcome to MSDev, ${input.ownerName || 'Leader'}!`,
      '',
      `Your organisation "${input.orgName}" has been officially approved and is now LIVE on MSDev.`,
      'Role: Organisation Owner',
      '',
      'Start in 3 simple steps:',
      '1. Invite Your Employees (Admins, Project Managers, Developers, Viewers)',
      '2. Add Your Clients & configure secure Client Portals',
      '3. Launch Projects with Workboards, Milestones, GitHub Sync & Analytics',
      '',
      `Enter Your Workspace: ${nextUrl}`,
      `Organisation Hub: ${hubUrl}`,
      '',
      'Warm regards,',
      'The MSDev Team',
    ].join('\n');

    return sendTransactionalEmail({
      to: input.to,
      subject: `🎉 Welcome to MSDev — ${input.orgName} Is Officially Live!`,
      html,
      text,
    });
  }

  const html = wrapEmailHtml(
    'Organisation Request Not Approved',
    '#ef4444',
    `
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        Hello ${escapeHtml(input.ownerName || 'there')},
      </p>
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;">
        Your request to register <strong>${escapeHtml(input.orgName)}</strong> was not approved at this time.
      </p>
      ${
        reasonLine
          ? `<div style="margin:16px 0;padding:12px 14px;border-radius:8px;background:#131f35;border:1px solid #1e3250;font-size:13px;color:#e2e8f0;"><strong>Reason:</strong> ${escapeHtml(reasonLine)}</div>`
          : ''
      }
      <div style="margin:22px 0;">
        <a href="${escapeHtml(nextUrl)}" style="display:inline-block;padding:12px 22px;background:#34d399;color:#04120c;font-weight:700;font-size:14px;text-decoration:none;border-radius:8px;">
          View Status
        </a>
      </div>
    `
  );

  const text = [
    `Hello ${input.ownerName || 'there'},`,
    '',
    `Your request to register "${input.orgName}" was not approved at this time.`,
    reasonLine ? `Reason: ${reasonLine}` : '',
    '',
    `Open MSDev: ${nextUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendTransactionalEmail({
    to: input.to,
    subject: `Update on Your Organisation Request – ${input.orgName}`,
    html,
    text,
  });
}
