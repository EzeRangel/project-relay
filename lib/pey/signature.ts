import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Result of checking a Pey webhook signature.
 *
 * `reason` is safe to log: it never contains the secret, the body, or the
 * signature itself.
 */
export type SignatureCheck = { valid: true } | { valid: false; reason: string };

export interface SignatureInput {
  /** The exact bytes Pey sent, before any parsing. */
  rawBody: string;
  /** `webhook-id` header. */
  id: string | null;
  /** `webhook-timestamp` header, as received. */
  timestamp: string | null;
  /** `webhook-signature` header, as received. */
  signatureHeader: string | null;
  /** `PEY_WEBHOOK_SECRET`, with or without the `whsec_` prefix. */
  secret: string;
  /** Current time in Unix seconds. Injectable for tests. */
  nowSeconds?: number;
  /** How far the timestamp may drift. Standard Webhooks recommends 5 minutes. */
  toleranceSeconds?: number;
}

const DEFAULT_TOLERANCE_SECONDS = 300;
const SIGNATURE_VERSION = 'v1';

/**
 * Verifies a Pey webhook signature using the Standard Webhooks scheme.
 *
 * The signed content is `{id}.{timestamp}.{rawBody}`, signed with HMAC-SHA256
 * and the base64-decoded secret. The header may carry several space-separated
 * signatures; any matching `v1` entry is enough.
 */
export function verifyPeySignature(input: SignatureInput): SignatureCheck {
  const {
    rawBody,
    id,
    timestamp,
    signatureHeader,
    secret,
    nowSeconds = Math.floor(Date.now() / 1000),
    toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
  } = input;

  if (!id) {
    return { valid: false, reason: 'missing_webhook_id' };
  }

  if (!timestamp) {
    return { valid: false, reason: 'missing_timestamp' };
  }

  if (!signatureHeader) {
    return { valid: false, reason: 'missing_signature' };
  }

  const timestampSeconds = Number(timestamp);

  if (!Number.isInteger(timestampSeconds)) {
    return { valid: false, reason: 'invalid_timestamp' };
  }

  if (Math.abs(nowSeconds - timestampSeconds) > toleranceSeconds) {
    return { valid: false, reason: 'timestamp_out_of_tolerance' };
  }

  const candidates = signatureHeader
    .split(' ')
    .map((entry) => entry.split(','))
    .filter((parts) => parts.length === 2);

  if (candidates.length === 0) {
    return { valid: false, reason: 'malformed_signature_header' };
  }

  if (!candidates.some(([version]) => version === SIGNATURE_VERSION)) {
    return { valid: false, reason: 'unsupported_signature_version' };
  }

  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');

  if (key.length === 0) {
    return { valid: false, reason: 'invalid_secret' };
  }

  const expected = createHmac('sha256', key)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest();

  for (const [version, signature] of candidates) {
    if (version !== SIGNATURE_VERSION) {
      continue;
    }

    const received = Buffer.from(signature, 'base64');

    if (received.length === expected.length && timingSafeEqual(received, expected)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: 'signature_mismatch' };
}
