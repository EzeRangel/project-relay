import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleConversationRepository } from './DrizzleConversationRepository';
import { businesses, customers, conversations } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzleConversationRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzleConversationRepository;
  let testBusinessId: number;
  let testCustomerId: number;
  const customerPhone = '+526699876543';

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleConversationRepository(dbClient);

    // Fetch the seeded business
    const businessList = await dbClient.select().from(businesses).limit(1);
    if (businessList.length === 0) {
      const [inserted] = await dbClient.insert(businesses).values({
        name: 'Test Salon',
        timezone: 'America/Mazatlan',
      }).returning();
      testBusinessId = inserted.id;
    } else {
      testBusinessId = businessList[0].id;
    }

    // Insert a test customer
    const [customer] = await dbClient.insert(customers).values({
      businessId: testBusinessId,
      name: 'Test Customer FSM',
      phone: customerPhone,
    }).returning();
    testCustomerId = customer.id;
  });

  beforeEach(async () => {
    // Clear conversations before each test to satisfy the unique constraint
    await dbClient.delete(conversations);
  });

  it('should create a conversation and find it as active', async () => {
    // Create new conversation
    const created = await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      currentState: 'START',
      status: 'active',
    });

    expect(created.id).toBeDefined();
    expect(created.currentState).toBe('START');
    expect(created.status).toBe('active');

    // Find active by phone
    const active = await repo.findActiveByBusinessAndPhone(testBusinessId, customerPhone);
    expect(active).not.toBeNull();
    expect(active!.id).toBe(created.id);
  });

  it('should update state and state data', async () => {
    // Create new conversation
    const created = await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      currentState: 'START',
      status: 'active',
    });

    const updatedState = await repo.updateState(created.id, 'SERVICE');
    expect(updatedState.currentState).toBe('SERVICE');

    const stateData = { selectedServices: [1, 2] };
    const updatedData = await repo.updateStateData(created.id, stateData);
    expect(updatedData.stateData).toEqual(stateData);
  });

  it('should close a conversation', async () => {
    const created = await repo.create({
      businessId: testBusinessId,
      customerId: testCustomerId,
      currentState: 'START',
      status: 'active',
    });

    const closed = await repo.close(created.id);
    expect(closed.status).toBe('closed');

    // Finding active by phone should now return null
    const active = await repo.findActiveByBusinessAndPhone(testBusinessId, customerPhone);
    expect(active).toBeNull();
  });
});
