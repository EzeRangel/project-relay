/**
 * End-to-end rehearsal with `REHEARSAL=1`.
 *
 * Drives the real route handlers, signed exactly as Kapso and Pey sign them,
 * against an ephemeral Neon branch cloned from `dev`. Pey is the shared
 * in-memory fake and outbound WhatsApp is intercepted, so the whole script
 * runs without real money or messages:
 *
 * declare → SÍ → push → payer approves → Pey webhook → owner notified →
 * client confirmed → "Cóbrale el resto" → SÍ → push → paid (found by
 * polling) → settled → client confirmed → weekly summary → zero-deposit
 * declaration → SÍ → client told it is set → demo QR paid → panel.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { neonTesting } from '../../test-setup';
import { FakePeyClient, createPeyClient } from '../../lib/pey';
import { DrizzleChargeRepository } from '../../repositories/drizzle/DrizzleChargeRepository';

neonTesting();

const KAPSO_SECRET = 'rehearsal-kapso-secret';
const PEY_SECRET = `whsec_${Buffer.from('rehearsal-pey-secret-key-32-bytes').toString('base64')}`;
const OWNER_PHONE = '525550109876';
const CLIENT = 'Renata Ortiz';

const sent: string[] = [];
/** The `to` of each outbound WhatsApp, aligned with `sent`. */
const recipients: string[] = [];
const CLIENT_DESTINATION = '526691234567';
const NO_DEPOSIT_CLIENT = 'Lucía Pérez';
const NO_DEPOSIT_DESTINATION = '526697654321';
let sequence = 0;

const originalEnv = { ...process.env };
const realFetch = globalThis.fetch;

beforeAll(() => {
  Object.assign(process.env, {
    REHEARSAL: '1',
    DEMO_AMOUNT_OVERRIDE_CENTS: '1',
    DEMO_OWNER_PHONE: OWNER_PHONE,
    KAPSO_WEBHOOK_SECRET: KAPSO_SECRET,
    PEY_WEBHOOK_SECRET: PEY_SECRET,
    KAPSO_API_KEY: 'rehearsal',
    KAPSO_PHONE_NUMBER_ID: '100000000000001',
    DEMO_RESET_TOKEN: 'rehearsal-reset',
  });
  // Deterministic commands only: the model must never be needed.
  delete process.env.GEMINI_API_KEY;

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);

    if (url.includes('kapso.ai')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        to?: string;
        text?: { body?: string };
      };
      sent.push(body.text?.body ?? '');
      recipients.push(body.to ?? '');
      return Response.json({ messages: [{ id: `wamid.rehearsal.${sent.length}` }] });
    }

    if (url.includes('generativelanguage') || url.includes('api.pey.mx')) {
      throw new Error(`Rehearsal must not call ${new URL(url).host}`);
    }

    return realFetch(input, init);
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
  process.env = originalEnv;
});

function pey(): FakePeyClient {
  return createPeyClient({ REHEARSAL: '1' }) as FakePeyClient;
}

async function owner(text: string): Promise<{ status: string; reply?: string }> {
  const { POST } = await import('../../app/api/whatsapp/webhook/route');
  sequence += 1;
  const body = JSON.stringify({
    message: {
      id: `wamid.rehearsal.in.${sequence}.${Date.now()}`,
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: 'text',
      from: OWNER_PHONE,
      text: { body: text },
      kapso: { direction: 'inbound', status: 'received' },
    },
    conversation: { phone_number: OWNER_PHONE, phone_number_id: '100000000000001' },
    is_new_conversation: false,
    phone_number_id: '100000000000001',
  });
  const signature = createHmac('sha256', KAPSO_SECRET).update(body).digest('hex');

  const response = await POST(
    new Request('http://localhost/api/whatsapp/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-webhook-event': 'whatsapp.message.received',
        'x-webhook-signature': signature,
      },
      body,
    })
  );

  expect(response.status).toBe(200);
  return response.json();
}

async function peyWebhook(payload: Record<string, unknown>) {
  const { POST } = await import('../../app/api/pey/webhook/route');
  const body = JSON.stringify(payload);
  const id = `msg_rehearsal_${++sequence}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = Buffer.from(PEY_SECRET.replace(/^whsec_/, ''), 'base64');
  const digest = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');

  const response = await POST(
    new Request('http://localhost/api/pey/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'webhook-id': id,
        'webhook-timestamp': timestamp,
        'webhook-signature': `v1,${digest}`,
      },
      body,
    })
  );

  expect(response.status).toBe(200);
  return response.json();
}

function lastPush() {
  const pushes = pey().calls.filter((call) => call.method === 'createPushCharge');
  return pushes.at(-1);
}

async function demoState() {
  const { GET } = await import('../../app/api/demo/state/route');
  const response = await GET();
  expect(response.status).toBe(200);
  return response.json();
}

describe('End-to-end rehearsal (REHEARSAL=1)', { timeout: 120_000 }, () => {
  it('runs the whole recorded script without real money or messages', async () => {
    // 1. Declare: the deposit waits for the owner's SÍ.
    const declared = await owner(
      `${CLIENT}, acrílicas el jueves a las 5, son 450, que deje 150 de anticipo, su cel 6691234567.`
    );
    expect(declared.reply).toContain('Responde SÍ');
    expect(lastPush()).toBeUndefined();

    // 2. SÍ: one push for one cent to the client's ten-digit phone.
    const confirmed = await owner('SÍ');
    expect(confirmed.reply).toContain(CLIENT);
    const deposit = lastPush();
    expect(deposit?.input).toMatchObject({ amountCents: 1, phoneNumber: '6691234567' });

    // 3. The payer approves; Pey delivers the webhook; the owner hears about it.
    const depositTxn = pey().transactionIds().at(-1)!;
    pey().pay(depositTxn);
    const recorded = await peyWebhook({
      type: 'codi.pn.payment_received',
      transactionId: depositTxn,
      amount: 0.01,
      datePaid: Math.floor(Date.now() / 1000),
      concept: 'Anticipo Acrilicas',
    });
    expect(recorded).toEqual({ received: true, status: 'recorded' });
    // The owner first, then the client, with the real anticipo (not $0.01).
    expect(sent.at(-2)).toMatch(new RegExp(`✅ ${CLIENT} pagó \\$150\\. Lugar apartado`));
    expect(recipients.at(-2)).toBe(OWNER_PHONE);
    // "El jueves" depends on the real clock, so the date is matched loosely.
    expect(sent.at(-1)).toMatch(
      new RegExp(
        `^Hola ${CLIENT}: recibimos tu anticipo de \\$150\\. Tu cita de Acrílicas quedó apartada para jue \\d{1,2} \\w{3}, 5:00 pm\\. Te esperamos\\.$`
      )
    );
    expect(recipients.at(-1)).toBe(CLIENT_DESTINATION);

    // Pey retrying the same transaction (new delivery id) changes nothing.
    const again = await peyWebhook({
      type: 'codi.pn.payment_received',
      transactionId: depositTxn,
      amount: 0.01,
      datePaid: Math.floor(Date.now() / 1000),
      concept: 'Anticipo Acrilicas',
    });
    expect(again.status).toBe('duplicate');
    expect(sent.filter((text) => text.startsWith('✅'))).toHaveLength(1);
    expect(recipients.filter((to) => to === CLIENT_DESTINATION)).toHaveLength(1);

    // 4. Balance: computed in code, again behind a SÍ.
    const balance = await owner(`Cóbrale el resto a ${CLIENT}`);
    expect(balance.reply).toContain('$300');
    await owner('SÍ');
    expect(pey().calls.filter((call) => call.method === 'createPushCharge')).toHaveLength(2);

    // 5. This time the webhook is lost: the panel's polling finds the payment.
    const balanceTxn = pey().transactionIds().at(-1)!;
    pey().pay(balanceTxn);
    const state = await demoState();
    // The public panel runs as the demo business: the owner's client is
    // settled in the database but never shown there.
    expect(JSON.stringify(state)).not.toContain(CLIENT);
    const { db } = await import('../../db');
    const { commitments } = await import('../../db/schema');
    const { eq } = await import('drizzle-orm');
    const [settled] = await db.select().from(commitments).where(eq(commitments.clientName, CLIENT));
    expect(settled).toMatchObject({
      status: 'settled',
      paidAmountCents: 45000,
      totalAmountCents: 45000,
    });
    // The demo factory is wired too: polling confirms the balance to the client.
    expect(sent.at(-2)).toContain('Saldo liquidado');
    expect(sent.at(-1)).toMatch(
      new RegExp(
        `^Hola ${CLIENT}: recibimos tu pago de \\$300\\. Tu cita de Acrílicas del jue \\d{1,2} \\w{3}, 5:00 pm quedó liquidada\\. Gracias\\.$`
      )
    );
    expect(recipients.at(-1)).toBe(CLIENT_DESTINATION);
    expect(recipients.filter((to) => to === CLIENT_DESTINATION)).toHaveLength(2);

    // 6. Weekly summary.
    const summary = await owner('¿Cómo voy esta semana?');
    expect(summary.reply).toContain('Cobrado');

    // 7. A zero-deposit declaration: the client hears nothing until the
    // owner's SÍ. Then no charge, the owner reply first, and the client hears
    // her appointment is set, through the real RelayAgent.
    const pushesBefore = pey().calls.filter((call) => call.method === 'createPushCharge').length;
    const sentBefore = sent.length;
    const noDeposit = await owner(
      `${NO_DEPOSIT_CLIENT}, pedicure mañana a las 11, son 300, sin anticipo, cel 669 765 4321`
    );
    expect(noDeposit.reply).toContain('¿Le aviso a la clienta que su cita queda apartada? Responde SÍ.');
    expect(sent.slice(sentBefore)).toHaveLength(1);
    expect(recipients.at(-1)).toBe(OWNER_PHONE);
    expect(recipients).not.toContain(NO_DEPOSIT_DESTINATION);

    await owner('SÍ');
    expect(pey().calls.filter((call) => call.method === 'createPushCharge')).toHaveLength(pushesBefore);
    expect(sent.slice(sentBefore)).toHaveLength(3);
    expect(recipients.at(-2)).toBe(OWNER_PHONE);
    expect(sent.at(-2)).toContain(`Le aviso a ${NO_DEPOSIT_CLIENT} que su cita de Pedicure quedó apartada`);
    expect(sent.at(-1)).toMatch(
      new RegExp(
        `^Hola ${NO_DEPOSIT_CLIENT}: tu cita de Pedicure quedó apartada para \\S+ \\d{1,2} \\S+, 11:00 am\\. Te esperamos\\.$`
      )
    );
    expect(recipients.at(-1)).toBe(NO_DEPOSIT_DESTINATION);
    expect(recipients.filter((to) => to === NO_DEPOSIT_DESTINATION)).toHaveLength(1);

    // 8. A visitor pays the demo QR; the panel shows it.
    const { GET: getQr } = await import('../../app/api/demo/qr/route');
    const qr = await (await getQr()).json();
    expect(qr.amountCents).toBe(1);
    // The branch is cloned from `dev`, which may already hold the real demo
    // QR; either way the stored charge carries the id Pey's webhook sends.
    const demoQr = await new DrizzleChargeRepository(db).findDemoQr();
    const codiQrId = demoQr!.peyChargeId!;
    const qrPaid = await peyWebhook({
      type: 'codi.qr.payment_received',
      transactionId: `rehearsal-qr-${Date.now()}`,
      amount: 0.01,
      datePaid: Math.floor(Date.now() / 1000),
      concept: 'Demo Relay',
      codiQrId,
    });
    expect(qrPaid).toEqual({ received: true, status: 'recorded' });

    const panel = await demoState();
    expect(panel.payments[0]).toMatchObject({ amountCents: 1, demoQr: true });
    expect(JSON.stringify(panel)).not.toContain('6691234567');
    expect(JSON.stringify(panel)).not.toContain('6697654321');
    expect(JSON.stringify(panel)).not.toContain(NO_DEPOSIT_CLIENT);
  });
});
