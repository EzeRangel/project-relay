import { createHash } from 'node:crypto';

/**
 * Structured logging.
 *
 * One JSON object per line so Vercel logs can be filtered by `event`. Phone
 * numbers never appear in plain text: `phoneTag` is a short hash that still
 * lets two lines about the same sender be correlated.
 */
export function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event, ...fields }));
}

/** A stable, non-reversible tag for a phone number. */
export function phoneTag(phone: string): string {
  return createHash('sha256').update(phone).digest('hex').slice(0, 8);
}
