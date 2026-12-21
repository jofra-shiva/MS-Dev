import { adminDb, admin } from '@/lib/firebase/admin';
import type { AuditLogEntry } from '@/types';

export interface WriteAuditLogInput {
  action: string;
  entityType: AuditLogEntry['entityType'];
  entityId: string;
  projectId?: string | null;
  clientId?: string | null;
  organisationId?: string | null;
  actorUid: string;
  actorEmail?: string | null;
  actorRole: string;
  details?: Record<string, unknown>;
}

/**
 * Writes an immutable audit record to the server-only `audit_logs` collection.
 * Never throws so primary business actions are not interrupted by logging errors.
 */
export async function writeAuditLog(input: WriteAuditLogInput): Promise<void> {
  if (!adminDb) return;
  try {
    await adminDb.collection('audit_logs').add({
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      projectId: input.projectId ?? null,
      clientId: input.clientId ?? null,
      organisationId: input.organisationId ?? null,
      actorUid: input.actorUid,
      actorEmail: input.actorEmail ?? null,
      actorRole: input.actorRole,
      details: input.details ?? {},
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error('[AuditLog] Failed to persist audit entry:', error);
  }
}

export function serializeTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}
