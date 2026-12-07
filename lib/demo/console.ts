import { RelayAgent } from '../agent/agent';
import {
  ChargeError,
  type ChargeKind,
  type ChargesPort,
  type PaymentLinkCharge,
} from '../charges/service';
import type { CommitmentsService } from '../commitments/service';
import type { ChargeDraft } from '../../repositories/interfaces/IChargeDraftRepository';
import type { OwnerAgent } from '../../services/WhatsAppService';

/**
 * The jury console runs canonical owner commands on the owner's real
 * business. Two properties keep it from ever moving money:
 *
 * 1. Its agent gets `ReadOnlyCharges`: a draft exists only in memory, so the
 *    owner's next "SÍ" on WhatsApp cannot find it, and every operation that
 *    could reach Pey throws.
 * 2. Its commands (`./commands`) talk about a client of its own, so "cancel"
 *    or a balance can never land on a commitment the owner declared.
 */
export {
  CONSOLE_CLIENT,
  CONSOLE_COMMANDS,
  isConsoleCommand,
  type ConsoleCommandKey,
} from './commands';

/** Charges that cannot charge. */
export class ReadOnlyCharges implements ChargesPort {
  async draftCharge(input: { commitmentId: number; kind: ChargeKind }): Promise<ChargeDraft> {
    const now = new Date();

    return {
      id: 0,
      commitmentId: input.commitmentId,
      kind: input.kind,
      amountCents: 0,
      concept: '',
      status: 'rejected',
      confirmedByMessageId: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  async confirmDraft(): Promise<ChargeDraft> {
    throw readOnly('confirm a draft');
  }

  async executeCharge(): Promise<never> {
    throw readOnly('send a charge');
  }

  async rejectDraft(): Promise<ChargeDraft | null> {
    return null;
  }

  async createPaymentLink(): Promise<PaymentLinkCharge> {
    throw readOnly('create a payment link');
  }
}

function readOnly(action: string): ChargeError {
  return new ChargeError('READ_ONLY', `The jury console cannot ${action}`);
}

export interface ConsoleAgentDeps {
  ownerPhone: string;
  commitments: CommitmentsService;
  timeZone: string;
  now?: () => Date;
}

/** The owner's agent with read-only charges and no model: commands only. */
export function createConsoleAgent(deps: ConsoleAgentDeps): OwnerAgent {
  return new RelayAgent({
    ownerPhone: deps.ownerPhone,
    llm: null,
    charges: new ReadOnlyCharges(),
    commitments: deps.commitments,
    timeZone: deps.timeZone,
    now: deps.now,
  });
}
