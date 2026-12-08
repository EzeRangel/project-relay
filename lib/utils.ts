import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Los estilos semánticos del sistema (`text-display-xl`, `text-title`,
 * `text-amount`, `text-body`, `text-label`…) usan el prefijo `text-`, que
 * tailwind-merge confundiría con colores. Se registran como tamaños para que
 * convivan con `text-noche`, `text-ink-muted`, etc.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display-xl",
            "display-l",
            "title",
            "amount",
            "body-l",
            "body",
            "label",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
