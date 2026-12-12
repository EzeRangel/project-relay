# Relay: aplicar la identidad visual en el proyecto Next.js

Instrucciones para el agente de frontend. Brandbook de referencia (visual): https://claude.ai/artifact/RVWTYMMJHL84NUYM8qnx8o

## Archivos de este paquete

| Archivo | Destino en el proyecto | Qué es |
| --- | --- | --- |
| `relay-tokens.css` | `app/relay-tokens.css` | Variables CSS (claro y oscuro), base y estilos de texto. Fuente de verdad. |
| `tailwind-v4.css` | contenido de `app/globals.css` | Solo si el proyecto usa Tailwind v4 (`@import "tailwindcss"`). |
| `tailwind.config.v3.ts` | fusionar en `tailwind.config.ts` | Solo si usa Tailwind v3 (`@tailwind base;`). |
| `shadcn-mapping.css` | al final de `app/globals.css` | Solo si existe `components.json` (shadcn/ui). |
| `fonts.ts` | `app/fonts.ts` | Belanosima + Inter con `next/font/google`. |
| `RelayLogo.tsx` | `components/RelayLogo.tsx` | Símbolo + wordmark. |
| `public/relay-mark*.svg` | `public/` | Símbolo suelto (favicon, OG). |
| `tokens.json` | opcional | Los mismos tokens en JSON, con notas de uso. |

## Pasos

1. **Detecta la versión de Tailwind** en `package.json` y en `app/globals.css` (si `src/app`, ajusta rutas).
   - v4: reemplaza el bloque de tema/colores de `globals.css` por `tailwind-v4.css`; conserva cualquier otra regla propia.
   - v3: fusiona `tailwind.config.v3.ts` en el config existente y añade `@import "./relay-tokens.css";` en `globals.css` (antes de las directivas `@tailwind` si usan postcss-import; si no, pega el contenido del archivo después de ellas).
   - Sin Tailwind: importa `relay-tokens.css` en `app/layout.tsx` y usa las variables directamente.
2. **Fuentes:** crea `app/fonts.ts` y en `app/layout.tsx` agrega `className={`${belanosima.variable} ${inter.variable}`}` al `<html>`, más `lang="es"`. Elimina las fuentes anteriores (por ejemplo Geist) y sus variables.
3. **shadcn/ui:** si existe, pega `shadcn-mapping.css` y borra los valores oklch/hsl que shadcn generó en `:root` y `.dark`. Así los componentes de shadcn toman la paleta sin tocarlos.
4. **Tema oscuro:** clase `.dark` en `<html>` (next-themes con `attribute="class"`) o `data-theme="dark"`. Ambos funcionan. Si la demo no necesita modo oscuro, deja el tema claro por defecto.
5. **Logo:** reemplaza el logo o el texto actual del header por `<RelayLogo size={28} />`. Sobre fondo vino o noche usa `onDark`. Usa `public/relay-mark.svg` como favicon (`app/icon.svg`).
6. **Reemplaza colores sueltos** (`bg-white`, `text-gray-*`, `bg-blue-*`, `bg-green-*`, etc.) por los tokens de la tabla de abajo.
7. Verifica con `next build` y revisa en el navegador los dos ejemplos (salón y barbería) en claro y oscuro.

## Clases de Tailwind resultantes

| Uso | Clases |
| --- | --- |
| Fondo de página | `bg-crema text-noche` |
| Tarjeta / panel | `bg-surface border border-line rounded-md shadow-card` (sombra solo si flota) |
| Texto secundario | `text-ink-muted` |
| Enlace / texto de marca | `text-vino-text` |
| Botón principal (1 por pantalla) | `bg-vino text-on-vino rounded-md h-11 px-4 font-semibold` |
| Botón secundario | `bg-surface border border-line text-noche rounded-md h-11 px-4 font-semibold` |
| Botón discreto | `text-vino-text h-11 px-4 font-semibold` |
| Burbuja del negocio (chat) | `bg-arcilla text-on-fill rounded-lg rounded-br-sm px-3 py-2` |
| Burbuja de Relay | `bg-surface border border-line rounded-lg rounded-bl-sm px-3 py-2` |
| Burbuja de pago confirmado | la anterior + `border-salvia` |
| Estado Pendiente | `bg-arcilla-soft text-arcilla-text rounded-full px-2.5 py-0.5 text-label` |
| Estado Pagado | `bg-salvia-soft text-salvia-text rounded-full px-2.5 py-0.5 text-label` |
| Estado Vencido / Rechazado | `bg-coral-soft text-coral-text rounded-full px-2.5 py-0.5 text-label` |
| Titular | `text-display-xl` / `text-display-l` |
| Título de tarjeta | `text-title` |
| Monto | `text-amount` (cifras tabulares, siempre `$150.00`) |
| Notificación CoDi (mockup) | `bg-surface rounded-lg shadow-card border border-line p-4` |

Los estados llevan un punto de 8px en `currentColor` antes del texto. En Tailwind v3 la utilidad es `bg-vino-text` / `text-vino-text`, igual que en v4.

## Reglas que no se negocian

- **Vino una sola vez por pantalla** (botón principal o bloque de marca). Texto sobre vino: `text-on-vino`.
- **Salvia significa pagado, coral significa vencido o error.** No los uses como decoración. Nunca texto salvia o arcilla sobre crema (no cumple contraste); usa las variantes `-text` sobre `-soft`.
- Sobre `arcilla`, `salvia` o `coral` como relleno, el texto es `text-on-fill` (#0b0014) en ambos temas.
- **Belanosima** solo para titulares, montos y el logo (700; 600 en títulos de tarjeta). Todo lo demás en Inter.
- Radios: `rounded-sm` 6px, `rounded-md` 12px (botones, tarjetas), `rounded-lg` 20px (burbujas, CoDi), `rounded-full` para estados. En v4 estos reemplazan los valores por defecto de Tailwind a propósito.
- Espaciado: la escala por defecto de Tailwind ya coincide (1=4px, 2=8px, 3=12px, 4=16px, 6=24px, 8=32px).
- Sin emoji en la interfaz, sin degradados. Íconos de trazo 2px con esquinas suaves (Solar Icons `outline`, curados en `components/ui/icons.tsx`). `line-duotone` solo en bloques editoriales y `solid` solo sobre un relleno de color.
- **Copy neutro en género:** “tu cliente”, “tu negocio”. Ejemplos de demo en pares: Ana (acrílicas, Uñas Lupita) y Jorge (corte y barba, Barbería Don Beto).
- Estados en texto: “Esperando aprobación”, “Anticipo pagado”, “Cobro vencido”, “Rechazado”. Confirmación: “Ana pagó $150.00. Lugar apartado.”
