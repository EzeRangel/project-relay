import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleBusinessSettingsRepository } from './DrizzleBusinessSettingsRepository';
import { businesses } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzleBusinessSettingsRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzleBusinessSettingsRepository;
  let testBusinessId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleBusinessSettingsRepository(dbClient);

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
  });

  it('should return settings for the seeded business', async () => {
    const settings = await repo.findByBusinessId(testBusinessId);
    expect(settings).not.toBeNull();
    expect(settings!.businessId).toBe(testBusinessId);
    expect(settings!.defaultReminderHours).toBe(24);
  });
});
