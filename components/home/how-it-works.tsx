import { ChatBubble } from "@/components/ui/chat-bubble";
import { PaymentRequest } from "@/components/ui/payment-request";
import { StatusBadge } from "@/components/ui/status-badge";
import { home } from "@/content/home";
import { Container, Section, SectionTitle } from "./section";

export function HowItWorks() {
  const { title, example, steps, footnote } = home.howItWorks;

  const visuals = [
    <ChatBubble key="request" from="business" className="max-w-[90%]">
      {example.request}
    </ChatBubble>,
    <PaymentRequest
      key="payment"
      className="w-full"
      business={example.business}
      amount={example.amount}
      concept={example.concept}
    />,
    <div key="paid" className="flex w-full flex-col items-start gap-2.5">
      <ChatBubble from="relay" paid className="max-w-[92%]">
        <strong className="font-semibold">{example.confirmation.lead}</strong>{" "}
        {example.confirmation.rest}
      </ChatBubble>
      <StatusBadge status="paid" />
    </div>,
  ];

  return (
    <Section id="como-funciona" className="pt-0 sm:pt-0">
      <Container className="flex flex-col gap-8">
        <SectionTitle>{title}</SectionTitle>
        <ol className="grid gap-8 md:grid-cols-3 md:gap-4">
          {steps.map((step, i) => (
            <li key={step.label} className="flex flex-col gap-4">
              <div
                aria-hidden="true"
                className="flex min-h-[150px] flex-col md:min-h-[192px] justify-center rounded-md border border-line bg-surface p-5"
              >
                {visuals[i]}
              </div>
              <p className="text-label uppercase text-vino-text">
                {step.label}
              </p>
              <h3 className="text-title">{step.title}</h3>
              <p className="text-body text-ink-muted">{step.body}</p>
            </li>
          ))}
        </ol>
        <p className="text-label font-normal text-ink-muted">{footnote}</p>
      </Container>
    </Section>
  );
}
