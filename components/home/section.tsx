import * as React from "react";
import { cn } from "@/lib/utils";

/** Ancho máximo y márgenes laterales del home. */
export function Container({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("mx-auto w-full max-w-[1120px] px-4 sm:px-6", className)}
      {...props}
    />
  );
}

/** Título de bloque (H2) en Belanosima. */
export function SectionTitle({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  return <h2 className={cn("text-display-l", className)} {...props} />;
}

/** Bloque con ancla y ritmo vertical: 64px en móvil, 96px en escritorio. */
export function Section({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("scroll-mt-20 py-16 sm:py-24", className)}
      {...props}
    />
  );
}
