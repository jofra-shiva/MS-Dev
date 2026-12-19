import { NextResponse } from 'next/server';

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();

// Periodically prune stale buckets to keep memory bounded
let lastCleanup = Date.now();
function cleanupBuckets(now: number, windowMs: number) {
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets.entries()) {
    const active = bucket.timestamps.filter((t) => now - t < windowMs);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'unknown';
}

export interface RateLimitOptions {
  bucket: string;
  limit: number;
  windowMs: number;
  identifier?: string;
}

export function checkRateLimit(
  req: Request,
  options: RateLimitOptions
): NextResponse | null {
  const now = Date.now();
  cleanupBuckets(now, options.windowMs);

  const id = options.identifier || getClientIp(req);
  const key = `${options.bucket}:${id}`;
  const current = buckets.get(key) || { timestamps: [] };
  const validTimestamps = current.timestamps.filter((t) => now - t < options.windowMs);

  if (validTimestamps.length >= options.limit) {
    const oldest = validTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((options.windowMs - (now - oldest)) / 1000));
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfterSec) },
      }
    );
  }

  validTimestamps.push(now);
  buckets.set(key, { timestamps: validTimestamps });
  return null;
}
