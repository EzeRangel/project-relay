import { describe, it, expect } from 'vitest';
import { formatWhen, parseWhen, toWallTime, weekRange } from './dates';

// Wall-time Dates: the UTC fields hold the business's local time (ADR 0001).
const wall = (iso: string) => new Date(`${iso}Z`);

// Monday, December 7, 2026, 10:00 in the business timezone.
const MONDAY_10AM = wall('2026-12-07T10:00:00');

describe('toWallTime', () => {
  it('converts an instant to the business wall time', () => {
    // 17:00 UTC is 10:00 in Mazatlán (UTC-7).
    expect(toWallTime(new Date('2026-12-07T17:00:00Z'), 'America/Mazatlan')).toEqual(MONDAY_10AM);
  });
});

describe('parseWhen', () => {
  it.each([
    ['el jueves a las 5', '2026-12-10T17:00:00'],
    ['jueves a las 5:30', '2026-12-10T17:30:00'],
    ['el próximo jueves a las 11', '2026-12-10T11:00:00'],
    ['este viernes a las 10 de la mañana', '2026-12-11T10:00:00'],
    ['mañana a las 4 de la tarde', '2026-12-08T16:00:00'],
    ['hoy a las 6 pm', '2026-12-07T18:00:00'],
    ['pasado mañana a las 9 am', '2026-12-09T09:00:00'],
    ['el miercoles a las 17', '2026-12-09T17:00:00'],
    ['el sábado a las 12', '2026-12-12T12:00:00'],
    ['el viernes en la mañana a las 10', '2026-12-11T10:00:00'],
    ['el viernes por la mañana a las 10', '2026-12-11T10:00:00'],
    ['el jueves a las 7 en la mañana', '2026-12-10T07:00:00'],
    ['mañana en la mañana a las 9', '2026-12-08T09:00:00'],
    ['hoy en la noche a las 8', '2026-12-07T20:00:00'],
    ['el jueves a las 8 p. m.', '2026-12-10T20:00:00'],
    ['el jueves a las 11 a. m.', '2026-12-10T11:00:00'],
  ])('reads %j', (text, expected) => {
    expect(parseWhen(text, MONDAY_10AM)).toEqual(wall(expected));
  });

  it('moves a weekday to next week when that time already passed today', () => {
    expect(parseWhen('el lunes a las 9', MONDAY_10AM)).toEqual(wall('2026-12-14T09:00:00'));
    expect(parseWhen('el lunes a las 5', MONDAY_10AM)).toEqual(wall('2026-12-07T17:00:00'));
  });

  it('returns null without a day or a time', () => {
    expect(parseWhen('acrílicas', MONDAY_10AM)).toBeNull();
    expect(parseWhen('el jueves', MONDAY_10AM)).toBeNull();
    expect(parseWhen('a las 5', MONDAY_10AM)).toBeNull();
  });
});

describe('formatWhen', () => {
  it('formats a wall time for WhatsApp', () => {
    expect(formatWhen(wall('2026-12-10T17:00:00'))).toBe('jue 10 dic, 5:00 pm');
    expect(formatWhen(wall('2026-12-11T09:30:00'))).toBe('vie 11 dic, 9:30 am');
    expect(formatWhen(wall('2026-12-12T12:00:00'))).toBe('sáb 12 dic, 12:00 pm');
  });
});

describe('weekRange', () => {
  it('spans Monday to the next Monday', () => {
    expect(weekRange(wall('2026-12-10T17:00:00'))).toEqual({
      start: wall('2026-12-07T00:00:00'),
      end: wall('2026-12-14T00:00:00'),
    });
    expect(weekRange(wall('2026-12-13T23:00:00')).start).toEqual(wall('2026-12-07T00:00:00'));
  });
});
