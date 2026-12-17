import { z } from 'zod';
import { logEvent } from '../log';
import { PeyError } from '../pey/client';
import { ChargeError, type ChargeKind, type ChargesPort, type OwnerMessage } from '../charges/service';
import { isUnconfirmedAppointment, type CommitmentsService } from '../commitments/service';
import type { Commitment } from '../../repositories/interfaces/ICommitmentRepository';
import type { ChargeDraft } from '../../repositories/interfaces/IChargeDraftRepository';
import { formatWeek, formatWhen, parseIsoWallTime } from './dates';
import { toTenDigitPhone } from '../phone';
import { capitalize, formatPesos, formatPhone } from './format';
import type { LlmToolDeclaration } from './llm';
import type { ClientConfirmation } from '../notifications/clientNotifier';

/**
 * The tools the model may call.
 *
 * Only `declare_commitment` takes amounts and a phone: they are what the
 * owner just declared, and the owner sees them in the summary and must say
 * "SÍ" before anything is charged or the client is told. Every tool that
 * charges takes a client name only; amounts and phones are read from the
 * database at that moment. There is no tool to confirm a charge or an
 * appointment: only the owner's "SÍ" does that.
 */
export const TOOL_DECLARATIONS: LlmToolDeclaration[] = [
  {
    name: 'declare_commitment',
    description:
      'Registra una cita nueva con su cobro. Úsala solo cuando el dueño dio todos los datos: nombre, servicio, día y hora, total y celular. Si falta algo, pregúntalo en lugar de llamarla.',
    parameters: {
      type: 'object',
      properties: {
        client_name: { type: 'string', description: 'Nombre de la clienta, como lo escribió el dueño.' },
        service: { type: 'string', description: 'Servicio, por ejemplo "acrílicas".' },
        scheduled_at: {
          type: 'string',
          description: 'Fecha y hora local del negocio en formato YYYY-MM-DDTHH:MM.',
        },
        total_pesos: { type: 'number', description: 'Precio total en pesos.' },
        deposit_pesos: { type: 'number', description: 'Anticipo en pesos; 0 si no hay anticipo.' },
        client_phone: { type: 'string', description: 'Celular de la clienta, 10 dígitos.' },
      },
      // client_phone is left out on purpose: a missing phone must reach
      // declare, which answers with the fixed 10-digit question.
      required: ['client_name', 'service', 'scheduled_at', 'total_pesos', 'deposit_pesos'],
    },
  },
  {
    name: 'draft_charge',
    description:
      'Prepara el cobro del anticipo o del saldo de una clienta y le pide al dueño que responda SÍ. El monto lo calcula el sistema.',
    parameters: {
      type: 'object',
      properties: {
        client_name: { type: 'string' },
        kind: { type: 'string', enum: ['deposit', 'balance'], description: 'deposit = anticipo, balance = saldo.' },
      },
      required: ['client_name'],
    },
  },
  {
    name: 'execute_charge',
    description:
      'Reintenta mandar un cobro que el dueño ya confirmó con SÍ y que falló al enviarse. No sirve para cobros sin confirmar.',
    parameters: {
      type: 'object',
      properties: { client_name: { type: 'string' } },
      required: ['client_name'],
    },
  },
  {
    name: 'charge_fallback',
    description:
      'Crea un link de pago (CoDi o tarjeta) para lo que debe una clienta, cuando no tiene CoDi o su cobro venció.',
    parameters: {
      type: 'object',
      properties: { client_name: { type: 'string' } },
      required: ['client_name'],
    },
  },
  {
    name: 'cancel_commitment',
    description: 'Cancela la cita de una clienta.',
    parameters: {
      type: 'object',
      properties: { client_name: { type: 'string' } },
      required: ['client_name'],
    },
  },
  {
    name: 'weekly_summary',
    description: 'Resumen de la semana: cobrado, por cobrar, faltas evitadas y quién debe.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'payment_status',
    description: 'Dice si una clienta ya pagó y cuánto debe.',
    parameters: {
      type: 'object',
      properties: { client_name: { type: 'string' } },
      required: ['client_name'],
    },
  },
];

const clientArgs = z.object({ client_name: z.string().trim().min(1) });
const draftArgs = clientArgs.extend({ kind: z.enum(['deposit', 'balance']).optional() });
const declareArgs = z.object({
  client_name: z.string().trim().min(1),
  service: z.string().trim().min(1),
  scheduled_at: z.string(),
  total_pesos: z.coerce.number(),
  deposit_pesos: z.coerce.number().default(0),
  // Optional here so a missing phone gets the 10-digit question, not a
  // generic "missing data" reply. Coerced because the model may send the
  // phone as a number (6691112233), as it can with the amounts.
  client_phone: z.coerce.string().optional().default(''),
});

export interface ToolContext {
  businessId: number;
  message: OwnerMessage;
  /** Now, as wall time in the business timezone. */
  nowWall: Date;
  /** Registers a client confirmation to send after the owner's reply. */
  onClientNotice?: (notice: ClientConfirmation) => void;
}

export interface DeclareInput {
  clientName: string;
  service: string;
  scheduledAt: Date;
  totalCents: number;
  depositCents: number;
  clientPhone: string;
}

export interface AgentToolsDeps {
  charges: ChargesPort;
  commitments: CommitmentsService;
  /** Seconds the payer has to approve a push, for the reply. */
  expirationSeconds?: number;
  /** Checks pending Pey transactions before answering `payment_status`. */
  refreshPayments?: () => Promise<unknown>;
}

const PHONE_REQUIRED = 'El celular de la clienta debe tener 10 dígitos. ¿Me lo pasas?';
const NOTHING_PENDING = 'No tengo nada esperando tu confirmación.';

/**
 * The actions behind both the demo commands and the model's tool calls.
 * Each returns the exact reply for the owner, so amounts in WhatsApp always
 * come from code, never from the model's wording.
 */
export class AgentTools {
  private readonly charges: ChargesPort;
  private readonly commitments: CommitmentsService;
  private readonly expirationMinutes: number;
  private readonly refreshPayments?: () => Promise<unknown>;

  constructor(deps: AgentToolsDeps) {
    this.charges = deps.charges;
    this.commitments = deps.commitments;
    this.expirationMinutes = Math.round((deps.expirationSeconds ?? 360) / 60);
    this.refreshPayments = deps.refreshPayments;
  }

  /** Runs a tool the model chose. Unknown tools and bad arguments are refused. */
  async runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<string | null> {
    logEvent('agent.tool', { name });

    switch (name) {
      case 'declare_commitment': {
        const parsed = declareArgs.safeParse(args);
        if (!parsed.success) return 'Me faltan datos de la cita. ¿Me los repites?';
        return this.declareFromModel(parsed.data, ctx);
      }
      case 'draft_charge': {
        const parsed = draftArgs.safeParse(args);
        return parsed.success ? this.draftCharge(parsed.data.client_name, parsed.data.kind, ctx) : null;
      }
      case 'execute_charge': {
        const parsed = clientArgs.safeParse(args);
        return parsed.success ? this.retryCharge(parsed.data.client_name, ctx) : null;
      }
      case 'charge_fallback': {
        const parsed = clientArgs.safeParse(args);
        return parsed.success ? this.paymentLink(parsed.data.client_name, ctx) : null;
      }
      case 'cancel_commitment': {
        const parsed = clientArgs.safeParse(args);
        return parsed.success ? this.cancel(parsed.data.client_name, ctx) : null;
      }
      case 'weekly_summary':
        return this.weeklySummary(ctx);
      case 'payment_status': {
        const parsed = clientArgs.safeParse(args);
        return parsed.success ? this.paymentStatus(parsed.data.client_name, ctx) : null;
      }
      default:
        logEvent('agent.tool.unknown', { name });
        return null;
    }
  }

  /**
   * Persists a commitment and asks for the owner's "SÍ": to charge the
   * deposit, or with no deposit to hold the place and tell the client. Until
   * then the client hears nothing.
   */
  async declare(input: DeclareInput, ctx: ToolContext): Promise<string> {
    const clientPhone = toTenDigitPhone(input.clientPhone);
    if (!clientPhone) {
      return PHONE_REQUIRED;
    }

    if (input.scheduledAt.getTime() <= ctx.nowWall.getTime()) {
      return 'Esa fecha ya pasó. ¿Para qué día y hora es la cita?';
    }

    const commitment = await this.commitments.declare({
      businessId: ctx.businessId,
      ...input,
      clientPhone,
    });
    const summary = summaryLine(commitment);

    if (commitment.depositAmountCents === 0) {
      return `Anoté: ${summary}.\n¿Le aviso a la clienta que su cita queda apartada? Responde SÍ.`;
    }

    await this.charges.draftCharge({ commitmentId: commitment.id, kind: 'deposit' });
    return `Anoté: ${summary}.\n¿Le mando el cobro del anticipo (${formatPesos(commitment.depositAmountCents)})? Responde SÍ.`;
  }

  /**
   * Re-reads the notice's commitment at the end of the turn. Returns the
   * notice with current data, or null when the commitment was cancelled (or
   * is gone) since it was registered.
   */
  async revalidateNotice(notice: ClientConfirmation): Promise<ClientConfirmation | null> {
    const commitment = await this.commitments.findById(notice.commitment.id);

    if (!commitment || commitment.status === 'cancelled') {
      logEvent('client.notify.skipped', {
        reason: 'commitment_cancelled',
        commitmentId: notice.commitment.id,
      });
      return null;
    }

    return { ...notice, commitment };
  }

  /**
   * The owner said "SÍ": confirm the newest pending action, and only that one.
   * A charge is sent; an appointment with no deposit is held and the client's
   * confirmation is registered (not sent): the caller sends it after this
   * reply reaches the owner.
   */
  async confirmPending(ctx: ToolContext): Promise<string> {
    const pending = await this.commitments.findPendingAction(ctx.businessId, ctx.nowWall);

    if (!pending) {
      return NOTHING_PENDING;
    }

    if (pending.kind === 'appointment') {
      const commitment = await this.commitments.confirmAppointment(
        pending.commitment.id,
        ctx.message
      );

      if (!commitment) {
        return 'No pude confirmar la cita. Vuelve a responder SÍ.';
      }

      ctx.onClientNotice?.({ kind: 'appointment', commitment });
      return `Listo. Le aviso a ${commitment.clientName} que su cita de ${commitment.service} quedó apartada para ${formatWhen(commitment.scheduledAt)}.`;
    }

    try {
      await this.charges.confirmDraft(pending.draft.id, ctx.message);
    } catch (error) {
      if (error instanceof ChargeError) {
        return 'No pude confirmar el cobro. Vuelve a responder SÍ.';
      }
      throw error;
    }

    return this.execute(pending.draft, pending.commitment);
  }

  /** The owner said "no": drop the newest pending charge or appointment. */
  async rejectPending(ctx: ToolContext): Promise<string> {
    const pending = await this.commitments.findPendingAction(ctx.businessId, ctx.nowWall);

    if (!pending) {
      return NOTHING_PENDING;
    }

    if (pending.kind === 'appointment') {
      const cancelled = await this.commitments.rejectAppointment(pending.commitment.id);
      return cancelled
        ? `No le avisé a ${cancelled.clientName}. La cita no quedó.`
        : NOTHING_PENDING;
    }

    await this.charges.rejectDraft(pending.draft.id);
    return `No mandé el cobro a ${pending.commitment.clientName}. Si quieres cambiar algo, dímelo.`;
  }

  async draftCharge(clientName: string, kind: ChargeKind | undefined, ctx: ToolContext): Promise<string> {
    return this.withClient(clientName, ctx, async (commitment) => {
      const chosen =
        kind ?? (['draft', 'awaiting_deposit'].includes(commitment.status) ? 'deposit' : 'balance');

      try {
        const draft = await this.charges.draftCharge({ commitmentId: commitment.id, kind: chosen });
        return askToConfirm(draft, commitment);
      } catch (error) {
        return chargeRefusal(error, commitment);
      }
    });
  }

  async retryCharge(clientName: string, ctx: ToolContext): Promise<string> {
    return this.withClient(clientName, ctx, async (commitment) => {
      const draft = await this.commitments.latestDraft(commitment.id);

      if (draft?.status === 'pending_owner') {
        return `Ese cobro todavía no está confirmado. ${askToConfirm(draft, commitment)}`;
      }

      if (draft?.status !== 'confirmed') {
        return `No hay ningún cobro confirmado pendiente de enviar para ${commitment.clientName}.`;
      }

      return this.execute(draft, commitment);
    });
  }

  async paymentLink(clientName: string, ctx: ToolContext): Promise<string> {
    return this.withClient(clientName, ctx, async (commitment) => {
      try {
        const link = await this.charges.createPaymentLink(commitment.id);
        const label = link.kind === 'deposit' ? 'anticipo' : 'saldo';
        return `Link de pago del ${label} de ${commitment.clientName} (${formatPesos(link.charge.amountCents)}):\n${link.url}\nReenvíaselo; puede pagar con CoDi o con tarjeta.${demoNote(link.charge.amountCents, link.charge.chargedAmountCents)}`;
      } catch (error) {
        if (error instanceof PeyError) {
          return `No pude crear el link de pago: ${sentence(error.message)}`;
        }
        return chargeRefusal(error, commitment);
      }
    });
  }

  async cancel(clientName: string, ctx: ToolContext): Promise<string> {
    return this.withClient(clientName, ctx, async (commitment) => {
      await this.commitments.cancel(commitment.id);
      const kept =
        commitment.paidAmountCents > 0
          ? ` Te quedas con el anticipo de ${formatPesos(commitment.paidAmountCents)}.`
          : ' No había anticipo pagado.';
      return `Cancelé la cita de ${commitment.clientName} (${formatWhen(commitment.scheduledAt)}).${kept}`;
    });
  }

  async weeklySummary(ctx: ToolContext): Promise<string> {
    const summary = await this.commitments.weeklySummary(ctx.businessId, ctx.nowWall);
    const lines = [
      `Semana del ${formatWeek(summary.range)}:`,
      `• Cobrado: ${formatPesos(summary.collectedCents)}`,
      `• Por cobrar: ${formatPesos(summary.pendingCents)}`,
      `• Citas con anticipo pagado, faltas evitadas: ${summary.avoidedNoShows}`,
    ];

    if (summary.debtors.length === 0) {
      lines.push('', 'Nadie te debe esta semana.');
    } else {
      lines.push('', 'Te deben:');
      for (const debtor of summary.debtors) {
        lines.push(`• ${debtor.clientName}: ${formatPesos(debtor.owedCents)} (${formatWhen(debtor.scheduledAt)})`);
      }
    }

    return lines.join('\n');
  }

  async paymentStatus(clientName: string, ctx: ToolContext): Promise<string> {
    // Pey may have approved the push without delivering its webhook. Checking
    // first heals that gap, so the reply never says "pendiente" after paying.
    try {
      await this.refreshPayments?.();
    } catch (error) {
      logEvent('agent.payment_status.refresh_failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    return this.withClient(clientName, ctx, async (commitment) => {
      const charge = await this.commitments.latestCharge(commitment.id);
      const paid = `Lleva pagado ${formatPesos(commitment.paidAmountCents)} de ${formatPesos(commitment.totalAmountCents)}.`;

      if (!charge) {
        return `${commitment.clientName} no tiene cobros enviados todavía. ${paid}`;
      }

      const amount = formatPesos(charge.amountCents);

      switch (charge.status) {
        case 'paid':
          return `${commitment.clientName} ya pagó ${amount}. ${paid}`;
        case 'expired':
          return `El cobro de ${amount} a ${commitment.clientName} venció sin pago. ${paid} ¿Le mando un link de pago?`;
        case 'failed':
          return `El cobro de ${amount} a ${commitment.clientName} falló. ${paid}`;
        default:
          return `El cobro de ${amount} a ${commitment.clientName} sigue pendiente. ${paid}`;
      }
    });
  }

  private async declareFromModel(args: z.infer<typeof declareArgs>, ctx: ToolContext): Promise<string> {
    const clientPhone = toTenDigitPhone(args.client_phone);
    if (!clientPhone) {
      return PHONE_REQUIRED;
    }

    const scheduledAt = parseIsoWallTime(args.scheduled_at);
    if (!scheduledAt) {
      return '¿Para qué día y hora es la cita?';
    }

    const totalCents = Math.round(args.total_pesos * 100);
    const depositCents = Math.round(args.deposit_pesos * 100);

    if (!(totalCents > 0) || depositCents < 0 || depositCents > totalCents) {
      return 'Revisa los montos: el anticipo no puede ser mayor que el total. ¿Cuánto es cada uno?';
    }

    return this.declare(
      {
        clientName: args.client_name,
        service: capitalize(args.service),
        scheduledAt,
        totalCents,
        depositCents,
        clientPhone,
      },
      ctx
    );
  }

  private async execute(draft: ChargeDraft, commitment: Commitment): Promise<string> {
    try {
      const charge = await this.charges.executeCharge(draft.id);
      return `Listo. Le mandé a ${commitment.clientName} la solicitud de cobro por ${formatPesos(charge.amountCents)} (${charge.concept}). Tiene ${this.expirationMinutes} minutos para aceptarla en la app de su banco; te aviso cuando pague.${demoNote(charge.amountCents, charge.chargedAmountCents)}`;
    } catch (error) {
      if (error instanceof PeyError) {
        logEvent('agent.charge.failed', { draftId: draft.id, type: error.type, requestId: error.requestId });
        return `No pude mandar el cobro a ${commitment.clientName}: ${sentence(error.message)} Puedes pedirme que lo reintente o que le mande un link de pago.`;
      }
      if (error instanceof ChargeError && error.code === 'DRAFT_NOT_CONFIRMED') {
        return `Ese cobro ya se había enviado.`;
      }
      throw error;
    }
  }

  private async withClient(
    clientName: string,
    ctx: ToolContext,
    action: (commitment: Commitment) => Promise<string>
  ): Promise<string> {
    const lookup = await this.commitments.findOpenByClientName(ctx.businessId, clientName);

    if (lookup.kind === 'none') {
      return `No encontré a ${clientName} entre tus citas activas.`;
    }

    if (lookup.kind === 'ambiguous') {
      return `Tengo a varias: ${lookup.names.join(', ')}. ¿A cuál te refieres?`;
    }

    return action(lookup.commitment);
  }
}

/** "Ana Gómez · Acrílicas · jue 10 dic, 5:00 pm · total $450 · anticipo $150 · 669 123 4567". */
/** Pey's messages sometimes end in a period; quote them as one sentence. */
function sentence(message: string): string {
  return `${message.trim().replace(/[.\s]+$/u, '')}.`;
}

function summaryLine(commitment: Commitment): string {
  const deposit =
    commitment.depositAmountCents > 0
      ? `anticipo ${formatPesos(commitment.depositAmountCents)}`
      : 'sin anticipo';

  return [
    commitment.clientName,
    commitment.service,
    formatWhen(commitment.scheduledAt),
    `total ${formatPesos(commitment.totalAmountCents)}`,
    deposit,
    formatPhone(commitment.clientPhone),
  ].join(' · ');
}

function askToConfirm(draft: ChargeDraft, commitment: Commitment): string {
  const label = draft.kind === 'deposit' ? 'del anticipo' : 'del saldo';
  return `${commitment.clientName} debe ${formatPesos(draft.amountCents)} ${label} de ${commitment.service} (${formatWhen(commitment.scheduledAt)}).\n¿Le mando el cobro ${label}? Responde SÍ.`;
}

function chargeRefusal(error: unknown, commitment: Commitment): string {
  if (!(error instanceof ChargeError)) {
    throw error;
  }

  if (isUnconfirmedAppointment(commitment)) {
    return `Primero confirma la cita de ${commitment.clientName}: sigue esperando tu SÍ.`;
  }

  switch (error.code) {
    case 'NOTHING_TO_CHARGE':
      return `${commitment.clientName} no debe nada por ese concepto.`;
    case 'COMMITMENT_NOT_CHARGEABLE':
      return commitment.status === 'draft' || commitment.status === 'awaiting_deposit'
        ? `${commitment.clientName} todavía no paga el anticipo; primero hay que cobrar ese.`
        : `La cita de ${commitment.clientName} no tiene nada por cobrar.`;
    default:
      return 'No pude preparar ese cobro.';
  }
}

/** Honest note shown while every real charge is one cent. */
function demoNote(amountCents: number, chargedAmountCents: number): string {
  return chargedAmountCents === amountCents
    ? ''
    : `\n(Modo demo: el cargo real es de ${formatPesos(chargedAmountCents)}.)`;
}
