import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzlePaymentRepository } from './DrizzlePaymentRepository';
import { DrizzleChargeRepository } from './DrizzleChargeRepository';
import { DrizzleCommitmentRepository } from './DrizzleCommitmentRepository';
import { businesses } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzlePaymentRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzlePaymentRepository;
  let chargeRepo: DrizzleChargeRepository;
  let commitmentId: number;
  let chargeId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzlePaymentRepository(dbClient);
    chargeRepo = new DrizzleChargeRepository(dbClient);

    const commitmentsRepo = new DrizzleCommitmentRepository(dbClient);
    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Payments Test Salon' })
      .returning();

    const commitment = await commitmentsRepo.create({
      businessId: business.id,
      clientName: 'Ana Gómez',
      clientPhone: '6691234567',
      service: 'Acrílicas',
      scheduledAt: new Date('2026-12-10T17:00:00'),
      totalAmountCents: 45000,
      depositAmountCents: 15000,
    });

    commitmentId = commitment.id;

    const charge = await chargeRepo.create({
      commitmentId,
      method: 'codi_pn',
      amountCents: 15000,
      chargedAmountCents: 1,
      concept: 'Anticipo acrílicas',
      peyTransactionId: '01M91DWBGBN79S7Z3M18EAMGEH',
    });

    chargeId = charge.id;
  });

  it('records a payment only once per transaction', async () => {
    const first = await repo.createIfAbsent({
      chargeId,
      transactionId: '01M91DWBGBN79S7Z3M18EAMGEH',
      amountCents: 15000,
      datePaid: new Date('2026-12-04T19:43:33'),
      source: 'webhook',
    });

    const second = await repo.createIfAbsent({
      chargeId,
      transactionId: '01M91DWBGBN79S7Z3M18EAMGEH',
      amountCents: 15000,
      datePaid: new Date('2026-12-04T19:43:33'),
      source: 'polling',
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.payment.id).toBe(first.payment.id);
    expect(second.payment.source).toBe('webhook');
  });

  it('sums the collected amount for a commitment', async () => {
    await repo.createIfAbsent({
      chargeId,
      transactionId: '01M91DWBGBN79S7Z3M18EAMGEJ',
      amountCents: 5000,
      datePaid: new Date('2026-12-04T20:00:00'),
      source: 'polling',
    });

    const total = await repo.sumByCommitment(commitmentId);
    expect(total).toBe(20000);
  });

  it('returns zero for a commitment with no payments', async () => {
    const commitmentsRepo = new DrizzleCommitmentRepository(dbClient);
    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Payments Empty Salon' })
      .returning();

    const commitment = await commitmentsRepo.create({
      businessId: business.id,
      clientName: 'Sin pagos',
      clientPhone: '6690000000',
      service: 'Gel',
      scheduledAt: new Date('2026-12-11T10:00:00'),
      totalAmountCents: 30000,
    });

    expect(await repo.sumByCommitment(commitment.id)).toBe(0);
  });

  it('lists recent payments newest first', async () => {
    const recent = await repo.listRecent(10);
    expect(recent.length).toBeGreaterThanOrEqual(2);
    expect(recent[0].datePaid.getTime()).toBeGreaterThanOrEqual(recent[1].datePaid.getTime());
  });
});
