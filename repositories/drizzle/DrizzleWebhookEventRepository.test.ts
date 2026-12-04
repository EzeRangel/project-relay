import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleWebhookEventRepository } from './DrizzleWebhookEventRepository';

const dbConfig = neonTesting();

describe('DrizzleWebhookEventRepository Integration Tests', () => {
  let repo: DrizzleWebhookEventRepository;

  beforeAll(() => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    const dbClient = drizzle({ client: pool });
    repo = new DrizzleWebhookEventRepository(dbClient);
  });

  const event = {
    webhookId: 'msg_cda7f508b8874bd7296c578467beeac2dec7c165f8e610a47c88c2b3540f91ed',
    source: 'pey' as const,
    type: 'codi.pn.payment_received',
    payload: { transactionId: '01M91DWBGBN79S7Z3M18EAMGEH', amount: 0.01 },
  };

  it('accepts a delivery the first time and rejects the duplicate', async () => {
    const first = await repo.createIfAbsent(event);
    const duplicate = await repo.createIfAbsent(event);

    expect(first).toBe(true);
    expect(duplicate).toBe(false);
  });

  it('finds a stored delivery by its webhook id', async () => {
    const found = await repo.findById(event.webhookId);

    expect(found?.source).toBe('pey');
    expect(found?.type).toBe('codi.pn.payment_received');
    expect(found?.payload).toEqual({ transactionId: '01M91DWBGBN79S7Z3M18EAMGEH', amount: 0.01 });
  });

  it('returns null for an unknown webhook id', async () => {
    expect(await repo.findById('msg_unknown')).toBeNull();
  });
});
