# Plan de lanzamiento: negocio piloto

Decidido el 2026-12-20. Relay sale primero con un solo negocio, el salón piloto. El onboarding multi-negocio ("el número que escribe es la sesión") se construye cuando haya una segunda dueña.

## La idea central

Relay vive en **un número de WhatsApp propio y dedicado**, conectado a Kapso con "Bring your own SIM" (#30).

- **La SIM solo sirve para dar de alta el número.** Meta la verifica por SMS o llamada y después el número vive en la nube de Meta, no en un teléfono. Ese número ya no se puede usar en la app de WhatsApp.
- **Hay que mantener la SIM con saldo**, para que la compañía no recicle el número. Si se pierde, se cae el canal de todos los negocios.
- **Los negocios le escriben a Relay** para registrar citas y cobros. La dueña conserva su número y su app para atender a sus clientas.
- **Las clientas reciben los avisos desde el número de Relay**: cita apartada, anticipo recibido, pago liquidado y recordatorios. Si contestan, hoy Relay las ignora (#29). El plan de onboarding propone un texto fijo que las mande a escribirle al salón.

## Lo que tarda días (arrancar ya, en paralelo)

1. **Número.** Conseguir la SIM y conectarla en Kapso (#30).
2. **Plantillas.** Validar el copy con la dueña y mandar las 4 a revisión de Meta en un solo lote (#30). Una plantilla aprobada no se edita.
3. **Pey.** Ligar Pey a la cuenta del negocio piloto. Hoy la llave está ligada a la cuenta del desarrollador, así que los pagos caerían ahí.

## Plantillas (lote único)

`UTILITY`, `es_MX`, solo cuerpo. Todas nombran al negocio porque el número de Relay es compartido. Los valores salen de datos persistidos, nunca del modelo.

| Uso | Nombre | Cuerpo |
| --- | --- | --- |
| Cita sin anticipo | `relay_cita_apartada` | `Hola {{client_name}}: tu cita de {{service}} en {{business_name}} quedó apartada para {{when}}. Te esperamos.` |
| Anticipo recibido | `relay_anticipo_recibido` | `Hola {{client_name}}: {{business_name}} recibió tu anticipo de {{amount}}. Tu cita de {{service}} quedó apartada para {{when}}. Te esperamos.` |
| Saldo liquidado | `relay_saldo_liquidado` | `Hola {{client_name}}: {{business_name}} recibió tu pago de {{amount}}. Tu cita de {{service}} del {{when}} quedó liquidada. Gracias.` |
| Recordatorio | `relay_recordatorio` | `Hola {{client_name}}: te recordamos tu cita de {{service}} en {{business_name}} el {{when}}. Te esperamos.` |

El recordatorio se aprueba ahora aunque los recordatorios todavía no existen en código (#32), para no esperar a Meta cuando se implementen.

## Código, mientras Meta revisa

- **#55:** mandar las tres confirmaciones como plantillas, con `business_name`.
- **Separar la demo de producción.** Hoy `/api/demo/*` usa el mismo número y la misma dueña que producción. La demo pasa a su propio deployment (sandbox de Kapso, Neon `dev`) y producción usa Neon `production`, el número nuevo y montos reales. Con eso se puede cerrar #35.
- **#25:** outbox para que un aviso que falla se reintente y no se pierda.

## Costos a considerar

- Plantilla utility en México: alrededor de US$0.0085 (≈ MX$0.16) por mensaje entregado. Confirmar la tarifa vigente de Meta.
- SIM con saldo, plan de Kapso y Neon `production`.
- El push y el QR de Pey no cobran comisión. El link cobra $2.50 a la clienta (#23): no ofrecerlo en el lanzamiento.

## Orden

1. SIM, plantillas y Pey en paralelo.
2. #55, separar la demo y #25.
3. Lanzar con el negocio piloto.
4. Después, el onboarding multi-negocio con datos reales de uso.
