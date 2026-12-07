import type { DemoService } from './service';

let cached: Promise<DemoService> | null = null;

/**
 * The demo service for this process, built on first use: the database client
 * throws at import time without `DATABASE_URL`, which would break
 * `next build`. A failed build is not cached, so the next request retries.
 */
export function getDemoService(): Promise<DemoService> {
  if (!cached) {
    cached = buildDemoService().catch((error) => {
      cached = null;
      throw error;
    });
  }

  return cached;
}

async function buildDemoService(): Promise<DemoService> {
  const env = process.env;
  const { db } = await import('../../db');
  const { DrizzleChargeRepository } = await import(
    '../../repositories/drizzle/DrizzleChargeRepository'
  );
  const { createPeyClient } = await import('../pey');
  const { DemoService } = await import('./service');

  return new DemoService({
    pey: createPeyClient(env),
    chargeRepository: new DrizzleChargeRepository(db),
  });
}
