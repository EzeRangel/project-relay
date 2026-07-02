import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { POST } from './route';
import { neonTesting } from '../../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { businesses, customers, conversations } from '../../../db/schema';

const dbConfig = neonTesting();

describe('Kapso Webhook Integration Tests', () => {
  let dbClient: any;
  let testBusinessId: number;
  let testCustomerId: number;
  const customerPhone = '+526692223334';

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });

    // Fetch the seeded business
    const businessList = await dbClient.select().from(businesses).limit(1);
    if (businessList.length === 0) {
      const [inserted] = await dbClient.insert(businesses).values({
        name: 'Test Salon Webhook',
        timezone: 'America/Mazatlan',
      }).returning();
      testBusinessId = inserted.id;
    } else {
      testBusinessId = businessList[0].id;
    }

    // Insert a test customer
    const [customer] = await dbClient.insert(customers).values({
      businessId: testBusinessId,
      name: 'Test Webhook Customer',
      phone: customerPhone,
    }).returning();
    testCustomerId = customer.id;
  });

  beforeEach(async () => {
    // Clear conversations before each test to satisfy unique constraints
    await dbClient.delete(conversations);
  });

  it('should successfully process a start message and reply with greeting buttons', async () => {
    const payload = {
      phone: customerPhone,
      text: 'hola',
      messageId: `wa_msg_test_${Date.now()}`,
    };

    const request = new Request(`http://localhost:3000/api/webhook?businessId=${testBusinessId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const json = await response.json();
    expect(json.recipient_type).toBe('individual');
    expect(json.type).toBe('interactive');
    expect(json.interactive.type).toBe('button');
    expect(json.interactive.body.text).toContain('Bienvenido');
    expect(json.interactive.action.buttons.length).toBe(2);
  });

  it('should return 400 when businessId is missing', async () => {
    const payload = {
      phone: customerPhone,
      text: 'hola',
    };

    const request = new Request('http://localhost:3000/api/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain('businessId');
  });

  it('should return 400 when customer phone is missing', async () => {
    const payload = {
      text: 'hola',
    };

    const request = new Request(`http://localhost:3000/api/webhook?businessId=${testBusinessId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error).toContain('phone');
  });
});
