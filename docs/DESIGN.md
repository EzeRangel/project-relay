---
version: alpha
name: Relay
description: Sistema de diseño de Relay, cobro de anticipos de citas por WhatsApp. Paleta Winey con salvia solo para "pagado", Belanosima para títulos e Inter para texto.
colors:
  primary: "{colors.vino}"
  crema: "#f5e9e2"
  surface-raised: "#fffaf7"
  line: "#e3cfc4"
  noche: "#0b0014"
  ink-muted: "#5c4a55"
  vino: "#773344"
  on-vino: "#f5e9e2"
  vino-text: "#773344"
  arcilla: "#e3b5a4"
  arcilla-soft: "#f0d6cc"
  arcilla-text: "#5b2533"
  salvia: "#87a878"
  salvia-soft: "#dfe9d6"
  salvia-text: "#3e5a33"
  coral: "#d44d5c"
  coral-soft: "#f7dcdc"
  coral-text: "#9b2a38"
  on-fill: "#0b0014"
  focus-ring: "#773344"
  dark:
    crema: "#0b0014"
    surface-raised: "#1c1020"
    line: "#34233a"
    noche: "#f5e9e2"
    ink-muted: "#b9a6ad"
    vino: "#8c3d51"
    on-vino: "#f5e9e2"
    vino-text: "#e3b5a4"
    arcilla: "#e3b5a4"
    arcilla-soft: "#2c1a24"
    arcilla-text: "#e3b5a4"
    salvia: "#a9c79a"
    salvia-soft: "#1f2b1b"
    salvia-text: "#a9c79a"
    coral: "#f08a95"
    coral-soft: "#3a1520"
    coral-text: "#f08a95"
    on-fill: "#0b0014"
    focus-ring: "#e3b5a4"
typography:
  display-xl:
    fontFamily: Belanosima
    fontSize: 56px
    fontWeight: 700
    lineHeight: 60px
    letterSpacing: -0.02em
  display-l:
    fontFamily: Belanosima
    fontSize: 36px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.015em
  title:
    fontFamily: Belanosima
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.005em
  amount:
    fontFamily: Belanosima
    fontSize: 32px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.01em
    fontFeature: '"tnum" 1'
  body-l:
    fontFamily: Inter
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
  body:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
  label:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.01em
rounded:
  sm: 6px
  md: 12px
  lg: 20px
  pill: 999px
spacing:
  space-1: 4px
  space-2: 8px
  space-3: 12px
  space-4: 16px
  space-6: 24px
  space-8: 32px
omitted:
  - section: motion
    reason: "El brandbook v0.1 no define movimiento."
components:
  button-primary:
    backgroundColor: "{colors.vino}"
    textColor: "{colors.on-vino}"
    rounded: "{rounded.md}"
    height: 44px
    padding: 16px
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.noche}"
    rounded: "{rounded.md}"
    height: 44px
    padding: 16px
  button-tertiary:
    backgroundColor: "{colors.crema}"
    textColor: "{colors.vino-text}"
    height: 44px
    padding: 16px
  card:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.noche}"
    rounded: "{rounded.md}"
    padding: 16px
  card-meta:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.body}"
  bubble-business:
    backgroundColor: "{colors.arcilla}"
    textColor: "{colors.on-fill}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 12px
  bubble-relay:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.noche}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 12px
  status-pending:
    backgroundColor: "{colors.arcilla-soft}"
    textColor: "{colors.arcilla-text}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
  status-paid:
    backgroundColor: "{colors.salvia-soft}"
    textColor: "{colors.salvia-text}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
  status-expired:
    backgroundColor: "{colors.coral-soft}"
    textColor: "{colors.coral-text}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
  paid-icon:
    backgroundColor: "{colors.salvia}"
    textColor: "{colors.on-fill}"
    rounded: "{rounded.pill}"
  error-fill:
    backgroundColor: "{colors.coral}"
    textColor: "{colors.on-fill}"
  payment-notification:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.noche}"
    rounded: "{rounded.lg}"
    padding: 16px
  payment-amount:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.noche}"
    typography: "{typography.amount}"
---

# Relay

Este archivo sigue el formato [DESIGN.md](https://github.com/google-labs-code/design.md) (versión `alpha`). Los tokens del front matter son los valores normativos y la prosa explica cómo aplicarlos. Los nombres de los tokens son los mismos de `@relay-tokens.css` y `@tokens.json`. `primary` es un alias de `vino` que pide el formato. Los tokens ya están instalados en `app/relay-tokens.css` y mapeados a Tailwind en `app/globals.css`.

## Overview

Relay cobra el anticipo de una cita por WhatsApp. El negocio escribe la cita en un chat y su cliente paga desde su app bancaria. Relay avisa al negocio cuando el banco confirma el pago, así que nadie tiene que revisar capturas de pantalla.

Relay es para negocios con citas, sobre todo salones de uñas y barberías. La marca es equilibrada en género: sirve igual a un salón de uñas que a una barbería, y los ejemplos siempre van en par (Ana en Sun & Sea Nails, Jorge en Barbería de la Costa).

La base es la paleta Winey (vino, noche, crema, arcilla). El verde salvia de la paleta Greenery solo significa "pagado". La tipografía combina Belanosima, redondeada y con carácter, para el logo y los títulos, con Inter para todo el texto. La interfaz es cálida y plana: fondos crema, tarjetas claras con borde de 1px y una sola sombra para lo que flota.

## Colors

La paleta tiene un color de marca, dos neutros cálidos y tres colores de estado. Cada color de estado tiene una variante `-soft` para el fondo y una variante `-text` para el texto.

- **Crema (#f5e9e2):** fondo de página.
- **Surface raised (#fffaf7):** tarjetas, burbujas y paneles sobre crema. En Tailwind la clase es `bg-surface`.
- **Line (#e3cfc4):** bordes y divisores de 1px. No es color de texto.
- **Noche (#0b0014):** texto principal (17:1).
- **Ink muted (#5c4a55):** texto secundario, fechas y metadatos (6.9:1).
- **Vino (#773344):** color de marca. Se usa en el relleno del botón principal, el símbolo del logo y los bloques de identidad. El texto encima va en **on-vino (#f5e9e2)**.
- **Vino text (#773344):** texto o enlace en color de marca sobre crema o surface.
- **Arcilla (#e3b5a4):** acento cálido para las burbujas del negocio y los bloques suaves. El texto encima es siempre `on-fill`.
- **Arcilla soft / text (#f0d6cc / #5b2533):** estado Pendiente.
- **Salvia (#87a878):** confirmación: el anticipo llegó y el lugar está apartado. Se usa en el relleno de íconos y bloques y en el borde de la burbuja de pago confirmado. Nunca va como texto sobre crema (2.2:1).
- **Salvia soft / text (#dfe9d6 / #3e5a33):** estado Pagado.
- **Coral (#d44d5c):** solo para vencido, rechazado o error. Nunca es decorativo.
- **Coral soft / text (#f7dcdc / #9b2a38):** estados Vencido y Rechazado.
- **On fill (#0b0014):** texto sobre arcilla, salvia o coral usados como relleno, en ambos temas.
- **Focus ring (#773344):** anillo de foco de 2px con 2px de separación.

El grupo `dark` tiene los mismos tokens para el tema oscuro, que se activa con la clase `.dark` o con `data-theme="dark"`. El home v0.1 va solo en tema claro.

## Typography

Belanosima va en el logo, los titulares, los títulos de tarjeta y los montos, en 700 para titulares y montos y en 600 para títulos de tarjeta. Todo lo demás va en Inter. Las fuentes se cargan con `next/font/google` desde `@fonts.ts`.

- **display-xl:** titulares de portada (el H1 del hero).
- **display-l:** títulos de pantalla y de bloque.
- **title:** títulos de tarjeta y de sección.
- **amount:** montos de anticipo, siempre con cifras tabulares y dos decimales (`$150.00`).
- **body-l:** texto principal en la landing y mensajes largos.
- **body:** texto de interfaz y burbujas de chat.
- **label:** etiquetas, estados y metadatos.

En CSS, cada estilo existe como clase: `.text-display-xl`, `.text-display-l`, `.text-title`, `.text-amount`, `.text-body-l`, `.text-body`, `.text-label`.

## Layout

La escala de espaciado coincide con la de Tailwind por defecto (`1` = 4px, `2` = 8px, `3` = 12px, `4` = 16px, `6` = 24px, `8` = 32px).

- **space-1:** entre ícono y texto.
- **space-2:** entre burbujas consecutivas y en el padding de los estados.
- **space-3:** padding de las burbujas de chat.
- **space-4:** padding de tarjetas y botones.
- **space-6:** entre bloques dentro de una pantalla.
- **space-8:** márgenes de sección.

En el home, el contenido tiene un ancho máximo de unos 1120px y los bloques se separan 96px en escritorio y 64px en móvil. Estos valores se pueden ajustar al ojo. El diseño es móvil primero: en móvil todo va en una columna. Los objetivos táctiles miden al menos 44px.

## Elevation & Depth

La jerarquía se marca con capas de tono y bordes: fondo crema, tarjetas en surface raised con un borde `line` de 1px. Hay una sola sombra en todo el sistema, `shadow-card`, y solo la llevan los elementos que flotan, como la notificación de cobro y las tarjetas flotantes:

- Claro: `0 1px 2px rgba(11,0,20,0.06), 0 8px 24px rgba(11,0,20,0.08)`
- Oscuro: `0 1px 2px rgba(0,0,0,0.5), 0 8px 24px rgba(0,0,0,0.45)`

En CSS la variable es `--elevation-card` y en Tailwind la clase es `shadow-card`. No hay degradados.

## Shapes

- **sm (6px):** estados, QR y campos pequeños.
- **md (12px):** botones y tarjetas.
- **lg (20px):** burbujas de chat, la notificación de cobro y los bloques de portada.
- **pill (999px):** estados en píldora (`rounded-full`).

Las burbujas tienen la esquina del lado del emisor recortada a `sm`: la del negocio abajo a la derecha y la de Relay abajo a la izquierda. Los íconos son de trazo de 2px con esquinas suaves (Solar Icons `outline`, curados en `components/ui/icons.tsx`). El estilo `line-duotone` se reserva para bloques editoriales y `solid` solo para glifos sobre un relleno de color.

El logo es una burbuja de chat con una palomita, más la palabra "relay" en minúsculas. Úsalo siempre como `@RelayLogo.tsx` (`<RelayLogo size={28} />`, con `onDark` sobre vino o noche) y el símbolo suelto desde `@public/relay-mark.svg`.

## Voice & Content Strategy

- **Tono:** descriptivo y concreto, al estilo de Julian Shapiro. Dice qué hace Relay y qué gana el negocio, sin slogans.
- **Persona y género:** segunda persona y lenguaje neutro: "tu cliente", "tu negocio". Los ejemplos van siempre en par: Ana (acrílicas, Sun & Sea Nails) y Jorge (corte y barba, Barbería de la Costa).
- **Mensaje principal:** el tagline es "Cobra el anticipo de tus citas desde WhatsApp." y el subheader es "Escribes la cita en el chat, tu cliente aprueba el pago en su app bancaria y te avisamos cuando el banco lo confirma. Sin capturas ni transferencias falsas."
- **CoDi:** no es el diferenciador, así que no va en el titular, el subheader ni los títulos. Solo aparece en notas técnicas.
- **Estados:** "Esperando aprobación", "Anticipo pagado", "Cobro vencido" y "Rechazado".
- **Confirmación:** "Ana pagó $150.00. Lugar apartado."
- **Montos:** con signo y dos decimales: `$150.00`.
- **Lanzamiento:** el estado es "Muy pronto", sin fecha ni precio.

## Components

Los valores exactos están en `components` en el front matter. La clase de Tailwind de cada componente está en la lista siguiente.

- **button-primary:** `bg-vino text-on-vino rounded-md h-11 px-4 font-semibold`. Va uno por pantalla.
- **button-secondary:** `bg-surface border border-line text-noche rounded-md h-11 px-4 font-semibold`.
- **button-tertiary** (discreto): `text-vino-text h-11 px-4 font-semibold`, sin fondo propio.
- **card:** `bg-surface border border-line rounded-md`. Lleva `shadow-card` solo si flota.
- **bubble-business:** `bg-arcilla text-on-fill rounded-lg rounded-br-sm px-3 py-2`.
- **bubble-relay:** `bg-surface border border-line rounded-lg rounded-bl-sm px-3 py-2`. Si el pago está confirmado, se le agrega `border-salvia`.
- **status-pending / status-paid / status-expired:** `bg-{color}-soft text-{color}-text rounded-full px-2.5 py-0.5 text-label`, con un punto de 8px en `currentColor` antes del texto. Rechazado usa el mismo estilo que Vencido.
- **paid-icon:** círculo salvia con la palomita en `on-fill`.
- **payment-notification** (mockup de la notificación CoDi): `bg-surface rounded-lg shadow-card border border-line p-4`, con el monto en `text-amount`.

## Do's and Don'ts

- Usa vino una sola vez por pantalla (en el botón principal o en un bloque de marca). El texto encima va en `on-vino`.
- Usa salvia solo para pagado y coral solo para vencido, rechazado o error. Ninguno de los dos es decorativo.
- No pongas texto salvia o arcilla sobre crema, porque no cumple el contraste. Usa las variantes `-text` sobre `-soft`.
- Sobre arcilla, salvia o coral como relleno, el texto va en `on-fill`, en ambos temas.
- Usa Belanosima solo en titulares, montos y logo. Todo lo demás va en Inter.
- No uses emoji en la interfaz ni degradados.
- No uses colores sueltos de Tailwind (`bg-white`, `text-gray-*`, `bg-blue-*`, `bg-green-*`): reemplázalos por los tokens.
- No menciones CoDi en el titular.
- No uses ejemplos de un solo género.
