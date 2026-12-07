import { randomUUID } from 'node:crypto';
import { logEvent } from '../log';
import type { PeyClient } from '../pey/client';
import type { IChargeRepository } from '../../repositories/interfaces/IChargeRepository';
import type { OwnerAgent } from '../../services/WhatsAppService';
import { CONSOLE_COMMANDS, type ConsoleCommandKey } from './console';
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

export interface DemoServiceDeps {
  businessId: number;
  /** `DEMO_OWNER_PHONE`: the console speaks as the owner. */
  ownerPhone: string;
  pey: PeyClient;
  chargeRepository: IChargeRepository;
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
  private readonly consoleAgent: OwnerAgent;
  private readonly now: () => Date;
  private qrInFlight: Promise<DemoQr> | null = null;

  constructor(deps: DemoServiceDeps) {
    this.businessId = deps.businessId;
    this.ownerPhone = deps.ownerPhone;
    this.pey = deps.pey;
    this.charges = deps.chargeRepository;
    this.consoleAgent = deps.consoleAgent;
    this.now = deps.now ?? (() => new Date());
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
