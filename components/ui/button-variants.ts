import { cva, type VariantProps } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-body font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed data-disabled:cursor-not-allowed data-disabled:opacity-50 data-pending:cursor-wait",
  {
    variants: {
      variant: {
        primary: "bg-vino text-on-vino hover:bg-vino/90",
        secondary:
          "border border-line bg-surface text-noche hover:bg-arcilla-soft/60",
        tertiary: "text-vino-text underline-offset-4 hover:underline",
        destructive: "bg-coral text-on-fill hover:bg-coral/90",
      },
      size: {
        default: "h-11 px-4",
        sm: "h-9 px-3 text-label",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
