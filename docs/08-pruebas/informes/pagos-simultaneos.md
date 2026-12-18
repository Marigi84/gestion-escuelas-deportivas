# Informe: prueba de concepto de pagos simultáneos

Issue #40. Cubre [ADR-009](../../adr/0009-numeracion-de-recibos.md) (numeración correlativa), RNF-13 (el registro de un pago es atómico) y RNF-15 (la sincronización no duplica pagos).

## Objetivo

Comprobar, antes de construir el resto del módulo de pagos, que:

1. **50 pagos lanzados a la vez** para la misma escuela generan 50 recibos con números consecutivos, sin repetidos ni saltos.
2. **El mismo pago enviado dos veces** con el mismo identificador de operación (el `uuid` que genera el dispositivo), llegando al mismo tiempo, se registra **una sola vez** y el segundo envío recibe la operación ya guardada.

## Cómo se probó

- **Pruebas automáticas** en `backend/test/integracion/pagos-simultaneos.test.ts`, con Vitest y Testcontainers: cada corrida levanta un PostgreSQL 16 real, con los usuarios, las migraciones V1 a V9 y los datos ficticios V100, y se conecta como `gestion_app` (con la seguridad por filas activa).
- **Pedidos en paralelo** con `Promise.all`: cada pago usa su propia transacción y su propia conexión del grupo de conexiones.
- **Dos tamaños del grupo de conexiones**: 10 (el valor por defecto) y 5 (un servidor con pocas conexiones).
- **Máquina usada:** 4 núcleos de CPU, Linux, Node 24, Docker con la base en un contenedor local. Los tiempos sirven para comparar y detectar problemas, no son una promesa de rendimiento de producción: en Neon habrá latencia de red entre la función y la base.
- **Qué hace el servicio** (`backend/src/pagos/pagos.service.ts`), todo en una transacción `READ COMMITTED`, en este orden:
    1. Inserta la operación con `on conflict (id) do nothing`. Si el `uuid` ya existe, espera a que termine la otra transacción, no inserta nada y devuelve la operación guardada (`repetida: true`), sin consumir números.
    2. Inserta un pago por cada parte.
    3. Reserva los números de recibo con un solo `update` sobre el numerador de la escuela, que además bloquea esa fila hasta el final de la transacción, y emite un recibo por pago.
    4. Registra la auditoría.
- **Control de la prueba:** se cambió a propósito el paso 3 por una lectura del último número seguida de una escritura, sin bloqueo. Las pruebas fallaron por números repetidos, es decir, **detectan** el problema que deben detectar. Después se volvió a la versión correcta.

## Resultados por caso

| # | Caso | Resultado |
|---|---|---|
| 1 | 50 pagos a la vez, misma escuela: recibos del N+1 al N+50 sin repetidos ni saltos; el numerador queda en N+50; 50 operaciones y 50 registros de auditoría nuevos | Pasó |
| 2 | Lo mismo con un grupo de solo 5 conexiones | Pasó |
| 3 | El mismo `uuid` enviado 2 veces a la vez, y también 10 veces a la vez: una operación, un pago, un recibo, un número consumido, una auditoría; todas las respuestas son la misma operación y exactamente una dice `repetida: false` | Pasó |
| 4 | Reenvío posterior del mismo `uuid`: devuelve la existente (`repetida: true`) y no consume número | Pasó |
| 5 | Falla forzada después de numerar (PR-CU15-12): no queda operación, pago, recibo ni auditoría, y el siguiente pago correcto recibe el número que sigue, sin hueco | Pasó |
| 6 | Dos escuelas a la vez, 25 pagos cada una: cada una numera del 1 al 25 sin mezclarse | Pasó |
| 7 | Un `uuid` ya usado en la escuela 1, enviado desde la escuela 2: error de conflicto (409), no se crea nada y el numerador de la escuela 2 no cambia | Pasó |
| 8 | Por HTTP, `POST /api/v1/pagos`: 201 la primera vez, 200 al reenviar con las mismas respuestas, 422 con código RN-16 si las partes no suman el importe, 400 si el pedido es inválido, 401 en producción | Pasó |
| — | Forma de pago no habilitada en la escuela: 422 con RN-11, sin crear nada | Pasó |

## Tiempos

Tres corridas completas de la prueba. Cada tiempo es lo que tardó el pago desde que salió hasta que respondió, con los 50 pedidos lanzados a la vez. El **promedio** y el **p95** (el 95 % de los pagos tardó eso o menos) incluyen la espera en la cola, porque todos arrancan juntos.

| Caso | Corrida | Total (ms) | Promedio por pago (ms) | p95 (ms) |
|---|---|---|---|---|
| 50 pagos, grupo de 10 conexiones | 1 | 374,8 | 236,8 | 365,9 |
| | 2 | 387,9 | 239,4 | 378,0 |
| | 3 | 383,9 | 242,4 | 373,3 |
| 50 pagos, grupo de 5 conexiones | 1 | 290,2 | 173,5 | 282,1 |
| | 2 | 320,6 | 192,6 | 309,7 |
| | 3 | 297,3 | 177,8 | 289,3 |
| 2 escuelas × 25 pagos, grupo de 10 | 1 | 142,8 | 84,2 | 140,0 |
| | 2 | 176,0 | 102,8 | 172,9 |
| | 3 | 152,8 | 87,9 | 149,1 |
| Mismo `uuid` ×2 | 1 / 2 / 3 | 19,0 / 22,5 / 19,6 | — | — |
| Mismo `uuid` ×10 | 1 / 2 / 3 | 14,3 / 22,1 / 19,0 | — | — |

Tres cosas para leer bien estos números:

- **Cerca de 7,5 ms de total por pago** (≈ 380 ms para 50). Una escuela no va a tener 50 pagos en el mismo instante; el caso real es de a uno o de a unos pocos.
- **El grupo de 5 resultó más rápido que el de 10.** Con el bloqueo del numerador, los pagos de una misma escuela se terminan de a uno; tener más conexiones esperando no acelera nada y sí agrega costo. La diferencia incluye además que el caso con 10 conexiones corre primero y abre las conexiones en frío. No hay que sacar de acá un ajuste fino, solo la conclusión de que **no hacen falta muchas conexiones**.
- **Pagos de escuelas distintas no se esperan entre sí** (cada escuela tiene su propia fila de numerador): 50 pagos repartidos en dos escuelas tardaron menos de la mitad que 50 en una.

## Conclusiones

- **La numeración es correlativa y sin huecos** bajo concurrencia (ADR-009, RNF-13). La unicidad `(escuela, número)` de la base queda como segunda defensa y nunca se activó en las pruebas correctas.
- **El bloqueo serializa solo lo último.** El numerador se toca al final de la transacción (orden de bloqueo de la sección 4.1 del [modelo de datos](../../04-modelo-de-datos/indices-vistas-transacciones.md)), así que dos pagos de la misma escuela hacen en paralelo la operación, los pagos y la parte previa, y solo esperan entre sí desde la reserva del número hasta el commit. El `update ... returning` es atómico y bloquea la fila hasta el commit: equivale al `SELECT ... FOR UPDATE` del ADR-009, en un solo paso.
- **El doble envío no duplica** (RNF-15). Lo frena la clave primaria de la operación: el segundo `insert` espera al primero y, cuando este confirma, no inserta nada. No hace falta ningún bloqueo extra.
- **Pooler de Neon:** la escuela y el usuario se fijan con `set_config(..., true)` (equivalente a `SET LOCAL`), que dura solo la transacción. Es compatible con el modo de transacción del pooler, que puede dar una conexión distinta en cada transacción. Esta prueba usó una conexión directa a PostgreSQL; lo del pooler es una conclusión de diseño que **falta verificar** con Neon real.
- **Un `uuid` de otra escuela** no se puede ver por la seguridad por filas; el servicio responde 409 y no crea nada. El ADR-014 pide 404 para datos ajenos, pero aquí el cliente está *creando* con un identificador ya tomado y un 404 sería confuso; se decidió responder 409 (aprobado el 18/12/2026).

## Qué queda fuera

- **Imputación a las deudas** (RN-14, RN-15; completa el CU-15): hoy el servicio crea operación, pagos, recibos y auditoría, pero no toca cuotas ni recargos. Al agregarla, hay que respetar el orden de bloqueo: deudas por `id` y el numerador al final.
- **Inicio de sesión** (ADR-011): el endpoint usa un contexto provisorio (escuela 1, usuario 2) fuera de producción, y en producción responde 401.
- **Neon real:** latencia de red, pooler y arranque en frío de la función en Vercel.
- **Aviso de posible duplicado** (RN-12, S-15), **fecha de pago futura** (S-17), permisos por rol y el formato del número visible del recibo.

## Próximos pasos

1. Sumar la imputación a deudas a la misma transacción y repetir la prueba de 50 pagos, ahora con deudas de varios alumnos.
2. Repetir la prueba contra una base de Neon con el pooler, para confirmar el comportamiento de `set_config` y medir con latencia real.
3. Reemplazar el contexto provisorio por la sesión cuando llegue el inicio de sesión.
4. Dejar la prueba de concurrencia en la integración continua (ya corre con `npm run test:integracion`), como pide el [plan de pruebas](../plan-de-pruebas.md).
