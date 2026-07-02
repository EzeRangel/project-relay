import { InferSelectModel } from 'drizzle-orm';
import { businesses } from '../../db/schema';

export type Business = InferSelectModel<typeof businesses>;

export interface IBusinessRepository {
  findById(id: number): Promise<Business | null>;
}
