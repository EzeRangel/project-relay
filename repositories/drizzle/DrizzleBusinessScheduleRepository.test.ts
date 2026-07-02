import { describe, it, expect, beforeAll } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { DrizzleBusinessScheduleRepository } from './DrizzleBusinessScheduleRepository';
import { businesses } from '../../db/schema';

const dbConfig = neonTesting();

describe('DrizzleBusinessScheduleRepository Integration Tests', () => {
  let dbClient: any;
  let repo: DrizzleBusinessScheduleRepository;
  let testBusinessId: number;

  beforeAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleBusinessScheduleRepository(dbClient);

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

  it('should return the business schedule for a configured weekday', async () => {
    // Weekday 1 (Lunes) is seeded by default in db/seed.ts
    const schedule = await repo.findByBusinessIdAndWeekday(testBusinessId, 1);
    expect(schedule).not.toBeNull();
    expect(schedule!.weekday).toBe(1);
    expect(schedule!.startTime).toBeDefined();
    expect(schedule!.endTime).toBeDefined();
  });

  it('should return null for an unconfigured weekday', async () => {
    // Weekday 3 (Miércoles) is NOT seeded by default in db/seed.ts
    const schedule = await repo.findByBusinessIdAndWeekday(testBusinessId, 3);
    expect(schedule).toBeNull();
  });
});
