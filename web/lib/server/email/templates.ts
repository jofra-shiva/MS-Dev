export type TaskNotificationType =
  | 'task_assigned'
  | 'task_created_confirmation'
  | 'task_reassigned_new'
  | 'task_reassigned_previous'
  | 'task_due_date_changed'
  | 'task_completed'
  | 'task_approved'
  | 'task_overdue';

export interface TaskEmailAttachment {
  name: string;
  url: string;
}

export interface TaskEmailContext {
  projectId: string;
  projectName: string;
  taskId: string;
  title: string;
  description: string;
  module: string;
  priority: string;
  status: string;
  meetingSource: string | null;
  dueDate: string | null;
  previousDueDate?: string | null;
  assigneeName: string | null;
  previousAssigneeName?: string | null;
  assignedByName: string | null;
  tags: string[];
  attachments: TaskEmailAttachment[];
  taskUrl: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatPriorityStyle(priority: string): { label: string; bg: string; color: string } {
  switch (priority.toLowerCase()) {
    case 'urgent':
      return { label: 'URGENT', bg: '#FEE2E2', color: '#B91C1C' };
    case 'high':
      return { label: 'HIGH', bg: '#FEF3C7', color: '#B45309' };
    case 'medium':
      return { label: 'MEDIUM', bg: '#DBEAFE', color: '#1D4ED8' };
    default:
      return { label: (priority || 'LOW').toUpperCase(), bg: '#F1F5F9', color: '#475569' };
  }
}

function formatStatusLabel(status: string): string {
  if (!status) return 'Not specified';
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function valueOrFallback(value: string | null | undefined): string {
  const trimmed = (value || '').trim();
  return trimmed || 'Not specified';
}

function getHeaderCopy(type: TaskNotificationType, ctx: TaskEmailContext): {
  badge: string;
  badgeColor: string;
  heading: string;
  intro: string;
  subject: string;
} {
  const idLabel = ctx.taskId;
  switch (type) {
    case 'task_assigned':
      return {
        badge: 'NEW ASSIGNMENT',
        badgeColor: '#059669',
        heading: 'You have been assigned a new task',
        intro: `${valueOrFallback(ctx.assignedByName)} assigned you a task in ${ctx.projectName}.`,
        subject: `[${idLabel}] New Task Assigned: ${ctx.title}`,
      };
    case 'task_created_confirmation':
      return {
        badge: 'TASK CREATED',
        badgeColor: '#0284C7',
        heading: 'Task created successfully',
        intro: `Your task in ${ctx.projectName} has been recorded and assigned to ${valueOrFallback(ctx.assigneeName)}.`,
        subject: `[${idLabel}] Task Created Confirmation: ${ctx.title}`,
      };
    case 'task_reassigned_new':
      return {
        badge: 'REASSIGNED TO YOU',
        badgeColor: '#059669',
        heading: 'A task has been reassigned to you',
        intro: `${valueOrFallback(ctx.assignedByName)} reassigned this task in ${ctx.projectName} to you${ctx.previousAssigneeName ? ` from ${ctx.previousAssigneeName}` : ''}.`,
        subject: `[${idLabel}] Task Reassigned to You: ${ctx.title}`,
      };
    case 'task_reassigned_previous':
      return {
        badge: 'REASSIGNED',
        badgeColor: '#64748B',
        heading: 'Task is no longer assigned to you',
        intro: `This task in ${ctx.projectName} has been reassigned to ${valueOrFallback(ctx.assigneeName)}. No further action is required from you.`,
        subject: `[${idLabel}] Task Reassigned: ${ctx.title}`,
      };
    case 'task_due_date_changed':
      return {
        badge: 'DUE DATE UPDATED',
        badgeColor: '#D97706',
        heading: 'A task due date has changed',
        intro: `The due date for your assigned task in ${ctx.projectName} was updated${ctx.previousDueDate ? ` from ${ctx.previousDueDate}` : ''} to ${valueOrFallback(ctx.dueDate)}.`,
        subject: `[${idLabel}] Due Date Updated: ${ctx.title}`,
      };
    case 'task_completed':
      return {
        badge: 'TASK COMPLETED',
        badgeColor: '#059669',
        heading: 'Task marked as completed',
        intro: `${valueOrFallback(ctx.assigneeName)} completed this task in ${ctx.projectName}. Please review if approval is needed.`,
        subject: `[${idLabel}] Task Completed: ${ctx.title}`,
      };
    case 'task_approved':
      return {
        badge: 'TASK APPROVED',
        badgeColor: '#059669',
        heading: 'Your task has been approved',
        intro: `Action on your task in ${ctx.projectName} has been approved by ${valueOrFallback(ctx.assignedByName)}.`,
        subject: `[${idLabel}] Task Approved: ${ctx.title}`,
      };
    case 'task_overdue':
      return {
        badge: 'OVERDUE ALERT',
        badgeColor: '#DC2626',
        heading: 'Action required: Task is overdue',
        intro: `This task in ${ctx.projectName} passed its due date (${valueOrFallback(ctx.dueDate)}). Please update its status or coordinate next steps.`,
        subject: `[${idLabel}] Overdue Task: ${ctx.title}`,
      };
  }
}

export function renderTaskNotificationEmail(
  type: TaskNotificationType,
  ctx: TaskEmailContext
): RenderedEmail {
  const copy = getHeaderCopy(type, ctx);
  const priorityStyle = formatPriorityStyle(ctx.priority);
  const safeTaskUrl = isSafeHttpUrl(ctx.taskUrl) ? ctx.taskUrl : '#';
  const safeAttachments = ctx.attachments.filter((att) => isSafeHttpUrl(att.url));

  const detailRows: Array<[string, string]> = [
    ['Task ID', valueOrFallback(ctx.taskId)],
    ['Project', valueOrFallback(ctx.projectName)],
    ['Module / Category', valueOrFallback(ctx.module)],
    ['Current Status', formatStatusLabel(ctx.status)],
    ['Due Date', valueOrFallback(ctx.dueDate)],
    ['Assigned Developer', valueOrFallback(ctx.assigneeName)],
    ['Assigned By', valueOrFallback(ctx.assignedByName)],
    ['Meeting Source', valueOrFallback(ctx.meetingSource)],
    ['Tags', ctx.tags.length > 0 ? ctx.tags.join(', ') : 'Not specified'],
  ];

  const rowsHtml = detailRows
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;width:38%;vertical-align:top;font-weight:600;">
            ${escapeHtml(label)}
          </td>
          <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#0F172A;vertical-align:top;">
            ${escapeHtml(value)}
          </td>
        </tr>`
    )
    .join('');

  const attachmentsHtml =
    safeAttachments.length > 0
      ? `
        <div style="margin-top:20px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#64748B;margin-bottom:8px;">
            Attachments (${safeAttachments.length})
          </div>
          ${safeAttachments
            .map(
              (att) => `
              <div style="margin-bottom:6px;">
                <a href="${escapeHtml(att.url)}" target="_blank" rel="noreferrer" style="color:#0284C7;font-size:13px;text-decoration:none;font-weight:600;">
                  📎 ${escapeHtml(att.name || 'View Attachment')}
                </a>
              </div>`
            )
            .join('')}
        </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(copy.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F1F5F9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E2E8F0;">
          <!-- Header -->
          <tr>
            <td style="background-color:#0A0F1E;padding:24px 28px;border-bottom:3px solid #34D399;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">
                    MS<span style="color:#34D399;">Dev</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${copy.badgeColor};color:#FFFFFF;font-size:10px;font-weight:700;letter-spacing:0.06em;">
                      ${escapeHtml(copy.badge)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;font-weight:800;color:#0F172A;">
                ${escapeHtml(copy.heading)}
              </h1>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
                ${escapeHtml(copy.intro)}
              </p>

              <!-- Task Title + Priority -->
              <div style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:16px 18px;margin-bottom:20px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="font-size:16px;font-weight:700;color:#0F172A;">
                      ${escapeHtml(ctx.title)}
                    </td>
                    <td align="right" style="vertical-align:top;padding-left:10px;">
                      <span style="display:inline-block;padding:3px 9px;border-radius:999px;background-color:${priorityStyle.bg};color:${priorityStyle.color};font-size:11px;font-weight:700;white-space:nowrap;">
                        ${escapeHtml(priorityStyle.label)}
                      </span>
                    </td>
                  </tr>
                </table>
                ${
                  ctx.description?.trim()
                    ? `<p style="margin:10px 0 0;font-size:13.5px;line-height:1.6;color:#334155;white-space:pre-line;">${escapeHtml(ctx.description.trim())}</p>`
                    : `<p style="margin:10px 0 0;font-size:13px;color:#94A3B8;font-style:italic;">Description: Not specified</p>`
                }
              </div>

              <!-- Details Table -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;border-collapse:collapse;">
                ${rowsHtml}
              </table>

              ${attachmentsHtml}

              <!-- CTA -->
              <div style="margin-top:26px;text-align:center;">
                <a href="${escapeHtml(safeTaskUrl)}" style="display:inline-block;background-color:#0A0F1E;color:#34D399;text-decoration:none;font-size:14px;font-weight:700;padding:12px 26px;border-radius:8px;">
                  View Task in MSDev →
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 28px;text-align:center;font-size:12px;color:#94A3B8;">
              Automated notification from MSDev Task Management · Do not reply directly to this message.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `MSDev — ${copy.heading}`,
    '',
    copy.intro,
    '',
    `Title: ${ctx.title}`,
    `Priority: ${priorityStyle.label}`,
    `Description: ${valueOrFallback(ctx.description)}`,
    '',
    ...detailRows.map(([label, value]) => `${label}: ${value}`),
    ...(safeAttachments.length > 0
      ? ['', 'Attachments:', ...safeAttachments.map((a) => `- ${a.name}: ${a.url}`)]
      : []),
    '',
    `View Task: ${safeTaskUrl}`,
  ];

  return {
    subject: copy.subject,
    html,
    text: textLines.join('\n'),
  };
}
