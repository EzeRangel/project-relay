# Home v0.1: estructura

Fuentes en claude.ai:

- Estructura y copy: https://claude.ai/artifact/JnTi47gGRAcLaZnWfAp44X
- Borrador visual: https://claude.ai/artifact/3PWke1snBUJQG24Pjt4gas

Implementación: `app/page.tsx` compone las secciones de `components/home/*`. Todo el copy vive en `content/home.ts`.

## Bloques

| # | Bloque | Ancla | Audiencia | CTA |
| --- | --- | --- | --- | --- |
| 0 | Header | — | Todos | Discreto: “Escríbenos” → `#contacto` |
| 1 | Hero | `#inicio` | Negocios | Principal (vino): “Escríbenos por WhatsApp”. Discreto: “Ver cómo funciona” |
| 2 | El problema | `#problema` | Negocios | Ninguno |
| 3 | Cómo funciona | `#como-funciona` | Todos | Ninguno |
| 4 | Por dentro | `#por-dentro` | Gente técnica | Secundario: “Ver el repo” |
| 5 | Contacto | `#contacto` | Negocios | Principal (vino): “Escríbenos por WhatsApp” (`wa.me`) |
| 6 | Footer | — | Todos | Ninguno |

## Supuestos

- **[S1]** El negocio escribe la cita en formato libre; un LLM extrae los datos. En la demo los mensajes están preconfigurados.
- **[S2]** El cobro llega como solicitud a la app bancaria; si no llega, hay QR de respaldo.
- **[S3]** El webhook de pey confirma el pago y Relay avisa primero al negocio y después al cliente por WhatsApp. Una cita sin anticipo también le llega al cliente como «apartada».
- **[S4]** No hay lista de espera: el CTA es un enlace `wa.me` con mensaje prellenado, sin backend.
- **[S5]** “Ver el repo” solo se muestra si `repoUrl` está definido. “Ver la demo” queda oculto hasta que exista el video.
- **[S6]** Solo español y tema claro.
- **[S7]** Estado “Muy pronto”, sin fecha ni precio.
- **[S8]** Proyecto de una persona: sin sección de equipo ni nombre del hackatón.

## Reglas que aplican al home

- Vino una vez por pantalla: solo el botón principal del hero y el del bloque de contacto (pantallas distintas).
- Salvia solo en confirmaciones de pago. Coral solo en la fila de estados de “Por dentro”.
- Belanosima solo en H1, títulos de bloque, títulos de tarjeta, montos y logo.
- Un solo H1, un H2 por bloque, objetivos táctiles de 44px, contenido a 1120px máximo, 96px entre bloques en escritorio y 64px en móvil.
- Sin emoji, degradados, cifras o testimonios inventados, ni precios. CoDi no aparece en H1 ni subheader.

## Pendiente

- Confirmar que el repo es público (`repoUrl`).
- Imagen OG de 1200×630.
- Cuando exista el video de la demo, decidir si va en “Por dentro”, en el hero o en ambos.
