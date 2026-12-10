import { createHash } from "node:crypto";

/** Bounded per-instance protection; upstream Vercel controls remain separate. */
export class RequestLimiter {
  private buckets = new Map<string, { count: number; reset: number }>();
  constructor(private capacity = 5000) {}
  allow(key: string, limit: number, now = Date.now()) {
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.reset <= now) {
      if (this.buckets.size >= this.capacity) {
        for (const [key, value] of this.buckets)
          if (value.reset <= now) this.buckets.delete(key);
        if (this.buckets.size >= this.capacity) return false;
      }
      bucket = { count: 0, reset: now + 60000 };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    return bucket.count <= limit;
  }
}
const limiter = new RequestLimiter();
export function checkRateLimit(req: Request, limit = 30) {
  // Vercel overwrites x-vercel-forwarded-for; do not trust arbitrary forwarded headers locally.
  const identity = process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for") || "unknown"
    : "local";
  const key = createHash("sha256")
    .update(identity + new URL(req.url).pathname)
    .digest("hex");
  if (!limiter.allow(key, limit)) throw new RateLimitError();
}
export class RateLimitError extends Error {
  constructor() {
    super("Too many requests. Wait one minute and try again.");
  }
}
