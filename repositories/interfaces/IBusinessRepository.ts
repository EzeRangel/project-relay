import { InferSelectModel } from 'drizzle-orm';
import { businesses } from '../../db/schema';

/**
 * The business the public demo runs as. Inactive on purpose: the WhatsApp
 * agent only picks active businesses, so the demo never sees the owner's
 * real clients and the owner never sees the demo's.
 */
export const DEMO_BUSINESS_NAME = 'Relay · Demo pública';

export type Business = InferSelectModel<typeof businesses>;

export interface IBusinessRepository {
  findById(id: number): Promise<Business | null>;
  /** The business the WhatsApp agent runs as, oldest active first. */
  findFirstActive(): Promise<Business | null>;
  /** The inactive demo business, created on first use. */
  findOrCreateDemo(timezone: string): Promise<Business>;
}
