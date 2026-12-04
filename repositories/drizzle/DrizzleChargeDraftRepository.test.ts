import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleChargeDraftRepository } from './DrizzleChargeDraftRepository';
import { DrizzleCommitmentRepository } from './DrizzleCommitmentRepository';
import { businesses } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzleChargeDraftRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzleChargeDraftRepository;
  let commitmentsRepo: DrizzleCommitmentRepository;
  let commitmentId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleChargeDraftRepository(dbClient);
    commitmentsRepo = new DrizzleCommitmentRepository(dbClient);

    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Drafts Test Salon' })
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

  it('creates a draft pending the owner and finds it', async () => {
    const draft = await repo.create({
      commitmentId,
      kind: 'deposit',
      amountCents: 15000,
      concept: 'Anticipo acrílicas',
    });

    expect(draft.status).toBe('pending_owner');

    const pending = await repo.findPendingByCommitment(commitmentId);
    expect(pending?.id).toBe(draft.id);
  });

  it('records the message that confirmed the draft', async () => {
    const draft = await repo.create({
      commitmentId,
      kind: 'balance',
      amountCents: 30000,
      concept: 'Saldo acrílicas',
    });

    const confirmed = await repo.updateStatus(draft.id, 'confirmed', 'wamid.ABC123');

    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.confirmedByMessageId).toBe('wamid.ABC123');
  });

  it('stops returning a draft once it leaves pending_owner', async () => {
    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Drafts Isolation Salon' })
      .returning();

    const commitment = await commitmentsRepo.create({
      businessId: business.id,
      clientName: 'Brenda',
      clientPhone: '6690000000',
      service: 'Gel',
      scheduledAt: new Date('2026-12-11T10:00:00'),
      totalAmountCents: 30000,
    });

    const draft = await repo.create({
      commitmentId: commitment.id,
      kind: 'deposit',
      amountCents: 30000,
      concept: 'Anticipo gel',
    });

    await repo.updateStatus(draft.id, 'executed');

    expect(await repo.findPendingByCommitment(commitment.id)).toBeNull();
  });
});
