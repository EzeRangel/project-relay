import { cn } from "@/lib/utils";

const linkClass =
  "font-semibold text-vino-text underline-offset-4 hover:underline";

/**
 * Atribución visible que exige la licencia CC BY 4.0 de Solar Icons.
 * Va en cualquier superficie pública que use los iconos.
 */
export function IconCredit({ className }: { className?: string }) {
  return (
    <p className={cn("text-label font-normal text-ink-muted", className)}>
      Iconos:{" "}
      <a
        href="https://solar-icons.dev"
        target="_blank"
        rel="noreferrer"
        className={linkClass}
      >
        Solar Icons
      </a>{" "}
      de{" "}
      <a
        href="https://www.figma.com/community/file/1166831539721848736"
        target="_blank"
        rel="noreferrer"
        className={linkClass}
      >
        480 Design
      </a>{" "}
      ·{" "}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noreferrer"
        className={linkClass}
      >
        CC BY 4.0
      </a>
    </p>
  );
}
