import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { home } from "@/content/home";
import { HeroChat } from "./hero-chat";
import { Container } from "./section";

export function Hero() {
  const { title, subtitle, primary, secondary, note, conversation } =
    home.hero;

  return (
    <section id="inicio" className="scroll-mt-20 pt-12 pb-16 sm:pt-16 sm:pb-24">
      <Container className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-8">
        <div className="flex flex-col gap-5 lg:col-span-6 lg:col-start-1 lg:row-start-1">
          <h1 className="text-display-l text-balance sm:text-[56px] sm:leading-[60px] sm:tracking-[-0.02em]">
            {title}
          </h1>
          <p className="max-w-[44ch] text-body-l text-ink-muted sm:text-[19px] sm:leading-7">
            {subtitle}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
            <a
              href={primary.href}
              className={cn(buttonVariants({ variant: "primary" }), "h-12 px-5")}
            >
              {primary.label}
            </a>
            <a
              href={secondary.href}
              className={cn(buttonVariants({ variant: "tertiary" }), "h-12 px-0 sm:px-4")}
            >
              {secondary.label}
            </a>
          </div>
          <p className="text-label font-normal text-ink-muted">{note}</p>
        </div>

        <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1">
          <HeroChat conversation={conversation} />
        </div>
      </Container>
    </section>
  );
}
