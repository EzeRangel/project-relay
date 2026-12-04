import type { IChargeDraftRepository } from './IChargeDraftRepository';
import type { IChargeRepository } from './IChargeRepository';
import type { ICommitmentRepository } from './ICommitmentRepository';

/** Repositories bound to one database transaction. */
export interface ChargesRepositories {
  commitments: ICommitmentRepository;
  drafts: IChargeDraftRepository;
  charges: IChargeRepository;
}

/**
 * Runs `work` in a single transaction: everything it writes commits together,
 * and a thrown error rolls all of it back.
 */
export type ChargesTransaction = <T>(work: (repos: ChargesRepositories) => Promise<T>) => Promise<T>;
