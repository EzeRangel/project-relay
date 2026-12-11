import { describe, it, expect } from 'vitest';
import { formatPesos, formatPhone, normalizeName } from './format';

describe('formatPesos', () => {
  it.each([
    [45000, '$450'],
    [1, '$0.01'],
    [125050, '$1,250.50'],
    [0, '$0'],
  ])('formats %i cents as %s', (cents, expected) => {
    expect(formatPesos(cents)).toBe(expected);
  });
});

describe('formatPhone', () => {
  it('groups a ten-digit phone', () => {
    expect(formatPhone('6691234567')).toBe('669 123 4567');
  });
});

describe('normalizeName', () => {
  it('ignores case and accents', () => {
    expect(normalizeName('  Ána GÓMEZ ')).toBe('ana gomez');
  });
});
