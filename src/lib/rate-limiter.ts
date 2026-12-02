import { NextRequest } from 'next/server';

/**
 * In-Memory Sliding Window Rate Limiter.
 *
 * ARCHITECTURE & INSTANCE BEHAVIOR:
 * - Scope: Strictly PER-INSTANCE (in-memory Map).
 * - Multi-instance behavior: State is NOT shared between horizontal replicas or serverless instances.
 *   If the application is scaled to N container replicas or serverless lambdas without sticky routing,
 *   an attacker or client distributing requests across instances could make up to N * maxRequests
 *   before being throttled. For distributed environments requiring a unified global counter,
 *   swap this memory store with an external centralized cache (e.g. Upstash Redis) or enforce
 *   rate limiting at the API gateway / reverse proxy edge (e.g. Cloudflare, AWS WAF, NGINX).
 *
 * CLIENT IP & PROXY TRUST: see getClientIp() below.
 */

interface RateLimitRecord {
  timestamps: number[];
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number; // Unix timestamp in seconds
  retryAfter?: number; // Seconds until next permitted request
}

export class MemoryRateLimiter {
  private store = new Map<string, RateLimitRecord>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly cleanupIntervalMs: number;
  private lastCleanupTime: number = Date.now();

  constructor(options: { windowMs?: number; maxRequests?: number; cleanupIntervalMs?: number } = {}) {
    this.windowMs = options.windowMs ?? 60_000; // 1 minute window
    this.maxRequests = options.maxRequests ?? 20; // 20 requests per window
    this.cleanupIntervalMs = options.cleanupIntervalMs ?? 60_000; // Clean every 60s
  }

  public check(key: string): RateLimitResult {
    const now = Date.now();

    // Automatic periodic cleanup of expired entries
    if (now - this.lastCleanupTime > this.cleanupIntervalMs) {
      this.purgeStale(now);
      this.lastCleanupTime = now;
    }

    const windowStart = now - this.windowMs;

    let record = this.store.get(key);
    if (!record) {
      record = { timestamps: [] };
      this.store.set(key, record);
    }

    // Filter out timestamps older than the active sliding window
    record.timestamps = record.timestamps.filter((ts) => ts > windowStart);

    const reset = Math.ceil((now + this.windowMs) / 1000);

    if (record.timestamps.length >= this.maxRequests) {
      const oldestTimestamp = record.timestamps[0];
      const retryAfter = Math.ceil((oldestTimestamp + this.windowMs - now) / 1000);

      return {
        success: false,
        limit: this.maxRequests,
        remaining: 0,
        reset,
        retryAfter: Math.max(1, retryAfter),
      };
    }

    record.timestamps.push(now);

    return {
      success: true,
      limit: this.maxRequests,
      remaining: this.maxRequests - record.timestamps.length,
      reset,
    };
  }

  /**
   * Purges all stale entries whose timestamps have expired beyond the sliding window.
   */
  public purgeStale(now: number = Date.now()): void {
    const windowStart = now - this.windowMs;
    for (const [key, record] of this.store.entries()) {
      record.timestamps = record.timestamps.filter((ts) => ts > windowStart);
      if (record.timestamps.length === 0) {
        this.store.delete(key);
      }
    }
  }

  public getStoreSize(): number {
    return this.store.size;
  }

  public reset(): void {
    this.store.clear();
    this.lastCleanupTime = Date.now();
  }
}

/**
 * Extracts the client IP address used as the rate-limit key.
 *
 * Header trust model (only headers that the hosting platform overwrites can be trusted;
 * any header a client can set freely would let it pick a fresh rate-limit bucket per request):
 *   1. KASHEF_CLIENT_IP_HEADER (optional): an explicit header to trust, e.g. `cf-connecting-ip`
 *      when Kashef sits behind Cloudflare. Only set this if the edge strips client-supplied copies.
 *   2. `x-real-ip`: overwritten by Vercel and typical nginx setups.
 *   3. `x-forwarded-for` (leftmost entry): overwritten by Vercel.
 * `cf-connecting-ip` is NOT trusted by default: on platforms other than Cloudflare it is a plain
 * client-controlled header (verified bypass on the Vercel deployment during the Dec 2026 audit).
 *
 * KASHEF_TRUST_PROXY_HEADERS='false' ignores all forwarding headers (direct socket deployments).
 */
export function getClientIp(req: NextRequest): string {
  const trustProxy = process.env.KASHEF_TRUST_PROXY_HEADERS !== 'false';

  if (trustProxy) {
    const explicitHeader = process.env.KASHEF_CLIENT_IP_HEADER?.trim().toLowerCase();
    if (explicitHeader) {
      const value = req.headers.get(explicitHeader)?.split(',')[0]?.trim();
      if (value) return value;
    }

    const realIp = req.headers.get('x-real-ip')?.trim();
    if (realIp) return realIp;

    const firstForwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    if (firstForwarded) return firstForwarded;
  }

  // Fallback for local development or direct socket connections
  return '127.0.0.1';
}

// Global default rate limiter for extraction endpoint (20 requests per minute)
export const extractRateLimiter = new MemoryRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  cleanupIntervalMs: 60_000,
});
