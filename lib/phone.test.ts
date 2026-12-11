import { describe, it, expect } from 'vitest';
import {
  digitsOnly,
  lastTenDigits,
  samePhone,
  toMxInternational,
  toTenDigitPhone,
  toWhatsAppRecipient,
} from './phone';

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

describe('toMxInternational', () => {
  it.each([
    ['6692727289', '526692727289'],
    ['669 272 7289', '526692727289'],
    ['526692727289', '526692727289'],
    ['+52 669 272 7289', '526692727289'],
    ['5216692727289', '526692727289'],
  ])('composes the Kapso destination for %j', (input, expected) => {
    expect(toMxInternational(input)).toBe(expected);
  });

  it.each(['669272728', '', '123', '+1 669 272 7289', '16692727289'])(
    'returns null for %j instead of guessing a country code',
    (input) => {
      expect(toMxInternational(input)).toBeNull();
    },
  );
});

describe('toTenDigitPhone', () => {
  it.each([
    ['6691234567', '6691234567'],
    ['669 123 4567', '6691234567'],
    ['+52 669 123 4567', '6691234567'],
    ['5216691234567', '6691234567'],
  ])('normalizes %j', (input, expected) => {
    expect(toTenDigitPhone(input)).toBe(expected);
  });

  it.each(['123', '66912345', ''])('rejects %j', (input) => {
    expect(toTenDigitPhone(input)).toBeNull();
  });
});
