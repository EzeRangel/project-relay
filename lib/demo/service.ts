import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { formatWhen, toWallTime } from '../agent/dates';
import type { CommitmentsService } from '../commitments/service';
import { logEvent } from '../log';
import type { PaymentsService } from '../payments/service';
import type { PeyClient } from '../pey/client';
import type { Charge, IChargeRepository } from '../../repositories/interfaces/IChargeRepository';
import type { Commitment } from '../../repositories/interfaces/ICommitmentRepository';
import type {
  DemoResetResult,
  IDemoRepository,
} from '../../repositories/interfaces/IDemoRepository';
import type { OwnerAgent } from '../../services/WhatsAppService';
import { CONSOLE_COMMANDS, type ConsoleCommandKey } from './commands';
import { maskPhones } from './mask';

/** The public QR always asks for one cent: Pey has no sandbox. */
export const DEMO_QR_AMOUNT_CENTS = 1;
export const DEMO_QR_CONCEPT = 'Demo Relay';

export interface DemoQr {
  chargeId: number;
  amountCents: number;
  concept: string;
  /** The CoDi payload a bank app reads. */
  qrString: string;
  /** Pey's PNG, base64, when it sent one. */
  qrImage: string | null;
}

export interface ConsoleResult {
  command: ConsoleCommandKey;
  /** The owner message the console replayed. */
  text: string;
  /** The agent's reply, with phones masked. */
  reply: string;
}

export interface DemoState {
  generatedAt: string;
  /** The owner's WhatsApp conversation, oldest first, phones masked. */
  conversation: Array<{ id: number; from: 'owner' | 'relay'; text: string; at: string }>;
  /** Newest first. No client phones: the page is public. */
  commitments: Array<{
    id: number;
    clientName: string;
    service: string;
    /** Wall time in the business timezone, `YYYY-MM-DDTHH:mm` (ADR 0001). */
    scheduledAt: string;
    when: string;
    totalCents: number;
    depositCents: number;
    paidCents: number;
    status: Commitment['status'];
  }>;
  /** Newest first. */
  charges: Array<{
    id: number;
    method: Charge['method'];
    status: Charge['status'];
    amountCents: number;
    chargedAmountCents: number;
    concept: string;
    clientName: string | null;
    createdAt: string;
  }>;
  /** Newest first. */
  payments: Array<{
    id: number;
    amountCents: number;
    datePaid: string;
    source: 'webhook' | 'polling';
    concept: string;
    clientName: string | null;
    /** Paid against the public QR rather than a client's charge. */
    demoQr: boolean;
  }>;
  /** This week, as in "¿Cómo voy esta semana?". */
  summary: { collectedCents: number; pendingCents: number; avoidedNoShows: number };
}

export type ResetOutcome =
  | ({ status: 'reset' } & DemoResetResult)
  | { status: 'forbidden' }
  /** No `DEMO_RESET_TOKEN` configured: nobody can reset. */
  | { status: 'disabled' };

/** Pey is polled at most this often, however many visitors are watching. */
export const STATE_REFRESH_INTERVAL_MS = 10_000;

const CONVERSATION_LIMIT = 30;
const COMMITMENT_LIMIT = 12;
const CHARGE_LIMIT = 10;
const PAYMENT_LIMIT = 20;

export interface DemoServiceDeps {
  businessId: number;
  /** `DEMO_OWNER_PHONE`: the console speaks as the owner. */
  ownerPhone: string;
  pey: PeyClient;
  chargeRepository: IChargeRepository;
  demoRepository: IDemoRepository;
  commitments: CommitmentsService;
  payments: Pick<PaymentsService, 'refreshPendingPayments'>;
  timeZone: string;
  /** `DEMO_RESET_TOKEN`. Without it, reset is disabled. */
  resetToken?: string;
  /** The read-only agent from `createConsoleAgent`. */
  consoleAgent: OwnerAgent;
  now?: () => Date;
}

/**
 * The public demo: the fixed QR the jury pays and the jury console.
 *
 * Nothing a visitor triggers here can move money: the console agent has
 * read-only charges, and paying the QR is the visitor's own transfer.
 */
export class DemoService {
  private readonly businessId: number;
  private readonly ownerPhone: string;
  private readonly pey: PeyClient;
  private readonly charges: IChargeRepository;
  private readonly demo: IDemoRepository;
  private readonly commitments: CommitmentsService;
  private readonly payments: Pick<PaymentsService, 'refreshPendingPayments'>;
  private readonly timeZone: string;
  private readonly resetToken: string;
  private readonly consoleAgent: OwnerAgent;
  private readonly now: () => Date;
  private qrInFlight: Promise<DemoQr> | null = null;
  private lastRefreshAt: number | null = null;

  constructor(deps: DemoServiceDeps) {
    this.businessId = deps.businessId;
    this.ownerPhone = deps.ownerPhone;
    this.pey = deps.pey;
    this.charges = deps.chargeRepository;
    this.demo = deps.demoRepository;
    this.commitments = deps.commitments;
    this.payments = deps.payments;
    this.timeZone = deps.timeZone;
    this.resetToken = deps.resetToken ?? '';
    this.consoleAgent = deps.consoleAgent;
    this.now = deps.now ?? (() => new Date());
  }

  /**
   * Everything the public page shows. Polls Pey first when a push is still
   * pending, so a payment whose webhook was lost still reaches the panel.
   */
  async getState(): Promise<DemoState> {
    const now = this.now();
    await this.refreshIfDue(now);

    const [messages, commitments, charges, payments, summary] = await Promise.all([
      this.demo.listOwnerMessages(this.businessId, this.ownerPhone, CONVERSATION_LIMIT),
      this.demo.listCommitments(this.businessId, COMMITMENT_LIMIT),
      this.demo.listRecentCharges(this.businessId, CHARGE_LIMIT),
      this.demo.listRecentPayments(this.businessId, PAYMENT_LIMIT),
      this.commitments.weeklySummary(this.businessId, toWallTime(now, this.timeZone)),
    ]);

    return {
      generatedAt: now.toISOString(),
      conversation: messages.map((message) => ({
        id: message.id,
        from: message.senderType === 'customer' ? 'owner' : 'relay',
        text: maskPhones(message.content),
        at: message.createdAt.toISOString(),
      })),
      commitments: commitments.map((commitment) => ({
        id: commitment.id,
        clientName: commitment.clientName,
        service: commitment.service,
        scheduledAt: commitment.scheduledAt.toISOString().slice(0, 16),
        when: formatWhen(commitment.scheduledAt),
        totalCents: commitment.totalAmountCents,
        depositCents: commitment.depositAmountCents,
        paidCents: commitment.paidAmountCents,
        status: commitment.status,
      })),
      charges: charges.map((charge) => ({
        id: charge.id,
        method: charge.method,
        status: charge.status,
        amountCents: charge.amountCents,
        chargedAmountCents: charge.chargedAmountCents,
        concept: charge.concept,
        clientName: charge.clientName,
        createdAt: charge.createdAt.toISOString(),
      })),
      payments: payments.map((payment) => ({
        id: payment.id,
        amountCents: payment.amountCents,
        datePaid: payment.datePaid.toISOString(),
        source: payment.source,
        concept: payment.concept,
        clientName: payment.clientName,
        demoQr: payment.method === 'codi_qr' && payment.commitmentId === null,
      })),
      summary: {
        collectedCents: summary.collectedCents,
        pendingCents: summary.pendingCents,
        avoidedNoShows: summary.avoidedNoShows,
      },
    };
  }

  /**
   * Clears the demo for a new rehearsal: commitments (with drafts, charges
   * and payments), payments against the demo QR, and the owner conversation.
   * The QR itself survives, so a printed or recorded QR stays payable.
   */
  async reset(token: string | null): Promise<ResetOutcome> {
    if (!this.resetToken) {
      return { status: 'disabled' };
    }

    if (!token || !sameSecret(token, this.resetToken)) {
      logEvent('demo.reset.rejected');
      return { status: 'forbidden' };
    }

    const result = await this.demo.reset(this.businessId, this.ownerPhone);
    this.lastRefreshAt = null;
    logEvent('demo.reset', { ...result });
    return { status: 'reset', ...result };
  }

  /**
   * Replays one canonical owner command through the read-only console agent.
   * The reply is shown on the page; nothing is sent over WhatsApp.
   */
  async runCommand(command: ConsoleCommandKey): Promise<ConsoleResult> {
    const { text } = CONSOLE_COMMANDS[command];
    const reply = await this.consoleAgent.respond({
      businessId: this.businessId,
      phone: this.ownerPhone,
      text,
      messageId: `console-${randomUUID()}`,
      receivedAt: this.now(),
      // The console agent has no model, so it never reads conversation history.
      conversationId: 0,
    });

    logEvent('demo.console.command', { command });
    return { command, text, reply: maskPhones(reply) };
  }

  /**
   * The fixed one-cent QR, created on first use and reused forever after
   * (`expiration: 0` makes it payable any number of times). Creating a QR
   * moves no money; concurrent first visits in one instance share one call.
   */
  async getDemoQr(): Promise<DemoQr> {
    const stored = await this.charges.findDemoQr();

    if (stored?.qrString) {
      return toDemoQr(stored);
    }

    if (!this.qrInFlight) {
      this.qrInFlight = this.createDemoQr().finally(() => {
        this.qrInFlight = null;
      });
    }

    return this.qrInFlight;
  }

  /**
   * At most once per interval per instance, and only when a push with a Pey
   * transaction is pending: QR and link charges have nothing to poll. A
   * failure is logged; the page still gets the state it can read.
   */
  private async refreshIfDue(now: Date): Promise<void> {
    if (
      this.lastRefreshAt !== null &&
      now.getTime() - this.lastRefreshAt < STATE_REFRESH_INTERVAL_MS
    ) {
      return;
    }

    const pending = await this.charges.findPending();

    if (!pending.some((charge) => charge.method === 'codi_pn' && charge.peyTransactionId)) {
      return;
    }

    this.lastRefreshAt = now.getTime();

    try {
      await this.payments.refreshPendingPayments(now);
    } catch (error) {
      logEvent('demo.refresh.failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async createDemoQr(): Promise<DemoQr> {
    const qr = await this.pey.createQr({
      amountCents: DEMO_QR_AMOUNT_CENTS,
      concept: DEMO_QR_CONCEPT,
      expirationSeconds: 0,
      generateImage: true,
    });

    const charge = await this.charges.create({
      commitmentId: null,
      method: 'codi_qr',
      amountCents: DEMO_QR_AMOUNT_CENTS,
      chargedAmountCents: DEMO_QR_AMOUNT_CENTS,
      concept: DEMO_QR_CONCEPT,
      peyChargeId: qr.id,
      qrString: qr.qrString,
      qrImage: qr.qrImage,
      status: 'pending',
      expiresAt: null,
    });

    logEvent('demo.qr.created', { chargeId: charge.id });
    return toDemoQr(charge);
  }
}

function toDemoQr(charge: {
  id: number;
  amountCents: number;
  concept: string;
  qrString: string | null;
  qrImage: string | null;
}): DemoQr {
  return {
    chargeId: charge.id,
    amountCents: charge.amountCents,
    concept: charge.concept,
    qrString: charge.qrString ?? '',
    qrImage: charge.qrImage,
  };
}

/** Constant-time comparison; hashing first makes the lengths equal. */
function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}
