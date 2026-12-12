# Paquete de diseño (referencia)

Archivos originales del brandbook v0.1. Lo que ya está instalado en el proyecto vive fuera de esta carpeta:

| Archivo | Estado |
| --- | --- |
| `relay-tokens.css` | Instalado en `app/relay-tokens.css`. Es la fuente de verdad. |
| `tailwind-v4.css` | Aplicado en `app/globals.css`. |
| `tailwind.config.v3.ts` | Solo referencia. El proyecto usa Tailwind v4 (sin archivo de config). |
| `shadcn-mapping.css` | Solo si más adelante se agrega shadcn/ui. |
| `tokens.json` | Referencia en JSON de los mismos tokens. |

El documento normativo es `docs/DESIGN.md` (tokens y prosa); la decisión y reglas de iconos están en `docs/design-system/ICONS.md`. La instalación ya está aplicada en el proyecto.

La implementación viva está en:

- `app/globals.css` — orden de capas, tema de Tailwind y animación de pago.
- `app/relay-tokens.css` — variables, tema oscuro y clases de texto.
- `app/fonts.ts` — Belanosima + Inter con `next/font`.
- `components/RelayLogo.tsx` — logo.
- `components/ui/*` — primitivas de Relay.
- `components/ui/icons.tsx` — set curado de Solar Icons.
- `app/design/page.tsx` — galería de verificación en `/design`.

## Ajustes de integración

- Las clases `.text-display-xl`, `.text-title`, `.text-amount`, `.text-body`, `.text-label` se movieron a `@layer components` dentro de `app/relay-tokens.css` para que las utilidades de Tailwind puedan ajustarlas (por ejemplo `font-normal`). Si se regenera el paquete, conserva ese `@layer`.
- `lib/utils.ts` extiende `tailwind-merge` para que `text-body`, `text-label`, etc. se traten como tamaño de letra y no como color. Sin esto, `cn("text-body", "text-noche")` descartaría una de las dos clases.
