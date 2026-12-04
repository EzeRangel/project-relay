import { NextResponse } from 'next/server';
import { verifyPeySignature } from '../../../../lib/pey/signature';

/**
 * Temporary capture endpoint for Pey webhooks.
 *
 * Its only job is to record the real payload shape and the signature headers
 * so the production handler (Phase 5) is built against observed data instead
 * of assumptions. It does not verify signatures yet and persists nothing.
 *
 * The payer's CLABE arrives inside `metadata` and must never be stored
 * (hackathon rules §8.6), so it is redacted before logging.
 */
const SENSITIVE_KEYS = new Set(['clabe', 'trackingKey']);

function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, inner]) => [
        key,
        SENSITIVE_KEYS.has(key) ? `[redacted ${String(inner).length} chars]` : redact(inner),
      ]),
    );
  }

  return value;
}

export async function POST(request: Request) {
  const raw = await request.text();

  const headers = {
    'webhook-id': request.headers.get('webhook-id'),
    'webhook-timestamp': request.headers.get('webhook-timestamp'),
    'webhook-signature': request.headers.get('webhook-signature'),
    'content-type': request.headers.get('content-type'),
    'user-agent': request.headers.get('user-agent'),
  };

  const signature = verifyPeySignature({
    rawBody: raw,
    id: headers['webhook-id'],
    timestamp: headers['webhook-timestamp'],
    signatureHeader: headers['webhook-signature'],
    secret: process.env.PEY_WEBHOOK_SECRET ?? '',
  });

  let body: unknown = raw;

  try {
    body = redact(JSON.parse(raw));
  } catch {
    // Not JSON: keep the raw text so the shape is still visible.
  }

  console.log('[pey-webhook-capture]', JSON.stringify({ signature, headers, body }));

  return NextResponse.json({ ok: true });
}
