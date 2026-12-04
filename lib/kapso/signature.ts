import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Result of checking a Kapso webhook signature.
 *
 * `reason` is safe to log: it never contains the secret, the body, or the
 * signature itself.
 */
export type KapsoSignatureCheck = { valid: true } | { valid: false; reason: string };

export interface KapsoSignatureInput {
  /** The exact bytes Kapso sent, before any parsing. */
  rawBody: string;
  /** `X-Webhook-Signature` header, as received. */
  signature: string | null;
  /** `KAPSO_WEBHOOK_SECRET`, the webhook `secret_key` from the dashboard. */
  secret: string;
}

/**
 * Verifies a Kapso webhook signature.
 *
 * Kapso signs the raw JSON body with HMAC-SHA256 and sends the hex digest in
 * `X-Webhook-Signature`. It signs the body only: unlike Standard Webhooks
 * there is no timestamp or id in the signed content.
 */
export function verifyKapsoSignature(input: KapsoSignatureInput): KapsoSignatureCheck {
  const { rawBody, signature, secret } = input;

  if (!secret) {
    return { valid: false, reason: 'missing_secret' };
  }

  if (!signature) {
    return { valid: false, reason: 'missing_signature' };
  }

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const received = Buffer.from(signature, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');

  if (received.length !== expectedBuffer.length) {
    return { valid: false, reason: 'signature_mismatch' };
  }

  if (!timingSafeEqual(received, expectedBuffer)) {
    return { valid: false, reason: 'signature_mismatch' };
  }

  return { valid: true };
}
