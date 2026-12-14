"use client";

import * as React from "react";
import { RelayLogo } from "@/components/RelayLogo";
import { ChatBubble } from "@/components/ui/chat-bubble";
import { PaidIcon } from "@/components/ui/payment-notification";
import { PaymentRequest } from "@/components/ui/payment-request";
import { cn } from "@/lib/utils";

interface HeroChatProps {
  conversation: {
    business: string;
    request: string;
    reply: string;
    bankLabel: string;
    concept: string;
    amount: string;
    confirmation: { lead: string; rest: string; detail: string };
  };
}

/**
 * Pasos de la secuencia: 1 mensaje del negocio, 2 respuesta de Relay,
 * 3 solicitud en el banco de tu cliente, 4 aprobada, 5 aviso de pago.
 */
const FINAL_STEP = 5;
const STEP_DELAYS = [900, 1900, 3400, 3900];

/**
 * Todo el contenido vive en el DOM desde el inicio (lectores de pantalla y
 * espacio reservado, sin saltos de layout); solo se revela visualmente.
 */
function Reveal({
  shown,
  className,
  children,
}: {
  shown: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none",
        shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function HeroChat({ conversation }: HeroChatProps) {
  const [step, setStep] = React.useState(1);

  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = window.requestAnimationFrame(() => setStep(FINAL_STEP));
      return () => window.cancelAnimationFrame(frame);
    }

    const timers = STEP_DELAYS.map((delay, index) =>
      window.setTimeout(() => setStep(index + 2), delay),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const { confirmation } = conversation;

  return (
    <div
      className="mx-auto w-full max-w-[360px] lg:mr-0 lg:ml-auto"
      role="group"
      aria-label={`Ejemplo: ${conversation.business} cobra un anticipo con Relay`}
    >
      {/* WhatsApp del negocio, conversando con Relay. */}
      <div className="rounded-lg border border-line bg-surface p-2">
        <div className="rounded-md border border-line bg-crema">
          <div className="flex items-center gap-2.5 rounded-t-md border-b border-line bg-surface px-4 py-3">
            <RelayLogo markOnly size={28} />
            <p className="text-body font-semibold">Relay</p>
          </div>

          <div className="flex flex-col gap-2 p-4 pb-5">
            <Reveal shown={step >= 1} className="flex justify-end">
              <ChatBubble from="business">{conversation.request}</ChatBubble>
            </Reveal>

            <Reveal shown={step >= 2} className="flex justify-start">
              <ChatBubble from="relay">{conversation.reply}</ChatBubble>
            </Reveal>

            {/* App bancaria de tu cliente: otra pantalla, por eso flota y en
                escritorio sale del teléfono. */}
            <Reveal shown={step >= 3} className="my-2 lg:mr-8 lg:-ml-40">
              <p className="mb-1.5 text-label font-normal text-ink-muted">
                {conversation.bankLabel}
              </p>
              <PaymentRequest
                business={conversation.business}
                amount={conversation.amount}
                concept={conversation.concept}
                status={step >= 4 ? "paid" : "pending"}
              />
            </Reveal>

            <Reveal shown={step >= 5} className="flex justify-start">
              <ChatBubble from="relay" paid className="flex items-start gap-2.5">
                <PaidIcon className="size-6" />
                <span>
                  <strong className="font-semibold">{confirmation.lead}</strong>{" "}
                  {confirmation.rest}
                  <span className="mt-0.5 block text-ink-muted">
                    {confirmation.detail}
                  </span>
                </span>
              </ChatBubble>
            </Reveal>
          </div>
        </div>
      </div>
    </div>
  );
}
