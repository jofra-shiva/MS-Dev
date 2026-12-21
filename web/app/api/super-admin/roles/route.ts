import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requireSuperAdmin, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { writeAuditLog, serializeTimestamp } from '@/lib/server/audit';
import { ALL_MODULES, getDefaultPermissionsForRole } from '@/lib/server/permissions';

const permSchema = z.object({
  read: z.boolean(),
  create: z.boolean(),
  update: z.boolean(),
  delete: z.boolean(),
});

const createRoleSchema = z.object({
  name: z.string().trim().min(2, 'Role name required').max(60),
  description: z.string().trim().max(240).optional().default(''),
  orgId: z.string().trim().max(128).nullable().optional().default(null),
  permissions: z.record(z.string(), permSchema),
});

const updateRoleSchema = z.object({
  id: z.string().trim().min(1).max(128),
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  permissions: z.record(z.string(), permSchema).optional(),
});

export async function GET(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:roles:list', limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;

  try {
    const snap = await adminDb.collection('roles').orderBy('createdAt', 'desc').get();
    const customRoles = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        name: String(d.name || ''),
        description: String(d.description || ''),
        orgId: d.orgId ? String(d.orgId) : null,
        isSystem: Boolean(d.isSystem),
        permissions: d.permissions || {},
        createdBy: String(d.createdBy || ''),
        createdAt: serializeTimestamp(d.createdAt),
        updatedAt: serializeTimestamp(d.updatedAt),
      };
    });

    const systemTemplates = (['owner', 'admin', 'manager', 'member', 'viewer', 'client'] as const).map(
      (role) => ({
        id: `system:${role}`,
        name: role,
        isSystem: true,
        permissions: getDefaultPermissionsForRole(role),
      })
    );

    return NextResponse.json({ modules: ALL_MODULES, systemTemplates, customRoles });
  } catch (error) {
    console.error('[GET /api/super-admin/roles] Error:', error);
    return jsonError('Failed to load roles', 500);
  }
}

export async function POST(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:roles:create', limit: 20, windowMs: 60_000 });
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

  const parsed = createRoleSchema.safeParse(body);
  if (!parsed.success) return jsonError('Invalid role payload', 400);

  if (parsed.data.name.toLowerCase().includes('super admin') || parsed.data.name.toLowerCase() === 'super_admin') {
    return jsonError('Cannot create another Global Super Admin role', 403);
  }

  try {
    const ref = adminDb.collection('roles').doc();
    await ref.set({
      id: ref.id,
      name: parsed.data.name,
      description: parsed.data.description,
      orgId: parsed.data.orgId,
      isSystem: false,
      permissions: parsed.data.permissions,
      createdBy: user.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    await writeAuditLog({
      action: 'role.created',
      entityType: 'organisation',
      entityId: ref.id,
      organisationId: parsed.data.orgId,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'super_admin',
      details: { name: parsed.data.name },
    });

    return NextResponse.json({ id: ref.id, name: parsed.data.name }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/super-admin/roles] Error:', error);
    return jsonError('Failed to create custom role', 500);
  }
}

export async function PATCH(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:roles:update', limit: 30, windowMs: 60_000 });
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

  const parsed = updateRoleSchema.safeParse(body);
  if (!parsed.success) return jsonError('Invalid role update payload', 400);

  try {
    const ref = adminDb.collection('roles').doc(parsed.data.id);
    const snap = await ref.get();
    if (!snap.exists) return jsonError('Role not found', 404);
    if (snap.data()?.isSystem) return jsonError('System roles cannot be overwritten', 403);

    const updates: Record<string, unknown> = {
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.permissions !== undefined) updates.permissions = parsed.data.permissions;

    await ref.update(updates);

    await writeAuditLog({
      action: 'role.updated',
      entityType: 'organisation',
      entityId: parsed.data.id,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'super_admin',
      details: { updatedFields: Object.keys(updates) },
    });

    return NextResponse.json({ ok: true, id: parsed.data.id });
  } catch (error) {
    console.error('[PATCH /api/super-admin/roles] Error:', error);
    return jsonError('Failed to update custom role', 500);
  }
}

export async function DELETE(req: Request) {
  const limited = checkRateLimit(req, { bucket: 'sa:roles:delete', limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  const authResult = await requireSuperAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  const id = (new URL(req.url).searchParams.get('id') || '').trim();
  if (!id) return jsonError('Role id required', 400);

  try {
    const ref = adminDb.collection('roles').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return jsonError('Role not found', 404);
    if (snap.data()?.isSystem) return jsonError('System roles cannot be deleted', 403);
    await ref.delete();

    await writeAuditLog({
      action: 'role.deleted',
      entityType: 'organisation',
      entityId: id,
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'super_admin',
      details: { name: String(snap.data()?.name || '') },
    });

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error('[DELETE /api/super-admin/roles] Error:', error);
    return jsonError('Failed to delete role', 500);
  }
}
