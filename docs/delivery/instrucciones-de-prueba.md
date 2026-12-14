# Relay · Instrucciones de prueba

**Demo pública:** https://project-relay-omega.vercel.app/demo
No pide cuenta ni invitación.

## Qué es Relay

Relay es un asistente de WhatsApp para negocios que trabajan con citas, como salones de uñas y barberías. El negocio le escribe la cita como se la escribiría a una asistente. Relay calcula el anticipo y, cuando el negocio responde «SÍ», le manda a su cliente una solicitud de cobro CoDi a través de la API de Pey. Cuando el pago llega, Relay confirma la cita y avisa al negocio. Se acabó el «mándame captura del comprobante».

## Qué necesitas

- Una computadora para abrir la demo.
- Un teléfono con la app de un banco que acepte CoDi.
- Un centavo. Pey no tiene sandbox, así que el pago del paso 3 es un cobro CoDi real de **$0.01**.

## Recorrido (unos 3 minutos)

La página muestra tres pasos y, debajo, el panel del negocio, que se actualiza solo cada dos segundos.

### Paso 1. Registra una cita como lo haría el negocio

1. Presiona **«Enviar el mensaje a Relay»**. Se envía este mensaje del negocio: *«Valeria Ruiz, gelish mañana a las 11, son 350, que deje 100 de anticipo, su cel 5550001234.»*
2. Relay responde con el resumen: cliente, servicio, fecha, total de $350.00 y anticipo de $100.00. Después pregunta si manda el cobro.
3. La cita aparece en **«Citas con anticipo»** del panel. Luego aparecen dos botones más:
   - **«¿Cómo voy esta semana?»** devuelve lo cobrado, lo pendiente, quién debe y cuántas citas tienen el anticipo pagado.
   - **«Cancelar la cita»** cancela la cita de Valeria y el panel lo refleja.

Los mensajes llegan al backend real y pasan por el mismo agente que atiende WhatsApp. Por seguridad, la consola solo acepta estos tres mensajes, no puede ejecutar cobros y limita los envíos por minuto. Si ves «Demasiados comandos», espera un minuto.

### Paso 2. El negocio responde «SÍ» y Relay manda el cobro

Este paso se explica en la página, pero no se ejecuta desde ella. En el uso real, el negocio responde «SÍ» por WhatsApp y Relay envía una **solicitud de cobro CoDi (push)** al celular de su cliente, que la aprueba en su app bancaria sin capturar CLABE ni monto. No se ejecuta desde la demo porque un push le cobra a un teléfono real registrado en CoDi y el sandbox de WhatsApp de Kapso solo escribe a teléfonos con una sesión de prueba activa: el del negocio y el de la clienta de prueba.

**El video de la entrega muestra este flujo completo** con un cobro real: mensaje por WhatsApp, «SÍ», push CoDi, aprobación en la app bancaria, aviso al negocio y confirmación por WhatsApp a la clienta.

### Paso 3. Paga tú y mira cómo llega el pago

1. Abre la app de tu banco y elige pagar con CoDi escaneando un código QR. Según el banco, la opción se llama «CoDi», «Pagar con QR» o «Cobro digital».
2. Escanea el QR de la página. Muestra **$0.01** y el concepto **«Demo Relay»**.
3. Aprueba el pago.
4. En segundos la página cambia de «Esperando tu pago» a **«Recibimos tu pago de $0.01»**, con la hora. El pago también aparece en **«Pagos recibidos»** del panel.

El QR es fijo y reutilizable: cada pago se registra por separado y no toca ninguna cita.

## Qué ver en el panel del negocio

El panel muestra un negocio de demostración, separado del negocio real: solo las citas que registras en el paso 1 y los pagos al QR. La conversación real de WhatsApp y los datos de clientes reales no se publican; ese flujo se ve en el video de la entrega.

- **Cobrado esta semana / Por cobrar / Citas sin falta**: el resumen semanal del negocio.
- **Citas con anticipo**: cada cita con su estado («Por cobrar anticipo», «Anticipo pagado», «Cancelada»…) y cuánto se ha pagado del total.
- **Pagos recibidos**: los pagos CoDi al QR de la demo, con su hora.

## Cómo usa Relay CoDi y la API de Pey

| Momento | Llamada |
| --- | --- |
| El negocio confirma con «SÍ» | `POST /codi/pn`: solicitud de cobro push al celular del cliente |
| La demo pública | `POST /codi/qr` con `expiration: 0`: un QR fijo que se crea una vez y se reutiliza |
| El push vence o el cliente no tiene CoDi | `POST /codi/qr` o `POST /payment-link/create` por el mismo monto, para reenviar |
| Llega el pago | Webhooks `codi.pn.payment_received` y `codi.qr.payment_received` |
| Si el webhook no llega | `GET /transaction/{id}` revisa los cobros pendientes (polling de respaldo) |

Decisiones clave:

- **El dinero lo decide el código, no la IA.** Gemini solo interpreta el lenguaje; montos, teléfonos, saldos y las respuestas que mencionan dinero salen del código.
- **Nunca se cobra sin «SÍ».** Un cobro solo se ejecuta si existe un borrador confirmado por un mensaje del negocio que llegó después de crearlo. La IA no puede confirmar.
- **Sin cobros dobles.** El cobro bloquea su fila en la base de datos durante la llamada a Pey.
- **Webhooks verificados e idempotentes.** Se valida la firma (Standard Webhooks) sobre el cuerpo crudo. Un pago se registra una sola vez aunque llegue por webhook y por polling, o aunque Pey lo entregue dos veces.
- **Cobro no es pago.** Un cobro es una solicitud y un pago es una transferencia liquidada; un QR puede recibir muchos pagos.
- **Datos mínimos.** No guardamos la CLABE ni la clave de rastreo del pagador.

## Por qué los montos dicen $100.00 y se cobra $0.01

En la demo cada cargo real a Pey es de $0.01. Relay guarda por separado el monto de negocio y el cobrado, así que la cita avanza como si se hubiera pagado el anticipo completo.

## Si algo no funciona

- **El QR no aparece:** recarga la página.
- **Tu pago no aparece en un minuto:** recarga la página. Si sigue sin aparecer, revisa en tu app bancaria que el pago se haya aprobado.
- **Estás en el teléfono:** abre la demo en una computadora para poder escanear el QR con ese mismo teléfono.

Con gusto hacemos una demo en vivo de hasta 20 minutos: el negocio le escribe a Relay por WhatsApp y se envía un push CoDi real.
