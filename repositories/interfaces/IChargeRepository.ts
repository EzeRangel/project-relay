import { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { charges } from '../../db/schema';

export type Charge = InferSelectModel<typeof charges>;
export type NewCharge = InferInsertModel<typeof charges>;
export type ChargeStatus = Charge['status'];
export type ChargeMethod = Charge['method'];

export interface IChargeRepository {
  create(data: NewCharge): Promise<Charge>;
  findById(id: number): Promise<Charge | null>;
  /** Correlation key for push webhooks. */
  findByPeyTransactionId(peyTransactionId: string): Promise<Charge | null>;
  /** Correlation key for QR and link webhooks. */
  findByPeyChargeId(peyChargeId: string): Promise<Charge | null>;
  findPending(): Promise<Charge[]>;
  findLatestByCommitment(commitmentId: number): Promise<Charge | null>;
  /** The single reusable QR the public demo exposes. */
  findDemoQr(): Promise<Charge | null>;
  updateStatus(id: number, status: ChargeStatus): Promise<Charge>;
}
