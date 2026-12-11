import { NextResponse } from 'next/server';
import { verifyKapsoSignature } from '../../../../lib/kapso/signature';
import { parseKapsoWebhook } from '../../../../lib/kapso/webhook';
import { logEvent } from '../../../../lib/log';
import type { WhatsAppService } from '../../../../services/WhatsAppService';

/**
 * Kapso inbound webhook.
 *
 * Thin by design: verify the signature over the raw body, parse, delegate.
 * The owner allowlist, deduplication and persistence live in `WhatsAppService`.
 */
export async function POST(request: Request) {
  const secret = process.env.KAPSO_WEBHOOK_SECRET ?? '';

  if (!secret) {
    logEvent('whatsapp.webhook.misconfigured', { missing: 'KAPSO_WEBHOOK_SECRET' });
    return NextResponse.json(
      { error: 'Kapso webhook secret is not configured' },
      { status: 500 }
    );
  }

  const rawBody = await request.text();

  const signature = verifyKapsoSignature({
    rawBody,
    signature: request.headers.get('x-webhook-signature'),
    secret,
  });

  if (!signature.valid) {
    logEvent('whatsapp.webhook.rejected', { reason: signature.reason });
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let payload: unknown;

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = parseKapsoWebhook(payload, request.headers.get('x-webhook-event'));

  if (parsed.kind === 'ignored') {
    return NextResponse.json({ ignored: parsed.reason });
  }

  try {
    const service = await getService();
    return NextResponse.json(await service.handleInbound(parsed.message));
  } catch (error) {
    logEvent('whatsapp.webhook.failed', { error: errorMessage(error) });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

let cachedService: Promise<WhatsAppService> | null = null;

/**
 * Built on first use: the database client throws at import time when
 * `DATABASE_URL` is missing, which would break `next build`.
 */
async function getService(): Promise<WhatsAppService> {
  if (!cachedService) {
    cachedService = buildService().catch((error) => {
      cachedService = null;
      throw error;
    });
  }

  return cachedService;
}

async function buildService(): Promise<WhatsAppService> {
  const ownerPhone = process.env.DEMO_OWNER_PHONE ?? '';

  if (!ownerPhone) {
    throw new Error('DEMO_OWNER_PHONE is not configured');
  }

  const { db } = await import('../../../../db');
  const { DrizzleBusinessRepository } = await import(
    '../../../../repositories/drizzle/DrizzleBusinessRepository'
  );
  const { DrizzleConversationRepository } = await import(
    '../../../../repositories/drizzle/DrizzleConversationRepository'
  );
  const { DrizzleCustomerRepository } = await import(
    '../../../../repositories/drizzle/DrizzleCustomerRepository'
  );
  const { DrizzleMessageRepository } = await import(
    '../../../../repositories/drizzle/DrizzleMessageRepository'
  );
  const { DrizzleChargeDraftRepository } = await import(
    '../../../../repositories/drizzle/DrizzleChargeDraftRepository'
  );
  const { DrizzleChargeRepository } = await import(
    '../../../../repositories/drizzle/DrizzleChargeRepository'
  );
  const { DrizzleCommitmentRepository } = await import(
    '../../../../repositories/drizzle/DrizzleCommitmentRepository'
  );
  const { drizzleChargesTransaction } = await import(
    '../../../../repositories/drizzle/drizzleChargesTransaction'
  );
  const { drizzlePaymentsTransaction } = await import(
    '../../../../repositories/drizzle/drizzlePaymentsTransaction'
  );
  const { KapsoClient } = await import('../../../../lib/kapso/client');
  const { createPeyClient } = await import('../../../../lib/pey');
  const { ChargesService } = await import('../../../../lib/charges/service');
  const { CommitmentsService } = await import('../../../../lib/commitments/service');
  const { PaymentsService } = await import('../../../../lib/payments/service');
  const { createKapsoClientNotifier } = await import(
    '../../../../lib/notifications/kapsoClientNotifier'
  );
  const { GeminiClient } = await import('../../../../lib/agent/llm');
  const { RelayAgent } = await import('../../../../lib/agent/agent');
  const { WhatsAppService } = await import('../../../../services/WhatsAppService');

  const business = await new DrizzleBusinessRepository(db).findFirstActive();

  if (!business) {
    throw new Error('No active business is configured');
  }

  const env = process.env;
  const expirationSeconds = Number(env.CODI_EXPIRATION_SECONDS) || 360;
  const overrideCents = Number(env.DEMO_AMOUNT_OVERRIDE_CENTS);
  const messageRepository = new DrizzleMessageRepository(db);
  const commitmentRepository = new DrizzleCommitmentRepository(db);
  const chargeDraftRepository = new DrizzleChargeDraftRepository(db);
  const chargeRepository = new DrizzleChargeRepository(db);
  const pey = createPeyClient(env);
  const messenger = new KapsoClient({
    apiKey: env.KAPSO_API_KEY ?? '',
    phoneNumberId: env.KAPSO_PHONE_NUMBER_ID ?? '',
  });
  // Client confirmations: a separate Kapso client with a 5 s timeout, used
  // only after the owner's message is out.
  const clientNotifier = createKapsoClientNotifier(env);

  const charges = new ChargesService({
    ownerPhone,
    pey,
    commitmentRepository,
    chargeDraftRepository,
    transaction: drizzleChargesTransaction(db),
    expirationSeconds,
    demoAmountOverrideCents:
      Number.isInteger(overrideCents) && overrideCents > 0 ? overrideCents : null,
    appUrl: env.NEXT_PUBLIC_APP_URL,
  });

  const payments = new PaymentsService({
    pey,
    chargeRepository,
    transaction: drizzlePaymentsTransaction(db),
    notifyOwner: async (text) => {
      await messenger.sendText(ownerPhone, text);
    },
    notifyClient: clientNotifier?.notify,
  });

  const commitments = new CommitmentsService({
    commitmentRepository,
    chargeDraftRepository,
    chargeRepository,
  });

  const llm =
    env.GEMINI_API_KEY && env.GEMINI_LLM_MODEL
      ? new GeminiClient({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_LLM_MODEL })
      : null;

  return new WhatsAppService({
    businessId: business.id,
    ownerPhone,
    conversationRepository: new DrizzleConversationRepository(db),
    customerRepository: new DrizzleCustomerRepository(db),
    messageRepository,
    messenger,
    notifyClient: clientNotifier?.notify,
    agent: new RelayAgent({
      ownerPhone,
      llm,
      charges,
      commitments,
      timeZone: business.timezone,
      expirationSeconds,
      refreshPayments: () => payments.refreshPendingPayments(),
      messageRepository,
    }),
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
