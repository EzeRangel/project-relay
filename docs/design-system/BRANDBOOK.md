# Relay — brandbook v0.1

> Copia del brandbook publicado en claude.ai: https://claude.ai/artifact/RVWTYMMJHL84NUYM8qnx8o
> Los tokens de ese artifact son idénticos a `docs/design-system/tokens.json`. Los tokens normativos están en `docs/DESIGN.md` y `app/relay-tokens.css`; este archivo guarda la prosa: por qué la paleta, voz y tono, y supuestos.

**Cobra el anticipo de tus citas desde WhatsApp.**
Tu cliente paga desde su app bancaria. Sin capturas ni transferencias falsas.

Relay convierte una conversación en un compromiso. El negocio escribe “Ana, acrílicas el jueves a las 5, son 450, que deje 150 de anticipo” y Relay le manda a Ana una solicitud de cobro CoDi a su app bancaria. Ana aprueba con su huella, el dinero llega y el lugar queda apartado.

Este es un brandbook ligero para la fase de hackatón: suficiente para que la demo, el pitch y la landing se vean como una sola marca. No es un sistema de componentes de producción todavía.

## Por qué esta paleta: Winey + un toque de Greenery

Elegimos **Winey** como base y tomamos **un solo color de Greenery** (salvia) para el momento de confirmación.

| Paleta | Lo que transmite | Por qué no como base |
| --- | --- | --- |
| Greenery | Calma, bienestar, spa | Se lee como spa o salud; poco contraste para texto; la salvia sí nos sirve como “confirmado”. |
| Pastel | Juguetón, infantil | Rosa + amarillo + celeste empuja la marca a lo femenino y a lo lúdico; resta confianza en algo que mueve dinero. |
| Purplish | Nocturno, tech, fintech | El rosa intenso y el lavanda se sienten de app de citas o de cripto; el berenjena es bonito pero frío. |
| **Winey** | **Cálido, premium, de oficio** | **Elegida.** |

**Equilibrio de género.** El vino, el noche y la crema son los colores de una barbería clásica (piel, madera, whisky) y al mismo tiempo los de un salón de uñas cuidado (esmalte borgoña, nude, rosa arcilla). Ningún color de la base es “de niña” ni “de hombre”: todos son materiales. El rosa aparece apagado (arcilla), nunca chicle; el oscuro es berenjena-negro, no negro “gamer”.

**Confianza.** Relay toca dinero. El vino profundo y el noche con contraste 17:1 se sienten serios como un banco, sin ser azul de banco.

**Semántica clara.** Cada estado de un cobro tiene su color y se distingue por claridad, no solo por tono:

- **Pendiente** → arcilla (esperando aprobación)
- **Pagado / Lugar apartado** → salvia (el único verde de la marca: el dinero llegó)
- **Vencido / Rechazado** → coral (el `#d44d5c` de Winey, reservado solo para esto)

## Fundamentos visuales

- **Fondo crema, no blanco.** `crema` es el papel de la marca; `surface-raised` para tarjetas y burbujas. En tema oscuro, todo se invierte a noche.
- **Vino una vez por pantalla.** El botón principal (“Enviar cobro”), el símbolo o un bloque de identidad. Texto sobre vino: `on-vino`.
- **Texto siempre con su par.** Usa `noche` o `ink-muted` sobre crema, `vino-text` para enlaces. Sobre `arcilla`, `salvia` o `coral` como relleno, el texto es noche fijo `#0b0014` en ambos temas. Nunca texto salvia o arcilla sobre crema.
- **Formas suaves.** `radius-lg` (20px) en burbujas y la notificación CoDi; `radius-md` (12px) en botones y tarjetas. Una sola sombra: `shadow-card`.
- **Montos en grande.** El anticipo es el protagonista: estilo `amount`, cifras tabulares, siempre con signo y dos decimales: `$150.00`.
- **Sin emoji en la interfaz**, sin degradados. Íconos de trazo de 2px con puntas redondas (estilo Lucide), en `noche` o `vino-text`.

## Tipografía

- **Belanosima** (display): sans geométrica con curvas amplias y terminales con carácter, un poco retro. Se siente de letrero de local de barrio y de empaque de producto de belleza a la vez, sin ser delicada ni ruda. Pesos 400, 600 y 700: 700 para titulares, montos y el wordmark; 600 para títulos de tarjeta.
- **Inter** (texto): neutra y muy legible en pantallas pequeñas. Para todo lo demás.
- Ambas de Google Fonts, cargadas con `next/font` en `app/fonts.ts`.

## Logo

Símbolo: una **burbuja de conversación que se cierra con una palomita**. La conversación de WhatsApp se vuelve compromiso. Wordmark: “relay” en minúsculas, Belanosima 700. Implementado en `components/RelayLogo.tsx`. Es una propuesta de trabajo, no un logo final.

## Voz y tono

Relay habla como una recepcionista eficiente: corto, cálido, sin tecnicismos bancarios.

**Mensaje oficial (aprobado por Ezequiel)**

- Tagline: **“Cobra el anticipo de tus citas desde WhatsApp.”**
- Subheadline: “Escribes la cita en el chat, tu cliente aprueba el pago en su app bancaria y te avisamos cuando el banco lo confirma. Sin capturas ni transferencias falsas.”
- CoDi es la tecnología, no el diferenciador: no lo uses en titulares ni taglines. Puede aparecer en el detalle técnico o en el pitch del hackatón.

Reglas:

- **Neutral en género.** Decimos “tu cliente”, “tu negocio”, “quien reserva”. Nunca “la dueña” ni “tu clienta” en la interfaz. En el pitch alternamos ejemplos: Ana en un salón de uñas, Jorge en una barbería.
- **Tutea.** “Te avisamos cuando pague”, no “Le notificaremos”.
- **Primero el hecho, luego el detalle.** “Ana pagó $150.00. Lugar apartado.” y debajo el servicio y la hora.
- **Nunca culpes a quien reserva.** “El cobro venció” en vez de “Ana no pagó”.
- **Palabras de la marca:** anticipo, apartar, lugar, cobro, aprobar con tu huella. **Evita:** transferencia, comprobante, captura, CLABE, depósito.

## Componentes (demo)

Logo · Botón · Estado · Conversación de WhatsApp · Solicitud de cobro CoDi · Respaldo QR y enlace · Tarjeta de cita. En el repo viven como primitivas en `components/ui/*` y se ven en `/design`.

## Supuestos (por confirmar)

1. **No hay logo previo**; el símbolo y el wordmark son propuesta.
2. La notificación CoDi la dibuja **la app bancaria de cada cliente**, no Relay. Nosotros solo controlamos el concepto, el nombre del beneficiario y el monto. Hay que confirmar con la API de pey el largo máximo del concepto.
3. Los mensajes de WhatsApp se ven con los colores de WhatsApp en el teléfono real; nuestro mockup usa la paleta de Relay para el pitch, no imita la interfaz de WhatsApp.
4. Dominio del enlace de pago (`relay.mx/p/…`) es un marcador de posición.
5. Nombres de negocios de ejemplo inventados: “Sun & Sea Nails” y “Barbería de la Costa”.
