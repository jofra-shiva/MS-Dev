import { NextResponse } from 'next/server';
import { requireAuth, jsonError } from '@/lib/server/auth';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { formatZodError } from '@/lib/server/schemas';
import { aiTaskRequestSchema } from '@/lib/server/ai/schemas';
import { generateStructuredTask } from '@/lib/server/ai/orchestrator';

export async function POST(req: Request) {
  // Require authenticated user (supports Next.js cookie and Flutter Bearer ID token)
  const authResult = await requireAuth(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  // Per-user sliding-window rate limit to protect free-tier quotas
  const limited = checkRateLimit(req, {
    bucket: 'ai-task',
    identifier: user.uid,
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('Invalid JSON payload', 400);
  }

  const parsed = aiTaskRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  const result = await generateStructuredTask(parsed.data, user.uid);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.message, code: result.errorCode, requestId: result.requestId },
      { status: result.statusCode }
    );
  }

  // Exact existing `{ task }` response shape preserved for Web & Flutter compatibility
  return NextResponse.json({
    task: result.task,
    meta: result.meta,
  });
}
