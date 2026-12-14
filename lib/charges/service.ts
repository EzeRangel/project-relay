import { sameMxMobile } from '../phone';
import { logEvent } from '../log';
import { CONCEPT_MAX_LENGTH, MIN_EXPIRATION_SECONDS, type PeyClient } from '../pey/client';
import type { Charge } from '../../repositories/interfaces/IChargeRepository';
import type {
  ChargeDraft,
  IChargeDraftRepository,
} from '../../repositories/interfaces/IChargeDraftRepository';
import type {
  Commitment,
  CommitmentStatus,
  ICommitmentRepository,
} from '../../repositories/interfaces/ICommitmentRepository';
import type { ChargesTransaction } from '../../repositories/interfaces/IChargesTransaction';

export type ChargeKind = ChargeDraft['kind'];

export type ChargeErrorCode =
  | 'COMMITMENT_NOT_FOUND'
  | 'COMMITMENT_NOT_CHARGEABLE'
  | 'NOTHING_TO_CHARGE'
  | 'DRAFT_NOT_FOUND'
  | 'DRAFT_NOT_PENDING'
  | 'DRAFT_NOT_CONFIRMED'
  | 'NOT_OWNER'
  | 'NOT_A_CONFIRMATION'
  | 'CONFIRMATION_BEFORE_DRAFT'
  | 'READ_ONLY';

/** A refused charge operation. `code` is stable; the message is for logs. */
export class ChargeError extends Error {
  readonly code: ChargeErrorCode;

  constructor(code: ChargeErrorCode, message: string) {
    super(message);
    this.name = 'ChargeError';
    this.code = code;
  }
}

/** An inbound WhatsApp message, as persisted. */
export interface OwnerMessage {
  /** WhatsApp message id (`wamid…`). */
  id: string;
  /** Sender phone, in any format WhatsApp delivers it. */
  from: string;
  text: string;
  /** When the message was received; compared against the draft's creation. */
  receivedAt: Date;
}

/**
 * The owner's explicit approval. Anchored at the start so "cobra 5000, sí"
 * does not count, and closed with a Unicode-aware boundary so "sí" matches
 * (a plain `\b` does not see `í` as a letter) while "sin" and "vamos" do not.
 */
const CONFIRMATION = /^\s*(s[ií]+|dale|va|confirmo)(?![\p{L}\p{N}])/iu;

/** True when the text is an owner confirmation such as "SÍ" or "dale". */
export function isConfirmation(text: string): boolean {
  return CONFIRMATION.test(text);
}

/** Statuses from which each kind of charge may be drafted. */
const CHARGEABLE_FROM: Record<ChargeKind, readonly CommitmentStatus[]> = {
  // `awaiting_deposit` allows a new push after the first one expired.
  deposit: ['draft', 'awaiting_deposit'],
  // `completed` allows a new push after the balance push expired.
  balance: ['confirmed', 'completed'],
};

/** Where the commitment goes once a charge of each kind is sent. */
const AFTER_EXECUTION: Record<ChargeKind, { from: CommitmentStatus; to: CommitmentStatus }> = {
  deposit: { from: 'draft', to: 'awaiting_deposit' },
  balance: { from: 'confirmed', to: 'completed' },
};

const CONCEPT_PREFIX: Record<ChargeKind, string> = {
  deposit: 'Anticipo',
  balance: 'Saldo',
};

export interface ChargesServiceDeps {
  /** `DEMO_OWNER_PHONE`: the only sender who can confirm a charge. */
  ownerPhone: string;
  pey: PeyClient;
  commitmentRepository: ICommitmentRepository;
  chargeDraftRepository: IChargeDraftRepository;
  transaction: ChargesTransaction;
  /** Seconds the payer has to approve the push. Pey's minimum is 360. */
  expirationSeconds?: number;
  /**
   * `DEMO_AMOUNT_OVERRIDE_CENTS`: what Pey is asked to charge, whatever the
   * business amount. Null or absent charges the real amount.
   */
  demoAmountOverrideCents?: number | null;
  /** `NEXT_PUBLIC_APP_URL`: where a payment link returns the payer. */
  appUrl?: string;
  now?: () => Date;
}

export interface PaymentLinkCharge {
  charge: Charge;
  kind: ChargeKind;
  url: string;
}

/**
 * What the agent needs from charges. The jury console plugs in a read-only
 * implementation, so it can never confirm, send or link a charge.
 */
export type ChargesPort = Pick<
  ChargesService,
  'draftCharge' | 'confirmDraft' | 'executeCharge' | 'rejectDraft' | 'createPaymentLink'
>;

/**
 * Charges: the only code that asks Pey for money.
 *
 * The path is always draft → owner confirmation → execution:
 *
 * - `draftCharge` computes the amount from the database. No caller, and in
 *   particular no LLM, supplies an amount or a phone.
 * - `confirmDraft` is the only way a draft becomes `confirmed`, and it needs
 *   an owner message that says yes and arrived after the draft.
 * - `executeCharge` is the only caller of `createPushCharge`, and it locks the
 *   draft so the same confirmation can never send two pushes.
 */
export class ChargesService {
  private readonly ownerPhone: string;
  private readonly pey: PeyClient;
  private readonly commitments: ICommitmentRepository;
  private readonly drafts: IChargeDraftRepository;
  private readonly transaction: ChargesTransaction;
  private readonly expirationSeconds: number;
  private readonly demoAmountOverrideCents: number | null;
  private readonly appUrl: string;
  private readonly now: () => Date;

  constructor(deps: ChargesServiceDeps) {
    this.ownerPhone = deps.ownerPhone;
    this.pey = deps.pey;
    this.commitments = deps.commitmentRepository;
    this.drafts = deps.chargeDraftRepository;
    this.transaction = deps.transaction;
    this.expirationSeconds = deps.expirationSeconds ?? MIN_EXPIRATION_SECONDS;
    this.demoAmountOverrideCents =
      deps.demoAmountOverrideCents && deps.demoAmountOverrideCents > 0
        ? deps.demoAmountOverrideCents
        : null;
    this.appUrl = (deps.appUrl ?? '').replace(/\/+$/, '');
    this.now = deps.now ?? (() => new Date());
  }

  /**
   * Drafts the deposit or the balance of a commitment, pending the owner's
   * confirmation. Any earlier unconfirmed draft for the same commitment is
   * rejected, so at most one draft is ever waiting for a "SÍ".
   */
  async draftCharge(input: { commitmentId: number; kind: ChargeKind }): Promise<ChargeDraft> {
    const commitment = await this.commitments.findById(input.commitmentId);

    if (!commitment) {
      throw new ChargeError('COMMITMENT_NOT_FOUND', `Commitment ${input.commitmentId} not found`);
    }

    if (!CHARGEABLE_FROM[input.kind].includes(commitment.status)) {
      throw new ChargeError(
        'COMMITMENT_NOT_CHARGEABLE',
        `Cannot draft a ${input.kind} for a commitment in status ${commitment.status}`
      );
    }

    const amountCents = amountDue(commitment, input.kind);

    if (amountCents <= 0) {
      throw new ChargeError('NOTHING_TO_CHARGE', `Nothing to charge as ${input.kind}`);
    }

    const previous = await this.drafts.findPendingByCommitment(commitment.id);

    if (previous) {
      await this.drafts.updateStatus(previous.id, 'rejected');
    }

    const draft = await this.drafts.create({
      commitmentId: commitment.id,
      kind: input.kind,
      amountCents,
      concept: conceptFor(input.kind, commitment.service),
    });

    logEvent('charges.draft.created', {
      draftId: draft.id,
      commitmentId: commitment.id,
      kind: draft.kind,
      amountCents,
      ...(previous ? { supersededDraftId: previous.id } : {}),
    });

    return draft;
  }

  /**
   * Confirms a draft. The message must come from the owner, say yes, and
   * have arrived after the draft was created, so a "SÍ" given to an earlier
   * question cannot approve a new charge.
   */
  async confirmDraft(draftId: number, message: OwnerMessage): Promise<ChargeDraft> {
    const draft = await this.drafts.findById(draftId);

    if (!draft) {
      throw new ChargeError('DRAFT_NOT_FOUND', `Draft ${draftId} not found`);
    }

    const refusal = this.confirmationRefusal(draft, message);

    if (refusal) {
      logEvent('charges.draft.confirmation_refused', { draftId, code: refusal.code });
      throw refusal;
    }

    const confirmed = await this.drafts.updateStatus(draft.id, 'confirmed', message.id);
    logEvent('charges.draft.confirmed', { draftId: draft.id });
    return confirmed;
  }

  /**
   * Sends the CoDi push for a confirmed draft and records the charge.
   *
   * The draft is locked for the whole call, Pey included: a concurrent call
   * waits, then finds the draft `executed` and is refused. If Pey fails,
   * nothing is written and the draft stays `confirmed`, so it can be retried.
   */
  async executeCharge(draftId: number): Promise<Charge> {
    return this.transaction(async (repos) => {
      const draft = await repos.drafts.findByIdForUpdate(draftId);

      if (!draft) {
        throw new ChargeError('DRAFT_NOT_FOUND', `Draft ${draftId} not found`);
      }

      if (draft.status !== 'confirmed') {
        throw new ChargeError(
          'DRAFT_NOT_CONFIRMED',
          `Draft ${draftId} is ${draft.status}, not confirmed`
        );
      }

      const commitment = await repos.commitments.findById(draft.commitmentId);

      if (!commitment) {
        throw new ChargeError('COMMITMENT_NOT_FOUND', `Commitment ${draft.commitmentId} not found`);
      }

      const chargedAmountCents = this.demoAmountOverrideCents ?? draft.amountCents;

      const push = await this.pey.createPushCharge({
        amountCents: chargedAmountCents,
        phoneNumber: commitment.clientPhone,
        concept: draft.concept,
        expirationSeconds: this.expirationSeconds,
      });

      const charge = await repos.charges.create({
        draftId: draft.id,
        commitmentId: commitment.id,
        method: 'codi_pn',
        amountCents: draft.amountCents,
        chargedAmountCents,
        concept: draft.concept,
        peyChargeId: push.codiId,
        peyTransactionId: push.transactionId,
        status: 'pending',
        expiresAt: new Date(this.now().getTime() + this.expirationSeconds * 1000),
      });

      await repos.drafts.updateStatus(draft.id, 'executed');

      const transition = AFTER_EXECUTION[draft.kind];

      if (commitment.status === transition.from) {
        await repos.commitments.updateStatus(commitment.id, transition.to);
      }

      logEvent('charges.executed', {
        draftId: draft.id,
        chargeId: charge.id,
        commitmentId: commitment.id,
        amountCents: draft.amountCents,
        chargedAmountCents,
        peyTransactionId: push.transactionId,
      });

      return charge;
    });
  }

  /**
   * Drops a draft the owner turned down. Only a draft still waiting for the
   * owner can be rejected; anything else is left as it is.
   */
  async rejectDraft(draftId: number): Promise<ChargeDraft | null> {
    const draft = await this.drafts.findById(draftId);

    if (!draft || draft.status !== 'pending_owner') {
      return null;
    }

    logEvent('charges.draft.rejected', { draftId });
    return this.drafts.updateStatus(draft.id, 'rejected');
  }

  /**
   * The fallback when a push cannot reach the payer (no CoDi, or it expired):
   * a Pey payment link for what the commitment owes, for the owner to
   * forward. No money moves until the payer opens it, so it needs no "SÍ".
   * The amount comes from the database, like every other charge.
   */
  async createPaymentLink(commitmentId: number): Promise<PaymentLinkCharge> {
    if (!this.appUrl.startsWith('https://')) {
      throw new ChargeError('COMMITMENT_NOT_CHARGEABLE', 'NEXT_PUBLIC_APP_URL must be an HTTPS URL');
    }

    return this.transaction(async (repos) => {
      const commitment = await repos.commitments.findById(commitmentId);

      if (!commitment) {
        throw new ChargeError('COMMITMENT_NOT_FOUND', `Commitment ${commitmentId} not found`);
      }

      const kind = (Object.keys(CHARGEABLE_FROM) as ChargeKind[]).find(
        (candidate) =>
          CHARGEABLE_FROM[candidate].includes(commitment.status) &&
          amountDue(commitment, candidate) > 0
      );

      if (!kind) {
        throw new ChargeError(
          'COMMITMENT_NOT_CHARGEABLE',
          `Nothing to charge for a commitment in status ${commitment.status}`
        );
      }

      const amountCents = amountDue(commitment, kind);
      const chargedAmountCents = this.demoAmountOverrideCents ?? amountCents;
      const returnUrl = `${this.appUrl}/demo`;

      const link = await this.pey.createPaymentLink({
        amountCents: chargedAmountCents,
        successUrl: returnUrl,
        backUrl: returnUrl,
      });

      const charge = await repos.charges.create({
        commitmentId: commitment.id,
        method: 'link',
        amountCents,
        chargedAmountCents,
        concept: conceptFor(kind, commitment.service),
        peyChargeId: link.id,
        status: 'pending',
      });

      const transition = AFTER_EXECUTION[kind];

      if (commitment.status === transition.from) {
        await repos.commitments.updateStatus(commitment.id, transition.to);
      }

      logEvent('charges.link.created', {
        chargeId: charge.id,
        commitmentId: commitment.id,
        kind,
        amountCents,
        chargedAmountCents,
      });

      return { charge, kind, url: link.url };
    });
  }

  private confirmationRefusal(draft: ChargeDraft, message: OwnerMessage): ChargeError | null {
    if (!sameMxMobile(message.from, this.ownerPhone)) {
      return new ChargeError('NOT_OWNER', 'Only the owner can confirm a charge');
    }

    if (draft.status !== 'pending_owner') {
      return new ChargeError('DRAFT_NOT_PENDING', `Draft ${draft.id} is ${draft.status}`);
    }

    if (!isConfirmation(message.text)) {
      return new ChargeError('NOT_A_CONFIRMATION', 'The message is not a confirmation');
    }

    if (message.receivedAt.getTime() <= draft.createdAt.getTime()) {
      return new ChargeError(
        'CONFIRMATION_BEFORE_DRAFT',
        'The confirmation arrived before the draft existed'
      );
    }

    return null;
  }
}

/** What the client owes for this kind of charge, in cents. */
function amountDue(commitment: Commitment, kind: ChargeKind): number {
  if (kind === 'deposit') {
    return commitment.depositAmountCents - commitment.paidAmountCents;
  }

  return commitment.totalAmountCents - commitment.paidAmountCents;
}

/** "Anticipo Acrílicas", cut to the 40 characters CoDi shows the payer. */
function conceptFor(kind: ChargeKind, service: string): string {
  return Array.from(`${CONCEPT_PREFIX[kind]} ${service.trim()}`)
    .slice(0, CONCEPT_MAX_LENGTH)
    .join('')
    .trim();
}
