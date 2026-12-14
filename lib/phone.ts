/**
 * Phone helpers.
 *
 * WhatsApp identifies a person by their full international number without a
 * plus sign (`525550109876`), while the business stores client phones as ten
 * digits. Both forms are normalized to `52` + ten digits before comparing, so
 * a number from another country never matches a Mexican one just because its
 * last ten digits do.
 */

/** Keeps digits only: `+52 555 010 9876` becomes `525550109876`. */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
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

/**
 * True when both values are the same Mexican mobile, compared in full as
 * `52` + ten digits. Accepts the national, `52…`, `+52…` and legacy `521…`
 * forms; anything else (another country code, too few digits) never matches.
 */
export function sameMxMobile(a: string, b: string): boolean {
  const left = toMxInternational(a);
  return left !== null && left === toMxInternational(b);
}

/**
 * True when a WhatsApp sender id is a Mexican number in international form
 * (`52` or `521` + ten digits). WhatsApp always sends the country code, so a
 * bare ten-digit sender is another country's number, not a Mexican one.
 */
export function isMxWhatsAppSender(from: string): boolean {
  return /^521?\d{10}$/.test(digitsOnly(from));
}
