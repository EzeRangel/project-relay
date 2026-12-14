import type { DemoService } from './service';

const DEFAULT_TIMEZONE = 'America/Mazatlan';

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
  const { DrizzleDemoRepository } = await import('../../repositories/drizzle/DrizzleDemoRepository');
  const { drizzlePaymentsTransaction } = await import(
    '../../repositories/drizzle/drizzlePaymentsTransaction'
  );
  const { KapsoClient } = await import('../kapso/client');
  const { PaymentsService } = await import('../payments/service');
  const { createKapsoClientNotifier } = await import('../notifications/kapsoClientNotifier');
  const { createPeyClient } = await import('../pey');
  const { CommitmentsService } = await import('../commitments/service');
  const { createConsoleAgent } = await import('./console');
  const { DemoService } = await import('./service');

  const ownerPhone = env.DEMO_OWNER_PHONE ?? '';

  if (!ownerPhone) {
    throw new Error('DEMO_OWNER_PHONE is not configured');
  }

  // The demo runs as its own inactive business, never the owner's: the
  // public page, the jury console and the reset only ever touch demo data.
  const businessRepository = new DrizzleBusinessRepository(db);
  const owner = await businessRepository.findFirstActive();
  const business = await businessRepository.findOrCreateDemo(
    owner?.timezone ?? DEFAULT_TIMEZONE
  );

  const pey = createPeyClient(env);
  const chargeRepository = new DrizzleChargeRepository(db);
  const messenger = new KapsoClient({
    apiKey: env.KAPSO_API_KEY ?? '',
    phoneNumberId: env.KAPSO_PHONE_NUMBER_ID ?? '',
  });
  // Polling from the panel can discover a push payment before its webhook;
  // the owner and the client hear about it exactly as from the webhook.
  // Without the client notifier here, the webhook would arrive as a
  // duplicate and the client would never be told.
  const payments = new PaymentsService({
    pey,
    chargeRepository,
    transaction: drizzlePaymentsTransaction(db),
    notifyOwner: async (text) => {
      await messenger.sendText(ownerPhone, text);
    },
    notifyClient: createKapsoClientNotifier(env)?.notify,
  });
  const commitments = new CommitmentsService({
    commitmentRepository: new DrizzleCommitmentRepository(db),
    chargeDraftRepository: new DrizzleChargeDraftRepository(db),
    chargeRepository,
  });

  return new DemoService({
    businessId: business.id,
    ownerPhone,
    pey,
    chargeRepository,
    demoRepository: new DrizzleDemoRepository(db),
    commitments,
    payments,
    timeZone: business.timezone,
    resetToken: env.DEMO_RESET_TOKEN,
    // The jury console gets no notifier and no hooks: it never messages a client.
    consoleAgent: createConsoleAgent({
      ownerPhone,
      commitments,
      timeZone: business.timezone,
    }),
  });
}
