import crypto from 'crypto';
import {
  aiGeneratedTaskSchema,
  buildTaskExtractionPrompt,
  extractJsonObject,
  groundTaskAgainstContext,
  type AiGeneratedTask,
  type AiTaskRequest,
} from './schemas';
import {
  callGeminiModel,
  callPollinationsModel,
  getAiTimeoutMs,
  getGeminiModels,
  getPollinationsModels,
  type AiErrorCode,
  type AiProviderName,
} from './providers';
import { logAiUsage } from './logger';

export interface AiOrchestrationSuccess {
  ok: true;
  task: AiGeneratedTask;
  meta: {
    requestId: string;
    provider: AiProviderName;
    model: string;
    fallbackUsed: boolean;
    latencyMs: number;
  };
}

export interface AiOrchestrationFailure {
  ok: false;
  statusCode: number;
  errorCode: AiErrorCode;
  message: string;
  requestId: string;
}

export type AiOrchestrationResult = AiOrchestrationSuccess | AiOrchestrationFailure;

/**
 * Resolves free-first provider order:
 * - If GEMINI_API_KEY is configured, Gemini Free Tier is primary (fast, structured JSON)
 *   and Pollinations free endpoint is fallback.
 * - If GEMINI_API_KEY is not set yet, Pollinations free endpoint works out-of-the-box with zero cost.
 * - Respects explicit AI_PRIMARY_PROVIDER and AI_ENABLE_FALLBACK overrides.
 */
function resolveProviderOrder(): AiProviderName[] {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const requested = (process.env.AI_PRIMARY_PROVIDER || '').trim().toLowerCase();
  const enableFallback = (process.env.AI_ENABLE_FALLBACK || 'true').trim().toLowerCase() !== 'false';

  let primary: AiProviderName;
  if (requested === 'gemini' && hasGemini) {
    primary = 'gemini';
  } else if (requested === 'pollinations') {
    primary = 'pollinations';
  } else {
    primary = hasGemini ? 'gemini' : 'pollinations';
  }

  if (!enableFallback) return [primary];

  const order: AiProviderName[] = [primary];
  if (primary === 'gemini') {
    order.push('pollinations');
  } else if (hasGemini) {
    order.push('gemini');
  }
  return order;
}

export async function generateStructuredTask(
  input: AiTaskRequest,
  uid: string
): Promise<AiOrchestrationResult> {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const timeoutMs = getAiTimeoutMs();
  const prompt = buildTaskExtractionPrompt(input);
  const providers = resolveProviderOrder();

  let attempts = 0;
  let lastErrorCode: AiErrorCode = 'provider_error';
  let lastProvider: AiProviderName = providers[0] || 'pollinations';
  let lastModel = 'none';

  for (let pIdx = 0; pIdx < providers.length; pIdx++) {
    const provider = providers[pIdx];
    const models = provider === 'gemini' ? getGeminiModels() : getPollinationsModels();

    for (let mIdx = 0; mIdx < models.length; mIdx++) {
      const model = models[mIdx];
      attempts++;
      lastProvider = provider;
      lastModel = model;

      const result =
        provider === 'gemini'
          ? await callGeminiModel(prompt, model, timeoutMs)
          : await callPollinationsModel(prompt, model, timeoutMs);

      if (!result.ok) {
        lastErrorCode = result.errorCode;
        console.warn(
          `[AI] requestId=${requestId} provider=${provider} model=${model} code=${result.errorCode} status=${result.statusCode ?? 'n/a'} msg=${result.message}`
        );
        // If auth fails on a provider, skip remaining models of the same provider immediately
        if (result.errorCode === 'auth_error' || result.errorCode === 'not_configured') {
          break;
        }
        continue;
      }

      const rawJson = extractJsonObject(result.rawText);
      if (!rawJson) {
        lastErrorCode = 'invalid_json';
        console.warn(`[AI] requestId=${requestId} provider=${provider} model=${model} invalid JSON output`);
        continue;
      }

      const validated = aiGeneratedTaskSchema.safeParse(rawJson);
      if (!validated.success) {
        lastErrorCode = 'validation_error';
        console.warn(
          `[AI] requestId=${requestId} provider=${provider} model=${model} schema mismatch:`,
          validated.error.issues.map((i) => i.path.join('.')).join(',')
        );
        continue;
      }

      const groundedTask = groundTaskAgainstContext(validated.data, input.projectContext);
      const latencyMs = Date.now() - startedAt;
      const fallbackUsed = pIdx > 0 || mIdx > 0;

      await logAiUsage({
        requestId,
        uid,
        client: input.client,
        provider,
        model,
        fallbackUsed,
        status: 'success',
        errorCode: null,
        latencyMs,
        promptChars: input.message.length,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        attempts,
      });

      return {
        ok: true,
        task: groundedTask,
        meta: {
          requestId,
          provider,
          model,
          fallbackUsed,
          latencyMs,
        },
      };
    }
  }

  const latencyMs = Date.now() - startedAt;
  await logAiUsage({
    requestId,
    uid,
    client: input.client,
    provider: lastProvider,
    model: lastModel,
    fallbackUsed: attempts > 1,
    status: 'error',
    errorCode: lastErrorCode,
    latencyMs,
    promptChars: input.message.length,
    inputTokens: null,
    outputTokens: null,
    attempts,
  });

  if (lastErrorCode === 'timeout') {
    return {
      ok: false,
      statusCode: 504,
      errorCode: 'timeout',
      message: 'AI service timed out. Please try again.',
      requestId,
    };
  }
  if (lastErrorCode === 'rate_limit') {
    return {
      ok: false,
      statusCode: 429,
      errorCode: 'rate_limit',
      message: 'AI free quota is temporarily rate-limited. Please wait a moment and try again.',
      requestId,
    };
  }
  if (lastErrorCode === 'invalid_json' || lastErrorCode === 'validation_error') {
    return {
      ok: false,
      statusCode: 422,
      errorCode: lastErrorCode,
      message: 'AI returned an unexpected format. Please rephrase and try again.',
      requestId,
    };
  }

  return {
    ok: false,
    statusCode: 502,
    errorCode: lastErrorCode,
    message: 'AI service is temporarily unavailable. Please try again later.',
    requestId,
  };
}
