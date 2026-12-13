"use client";

import * as React from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { RelayLogo } from "@/components/RelayLogo";
import { ChatBubble } from "@/components/ui/chat-bubble";
import { AltArrowDownIcon } from "@/components/ui/icons";
import { PaidIcon } from "@/components/ui/payment-notification";
import { PaymentRequest } from "@/components/ui/payment-request";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { home } from "@/content/home";
import { Container, Section, SectionTitle } from "./section";

type Week = (typeof home.features.weeks)[number];
type Message = Week["steps"][number]["messages"][number];

function fill(text: string, week: Week) {
  return text.replaceAll("{name}", week.name).replaceAll("{business}", week.business);
}

/** Lo que flota fuera del chat: otra pantalla, la del cliente. */
function Elsewhere({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="my-3 max-w-[320px] lg:-ml-28">
      <p className="mb-1.5 text-label font-normal text-ink-muted">{label}</p>
      {children}
    </div>
  );
}

function ThreadMessage({ message, week }: { message: Message; week: Week }) {
  switch (message.kind) {
    case "business":
      return <ChatBubble from="business">{message.text}</ChatBubble>;
    case "relay":
      return <ChatBubble from="relay">{message.text}</ChatBubble>;
    case "paid":
      return (
        <ChatBubble from="relay" paid className="flex items-start gap-2.5">
          <PaidIcon className="size-6" />
          <span>
            <strong className="font-semibold">{message.lead}</strong>{" "}
            {message.rest}
            <span className="mt-0.5 block text-ink-muted">{message.detail}</span>
          </span>
        </ChatBubble>
      );
    case "bank":
      return (
        <Elsewhere label={message.label}>
          <PaymentRequest
            business={week.business}
            amount={message.amount}
            concept={message.concept}
          />
        </Elsewhere>
      );
    case "client":
      return (
        <Elsewhere label={message.label}>
          <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-label font-normal text-ink-muted">
                {week.business}
              </p>
              <StatusBadge status="paid" />
            </div>
            <p className="text-body">{message.text}</p>
          </div>
        </Elsewhere>
      );
    case "summary":
      return (
        <div className="flex w-[85%] flex-col gap-1.5 self-start rounded-lg rounded-bl-sm border border-line bg-surface p-3 text-body">
          <p className="font-semibold">{message.title}</p>
          <dl className="flex flex-col gap-1.5">
            {message.rows.map((row) => (
              <div
                key={row.label}
                className="flex justify-between gap-3 border-t border-line pt-1.5"
              >
                <dt className="shrink-0 text-ink-muted">{row.label}</dt>
                <dd className="text-right font-semibold tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      );
  }
}

function Objection({ question, answer }: { question: string; answer: string }) {
  return (
    <Collapsible className="mt-2 max-w-[46ch] border-t border-line">
      <CollapsibleTrigger className="group flex min-h-12 w-full items-center justify-between gap-4 text-left text-body font-semibold text-vino-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        {question}
        <AltArrowDownIcon
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform duration-200 group-data-open:rotate-180 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out motion-reduce:transition-none">
        <p className="pb-3 text-body">{answer}</p>
      </CollapsiblePanel>
    </Collapsible>
  );
}

export function Features() {
  const { title, intro, switchLabel, notes, weeks } = home.features;
  const [weekId, setWeekId] = React.useState<string>(weeks[0].id);
  const week = weeks.find((w) => w.id === weekId) ?? weeks[0];
  const switchLabelId = React.useId();
  const last = week.steps.length - 1;

  return (
    <Section id="como-funciona" className="pt-0 sm:pt-0">
      <Container className="flex flex-col gap-14">
        <div className="flex max-w-[640px] flex-col gap-4">
          <SectionTitle>{title}</SectionTitle>
          <p className="text-body-l text-ink-muted">{fill(intro, week)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span id={switchLabelId} className="text-label font-normal text-ink-muted">
              {switchLabel}
            </span>
            <SegmentedControl
              aria-labelledby={switchLabelId}
              value={weekId}
              onValueChange={(value) => value && setWeekId(value)}
              className="relative isolate inline-flex gap-1 rounded-full border border-line bg-surface p-1"
            >
              <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-full border border-noche bg-crema transition-[left,width] duration-200 not-data-visible:hidden data-[activation-direction=none]:transition-none motion-reduce:transition-none" />
              {weeks.map((w) => (
                <SegmentedControlItem
                  key={w.id}
                  value={w.id}
                  className="min-h-11 rounded-full px-4 text-body font-semibold text-ink-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-checked:text-noche"
                >
                  {w.business}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        </div>

        <div className="flex flex-col">
          {week.steps.map((step, i) => {
            const note = notes[i];
            const showDay = i === 0 || week.steps[i - 1].day !== step.day;

            return (
              <div
                key={`${week.id}-${i}`}
                className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-x-24 lg:gap-y-0"
              >
                <div className="flex flex-col gap-3 lg:pt-8 lg:pb-14">
                  <p className="text-label font-normal text-ink-muted">
                    {step.day}, {step.time}
                  </p>
                  <h3 className="font-display text-[28px] leading-8 font-bold tracking-[-0.01em] text-balance">
                    {note.title}
                  </h3>
                  <p className="max-w-[46ch] text-body-l text-ink-muted">
                    {fill(note.body, week)}
                  </p>
                  <Objection
                    question={note.question}
                    answer={fill(note.answer, week)}
                  />
                </div>

                {/* En escritorio, los tramos se unen en un solo chat. */}
                <div
                  className={cn(
                    "mb-12 w-full rounded-lg border border-line bg-surface lg:mb-0 lg:ml-auto lg:max-w-[420px] lg:rounded-none lg:border-y-0",
                    i === 0 && "lg:rounded-t-lg lg:border-t",
                    i === last && "lg:rounded-b-lg lg:border-b lg:pb-4",
                  )}
                >
                  {i === 0 && (
                    <div className="flex items-center gap-2.5 rounded-t-lg border-b border-line px-4 py-3">
                      <RelayLogo markOnly size={28} />
                      <p className="text-body font-semibold">Relay</p>
                    </div>
                  )}
                  <div className="flex flex-col gap-2 px-4 pt-6 pb-4 lg:pb-2">
                    {showDay && (
                      <p className="mb-1 self-center rounded-full border border-line bg-crema px-2.5 py-0.5 text-label text-ink-muted">
                        {step.day}
                      </p>
                    )}
                    {step.messages.map((message, j) => (
                      <ThreadMessage key={j} message={message} week={week} />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}
