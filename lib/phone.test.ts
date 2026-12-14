import { describe, it, expect } from 'vitest';
import {
  digitsOnly,
  isMxWhatsAppSender,
  sameMxMobile,
  toMxInternational,
  toTenDigitPhone,
  toWhatsAppRecipient,
} from './phone';

describe('phone helpers', () => {
  it('keeps only the digits of a formatted number', () => {
    expect(digitsOnly('+52 555 010 9876')).toBe('525550109876');
    expect(digitsOnly('555-010-9876')).toBe('5550109876');
  });

  it('matches the same Mexican mobile in any of its forms', () => {
    expect(sameMxMobile('+525550109876', '5550109876')).toBe(true);
    expect(sameMxMobile('525550109876', '525550109876')).toBe(true);
    expect(sameMxMobile('5215550109876', '+52 555 010 9876')).toBe(true);
  });

  it('does not match different numbers', () => {
    expect(sameMxMobile('+525550109876', '5550109877')).toBe(false);
  });

  it('never matches a number from another country with the same last ten digits', () => {
    expect(sameMxMobile('915550109876', '525550109876')).toBe(false);
    expect(sameMxMobile('+1 555 010 9876', '5550109876')).toBe(false);
    expect(sameMxMobile('445550109876', '+525550109876')).toBe(false);
  });

  it('formats a recipient the way Kapso expects it', () => {
    expect(toWhatsAppRecipient('+52 555 010 9876')).toBe('525550109876');
  });

  it('never matches an empty or too-short number', () => {
    expect(sameMxMobile('', '5550109876')).toBe(false);
    expect(sameMxMobile('12345', '5550109876')).toBe(false);
    expect(sameMxMobile('', '')).toBe(false);
  });

  it('accepts only Mexican WhatsApp senders in international form', () => {
    expect(isMxWhatsAppSender('525550109876')).toBe(true);
    expect(isMxWhatsAppSender('5215550109876')).toBe(true);
    expect(isMxWhatsAppSender('5550109876')).toBe(false);
    expect(isMxWhatsAppSender('915550109876')).toBe(false);
    expect(isMxWhatsAppSender('15550109876')).toBe(false);
    expect(isMxWhatsAppSender('52555010987')).toBe(false);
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
