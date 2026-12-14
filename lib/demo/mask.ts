/**
 * Hides phone numbers in text shown on the public demo, keeping the last four
 * digits: "su cel 669 123 4567" becomes "su cel ••• ••• 4567". Any run of ten
 * or more digits, with optional spaces, dots, dashes or parentheses between
 * them (and a leading "+"), counts as a phone.
 */
const PHONE_RUN = /\+?\(?\d(?:[\s.-]?\)?[\s.-]?\(?\d){9,}/g;

export function maskPhones(text: string): string {
  return text.replace(PHONE_RUN, (match) => {
    const digits = match.replace(/\D/g, '');
    return `••• ••• ${digits.slice(-4)}`;
  });
}
