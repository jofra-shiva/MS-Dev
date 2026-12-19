import crypto from 'crypto';
import { adminDb, admin } from '@/lib/firebase/admin';
import { serializeTimestamp } from './audit';

const TOKEN_PREFIX = 'msdev_cp_';

export function generateRawAccessToken(): string {
  const entropy = crypto.randomBytes(32).toString('base64url');
  return `${TOKEN_PREFIX}${entropy}`;
}

export function hashAccessToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function getTokenDisplayPrefix(rawToken: string): string {
  const clean = rawToken.trim();
  return `${clean.slice(0, 14)}...${clean.slice(-4)}`;
}

export interface ValidatedClientToken {
  tokenId: string;
  clientId: string;
  projectId: string;
  expiresAt: string;
}

export type TokenValidationResult =
  | { ok: true; data: ValidatedClientToken }
  | { ok: false; status: number; error: string };

/**
 * Strictly validates a client access token server-side:
 * - Compares SHA-256 hash (raw tokens are never stored in Firestore).
 * - Rejects unknown, revoked, and expired tokens.
 * - Rejects cross-project tampering if `expectedProjectId` is provided.
 * - Ensures the linked client is active and the project portal is enabled.
 */
export async function validateClientAccessToken(
  rawToken: string,
  expectedProjectId?: string
): Promise<TokenValidationResult> {
  if (!adminDb) {
    return { ok: false, status: 503, error: 'Server database unavailable' };
  }

  const trimmed = (rawToken || '').trim();
  if (!trimmed.startsWith(TOKEN_PREFIX) || trimmed.length < 30 || trimmed.length > 160) {
    return { ok: false, status: 401, error: 'Invalid access token' };
  }

  const tokenHash = hashAccessToken(trimmed);
  const snap = await adminDb
    .collection('client_access_tokens')
    .where('tokenHash', '==', tokenHash)
    .limit(1)
    .get();

  if (snap.empty) {
    return { ok: false, status: 401, error: 'Invalid access token' };
  }

  const docSnap = snap.docs[0];
  const data = docSnap.data();

  // Constant-time comparison as defense-in-depth
  const storedHash = String(data.tokenHash || '');
  const hashBufA = Buffer.from(tokenHash, 'hex');
  const hashBufB = Buffer.from(storedHash, 'hex');
  if (hashBufA.length !== hashBufB.length || !crypto.timingSafeEqual(hashBufA, hashBufB)) {
    return { ok: false, status: 401, error: 'Invalid access token' };
  }

  if (data.revokedAt) {
    return { ok: false, status: 403, error: 'This access link has been revoked' };
  }

  const expiresAtIso = serializeTimestamp(data.expiresAt);
  if (!expiresAtIso || Date.parse(expiresAtIso) <= Date.now()) {
    return { ok: false, status: 403, error: 'This access link has expired' };
  }

  const tokenProjectId = String(data.projectId || '');
  const tokenClientId = String(data.clientId || '');

  if (expectedProjectId && tokenProjectId !== expectedProjectId) {
    return { ok: false, status: 403, error: 'Access token does not grant access to this project' };
  }

  // Verify client is active
  const clientSnap = await adminDb.collection('clients').doc(tokenClientId).get();
  if (!clientSnap.exists || clientSnap.data()?.status === 'inactive') {
    return { ok: false, status: 403, error: 'Client access is currently disabled' };
  }

  // Verify project portal is enabled and still belongs to this client
  const projectSnap = await adminDb.collection('projects').doc(tokenProjectId).get();
  if (!projectSnap.exists) {
    return { ok: false, status: 404, error: 'Project not found' };
  }

  const projectData = projectSnap.data() || {};
  if (projectData.clientId && projectData.clientId !== tokenClientId) {
    return { ok: false, status: 403, error: 'Access token no longer matches this project' };
  }
  if (!projectData.clientPortal?.enabled) {
    return { ok: false, status: 403, error: 'Client portal is not enabled for this project' };
  }

  // Record access metadata asynchronously
  docSnap.ref
    .update({
      lastUsedAt: admin.firestore.FieldValue.serverTimestamp(),
      useCount: admin.firestore.FieldValue.increment(1),
    })
    .catch(() => {});

  return {
    ok: true,
    data: {
      tokenId: docSnap.id,
      clientId: tokenClientId,
      projectId: tokenProjectId,
      expiresAt: expiresAtIso,
    },
  };
}
