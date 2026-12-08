import * as React from "react";
import { cn } from "@/lib/utils";

type Status = "pending" | "paid" | "expired" | "rejected" | "neutral";

const STATUS_STYLES: Record<Status, { className: string; label: string }> = {
  pending: {
    className: "bg-arcilla-soft text-arcilla-text",
    label: "Esperando aprobación",
  },
  paid: {
    className: "bg-salvia-soft text-salvia-text",
    label: "Anticipo pagado",
  },
  expired: {
    className: "bg-coral-soft text-coral-text",
    label: "Cobro vencido",
  },
  rejected: {
    className: "bg-coral-soft text-coral-text",
    label: "Rechazado",
  },
  /** Sin significado de cobro (por ejemplo, cancelada): ni salvia ni coral. */
  neutral: {
    className: "border border-line bg-crema text-ink-muted",
    label: "Sin estado",
  },
};

interface StatusBadgeProps extends React.ComponentProps<"span"> {
  status: Status;
}

/**
 * Estado de cobro en píldora, con el punto de 8px en `currentColor`.
 * Salvia solo para pagado; coral solo para vencido, rechazado o error.
 */
function StatusBadge({
  status,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  const style = STATUS_STYLES[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-label",
        style.className,
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-current" />
      {children ?? style.label}
    </span>
  );
}

export { StatusBadge };
export type { Status };
