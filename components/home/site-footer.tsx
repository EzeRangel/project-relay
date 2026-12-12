import { RelayLogo } from "@/components/RelayLogo";
import { IconCredit } from "@/components/ui/icon-credit";
import { home } from "@/content/home";
import { Container } from "./section";

const linkClass =
  "font-semibold text-vino-text underline-offset-4 hover:underline";

export function SiteFooter() {
  const { credit, contact } = home.footer;

  return (
    <footer className="border-t border-line">
      <Container className="flex flex-wrap items-center justify-between gap-4 pt-7 pb-10 text-body text-ink-muted">
        <span className="flex items-center gap-2">
          <RelayLogo size={20} markOnly />
          <span>
            {credit.prefix}{" "}
            <a
              href={credit.href}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              {credit.name}
            </a>{" "}
            {credit.suffix}
          </span>
        </span>
        <a
          href={contact.href}
          className="inline-flex h-11 items-center font-semibold text-vino-text"
        >
          {contact.label}
        </a>
        <IconCredit className="w-full" />
      </Container>
    </footer>
  );
}
