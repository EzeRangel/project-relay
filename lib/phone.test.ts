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
    expect(digitsOnly('+52 555 010 9876')).toBe('525550109876');
    expect(digitsOnly('555-010-9876')).toBe('5550109876');
  });

  it('returns the last ten digits of a number with a country code', () => {
    expect(lastTenDigits('+525550109876')).toBe('5550109876');
    expect(lastTenDigits('5550109876')).toBe('5550109876');
  });

  it('matches the same number written with and without a country code', () => {
    expect(samePhone('+525550109876', '5550109876')).toBe(true);
    expect(samePhone('525550109876', '525550109876')).toBe(true);
  });

  it('does not match different numbers', () => {
    expect(samePhone('+525550109876', '5550109877')).toBe(false);
  });

  it('formats a recipient the way Kapso expects it', () => {
    expect(toWhatsAppRecipient('+52 555 010 9876')).toBe('525550109876');
  });

  it('never matches an empty or too-short number', () => {
    expect(samePhone('', '5550109876')).toBe(false);
    expect(samePhone('12345', '5550109876')).toBe(false);
  });
});

describe('toMxInternational', () => {
  it.each([
    ['5550101234', '525550101234'],
    ['555 010 1234', '525550101234'],
    ['525550101234', '525550101234'],
    ['+52 555 010 1234', '525550101234'],
    ['5215550101234', '525550101234'],
  ])('composes the Kapso destination for %j', (input, expected) => {
    expect(toMxInternational(input)).toBe(expected);
  });

  it.each(['555010123', '', '123', '+1 555 010 1234', '15550101234'])(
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
