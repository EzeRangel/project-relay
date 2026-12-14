import { and, asc, eq } from 'drizzle-orm';
import { businesses } from '../../db/schema';
import {
  DEMO_BUSINESS_NAME,
  IBusinessRepository,
  Business,
} from '../interfaces/IBusinessRepository';

export class DrizzleBusinessRepository implements IBusinessRepository {
  private readonly db: any;

  constructor(dbClient: any) {
    this.db = dbClient;
  }

  async findById(id: number): Promise<Business | null> {
    const result = await this.db
      .select()
      .from(businesses)
      .where(eq(businesses.id, id))
      .limit(1);

    return result[0] || null;
  }

  async findFirstActive(): Promise<Business | null> {
    const result = await this.db
      .select()
      .from(businesses)
      .where(eq(businesses.isActive, true))
      .orderBy(asc(businesses.id))
      .limit(1);

    return result[0] || null;
  }

  async findOrCreateDemo(timezone: string): Promise<Business> {
    const existing = await this.db
      .select()
      .from(businesses)
      .where(and(eq(businesses.name, DEMO_BUSINESS_NAME), eq(businesses.isActive, false)))
      .orderBy(asc(businesses.id))
      .limit(1);

    if (existing[0]) {
      return existing[0];
    }

    // Two instances racing here may each insert a row; the oldest wins on
    // every later read, so the extra row is inert.
    await this.db
      .insert(businesses)
      .values({ name: DEMO_BUSINESS_NAME, timezone, isActive: false });

    const [created] = await this.db
      .select()
      .from(businesses)
      .where(and(eq(businesses.name, DEMO_BUSINESS_NAME), eq(businesses.isActive, false)))
      .orderBy(asc(businesses.id))
      .limit(1);

    return created;
  }
}
