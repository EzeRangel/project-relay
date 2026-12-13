import { buttonVariants } from "@/components/ui/button-variants";
import { CheckSolidIcon, CodeIcon } from "@/components/ui/icons";
import { StatusBadge, type Status } from "@/components/ui/status-badge";
import { home } from "@/content/home";
import { Container, Section, SectionTitle } from "./section";

const STATES: Status[] = ["pending", "paid", "expired", "rejected"];

export function Inside() {
  const {
    eyebrow,
    title,
    intro,
    flow,
    statesTitle,
    worksTitle,
    works,
    next,
    repoUrl,
    repoLabel,
  } = home.inside;

  return (
    <Section id="por-dentro" className="border-y border-line bg-surface">
      <Container className="flex flex-col gap-10">
        <div className="flex max-w-[680px] flex-col items-start gap-3">
          <p className="text-label uppercase text-vino-text">{eyebrow}</p>
          <SectionTitle>{title}</SectionTitle>
          <p className="text-body-l text-ink-muted">{intro}</p>
        </div>

        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {flow.map((step, i) => (
            <li
              key={step}
              className="flex flex-col gap-2 rounded-md border border-line bg-crema p-4"
            >
              <span className="font-display text-[22px] leading-none font-bold text-vino-text">
                {i + 1}
              </span>
              <span className="text-label font-normal">{step}</span>
            </li>
          ))}
        </ol>

        <div className="grid gap-10 md:grid-cols-2 md:gap-8">
          <div className="flex flex-col items-start gap-3.5">
            <h3 className="text-title">{statesTitle}</h3>
            <ul className="flex flex-wrap gap-2">
              {STATES.map((status) => (
                <li key={status}>
                  <StatusBadge status={status} />
                </li>
              ))}
            </ul>
            {repoUrl && (
              <a
                href={repoUrl}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "secondary" })}
              >
                <CodeIcon aria-hidden="true" className="size-5" />
                {repoLabel}
              </a>
            )}
          </div>

          <div className="flex flex-col gap-3.5">
            <h3 className="text-title">{worksTitle}</h3>
            <ul className="flex flex-col gap-2.5">
              {works.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-body">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-sm bg-salvia text-on-fill"
                  >
                    <CheckSolidIcon className="size-4" />
                  </span>
                  {item}
                </li>
              ))}
              {next && (
                <li className="flex items-center gap-2.5 text-body text-ink-muted">
                  <span
                    aria-hidden="true"
                    className="size-[22px] shrink-0 rounded-sm border border-ink-muted"
                  />
                  {next}
                </li>
              )}
            </ul>
          </div>
        </div>
      </Container>
    </Section>
  );
}
