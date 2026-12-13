/**
 * Spanish date phrases and wall-time helpers.
 *
 * Commitments store the business's local wall time in a `timestamp` column
 * (ADR 0001). In code that is a `Date` whose UTC fields hold the local time:
 * "jueves a las 5" becomes `2026-12-10T17:00:00Z`, meaning 17:00 in the salon.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

/** "de la mañana", "en la mañana", "por la mañana": a part of the day, not tomorrow. */
const MORNING = /\b(?:de|en|por) la manana\b/g;

const SHORT_WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** The wall time of `instant` in `timeZone`, as a UTC-encoded Date. */
export function toWallTime(instant: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);

  return new Date(
    Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  );
}

function stripAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function startOfDay(wall: Date): Date {
  return new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()));
}

/**
 * Reads "el jueves a las 5", "mañana a las 4 de la tarde", "hoy a las 6 pm".
 *
 * Needs both a day and a time; returns null otherwise. A bare hour from 1 to
 * 7 means the afternoon, which is when salons work. A weekday means its next
 * occurrence, including today if that time has not passed yet.
 */
export function parseWhen(text: string, nowWall: Date): Date | null {
  const normalized = stripAccents(text.toLowerCase());

  const time = parseTime(normalized);
  if (!time) {
    return null;
  }

  const today = startOfDay(nowWall);
  const withoutMorning = normalized.replace(MORNING, '');
  let day: Date | null = null;

  if (/\bpasado manana\b/.test(withoutMorning)) {
    day = new Date(today.getTime() + 2 * DAY_MS);
  } else if (/\bmanana\b/.test(withoutMorning)) {
    day = new Date(today.getTime() + DAY_MS);
  } else if (/\bhoy\b/.test(normalized)) {
    day = today;
  } else {
    const weekday = normalized.match(/\b(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/);

    if (weekday) {
      let offset = (WEEKDAYS[weekday[1]] - today.getUTCDay() + 7) % 7;
      const sameDayAt = today.getTime() + time.minutes * 60_000;

      if (offset === 0 && sameDayAt <= nowWall.getTime()) {
        offset = 7;
      }

      day = new Date(today.getTime() + offset * DAY_MS);
    }
  }

  return day ? new Date(day.getTime() + time.minutes * 60_000) : null;
}

function parseTime(normalized: string): { minutes: number } | null {
  const match = normalized.match(
    /\ba (?:las|la)\s+(\d{1,2})(?::(\d{2}))?\s*([ap]\.?\s?m\.?(?![a-z])|(?:de|en|por) la (?:manana|tarde|noche))?/
  );

  if (!match) {
    return null;
  }

  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  // "el viernes en la mañana a las 7": the part of the day may come first.
  const meridiem =
    match[3] ?? normalized.match(/\b(?:de|en|por) la (?:manana|tarde|noche)\b/)?.[0] ?? '';

  if (hour > 23 || minute > 59) {
    return null;
  }

  if (/^p\.?\s?m|tarde|noche/.test(meridiem)) {
    if (hour < 12) hour += 12;
  } else if (/^a\.?\s?m|manana/.test(meridiem)) {
    if (hour === 12) hour = 0;
  } else if (hour >= 1 && hour <= 7) {
    hour += 12;
  }

  return { minutes: hour * 60 + minute };
}

/** "jue 10 dic, 5:00 pm". */
export function formatWhen(wall: Date): string {
  const hour = wall.getUTCHours();
  const minute = String(wall.getUTCMinutes()).padStart(2, '0');
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const meridiem = hour < 12 ? 'am' : 'pm';
  const day = `${SHORT_WEEKDAYS[wall.getUTCDay()]} ${wall.getUTCDate()} ${SHORT_MONTHS[wall.getUTCMonth()]}`;

  return `${day}, ${hour12}:${minute} ${meridiem}`;
}

/** The Monday-to-Monday week that contains `wall`. */
export function weekRange(wall: Date): { start: Date; end: Date } {
  const today = startOfDay(wall);
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  const start = new Date(today.getTime() - sinceMonday * DAY_MS);
  return { start, end: new Date(start.getTime() + 7 * DAY_MS) };
}

/** "7–13 dic". */
export function formatWeek(range: { start: Date; end: Date }): string {
  const last = new Date(range.end.getTime() - DAY_MS);
  return `${range.start.getUTCDate()}–${last.getUTCDate()} ${SHORT_MONTHS[last.getUTCMonth()]}`;
}

/** Reads "2026-12-11T13:00" (the model's format) as a wall time. */
export function parseIsoWallTime(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);

  if (!match) {
    return null;
  }

  const [, year, month, day, hour, minute] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return Number.isNaN(date.getTime()) ? null : date;
}
