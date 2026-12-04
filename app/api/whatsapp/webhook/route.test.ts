import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { POST } from './route';

const SECRET = 'kapso-route-test-secret';

function signedRequest(body: string, options: { signature?: string; event?: string } = {}) {
  const signature = options.signature ?? createHmac('sha256', SECRET).update(body).digest('hex');
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-webhook-signature': signature,
  };

  if (options.event) {
    headers['x-webhook-event'] = options.event;
  }

  return new Request('http://localhost:3000/api/whatsapp/webhook', {
    method: 'POST',
    headers,
    body,
  });
}

describe('POST /api/whatsapp/webhook', () => {
  beforeEach(() => {
    process.env.KAPSO_WEBHOOK_SECRET = SECRET;
  });

  afterEach(() => {
    delete process.env.KAPSO_WEBHOOK_SECRET;
    vi.restoreAllMocks();
  });

  it('rejects a request without a valid signature', async () => {
    const response = await POST(signedRequest('{"message":{}}', { signature: 'nope' }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Invalid signature' });
  });

  it('refuses to run when the secret is not configured', async () => {
    delete process.env.KAPSO_WEBHOOK_SECRET;

    const response = await POST(signedRequest('{}'));

    expect(response.status).toBe(500);
  });

  it('rejects a signed body that is not JSON', async () => {
    const response = await POST(signedRequest('not json'));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid JSON' });
  });

  it('acknowledges a delivery status without touching the database', async () => {
    const body = JSON.stringify({
      message: { id: 'wamid.1', type: 'text', to: '526674794283', kapso: { direction: 'outbound' } },
    });

    const response = await POST(signedRequest(body, { event: 'whatsapp.message.delivered' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ignored: 'not_a_message_event' });
  });
});
