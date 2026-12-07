import { formatWhen } from '../agent/dates';
import { formatPesos } from '../agent/format';
import { logEvent } from '../log';
import type { PeyClient, PeyTransaction } from '../pey/client';
import type { PeyPaymentEvent } from '../pey/webhook';
import type { Charge, IChargeRepository } from '../../repositories/interfaces/IChargeRepository';
import type {
  Commitment,
  CommitmentStatus,
} from '../../repositories/interfaces/ICommitmentRepository';
import type { Payment } from '../../repositories/interfaces/IPaymentRepository';
import type {
  PaymentsRepositories,
  PaymentsTransaction,
} from '../../repositories/interfaces/IPaymentsTransaction';

export type PaymentSource = 'webhook' | 'polling';

export type PaymentRecordResult =
  | {
      status: 'recorded';
      payment: Payment;
      charge: Charge;
      commitment: Commitment | null;
      /** Present when the owner should be told about a commitment payment. */
      ownerMessage: string | null;
    }
  | { status: 'duplicate'; reason: 'webhook' | 'payment' }
  | { status: 'unknown_charge'; correlation: string };

export interface RefreshPaymentsResult {
  checked: number;
  recorded: number;
  expired: number;
}

export interface PaymentsServiceDeps {
  pey: PeyClient;
  /** Used outside transactions, to find the charges polling should check. */
  chargeRepository: IChargeRepository;
  transaction: PaymentsTransaction;
  /** Sends a WhatsApp text to the owner. Failures are logged, never fatal. */
  notifyOwner?: (text: string) => Promise<void>;
  now?: () => Date;
}

/**
 * Payments: the only code that turns a settled CoDi transfer into state.
 *
 * A webhook and polling may both report the same transfer. The webhook id and
 * Pey's `transactionId` are the two idempotency keys: the second delivery
 * records nothing and, crucially, never advances the commitment twice.
 */
export class PaymentsService {
  private readonly pey: PeyClient;
  private readonly charges: IChargeRepository;
  private readonly transaction: PaymentsTransaction;
  private readonly notifyOwner?: (text: string) => Promise<void>;
  private readonly now: () => Date;

  constructor(deps: PaymentsServiceDeps) {
    this.pey = deps.pey;
    this.charges = deps.chargeRepository;
    this.transaction = deps.transaction;
    this.notifyOwner = deps.notifyOwner;
    this.now = deps.now ?? (() => new Date());
  }

  /**
   * Processes one Pey delivery exactly once. The webhook row, payment, charge
   * and commitment writes all happen in one transaction: if anything fails,
   * Pey's retry starts from a clean slate.
   */
  async handleWebhook(webhookId: string, event: PeyPaymentEvent): Promise<PaymentRecordResult> {
    const result = await this.transaction(async (repos) => {
      const firstDelivery = await repos.webhookEvents.createIfAbsent({
        webhookId,
        source: 'pey',
        type: event.type,
        payload: event.payload,
      });

      if (!firstDelivery) {
        logEvent('payments.webhook.duplicate', { webhookId });
        return { status: 'duplicate', reason: 'webhook' } as const;
      }

      return this.record(event, 'webhook', repos);
    });

    return this.notify(result);
  }

  /** Records a transfer discovered by polling. Idempotent by `transactionId`. */
  async recordPayment(
    event: PeyPaymentEvent,
    source: PaymentSource
  ): Promise<PaymentRecordResult> {
    const result = await this.transaction((repos) => this.record(event, source, repos));
    return this.notify(result);
  }

  /**
   * Polls every pending push charge.
   *
   * A paid transaction becomes a payment even if its webhook was lost; a
   * pending one whose expiry passed becomes `expired`. QR and link charges
   * have no transaction to poll.
   */
  async refreshPendingPayments(now: Date = this.now()): Promise<RefreshPaymentsResult> {
    const pending = await this.charges.findPending();
    let checked = 0;
    let recorded = 0;
    let expired = 0;

    for (const charge of pending) {
      if (charge.method !== 'codi_pn' || !charge.peyTransactionId) {
        continue;
      }

      checked += 1;

      let transaction: PeyTransaction;

      try {
        transaction = await this.pey.getTransaction(charge.peyTransactionId);
      } catch (error) {
        logEvent('payments.poll.failed', {
          chargeId: charge.id,
          error: errorMessage(error),
        });
        continue;
      }

      if (transaction.status === 'PAID') {
        const datePaid = transaction.datePaid ?? now;
        const result = await this.recordPayment(
          {
            type: 'codi.pn.payment_received',
            transactionId: transaction.id,
            amountCents: transaction.amountCents,
            datePaid,
            concept: charge.concept,
            payload: {
              type: 'codi.pn.payment_received',
              transactionId: transaction.id,
              amountCents: transaction.amountCents,
              datePaid: datePaid.toISOString(),
              concept: charge.concept,
            },
          },
          'polling'
        );

        if (result.status === 'recorded') {
          recorded += 1;
        }
      } else if (charge.expiresAt && charge.expiresAt.getTime() <= now.getTime()) {
        await this.charges.updateStatus(charge.id, 'expired');
        expired += 1;
        logEvent('payments.charge.expired', { chargeId: charge.id });
      }
    }

    return { checked, recorded, expired };
  }

  private async record(
    event: PeyPaymentEvent,
    source: PaymentSource,
    repos: PaymentsRepositories
  ): Promise<PaymentRecordResult> {
    const charge = await this.findCharge(event, repos);

    if (!charge) {
      logEvent('payments.unknown_charge', {
        type: event.type,
        transactionId: event.transactionId,
        ...(event.codiQrId ? { codiQrId: event.codiQrId } : {}),
      });
      return { status: 'unknown_charge', correlation: event.codiQrId ?? event.transactionId };
    }

    const { payment, created } = await repos.payments.createIfAbsent({
      chargeId: charge.id,
      transactionId: event.transactionId,
      amountCents: event.amountCents,
      datePaid: event.datePaid,
      source,
    });

    if (!created) {
      logEvent('payments.duplicate', {
        chargeId: charge.id,
        transactionId: event.transactionId,
        source,
      });
      return { status: 'duplicate', reason: 'payment' };
    }

    const wasAlreadyPaid = charge.status === 'paid';
    const updatedCharge =
      charge.method === 'codi_qr'
        ? charge
        : await repos.charges.updateStatus(charge.id, 'paid');

    if (!charge.commitmentId) {
      logEvent('payments.recorded', {
        chargeId: charge.id,
        transactionId: event.transactionId,
        source,
        commitmentId: null,
      });
      return {
        status: 'recorded',
        payment,
        charge: updatedCharge,
        commitment: null,
        ownerMessage: null,
      };
    }

    const commitment = await repos.commitments.findByIdForUpdate(charge.commitmentId);

    if (!commitment) {
      logEvent('payments.commitment.missing', {
        chargeId: charge.id,
        commitmentId: charge.commitmentId,
      });
      return {
        status: 'recorded',
        payment,
        charge: updatedCharge,
        commitment: null,
        ownerMessage: null,
      };
    }

    // A one-shot charge only advances the balance on its first payment. A QR
    // stays payable: every transfer against it is real money and counts.
    const shouldAdvance = charge.method === 'codi_qr' || !wasAlreadyPaid;

    if (!shouldAdvance) {
      logEvent('payments.recorded', {
        chargeId: charge.id,
        transactionId: event.transactionId,
        source,
        commitmentId: commitment.id,
        advanced: false,
      });
      return {
        status: 'recorded',
        payment,
        charge: updatedCharge,
        commitment,
        ownerMessage: null,
      };
    }

    // The payment row stores what arrived (one cent in demo mode); the
    // commitment advances by what the client actually owed.
    const paidAmountCents = commitment.paidAmountCents + charge.amountCents;
    const withBalance = await repos.commitments.updatePaidAmount(commitment.id, paidAmountCents);
    const status = statusAfterPayment(commitment, paidAmountCents);
    const updatedCommitment =
      status === commitment.status
        ? withBalance
        : await repos.commitments.updateStatus(commitment.id, status);

    logEvent('payments.recorded', {
      chargeId: charge.id,
      transactionId: event.transactionId,
      source,
      commitmentId: commitment.id,
      paidAmountCents,
      status,
    });

    return {
      status: 'recorded',
      payment,
      charge: updatedCharge,
      commitment: updatedCommitment,
      ownerMessage: ownerPaymentMessage(commitment, charge, status),
    };
  }

  private async findCharge(
    event: PeyPaymentEvent,
    repos: PaymentsRepositories
  ): Promise<Charge | null> {
    if (event.type === 'codi.qr.payment_received') {
      if (!event.codiQrId) {
        return null;
      }

      const charge = await repos.charges.findByPeyChargeId(event.codiQrId);
      return charge?.method === 'codi_qr' ? charge : null;
    }

    const charge = await repos.charges.findByPeyTransactionId(event.transactionId);
    return charge?.method === 'codi_pn' ? charge : null;
  }

  private async notify(result: PaymentRecordResult): Promise<PaymentRecordResult> {
    if (result.status !== 'recorded' || !result.ownerMessage || !this.notifyOwner) {
      return result;
    }

    try {
      await this.notifyOwner(result.ownerMessage);
    } catch (error) {
      logEvent('payments.notify.failed', {
        chargeId: result.charge.id,
        error: errorMessage(error),
      });
    }

    return result;
  }
}

/** `awaiting_deposit → confirmed` and `completed → settled`, never before. */
function statusAfterPayment(commitment: Commitment, paidAmountCents: number): CommitmentStatus {
  if (commitment.status === 'awaiting_deposit' && paidAmountCents >= commitment.depositAmountCents) {
    return 'confirmed';
  }

  if (commitment.status === 'completed' && paidAmountCents >= commitment.totalAmountCents) {
    return 'settled';
  }

  return commitment.status;
}

/** "✅ Ana pagó $150. Lugar apartado para jue 10 dic, 5:00 pm. Folio …". */
function ownerPaymentMessage(
  commitment: Commitment,
  charge: Charge,
  status: CommitmentStatus
): string {
  const amount = formatPesos(charge.amountCents);
  const when = formatWhen(commitment.scheduledAt);
  const folio = charge.peyChargeId ?? charge.peyTransactionId;
  const tail =
    status === 'settled'
      ? `Saldo liquidado de ${when}.`
      : `Lugar apartado para ${when}.`;

  return `✅ ${commitment.clientName} pagó ${amount}. ${tail}${folio ? ` Folio ${folio}.` : ''}`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
