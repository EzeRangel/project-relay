import { describe, expect, it } from 'vitest';
import { maskPhones } from './mask';

describe('maskPhones', () => {
  it('keeps only the last four digits of a phone number', () => {
    expect(maskPhones('su cel 6691234567.')).toBe('su cel ••• ••• 4567.');
    expect(maskPhones('su cel 669 123 4567')).toBe('su cel ••• ••• 4567');
    expect(maskPhones('al 669-123-4567')).toBe('al ••• ••• 4567');
    expect(maskPhones('+52 1 555 010 9876')).toBe('••• ••• 9876');
    expect(maskPhones('al (555) 010-9876')).toBe('al ••• ••• 9876');
    expect(maskPhones('+52 (555) 010 98 76')).toBe('••• ••• 9876');
  });

  it('leaves amounts, dates and folios short enough to not be phones alone', () => {
    expect(maskPhones('son 450, que deje 150 el jueves a las 5')).toBe(
      'son 450, que deje 150 el jueves a las 5'
    );
    expect(maskPhones('✅ Ana pagó $150.')).toBe('✅ Ana pagó $150.');
  });
});
