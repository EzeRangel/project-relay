import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { POST } from './route';

const SECRET = `whsec_${Buffer.from('relay-pey-route-test-key-24').toString('base64')}`;

function sign(rawBody: string, id: string, timestamp: string): string {
  const key = Buffer.from(SECRET.replace(/^whsec_/, ''), 'base64');
  const digest = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  return `v1,${digest}`;
}

function signedRequest(
  body: string,
  options: { id?: string; timestamp?: string; signature?: string } = {}
) {
  const id = options.id ?? 'msg_route_test';
  const timestamp = options.timestamp ?? String(Math.floor(Date.now() / 1000));
  const signature = options.signature ?? sign(body, id, timestamp);

  return new Request('http://localhost:3000/api/pey/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'webhook-id': id,
      'webhook-timestamp': timestamp,
      'webhook-signature': signature,
    },
    body,
  });
}

describe('POST /api/pey/webhook', () => {
  beforeEach(() => {
    process.env.PEY_WEBHOOK_SECRET = SECRET;
  });

  afterEach(() => {
    delete process.env.PEY_WEBHOOK_SECRET;
  });

  it('rejects a request without a valid signature', async () => {
    const response = await POST(signedRequest('{"type":"codi.pn.payment_received"}', { signature: 'nope' }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Invalid signature' });
  });

  it('refuses to run when the secret is not configured', async () => {
    delete process.env.PEY_WEBHOOK_SECRET;

    const response = await POST(signedRequest('{}'));

    expect(response.status).toBe(500);
  });

  it('rejects a signed body that is not JSON', async () => {
    const response = await POST(signedRequest('not json'));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid JSON' });
  });

  it('acknowledges a signed event it does not process without touching the database', async () => {
    const body = JSON.stringify({ type: 'payment_link.status_updated', transactionId: 'txn-1' });

    const response = await POST(signedRequest(body));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ignored: 'unsupported_event' });
  });
});
