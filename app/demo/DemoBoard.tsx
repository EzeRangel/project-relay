'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatPesos } from '../../lib/agent/format';
import type { DemoState } from '../../lib/demo/service';

const POLL_MS = 2_000;
const FLASH_MS = 6_000;

interface ConsoleCommand {
  key: string;
  label: string;
  text: string;
}

interface DemoQr {
  amountCents: number;
  concept: string;
  qrString: string;
  qrImage: string | null;
}

type CommitmentStatus = DemoState['commitments'][number]['status'];

const STATUS: Record<CommitmentStatus, { label: string; bar: string; badge: string }> = {
  draft: { label: 'Por cobrar anticipo', bar: 'bg-zinc-400', badge: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' },
  awaiting_deposit: { label: 'Esperando anticipo', bar: 'bg-amber-500', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  confirmed: { label: 'Anticipo pagado', bar: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  completed: { label: 'Falta el saldo', bar: 'bg-sky-500', badge: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  settled: { label: 'Liquidada', bar: 'bg-emerald-700', badge: 'bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-200' },
  cancelled: { label: 'Cancelada', bar: 'bg-rose-400', badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' },
};

const METHOD: Record<DemoState['charges'][number]['method'], string> = {
  codi_pn: 'Push CoDi',
  codi_qr: 'QR CoDi',
  link: 'Link de pago',
};

const CHARGE_STATUS: Record<DemoState['charges'][number]['status'], string> = {
  pending: 'pendiente',
  paid: 'pagado',
  expired: 'venció',
  failed: 'falló',
};

const time = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const shortTime = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * The live panel. Polls the state every two seconds while the tab is
 * visible, highlights payments that arrive after the page loaded, and runs
 * the jury console.
 */
export function DemoBoard({ commands }: { commands: ConsoleCommand[] }) {
  const [state, setState] = useState<DemoState | null>(null);
  const [offline, setOffline] = useState(false);
  const [fresh, setFresh] = useState<Set<number>>(() => new Set());
  const seen = useRef<Set<number> | null>(null);
  const flashTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timers = flashTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const applyState = useCallback((next: DemoState) => {
    const ids = next.payments.map((payment) => payment.id);

    if (seen.current) {
      const arrived = ids.filter((id) => !seen.current!.has(id));

      if (arrived.length > 0) {
        setFresh((current) => new Set([...current, ...arrived]));
        const timer = setTimeout(() => {
          flashTimers.current.delete(timer);
          setFresh((current) => {
            const remaining = new Set(current);
            arrived.forEach((id) => remaining.delete(id));
            return remaining;
          });
        }, FLASH_MS);
        flashTimers.current.add(timer);
      }
    }

    seen.current = new Set(ids);
    setState(next);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let stopped = false;

    async function poll() {
      if (document.visibilityState === 'visible') {
        controller = new AbortController();

        try {
          const response = await fetch('/api/demo/state', { cache: 'no-store', signal: controller.signal });
          if (!response.ok) throw new Error(String(response.status));
          applyState((await response.json()) as DemoState);
          setOffline(false);
        } catch (error) {
          if ((error as Error).name !== 'AbortError') setOffline(true);
        }
      }

      if (!stopped) timer = setTimeout(poll, POLL_MS);
    }

    poll();

    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [applyState]);

  const latestFresh = state?.payments.find((payment) => fresh.has(payment.id));

  return (
    <div className="flex flex-col gap-8">
      {offline && (
        <p role="status" className="rounded-lg bg-amber-50 px-4 py-2 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Reconectando con el servidor…
        </p>
      )}

      {latestFresh && (
        <div role="status" aria-live="polite" className="paid-flash rounded-2xl bg-emerald-600 px-6 py-4 text-xl font-semibold text-white shadow-lg">
          ✅ Pago recibido · {formatPesos(latestFresh.amountCents)} · {time.format(new Date(latestFresh.datePaid))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <OwnerChat conversation={state?.conversation ?? null} />
        <Commitments commitments={state?.commitments ?? null} />
        <LiveCharge state={state} fresh={fresh} />
      </div>

      <JuryConsole commands={commands} />

      <Footer summary={state?.summary ?? null} />
    </div>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        {subtitle && <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function OwnerChat({ conversation }: { conversation: DemoState['conversation'] | null }) {
  const end = useRef<HTMLDivElement>(null);
  const last = conversation?.at(-1)?.id;

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [last]);

  return (
    <Panel title="1 · WhatsApp del dueño" subtitle="La conversación real con Relay">
      <div className="flex max-h-[28rem] flex-col gap-2 overflow-y-auto rounded-xl bg-[#efeae2] p-3 dark:bg-zinc-900">
        {conversation === null && <Placeholder>Cargando…</Placeholder>}
        {conversation?.length === 0 && <Placeholder>Todavía no hay mensajes.</Placeholder>}
        {conversation?.map((message) => (
          <div
            key={message.id}
            className={`max-w-[85%] whitespace-pre-line rounded-lg px-3 py-2 text-[15px] leading-snug shadow-sm ${
              message.from === 'owner'
                ? 'self-end bg-[#d9fdd3] text-zinc-900 dark:bg-emerald-900 dark:text-emerald-50'
                : 'self-start bg-white text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
            }`}
          >
            {message.text}
            <span className="ml-2 align-bottom text-[11px] text-zinc-500 dark:text-zinc-400">
              {shortTime.format(new Date(message.at))}
            </span>
          </div>
        ))}
        <div ref={end} />
      </div>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        El número de prueba de WhatsApp (sandbox de Kapso) solo le puede escribir a un teléfono: el del dueño. Por eso
        aquí ves su conversación y, abajo, una consola que repite sus comandos contra el mismo backend.
      </p>
    </Panel>
  );
}

function Commitments({ commitments }: { commitments: DemoState['commitments'] | null }) {
  return (
    <Panel title="2 · Citas con anticipo" subtitle="La barra se llena con cada pago">
      {commitments === null && <Placeholder>Cargando…</Placeholder>}
      {commitments?.length === 0 && <Placeholder>Sin citas registradas.</Placeholder>}
      <ul className="flex flex-col gap-3">
        {commitments?.map((commitment) => {
          const status = STATUS[commitment.status];
          const paid = Math.min(commitment.paidCents / Math.max(commitment.totalCents, 1), 1);
          const deposit = commitment.depositCents / Math.max(commitment.totalCents, 1);

          return (
            <li key={commitment.id} className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className={`font-semibold ${commitment.status === 'cancelled' ? 'line-through opacity-60' : ''}`}>
                    {commitment.clientName}
                  </p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {commitment.service} · {commitment.when}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${status.badge}`}>
                  {status.label}
                </span>
              </div>
              <div
                className="relative mt-3 h-3 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={commitment.totalCents}
                aria-valuenow={commitment.paidCents}
                aria-label={`Pagado ${formatPesos(commitment.paidCents)} de ${formatPesos(commitment.totalCents)}`}
              >
                <div className={`h-full transition-all duration-700 ${status.bar}`} style={{ width: `${paid * 100}%` }} />
                {deposit > 0 && deposit < 1 && (
                  <div className="absolute inset-y-0 w-0.5 bg-zinc-900/40 dark:bg-white/40" style={{ left: `${deposit * 100}%` }} />
                )}
              </div>
              <p className="mt-1 text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
                {formatPesos(commitment.paidCents)} de {formatPesos(commitment.totalCents)} · anticipo{' '}
                {formatPesos(commitment.depositCents)}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function LiveCharge({ state, fresh }: { state: DemoState | null; fresh: Set<number> }) {
  const [qr, setQr] = useState<DemoQr | null>(null);
  const [qrFailed, setQrFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/demo/qr', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<DemoQr>;
      })
      .then(setQr)
      .catch((error: Error) => {
        if (error.name !== 'AbortError') setQrFailed(true);
      });

    return () => controller.abort();
  }, []);

  return (
    <Panel title="3 · Cobro en vivo" subtitle="Págalo tú: es un cobro CoDi real de un centavo">
      <div className="flex flex-col items-center gap-2 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-900">
        {qr?.qrImage ? (
          // A base64 PNG from Pey: there is nothing for next/image to optimize.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`data:image/png;base64,${qr.qrImage}`}
            alt={`QR CoDi de ${formatPesos(qr.amountCents)}: ${qr.concept}`}
            width={224}
            height={224}
            className="h-56 w-56 rounded-lg bg-white p-2"
          />
        ) : qr ? (
          <code className="max-w-full break-all rounded bg-white p-2 text-xs dark:bg-zinc-800">{qr.qrString}</code>
        ) : (
          <div className="flex h-56 w-56 items-center justify-center rounded-lg bg-white text-sm text-zinc-500 dark:bg-zinc-800">
            {qrFailed ? 'El QR no está disponible ahora.' : 'Generando QR…'}
          </div>
        )}
        <p className="text-lg font-semibold tabular-nums">
          {formatPesos(qr?.amountCents ?? 1)} MXN · {qr?.concept ?? 'Demo Relay'}
        </p>
        <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
          Escanéalo desde la app de tu banco con CoDi. Pey no tiene sandbox, así que el cobro es real; el panel muestra tu
          pago en segundos.
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">Pagos recibidos</h3>
        {state === null && <Placeholder>Cargando…</Placeholder>}
        {state?.payments.length === 0 && <Placeholder>Aún no llega ningún pago.</Placeholder>}
        <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto" aria-live="polite">
          {state?.payments.map((payment) => (
            <li
              key={payment.id}
              className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm tabular-nums ${
                fresh.has(payment.id) ? 'paid-flash bg-emerald-100 dark:bg-emerald-900' : 'bg-zinc-50 dark:bg-zinc-900'
              }`}
            >
              <span>
                Pago recibido · <strong>{formatPesos(payment.amountCents)}</strong>
                {payment.clientName ? ` · ${payment.clientName}` : payment.demoQr ? ' · QR de la demo' : ''}
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {time.format(new Date(payment.datePaid))}
                {payment.source === 'polling' ? ' · consulta' : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {state && state.charges.some((charge) => charge.method !== 'codi_qr') && (
        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">Cobros enviados</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {state.charges
              .filter((charge) => charge.method !== 'codi_qr')
              .map((charge) => (
                <li key={charge.id} className="flex justify-between gap-2 tabular-nums">
                  <span>
                    {METHOD[charge.method]} · {charge.clientName ?? charge.concept} · {formatPesos(charge.amountCents)}
                    {charge.chargedAmountCents !== charge.amountCents && (
                      <span className="text-zinc-500"> (se cobró {formatPesos(charge.chargedAmountCents)})</span>
                    )}
                  </span>
                  <span className="text-zinc-500">
                    {CHARGE_STATUS[charge.status]} · {shortTime.format(new Date(charge.createdAt))}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

interface ConsoleEntry {
  id: number;
  text: string;
  reply: string;
}

function JuryConsole({ commands }: { commands: ConsoleCommand[] }) {
  const [entries, setEntries] = useState<ConsoleEntry[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(0);

  async function run(command: ConsoleCommand) {
    setRunning(command.key);
    setError(null);

    try {
      const response = await fetch('/api/demo/command', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ command: command.key }),
      });
      const body = (await response.json()) as { text?: string; reply?: string; error?: string };

      if (!response.ok) {
        setError(body.error ?? 'No se pudo ejecutar el comando.');
        return;
      }

      nextId.current += 1;
      const entry = { id: nextId.current, text: body.text ?? command.text, reply: body.reply ?? '' };
      setEntries((current) => [entry, ...current].slice(0, 6));
    } catch {
      setError('No se pudo ejecutar el comando.');
    } finally {
      setRunning(null);
    }
  }

  return (
    <Panel
      title="Consola del jurado"
      subtitle="Escribe como el dueño, contra el mismo backend. Las respuestas aparecen aquí, no en WhatsApp."
    >
      <div className="flex flex-wrap gap-3">
        {commands.map((command) => (
          <button
            key={command.key}
            type="button"
            onClick={() => run(command)}
            disabled={running !== null}
            title={command.text}
            className="rounded-full bg-zinc-900 px-5 py-2.5 font-medium text-white transition hover:bg-zinc-700 disabled:cursor-wait disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {running === command.key ? 'Enviando…' : command.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        La consola nunca manda cobros: solo el «SÍ» del dueño en WhatsApp dispara un cobro CoDi. Por eso la cita que
        registra queda esperando el anticipo.
      </p>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <ul className="flex flex-col gap-3">
        {entries.map((entry) => (
          <li key={entry.id} className="grid gap-2 sm:grid-cols-2">
            <p className="whitespace-pre-line rounded-lg bg-[#d9fdd3] px-3 py-2 text-zinc-900 dark:bg-emerald-900 dark:text-emerald-50">
              {entry.text}
            </p>
            <p className="whitespace-pre-line rounded-lg bg-zinc-100 px-3 py-2 dark:bg-zinc-800">{entry.reply}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Footer({ summary }: { summary: DemoState['summary'] | null }) {
  const items = [
    { label: 'Cobrado esta semana', value: summary ? formatPesos(summary.collectedCents) : '—' },
    { label: 'Por cobrar', value: summary ? formatPesos(summary.pendingCents) : '—' },
    { label: 'Faltas evitadas', value: summary ? String(summary.avoidedNoShows) : '—' },
  ];

  return (
    <footer className="grid gap-4 rounded-2xl bg-zinc-900 p-6 text-white sm:grid-cols-3 dark:bg-zinc-100 dark:text-zinc-900">
      {items.map((item) => (
        <div key={item.label}>
          <p className="text-sm uppercase tracking-wide opacity-70">{item.label}</p>
          <p className="text-3xl font-bold tabular-nums">{item.value}</p>
        </div>
      ))}
    </footer>
  );
}

function Placeholder({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-zinc-500 dark:text-zinc-400">{children}</p>;
}
