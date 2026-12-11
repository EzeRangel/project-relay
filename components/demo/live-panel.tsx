"use client";

import * as React from "react";
import { useEffect, useRef } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { ChatBubble } from "@/components/ui/chat-bubble";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import type { DemoState } from "@/lib/demo/service";
import {
  CHARGE_METHOD,
  CHARGE_STATUS,
  COMMITMENT_STATUS,
  clock,
  formatAmount,
  withoutEmoji,
} from "./format";

function Placeholder({ children }: { children: React.ReactNode }) {
  return <p className="text-body text-ink-muted">{children}</p>;
}

export function Summary({ summary }: { summary: DemoState["summary"] | null }) {
  const items = [
    {
      label: "Cobrado esta semana",
      value: summary ? formatAmount(summary.collectedCents) : "—",
    },
    {
      label: "Por cobrar",
      value: summary ? formatAmount(summary.pendingCents) : "—",
    },
    {
      label: "Citas sin falta",
      value: summary ? String(summary.avoidedNoShows) : "—",
    },
  ];

  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {items.map((item) => (
        <Card key={item.label} className="flex flex-col gap-1 p-5">
          <dt className="text-label text-ink-muted">{item.label}</dt>
          <dd className="text-amount">{item.value}</dd>
        </Card>
      ))}
    </dl>
  );
}

export function Commitments({
  commitments,
}: {
  commitments: DemoState["commitments"] | null;
}) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <CardTitle>Citas con anticipo</CardTitle>
        <p className="text-label font-normal text-ink-muted">
          La barra se llena con cada pago.
        </p>
      </div>
      {commitments === null && <Placeholder>Cargando…</Placeholder>}
      {commitments?.length === 0 && (
        <Placeholder>Todavía no hay citas.</Placeholder>
      )}
      <ul className="flex flex-col gap-3">
        {commitments?.map((commitment) => {
          const status = COMMITMENT_STATUS[commitment.status];
          const total = Math.max(commitment.totalCents, 1);
          const paid = Math.min(commitment.paidCents / total, 1);
          const deposit = commitment.depositCents / total;
          const cancelled = commitment.status === "cancelled";

          return (
            <li
              key={commitment.id}
              className="flex flex-col gap-2 rounded-md border border-line p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-body font-semibold",
                      cancelled && "text-ink-muted line-through",
                    )}
                  >
                    {commitment.clientName}
                  </p>
                  <p className="text-label font-normal text-ink-muted">
                    {commitment.service} · {commitment.when}
                  </p>
                </div>
                <StatusBadge status={status.status} className="shrink-0">
                  {status.label}
                </StatusBadge>
              </div>
              <div
                className="relative h-2 overflow-hidden rounded-full bg-line"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={commitment.totalCents}
                aria-valuenow={commitment.paidCents}
                aria-label={`Pagado ${formatAmount(commitment.paidCents)} de ${formatAmount(commitment.totalCents)}`}
              >
                <div
                  className="h-full bg-salvia transition-[width] duration-700"
                  style={{ width: `${paid * 100}%` }}
                />
                {deposit > 0 && deposit < 1 && (
                  <div
                    className="absolute inset-y-0 w-0.5 bg-ink-muted"
                    style={{ left: `${deposit * 100}%` }}
                  />
                )}
              </div>
              <p className="text-label font-normal tabular-nums text-ink-muted">
                {formatAmount(commitment.paidCents)} de{" "}
                {formatAmount(commitment.totalCents)} · anticipo{" "}
                {formatAmount(commitment.depositCents)}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function Payments({
  state,
  fresh,
}: {
  state: DemoState | null;
  fresh: Set<number>;
}) {
  const sent =
    state?.charges.filter((charge) => charge.method !== "codi_qr") ?? [];

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <CardTitle>Pagos recibidos</CardTitle>
        <p className="text-label font-normal text-ink-muted">
          Confirmados por Pey, no por una captura.
        </p>
      </div>
      {state === null && <Placeholder>Cargando…</Placeholder>}
      {state?.payments.length === 0 && (
        <Placeholder>Todavía no llega ningún pago.</Placeholder>
      )}
      <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto" aria-live="polite">
        {state?.payments.map((payment) => (
          <li
            key={payment.id}
            className={cn(
              "flex items-center justify-between gap-2 rounded-sm px-3 py-2 text-label font-normal tabular-nums",
              fresh.has(payment.id) ? "paid-flash bg-salvia-soft text-salvia-text" : "bg-crema",
            )}
          >
            <span className="min-w-0">
              <strong className="font-semibold">
                {formatAmount(payment.amountCents)}
              </strong>
              {payment.clientName
                ? ` · ${payment.clientName}`
                : payment.demoQr
                  ? " · QR de la demo"
                  : ""}
            </span>
            <span className={fresh.has(payment.id) ? undefined : "text-ink-muted"}>
              {clock.format(new Date(payment.datePaid))}
            </span>
          </li>
        ))}
      </ul>

      {sent.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <h4 className="text-label text-ink-muted">Cobros enviados</h4>
          <ul className="flex flex-col gap-2">
            {sent.map((charge) => {
              const status = CHARGE_STATUS[charge.status];
              return (
                <li
                  key={charge.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-label font-normal tabular-nums"
                >
                  <span className="min-w-0">
                    {CHARGE_METHOD[charge.method]} ·{" "}
                    {charge.clientName ?? charge.concept} ·{" "}
                    {formatAmount(charge.amountCents)}
                  </span>
                  <StatusBadge status={status.status}>{status.label}</StatusBadge>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function OwnerChat({
  conversation,
}: {
  conversation: DemoState["conversation"] | null;
}) {
  const list = useRef<HTMLDivElement>(null);
  const last = conversation?.at(-1)?.id;

  useEffect(() => {
    // Solo el contenedor: scrollIntoView movería toda la página.
    const element = list.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [last]);

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <CardTitle>WhatsApp del negocio</CardTitle>
        <p className="text-label font-normal text-ink-muted">
          La conversación real con Relay. Aquí sí se envían cobros.
        </p>
      </div>
      <div
        ref={list}
        className="flex max-h-96 flex-col gap-2 overflow-y-auto rounded-md bg-crema p-3"
      >
        {conversation === null && <Placeholder>Cargando…</Placeholder>}
        {conversation?.length === 0 && (
          <Placeholder>Todavía no hay mensajes.</Placeholder>
        )}
        {conversation?.map((message) => (
          <ChatBubble
            key={message.id}
            from={message.from === "owner" ? "business" : "relay"}
          >
            {withoutEmoji(message.text)}
            <span className="ml-2 align-bottom text-[11px] opacity-70">
              {clock.format(new Date(message.at))}
            </span>
          </ChatBubble>
        ))}
      </div>
      <p className="text-label font-normal text-ink-muted">
        El número de prueba de WhatsApp solo escribe a teléfonos con una sesión
        de prueba activa: el del negocio y el de la clienta de prueba. Por eso
        el paso 1 corre en esta página.
      </p>
    </Card>
  );
}
