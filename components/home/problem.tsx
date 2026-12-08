import { CalendarX, ImageOff, Landmark, type LucideIcon } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { home } from "@/content/home";
import { Container, Section, SectionTitle } from "./section";

const ICONS: Record<(typeof home.problem.cards)[number]["icon"], LucideIcon> = {
  "image-off": ImageOff,
  landmark: Landmark,
  "calendar-x": CalendarX,
};

export function Problem() {
  const { title, intro, cards } = home.problem;

  return (
    <Section id="problema" className="pt-0 sm:pt-0">
      <Container className="flex flex-col gap-8">
        <div className="flex max-w-[680px] flex-col gap-3">
          <SectionTitle>{title}</SectionTitle>
          <p className="text-body-l text-ink-muted">{intro}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {cards.map((card) => {
            const Icon = ICONS[card.icon];
            return (
              <Card key={card.title} className="flex flex-col gap-2.5 p-6">
                <Icon
                  aria-hidden="true"
                  className="size-6 text-vino-text"
                  strokeWidth={2}
                />
                <CardTitle>{card.title}</CardTitle>
                <CardDescription>{card.body}</CardDescription>
              </Card>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}
