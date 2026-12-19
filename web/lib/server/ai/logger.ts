import { adminDb, admin } from '@/lib/firebase/admin';
import type { AiErrorCode, AiProviderName } from './providers';

export interface AiUsageLogEntry {
  requestId: string;
  uid: string;
  client: 'web' | 'mobile';
  provider: AiProviderName | 'none';
  model: string;
  fallbackUsed: boolean;
  status: 'success' | 'error';
  errorCode: AiErrorCode | null;
  latencyMs: number;
  promptChars: number;
  inputTokens: number | null;
  outputTokens: number | null;
  attempts: number;
}

/**
 * Persists structured AI usage & error telemetry to the server-only
 * `ai_usage_logs` collection without storing API keys, auth headers,
 * raw prompts, or PII. Never throws.
 */
export async function logAiUsage(entry: AiUsageLogEntry): Promise<void> {
  if (!adminDb) return;
  try {
    await adminDb.collection('ai_usage_logs').add({
      ...entry,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.warn('[AI Usage Log] Failed to persist log entry:', error instanceof Error ? error.message : 'unknown');
  }
}
