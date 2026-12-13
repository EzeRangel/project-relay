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
      business: "Uñas Lupita",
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

  problem: {
    title: "Hoy apartar una cita depende de una captura de pantalla.",
    intro:
      "Pides el anticipo, tu cliente te manda una foto de la transferencia y tú tienes que abrir el banco para ver si de verdad llegó. Entre cita y cita, eso se acumula.",
    cards: [
      {
        icon: "image-off",
        title: "Capturas que no prueban nada",
        body: "Una imagen se edita en segundos. La única prueba es que el dinero esté en tu cuenta.",
      },
      {
        icon: "landmark",
        title: "Revisar el banco a cada rato",
        body: "Cada anticipo es abrir la app, buscar el movimiento y contestar el mensaje.",
      },
      {
        icon: "calendar-x",
        title: "Lugares apartados sin anticipo",
        body: "Si el pago no se cierra en el momento, la cita queda en el aire y a veces nadie llega.",
      },
    ],
  },

  howItWorks: {
    title: "Tres mensajes y el lugar queda apartado.",
    example: {
      request: "Ana, acrílicas el jueves a las 5, son 450, anticipo de 150",
      business: "Uñas Lupita",
      amount: "$150.00",
      concept: "Anticipo acrílicas · jue 5:00 p. m.",
      confirmation: { lead: "Ana pagó $150.00.", rest: "Lugar apartado." },
    },
    steps: [
      {
        label: "Paso 1",
        title: "Escribes la cita en WhatsApp.",
        body: "Como se la escribirías a tu asistente: nombre, servicio, día, hora y anticipo. Relay entiende el mensaje y arma el cobro.",
      },
      {
        label: "Paso 2",
        title: "Tu cliente aprueba el pago en su app bancaria.",
        body: "Le llega una solicitud de cobro por el monto exacto y la aprueba con un toque. Si no le llega, puede pagar con un QR.",
      },
      {
        label: "Paso 3",
        title: "Te avisamos cuando el dinero llega.",
        body: "No cuando alguien manda una foto: cuando el banco confirma.",
      },
    ],
    footnote:
      "Los pagos usan CoDi, el sistema de cobros digitales de Banxico. El dinero llega directo a tu cuenta.",
  },

  inside: {
    eyebrow: "v0.1",
    title: "Cómo funciona por dentro.",
    intro:
      "Relay conecta WhatsApp con la API de cobros de pey. El negocio nunca sale del chat y el cliente nunca sale de su banco.",
    flow: [
      "El negocio manda la cita por WhatsApp, en formato libre.",
      "Un LLM extrae cliente, servicio, fecha, hora y monto. Relay registra el compromiso.",
      "Relay crea un cobro CoDi con la API de pey.",
      "El cliente lo aprueba en su app bancaria o paga con el QR de respaldo.",
      "pey llama al webhook de Relay cuando el pago se confirma.",
      "Relay actualiza el estado y avisa al negocio por WhatsApp.",
    ],
    statesTitle: "Estados del cobro",
    worksTitle: "Qué funciona en esta versión",
    works: [
      "Crear el compromiso a partir del mensaje",
      "Generar el cobro",
      "Confirmar el pago con los webhooks de pey",
      "Avisar al negocio por WhatsApp",
      "QR de respaldo",
    ],
    next: "Lo que sigue: confirmación por WhatsApp al cliente",
    /** Vacío oculta el botón [S5]. */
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
