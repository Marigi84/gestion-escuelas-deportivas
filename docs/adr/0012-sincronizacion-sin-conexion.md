# ADR-012: Sincronización de pagos cargados sin conexión

- **Estado:** Aceptada
- **Fecha:** 2026-12-03

## Contexto

- El administrador puede registrar pagos sin internet, que quedan pendientes hasta que el servidor los confirma ([RN-17](../03-reglas-de-negocio/pagos.md), [ADR-003](0003-pagos-confirmados-por-servidor.md), [CU-16](../02-requisitos/casos-de-uso.md#cu-16-registrar-un-pago-sin-conexion-y-sincronizarlo)).
- Ya está definido:
    - cada operación tiene un identificador generado en el dispositivo (`operacion.id`, uuid), y reenviarla no la duplica (RNF-15);
    - una operación que parece repetida queda **en espera** (RN-12);
    - si la deuda cambió mientras tanto, el servidor imputa a lo que quede pendiente (CU-16, 5b).
- [ADR-011](0011-inicio-de-sesion.md) fija quién puede usar la aplicación sin conexión y qué datos guarda el dispositivo.
- Falta definir cómo funciona por dentro: qué se guarda, cuándo se actualiza, cómo se envía y qué pasa con los rechazos.
- Restricciones: el volumen por escuela es chico (Rojas FC, unos 140 alumnos; referencia, 2.000), y en el iPhone el navegador no permite enviar datos en segundo plano con la aplicación cerrada.

## Decisión

### Qué se puede hacer sin conexión

- **Solo registrar pagos** (RN-17), incluido el pago familiar repartido entre hermanos y conceptos (RN-16).
- Anular, abrir o anular el mes, dar altas y bajas, devolver saldo y cualquier otra operación necesitan conexión, porque dependen del estado actual del servidor.

### Qué se guarda en el dispositivo

Se guarda en la base del navegador (IndexedDB), en dos partes:

| Parte | Contenido | Cuándo se borra |
|---|---|---|
| **Copia de la escuela** | Alumnos activos, tutores, deuda por concepto, formas de pago habilitadas, eventos y pedidos vigentes. **Nunca datos de salud.** | Al cerrar sesión o tras 7 días sin sincronizar (ADR-011) |
| **Bandeja de salida** | Los pagos pendientes, cada uno con su identificador, el usuario que lo cargó, la hora del dispositivo y su estado | **Nunca se borra sola** |

### Cómo se actualiza la copia

- Se descarga **completa** cada vez que se abre la aplicación con conexión y después de cada sincronización. Con el volumen de referencia son unos pocos cientos de KB, así que no se justifica descargar solo los cambios.
- La aplicación muestra la fecha y hora de la última actualización (RNF-26).
- Sin conexión, la deuda que se ve es la de la copia. Los pagos pendientes se muestran aparte y no la descuentan (RN-17).

### Cómo se envía la bandeja

- Al volver la conexión, con la aplicación abierta, se envían los pagos **de a uno y en el orden en que se cargaron**. No se depende del envío en segundo plano del navegador.
- Cada envío lleva el identificador de la operación. Si se corta la conexión a mitad de camino, se reintenta, y el servidor devuelve la operación existente en lugar de duplicarla (RNF-15).
- Solo se envían los pagos del usuario que inició sesión (ADR-011).
- El servidor registra el pago con la fecha de pago original, marca la operación como cargada sin conexión (`operacion.sin_conexion`) y guarda en la auditoría la hora en que se cargó en el dispositivo.

### Estados de un pago en la bandeja

| Estado | Qué significa | Qué puede hacer el administrador |
|---|---|---|
| Pendiente | Todavía no se envió | Esperar la conexión o descartarlo, con confirmación |
| Confirmado | El servidor lo registró y emitió los recibos | Ver los recibos. Sale de la bandeja. |
| En espera | El servidor lo registró pero necesita revisión: posible duplicado (RN-12) o un evento o pedido que no admite pagar de más (RN-14) | Resolverlo en el servidor, como cualquier operación en espera. Sale de la bandeja. |
| Rechazado | El servidor no pudo registrarlo, por ejemplo porque el alumno se dio de baja o la forma de pago se deshabilitó (S-18) | Ver el motivo, corregirlo y reenviarlo, o descartarlo con confirmación |

### Pagos pendientes

- Con pagos pendientes o rechazados en la bandeja **no se puede cerrar sesión**. La aplicación lo avisa y ofrece enviarlos o descartarlos uno por uno.
- A los 7 días sin sincronizar se borra la copia de la escuela, pero la bandeja se conserva hasta que se envíe.
- Descartar un pago pide confirmación, porque es plata que la familia ya entregó.

### Varios dispositivos

Cada dispositivo tiene su bandeja. Si dos administradores cargan el mismo pago, el identificador es distinto y el servidor lo detecta como posible duplicado (RN-12): la segunda operación queda en espera.

### Tecnología

- Service worker (Workbox) para que la aplicación abra sin conexión.
- IndexedDB, con una biblioteca que la simplifique (por ejemplo, Dexie), para la copia y la bandeja.

## Alternativas consideradas

- **Descargar solo los cambios desde la última sincronización:** menos datos, pero exige registrar qué cambió en cada tabla y resolver casos borrados o anulados. Con el volumen previsto, la descarga completa es más simple y alcanza.
- **Enviar la bandeja entera en una sola transacción:** si un pago falla, fallarían todos. De a uno, cada pago se confirma o se rechaza por separado.
- **Envío en segundo plano (Background Sync):** no funciona en el iPhone, así que no puede ser el único mecanismo.
- **Descontar en el dispositivo los pagos pendientes de la deuda:** mostraría una deuda que el servidor todavía no confirmó y que podría no coincidir. Se muestran aparte.
- **Borrar los pagos pendientes con un aviso al cerrar sesión o a los 7 días:** se perdería un cobro ya recibido.

## Consecuencias

- Un pago cargado sin conexión nunca se pierde por cerrar sesión ni por el paso del tiempo. A cambio, el alumno, el importe y la fecha de esos pagos quedan en el dispositivo hasta que se envían.
- El administrador tiene que abrir la aplicación con conexión para que la bandeja se envíe.
- La pantalla de la bandeja es parte de M2, y la prueba de concepto del modo sin conexión se hace temprano ([ADR-010](0010-modelo-de-desarrollo.md)).
- Pruebas necesarias: doble envío, corte a mitad del envío, rechazo y reenvío, dos dispositivos con el mismo pago, deuda que cambió y cierre de sesión con pendientes.
