import type { Metadata } from "next";
import { RelayLogo } from "@/components/RelayLogo";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { ChatBubble } from "@/components/ui/chat-bubble";
import { PaymentNotification } from "@/components/ui/payment-notification";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ArrowLeftIcon,
  BankDuotoneIcon,
  BankIcon,
  CalendarXIcon,
  ChatRoundLineIcon,
  CheckSolidIcon,
  CodeIcon,
  GalleryOffIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Sistema de diseño",
  robots: { index: false, follow: false },
};

const COLORS = [
  { name: "Crema", token: "crema", value: "#f5e9e2", className: "bg-crema" },
  {
    name: "Surface",
    token: "surface",
    value: "#fffaf7",
    className: "bg-surface",
  },
  { name: "Line", token: "line", value: "#e3cfc4", className: "bg-line" },
  { name: "Noche", token: "noche", value: "#0b0014", className: "bg-noche" },
  {
    name: "Ink muted",
    token: "ink-muted",
    value: "#5c4a55",
    className: "bg-ink-muted",
  },
  { name: "Vino", token: "vino", value: "#773344", className: "bg-vino" },
  {
    name: "Arcilla",
    token: "arcilla",
    value: "#e3b5a4",
    className: "bg-arcilla",
  },
  { name: "Salvia", token: "salvia", value: "#87a878", className: "bg-salvia" },
  { name: "Coral", token: "coral", value: "#d44d5c", className: "bg-coral" },
];

const ICONS = [
  { name: "Volver", Icon: ArrowLeftIcon },
  { name: "Banco", Icon: BankIcon },
  { name: "Cita cancelada", Icon: CalendarXIcon },
  { name: "Chat", Icon: ChatRoundLineIcon },
  { name: "Código", Icon: CodeIcon },
  { name: "Captura inválida", Icon: GalleryOffIcon },
] as const;

export default function DesignPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-4 py-12 sm:px-8">
      <header className="flex flex-col gap-8">
        <div className="flex items-center justify-between gap-4">
          <RelayLogo size={28} />
          <a
            href="/demo"
            className="text-label text-vino-text underline-offset-4 hover:underline"
          >
            Ver demo en vivo
          </a>
        </div>

        <div className="flex flex-col gap-3">
          <p className="text-label text-ink-muted">
            Sistema de diseño · v0.1
          </p>
          <h1 className="text-display-l">
            Cobra el anticipo de tus citas desde WhatsApp.
          </h1>
          <p className="max-w-2xl text-body-l text-ink-muted">
            Tu cliente paga desde su app bancaria. Sin capturas ni
            transferencias falsas. Esta página reúne los tokens y componentes
            base para construir el producto.
          </p>
        </div>
      </header>

      <Section
        title="Color"
        description="La paleta Winey es la base. Salvia solo significa pagado; coral solo vencido, rechazado o error."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {COLORS.map((color) => (
            <div key={color.token} className="flex flex-col gap-2">
              <div
                className={cn(
                  "h-16 rounded-md border border-line",
                  color.className,
                )}
              />
              <div className="flex flex-col">
                <span className="text-label">{color.name}</span>
                <span className="text-label font-normal text-ink-muted">
                  {color.value}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Tipografía"
        description="Belanosima para titulares, títulos de tarjeta y montos. Inter para todo lo demás."
      >
        <div className="flex flex-col gap-6">
          <Sample label="display-xl · 56/60">
            <p className="text-display-xl">Cobra el anticipo.</p>
          </Sample>
          <Sample label="display-l · 36/40">
            <p className="text-display-l">Tus citas, sin huecos.</p>
          </Sample>
          <Sample label="title · 22/28">
            <p className="text-title">Cita del jueves</p>
          </Sample>
          <Sample label="amount · 32/36">
            <p className="text-amount">$150.00</p>
          </Sample>
          <Sample label="body-l · 17/26">
            <p className="max-w-xl text-body-l">
              Relay le pide el anticipo a tu cliente y te avisa cuando el banco
              confirma el pago.
            </p>
          </Sample>
          <Sample label="body · 15/22">
            <p className="max-w-xl text-body">
              La cita queda apartada en cuanto llega el anticipo. Nadie tiene
              que revisar capturas de pantalla.
            </p>
          </Sample>
          <Sample label="label · 13/18">
            <p className="text-label">Esperando aprobación</p>
          </Sample>
        </div>
      </Section>

      <Section
        title="Botones"
        description="Un botón primario por pantalla. Altura mínima de 44px para el tacto."
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button>Confirmar cita</Button>
          <Button variant="secondary">Revisar cobro</Button>
          <Button variant="tertiary">Ver detalles</Button>
          <Button variant="destructive">Rechazar pago</Button>
          <Button variant="secondary" disabled>
            Sin conexión
          </Button>
        </div>
      </Section>

      <Section
        title="Estados de cobro"
        description="Píldora con punto de 8px en currentColor. El texto siempre usa la variante -text sobre -soft."
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status="pending" />
          <StatusBadge status="paid" />
          <StatusBadge status="expired" />
          <StatusBadge status="rejected" />
        </div>
      </Section>

      <Section
        title="Tarjetas y chat"
        description="Tarjetas en surface con borde de 1px. Las burbujas recortan la esquina del emisor a 6px."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle>Ana · Sun & Sea Nails</CardTitle>
                <CardDescription>
                  Jueves 4:00 · Acrílicas · $600.00
                </CardDescription>
              </div>
              <StatusBadge status="paid" />
            </div>
            <div className="flex flex-col gap-2">
              <ChatBubble from="business">
                Hola, quiero acrílicas el jueves a las 4.
              </ChatBubble>
              <ChatBubble from="relay">
                Va: jueves 4:00, acrílicas. El anticipo es de $150.00.
              </ChatBubble>
              <ChatBubble from="relay" paid>
                Ana pagó $150.00. Lugar apartado.
              </ChatBubble>
            </div>
          </Card>

          <div className="flex flex-col gap-4">
            <PaymentNotification amount="$150.00">
              Ana pagó $150.00. Lugar apartado.
            </PaymentNotification>
            <PaymentNotification amount="$200.00">
              Jorge pagó $200.00. Lugar apartado.
            </PaymentNotification>
            <p className="text-body text-ink-muted">
              La notificación de cobro es lo único que lleva `shadow-card`.
            </p>
          </div>
        </div>
      </Section>

      <Section
        title="Iconos"
        description="Solar Icons: esquinas suaves sobre una retícula de 20px en un lienzo de 24px. `outline` es el default de la interfaz; `line-duotone` se reserva para bloques editoriales y `solid` solo para glifos sobre un relleno de color."
      >
        <div className="flex flex-col gap-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {ICONS.map(({ name, Icon }) => (
              <div
                key={name}
                className="flex items-center gap-3 rounded-md border border-line bg-surface p-4"
              >
                <Icon size={28} className="text-vino-text" />
                <span className="text-label font-normal text-ink-muted">
                  {name}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-7">
            {[16, 20, 24, 32, 40].map((size) => (
              <div key={size} className="flex flex-col items-center gap-2">
                <BankIcon size={size} className="text-vino-text" />
                <span className="text-label font-normal text-ink-muted">
                  {size}px
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-6 rounded-md border border-line bg-surface p-5">
            <div className="flex items-center gap-3">
              <BankDuotoneIcon
                size={40}
                strokeWidth={2}
                secondaryOpacity={0.5}
                className="text-vino-text"
              />
              <span className="text-label font-normal text-ink-muted">
                line-duotone · 40px
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-8 items-center justify-center rounded-full bg-salvia text-on-fill"
              >
                <CheckSolidIcon className="size-4" />
              </span>
              <span className="text-label font-normal text-ink-muted">
                solid · 16px
              </span>
            </div>
          </div>
        </div>
      </Section>

      <Section
        title="Tema oscuro"
        description='Los mismos tokens cambian con .dark o data-theme="dark". El home v0.1 va solo en claro.'
      >
        <div className="dark rounded-lg border border-line bg-crema p-6 text-noche">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <RelayLogo size={24} onDark />
            <StatusBadge status="paid" />
          </div>
          <p className="mt-6 text-title">Cita del jueves</p>
          <p className="mt-1 text-body text-ink-muted">
            Ana pagó $150.00. Lugar apartado.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button size="sm">Confirmar cita</Button>
            <Button size="sm" variant="secondary">
              Revisar cobro
            </Button>
          </div>
        </div>
      </Section>

      <Section
        title="Reglas"
        description="Lo que no se negocia al construir pantallas."
      >
        <ul className="flex max-w-3xl flex-col gap-2 text-body text-ink-muted">
          <li>Vino una sola vez por pantalla; el texto encima va en on-vino.</li>
          <li>
            Salvia solo para pagado y coral solo para vencido, rechazado o
            error. No son decorativos.
          </li>
          <li>
            Nunca texto salvia o arcilla sobre crema: usa las variantes -text
            sobre -soft.
          </li>
          <li>
            Sobre arcilla, salvia o coral como relleno, el texto va en on-fill.
          </li>
          <li>
            Belanosima solo en titulares, montos y logo; Inter en todo lo demás.
          </li>
          <li>Sin emoji, sin degradados y sin colores sueltos de Tailwind.</li>
          <li>Montos con signo y dos decimales: $150.00.</li>
        </ul>
      </Section>
    </main>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-6 border-t border-line pt-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-title">{title}</h2>
        <p className="max-w-2xl text-body text-ink-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Sample({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-label font-normal text-ink-muted">{label}</span>
      {children}
    </div>
  );
}
