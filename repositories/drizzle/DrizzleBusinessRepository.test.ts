import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { neonTesting } from '../../test-setup';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { eq } from 'drizzle-orm';
import { businesses } from '../../db/schema';
import { DEMO_BUSINESS_NAME } from '../interfaces/IBusinessRepository';
import { DrizzleBusinessRepository } from './DrizzleBusinessRepository';

neonTesting();

describe('DrizzleBusinessRepository Integration Tests', () => {
  let dbClient: ReturnType<typeof drizzle>;
  let repo: DrizzleBusinessRepository;

  beforeAll(() => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL! });
    dbClient = drizzle({ client: pool });
    repo = new DrizzleBusinessRepository(dbClient);
  });

  beforeEach(async () => {
    await dbClient.delete(businesses).where(eq(businesses.name, DEMO_BUSINESS_NAME));
  });

  describe('findOrCreateDemo', () => {
    it('creates the demo business inactive, with the given timezone', async () => {
      const demo = await repo.findOrCreateDemo('America/Mexico_City');

      expect(demo).toMatchObject({
        name: DEMO_BUSINESS_NAME,
        isActive: false,
        timezone: 'America/Mexico_City',
      });
    });

    it('returns the same business on later calls', async () => {
      const first = await repo.findOrCreateDemo('America/Mazatlan');
      const second = await repo.findOrCreateDemo('America/Mazatlan');

      expect(second.id).toBe(first.id);
    });

    it('is never the business the WhatsApp agent picks', async () => {
      const demo = await repo.findOrCreateDemo('America/Mazatlan');
      const active = await repo.findFirstActive();

      expect(active?.id).not.toBe(demo.id);
    });

    it('ignores an active business that happens to share the demo name', async () => {
      const [lookalike] = await dbClient
        .insert(businesses)
        .values({ name: DEMO_BUSINESS_NAME, isActive: true })
        .returning();

      const demo = await repo.findOrCreateDemo('America/Mazatlan');

      expect(demo.id).not.toBe(lookalike.id);
      expect(demo.isActive).toBe(false);
    });
  });
});
