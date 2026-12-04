import { describe, it, expect } from 'vitest';
import { digitsOnly, lastTenDigits, samePhone, toWhatsAppRecipient } from './phone';

describe('phone helpers', () => {
  it('keeps only the digits of a formatted number', () => {
    expect(digitsOnly('+52 667 479 4283')).toBe('526674794283');
    expect(digitsOnly('667-479-4283')).toBe('6674794283');
  });

  it('returns the last ten digits of a number with a country code', () => {
    expect(lastTenDigits('+526674794283')).toBe('6674794283');
    expect(lastTenDigits('6674794283')).toBe('6674794283');
  });

  it('matches the same number written with and without a country code', () => {
    expect(samePhone('+526674794283', '6674794283')).toBe(true);
    expect(samePhone('526674794283', '526674794283')).toBe(true);
  });

  it('does not match different numbers', () => {
    expect(samePhone('+526674794283', '6674794284')).toBe(false);
  });

  it('formats a recipient the way Kapso expects it', () => {
    expect(toWhatsAppRecipient('+52 667 479 4283')).toBe('526674794283');
  });

  it('never matches an empty or too-short number', () => {
    expect(samePhone('', '6674794283')).toBe(false);
    expect(samePhone('12345', '6674794283')).toBe(false);
  });
});
