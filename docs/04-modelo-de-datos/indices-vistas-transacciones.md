# Índices, vistas y transacciones

Este documento define cómo se consulta y se modifica el [modelo lógico](modelo-logico.md) con buen rendimiento y sin inconsistencias: qué índices se agregan y cuánto mejoran las consultas, qué vistas calculan los saldos y la recaudación, y cómo se protegen las operaciones que tocan varias tablas.

## 1. Cómo se midió

- **Base:** PostgreSQL 16, en una máquina de 4 núcleos, con una sola conexión.
- **Datos ficticios** con el volumen de referencia de los [RNF](../02-requisitos/requisitos-no-funcionales.md), repetido en 5 escuelas para que cada consulta tenga que separar su escuela de las demás:

| Tabla | Por escuela | Total |
|---|---|---|
| alumno | 2.000 | 10.000 |
| tutor | 4.000 | 20.000 |
| cuota | 100.000 (50 meses) | 500.000 |
| recargo | ≈ 15.000 | 74.646 |
| pago e imputación | ≈ 50.000 | 249.858 |

- **Medición:** cada consulta se ejecutó cinco veces con `EXPLAIN (ANALYZE, BUFFERS)` y se tomó la mediana. Se registró el tiempo, los bloques leídos y el tipo de acceso a cada tabla. *Antes* significa solo con los índices que crean las claves primarias y únicas; *después*, con los índices de la sección 2.

Los tiempos sirven para comparar, no como valores de producción: el servidor real tendrá otra máquina, varias conexiones y la seguridad por filas activa. Los datos se generan con [`volumen-referencia.sql`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db/pruebas/volumen-referencia.sql) y las mediciones, con [`medir-consultas.py`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/scripts/medir-consultas.py). Las lecturas de solo índice (I-02) necesitan que PostgreSQL haya hecho su mantenimiento automático (`VACUUM`) después de una carga grande; sin él, C-03 tarda unos 160 ms en lugar de 138.

## 2. Índices

### 2.1 Por qué hacen falta

PostgreSQL crea índices para las claves primarias y únicas, pero **no para las claves foráneas**. Sin un índice, buscar las imputaciones de una cuota obliga a recorrer toda la tabla de imputaciones (250.000 filas). Además, [ADR-006](../adr/0006-aislamiento-multiescuela.md) pide que las tablas con `escuela_id` tengan índices que empiecen por esa columna, para que las consultas de una escuela no lean los datos de las demás.

Por eso los índices coinciden con las claves foráneas compuestas del modelo lógico: `(escuela_id, cuota_id)`, `(escuela_id, pago_id)`, etc.

### 2.2 Índices agregados

| ID | Índice | Para qué consulta | Regla |
|---|---|---|---|
| I-01 | `cuota (escuela_id, mes_id)` | Abrir y anular un mes, recargo diario, deudores (C-03, C-10) | RN-03, RN-08, RN-61 |
| I-02 | `imputacion (escuela_id, cuota_id) INCLUDE (importe)`, solo vigentes con cuota | Saldo de una cuota (C-01, C-03) | RN-14 |
| I-03 | `imputacion (escuela_id, recargo_id)`, solo con recargo | Saldo de un recargo | RN-14 |
| I-04 | `imputacion (escuela_id, inscripcion_evento_id)`, solo con inscripción | Saldo de un evento | RN-57 |
| I-05 | `imputacion (escuela_id, pedido_indumentaria_id)`, solo con pedido | Saldo de un pedido | RN-59 |
| I-06 | `imputacion (escuela_id, pago_id)` | Saldo a favor de un pago, anulación (C-02) | RN-15, RN-18 |
| I-07 | `pago (escuela_id, alumno_id)` | Pagos y recibos de un alumno (C-02, C-07) | RN-48 |
| I-08 | `operacion (escuela_id, fecha_pago)` | Recaudación y aviso de repetidos (C-04, C-08) | RN-12, RN-50 |
| I-09 | `alumno (escuela_id, lower(apellido) text_pattern_ops)` | Búsqueda por apellido (C-06) | RN-52 |
| I-10 | `alumno_tutor (tutor_id)` | Alumnos de un tutor en el portal (C-09) | RN-45, RN-48 |
| I-11 | `recargo (escuela_id, cuota_id)` | Recargos de una cuota | RN-08 |
| I-12 | `inscripcion_evento (escuela_id, alumno_id)` | Deuda de eventos de un alumno | RN-48, RN-64 |
| I-13 | `pedido_indumentaria (escuela_id, alumno_id)` | Deuda de indumentaria de un alumno | RN-48, RN-64 |
| I-14 | `devolucion (escuela_id, pago_id)` | Saldo a favor de un pago | RN-63 |
| I-15 | `ajuste (escuela_id, cuota_id, realizado_en)` | Último ajuste de una cuota (vista `v_cuota_importe`) | RN-33 |

Los índices **parciales** (I-02 a I-05) solo guardan las filas que interesan; por ejemplo, I-04 no ocupa lugar por las imputaciones a cuotas. I-02 además **incluye** el importe, así que el saldo de una cuota se calcula leyendo solo el índice, sin ir a la tabla.

### 2.3 Resultados

| Consulta | Antes | Después | Bloques leídos (antes → después) | Cambio en el plan |
|---|---|---|---|---|
| C-01 Deuda de un alumno | 690 ms | 0,3 ms | 142.010 → 161 | Recorría las 250.000 imputaciones por cada cuota; ahora lee solo el índice I-02. |
| C-02 Saldo a favor de un alumno | 274 ms | 0,2 ms | 63.346 → 96 | Recorría todas las imputaciones; ahora usa I-06 e I-07. |
| C-03 Deudores de la escuela | 170 ms | 138 ms | 4.381 → 1.497 | Sigue leyendo las 100.000 cuotas de la escuela, pero las imputaciones salen del índice I-02. |
| C-04 Recaudación de un mes | 13 ms | 14 ms | 7.340 → 1.694 | Lee un tercio de los bloques; el tiempo no cambia porque la tabla entra en memoria. |
| C-05 Alumnos activos por categoría | 2,6 ms | 3,0 ms | 127 → 127 | Sin cambio (ver 2.4). |
| C-06 Buscar alumno por apellido | 0,7 ms | 0,2 ms | 42 → 36 | Usa I-09 en lugar de leer los 2.000 alumnos de la escuela. |
| C-07 Recibos de un alumno | 5,5 ms | 0,1 ms | 954 → 96 | Usa I-07. |
| C-08 Posible operación repetida | 7,7 ms | 0,4 ms | 1.000 → 83 | Usa I-08. |
| C-09 Alumnos de un tutor | 0,9 ms | 0,1 ms | 151 → 9 | Usa I-10 en lugar de recorrer los 20.000 vínculos. |
| C-10 Cuotas para el recargo diario | 46 ms | 40 ms | 27.364 → 6.542 | Usa I-01 en lugar de recorrer las 500.000 cuotas. |

Con los índices, todas las consultas quedan muy por debajo de los límites de RNF-01 (2 s) y RNF-03 (5 s). Los 15 índices ocupan 28 MB, frente a 335 MB de la base completa.

### 2.4 Índices que se probaron y se descartaron

- **`permanencia (escuela_id, alumno_id)` solo para las vigentes:** PostgreSQL no lo usó en C-05. La tabla tiene pocas filas por escuela y leerla entera es más rápido que pasar por el índice.
- **`mes (fecha_vencimiento)`:** la tabla de meses tiene 250 filas; tampoco se usó.

Un índice que no se usa solo agrega costo a cada inserción, así que no se crean. C-03 muestra el caso contrario: con el primer índice de imputaciones (sin `INCLUDE`), el tiempo no mejoró. Al agregar el importe al índice, bajó de 170 a 138 ms. Por eso cada índice se mide antes de adoptarlo.

### 2.5 Costo en las escrituras

Cada índice se actualiza en cada inserción. Un pago típico inserta una operación, un pago, una o dos imputaciones y un recibo: unas 4 a 6 filas, cada una con 1 a 3 índices. Es un costo bajo frente a la mejora en las consultas. El proceso más pesado, abrir el mes, inserta unas 2.000 cuotas por escuela una vez por mes.

### 2.6 Medición de la apertura del mes y de los recargos

Medidas el 31/12/2026 con la API y PostgreSQL 16 en la misma máquina, con la seguridad por filas activa (`apertura-del-mes.test.ts` y `recargos.test.ts`, en `backend/test/integracion/`):

| Caso | Resultado | Tiempo |
|---|---|---|
| 2.005 alumnos activos con 36 meses sin pagar, y 1.500 de ellos con un saldo a favor que cubre todo | 2.005 cuotas y 55.500 imputaciones | 5,2 s |
| Recargos: puesta al día de unos 2.000 alumnos con tres años sin pagar | Unos 70.000 recargos | 3,7 s |
| Recargos: un día con 2.000 por aplicar | Unos 2.000 recargos | 2,0 s |
| Recargos: un día sin nada nuevo | Ninguno | 0,3 s |

La apertura es un caso extremo a propósito: una escuela real tiene al día la mayoría de los meses anteriores y genera unas pocas imputaciones por alumno. Depende de que PostgreSQL tenga las estadísticas al día: sin ellas, este mismo caso pasó los 30 segundos. Por eso la restauración de un respaldo termina con `analyze`. La transacción tiene un límite de 30 segundos (las demás, 5). Si se pasa, no se guarda nada y la respuesta es 503, para volver a intentar. En producción se suma la demora de la red entre la API y la base, que no se midió: la apertura hace una cantidad fija de consultas, sin importar cuántos alumnos haya.

## 3. Vistas

Las vistas calculan los datos derivados que el modelo no guarda ([normalización](normalizacion.md), sección 6). Todas se crean con `security_invoker = true`: así la vista respeta la seguridad por filas de quien la consulta, y una escuela no puede ver datos de otra a través de una vista.

| Vista | Qué devuelve | Regla |
|---|---|---|
| `v_cuota` | Cada cuota, también las anuladas, con su importe: el último ajuste o, si no hay, el monto con el descuento, redondeado al peso. | RN-06, RN-33 |
| `v_cuota_importe` | Lo mismo, solo de las cuotas vigentes. Es la base de `v_deuda`. | RN-06, RN-33 |
| `v_deuda` | Cada deuda vigente (cuota, recargo, inscripción o pedido) con su concepto, vencimiento, importe y saldo. | RN-14, RN-48, RN-49, RN-60 |
| `v_saldo_a_favor` | Saldo a favor de cada pago de cuotas: importe menos lo imputado y lo devuelto. | RN-15, RN-63 |
| `v_recaudacion` | Por escuela, mes, forma de pago y concepto: lo cobrado, lo devuelto y el neto. | RN-50 |
| `v_alumno` | Datos del alumno con su categoría y si está activo, sin datos de salud. | RN-26, RN-35, RN-36 |

Resultados con los mismos datos:

| Consulta sobre la vista | Tiempo |
|---|---|
| Deuda de un alumno por concepto (`v_deuda`) | 7 ms |
| Deudores de la escuela con deuda vencida (`v_deuda`) | 488 ms |
| Saldo a favor de un alumno (`v_saldo_a_favor`) | 3 ms |
| Recaudación de un mes (`v_recaudacion`) | 17 ms |
| Alumnos activos por categoría (`v_alumno`) | 6 ms |

La lista de deudores es la consulta más pesada porque suma todas las deudas de la escuela. Está dentro de RNF-03 (5 s). Si con datos reales se acercara al límite, la alternativa es una vista materializada que se actualice después de cada pago; no se adopta ahora porque agrega un dato calculado que hay que mantener sincronizado.

## 4. Transacciones

### 4.1 Criterio

- **Nivel de aislamiento:** `READ COMMITTED`, el de PostgreSQL por defecto.
- **Bloqueo explícito de filas** (`SELECT … FOR UPDATE`) sobre lo que la transacción va a controlar y modificar. Por ejemplo, la cuota a la que se imputa. Así, si dos administradores cobran la misma cuota al mismo tiempo, el segundo espera a que termine el primero y ve el saldo actualizado.
- **Orden fijo de bloqueo** para evitar bloqueos mutuos (*deadlocks*): primero la operación o el mes, después la escuela, los alumnos ordenados por `id`, sus deudas ordenadas por `id` y, al final, el numerador de recibos. Cuando el pago impute la deuda (#72), tiene que bloquear al alumno `for update` antes de leerla, para no cruzarse con la apertura del mes: hoy lo que se paga durante una apertura queda como saldo a favor.
- **Todo o nada:** si falla cualquier paso, se revierte la transacción completa (RNF-13), y el número de recibo no se consume (ADR-009).
- La **auditoría** se escribe en la misma transacción (ADR-008).

Se descartó el nivel `SERIALIZABLE`: protege sin bloqueos explícitos, pero obliga a reintentar las transacciones que fallan por conflicto, y los bloqueos de fila alcanzan para estos casos.

### 4.2 Transacciones críticas

| Transacción | Pasos | Qué bloquea | Regla |
|---|---|---|---|
| **Registrar un pago** (CU-15) | Crear la operación y sus pagos; controlar que sumen el importe; imputar a las deudas, de la más antigua a la más nueva; emitir un recibo por pago; auditar. | Las deudas del alumno, en orden de `id`; al final, el numerador de la escuela. | RN-12 a RN-16, RN-19 a RN-21, S-03 a S-08, S-13, S-14 |
| **Sincronizar un pago sin conexión** (CU-16) | Igual que el anterior. Si el `uuid` de la operación ya existe, devuelve la existente sin repetirla. | Lo mismo. El doble envío lo frena la clave primaria de la operación. | RN-17, RNF-15 |
| **Abrir el mes** (CU-10) | Crear o reabrir el mes con monto, vencimiento y recargos; generar una cuota por alumno activo con su descuento; imputar los saldos a favor; auditar. | El mes, la escuela (como los cambios de grupo familiar) y los alumnos en orden de `id`. Si dos administradores lo abren a la vez, el segundo espera y se rechaza: la clave única del mes y la de cuota vigente lo frenan. | RN-03, RN-05, RN-06, RN-15, S-10, S-12 |
| **Anular la apertura** (CU-10) | Verificar que no haya pagos posteriores; anular las cuotas y sus recargos; revertir las imputaciones de saldos a favor e imputarlos a las otras cuotas que se deban; registrar la anulación. | El mes, la escuela y los alumnos de sus cuotas, en orden de `id`. Así ningún pago se imputa mientras se anula. | RN-61, S-11 |
| **Agregar, ajustar o anular una cuota, y condonar o anular un recargo** (CU-10, CU-12) | Controlar el estado; guardar el cambio con su motivo; si lo pagado supera lo que queda, liberar la diferencia e imputarla a las otras deudas; auditar. | El mes (compartido, para no cruzarse con la anulación de su apertura) y el alumno. | RN-10, RN-30, RN-33 |
| **Anotar en un evento** (CU-13) | Controlar que el alumno esté activo; crear la inscripción con el precio de ese momento; auditar. | El evento (compartido, para que el precio no cambie en el medio) y después el alumno. El doble envío lo frena R-36. | RN-56, S-19 |
| **Registrar un pedido** (CU-14) | Si la clave ya existe, devolver ese pedido; si no, controlar el alumno y la fecha, crear el pedido y auditar. | El alumno. El doble envío con la misma clave lo frena R-50. | RN-58, S-19 |
| **Anular una inscripción o un pedido** (CU-13, CU-14) | Controlar que esté vigente y sin pagos; anular con motivo; auditar. | El alumno y después la inscripción o el pedido. | RN-33, S-20 |
| **Anular un pago** (CU-17) | Anular el pago; revertir sus imputaciones; anular su recibo; anular la operación si no le quedan pagos vigentes; auditar. | El pago y su operación. | RN-18, RN-23 |
| **Registrar una devolución** (CU-28) | Verificar el saldo a favor; registrar la devolución; auditar. | El pago. | RN-63, S-05, S-09 |
| **Aplicar recargos** (CU-24, proceso diario) | Para cada cuota vencida con saldo, crear el recargo del escalón que corresponde, si todavía no tuvo ninguno de ese escalón. Una transacción por escuela. | Los meses abiertos (compartidos), la escuela y los alumnos con recargos pendientes, en orden de `id`. Si dos procesos corren a la vez, el segundo espera y ya no encuentra nada para aplicar; el índice R-32 lo asegura. | RN-08, RN-09 |

### 4.3 Ejemplo: dos cobros simultáneos de la misma cuota

1. El administrador A empieza a registrar un pago de $30.000 para la cuota de marzo. La transacción bloquea esa cuota.
2. El administrador B registra otro pago para la misma cuota. Su transacción intenta bloquear la cuota y **espera**.
3. A imputa los $30.000, emite el recibo 121 y confirma. La cuota queda saldada.
4. B obtiene el bloqueo, lee el saldo actualizado ($0) y, como la cuota ya está saldada, imputa a la siguiente deuda o deja saldo a favor (RN-14, RN-15). Su recibo es el 122.

Sin el bloqueo, los dos leerían un saldo de $30.000 y la cuota quedaría pagada dos veces. Este caso se convierte en una prueba de concurrencia (RNF-14).
