import { logEvent, phoneTag } from '../log';
import { sameMxMobile } from '../phone';
import type { ChargesPort } from '../charges/service';
import type { CommitmentsService } from '../commitments/service';
import type { IMessageRepository } from '../../repositories/interfaces/IMessageRepository';
import type { OwnerAgent, OwnerAgentHooks, OwnerAgentInput } from '../../services/WhatsAppService';
import { matchCommand, type Command } from './commands';
import { toWallTime } from './dates';
import type { LlmClient, LlmMessage } from './llm';
import { HELP_REPLY, buildSystemPrompt } from './prompt';
import { AgentTools, TOOL_DECLARATIONS, type ToolContext } from './tools';
import type { ClientConfirmation } from '../notifications/clientNotifier';

export type AgentInput = OwnerAgentInput;

export interface RelayAgentDeps {
  /** `DEMO_OWNER_PHONE`. */
  ownerPhone: string;
  /** Null runs the demo commands only. */
  llm: LlmClient | null;
  charges: ChargesPort;
  commitments: CommitmentsService;
  timeZone: string;
  expirationSeconds?: number;
  /** Checks pending Pey transactions before answering `payment_status`. */
  refreshPayments?: () => Promise<unknown>;
  /** Supplies recent conversation turns to the model. */
  messageRepository?: Pick<IMessageRepository, 'findByConversationId'> & Partial<IMessageRepository>;
  now?: () => Date;
}

const HISTORY_TURNS = 6;
const MAX_TOOL_CALLS = 3;

/**
 * The owner's assistant.
 *
 * 1. Anyone but the owner gets nothing.
 * 2. The demo commands are matched deterministically and never reach the model.
 * 3. Anything else goes to the model once; it picks tools, and the tools
 *    write the reply. Its own text is used only when it calls no tool, which
 *    is how it asks for missing data.
 */
export class RelayAgent implements OwnerAgent {
  private readonly ownerPhone: string;
  private readonly llm: LlmClient | null;
  private readonly tools: AgentTools;
  private readonly timeZone: string;
  private readonly messages: RelayAgentDeps['messageRepository'];
  private readonly now: () => Date;

  constructor(deps: RelayAgentDeps) {
    this.ownerPhone = deps.ownerPhone;
    this.llm = deps.llm;
    this.tools = new AgentTools({
      charges: deps.charges,
      commitments: deps.commitments,
      expirationSeconds: deps.expirationSeconds,
      refreshPayments: deps.refreshPayments,
    });
    this.timeZone = deps.timeZone;
    this.messages = deps.messageRepository;
    this.now = deps.now ?? (() => new Date());
  }

  /**
   * `hooks.onClientNotice` receives the client confirmations this turn
   * produced; the caller sends them after the reply. Without hooks, nothing
   * is registered (the jury console passes none).
   *
   * Notices are held until the turn ends and then re-checked against the
   * database, so a declaration the same turn cancelled does not tell the
   * client her appointment is set.
   */
  async respond(input: AgentInput, hooks?: OwnerAgentHooks): Promise<string> {
    const onClientNotice = hooks?.onClientNotice;

    if (!onClientNotice) {
      return this.respondTurn(input, undefined);
    }

    const pending: ClientConfirmation[] = [];
    const reply = await this.respondTurn(input, (notice) => pending.push(notice));

    for (const notice of pending) {
      const current = await this.tools.revalidateNotice(notice);
      if (current) onClientNotice(current);
    }

    return reply;
  }

  private async respondTurn(
    input: AgentInput,
    onClientNotice: ToolContext['onClientNotice']
  ): Promise<string> {
    if (!sameMxMobile(input.phone, this.ownerPhone)) {
      logEvent('agent.ignored', { phoneTag: phoneTag(input.phone), reason: 'not_owner' });
      return '';
    }

    const ctx: ToolContext = {
      businessId: input.businessId,
      nowWall: toWallTime(this.now(), this.timeZone),
      message: {
        id: input.messageId,
        from: input.phone,
        text: input.text,
        receivedAt: input.receivedAt,
      },
      onClientNotice,
    };

    const command = matchCommand(input.text, ctx.nowWall);

    if (command) {
      logEvent('agent.command', { kind: command.kind });
      return this.runCommand(command, ctx);
    }

    return this.askModel(input, ctx);
  }

  private runCommand(command: Command, ctx: ToolContext): Promise<string> {
    switch (command.kind) {
      case 'declare':
        return this.tools.declare(
          {
            clientName: command.clientName,
            service: command.service,
            scheduledAt: command.scheduledAt,
            totalCents: command.totalCents,
            depositCents: command.depositCents,
            clientPhone: command.clientPhone,
          },
          ctx
        );
      case 'confirm':
        return this.tools.confirmPending(ctx);
      case 'reject':
        return this.tools.rejectPending(ctx);
      case 'charge_balance':
        return this.tools.draftCharge(command.clientName, 'balance', ctx);
      case 'weekly_summary':
        return this.tools.weeklySummary(ctx);
      case 'cancel':
        return this.tools.cancel(command.clientName, ctx);
    }
  }

  private async askModel(input: AgentInput, ctx: ToolContext): Promise<string> {
    if (!this.llm) {
      return HELP_REPLY;
    }

    let response;

    try {
      response = await this.llm.generate({
        system: buildSystemPrompt(ctx.nowWall),
        messages: await this.history(input),
        tools: TOOL_DECLARATIONS,
      });
    } catch (error) {
      logEvent('agent.llm.failed', { error: error instanceof Error ? error.message : String(error) });
      return HELP_REPLY;
    }

    if (response.toolCalls.length === 0) {
      return response.text ?? HELP_REPLY;
    }

    const replies: string[] = [];

    for (const call of response.toolCalls.slice(0, MAX_TOOL_CALLS)) {
      const reply = await this.tools.runTool(call.name, call.args, ctx);
      if (reply) replies.push(reply);
    }

    return replies.length > 0 ? replies.join('\n\n') : HELP_REPLY;
  }

  /** The last few turns, ending with the current message. */
  private async history(input: AgentInput): Promise<LlmMessage[]> {
    const current: LlmMessage = { role: 'user', text: input.text };

    if (!this.messages) {
      return [current];
    }

    const stored = await this.messages.findByConversationId(input.conversationId);
    const earlier = stored
      .filter((message) => message.whatsappMessageId !== input.messageId)
      .slice(-(HISTORY_TURNS - 1))
      .map<LlmMessage>((message) => ({
        role: message.senderType === 'customer' ? 'user' : 'model',
        text: message.content,
      }));

    return [...earlier, current];
  }
}
