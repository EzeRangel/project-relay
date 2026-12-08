"use client";

import * as React from "react";
import { Button as UiButton } from "@ui-sdk/react/button";
import { cn } from "@/lib/utils";
import {
  buttonVariants,
  type ButtonVariantProps,
} from "@/components/ui/button-variants";

type ButtonProps = Omit<React.ComponentProps<typeof UiButton>, "className"> &
  ButtonVariantProps & {
    className?: string;
  };

/**
 * Botón de Relay sobre el comportamiento de UI SDK (pendiente, disabled,
 * links con `render`, anuncios para lectores de pantalla).
 * Un botón primario por pantalla.
 */
function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <UiButton
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Button };
export type { ButtonProps };
