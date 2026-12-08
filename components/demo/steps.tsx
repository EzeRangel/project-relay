"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { ChatBubble } from "@/components/ui/chat-bubble";
import { PaidIcon } from "@/components/ui/payment-notification";
import { PaymentRequest } from "@/components/ui/payment-request";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import type { DemoState } from "@/lib/demo/service";
import { clock, formatAmount, withoutEmoji } from "./format";
import type { ConsoleCommand, ConsoleExchange } from "./use-console";
import type { DemoQr } from "./use-demo-qr";

function Step({
  number,
  title,
  done,
  children,
  visual,
}: {
  number: number;
  title: string;
  done?: boolean;
  children: React.ReactNode;
  visual: React.ReactNode;
}) {
  return (
    <li className="grid gap-6 rounded-md border border-line bg-surface p-5 sm:p-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8">
      <div className="flex flex-col items-start gap-3">
        <div className="flex items-center gap-2.5">
          <p className="text-label uppercase text-vino-text">Paso {number}</p>
          {done && <StatusBadge status="paid">Listo</StatusBadge>}
        </div>
        <h3 className="text-title">{title}</h3>
        {children}
      </div>
      <div className="flex min-h-[180px] flex-col justify-center gap-3 rounded-md bg-crema p-4 sm:p-5">
        {visual}
      </div>
    </li>
  );
}

function Body({ children }: { children: React.ReactNode }) {
  return <p className="text-body text-ink-muted">{children}</p>;
}

interface StepsProps {
  commands: ConsoleCommand[];
  exchanges: ConsoleExchange[];
  running: string | null;
  error: string | null;
  run: (command: ConsoleCommand) => void;
  state: DemoState | null;
  qr: DemoQr | null;
  qrFailed: boolean;
  arrivals: DemoState["payments"];
  fresh: Set<number>;
  consoleClient: string;
}

export function DemoSteps({
  commands,
  exchanges,
  running,
  error,
  run,
  state,
  qr,
  qrFailed,
  arrivals,
  fresh,
  consoleClient,
}: StepsProps) {
  const declare = commands.find((command) => command.key === "declare");
  const others = commands.filter((command) => command.key !== "declare");
  const declared = exchanges.some((exchange) => exchange.key === "declare");
  const thread = [...exchanges].reverse();

  const consoleCommitment = state?.commitments.find(
    (commitment) =>
      commitment.clientName === consoleClient &&
      commitment.status !== "cancelled",
  );

  const paid = arrivals[0];

  return (
    <ol className="flex flex-col gap-4">
      <Step
        number={1}
        title="Registra una cita como lo haría el negocio."
        done={declared}
        visual={
          <div className="flex flex-col gap-2.5" aria-live="polite">
            {thread.length === 0 && declare && (
              <ChatBubble from="business">{declare.text}</ChatBubble>
            )}
            {thread.map((exchange) => (
              <React.Fragment key={exchange.id}>
                <ChatBubble from="business">{exchange.text}</ChatBubble>
                <ChatBubble from="relay">{withoutEmoji(exchange.reply)}</ChatBubble>
              </React.Fragment>
            ))}
          </div>
        }
      >
        <Body>
          El negocio le escribe a Relay en WhatsApp como se lo escribiría a su
          asistente. Relay entiende el mensaje, anota la cita y calcula el
          anticipo.
        </Body>
        {declare && (
          <Button
            onClick={() => run(declare)}
            disabled={running !== null}
            data-pending={running === declare.key ? "" : undefined}
          >
            {running === declare.key ? "Enviando…" : "Enviar el mensaje a Relay"}
          </Button>
        )}
        {declared && others.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-label font-normal text-ink-muted">
              Prueba también:
            </p>
            <div className="flex flex-wrap gap-2">
              {others.map((command) => (
                <Button
                  key={command.key}
                  variant="secondary"
                  size="sm"
                  onClick={() => run(command)}
                  disabled={running !== null}
                >
                  {running === command.key ? "Enviando…" : command.label}
                </Button>
              ))}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-label font-normal text-coral-text">
            {error}
          </p>
        )}
      </Step>

      <Step
        number={2}
        title="El negocio responde «SÍ» y Relay manda el cobro."
        visual={
          <>
            <ChatBubble from="business">SÍ</ChatBubble>
            <PaymentRequest
              className="w-full max-w-sm self-start"
              amount={formatAmount(consoleCommitment?.depositCents ?? 10_000)}
              concept={
                consoleCommitment
                  ? `Anticipo ${consoleCommitment.service} · ${consoleCommitment.when}`
                  : "Anticipo de la cita"
              }
            />
          </>
        }
      >
        <Body>
          Relay nunca cobra sin la confirmación del negocio. Con el «SÍ», tu
          cliente recibe una solicitud de cobro CoDi en su app bancaria y la
          aprueba con su huella.
        </Body>
        <Body>
          Desde esta página no se envía ese cobro, para no cobrarle a un
          teléfono real. En el paso 3 pagas tú.
        </Body>
      </Step>

      <Step
        number={3}
        title="Paga tú y mira cómo llega el pago."
        done={Boolean(paid)}
        visual={
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-5">
            <QrImage qr={qr} failed={qrFailed} />
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5" aria-live="polite">
              <p className="text-amount">
                {formatAmount(qr?.amountCents ?? 1)}
              </p>
              <p className="text-label font-normal text-ink-muted">
                {qr?.concept ?? "Demo Relay"} · cobro CoDi real
              </p>
              {paid ? (
                <ChatBubble
                  from="relay"
                  paid
                  className={cn(
                    "flex max-w-full items-center gap-2.5",
                    fresh.has(paid.id) && "paid-flash",
                  )}
                >
                  <PaidIcon className="size-6" />
                  <span>
                    <strong className="font-semibold">
                      Recibimos tu pago de {formatAmount(paid.amountCents)}.
                    </strong>{" "}
                    {clock.format(new Date(paid.datePaid))}
                  </span>
                </ChatBubble>
              ) : (
                <StatusBadge status="pending">Esperando tu pago</StatusBadge>
              )}
            </div>
          </div>
        }
      >
        <Body>
          Escanea el QR desde la app de tu banco con CoDi. Pey no tiene
          sandbox, así que es un cobro real de un centavo. El pago aparece aquí
          y en el panel en segundos.
        </Body>
        <p className="text-label font-normal text-ink-muted md:hidden">
          Si estás en tu teléfono, abre esta página en una computadora para
          escanear el QR.
        </p>
      </Step>
    </ol>
  );
}

function QrImage({ qr, failed }: { qr: DemoQr | null; failed: boolean }) {
  if (qr?.qrImage) {
    return (
      // PNG en base64 de Pey: no hay nada que optimizar con next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`data:image/png;base64,${qr.qrImage}`}
        alt={`QR CoDi de ${formatAmount(qr.amountCents)}: ${qr.concept}`}
        width={176}
        height={176}
        className="size-44 shrink-0 rounded-sm border border-line bg-surface p-2"
      />
    );
  }

  if (qr) {
    return (
      <code className="max-w-full break-all rounded-sm bg-surface p-2 text-label font-normal">
        {qr.qrString}
      </code>
    );
  }

  return (
    <div className="flex size-44 shrink-0 items-center justify-center rounded-sm border border-line bg-surface p-4 text-center text-label font-normal text-ink-muted">
      {failed ? "El QR no está disponible ahora." : "Generando QR…"}
    </div>
  );
}
