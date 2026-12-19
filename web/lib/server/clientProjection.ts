import { adminDb } from '@/lib/firebase/admin';
import type {
  BillingAckStatus,
  ClientPortalPaymentPayload,
  ClientPortalPayload,
  ClientVisibilitySettings,
  MilestoneStatus,
  PaymentMethod,
  PaymentRecordStatus,
} from '@/types';
import { serializeTimestamp } from './audit';
import { calculateWeightedProjectProgress } from './progress';

const DEFAULT_VISIBILITY: ClientVisibilitySettings = {
  showTimeline: true,
  showMilestones: true,
  showDeliverables: true,
  showDeliveryDate: true,
  showPayments: true,
};

const VALID_STATUSES = new Set<MilestoneStatus>([
  'not_started',
  'in_progress',
  'under_review',
  'completed',
  'delayed',
]);

/**
 * STRICT ALLOW-LIST SERIALIZER for Client Portal responses.
 *
 * Guarantees clients NEVER receive:
 * - Internal task descriptions or Kanban details
 * - Developer discussions / chats / comments
 * - Private meeting notes
 * - GitHub commit diffs / SHAs / repo URLs / source code
 * - Developer performance analytics or AI risk predictions
 * - Employee names, emails, or confidential company info
 * - Other clients' projects
 */
export async function buildClientPortalPayload(
  projectId: string,
  expiresAt: string | null = null
): Promise<ClientPortalPayload | null> {
  if (!adminDb) return null;

  const projectSnap = await adminDb.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) return null;

  const p = projectSnap.data() || {};
  const portal = (p.clientPortal || {}) as Record<string, unknown>;
  const rawVis = (portal.visibility || {}) as Record<string, unknown>;

  const visibility: ClientVisibilitySettings = {
    showTimeline: typeof rawVis.showTimeline === 'boolean' ? rawVis.showTimeline : DEFAULT_VISIBILITY.showTimeline,
    showMilestones: typeof rawVis.showMilestones === 'boolean' ? rawVis.showMilestones : DEFAULT_VISIBILITY.showMilestones,
    showDeliverables:
      typeof rawVis.showDeliverables === 'boolean' ? rawVis.showDeliverables : DEFAULT_VISIBILITY.showDeliverables,
    showDeliveryDate:
      typeof rawVis.showDeliveryDate === 'boolean' ? rawVis.showDeliveryDate : DEFAULT_VISIBILITY.showDeliveryDate,
    showPayments:
      typeof rawVis.showPayments === 'boolean' ? rawVis.showPayments : true,
  };

  // Fetch milestones (filter strictly to approved + clientVisible)
  const milestonesSnap = await adminDb
    .collection('projects')
    .doc(projectId)
    .collection('milestones')
    .get();

  const approvedMilestonesRaw: Array<Record<string, unknown>> = milestonesSnap.docs
    .map((d): Record<string, unknown> => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
    .filter((m) => m.approvalStatus === 'approved' && m.clientVisible === true)
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));

  const milestoneTitleById = new Map<string, string>();
  for (const m of approvedMilestonesRaw) {
    milestoneTitleById.set(String(m.id), String(m.title || 'Milestone'));
  }

  // Deterministic weighted completion percentage from approved milestones only
  const overallProgress = calculateWeightedProjectProgress(
    approvedMilestonesRaw.map((m) => ({
      completionPercentage: Number(m.completionPercentage ?? 0),
      weight: Number(m.weight ?? 1),
      status: String(m.status || 'not_started'),
      approvalStatus: 'approved',
      clientVisible: true,
    }))
  );

  const milestones: ClientPortalPayload['milestones'] = visibility.showMilestones
    ? approvedMilestonesRaw.map((m) => {
        const rawStatus = String(m.status || 'not_started') as MilestoneStatus;
        const status: MilestoneStatus = VALID_STATUSES.has(rawStatus) ? rawStatus : 'not_started';
        return {
          id: String(m.id),
          title: String(m.title || ''),
          description: String(m.clientDescription || ''),
          plannedStartDate: serializeTimestamp(m.plannedStartDate),
          expectedCompletionDate: serializeTimestamp(m.expectedCompletionDate),
          status,
          completionPercentage: Math.max(0, Math.min(100, Math.round(Number(m.completionPercentage ?? 0)))),
          order: Number(m.order ?? 0),
        };
      })
    : [];

  // Fetch ONLY published progress updates (never submitted/rejected/internal drafts)
  let progressTimeline: ClientPortalPayload['progressTimeline'] = [];
  if (visibility.showTimeline) {
    const updatesSnap = await adminDb
      .collection('projects')
      .doc(projectId)
      .collection('progress_updates')
      .where('status', '==', 'published')
      .get();

    progressTimeline = updatesSnap.docs
      .map((d) => {
        const u = d.data() || {};
        const milestoneId = u.milestoneId ? String(u.milestoneId) : null;
        return {
          id: d.id,
          milestoneId,
          milestoneTitle: milestoneId ? milestoneTitleById.get(milestoneId) ?? null : null,
          // Strictly use admin-approved clientSummary — never completedWorkSummary
          summary: String(u.clientSummary || ''),
          publishedAt: serializeTimestamp(u.publishedAt) || serializeTimestamp(u.updatedAt) || new Date().toISOString(),
        };
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }

  // Fetch ONLY approved + client-visible deliverables
  let deliverables: ClientPortalPayload['deliverables'] = [];
  if (visibility.showDeliverables) {
    const delivSnap = await adminDb
      .collection('projects')
      .doc(projectId)
      .collection('project_deliverables')
      .where('approvalStatus', '==', 'approved')
      .where('clientVisible', '==', true)
      .get();

    deliverables = delivSnap.docs
      .map((d) => {
        const item = d.data() || {};
        return {
          id: d.id,
          milestoneId: item.milestoneId ? String(item.milestoneId) : null,
          title: String(item.title || ''),
          description: String(item.description || ''),
          url: String(item.url || ''),
          fileType: String(item.fileType || 'link'),
          publishedAt: serializeTimestamp(item.reviewedAt) || serializeTimestamp(item.createdAt) || new Date().toISOString(),
        };
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }

  const rawProjectStatus = String(portal.completionStatus || 'in_progress') as MilestoneStatus;
  const projectStatus: MilestoneStatus = VALID_STATUSES.has(rawProjectStatus) ? rawProjectStatus : 'in_progress';

  // Fetch client-facing payment summary ONLY if enabled AND project is linked to a client.
  // Never exposes internal notes, staff info, or Admin-only client fields.
  let payments: ClientPortalPaymentPayload | null = null;
  const linkedClientId = p.clientId ? String(p.clientId) : null;
  if (visibility.showPayments && linkedClientId) {
    const clientRef = adminDb.collection('clients').doc(linkedClientId);
    const clientSnap = await clientRef.get();
    if (clientSnap.exists) {
      const cd = clientSnap.data() || {};
      const totalAmount = Number(cd.totalAmount ?? 0);
      const currency = String(cd.currency || 'INR');
      const rawAck = (cd.billingAck || {}) as Record<string, unknown>;
      const ackStatus: BillingAckStatus =
        rawAck.status === 'confirmed' || rawAck.status === 'disputed' ? rawAck.status : 'pending';

      const paySnap = await clientRef.collection('payments').orderBy('date', 'desc').get();
      const history = paySnap.docs.map((doc) => {
        const d = doc.data() || {};
        const status: PaymentRecordStatus =
          d.status === 'pending' || d.status === 'promised' || d.status === 'submitted'
            ? d.status
            : 'paid';
        return {
          id: doc.id,
          amount: Number(d.amount ?? 0),
          date: String(d.date || ''),
          dueDate: d.dueDate ? String(d.dueDate) : null,
          method: (d.method || 'upi') as PaymentMethod,
          status,
          reference: String(d.reference || ''),
          note: String(d.note || ''),
          submittedByClient: Boolean(d.submittedByClient),
        };
      });

      // Only Admin-verified 'paid' entries count toward paidAmount.
      const paidAmount = history
        .filter((h) => h.status === 'paid')
        .reduce((sum, h) => sum + h.amount, 0);
      const awaitingVerificationAmount = history
        .filter((h) => h.status === 'submitted')
        .reduce((sum, h) => sum + h.amount, 0);
      const scheduledPendingAmount = history
        .filter((h) => h.status === 'pending' || h.status === 'promised')
        .reduce((sum, h) => sum + h.amount, 0);
      const pendingAmount = Math.max(0, totalAmount - paidAmount);
      const overpaidAmount = Math.max(0, paidAmount - totalAmount);
      const paymentProgress =
        totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;
      const paymentStatus: 'unpaid' | 'partial' | 'paid' =
        totalAmount > 0 && paidAmount >= totalAmount
          ? 'paid'
          : paidAmount > 0
            ? 'partial'
            : 'unpaid';

      if (totalAmount > 0 || history.length > 0) {
        payments = {
          summary: {
            totalAmount,
            currency,
            paidAmount,
            pendingAmount,
            overpaidAmount,
            scheduledPendingAmount,
            awaitingVerificationAmount,
            paymentProgress,
            paymentStatus,
            clientAck: {
              status: ackStatus,
              note: String(rawAck.note || ''),
              updatedAt: serializeTimestamp(rawAck.updatedAt),
            },
          },
          history,
        };
      }
    }
  }

  return {
    project: {
      id: projectSnap.id,
      name: String(portal.clientVisibleName || p.name || 'Project'),
      description: String(portal.clientVisibleDescription || ''),
      status: projectStatus,
      overallProgress,
      expectedDeliveryDate: visibility.showDeliveryDate
        ? serializeTimestamp(portal.expectedDeliveryDate)
        : null,
    },
    milestones,
    progressTimeline,
    deliverables,
    visibility,
    payments,
    meta: {
      expiresAt,
      generatedAt: new Date().toISOString(),
    },
  };
}
