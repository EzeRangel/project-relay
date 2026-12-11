import { isConfirmation } from '../charges/service';
import { parseWhen } from './dates';
import { toTenDigitPhone } from '../phone';
import { capitalize } from './format';

/**
 * The deterministic command layer.
 *
 * The demo script is five owner messages: declare a commitment, "SÍ",
 * "Cóbrale el resto a Ana", "¿Cómo voy esta semana?" and "Ana canceló".
 * They are matched here, before the model, so the demo completes even when
 * Gemini is slow, wrong or down. Anything that does not match returns null
 * and goes to the model.
 */
export type Command =
  | {
      kind: 'declare';
      clientName: string;
      service: string;
      /** Wall time in the business timezone (ADR 0001). */
      scheduledAt: Date;
      totalCents: number;
      depositCents: number;
      clientPhone: string;
    }
  | { kind: 'confirm' }
  | { kind: 'reject' }
  | { kind: 'charge_balance'; clientName: string }
  | { kind: 'weekly_summary' }
  | { kind: 'cancel'; clientName: string };

const REJECTION = /^\s*(no|nel|mejor no)(?![\p{L}\p{N}])/iu;
const SUMMARY = /c[oó]mo\s+voy|resumen\s+(?:de\s+)?(?:la\s+|esta\s+)?semana/iu;
const BALANCE =
  /^\s*c[oó]br(?:a|ale|arle)\s+(?:el\s+|lo\s+)?(?:resto|saldo|que\s+falta|que\s+debe)\s+a\s+(.+?)[\s.!?]*$/iu;
const CANCELLED = /^\s*(.+?)\s+cancel[oó](?:\s+su\s+cita)?[\s.!]*$/iu;
const CANCEL = /^\s*cancela(?:r)?\s+(?:la\s+cita\s+de|a)\s+(.+?)[\s.!]*$/iu;
const CLIENT_NAME = /^[\p{L}][\p{L}'.-]*(?:\s+[\p{L}][\p{L}'.-]*){0,3}$/u;

const AMOUNT = String.raw`\$?\s*(\d[\d,]*(?:\.\d{1,2})?)`;
const TOTAL = new RegExp(String.raw`\b(?:son|total(?:\s+de)?|cuestan?)\s+${AMOUNT}`, 'iu');
const DEPOSIT_BEFORE = new RegExp(String.raw`(?:deje|anticipo\s+de)\s+${AMOUNT}`, 'iu');
const DEPOSIT_AFTER = new RegExp(String.raw`${AMOUNT}\s+de\s+anticipo`, 'iu');
const NO_DEPOSIT = /sin\s+anticipo/iu;
const PHONE =
  /(?:cel(?:ular)?|tel(?:[eé]fono)?|n[uú]mero|whats(?:app)?)\D{0,12}?((?:\d[\s.-]?){10,13})/iu;
const WHEN_START =
  /(?:^|\s)(hoy|pasado\s+ma[nñ]ana|ma[nñ]ana|(?:el|este|pr[oó]ximo)\s+(?:pr[oó]ximo\s+)?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)(?=\s|$)/iu;

/** Matches one of the demo commands, or returns null for the model. */
export function matchCommand(text: string, nowWall: Date): Command | null {
  if (isConfirmation(text)) return { kind: 'confirm' };
  if (REJECTION.test(text)) return { kind: 'reject' };
  if (SUMMARY.test(text)) return { kind: 'weekly_summary' };

  const balance = clientFrom(BALANCE, text);
  if (balance) return { kind: 'charge_balance', clientName: balance };

  const cancel = clientFrom(CANCEL, text) ?? clientFrom(CANCELLED, text);
  if (cancel) return { kind: 'cancel', clientName: cancel };

  return matchDeclaration(text, nowWall);
}

function clientFrom(pattern: RegExp, text: string): string | null {
  const name = text.match(pattern)?.[1]?.trim();
  return name && CLIENT_NAME.test(name) ? name : null;
}

/**
 * "Ana Gómez, acrílicas el jueves a las 5, son 450, que deje 150 de anticipo,
 * su cel 6691234567." Every field is required except the deposit; a
 * declaration missing any of them is left to the model, which asks for it.
 */
function matchDeclaration(text: string, nowWall: Date): Command | null {
  const segments = text.split(',').map((segment) => segment.trim());

  if (segments.length < 3) return null;

  const clientName = segments[0];
  if (!CLIENT_NAME.test(clientName)) return null;

  const serviceAndWhen = segments[1];
  const whenStart = serviceAndWhen.match(WHEN_START);
  if (!whenStart || whenStart.index === undefined || whenStart.index === 0) return null;

  const service = serviceAndWhen.slice(0, whenStart.index).trim();
  const scheduledAt = parseWhen(serviceAndWhen.slice(whenStart.index), nowWall);
  if (!service || !scheduledAt) return null;

  const totalCents = toCents(text.match(TOTAL)?.[1]);
  if (!totalCents) return null;

  let depositCents = 0;
  if (!NO_DEPOSIT.test(text)) {
    const deposit = text.match(DEPOSIT_BEFORE)?.[1] ?? text.match(DEPOSIT_AFTER)?.[1];
    depositCents = deposit ? (toCents(deposit) ?? 0) : 0;
  }
  if (depositCents > totalCents) return null;

  const phoneMatch = text.match(PHONE)?.[1];
  const clientPhone = phoneMatch ? toTenDigitPhone(phoneMatch) : null;
  if (!clientPhone) return null;

  return {
    kind: 'declare',
    clientName,
    service: capitalize(service),
    scheduledAt,
    totalCents,
    depositCents,
    clientPhone,
  };
}

function toCents(value: string | undefined): number | null {
  if (!value) return null;

  const pesos = Number(value.replace(/,/g, ''));
  return Number.isFinite(pesos) && pesos > 0 ? Math.round(pesos * 100) : null;
}
