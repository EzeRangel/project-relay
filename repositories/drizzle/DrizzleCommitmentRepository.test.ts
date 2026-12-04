import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleCommitmentRepository } from './DrizzleCommitmentRepository';
import { businesses } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzleCommitmentRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzleCommitmentRepository;
  let businessId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleCommitmentRepository(dbClient);

    const [business] = await dbClient
      .insert(businesses)
      .values({ name: 'Commitments Test Salon' })
      .returning();
    businessId = business.id;
  });

  it('creates a commitment in draft with nothing paid', async () => {
    const commitment = await repo.create({
      businessId,
      clientName: 'Ana Gómez',
      clientPhone: '6691234567',
      service: 'Acrílicas',
      scheduledAt: new Date('2026-12-10T17:00:00'),
      totalAmountCents: 45000,
      depositAmountCents: 15000,
    });

    expect(commitment.id).toBeDefined();
    expect(commitment.status).toBe('draft');
    expect(commitment.paidAmountCents).toBe(0);
    expect(commitment.totalAmountCents).toBe(45000);
  });

  it('finds a commitment by id and returns null when missing', async () => {
    const created = await repo.create({
      businessId,
      clientName: 'Brenda Ruiz',
      clientPhone: '6690000000',
      service: 'Gel',
      scheduledAt: new Date('2026-12-11T10:00:00'),
      totalAmountCents: 30000,
    });

    const found = await repo.findById(created.id);
    expect(found?.clientName).toBe('Brenda Ruiz');

    const missing = await repo.findById(999999);
    expect(missing).toBeNull();
  });

  it('updates status and paid amount', async () => {
    const created = await repo.create({
      businessId,
      clientName: 'Carla Díaz',
      clientPhone: '6691111111',
      service: 'Pedicure',
      scheduledAt: new Date('2026-12-12T12:00:00'),
      totalAmountCents: 25000,
      depositAmountCents: 5000,
    });

    await repo.updateStatus(created.id, 'awaiting_deposit');
    const paid = await repo.updatePaidAmount(created.id, 5000);

    expect(paid.status).toBe('awaiting_deposit');
    expect(paid.paidAmountCents).toBe(5000);
  });

  it('deletes every commitment of a business', async () => {
    const [other] = await dbClient
      .insert(businesses)
      .values({ name: 'Reset Salon' })
      .returning();

    await repo.create({
      businessId: other.id,
      clientName: 'Dora',
      clientPhone: '6692222222',
      service: 'Uñas',
      scheduledAt: new Date('2026-12-13T09:00:00'),
      totalAmountCents: 20000,
    });

    const deleted = await repo.deleteByBusinessId(other.id);
    const remaining = await repo.findByBusinessId(other.id);

    expect(deleted).toBe(1);
    expect(remaining).toHaveLength(0);
  });
});
