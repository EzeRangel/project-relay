import { logEvent } from '../log';
import { normalizeName } from '../agent/format';
import { weekRange } from '../agent/dates';
import type { Charge, IChargeRepository } from '../../repositories/interfaces/IChargeRepository';
import type {
  ChargeDraft,
  IChargeDraftRepository,
} from '../../repositories/interfaces/IChargeDraftRepository';
import type {
  Commitment,
  ICommitmentRepository,
} from '../../repositories/interfaces/ICommitmentRepository';

export interface DeclareCommitmentInput {
  businessId: number;
  clientName: string;
  /** Ten digits, already normalized. */
  clientPhone: string;
  service: string;
  /** Wall time in the business timezone (ADR 0001). */
  scheduledAt: Date;
  totalCents: number;
  depositCents: number;
}

export type ClientLookup =
  | { kind: 'found'; commitment: Commitment }
  | { kind: 'none' }
  | { kind: 'ambiguous'; names: string[] };

export interface WeeklySummary {
  range: { start: Date; end: Date };
  collectedCents: number;
  pendingCents: number;
  /** Commitments whose deposit was paid: a no-show would have cost the client. */
  avoidedNoShows: number;
  debtors: Array<{ clientName: string; owedCents: number; scheduledAt: Date }>;
}

export interface CommitmentsServiceDeps {
  commitmentRepository: ICommitmentRepository;
  chargeDraftRepository: IChargeDraftRepository;
  chargeRepository: IChargeRepository;
}

/** Commitments still in play: not cancelled and not fully paid. */
const OPEN_STATUSES: readonly Commitment['status'][] = [
  'draft',
  'awaiting_deposit',
  'confirmed',
  'completed',
];

/**
 * Commitments: declare, find by client name, cancel, summarize.
 *
 * Amounts here are what the owner declared; charging them is the job of
 * `ChargesService`, behind the owner's "SÍ".
 */
export class CommitmentsService {
  private readonly commitments: ICommitmentRepository;
  private readonly drafts: IChargeDraftRepository;
  private readonly charges: IChargeRepository;

  constructor(deps: CommitmentsServiceDeps) {
    this.commitments = deps.commitmentRepository;
    this.drafts = deps.chargeDraftRepository;
    this.charges = deps.chargeRepository;
  }

  /**
   * Records a commitment. With no deposit it is `confirmed` at once (there is
   * nothing to wait for); otherwise it stays `draft` until the deposit is
   * charged.
   */
  async declare(input: DeclareCommitmentInput): Promise<Commitment> {
    if (!Number.isInteger(input.totalCents) || input.totalCents <= 0) {
      throw new RangeError('The total must be a positive amount');
    }

    if (
      !Number.isInteger(input.depositCents) ||
      input.depositCents < 0 ||
      input.depositCents > input.totalCents
    ) {
      throw new RangeError('The deposit must be between zero and the total');
    }

    const commitment = await this.commitments.create({
      businessId: input.businessId,
      clientName: input.clientName.trim(),
      clientPhone: input.clientPhone,
      service: input.service.trim(),
      scheduledAt: input.scheduledAt,
      totalAmountCents: input.totalCents,
      depositAmountCents: input.depositCents,
      status: input.depositCents === 0 ? 'confirmed' : 'draft',
    });

    logEvent('commitments.declared', {
      commitmentId: commitment.id,
      totalCents: input.totalCents,
      depositCents: input.depositCents,
    });

    return commitment;
  }

  /**
   * Finds the open commitment for a client by name, ignoring case and
   * accents. "Ana" finds "Ana Gómez"; two different clients called Ana are
   * reported as ambiguous instead of guessed.
   */
  async findOpenByClientName(businessId: number, query: string): Promise<ClientLookup> {
    const wanted = normalizeName(query);

    if (!wanted) {
      return { kind: 'none' };
    }

    const matches = (await this.openCommitments(businessId)).filter((commitment) => {
      const name = normalizeName(commitment.clientName);
      return name === wanted || name.startsWith(`${wanted} `) || name.includes(` ${wanted}`);
    });

    if (matches.length === 0) {
      return { kind: 'none' };
    }

    const names = [...new Set(matches.map((commitment) => commitment.clientName))];

    if (names.length > 1) {
      return { kind: 'ambiguous', names };
    }

    const latest = matches.reduce((a, b) => (b.id > a.id ? b : a));
    return { kind: 'found', commitment: latest };
  }

  /** The newest draft waiting for the owner's "SÍ", across the business. */
  async findPendingDraft(
    businessId: number
  ): Promise<{ draft: ChargeDraft; commitment: Commitment } | null> {
    let newest: { draft: ChargeDraft; commitment: Commitment } | null = null;

    for (const commitment of await this.openCommitments(businessId)) {
      const draft = await this.drafts.findPendingByCommitment(commitment.id);

      if (draft && (!newest || draft.id > newest.draft.id)) {
        newest = { draft, commitment };
      }
    }

    return newest;
  }

  async findById(commitmentId: number): Promise<Commitment | null> {
    return this.commitments.findById(commitmentId);
  }

  async latestDraft(commitmentId: number): Promise<ChargeDraft | null> {
    return this.drafts.findLatestByCommitment(commitmentId);
  }

  async latestCharge(commitmentId: number): Promise<Charge | null> {
    return this.charges.findLatestByCommitment(commitmentId);
  }

  /**
   * Cancels a commitment. Whatever was already paid stays paid (the deposit
   * is the salon's to keep); a draft still waiting for "SÍ" is dropped.
   */
  async cancel(commitmentId: number): Promise<Commitment> {
    const pending = await this.drafts.findPendingByCommitment(commitmentId);

    if (pending) {
      await this.drafts.updateStatus(pending.id, 'rejected');
    }

    const cancelled = await this.commitments.updateStatus(commitmentId, 'cancelled');
    logEvent('commitments.cancelled', { commitmentId });
    return cancelled;
  }

  /** Collected, pending, avoided no-shows and debtors for the week of `nowWall`. */
  async weeklySummary(businessId: number, nowWall: Date): Promise<WeeklySummary> {
    const range = weekRange(nowWall);
    const inWeek = (await this.commitments.findByBusinessId(businessId)).filter(
      (commitment) =>
        commitment.scheduledAt.getTime() >= range.start.getTime() &&
        commitment.scheduledAt.getTime() < range.end.getTime()
    );

    const active = inWeek.filter((commitment) => commitment.status !== 'cancelled');
    const owed = (commitment: Commitment) =>
      Math.max(commitment.totalAmountCents - commitment.paidAmountCents, 0);

    return {
      range,
      // A cancelled commitment keeps its deposit, so it still counts as collected.
      collectedCents: inWeek.reduce((sum, commitment) => sum + commitment.paidAmountCents, 0),
      pendingCents: active.reduce((sum, commitment) => sum + owed(commitment), 0),
      avoidedNoShows: active.filter(
        (commitment) =>
          commitment.depositAmountCents > 0 &&
          commitment.paidAmountCents >= commitment.depositAmountCents
      ).length,
      debtors: active
        .filter((commitment) => owed(commitment) > 0)
        .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime())
        .map((commitment) => ({
          clientName: commitment.clientName,
          owedCents: owed(commitment),
          scheduledAt: commitment.scheduledAt,
        })),
    };
  }

  private async openCommitments(businessId: number): Promise<Commitment[]> {
    return (await this.commitments.findByBusinessId(businessId)).filter((commitment) =>
      OPEN_STATUSES.includes(commitment.status)
    );
  }
}
