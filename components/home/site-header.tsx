import Link from "next/link";
import { RelayLogo } from "@/components/RelayLogo";
import { buttonVariants } from "@/components/ui/button-variants";
import { home } from "@/content/home";
import { Container } from "./section";

export function SiteHeader() {
  const { links, cta } = home.header;

  return (
    <header className="sticky top-0 z-10 border-b border-line bg-crema">
      <Container className="flex items-center justify-between gap-4 py-2.5">
        <a href="#inicio" aria-label="Relay, inicio" className="rounded-sm">
          <RelayLogo size={28} />
        </a>
        <nav aria-label="Principal" className="flex items-center gap-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hidden h-11 items-center rounded-md px-3 text-body font-medium text-ink-muted hover:text-noche sm:inline-flex"
            >
              {link.label}
            </Link>
          ))}
          <a
            href={cta.href}
            className={buttonVariants({ variant: "tertiary" })}
          >
            {cta.label}
          </a>
        </nav>
      </Container>
    </header>
  );
}
