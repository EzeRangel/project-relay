import { cn } from "@/lib/utils";

interface RelayLogoProps {
  /** Tamaño del símbolo en píxeles. */
  size?: number;
  /** Invierte el símbolo para fondos vino o noche. */
  onDark?: boolean;
  /** Oculta la palabra «relay» y deja solo el símbolo. */
  markOnly?: boolean;
  className?: string;
}

/**
 * Logo de Relay: burbuja de chat con palomita + palabra «relay» en Belanosima.
 * Sobre vino o noche, usa `onDark`.
 */
export function RelayLogo({
  size = 28,
  onDark = false,
  markOnly = false,
  className,
}: RelayLogoProps) {
  const bubble = onDark ? "var(--on-vino)" : "var(--vino)";
  const check = onDark ? "var(--vino)" : "var(--on-vino)";

  return (
    <span
      className={cn("inline-flex items-center gap-2", className)}
      role={markOnly ? "img" : undefined}
      aria-label={markOnly ? "Relay" : undefined}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <rect
          x="2"
          y="2"
          width="28"
          height="22"
          rx="6"
          style={{ fill: bubble }}
        />
        <path d="M7 22v8l8-6Z" style={{ fill: bubble }} />
        <path
          d="m10 12.5 3.8 3.8 7.7-7.7"
          style={{ stroke: check }}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!markOnly && (
        <span
          className={cn(
            "font-display font-bold lowercase leading-none tracking-tight",
            onDark ? "text-on-vino" : "text-noche",
          )}
          style={{ fontSize: size * 0.95 }}
        >
          relay
        </span>
      )}
    </span>
  );
}
