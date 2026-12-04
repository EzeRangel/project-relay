import { InferSelectModel } from 'drizzle-orm';
import { businesses } from '../../db/schema';

export type Business = InferSelectModel<typeof businesses>;

export interface IBusinessRepository {
  findById(id: number): Promise<Business | null>;
  /** The single business the demo runs as, oldest active first. */
  findFirstActive(): Promise<Business | null>;
}
