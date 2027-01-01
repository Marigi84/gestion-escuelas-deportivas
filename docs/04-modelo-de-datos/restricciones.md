# Claves y restricciones

Este documento reúne las restricciones del [modelo lógico](modelo-logico.md) y la regla de negocio que cumple cada una. Las claves primarias, foráneas y únicas de cada tabla ya están en el modelo lógico; acá se agregan los controles de valores, las unicidades que dependen del estado y las reglas que controla el servicio.

## 1. Criterios

### 1.1 Dónde se controla cada regla

- **En la base**, todo lo que se puede verificar mirando una sola fila, o la unicidad entre filas: obligatoriedad, rangos, estados válidos, claves únicas. La base es la última barrera: aunque falle el código, un dato inválido no se guarda.
- **En el servicio**, lo que necesita sumar o comparar varias filas o varias tablas, como "la suma de los pagos es igual al importe de la operación". Esas reglas se controlan dentro de la misma transacción que modifica los datos, bloqueando la fila principal (por ejemplo, la operación o la cuota) para que dos administradores no las rompan al mismo tiempo. Cada una tiene pruebas automáticas.

Las reglas del servicio podrían programarse como *triggers* de la base. Se dejan en el servicio porque ahí están las demás reglas del negocio (RNF-27), se prueban con el resto del código y dan mensajes de error claros al usuario. La excepción es la regla de no cambiar la escuela de una fila (R-47), que es un *trigger* porque protege el aislamiento entre escuelas.

### 1.2 Borrados

Ninguna clave foránea borra en cascada: todas usan la acción por defecto (`NO ACTION`), que rechaza borrar una fila que otra referencia. Nada contable se borra ([ADR-008](../adr/0008-historial-y-auditoria.md)), y los datos personales que hay que eliminar (preinscripciones a los 30 días, anonimización a los 6 meses) se vacían o reemplazan sin borrar la fila.

### 1.3 Los CHECK y los valores vacíos

En SQL, una restricción `CHECK` cuyo resultado es desconocido (`NULL`) se considera cumplida. Por eso, una condición como `btrim(motivo) <> ''` deja pasar un motivo vacío (`NULL`). Las condiciones sobre columnas opcionales usan `coalesce` o `is not null` explícitos. Las pruebas de la sección 5 lo verifican: un pago anulado sin motivo y un mes abierto sin monto se rechazan.

### 1.4 Nombres

| Prefijo | Tipo | Ejemplo |
|---|---|---|
| `ck_` | `CHECK` | `ck_cuota_estado` |
| `ux_` | Índice único, total o parcial | `ux_cuota_vigente` |
| `ex_` | Restricción de exclusión | `ex_permanencia_superpuesta` |
| `tg_` | *Trigger* | `tg_cuota_escuela` |

Las claves primarias, foráneas y únicas usan los nombres que les da PostgreSQL.

## 2. Restricciones de la base

### 2.1 Escuelas y usuarios

| ID | Tabla | Restricción | Tipo | Regla |
|---|---|---|---|---|
| R-01 | escuela | Estado `activa` o `baja`. Tiene fecha de baja si y solo si está dada de baja, y no es anterior al alta. Solo una escuela dada de baja puede tener fecha de anonimización. | CHECK | RN-42 |
| R-02 | configuracion | Día de vencimiento entre 1 y 31. | CHECK | RN-05 |
| R-03 | configuracion | Descuento por hermanos entre 0 y 100 %. | CHECK | RN-06 |
| R-04 | configuracion | Colores en formato hexadecimal (`#RRGGBB`). | CHECK | ADR-004 |
| R-05 | configuracion_recargo | Escalón 1 o 2, porcentaje mayor que 0 y hasta 100, día entre 1 y 31 o vacío. | CHECK | RN-08, RN-09 |
| R-06 | configuracion_recargo | Solo el escalón 1 puede aplicarse al vencer (día vacío). | CHECK | RN-09 |
| R-07 | monto_cuota | Monto mayor que 0. | CHECK | RN-01 |
| R-08 | usuario | Mail único sin distinguir mayúsculas. | Índice único sobre `lower(mail)` | RN-41 |
| R-09 | usuario | Estado `activo` o `baja`. Intentos fallidos no negativos. No puede tener el mail verificado si no tiene mail. | CHECK | RN-38, RN-41, RN-46 |
| R-10 | usuario_escuela | Estado `activo` o `baja`. | CHECK | RN-38 |
| R-11 | tutor | DNI de 7 u 8 dígitos. Nombre y apellido no vacíos. | CHECK | RN-26, RN-29 |
| R-12 | acceso_soporte | El fin no es anterior al inicio. | CHECK | RN-43 |

### 2.2 Alumnos y familias

| ID | Tabla | Restricción | Tipo | Regla |
|---|---|---|---|---|
| R-13 | preinscripcion | Estado `pendiente`, `aprobada` o `rechazada`. | CHECK | RN-27 |
| R-14 | preinscripcion | Una pendiente tiene datos y no está resuelta ni tiene alumno. | CHECK | RN-25, RN-27 |
| R-15 | preinscripcion | Una aprobada o rechazada registra quién la resolvió y cuándo. | CHECK | RN-27 |
| R-16 | preinscripcion | Una aprobada tiene alumno y ya no tiene datos personales. Una rechazada no tiene alumno. | CHECK | RN-27 |
| R-17 | preinscripcion | El DNI del alumno se guarda y se vacía junto con los datos. | CHECK | RN-27, RN-29 |
| R-18 | alumno | DNI de 7 u 8 dígitos. Nombre y apellido no vacíos. Fecha de nacimiento posterior a 1900. | CHECK | RN-26 |
| R-19 | permanencia | La baja no es anterior al alta. Si hay baja, tiene quién la hizo y un motivo; si no, ninguno de los dos. | CHECK | RN-35 |
| R-20 | permanencia | Las permanencias de un alumno no se superponen, y solo una puede estar abierta. | Exclusión con rangos de fechas | RN-35 |
| R-21 | alumno_tutor | Parentesco no vacío. | CHECK | RN-26 |

R-20 usa una restricción de exclusión de PostgreSQL (`EXCLUDE USING gist`), que compara los períodos de alta y baja de un mismo alumno y rechaza los que se cruzan. Necesita la extensión `btree_gist`, que viene con PostgreSQL.

### 2.3 Cuotas

| ID | Tabla | Restricción | Tipo | Regla |
|---|---|---|---|---|
| R-22 | mes | Mes entre 1 y 12, año entre 2020 y 2100. Estado `abierto`, `anulado` o `sin_cobro`. | CHECK | RN-03, RN-04, RN-61 |
| R-23 | mes | Un mes abierto tiene monto mayor que 0, vencimiento, quién lo abrió y cuándo. | CHECK | RN-02, RN-03, RN-05 |
| R-24 | mes | Un mes sin cobro no tiene monto, y registra quién lo marcó y cuándo. | CHECK | RN-04 |
| R-25 | mes_recargo | Escalón 1 o 2, porcentaje mayor que 0 y hasta 100. | CHECK | RN-09 |
| R-26 | mes_anulacion | Motivo no vacío. | CHECK | RN-61 |
| R-27 | cuota | Monto mayor que 0, descuento entre 0 y 100 %. Estado `vigente` o `anulada`. | CHECK | RN-02, RN-06 |
| R-28 | cuota | Una cuota anulada tiene quién, cuándo y un motivo; una vigente, ninguno. | CHECK | RN-33, RN-61 |
| R-29 | cuota | Un alumno tiene a lo sumo una cuota vigente por mes. | Índice único parcial | RN-03, RN-61 |
| R-30 | recargo | Escalón 1 o 2, porcentaje mayor que 0 y hasta 100, importe mayor que 0. Estado `vigente`, `condonado` o `anulado`. | CHECK | RN-08 a RN-10 |
| R-31 | recargo | Un recargo condonado o anulado tiene quién, cuándo y un motivo; uno vigente, ninguno. | CHECK | RN-10, RN-62 |
| R-32 | recargo | Una cuota tiene a lo sumo un recargo vigente o condonado por escalón. Un recargo anulado se puede volver a calcular. | Índice único parcial | RN-09, RN-10, RN-62 |
| R-33 | ajuste | El importe nuevo no es negativo y es distinto del anterior. Motivo no vacío. | CHECK | RN-30, RN-33 |

R-32 incluye los recargos condonados para que el proceso diario no vuelva a aplicar un recargo que el administrador decidió no cobrar. Los anulados no los frena el índice, porque RN-62 los recalcula: el proceso diario tiene que omitir todo escalón que ya tenga un recargo en esa cuota, en cualquier estado.

### 2.4 Eventos e indumentaria

| ID | Tabla | Restricción | Tipo | Regla |
|---|---|---|---|---|
| R-34 | evento | Precio no negativo y nombre no vacío. | CHECK | RN-55 |
| R-35 | inscripcion_evento | Precio no negativo. Estado `vigente` o `anulada`, con quién, cuándo y motivo si está anulada. | CHECK | RN-56, RN-60 |
| R-36 | inscripcion_evento | Un alumno tiene a lo sumo una inscripción vigente en cada evento. | Índice único parcial | RN-56 |
| R-37 | pedido_indumentaria | Importe mayor que 0. Estado `vigente` o `anulado`, con quién, cuándo y motivo si está anulado. | CHECK | RN-58, RN-60 |
| R-50 | pedido_indumentaria | La clave del formulario no se repite en la escuela. Los pedidos sin clave no chocan entre sí. | Índice único (`escuela_id`, `clave`) | RN-58 |

### 2.5 Pagos y recibos

| ID | Tabla | Restricción | Tipo | Regla |
|---|---|---|---|---|
| R-38 | operacion | Importe mayor que 0. Estado `confirmada`, `en_espera` o `anulada`. | CHECK | RN-12, RN-18 |
| R-39 | pago | Número de parte desde 1, importe mayor que 0. Concepto `cuotas`, `evento` o `indumentaria`. | CHECK | RN-14, RN-16 |
| R-40 | pago | Estado `vigente` o `anulado`, con quién, cuándo y motivo si está anulado. | CHECK | RN-18 |
| R-41 | imputacion | Importe mayor que 0. Estado `vigente` o `revertida`. | CHECK | RN-14, RN-18 |
| R-42 | imputacion | Cancela exactamente una deuda: una cuota, un recargo, una inscripción o un pedido. | CHECK (`num_nonnulls`) | RN-14 |
| R-43 | recibo | Número mayor que 0. Estado `vigente` o `anulado`, con quién, cuándo y motivo si está anulado. | CHECK | RN-21, RN-23 |
| R-44 | recibo | Un pago tiene a lo sumo un recibo vigente. | Índice único parcial | RN-19, RN-23 |
| R-45 | numerador_recibo | El último número no es negativo. | CHECK | ADR-009 |
| R-46 | devolucion | Importe mayor que 0 y motivo no vacío. Estado `vigente` o `anulada`, con quién, cuándo y motivo si está anulada. | CHECK | RN-63 |

### 2.6 Aislamiento entre escuelas

| ID | Tabla | Restricción | Tipo | Regla |
|---|---|---|---|---|
| R-47 | Todas las que tienen `escuela_id`, salvo auditoría y acceso en modo soporte | La escuela de una fila no se puede modificar. | *Trigger* `BEFORE UPDATE` | ADR-006, RN-29 |
| R-48 | Todas las que referencian datos de una escuela | La fila referenciada es de la misma escuela. | Clave foránea compuesta `(escuela_id, …)` | ADR-006 |
| R-49 | operacion, devolucion | La forma de pago es una de las que la escuela acepta o aceptó. | Clave foránea a `escuela_forma_pago` | RN-11 |

## 3. Restricciones que controla el servicio

| ID | Regla | Qué se controla | Cómo |
|---|---|---|---|
| S-01 | RN-38 | Una escuela tiene al menos un administrador activo. | Antes de dar de baja a un administrador, se cuentan los activos con la fila de la escuela bloqueada. |
| S-02 | RN-41 | Un administrador tiene mail, y lo verificó antes de operar. | Al dar el permiso y al iniciar sesión. |
| S-03 | RN-16 | La suma de todos los pagos de una operación, vigentes o anulados, es igual a su importe. | Al crear la operación, en la misma transacción que sus pagos. |
| S-04 | RN-14 | Lo imputado a una deuda no supera su importe (con ajustes y recargos). | Con la deuda bloqueada (`SELECT … FOR UPDATE`) mientras se imputa. |
| S-05 | RN-14, RN-63 | Lo imputado y lo devuelto de un pago no supera su importe. | Con el pago bloqueado mientras se imputa o se devuelve. |
| S-06 | RN-14 | Un pago de un evento o un pedido no supera el saldo de esa deuda. | Al registrar el pago, con la deuda bloqueada. |
| S-07 | RN-14 | La deuda imputada es del concepto del pago y del mismo alumno. | Al imputar. |
| S-08 | RN-14 | En el concepto cuotas, se imputa primero la deuda más antigua. | El servicio elige las deudas en orden de mes y escalón. |
| S-09 | RN-63 | Solo se devuelve saldo a favor de pagos del concepto cuotas. | Al registrar la devolución. |
| S-10 | RN-03, RN-31 | Al abrir el mes, solo reciben cuota los alumnos con una permanencia vigente. | En la apertura, con el mes bloqueado. |
| S-11 | RN-61 | La apertura se anula solo si ninguna cuota del mes tiene imputaciones de pagos registrados después de la apertura. | Antes de anular, con el mes bloqueado. |
| S-12 | RN-09 | El mes tiene uno o dos escalones de recargo, y el segundo se aplica después del primero. | Al abrir el mes. |
| S-13 | RN-19, RN-23 | Un pago vigente tiene un recibo vigente (la base controla que no tenga más de uno, R-44). | Al confirmar el pago y al anular un recibo, en la misma transacción que emite el nuevo. |
| S-14 | RN-21 | La numeración de recibos no tiene huecos. | Numerador bloqueado con `SELECT … FOR UPDATE` ([ADR-009](../adr/0009-numeracion-de-recibos.md)). |
| S-15 | RN-12 | Aviso de una operación posiblemente repetida. | Es una advertencia, no un rechazo: el administrador decide. |
| S-16 | RN-29 | Aviso de un alumno ya existente o de otra preinscripción pendiente con el mismo DNI. | Búsqueda por `dni_alumno` y por el DNI del alumno en la escuela. |
| S-17 | RN-26 | La fecha de nacimiento no es futura, y la fecha de pago no es posterior a la de registro. | Validación al guardar, con la hora de Argentina (RNF-24). En la base no se puede usar la fecha actual en un CHECK. |
| S-18 | RN-11 | Una operación o devolución nueva usa una forma de pago habilitada. | Validación al registrar. La base solo exige que la forma sea de la escuela (R-49), porque los pagos anteriores conservan una forma que después se deshabilitó. |
| S-19 | RN-56, RN-58 | Solo se anota en un evento, o se le registra un pedido, a un alumno activo. | Con el alumno bloqueado, así no se cruza con su baja. |
| S-20 | RN-33 | Una inscripción o un pedido con imputaciones vigentes no se anula. | Con el alumno y la deuda bloqueados antes de comprobarlo. |

## 4. Para el modelo físico

Estas restricciones se completan con la seguridad, que se define en el [modelo físico](modelo-fisico.md):

- La **seguridad por filas** en las tablas con `escuela_id`, y una política propia para la tabla `tutor`, que es global: una escuela solo ve a los tutores de sus alumnos.
- La tabla de **auditoría** solo admite inserciones: el usuario de la aplicación no tiene permiso para modificarla ni borrarla (ADR-008).

## 5. Pruebas

Las restricciones se probaron en PostgreSQL 16 con datos ficticios: 34 casos, entre datos válidos que tienen que guardarse e inválidos que tienen que rechazarse. Pasaron los 34.

| Grupo | Casos |
|---|---|
| Aislamiento por escuela | Cuota de una escuela para un alumno de otra; cambiar la escuela de un alumno; forma de pago no habilitada. |
| Unicidad | DNI repetido en la escuela y permitido en otra; mail repetido con otras mayúsculas; segunda cuota vigente del mes y nueva cuota después de anular; número de recibo repetido; segundo recibo vigente. |
| Estados y anulaciones | Estado inexistente; pago anulado sin motivo; mes abierto sin vencimiento o sin monto; baja sin motivo; mes 13. |
| Importes | Pago en cero; descuento mayor a 100 %; ajuste sin cambio. |
| Imputación | Sin deuda; con dos deudas; con una cuota. |
| Recargos | Segundo recargo del mismo escalón; recalcular uno anulado; escalón 2 al vencer; escalón 1 al vencer. |
| Permanencias | Superpuestas; baja anterior al alta; baja y reincorporación. |
| Preinscripción y tutor | Aprobada con datos; aprobada sin datos; DNI con letras. |
| Borrados | Borrar un pago con recibo. |

Las primeras pruebas encontraron dos errores en el borrador, ya corregidos: un pago anulado sin motivo y un mes abierto sin monto se aceptaban por el comportamiento de los CHECK con valores vacíos (sección 1.3).

Las restricciones están en la migración [`V2__restricciones.sql`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db/migraciones/V2__restricciones.sql) y las pruebas, en [`pruebas-restricciones.sql`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db/pruebas/pruebas-restricciones.sql).
