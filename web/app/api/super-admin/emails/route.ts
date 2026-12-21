import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { serializeTimestamp } from '@/lib/server/audit';

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:emails:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const url = new URL(req.url);
    const search = (url.searchParams.get('q') || '').trim().toLowerCase();

    const [emailLogsSnap, taskLogsSnap, orgRequestsSnap] = await Promise.all([
      adminDb.collection('email_logs').orderBy('createdAt', 'desc').limit(150).get(),
      adminDb.collection('task_email_logs').orderBy('createdAt', 'desc').limit(100).get(),
      adminDb.collection('organisation_requests').orderBy('createdAt', 'desc').limit(50).get(),
    ]);

    const loggedRequestIds = new Set<string>();
    const allEmailLogs = emailLogsSnap.docs.map((doc) => {
      const d = doc.data() || {};
      if (typeof d.relatedRequestId === 'string' && d.relatedRequestId) {
        loggedRequestIds.add(d.relatedRequestId);
      }
      return {
        id: doc.id,
        source: 'email_logs' as const,
        direction: d.direction === 'received' ? ('received' as const) : ('sent' as const),
        from: String(d.from || ''),
        to: String(d.to || ''),
        subject: String(d.subject || ''),
        text: String(d.text || ''),
        html: String(d.html || ''),
        provider: String(d.provider || 'none'),
        deliveryStatus: String(d.deliveryStatus || 'sent'),
        messageId: d.messageId ? String(d.messageId) : null,
        errorMessage: d.errorMessage ? String(d.errorMessage) : null,
        createdAt: serializeTimestamp(d.createdAt),
      };
    });

    // Also surface any organisation requests submitted before portal inbox mirroring was enabled
    const mirroredRequests = orgRequestsSnap.docs
      .filter((doc) => !loggedRequestIds.has(doc.id))
      .map((doc) => {
        const d = doc.data() || {};
        const name = String(d.name || 'Organisation');
        const ownerName = String(d.ownerName || 'User');
        const ownerEmail = String(d.ownerEmail || '');
        const orgType = String(d.organisationType || 'Software Company');
        const teamSize = String(d.teamSize || '1-5');
        const status = String(d.status || 'pending_approval');
        return {
          id: `req-${doc.id}`,
          source: 'email_logs' as const,
          direction: 'received' as const,
          from: `${ownerName} <${ownerEmail}>`,
          to: 'Super Admin Inbox',
          subject: `Organisation Approval Request: ${name}`,
          text: [
            `Organisation: ${name}`,
            `Type: ${orgType}`,
            `Team Size: ${teamSize}`,
            `Owner: ${ownerName} (${ownerEmail})`,
            `Status: ${status}`,
            d.phone ? `Phone: ${String(d.phone)}` : '',
            d.website ? `Website: ${String(d.website)}` : '',
            d.description ? `Notes: ${String(d.description)}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          html: '',
          provider: 'msdev_portal',
          deliveryStatus: status === 'pending_approval' ? 'pending' : status,
          messageId: null,
          errorMessage: null,
          createdAt: serializeTimestamp(d.createdAt),
        };
      });

    const combinedEmails = [...allEmailLogs, ...mirroredRequests].sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );

    const taskLogs = taskLogsSnap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        source: 'task_email_logs' as const,
        direction: 'sent' as const,
        from: '',
        to: String(d.recipientEmail || ''),
        subject: `Task event: ${String(d.notificationType || 'update').replace(/_/g, ' ')}`,
        text: d.taskId ? `Task ID: ${String(d.taskId)} · Project: ${String(d.projectId || '')}` : '',
        html: '',
        provider: String(d.provider || 'transactional'),
        deliveryStatus: String(d.deliveryStatus || 'unknown'),
        messageId: d.providerMessageId ? String(d.providerMessageId) : null,
        errorMessage: d.errorMessage ? String(d.errorMessage) : null,
        createdAt: serializeTimestamp(d.createdAt || d.sentAt),
      };
    });

    const matchesSearch = (item: { to: string; subject: string; from: string }) =>
      !search ||
      item.to.toLowerCase().includes(search) ||
      item.from.toLowerCase().includes(search) ||
      item.subject.toLowerCase().includes(search);

    return NextResponse.json({
      stats: {
        totalSent: combinedEmails.filter((l) => l.direction === 'sent' && l.deliveryStatus === 'sent').length,
        totalFailed: combinedEmails.filter((l) => l.direction === 'sent' && l.deliveryStatus === 'failed').length,
        totalSkipped: combinedEmails.filter((l) => l.direction === 'sent' && l.deliveryStatus === 'skipped').length,
        taskLogsCount: taskLogs.length,
        receivedCount: combinedEmails.filter((l) => l.direction === 'received').length,
      },
      emails: combinedEmails.filter(matchesSearch),
      taskLogs: taskLogs.filter(matchesSearch),
      inboundConfigured: true,
    });
  } catch (error) {
    console.error('[GET /api/super-admin/emails] Error:', error);
    return jsonError('Failed to load email logs', 500);
  }
}
