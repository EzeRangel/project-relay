import type { ChargesTransaction } from '../interfaces/IChargesTransaction';
import { DrizzleChargeDraftRepository } from './DrizzleChargeDraftRepository';
import { DrizzleChargeRepository } from './DrizzleChargeRepository';
import { DrizzleCommitmentRepository } from './DrizzleCommitmentRepository';

/**
 * A `ChargesTransaction` backed by a Drizzle transaction.
 *
 * Requires a driver with interactive transactions (the `neon-serverless`
 * Pool, not `neon-http`), because `executeCharge` holds a row lock while it
 * waits for Pey.
 */
export function drizzleChargesTransaction(dbClient: any): ChargesTransaction {
  return (work) =>
    dbClient.transaction((tx: any) =>
      work({
        commitments: new DrizzleCommitmentRepository(tx),
        drafts: new DrizzleChargeDraftRepository(tx),
        charges: new DrizzleChargeRepository(tx),
      })
    );
}
