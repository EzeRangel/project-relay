import { NextResponse } from 'next/server';
import { logEvent } from '../../../../lib/log';
import { verifyPeySignature } from '../../../../lib/pey/signature';
import { parsePeyWebhook } from '../../../../lib/pey/webhook';
import type { PaymentsService } from '../../../../lib/payments/service';

/**
 * Pey payment webhook.
 *
 * Thin by design: verify the Standard Webhooks signature over the raw body,
 * parse only the fields Relay needs, and delegate persistence to the payments
 * service. The payer's CLABE is never part of the parsed payload.
 */
export async function POST(request: Request) {
  const secret = process.env.PEY_WEBHOOK_SECRET ?? '';

  if (!secret) {
    logEvent('payments.webhook.misconfigured', { missing: 'PEY_WEBHOOK_SECRET' });
    return NextResponse.json(
      { error: 'Pey webhook secret is not configured' },
      { status: 500 }
    );
  }

  const rawBody = await request.text();
  const webhookId = request.headers.get('webhook-id');

  const signature = verifyPeySignature({
    rawBody,
    id: webhookId,
    timestamp: request.headers.get('webhook-timestamp'),
    signatureHeader: request.headers.get('webhook-signature'),
    secret,
  });

  if (!signature.valid || !webhookId) {
    logEvent('payments.webhook.rejected', {
      reason: signature.valid ? 'missing_webhook_id' : signature.reason,
    });
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: unknown;

  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const event = parsePeyWebhook(body);

  if (!event) {
    return NextResponse.json({ ignored: 'unsupported_event' });
  }

  try {
    const service = await getService();
    const result = await service.handleWebhook(webhookId, event);
    return NextResponse.json({ received: true, status: result.status });
  } catch (error) {
    logEvent('payments.webhook.failed', { error: errorMessage(error) });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

let cachedService: Promise<PaymentsService> | null = null;

/**
 * Built on first use: the database client throws at import time when
 * `DATABASE_URL` is missing, which would break `next build`.
 */
async function getService(): Promise<PaymentsService> {
  if (!cachedService) {
    cachedService = buildService().catch((error) => {
      cachedService = null;
      throw error;
    });
  }

  return cachedService;
}

async function buildService(): Promise<PaymentsService> {
  const env = process.env;
  const { db } = await import('../../../../db');
  const { DrizzleChargeRepository } = await import(
    '../../../../repositories/drizzle/DrizzleChargeRepository'
  );
  const { drizzlePaymentsTransaction } = await import(
    '../../../../repositories/drizzle/drizzlePaymentsTransaction'
  );
  const { KapsoClient } = await import('../../../../lib/kapso/client');
  const { createPeyClient } = await import('../../../../lib/pey');
  const { PaymentsService } = await import('../../../../lib/payments/service');
  const { createKapsoClientNotifier } = await import(
    '../../../../lib/notifications/kapsoClientNotifier'
  );

  const ownerPhone = env.DEMO_OWNER_PHONE ?? '';
  const messenger = ownerPhone
    ? new KapsoClient({
        apiKey: env.KAPSO_API_KEY ?? '',
        phoneNumberId: env.KAPSO_PHONE_NUMBER_ID ?? '',
      })
    : null;
  // Its own Kapso client with a 5 s timeout: the owner is told first, and a
  // hung client send cannot hold Pey's delivery open.
  const clientNotifier = createKapsoClientNotifier(env);

  return new PaymentsService({
    pey: createPeyClient(env),
    chargeRepository: new DrizzleChargeRepository(db),
    transaction: drizzlePaymentsTransaction(db),
    notifyOwner: messenger
      ? async (text) => {
          await messenger.sendText(ownerPhone, text);
        }
      : undefined,
    notifyClient: clientNotifier?.notify,
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
