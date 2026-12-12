import { buttonVariants } from "@/components/ui/button-variants";
import { ChatRoundLineIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { home } from "@/content/home";
import { Container, Section, SectionTitle } from "./section";

export function Contact() {
  const { title, intro, cta, note } = home.contact;
  const external = cta.href.startsWith("http");

  return (
    <Section id="contacto">
      <Container>
        <div className="flex flex-col gap-7 rounded-md border border-line bg-surface p-7 shadow-card sm:p-14 md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-[560px] flex-col gap-3">
            <SectionTitle>{title}</SectionTitle>
            <p className="text-body-l text-ink-muted">{intro}</p>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2.5">
            <a
              href={cta.href}
              {...(external && { target: "_blank", rel: "noreferrer" })}
              className={cn(buttonVariants({ variant: "primary" }), "h-13 px-6")}
            >
              <ChatRoundLineIcon aria-hidden="true" className="size-6" />
              {cta.label}
            </a>
            <p className="text-label font-normal text-ink-muted">{note}</p>
          </div>
        </div>
      </Container>
    </Section>
  );
}
