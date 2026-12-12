import type { Metadata } from "next";
import Link from "next/link";
import { RelayLogo } from "@/components/RelayLogo";
import { DemoBoard } from "@/components/demo/demo-board";
import { DemoVideo } from "@/components/demo/demo-video";
import { Container } from "@/components/home/section";
import { buttonVariants } from "@/components/ui/button-variants";
import { IconCredit } from "@/components/ui/icon-credit";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { CONSOLE_CLIENT, CONSOLE_COMMANDS } from "@/lib/demo/commands";

export const metadata: Metadata = {
  title: "Demo en vivo",
  description:
    "Registra una cita como lo haría el negocio, paga un QR CoDi real de un centavo y mira cómo reacciona el panel.",
};

/**
 * La demo pública. La página es estática; `DemoBoard` consulta
 * `/api/demo/state` cada dos segundos y pide el QR fijo una vez.
 */
export default function DemoPage() {
  const commands = Object.entries(CONSOLE_COMMANDS).map(([key, command]) => ({
    key,
    label: command.label,
    text: command.text,
  }));

  return (
    <>
      <header className="border-b border-line">
        <Container className="flex items-center justify-between gap-4 py-2.5">
          <Link href="/" aria-label="Relay, inicio" className="rounded-sm">
            <RelayLogo size={28} />
          </Link>
          <Link href="/" className={buttonVariants({ variant: "tertiary" })}>
            <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
            Volver al inicio
          </Link>
        </Container>
      </header>

      <main className="flex-1 py-12 sm:py-16">
        <Container className="flex flex-col gap-12 sm:gap-16">
          <div className="flex max-w-3xl flex-col items-start gap-4">
            <p className="text-label uppercase text-vino-text">Demo en vivo</p>
            <h1 className="text-display-l sm:text-[56px] sm:leading-[60px] sm:tracking-[-0.02em]">
              Mira a Relay cobrar un anticipo.
            </h1>
            <p className="text-body-l text-ink-muted">
              El negocio anota la cita por WhatsApp, confirma con un «SÍ» y tu
              cliente paga desde su app bancaria. Aquí recorres ese flujo en
              tres pasos, contra el backend real.
            </p>
          </div>

          <DemoVideo />

          <DemoBoard commands={commands} consoleClient={CONSOLE_CLIENT} />
        </Container>
      </main>

      <footer className="border-t border-line">
        <Container className="py-4">
          <IconCredit />
        </Container>
      </footer>
    </>
  );
}
