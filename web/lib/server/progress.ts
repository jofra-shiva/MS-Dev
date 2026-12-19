import { adminDb, admin } from '@/lib/firebase/admin';

export interface WeightedMilestoneInput {
  completionPercentage?: number;
  weight?: number;
  status?: string;
  approvalStatus?: string;
  clientVisible?: boolean;
}

/**
 * Deterministic weighted completion calculation.
 * Never uses AI-estimated percentages.
 *
 * - Each milestone contributes (clamp(completionPercentage, 0, 100) * weight).
 * - If status is 'completed' and approvalStatus is 'approved', contribution is 100.
 * - Weight defaults to 1 if omitted or invalid.
 */
export function calculateWeightedProjectProgress(
  milestones: WeightedMilestoneInput[]
): number {
  if (!milestones.length) return 0;

  let weightedSum = 0;
  let totalWeight = 0;

  for (const m of milestones) {
    const rawWeight = typeof m.weight === 'number' && Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 1;
    const rawPercent =
      m.status === 'completed'
        ? 100
        : typeof m.completionPercentage === 'number' && Number.isFinite(m.completionPercentage)
          ? m.completionPercentage
          : 0;
    const clampedPercent = Math.max(0, Math.min(100, rawPercent));

    weightedSum += clampedPercent * rawWeight;
    totalWeight += rawWeight;
  }

  if (totalWeight <= 0) return 0;
  return Math.round(weightedSum / totalWeight);
}

/**
 * Recomputes deterministic client-visible project progress from APPROVED milestones
 * and syncs `clientPortal.overallProgress` on the project document.
 */
export async function recalculateAndSyncProjectProgress(projectId: string): Promise<number> {
  if (!adminDb) return 0;

  const snap = await adminDb
    .collection('projects')
    .doc(projectId)
    .collection('milestones')
    .get();

  const approvedMilestones = snap.docs
    .map((d) => d.data() as WeightedMilestoneInput)
    .filter((m) => m.approvalStatus === 'approved' && m.clientVisible === true);

  const overallProgress = calculateWeightedProjectProgress(approvedMilestones);

  await adminDb
    .collection('projects')
    .doc(projectId)
    .set(
      {
        clientPortal: {
          overallProgress,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
      },
      { merge: true }
    );

  return overallProgress;
}
