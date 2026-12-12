import {
  BankDuotoneIcon,
  CalendarXDuotoneIcon,
  GalleryOffDuotoneIcon,
} from "@/components/ui/icons";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { home } from "@/content/home";
import { Container, Section, SectionTitle } from "./section";

const ICONS: Record<
  (typeof home.problem.cards)[number]["icon"],
  typeof BankDuotoneIcon
> = {
  "image-off": GalleryOffDuotoneIcon,
  landmark: BankDuotoneIcon,
  "calendar-x": CalendarXDuotoneIcon,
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
                  size={40}
                  strokeWidth={2}
                  secondaryOpacity={0.5}
                  className="text-vino-text"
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
