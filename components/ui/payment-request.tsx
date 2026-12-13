import * as React from "react";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/status-badge";

interface PaymentRequestProps extends React.ComponentProps<"div"> {
  /** Negocio que cobra, como aparece en la solicitud. */
  business?: string;
  /** Monto con signo y dos decimales: `$150.00`. */
  amount: string;
  /** Concepto del cobro: servicio y hora. */
  concept: string;
  /** Estado del cobro. Por defecto, esperando aprobación. */
  status?: "pending" | "paid";
}

/**
 * Mockup de la solicitud de cobro que le llega a tu cliente en su app
 * bancaria, todavía sin aprobar. Comparte forma con `PaymentNotification`.
 */
function PaymentRequest({
  business,
  amount,
  concept,
  status = "pending",
  className,
  ...props
}: PaymentRequestProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-lg border border-line bg-surface p-4 shadow-card",
        className,
      )}
      {...props}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-label font-normal text-ink-muted">
          Solicitud de cobro{business && ` · ${business}`}
        </p>
        <StatusBadge status={status} />
      </div>
      <p className="text-amount">{amount}</p>
      <p className="text-label font-normal text-ink-muted">{concept}</p>
    </div>
  );
}

export { PaymentRequest };
