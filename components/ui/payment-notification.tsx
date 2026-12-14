import * as React from "react";
import { CheckSolidIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

function PaidIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-salvia text-on-fill",
        className,
      )}
      {...props}
    >
      <CheckSolidIcon className="size-4" />
    </span>
  );
}

interface PaymentNotificationProps extends React.ComponentProps<"div"> {
  /** Monto con signo y dos decimales: `$150.00`. */
  amount: string;
}

/**
 * Mockup de la notificación de cobro: la única sombra del sistema.
 * El monto va siempre en Belanosima con cifras tabulares.
 */
function PaymentNotification({
  amount,
  className,
  children,
  ...props
}: PaymentNotificationProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface p-4 shadow-card",
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-label text-ink-muted">Anticipo recibido</p>
          <p className="text-amount">{amount}</p>
          <p className="text-body text-ink-muted">
            {children ?? "Pago confirmado. Lugar apartado."}
          </p>
        </div>
        <PaidIcon />
      </div>
    </div>
  );
}

export { PaidIcon, PaymentNotification };
