import { logEvent } from '../log';
import { normalizeName } from '../agent/format';
import { weekRange } from '../agent/dates';
import { isConfirmation, type OwnerMessage } from '../charges/service';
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

/** What the owner's next "SÍ" or "No" refers to. */
export type PendingAction =
  | { kind: 'charge'; draft: ChargeDraft; commitment: Commitment }
  | { kind: 'appointment'; commitment: Commitment };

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

/** An appointment with no deposit that the owner has not confirmed yet. */
export function isUnconfirmedAppointment(
  commitment: Pick<Commitment, 'status' | 'depositAmountCents'>
): boolean {
  return commitment.status === 'draft' && commitment.depositAmountCents === 0;
}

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
   * Records a commitment as `draft`. With a deposit it stays there until the
   * deposit is charged; without one, until the owner says "SÍ"
   * (`confirmAppointment`).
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
      status: 'draft',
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

  /**
   * The newest thing waiting for the owner: a charge draft or an appointment
   * with no deposit. Appointments already in the past are left out, so a late
   * "SÍ" cannot tell a client about a date that went by. If both were created
   * at the same instant the appointment wins, because it moves no money.
   */
  async findPendingAction(businessId: number, nowWall: Date): Promise<PendingAction | null> {
    const charge = await this.findPendingDraft(businessId);
    const appointment = (await this.openCommitments(businessId))
      .filter(
        (commitment) =>
          isUnconfirmedAppointment(commitment) &&
          commitment.scheduledAt.getTime() > nowWall.getTime()
      )
      .reduce<Commitment | null>((a, b) => (a && a.id > b.id ? a : b), null);

    if (
      appointment &&
      (!charge || appointment.createdAt.getTime() >= charge.draft.createdAt.getTime())
    ) {
      return { kind: 'appointment', commitment: appointment };
    }

    return charge ? { kind: 'charge', ...charge } : null;
  }

  /**
   * Confirms an appointment with no deposit. Like a charge draft, it needs a
   * message that says yes and arrived after the appointment was recorded.
   * Returns null when refused.
   */
  async confirmAppointment(
    commitmentId: number,
    message: OwnerMessage
  ): Promise<Commitment | null> {
    const commitment = await this.commitments.findById(commitmentId);

    const refusal =
      !commitment || !isUnconfirmedAppointment(commitment)
        ? 'NOT_PENDING'
        : !isConfirmation(message.text)
          ? 'NOT_A_CONFIRMATION'
          : message.receivedAt.getTime() <= commitment.createdAt.getTime()
            ? 'CONFIRMATION_BEFORE_APPOINTMENT'
            : null;

    const confirmed = refusal
      ? null
      : await this.commitments.transitionStatus(commitmentId, 'draft', 'confirmed');

    if (!confirmed) {
      logEvent('commitments.confirmation_refused', { commitmentId, code: refusal ?? 'NOT_PENDING' });
      return null;
    }

    logEvent('commitments.confirmed', { commitmentId });
    return confirmed;
  }

  /**
   * The owner turned down an appointment with no deposit: it is cancelled.
   * Returns null when it was no longer waiting.
   */
  async rejectAppointment(commitmentId: number): Promise<Commitment | null> {
    const commitment = await this.commitments.findById(commitmentId);

    if (!commitment || !isUnconfirmedAppointment(commitment)) {
      return null;
    }

    const cancelled = await this.commitments.transitionStatus(commitmentId, 'draft', 'cancelled');

    if (cancelled) {
      logEvent('commitments.confirmation_rejected', { commitmentId });
    }

    return cancelled;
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
