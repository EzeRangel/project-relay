import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyPeySignature } from './signature';

const SECRET = `whsec_${Buffer.from('relay-test-signing-key-24').toString('base64')}`;

function sign(rawBody: string, id: string, timestamp: string, secret = SECRET): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const digest = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  return `v1,${digest}`;
}

const rawBody = '{"amount":0.01,"type":"codi.pn.payment_received"}';
const id = 'msg_ae26e2c6aa763efee20ae22e72bd155508c15a487980289476b7147f69eb534b';
const timestamp = '1796417343';
const nowSeconds = 1796417343;

describe('verifyPeySignature', () => {
  it('accepts a signature produced with the same secret', () => {
    const result = verifyPeySignature({
      rawBody,
      id,
      timestamp,
      signatureHeader: sign(rawBody, id, timestamp),
      secret: SECRET,
      nowSeconds,
    });

    expect(result).toEqual({ valid: true });
  });

  it('rejects a tampered body', () => {
    const result = verifyPeySignature({
      rawBody: '{"amount":999.00,"type":"codi.pn.payment_received"}',
      id,
      timestamp,
      signatureHeader: sign(rawBody, id, timestamp),
      secret: SECRET,
      nowSeconds,
    });

    expect(result).toMatchObject({ valid: false, reason: 'signature_mismatch' });
  });

  it('rejects a signature made with a different secret', () => {
    const otherSecret = `whsec_${Buffer.from('another-signing-key-24b').toString('base64')}`;

    const result = verifyPeySignature({
      rawBody,
      id,
      timestamp,
      signatureHeader: sign(rawBody, id, timestamp, otherSecret),
      secret: SECRET,
      nowSeconds,
    });

    expect(result).toMatchObject({ valid: false, reason: 'signature_mismatch' });
  });

  it('rejects a timestamp outside the tolerance window', () => {
    const result = verifyPeySignature({
      rawBody,
      id,
      timestamp,
      signatureHeader: sign(rawBody, id, timestamp),
      secret: SECRET,
      nowSeconds: nowSeconds + 301,
    });

    expect(result).toMatchObject({ valid: false, reason: 'timestamp_out_of_tolerance' });
  });

  it('accepts when one of several signatures matches', () => {
    const valid = sign(rawBody, id, timestamp);
    const signatureHeader = `v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= ${valid}`;

    const result = verifyPeySignature({
      rawBody,
      id,
      timestamp,
      signatureHeader,
      secret: SECRET,
      nowSeconds,
    });

    expect(result).toEqual({ valid: true });
  });

  it('rejects an unknown signature version', () => {
    const result = verifyPeySignature({
      rawBody,
      id,
      timestamp,
      signatureHeader: 'v2,AAAA',
      secret: SECRET,
      nowSeconds,
    });

    expect(result).toMatchObject({ valid: false, reason: 'unsupported_signature_version' });
  });

  it('rejects a missing header', () => {
    const result = verifyPeySignature({
      rawBody,
      id,
      timestamp,
      signatureHeader: null,
      secret: SECRET,
      nowSeconds,
    });

    expect(result).toMatchObject({ valid: false, reason: 'missing_signature' });
  });
});
