import type { Metadata } from 'next';
import { CONSOLE_COMMANDS } from '../../lib/demo/commands';
import { DemoBoard } from './DemoBoard';

export const metadata: Metadata = {
  title: 'Relay · Demo en vivo',
  description:
    'Relay cobra anticipos por CoDi desde WhatsApp. Paga el QR de un centavo y mira cómo reacciona el panel.',
};

/**
 * The public demo. The shell is static; `DemoBoard` polls `/api/demo/state`
 * every two seconds and fetches the fixed QR once.
 */
export default function DemoPage() {
  const commands = Object.entries(CONSOLE_COMMANDS).map(([key, command]) => ({
    key,
    label: command.label,
    text: command.text,
  }));

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-8 sm:px-8">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-600">
          Hackatón México 2026 · Pey
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Relay: anticipos por CoDi desde WhatsApp
        </h1>
        <p className="max-w-3xl text-lg text-zinc-600 dark:text-zinc-400">
          La dueña de un salón le dicta la cita a Relay por WhatsApp. Relay calcula el anticipo, le pide
          un «SÍ» y manda el cobro CoDi con la API de Pey. Cuando la clienta paga, el lugar queda apartado.
        </p>
      </header>

      <DemoBoard commands={commands} />
    </main>
  );
}
