/**
 * Copy del home v0.1. Cambia el texto aquí sin tocar componentes.
 * La estructura vive en `app/page.tsx` y `components/home/*`.
 */

/** Número de WhatsApp de contacto, solo dígitos con código de país (p. ej. "5215512345678"). */
const WHATSAPP_NUMBER = "526674794283";
const WHATSAPP_MESSAGE =
  "Hola, tengo un negocio con citas y quiero probar Relay.";

/** Sin número, el CTA lleva al bloque de contacto en vez de a un enlace roto. */
export const whatsappHref = WHATSAPP_NUMBER
  ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`
  : "#contacto";

export const home = {
  meta: {
    title: "Relay · Cobra el anticipo de tus citas desde WhatsApp",
    description:
      "Tu cliente paga desde su app bancaria. Sin capturas ni transferencias falsas.",
  },

  header: {
    links: [
      { label: "Cómo funciona", href: "#como-funciona" },
      { label: "Por dentro", href: "#por-dentro" },
      { label: "Demo en vivo", href: "/demo" },
    ],
    cta: { label: "Escríbenos", href: "#contacto" },
  },

  hero: {
    title: "Cobra el anticipo de tus citas desde WhatsApp.",
    subtitle:
      "Escribes la cita en el chat, tu cliente aprueba el pago en su app bancaria y te avisamos cuando el banco lo confirma. Sin capturas ni transferencias falsas.",
    primary: { label: "Escríbenos por WhatsApp", href: whatsappHref },
    secondary: { label: "Ver cómo funciona", href: "#como-funciona" },
    note: "Muy pronto. Estamos abriendo con pocos negocios.",
    conversation: {
      business: "Sun & Sea Nails",
      request: "Ana, acrílicas el jueves a las 5, son 450, anticipo de 150",
      reply:
        "Listo. Le mandé a Ana la solicitud de $150.00. Te aviso cuando pague.",
      bankLabel: "En el banco de Ana",
      concept: "Anticipo acrílicas · jue 5:00 p. m.",
      amount: "$150.00",
      confirmation: {
        lead: "Ana pagó $150.00.",
        rest: "Lugar apartado.",
        detail: "Acrílicas, jueves 5:00 p. m.",
      },
    },
  },

  features: {
    title: "Todo pasa en el chat que ya usas.",
    /** `{business}` se reemplaza por el negocio de `week`. */
    intro:
      "Hoy pides el anticipo, tu cliente te manda una foto de la transferencia y tú abres el banco para ver si de verdad llegó. Con Relay, así se ve una semana de {business}, del primer mensaje al corte del sábado.",
    /**
     * Semana que se muestra. El selector entre negocios se quitó mientras
     * Relay atienda un solo tipo de negocio; `weeks` guarda las demás para
     * cuando vuelva.
     */
    week: "barber",
    /** Una nota por paso de la semana. `{name}` es el cliente del ejemplo. */
    notes: [
      {
        title: "Escribes la cita como se la dirías a tu asistente.",
        body: "Nombre, servicio, día, hora, precio y anticipo, en tus palabras y en el orden que quieras. Relay arma el cobro sin formularios ni otra app que aprender. Si falta un dato, como el celular, te lo pregunta.",
        question: "¿Y si Relay entiende mal?",
        answer:
          "Antes de cobrar te muestra el resumen con el servicio, la hora y los montos. No se manda nada hasta que respondes SÍ.",
      },
      {
        title: "Tu cliente paga desde su banco, sin descargar nada.",
        body: "A {name} le llega una solicitud por el monto exacto, a nombre de tu negocio, y la aprueba con su huella. No crea una cuenta ni copia datos bancarios.",
        question: "¿Y si su banco no tiene esa opción?",
        answer:
          "Por ahora Relay solo cobra por CoDi, así que necesita un banco que lo tenga activado. Si no se puede mandar el cobro, Relay te avisa en el chat. Si vence, le mandas uno nuevo desde ahí mismo.",
      },
      {
        title: "Sabes que pagó porque lo confirma el banco.",
        body: "Relay te avisa en el chat en cuanto el banco confirma el pago, no cuando alguien manda una foto. {name} recibe por WhatsApp la confirmación de su lugar.",
        question: "¿El dinero pasa por Relay?",
        answer: "No. El anticipo llega directo a tu cuenta.",
      },
      {
        title: "Cobras el resto con un mensaje.",
        body: "Al terminar la cita escribes «Cóbrale el resto a {name}». Relay ya sabe cuánto falta, así que no sacas cuentas ni buscas el anticipo en la libreta.",
        question: "¿Y si cancela?",
        answer: "Escribes «{name} canceló» y Relay cancela su cita.",
      },
      {
        title: "Sabes cómo va tu semana sin abrir la libreta.",
        body: "Le preguntas a Relay cómo vas y te dice cuánto cobraste, cuánto falta y quién te debe. También cuántos lugares quedaron apartados con anticipo en vez de quedar en el aire.",
        question: "¿Necesito una computadora?",
        answer: "No. Todo pasa en el WhatsApp que ya usas en tu celular.",
      },
    ],
    /** La misma semana en varios negocios. Hoy solo se muestra `week`. */
    weeks: [
      {
        id: "nails",
        business: "Sun & Sea Nails",
        name: "Ana",
        steps: [
          {
            day: "Lunes",
            time: "10:14 a. m.",
            messages: [
              {
                kind: "business",
                text: "Ana, acrílicas el jueves a las 5, son 450, anticipo de 150. Su cel es 667 123 4567",
              },
              {
                kind: "relay",
                text: "Acrílicas para Ana, jueves 5:00 p. m. Total $450.00, anticipo $150.00. ¿Le mando el cobro? Responde SÍ.",
              },
              { kind: "business", text: "SÍ" },
              { kind: "relay", text: "Listo. Te aviso cuando Ana pague." },
            ],
          },
          {
            day: "Lunes",
            time: "10:15 a. m.",
            messages: [
              {
                kind: "bank",
                label: "En el banco de Ana",
                amount: "$150.00",
                concept: "Anticipo acrílicas · jue 5:00 p. m.",
              },
            ],
          },
          {
            day: "Lunes",
            time: "10:21 a. m.",
            messages: [
              {
                kind: "paid",
                lead: "Ana pagó $150.00.",
                rest: "Lugar apartado.",
                detail: "Acrílicas, jueves 5:00 p. m.",
              },
              {
                kind: "client",
                label: "En el WhatsApp de Ana",
                text: "Tu lugar quedó apartado: acrílicas, jueves 5:00 p. m. Recibimos tu anticipo de $150.00.",
              },
            ],
          },
          {
            day: "Jueves",
            time: "6:40 p. m.",
            messages: [
              { kind: "business", text: "Cóbrale el resto a Ana" },
              {
                kind: "relay",
                text: "Le cobro a Ana $300.00 del saldo de acrílicas. ¿Le mando el cobro? Responde SÍ.",
              },
              { kind: "business", text: "SÍ" },
              {
                kind: "paid",
                lead: "Ana pagó $300.00.",
                rest: "Cita liquidada.",
                detail: "Acrílicas, jueves 5:00 p. m.",
              },
            ],
          },
          {
            day: "Sábado",
            time: "8:00 p. m.",
            messages: [
              { kind: "business", text: "¿Cómo voy esta semana?" },
              {
                kind: "summary",
                title: "Tu semana hasta hoy",
                rows: [
                  { label: "Cobrado", value: "$2,350.00" },
                  { label: "Por cobrar", value: "$400.00" },
                  { label: "Faltas evitadas", value: "3" },
                  { label: "Te deben", value: "Sofía $250.00, Mariana $150.00" },
                ],
              },
            ],
          },
        ],
      },
      {
        id: "barber",
        business: "Barbería de la Costa",
        name: "Jorge",
        steps: [
          {
            day: "Miércoles",
            time: "4:02 p. m.",
            messages: [
              {
                kind: "business",
                text: "Jorge, corte y barba el sábado a las 11, son 250, anticipo de 100. Su cel es 667 765 4321",
              },
              {
                kind: "relay",
                text: "Corte y barba para Jorge, sábado 11:00 a. m. Total $250.00, anticipo $100.00. ¿Le mando el cobro? Responde SÍ.",
              },
              { kind: "business", text: "SÍ" },
              { kind: "relay", text: "Listo. Te aviso cuando Jorge pague." },
            ],
          },
          {
            day: "Miércoles",
            time: "4:03 p. m.",
            messages: [
              {
                kind: "bank",
                label: "En el banco de Jorge",
                amount: "$100.00",
                concept: "Anticipo corte y barba · sáb 11:00 a. m.",
              },
            ],
          },
          {
            day: "Miércoles",
            time: "4:09 p. m.",
            messages: [
              {
                kind: "paid",
                lead: "Jorge pagó $100.00.",
                rest: "Lugar apartado.",
                detail: "Corte y barba, sábado 11:00 a. m.",
              },
              {
                kind: "client",
                label: "En el WhatsApp de Jorge",
                text: "Tu lugar quedó apartado: corte y barba, sábado 11:00 a. m. Recibimos tu anticipo de $100.00.",
              },
            ],
          },
          {
            day: "Sábado",
            time: "12:05 p. m.",
            messages: [
              { kind: "business", text: "Cóbrale el resto a Jorge" },
              {
                kind: "relay",
                text: "Le cobro a Jorge $150.00 del saldo de corte y barba. ¿Le mando el cobro? Responde SÍ.",
              },
              { kind: "business", text: "SÍ" },
              {
                kind: "paid",
                lead: "Jorge pagó $150.00.",
                rest: "Cita liquidada.",
                detail: "Corte y barba, sábado 11:00 a. m.",
              },
            ],
          },
          {
            day: "Sábado",
            time: "8:00 p. m.",
            messages: [
              { kind: "business", text: "¿Cómo voy esta semana?" },
              {
                kind: "summary",
                title: "Tu semana hasta hoy",
                rows: [
                  { label: "Cobrado", value: "$3,120.00" },
                  { label: "Por cobrar", value: "$370.00" },
                  { label: "Faltas evitadas", value: "4" },
                  { label: "Te deben", value: "Luis $150.00, Carlos $220.00" },
                ],
              },
            ],
          },
        ],
      },
    ],
  },

  /** Sección para el hackatón. Se reemplaza por una de producto después. */
  inside: {
    title: "La misma cita, por dentro.",
    intro:
      "El mensaje de Ana, del WhatsApp del negocio al banco y de regreso. Relay conecta WhatsApp con la API de cobros CoDi de pey: el negocio nunca sale del chat y el cliente nunca sale de su banco.",
    /** Columnas del diagrama de secuencia, en orden. */
    lanes: [
      { id: "business", name: "Negocio", sub: "WhatsApp por Kapso" },
      { id: "relay", name: "Relay", sub: "Next.js y Postgres" },
      { id: "model", name: "Gemini", sub: "Entiende el mensaje" },
      { id: "pey", name: "pey", sub: "Cobros CoDi" },
      { id: "client", name: "Ana", sub: "Banco y WhatsApp" },
    ],
    /** Cada paso es una flecha. `note` va en gris después de `label`. */
    sequence: [
      { from: "business", to: "relay", label: "«Ana, acrílicas el jueves a las 5, son 450…»" },
      { from: "relay", to: "model", label: "Interpreta el mensaje" },
      { from: "model", to: "relay", label: "declare_commitment", note: ": cliente, servicio, fecha y montos" },
      { from: "relay", to: "business", label: "Resumen y «Responde SÍ»" },
      { from: "business", to: "relay", label: "«SÍ»", note: ", resuelto por regla, sin modelo" },
      { from: "relay", to: "pey", label: "Cobro por $150.00", note: ", montos leídos de la base" },
      { from: "pey", to: "client", label: "Solicitud de cobro" },
      { from: "client", to: "pey", label: "Aprueba con su huella" },
      { from: "pey", to: "relay", label: "Webhook: pago confirmado" },
      { from: "relay", to: "business", label: "«Ana pagó $150.00. Lugar apartado.»" },
      { from: "relay", to: "client", label: "Confirmación de su lugar por WhatsApp" },
    ],
    decisionsTitle: "Cuatro decisiones del sistema",
    decisions: [
      {
        title: "El modelo interpreta, no decide.",
        body: "Gemini corre a temperatura 0: elige una herramienta y extrae los datos del mensaje. Los montos y teléfonos de cada cobro se leen de la base de datos en ese momento, nunca de la respuesta del modelo.",
      },
      {
        title: "Nada se cobra sin el SÍ del negocio.",
        body: "El modelo no tiene ninguna herramienta para confirmar un cobro. Solo el SÍ del negocio, después de ver el resumen, hace que el cobro salga.",
      },
      {
        title: "Primero comandos, después el modelo.",
        body: "Los mensajes del guion de la demo, como «SÍ», «Cóbrale el resto a Ana» o «Ana canceló», se resuelven con reglas antes de llegar a Gemini. La demo termina aunque el modelo esté lento, se equivoque o no responda.",
      },
      {
        title: "Un cobro no es un pago.",
        body: "Un cobro es una solicitud y un pago es dinero que llegó. Mandar un cobro no mueve el saldo de la cita: lo mueve cada pago que pey confirma por webhook. Así un QR puede recibir varios pagos sin perder ninguno (ADR 0002).",
      },
    ],
    statesTitle: "Estados del cobro",
    statesNote:
      "Un cobro vencido o rechazado se puede volver a mandar desde el mismo chat.",
    worksTitle: "Qué funciona en esta versión",
    works: [
      "Crear la cita a partir del mensaje",
      "Generar el cobro",
      "Confirmar el pago con los webhooks de pey",
      "Avisar al negocio por WhatsApp",
      "Confirmar la cita al cliente por WhatsApp",
    ],
    stackTitle: "Con qué está hecho",
    stack:
      "Next.js, Postgres en Neon con Drizzle, Kapso para WhatsApp, pey para los cobros CoDi y Gemini para entender los mensajes. 264 pruebas, con bases de datos efímeras para las de integración.",
    demo: { label: "Probar la demo en vivo", href: "/demo" },
    /** Vacío oculta el enlace al repo. */
    repoUrl: "https://github.com/EzeRangel/project-relay",
    repoLabel: "Ver el repo",
  },

  contact: {
    title: "Prueba Relay en tu negocio.",
    intro:
      "Estamos abriendo con pocos negocios. Escríbenos por WhatsApp y te contamos cuándo puedes empezar.",
    cta: { label: "Escríbenos por WhatsApp", href: whatsappHref },
    note: "Sin compromiso. Solo es una conversación.",
  },

  footer: {
    credit: {
      prefix: "Hecho por",
      name: "Ezequiel Rangel",
      href: "https://ezerangel.com",
      suffix: "· diciembre 2026",
    },
    contact: { label: "Contacto", href: "#contacto" },
  },
} as const;
