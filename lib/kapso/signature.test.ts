import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyKapsoSignature } from './signature';

const SECRET = 'kapso-test-secret';

function sign(rawBody: string, secret = SECRET): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

const rawBody = '{"message":{"id":"wamid.123","type":"text"}}';

describe('verifyKapsoSignature', () => {
  it('accepts a signature produced with the same secret', () => {
    expect(
      verifyKapsoSignature({ rawBody, signature: sign(rawBody), secret: SECRET })
    ).toEqual({ valid: true });
  });

  it('rejects a tampered body', () => {
    expect(
      verifyKapsoSignature({
        rawBody: '{"message":{"id":"wamid.999","type":"text"}}',
        signature: sign(rawBody),
        secret: SECRET,
      })
    ).toMatchObject({ valid: false, reason: 'signature_mismatch' });
  });

  it('rejects a signature made with a different secret', () => {
    expect(
      verifyKapsoSignature({ rawBody, signature: sign(rawBody, 'other'), secret: SECRET })
    ).toMatchObject({ valid: false, reason: 'signature_mismatch' });
  });

  it('rejects a missing signature', () => {
    expect(
      verifyKapsoSignature({ rawBody, signature: null, secret: SECRET })
    ).toMatchObject({ valid: false, reason: 'missing_signature' });
  });

  it('rejects a missing secret instead of signing with an empty key', () => {
    expect(
      verifyKapsoSignature({ rawBody, signature: sign(rawBody), secret: '' })
    ).toMatchObject({ valid: false, reason: 'missing_secret' });
  });

  it('rejects a malformed signature of the wrong length', () => {
    expect(
      verifyKapsoSignature({ rawBody, signature: 'abc', secret: SECRET })
    ).toMatchObject({ valid: false, reason: 'signature_mismatch' });
  });
});
