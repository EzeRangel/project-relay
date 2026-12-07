import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rateLimit';

describe('createRateLimiter', () => {
  it('allows up to the limit per key within the window, then reports when to retry', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now });

    expect(limiter.check('a')).toEqual({ allowed: true });
    expect(limiter.check('a')).toEqual({ allowed: true });
    expect(limiter.check('a')).toEqual({ allowed: false, retryAfterSeconds: 60 });
    expect(limiter.check('b')).toEqual({ allowed: true });

    now = 30_000;
    expect(limiter.check('a')).toEqual({ allowed: false, retryAfterSeconds: 30 });

    now = 60_000;
    expect(limiter.check('a')).toEqual({ allowed: true });
  });

  it('forgets expired windows so memory stays bounded', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1_000, now: () => now });

    for (let i = 0; i < 100; i += 1) limiter.check(`ip-${i}`);
    now = 2_000;
    limiter.check('fresh');

    expect(limiter.size()).toBe(1);
  });
});
