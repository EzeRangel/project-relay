import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleChargeRepository } from './DrizzleChargeRepository';
import { DrizzleCommitmentRepository } from './DrizzleCommitmentRepository';
import { businesses } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzleChargeRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzleChargeRepository;
  let commitmentId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleChargeRepository(dbClient);

    const commitmentsRepo = new DrizzleCommitmentRepository(dbClient);
    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Charges Test Salon' })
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
  });

  it('keeps the business amount apart from the amount sent to Pey', async () => {
    const charge = await repo.create({
      commitmentId,
      method: 'codi_pn',
      amountCents: 15000,
      chargedAmountCents: 1,
      concept: 'Anticipo acrílicas',
      peyTransactionId: '01M91D1N6F3FCX09JM9AA7HH3M',
      peyChargeId: '12345678901234567890',
      expiresAt: new Date(Date.now() + 360_000),
    });

    expect(charge.amountCents).toBe(15000);
    expect(charge.chargedAmountCents).toBe(1);
    expect(charge.status).toBe('pending');
  });

  it('finds a charge by its Pey transaction id', async () => {
    const found = await repo.findByPeyTransactionId('01M91D1N6F3FCX09JM9AA7HH3M');
    expect(found?.commitmentId).toBe(commitmentId);

    expect(await repo.findByPeyTransactionId('does-not-exist')).toBeNull();
  });

  it('lists pending charges only', async () => {
    const pending = await repo.findPending();
    expect(pending.every((charge: any) => charge.status === 'pending')).toBe(true);
    expect(pending.length).toBeGreaterThan(0);
  });

  it('finds the demo QR among charges with no commitment', async () => {
    const qr = await repo.create({
      method: 'codi_qr',
      amountCents: 1,
      chargedAmountCents: 1,
      concept: 'Relay demo',
      peyChargeId: 'demo-qr-id',
      expiresAt: null,
    });

    const found = await repo.findDemoQr();

    expect(found?.id).toBe(qr.id);
    expect(found?.commitmentId).toBeNull();
    expect(found?.expiresAt).toBeNull();
  });

  it('updates the status of a charge', async () => {
    const charge = await repo.create({
      commitmentId,
      method: 'codi_pn',
      amountCents: 30000,
      chargedAmountCents: 1,
      concept: 'Saldo acrílicas',
    });

    const paid = await repo.updateStatus(charge.id, 'paid');
    expect(paid.status).toBe('paid');
  });
});
