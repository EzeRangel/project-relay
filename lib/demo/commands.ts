/**
 * The jury console's canonical commands. Plain data with no server imports,
 * so the public page can render the buttons from the same source the API
 * validates against.
 *
 * They talk about a client of their own, so "cancel" can never land on a
 * commitment the owner declared on WhatsApp.
 */
export const CONSOLE_CLIENT = 'Valeria Ruiz';

export type ConsoleCommandKey = 'declare' | 'summary' | 'cancel';

export const CONSOLE_COMMANDS: Record<ConsoleCommandKey, { label: string; text: string }> = {
  declare: {
    label: 'Registrar una cita',
    text: `${CONSOLE_CLIENT}, gelish mañana a las 11, son 350, que deje 100 de anticipo, su cel 5550001234.`,
  },
  summary: {
    label: '¿Cómo voy esta semana?',
    text: '¿Cómo voy esta semana?',
  },
  cancel: {
    label: 'Cancelar la cita',
    text: `${CONSOLE_CLIENT} canceló`,
  },
};

export function isConsoleCommand(value: unknown): value is ConsoleCommandKey {
  return typeof value === 'string' && Object.hasOwn(CONSOLE_COMMANDS, value);
}
