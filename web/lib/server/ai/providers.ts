export type AiProviderName = 'gemini' | 'pollinations';

export type AiErrorCode =
  | 'timeout'
  | 'rate_limit'
  | 'auth_error'
  | 'bad_model'
  | 'invalid_json'
  | 'validation_error'
  | 'provider_error'
  | 'not_configured';

export interface AiProviderResponse {
  ok: true;
  provider: AiProviderName;
  model: string;
  rawText: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface AiProviderFailure {
  ok: false;
  provider: AiProviderName;
  model: string;
  errorCode: AiErrorCode;
  statusCode: number | null;
  message: string;
}

export type AiCallResult = AiProviderResponse | AiProviderFailure;

export function getAiTimeoutMs(): number {
  const raw = Number(process.env.AI_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw >= 2000 && raw <= 45000) {
    return Math.round(raw);
  }
  return 12_000;
}

export function getGeminiModels(): string[] {
  return Array.from(
    new Set(
      [
        process.env.GEMINI_MODEL,
        'gemini-3.5-flash-lite',
        'gemini-3.8-flash',
      ].filter((m): m is string => Boolean(m && m.trim()))
    )
  );
}

export function getPollinationsModels(): string[] {
  return Array.from(
    new Set(
      [
        process.env.POLLINATIONS_MODEL,
        'openai/gpt-5.4-nano',
        'openai/gpt-5-nano',
        'openai/gpt-4o-mini',
        'openai/gpt-6-luna',
      ].filter((m): m is string => Boolean(m && m.trim()))
    )
  );
}

function classifyHttpError(status: number, bodyText: string): AiErrorCode {
  if (status === 429) return 'rate_limit';
  if (status === 401 || status === 403) return 'auth_error';
  if (status === 400 || status === 404) {
    const lower = bodyText.toLowerCase();
    if (lower.includes('model') || lower.includes('alias') || lower.includes('not found')) {
      return 'bad_model';
    }
  }
  return 'provider_error';
}

function safeErrorSnippet(text: string): string {
  // Never echo raw bearer tokens or excessively large payloads into logs
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/key=[A-Za-z0-9._-]+/gi, 'key=[REDACTED]')
    .slice(0, 300);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function callGeminiModel(
  prompt: string,
  model: string,
  timeoutMs: number
): Promise<AiCallResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      provider: 'gemini',
      model,
      errorCode: 'not_configured',
      statusCode: null,
      message: 'GEMINI_API_KEY is not configured',
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  try {
    const res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      },
      timeoutMs
    );

    const bodyText = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        provider: 'gemini',
        model,
        errorCode: classifyHttpError(res.status, bodyText),
        statusCode: res.status,
        message: safeErrorSnippet(bodyText),
      };
    }

    const parsed = JSON.parse(bodyText);
    const text =
      parsed?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || '')
        .join('')
        .trim() || '';

    if (!text) {
      return {
        ok: false,
        provider: 'gemini',
        model,
        errorCode: 'invalid_json',
        statusCode: res.status,
        message: 'Gemini returned an empty response',
      };
    }

    return {
      ok: true,
      provider: 'gemini',
      model,
      rawText: text,
      inputTokens:
        typeof parsed?.usageMetadata?.promptTokenCount === 'number'
          ? parsed.usageMetadata.promptTokenCount
          : null,
      outputTokens:
        typeof parsed?.usageMetadata?.candidatesTokenCount === 'number'
          ? parsed.usageMetadata.candidatesTokenCount
          : null,
    };
  } catch (err: unknown) {
    const isAbort = (err as { name?: string })?.name === 'AbortError';
    return {
      ok: false,
      provider: 'gemini',
      model,
      errorCode: isAbort ? 'timeout' : 'provider_error',
      statusCode: null,
      message: isAbort ? `Request timed out after ${timeoutMs}ms` : safeErrorSnippet(String(err)),
    };
  }
}

export async function callPollinationsModel(
  prompt: string,
  model: string,
  timeoutMs: number
): Promise<AiCallResult> {
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  const useGenApi = Boolean(apiKey);
  const endpoint = useGenApi
    ? 'https://gen.pollinations.ai/v1/chat/completions'
    : 'https://text.pollinations.ai/';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (useGenApi && apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const requestBody = useGenApi
    ? {
        model,
        messages: [{ role: 'system', content: prompt }],
        response_format: { type: 'json_object' },
      }
    : {
        model,
        messages: [{ role: 'system', content: prompt }],
        jsonMode: true,
      };

  try {
    const res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
      },
      timeoutMs
    );

    const bodyText = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        provider: 'pollinations',
        model,
        errorCode: classifyHttpError(res.status, bodyText),
        statusCode: res.status,
        message: safeErrorSnippet(bodyText),
      };
    }

    let rawText = bodyText;
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;

    if (useGenApi) {
      const data = JSON.parse(bodyText);
      rawText = data?.choices?.[0]?.message?.content || '';
      if (typeof data?.usage?.prompt_tokens === 'number') inputTokens = data.usage.prompt_tokens;
      if (typeof data?.usage?.completion_tokens === 'number') outputTokens = data.usage.completion_tokens;
    }

    if (!rawText.trim()) {
      return {
        ok: false,
        provider: 'pollinations',
        model,
        errorCode: 'invalid_json',
        statusCode: res.status,
        message: 'Pollinations returned an empty response',
      };
    }

    return {
      ok: true,
      provider: 'pollinations',
      model,
      rawText,
      inputTokens,
      outputTokens,
    };
  } catch (err: unknown) {
    const isAbort = (err as { name?: string })?.name === 'AbortError';
    return {
      ok: false,
      provider: 'pollinations',
      model,
      errorCode: isAbort ? 'timeout' : 'provider_error',
      statusCode: null,
      message: isAbort ? `Request timed out after ${timeoutMs}ms` : safeErrorSnippet(String(err)),
    };
  }
}
