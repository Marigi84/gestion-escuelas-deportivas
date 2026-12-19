# Informe: prueba de concepto de pagos sin conexión

Issue #39. Cubre [ADR-012](../../adr/0012-sincronizacion-sin-conexion.md) (sincronización), la parte sin conexión de [ADR-011](../../adr/0011-inicio-de-sesion.md), CU-16, RN-17, RNF-15 y RNF-26.

## Objetivo

Comprobar, antes de construir las pantallas reales de cobro, que la aplicación web:

1. **Sigue funcionando si se corta internet** y muestra de cuándo son los datos.
2. **Guarda un pago cargado sin conexión** en la bandeja como Pendiente, sin descontarlo de la deuda.
3. **Lo envía una sola vez** al volver la red, aunque la conexión se corte justo después de que el servidor lo guardó.
4. **Deja un pago rechazado** en la bandeja como Rechazado, con el motivo, y no lo borra.
5. **No deja cerrar sesión** con pagos sin enviar.

## Qué se construyó

**En la aplicación** (`frontend/app/src/sin-conexion/`):

- **Service worker** (Workbox, con `vite-plugin-pwa`) que guarda la aplicación para que abra sin internet. No guarda nada de `/api`: los datos van en IndexedDB.
- **IndexedDB** (con Dexie), en dos partes, como dice ADR-012:
    - **Copia de la escuela.** Se borra al cerrar sesión o a los 7 días sin actualizarse.
    - **Bandeja de salida.** Nunca se borra sola.
- **Envío de la bandeja:**
    - **Cómo se envía.** De a un pago y en el orden de carga, con el mismo `uuid` en cada reintento. Un solo envío a la vez, también entre pestañas (Web Locks).
    - **Cuándo se reintenta.** Con espera creciente: 2 s, 4 s, 8 s… hasta 60 s.
    - **Qué lo dispara.** Que se abra la aplicación, que vuelva la red, que se vuelva a la pestaña, un intervalo de 30 s mientras haya pendientes, y el botón "Enviar ahora".
- **Un solo camino para cargar pagos.** Todo pago, con o sin conexión, pasa por la bandeja. Con conexión se envía en el momento, así que no hay dos formas de registrar un pago.
- **Sesión sin conexión.** Si no hay red, se usa la última sesión de administrador guardada, hasta 8 horas desde que se vio por primera vez. Un 401 del servidor la borra.
- **Pantallas provisorias:**
    - **Registrar pago (P-14).** Un alumno por vez, con su deuda de la copia y, aparte, sus pagos pendientes.
    - **Pagos pendientes (P-15).** Permite enviar, descartar con confirmación, corregir y reenviar un rechazado, y confirmar un posible duplicado.
    - **Barra superior.** Indica si hay conexión, la fecha de los datos y los pagos pendientes, y tiene el cierre de sesión bloqueado mientras queden pagos sin enviar.

**En el servidor:**

- `GET /api/v1/copia-escuela` (`backend/src/sincronizacion/`). Trae los alumnos activos, su deuda con saldo por concepto y las formas de pago habilitadas, en una transacción con cuatro consultas fijas, sin importar cuántos alumnos haya (ADR-015). **No lee datos de salud.**
- `POST /api/v1/pagos` lo hizo la prueba de [pagos simultáneos](pagos-simultaneos.md) (#40). Esta prueba lo usa tal cual.
- El contexto provisorio (escuela 1, usuario 2, solo fuera de producción) pasó a `backend/src/comun/sesion-provisoria.ts` y lo comparten los dos endpoints.

## Cómo se probó

| Nivel | Qué | Dónde |
|---|---|---|
| **Unitarias (Vitest)** | 64 pruebas. Bandeja y envío: orden, una sola ejecución, corte a mitad, espera creciente, error de red, 5xx, tiempo máximo, 401, 409, 422, 400, 404, `repetida`, corregir, descartar, bloqueos y copia vencida. También sesión sin conexión, cierre de sesión, importes y el indicador "En línea / Sin conexión" con `navigator.onLine` mentiroso. | `frontend/app/src/**/*.test.ts` |
| **Integración (Testcontainers)** | 8 pruebas de la copia con PostgreSQL 16 real y los datos ficticios de V100: solo alumnos activos de la escuela, ninguno de otra, sin salud, deuda correcta, y las mismas 4 consultas con 3 o con 63 alumnos | `backend/test/integracion/copia-escuela.test.ts` |
| **De punta a punta con servidor simulado** | Los 5 criterios, cortando la red de verdad con un proxy (`e2e/proxy-de-red.mjs`: destruye el socket de cada pedido, igual en los tres motores), con el service worker activo sobre la aplicación compilada. En Chromium, además, una variante de (a) y (c) con `context.setOffline`, que ejercita los eventos online/offline. | `frontend/app/e2e/sin-conexion.spec.ts` y `sin-conexion-offline.spec.ts` (`npm run e2e:sin-conexion`) |
| **De punta a punta con el servidor real** | Los mismos 5 criterios contra NestJS y PostgreSQL. Un proxy corta la respuesta de `POST /pagos` **después** de que el servidor guardó el pago. Se verifica por SQL. | `frontend/app/e2e/sin-conexion-real.spec.ts` (`npm run e2e:sin-conexion:real`) |

## Resultados por criterio

| # | Criterio de #39 | Simulado | Servidor real |
|---|---|---|---|
| a | Con la app abierta se corta la red: sigue funcionando, al recargar abre igual y muestra "Sin conexión" y la fecha de los datos. La copia guardada no tiene datos de salud, DNI ni domicilio. | Pasó | Pasó |
| b | Un pago cargado sin conexión queda Pendiente y la deuda que se muestra no cambia | Pasó | Pasó |
| c | Vuelve la red y se corta la respuesta a mitad del envío. El reintento usa el mismo `uuid` y el servidor contesta `repetida: true`. En la base queda **una** operación, con `sin_conexion = true`, **un** pago, **un** recibo y la auditoría con la hora del dispositivo (`cargadoEn`). | Pasó | Pasó |
| d | Rechazo: se deshabilita la forma de pago mientras no hay red y el servidor responde 422 RN-11. El pago queda Rechazado con el motivo, sigue ahí después de recargar y no se crea nada en la base. Corregido a otra forma de pago, se confirma. | Pasó | Pasó |
| e | Con un pago pendiente, "Cerrar sesión" no cierra y avisa cuántos pagos faltan enviar | Pasó | Pasó |

## Navegadores y dispositivos

| Navegador | Resultado |
|---|---|
| Chrome de computadora (Chromium de Playwright) | Los 5 criterios pasan, con servidor simulado y con el real. Más las 2 variantes con `setOffline`: 7 de 7 |
| Firefox (Playwright 1.63, Firefox 155) | Los 5 criterios pasan con el servidor simulado en la integración continua: 5 de 5 |
| Safari (WebKit de Playwright 1.63, WebKit 26.6) | Los 5 criterios pasan con el servidor simulado en la integración continua: 5 de 5 |
| Chrome en Android y Safari en iPhone reales | **Pendiente**, prueba manual con la aplicación publicada (ver "Prueba manual en el celular") |

Con la integración continua (job "Aplicación web - compilación y pruebas") salieron 17 pruebas sin sumar fallos: 7 en Chromium, 5 en Firefox y 5 en WebKit. Contra el servidor real solo se corrió Chromium (no hay PostgreSQL en la integración continua de la aplicación).

La primera corrida en la integración continua falló en Firefox (3) y WebKit (4). Las causas no eran de la aplicación sino de cómo se cortaba la red y de una carrera de la prueba:

- **WebKit:** `page.reload()` con `context.setOffline(true)` y un service worker activo falla con "WebKit encountered an internal error". Es una limitación conocida de la emulación de WebKit de Playwright ([microsoft/playwright#42775](https://github.com/microsoft/playwright/issues/42775), reportada con la misma versión, cerrada con la etiqueta v1.64). Un Safari real sí abre desde el service worker sin red. Las pruebas cortan la red con un proxy, que anda igual en los tres motores; `setOffline` quedó solo en una variante de Chromium.
- **Firefox (c) y (e):** el pago no se enviaba después de `setOffline(false)`. La aplicación dependía de `navigator.onLine` y del evento `online` para reintentar, y no se pudo confirmar cuál de los dos fallaba en Firefox (no se puede correr acá). Con el envío sin esa dependencia (ver el ajuste 7) y el corte por proxy, que no toca `navigator.onLine`, las dos pruebas pasan.
- **Firefox (d):** carrera de la prueba, no de la aplicación. La prueba esperaba a ver "Datos actualizados" de la copia vieja, y la copia nueva llegaba después de deshabilitar la forma de pago, así que ya no traía Efectivo. Se reprodujo en Chromium frenando esa descarga y daba el mismo error ("did not find some options"). Ahora se espera la respuesta de `GET /api/v1/copia-escuela` y que quede escrita en IndexedDB.

| Chrome en Android y Safari en iPhone reales | **Pendiente**, prueba manual con la aplicación publicada (ver "Prueba manual en el celular") |

El punto que más vale mirar en Safari es que el iPhone no envía datos en segundo plano. Por eso ADR-012 envía la bandeja solo con la aplicación abierta, y así quedó construido. Falta confirmar que el service worker abre la aplicación sin red cuando está instalada en la pantalla de inicio.

### Prueba manual en el celular

Cuando la aplicación esté publicada (#99):

1. Con internet, abrir la aplicación, ingresar e instalarla en la pantalla de inicio.
2. Poner el modo avión. Cerrar y volver a abrir la aplicación: debe abrir y decir "Sin conexión" con la fecha de los datos.
3. Cargar un pago: debe quedar Pendiente.
4. Intentar cerrar sesión: no debe dejar.
5. Sacar el modo avión **con la aplicación abierta**: el pago debe pasar a Confirmado en unos segundos, y en la base debe haber una sola operación.
6. Repetir el paso 5 con la aplicación cerrada y abrirla después: el envío debe arrancar al abrir.

## Ajustes que conviene hacer a ADR-012 y a la API

**Decidido el 19/12/2026.** Los puntos 1, 4, 6 y 7 ya están en ADR-012 y en la API. El 2 se descarta: un alumno dado de baja **puede** pagar lo que debe sin volver a darlo de alta (RN-32), así que la copia trae también a los dados de baja que tienen deuda. El 3 queda para el inicio de sesión y el 5 para la pantalla de registrar pago (#72).

1. **Posible duplicado (RN-12) de un pago enviado desde la bandeja.**
    - **La diferencia.** [api.md](../../05-arquitectura/api.md) dice que `POST /pagos` responde 409 y que el administrador reenvía con `confirmarPosibleDuplicado: true`. ADR-012 dice que el servidor lo registra **en espera**.
    - **Por qué importa.** Cuando la bandeja se envía sola, puede que el administrador no esté mirando.
    - **Propuesta.** Si `sinConexion` es `true`, el servidor lo registra en espera (sin 409) y se resuelve en P-16. El 409 queda solo para el pago cargado con conexión, con el diálogo de P-14.
    - **Cómo está hoy.** La aplicación soporta las dos formas: un 409 con código RN-12 queda "Posible duplicado: confirmar". El servidor todavía no implementa RN-12.
2. **Rechazo por alumno dado de baja.** ADR-012 lo pone como ejemplo de rechazo, pero `POST /pagos` todavía no lo valida: hoy lo acepta. Hay que sumarlo al servicio de pagos, con su código de regla, cuando se complete el CU-15.
3. **`GET /sesion` debería devolver `iniciadaEn`.** ADR-011 cuenta las 8 horas sin conexión desde el inicio de sesión. Como la API no da esa hora, la aplicación cuenta desde la primera vez que vio la sesión, lo que puede dar unas horas de más. Se resuelve con el inicio de sesión (Sprint 3).
4. **Qué cuenta como "cargado sin conexión" (`operacion.sin_conexion`).** Se decidió marcarlo si se cargó sin red **o** si el primer envío no llegó. Un pago que quedó en la bandeja por un corte tuvo el mismo riesgo que uno cargado sin red. **A validar.**
5. **Contenido de la copia.** ADR-012 incluye tutores y eventos y pedidos vigentes. La prueba trae solo alumnos, deuda (que ya incluye lo que se debe de eventos y pedidos) y formas de pago. Los tutores hacen falta para buscar "por familia" en P-14: se suman cuando se construya esa pantalla (#72).
6. **Códigos de error de `POST /pagos` para la bandeja.**
    - **Quedan como Rechazado, sin reintento automático:** 422 con código, 400, 404 y cualquier 409 que no sea RN-12, por ejemplo el `uuid` de otra escuela.
    - **Se reintentan:** red, tiempo agotado (15 s), 408, 429 y 5xx.
    - **Pausan el envío:** 401 y 403, sin perder nada, hasta volver a ingresar.
    - **Propuesta.** Sumar esta tabla a ADR-012.

7. **`navigator.onLine` no alcanza para saber si hay conexión.** Dice `true` con un Wi-Fi sin internet o con los datos agotados, y el evento `online` no siempre llega. Lo que cambió respecto de lo que dice ADR-012:
    - **Envío.** El envío periódico, el reintento y el de `visibilitychange` no dependen de `navigator.onLine`: solo no se intenta si el navegador dice `false`. Un pedido que falla no rompe nada y respeta la espera creciente (2 s, 4 s, 8 s… hasta 60 s).
    - **Frecuencia.** Con pendientes se intenta cada 30 s si el último pedido salió bien, y cada 10 s si todavía no salió ninguno o el último falló.
    - **Indicador.** "Sin conexión" también cuando el último pedido (copia o pago) falló por la red, y vuelve a "En línea" cuando uno sale bien. Los eventos online/offline son una señal adicional; al volver la red se baja la copia, que sirve de prueba de que el servidor responde.
    - **Propuesta.** Anotar en ADR-012 que "hay conexión" se decide por el resultado de los pedidos y no por el navegador.

## Qué queda fuera

- **Token CSRF** en `POST /pagos` y `DELETE /sesion`: llega con el cliente de la API (#32). Está marcado en el código.
- **Inicio de sesión real.** En la prueba con el servidor real, el proxy contesta la sesión de administrador, porque `GET /sesion` todavía responde siempre 401.
- **Pagos en espera** (`/operaciones`), pago familiar entre hermanos, "Ver los recibos" desde la bandeja, y el menú que deja activas solo P-14 y P-15 sin conexión.
- **La prueba con el servidor real no corre en la integración continua**, porque necesita la base y el backend levantados. Cómo correrla está en `frontend/app/README.md`.

## Conclusiones

- **El diseño de ADR-012 funciona en NestJS sin cambios de fondo.** La clave primaria de `operacion` frena el doble envío, también con el corte a mitad, y la bandeja de a uno y en orden es simple de construir y de probar.
- **Hacía falta la sesión sin conexión.** Sin ella, al cortarse internet la aplicación mandaba al ingreso. ADR-011 ya lo preveía, pero la prueba mostró que la API tiene que dar la hora de inicio.
- **El riesgo que queda es Safari en iPhone,** por cómo maneja el service worker y el almacenamiento. Se mide en la integración continua (WebKit) y con la prueba manual en el celular.
