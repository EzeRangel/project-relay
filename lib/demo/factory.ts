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
  const { DrizzleChargeDraftRepository } = await import(
    '../../repositories/drizzle/DrizzleChargeDraftRepository'
  );
  const { DrizzleCommitmentRepository } = await import(
    '../../repositories/drizzle/DrizzleCommitmentRepository'
  );
  const { DrizzleBusinessRepository } = await import(
    '../../repositories/drizzle/DrizzleBusinessRepository'
  );
  const { createPeyClient } = await import('../pey');
  const { CommitmentsService } = await import('../commitments/service');
  const { createConsoleAgent } = await import('./console');
  const { DemoService } = await import('./service');

  const ownerPhone = env.DEMO_OWNER_PHONE ?? '';

  if (!ownerPhone) {
    throw new Error('DEMO_OWNER_PHONE is not configured');
  }

  const business = await new DrizzleBusinessRepository(db).findFirstActive();

  if (!business) {
    throw new Error('No active business is configured');
  }

  const chargeRepository = new DrizzleChargeRepository(db);
  const commitments = new CommitmentsService({
    commitmentRepository: new DrizzleCommitmentRepository(db),
    chargeDraftRepository: new DrizzleChargeDraftRepository(db),
    chargeRepository,
  });

  return new DemoService({
    businessId: business.id,
    ownerPhone,
    pey: createPeyClient(env),
    chargeRepository,
    consoleAgent: createConsoleAgent({
      ownerPhone,
      commitments,
      timeZone: business.timezone,
    }),
  });
}
