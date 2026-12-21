import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { createOrgProjectSchema, formatZodError } from '@/lib/server/schemas';
import { writeAuditLog } from '@/lib/server/audit';
import { requireOrgAdmin } from '@/lib/server/organisations';
import type { OrganisationPortalDefaults } from '@/types';

function parseRepoFromUrl(url: string): { repoOwner: string; repoName: string; connected: boolean } {
  if (!url) return { repoOwner: '', repoName: '', connected: false };
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith('github.com')) return { repoOwner: '', repoName: '', connected: false };
    const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length >= 2) {
      return { repoOwner: parts[0], repoName: parts[1].replace(/\.git$/, ''), connected: false };
    }
  } catch {
    // Ignore invalid URL formatting
  }
  return { repoOwner: '', repoName: '', connected: false };
}

export async function POST(
  req: Request,
  context: { params: Promise<{ orgId: string }> }
) {
  const limited = checkRateLimit(req, { bucket: 'org-projects:create', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const { orgId } = await context.params;
  const access = await requireOrgAdmin(req, orgId);
  if ('response' in access) return access.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = createOrgProjectSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const data = parsed.data;

    // Verify linked client actually belongs to this organisation
    if (data.clientId) {
      const clientSnap = await adminDb.collection('clients').doc(data.clientId).get();
      if (!clientSnap.exists || String(clientSnap.data()?.orgId || '') !== orgId) {
        return jsonError('Linked client not found in this organisation', 404);
      }
    }

    const userSnap = await adminDb.collection('users').doc(access.user.uid).get();
    const photoURL =
      userSnap.exists && typeof userSnap.data()?.photoURL === 'string'
        ? String(userSnap.data()?.photoURL)
        : '';

    const projectRef = adminDb.collection('projects').doc();
    const repoInfo = parseRepoFromUrl(data.githubRepoUrl || '');
    const portalDefaults = (access.orgData.portalDefaults || null) as OrganisationPortalDefaults | null;
    const nowTs = admin.firestore.FieldValue.serverTimestamp();

    const batch = adminDb.batch();
    batch.set(projectRef, {
      id: projectRef.id,
      orgId,
      name: data.name,
      description: data.description || '',
      ownerId: access.user.uid,
      taskPrefix: data.taskPrefix,
      status: 'active',
      completionPercentage: 0,
      color: '#10b981',
      liveUrl: data.liveUrl || '',
      startDate: data.startDate || null,
      targetDate: data.targetDate || null,
      customModules: data.modules,
      clientId: data.clientId || null,
      members: {
        [access.user.uid]: {
          role: 'admin',
          displayName: access.user.displayName,
          photoURL,
          email: access.user.email || '',
          joinedAt: new Date(),
        },
      },
      github: {
        connected: repoInfo.connected,
        repoOwner: repoInfo.repoOwner,
        repoName: repoInfo.repoName,
        repoUrl: data.githubRepoUrl || '',
        webhookId: null,
        installationId: null,
        connectedAt: null,
      },
      clientPortal: portalDefaults
        ? {
            enabled: Boolean(data.clientId),
            clientVisibleName: data.name,
            clientVisibleDescription: data.description || '',
            expectedDeliveryDate: data.targetDate || null,
            completionStatus: 'not_started',
            overallProgress: 0,
            visibility: {
              showTimeline: true,
              showMilestones: portalDefaults.milestones.length > 0,
              showDeliverables: portalDefaults.showDeliverables,
              showDeliveryDate: portalDefaults.showDeliveryDate,
              showPayments: false,
            },
            updatedAt: nowTs,
          }
        : undefined,
      stats: {
        totalTasks: 0,
        completedTasks: 0,
        inProgressTasks: 0,
        pendingTasks: 0,
        totalCommits: 0,
        totalMembers: 1,
      },
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    // Seed configured weighted milestones from onboarding step 5
    if (portalDefaults?.milestones?.length) {
      portalDefaults.milestones.forEach((m, idx) => {
        const msRef = projectRef.collection('milestones').doc();
        batch.set(msRef, {
          id: msRef.id,
          projectId: projectRef.id,
          orgId,
          title: m.title,
          clientDescription: '',
          plannedStartDate: data.startDate || null,
          expectedCompletionDate: data.targetDate || null,
          status: 'not_started',
          completionPercentage: 0,
          weight: m.weight,
          approvalStatus: 'approved',
          clientVisible: Boolean(data.clientId),
          order: idx,
          createdBy: access.user.uid,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      });
    }

    batch.set(
      adminDb.collection('users').doc(access.user.uid),
      { projectIds: admin.firestore.FieldValue.arrayUnion(projectRef.id) },
      { merge: true }
    );

    if (data.clientId) {
      batch.update(adminDb.collection('clients').doc(data.clientId), {
        projectIds: admin.firestore.FieldValue.arrayUnion(projectRef.id),
        updatedAt: nowTs,
      });
    }

    await batch.commit();

    await writeAuditLog({
      action: 'project.created',
      entityType: 'project',
      entityId: projectRef.id,
      projectId: projectRef.id,
      organisationId: orgId,
      clientId: data.clientId || null,
      actorUid: access.user.uid,
      actorEmail: access.user.email,
      actorRole: access.role,
      details: { name: data.name, taskPrefix: data.taskPrefix, viaOnboarding: true },
    });

    return NextResponse.json({ projectId: projectRef.id, name: data.name }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/organisations/[orgId]/projects] Error:', error);
    return jsonError('Failed to create project', 500);
  }
}
