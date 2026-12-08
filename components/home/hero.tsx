import { Fragment } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { ChatBubble } from "@/components/ui/chat-bubble";
import { PaidIcon } from "@/components/ui/payment-notification";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { home } from "@/content/home";
import { Container } from "./section";

export function Hero() {
  const { status, title, subtitle, primary, secondary, chats } = home.hero;

  return (
    <section id="inicio" className="scroll-mt-20 pt-12 pb-16 sm:pt-18 sm:pb-24">
      <Container className="flex flex-col gap-12 lg:flex-row lg:items-center lg:gap-14">
        <div className="flex flex-1 flex-col items-start gap-6">
          <StatusBadge status="pending">{status}</StatusBadge>
          <h1 className="text-display-l sm:text-[56px] sm:leading-[60px] sm:tracking-[-0.02em]">
            {title}
          </h1>
          <p className="max-w-[34ch] text-body-l text-ink-muted sm:text-[19px] sm:leading-7">
            {subtitle}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={primary.href}
              className={cn(buttonVariants({ variant: "primary" }), "h-12 px-5")}
            >
              {primary.label}
            </a>
            <a
              href={secondary.href}
              className={cn(buttonVariants({ variant: "tertiary" }), "h-12")}
            >
              {secondary.label}
            </a>
          </div>        </div>

        <div
          className="flex flex-1 flex-col gap-3 rounded-lg border border-line bg-surface p-6 shadow-card"
          aria-label="Ejemplo de conversaciones con Relay"
          role="group"
        >
          {chats.map((chat, i) => (
            <Fragment key={chat.business}>
              {i > 0 && <hr className="my-2 border-line" />}
              <p className="text-label uppercase tracking-[0.06em] text-ink-muted">
                {chat.business}
              </p>
              <ChatBubble from="business">{chat.request}</ChatBubble>
              <ChatBubble
                from="relay"
                paid
                className="flex items-center gap-2.5"
              >
                <PaidIcon className="size-6" />
                <span>
                  <strong className="font-semibold">
                    {chat.customer} pagó {chat.amount}.
                  </strong>{" "}
                  Lugar apartado.
                </span>
              </ChatBubble>
            </Fragment>
          ))}
        </div>
      </Container>
    </section>
  );
}
