/**
 * Phone helpers.
 *
 * WhatsApp identifies a person by their full international number without a
 * plus sign (`526674794283`), while the business stores client phones as ten
 * digits. Comparing the last ten digits lets both forms refer to the same
 * person without guessing a country code.
 */

/** Keeps digits only: `+52 667 479 4283` becomes `526674794283`. */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** The ten-digit national number, dropping any country code. */
export function lastTenDigits(value: string): string {
  const digits = digitsOnly(value);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/** True when both values describe the same ten-digit number. */
export function samePhone(a: string, b: string): boolean {
  const left = lastTenDigits(a);
  return left.length === 10 && left === lastTenDigits(b);
}

/** The format Kapso expects in the `to` field. */
export function toWhatsAppRecipient(value: string): string {
  return digitsOnly(value);
}

/**
 * A Mexican mobile as the ten digits CoDi needs, dropping `52` or `521`.
 * Returns null for anything that is not a ten-digit number.
 */
export function toTenDigitPhone(value: string): string | null {
  const digits = digitsOnly(value);

  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('52')) return digits.slice(2);
  if (digits.length === 13 && digits.startsWith('521')) return digits.slice(3);

  return null;
}

/**
 * The Kapso destination for a Mexican mobile: `52` + ten digits.
 *
 * Accepts the stored national form, an international `52…` value, or the
 * legacy `521…` form, whose extra `1` is dropped. Returns null for anything
 * else and never guesses a country code. Nothing is persisted with `52`:
 * the country code is a channel concern.
 */
export function toMxInternational(value: string): string | null {
  const national = toTenDigitPhone(value);
  return national ? `52${national}` : null;
}
