import { digitsOnly } from '../phone';

/** "$450", "$0.01", "$1,250.50". Whole pesos drop the decimals. */
export function formatPesos(cents: number): string {
  const pesos = cents / 100;
  const decimals = Number.isInteger(pesos) ? 0 : 2;

  return `$${pesos.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/** "669 123 4567". */
export function formatPhone(tenDigits: string): string {
  return `${tenDigits.slice(0, 3)} ${tenDigits.slice(3, 6)} ${tenDigits.slice(6)}`;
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

/** Lowercase, no accents, single spaces: for matching client names. */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** "acrílicas" → "Acrílicas". */
export function capitalize(text: string): string {
  const trimmed = text.trim();
  return trimmed.charAt(0).toLocaleUpperCase('es-MX') + trimmed.slice(1);
}
