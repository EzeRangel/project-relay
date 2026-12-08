import * as React from "react";
import { cn } from "@/lib/utils";

interface ChatBubbleProps extends React.ComponentProps<"div"> {
  /** `business` es el negocio; `relay` es el asistente. */
  from: "business" | "relay";
  /** En una burbuja de Relay, marca el pago confirmado con borde salvia. */
  paid?: boolean;
}

/**
 * Burbuja de WhatsApp. La esquina del lado del emisor va recortada a 6px:
 * abajo a la derecha para el negocio y abajo a la izquierda para Relay.
 */
function ChatBubble({
  from,
  paid = false,
  className,
  ...props
}: ChatBubbleProps) {
  return (
    <div
      className={cn(
        "max-w-[85%] whitespace-pre-line px-3 py-2 text-body",
        from === "business"
          ? "self-end rounded-lg rounded-br-sm bg-arcilla text-on-fill"
          : "self-start rounded-lg rounded-bl-sm border border-line bg-surface text-noche",
        from === "relay" && paid && "border-salvia",
        className,
      )}
      {...props}
    />
  );
}

export { ChatBubble };
