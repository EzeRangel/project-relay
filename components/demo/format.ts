import type { Status } from "@/components/ui/status-badge";
import type { DemoState } from "@/lib/demo/service";

/** Montos en la interfaz: siempre con signo y dos decimales (`$150.00`). */
export function formatAmount(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** La interfaz no lleva emoji, aunque el mensaje real de WhatsApp sí. */
export function withoutEmoji(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}️?\s*/gu, "")
    .trim();
}

export const clock = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

type CommitmentStatus = DemoState["commitments"][number]["status"];

export const COMMITMENT_STATUS: Record<
  CommitmentStatus,
  { status: Status; label: string }
> = {
  draft: { status: "pending", label: "Por cobrar anticipo" },
  awaiting_deposit: { status: "pending", label: "Esperando anticipo" },
  confirmed: { status: "paid", label: "Anticipo pagado" },
  completed: { status: "pending", label: "Falta el saldo" },
  settled: { status: "paid", label: "Liquidada" },
  cancelled: { status: "neutral", label: "Cancelada" },
};

type ChargeStatus = DemoState["charges"][number]["status"];

export const CHARGE_STATUS: Record<
  ChargeStatus,
  { status: Status; label: string }
> = {
  pending: { status: "pending", label: "Esperando aprobación" },
  paid: { status: "paid", label: "Pagado" },
  expired: { status: "expired", label: "Cobro vencido" },
  failed: { status: "rejected", label: "No se envió" },
};

export const CHARGE_METHOD: Record<
  DemoState["charges"][number]["method"],
  string
> = {
  codi_pn: "Solicitud CoDi",
  codi_qr: "QR CoDi",
  link: "Link de pago",
};
