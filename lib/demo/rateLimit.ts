export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds?: number;
}

export interface RateLimiter {
  check(key: string): RateLimitDecision;
  /** Keys currently tracked; for tests. */
  size(): number;
}

/**
 * A fixed-window limiter kept in memory. Per serverless instance only, which
 * is enough to stop one visitor hammering the console; it is not a quota.
 */
export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
}): RateLimiter {
  const now = options.now ?? Date.now;
  const windows = new Map<string, { start: number; count: number }>();

  function prune(at: number) {
    for (const [key, window] of windows) {
      if (at - window.start >= options.windowMs) windows.delete(key);
    }
  }

  return {
    check(key) {
      const at = now();
      prune(at);

      const window = windows.get(key);

      if (!window) {
        windows.set(key, { start: at, count: 1 });
        return { allowed: true };
      }

      if (window.count < options.limit) {
        window.count += 1;
        return { allowed: true };
      }

      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((window.start + options.windowMs - at) / 1000),
      };
    },
    size() {
      return windows.size;
    },
  };
}
