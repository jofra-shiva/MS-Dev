import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog } from '@/lib/server/audit';

const settingsSchema = z.object({
  allowNewOrganisations: z.boolean().optional(),
  defaultAllowJoinRequests: z.boolean().optional(),
  maintenanceNotice: z.string().trim().max(400).optional(),
  clientPortalDefaultExpiryDays: z.number().int().min(1).max(365).optional(),
});

const DEFAULTS = {
  allowNewOrganisations: true,
  defaultAllowJoinRequests: true,
  maintenanceNotice: '',
  clientPortalDefaultExpiryDays: 30,
};

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:settings:get', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const snap = await adminDb.collection('platform_settings').doc('global').get();
    return NextResponse.json({
      settings: snap.exists ? { ...DEFAULTS, ...(snap.data() || {}) } : DEFAULTS,
    });
  } catch (error) {
    console.error('[GET /api/super-admin/settings] Error:', error);
    return jsonError('Failed to load platform settings', 500);
  }
}

export async function PATCH(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:settings:patch', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) return jsonError('Invalid platform settings payload', 400);

  try {
    const ref = adminDb.collection('platform_settings').doc('global');
    await ref.set(
      {
        ...parsed.data,
        updatedBy: user.uid,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    await writeAuditLog({
      action: 'platform_settings.updated',
      entityType: 'organisation',
      entityId: 'global',
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'super_admin',
      details: { updatedFields: Object.keys(parsed.data) },
    });

    const updated = await ref.get();
    return NextResponse.json({ settings: { ...DEFAULTS, ...(updated.data() || {}) } });
  } catch (error) {
    console.error('[PATCH /api/super-admin/settings] Error:', error);
    return jsonError('Failed to update platform settings', 500);
  }
}
