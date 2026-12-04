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
  const { KapsoClient } = await import('../../../../lib/kapso/client');
  const { WhatsAppService } = await import('../../../../services/WhatsAppService');
  const { EchoAgent } = await import('../../../../services/agent/EchoAgent');

  const business = await new DrizzleBusinessRepository(db).findFirstActive();

  if (!business) {
    throw new Error('No active business is configured');
  }

  return new WhatsAppService({
    businessId: business.id,
    ownerPhone,
    conversationRepository: new DrizzleConversationRepository(db),
    customerRepository: new DrizzleCustomerRepository(db),
    messageRepository: new DrizzleMessageRepository(db),
    messenger: new KapsoClient({
      apiKey: process.env.KAPSO_API_KEY ?? '',
      phoneNumberId: process.env.KAPSO_PHONE_NUMBER_ID ?? '',
    }),
    agent: new EchoAgent(),
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
