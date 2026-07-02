import { InferSelectModel } from 'drizzle-orm';
import { services } from '../../db/schema';

export type Service = InferSelectModel<typeof services>;

export interface IServiceRepository {
  findActiveByBusinessId(businessId: number): Promise<Service[]>;
  findById(id: number): Promise<Service | null>;
  findByIds(ids: number[]): Promise<Service[]>;
}
