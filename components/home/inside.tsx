import { buttonVariants } from "@/components/ui/button-variants";
import { CheckSolidIcon, CodeIcon } from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { home } from "@/content/home";
import { Container, Section, SectionTitle } from "./section";

/**
 * Sección para el jurado del hackatón: el flujo de una cita como diagrama
 * de secuencia y las decisiones del sistema. Se elimina al terminar esa fase.
 */

type LaneId = (typeof home.inside.lanes)[number]["id"];

const LANE_INDEX = Object.fromEntries(
  home.inside.lanes.map((lane, i) => [lane.id, i]),
) as Record<LaneId, number>;

const LANE_NAME = Object.fromEntries(
  home.inside.lanes.map((lane) => [lane.id, lane.name]),
) as Record<LaneId, string>;

function Arrowhead({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      width="8"
      height="10"
      viewBox="0 0 8 10"
      aria-hidden="true"
      className={cn("shrink-0 fill-noche", direction === "left" && "rotate-180")}
    >
      <path d="M0 0 8 5 0 10Z" />
    </svg>
  );
}

/** Flechas entre carriles. Solo en escritorio; en móvil se lee la lista. */
function SequenceDiagram() {
  const { lanes, sequence } = home.inside;

  return (
    <div aria-hidden="true" className="relative hidden lg:block">
      <div className="grid grid-cols-5 border-b border-line pb-4">
        {lanes.map((lane) => (
          <div key={lane.id} className="flex flex-col items-center text-center">
            <span className="text-body font-semibold">{lane.name}</span>
            <span className="text-label font-normal text-ink-muted">
              {lane.sub}
            </span>
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-[57px] bottom-0 grid grid-cols-5">
        {lanes.map((lane) => (
          <div key={lane.id} className="flex justify-center">
            <div className="h-full w-px bg-line" />
          </div>
        ))}
      </div>

      <div className="relative flex flex-col pt-3 pb-2">
        {sequence.map((step, i) => {
          const from = LANE_INDEX[step.from];
          const to = LANE_INDEX[step.to];
          const start = Math.min(from, to);
          const span = Math.abs(to - from) + 1;
          // Las flechas van de centro a centro de carril.
          const inset = `${50 / span}%`;
          const right = to > from;

          return (
            <div key={i} className="grid min-h-[54px] grid-cols-5 items-end">
              <div
                className="flex flex-col gap-1.5"
                style={{
                  gridColumn: `${start + 1} / span ${span}`,
                  paddingLeft: inset,
                  paddingRight: inset,
                }}
              >
                <p
                  className={cn(
                    "flex items-center gap-2 px-2 text-[14px] leading-5",
                    // El número va del lado de donde sale la flecha.
                    !right && "flex-row-reverse text-right",
                  )}
                >
                  <span className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-full bg-noche text-[12px] font-semibold text-crema">
                    {i + 1}
                  </span>
                  <span>
                    {step.label}
                    {"note" in step && (
                      <span className="text-ink-muted">{step.note}</span>
                    )}
                  </span>
                </p>
                <div
                  className={cn(
                    "flex items-center pb-1",
                    !right && "flex-row-reverse",
                  )}
                >
                  <div className="h-[1.5px] flex-1 bg-noche" />
                  <Arrowhead direction={right ? "right" : "left"} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChargeStates() {
  const { statesTitle, statesNote } = home.inside;

  return (
    <div className="flex flex-col gap-3.5">
      <h3 className="text-title">{statesTitle}</h3>
      <div
        role="img"
        aria-label="Un cobro esperando aprobación pasa a anticipo pagado, cobro vencido o rechazado."
        className="flex items-center gap-3"
      >
        <StatusBadge status="pending" className="whitespace-nowrap" />
        <svg
          width="28"
          height="96"
          viewBox="0 0 28 96"
          fill="none"
          aria-hidden="true"
          className="shrink-0 stroke-ink-muted"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 48h8M10 48C18 48 14 14 26 14M10 48h16M10 48C18 48 14 82 26 82M22 10l4 4-4 4M22 44l4 4-4 4M22 78l4 4-4 4" />
        </svg>
        <div className="flex flex-col items-start gap-3">
          <StatusBadge status="paid" />
          <StatusBadge status="expired" />
          <StatusBadge status="rejected" />
        </div>
      </div>
      <p className="text-label font-normal text-ink-muted">{statesNote}</p>
    </div>
  );
}

export function Inside() {
  const {
    title,
    intro,
    sequence,
    decisionsTitle,
    decisions,
    worksTitle,
    works,
    stackTitle,
    stack,
    demo,
    repoUrl,
    repoLabel,
  } = home.inside;

  return (
    <Section id="por-dentro" className="border-y border-line bg-surface">
      <Container className="flex flex-col gap-14">
        <div className="flex max-w-[680px] flex-col gap-4">
          <SectionTitle>{title}</SectionTitle>
          <p className="text-body-l text-ink-muted">{intro}</p>
        </div>

        <SequenceDiagram />

        <ol className="flex list-decimal flex-col gap-2.5 pl-5 text-body lg:sr-only">
          {sequence.map((step, i) => (
            <li key={i}>
              <strong className="font-semibold">
                {LANE_NAME[step.from]} a {LANE_NAME[step.to]}:
              </strong>{" "}
              {step.label}
              {"note" in step && (
                <span className="text-ink-muted">{step.note}</span>
              )}
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-6">
          <h3 className="text-title">{decisionsTitle}</h3>
          <div className="grid gap-x-16 gap-y-10 md:grid-cols-2">
            {decisions.map((decision) => (
              <div
                key={decision.title}
                className="flex flex-col gap-2 border-t border-line pt-4"
              >
                <h4 className="text-body-l font-semibold">{decision.title}</h4>
                <p className="text-body text-ink-muted">{decision.body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-10 border-t border-line pt-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <ChargeStates />

          <div className="flex flex-col gap-3.5">
            <h3 className="text-title">{worksTitle}</h3>
            <ul className="flex flex-col gap-2">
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
            </ul>
          </div>

          <div className="flex flex-col items-start gap-3.5">
            <h3 className="text-title">{stackTitle}</h3>
            <p className="text-body text-ink-muted">{stack}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <a
                href={demo.href}
                className={buttonVariants({ variant: "secondary" })}
              >
                {demo.label}
              </a>
              {repoUrl && (
                <a
                  href={repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: "tertiary" })}
                >
                  <CodeIcon aria-hidden="true" className="size-5" />
                  {repoLabel}
                </a>
              )}
            </div>
          </div>
        </div>
      </Container>
    </Section>
  );
}
