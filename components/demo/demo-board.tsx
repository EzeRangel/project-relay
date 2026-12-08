"use client";

import { Commitments, OwnerChat, Payments, Summary } from "./live-panel";
import { DemoSteps } from "./steps";
import { useConsole, type ConsoleCommand } from "./use-console";
import { useDemoQr } from "./use-demo-qr";
import { useDemoState } from "./use-demo-state";

/**
 * La demo pública: un recorrido de tres pasos arriba y, abajo, el panel en
 * vivo del negocio con los mismos datos.
 */
export function DemoBoard({
  commands,
  consoleClient,
}: {
  commands: ConsoleCommand[];
  consoleClient: string;
}) {
  const { state, offline, fresh, arrivals } = useDemoState();
  const { qr, failed } = useDemoQr();
  const chat = useConsole();

  return (
    <div className="flex flex-col gap-16 sm:gap-20">
      {offline && (
        <p
          role="status"
          className="rounded-md bg-arcilla-soft px-4 py-2 text-body text-arcilla-text"
        >
          Reconectando con el servidor…
        </p>
      )}

      <section aria-labelledby="pasos" className="flex flex-col gap-6">
        <h2 id="pasos" className="text-display-l">
          Pruébalo en tres pasos.
        </h2>
        <DemoSteps
          commands={commands}
          exchanges={chat.exchanges}
          running={chat.running}
          error={chat.error}
          run={chat.run}
          state={state}
          qr={qr}
          qrFailed={failed}
          arrivals={arrivals}
          fresh={fresh}
          consoleClient={consoleClient}
        />
      </section>

      <section aria-labelledby="panel" className="flex flex-col gap-6">
        <div className="flex max-w-[680px] flex-col gap-2">
          <h2 id="panel" className="text-display-l">
            Panel del negocio.
          </h2>
          <p className="text-body-l text-ink-muted">
            Lo que ve el negocio, con los datos reales de la demo. Se actualiza
            cada dos segundos.
          </p>
        </div>
        <Summary summary={state?.summary ?? null} />
        <div className="grid gap-4 lg:grid-cols-3">
          <Commitments commitments={state?.commitments ?? null} />
          <Payments state={state} fresh={fresh} />
          <OwnerChat conversation={state?.conversation ?? null} />
        </div>
      </section>
    </div>
  );
}
