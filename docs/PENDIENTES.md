# Pendientes para después del hackatón

Hallazgos de la prueba de punta a punta del 10 de diciembre de 2026: un push a un teléfono sin CoDi y después el plan B con link de pago. Ninguno bloquea la entrega del hackatón. Para el video se usa un teléfono con CoDi y no se muestra el link.

## 1. Relay no registra los pagos hechos por link

**Qué pasa.** `charge_fallback` crea un link de Pey (`POST /payment-link/create`) y guarda un cobro `method: 'link'` en `pending` con `pey_charge_id` = id del link. Si el cliente lo paga, Relay no se entera:

- `parsePeyWebhook` (`lib/pey/webhook.ts`) solo acepta `codi.pn.payment_received` y `codi.qr.payment_received`. Pey avisa los pagos por link con otro evento, **`payment_link.status_updated`**, que hoy se ignora (`{ ignored: 'unsupported_event' }`).
- `refreshPendingPayments()` (`lib/payments/service.ts`) solo consulta cobros `codi_pn`, así que «¿Ya pagó …?» responde «sigue pendiente» para siempre.

**Cómo resolverlo.**

- Aceptar `payment_link.status_updated` en el webhook. Payload: `paymentLinkId`, `status` (`PROCESSING` | `PARTIAL` | `PAID`), `remainingAmount` y `transactions[]` con `transactionId`, `paymentMethod`, `datePaid`, `amount` y `amountBreakdown { base, tip, fee }`. Correlacionar `paymentLinkId` con `charges.pey_charge_id`. Registrar cada transacción con `payments.createIfAbsent(transactionId)`, como hoy. Guardar solo los campos permitidos y nunca `metadata`.
- Polling de respaldo con `GET /payment-link/{id}` para los cobros `link` pendientes. Devuelve `status`, `remainingAmount` y `transactions[]`.
- En el pago, usar `amountBreakdown.base` y no `amount`: `amount` incluye la comisión que pagó el cliente.
- Antes, capturar un pago real como fixture, igual que con el push.

Documentación: https://docs.pey.mx/en/docs/webhooks/payment-link/status-update/ y https://docs.pey.mx/en/docs/api/get-payment-link/

## 2. El mensaje del link promete tarjeta y la cuenta solo acepta CoDi

**Qué pasa.** `AgentTools.paymentLink` (`lib/agent/tools.ts`) responde «Reenvíaselo; puede pagar con CoDi o con tarjeta». Sin embargo, `GET /payment-link/{id}` devuelve `paymentMethods: ["CODI"]` para nuestra cuenta. La descripción de la herramienta `charge_fallback` también dice «(CoDi o tarjeta)».

**Cómo resolverlo.** Escribir el mensaje a partir de los `paymentMethods` reales del link, o quitar «o con tarjeta» mientras la cuenta no tenga tarjeta. Avisar también de la comisión (punto 4) para que el negocio no se sorprenda.

## 3. Los links de pago no vencen

**Qué pasa.** `POST /payment-link/create` no acepta ningún parámetro de vencimiento, y los estados posibles de un link son `PENDING`, `PROCESSING`, `PAID` y `PARTIAL`, sin uno de vencido. A diferencia del push y del QR, que tienen `expiration`, un link se puede pagar indefinidamente. Si la cita se cancela o el anticipo ya se cubrió por otro medio, el cliente todavía puede pagar el link.

**Cómo resolverlo.**

- Preguntar a Pey si existe una forma de desactivar o expirar un link.
- Si no existe, el webhook del punto 1 debe aceptar pagos de citas canceladas o ya cubiertas. Debe registrarlos y avisar al negocio que hay un pago de más para devolver a mano, porque Pey no expone reembolsos.
- No ofrecer link para citas canceladas.

## 4. El link cobra comisión al cliente

**Qué pasa.** El checkout de Pey (`app.mipey.mx/checkout/payment-link/…`) mostró una comisión de **$2.50** sobre un cobro de $0.01. La comisión aparece como `amountBreakdown.fee` y se suma a lo que paga el cliente. El push y el QR CoDi no cobran comisión. No encontramos la tarifa publicada en la documentación de Pey.

## 5. Clientes sin CoDi

Un push a un teléfono que no está registrado en CoDi falla de inmediato, y Relay ya lo maneja: «No pude mandar el cobro a …: El teléfono no está ligado a ninguna aplicación bancaria en CoDi. Puedes pedirme que lo reintente o que le mande un link de pago.» Opciones para producción, por decidir:

- **Ayudar a activar CoDi.** Una guía corta por banco que el negocio le reenvíe a su cliente.
- **QR efímero por cobro en lugar del link.** No tiene comisión y sí vence. Con un número de WhatsApp de producción se puede mandar como imagen; el sandbox de Kapso solo manda texto.
- **Esquema de precios que absorba la comisión**, si el link sigue siendo necesario.

## 6. Relay no avisa cuando un push vence

Cuando un push vence sin pago, el cobro pasa a `expired` solo al consultarlo (polling en `/api/demo/state` o «¿Ya pagó …?»), y nadie le avisa al negocio. Conviene un aviso automático que ofrezca el plan B: «El cobro a Ana venció. ¿Le mando un QR?».

## 7. Los avisos se pierden si el proceso muere después del commit

**Qué pasa.** Los avisos al negocio y al cliente se mandan después del commit, y no queda registro de que falte mandarlos. La garantía real es *at-most-once*: nunca se manda un aviso dos veces, pero puede no llegar ninguno.

- **Pagos:** `lib/payments/service.ts` confirma el pago en la transacción y después llama a `notify()`. Si el proceso muere entre el commit y el envío, el pago queda registrado y nadie recibe el aviso. El reintento de Pey o el siguiente polling se descartan como duplicados (`webhook_events.webhook_id` / `payments.transaction_id`).
- **Declaraciones:** `services/WhatsAppService.ts` guarda el mensaje entrante antes de responder. Si el proceso muere entre el `declare` y el envío, el reintento de Kapso cae en el dedupe por `whatsappMessageId` y el aviso al cliente se pierde. Lo mismo pasa si falla la respuesta al negocio: el aviso se omite a propósito (`client.notify.skipped`).

**Cómo resolverlo.** Usar un outbox persistido: en la misma transacción del pago o de la declaración, insertar un job `client.notify` / `owner.notify` en `jobs`, y que el cron de cada minuto lo mande con reintentos. Eso da *at-least-once*. Para no duplicar avisos, marcar el job como enviado en cuanto Kapso responde. Requiere migración solo si `jobs` no admite el payload. Mientras tanto, la garantía queda documentada en la §8 del spec de notificaciones.

## 9. El cliente no puede responder a Relay

**Qué pasa.** El webhook de Kapso solo acepta mensajes del número del negocio (`DEMO_OWNER_PHONE`); cualquier respuesta del cliente al aviso se ignora. La confirmación es de una sola vía y el negocio sigue enterándose por WhatsApp aparte si la clienta contesta.

**Cómo resolverlo.** Decidir si un mensaje entrante del cliente se reenvía al negocio, se registra como parte de la conversación o abre un flujo de atención. Requiere identificar al cliente por teléfono y separar sus mensajes de los del dueño.

## 10. Sin plantillas de Meta, el aviso solo funciona en el sandbox

**Qué pasa.** El sandbox de Kapso no tiene plantillas y solo entrega texto libre dentro de la ventana de 24 horas. Fuera de la ventana, Meta rechaza el envío con `131047`; Relay lo registra como `client.notify.failed` y el pago o la cita siguen su curso, pero el cliente no recibe nada.

**Cómo resolverlo.** Aprobar una plantilla de Meta y un número de producción para los avisos que inician conversación, o mantener la confirmación como capacidad de sandbox hasta tenerlos.

## 11. Los pagos parciales no están modelados

**Qué pasa.** Un pago se asume que cubre su cobro completo: la cita avanza por `charge.amount_cents`, no por lo que llegó, y la confirmación dice el monto de negocio del cobro. Con los links de pago (que hoy no se registran) el problema es latente; con un pago parcial real, el aviso mentiría sobre lo recibido y la cita avanzaría de más.

**Cómo resolverlo.** Modelar pagos parciales antes de aceptar links o de permitir más de un pago por cobro, y componer la confirmación con el monto efectivamente liquidado.

## 12. Recordatorios y cancelaciones al cliente no existen

**Qué pasa.** Este track solo confirma lo que ya pasó: apartado, anticipo recibido o saldo liquidado. No hay recordatorio previo a la cita ni aviso cuando el negocio cancela o mueve la cita.

**Cómo resolverlo.** Track separado. Los recordatorios y cancelaciones inician conversación, así que dependen de las plantillas de Meta del punto 10.

## 13. Deuda documental del cierre

**Qué pasa.** `conductor/product-guidelines.md` pide emojis y negritas; el copy de las confirmaciones es plano por decisión deliberada y quedó diferido. Además, `AGENTS.md` sigue diciendo que `appointments` es la entidad central y no lista `commitments`, `charges`, `payments` ni `webhook_events`.

**Cómo resolverlo.** Aplicar el formato de `product-guidelines.md` al copy cuando se apruebe, y actualizar `AGENTS.md` en una pasada de documentación.

## 14. Una cita liquidada antes de ocurrir ya no se encuentra por nombre

**Qué pasa.** Todo pago que cubre el total pasa la cita a `settled`, y `findOpenByClientName` (`lib/commitments/service.ts`) solo busca en `OPEN_STATUSES`, que no incluye ese estado. Si la clienta paga todo por adelantado, «cancela la cita de Ana» y «¿ya pagó Ana?» responden «No encontré a Ana entre tus citas activas», aunque la cita todavía no haya ocurrido. Ya pasaba al pagar el saldo; con un anticipo igual al total puede pasar días antes de la cita.

**Cómo resolverlo.** Que cancelar y consultar el pago también encuentren citas `settled` cuya fecha no ha pasado, sin agregar `settled` a `OPEN_STATUSES`: preparar cobros y links debe seguir viendo solo citas con algo por cobrar. Al cancelar una cita liquidada, la respuesta no debe llamar «anticipo» al monto completo pagado.
