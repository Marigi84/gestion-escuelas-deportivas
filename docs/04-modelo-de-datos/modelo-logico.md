# Modelo lógico (relacional)

Este documento transforma el [DER](der.md) en tablas de PostgreSQL. Para cada tabla indica sus columnas, la clave primaria (PK), las claves foráneas (FK) y las claves únicas (UK) que surgen de las reglas de negocio. La normalización, las restricciones de detalle, los índices y las vistas se documentan en los pasos siguientes.

## 1. Decisiones generales

### 1.1 Claves primarias

Cada tabla tiene una clave primaria propia, `id`, generada por la base. La clave natural o la del DER (por ejemplo, escuela y DNI del alumno) se conserva como **clave única**.

- Una clave de una sola columna no cambia aunque cambie un dato del negocio, como un DNI mal cargado.
- Las claves foráneas quedan más simples: una cuota referencia a un alumno con una columna, no con la escuela y el DNI.
- Los ORM, como Prisma, trabajan mejor con claves de una columna.

El riesgo de una clave artificial es que, sola, no impide duplicados: dos alumnos con el mismo DNI en la misma escuela recibirían `id` distintos. Por eso **toda tabla conserva su clave natural como clave única**, y la base rechaza los duplicados igual que si esa clave fuera la primaria. La normalización se analiza sobre esas claves candidatas.

En el Trabajo Final las claves naturales alcanzaban porque había una sola escuela. Acá la clave del alumno ya es escuela + DNI, y con claves naturales las tablas débiles las acumularían en cadena: una imputación tendría que repetir la escuela, el DNI, el año, el mes y la fecha de generación de la cuota que cancela.

Hay tres excepciones:

- **Operación** usa un `uuid` que se genera donde se registra, incluso en el dispositivo sin conexión, para que el servidor reconozca un doble envío (RN-17, CU-16).
- **Configuración**, **Datos de salud** y **Numerador de recibos** tienen una fila por escuela o por alumno, así que su clave primaria es la de su dueña.
- Las **tablas de vínculo** (escuela–disciplina, usuario–escuela, alumno–tutor, etc.) usan como clave primaria las dos claves foráneas.

### 1.2 Columna de escuela

Toda tabla con datos de una escuela tiene `escuela_id`, aunque la escuela pueda deducirse de otra tabla ([ADR-006](../adr/0006-aislamiento-multiescuela.md)). La seguridad por filas de PostgreSQL filtra cada fila por esa columna, sin hacer joins.

Para que una fila nunca se relacione con datos de otra escuela, las claves foráneas entre tablas de una escuela incluyen la escuela. Por ejemplo, la cuota referencia al alumno con `(escuela_id, alumno_id)` → `alumno (escuela_id, id)`. Así la base rechaza una cuota de la escuela A para un alumno de la escuela B. Para eso, cada tabla referenciada tiene una clave única `(escuela_id, id)`.

Las tablas globales no tienen `escuela_id`: escuela, usuario, tutor, disciplina, forma de pago y auditoría (que la tiene, pero opcional).

### 1.3 Atributos multivaluados

Los escalones de recargo (de la configuración y del mes) se guardan en tablas propias, con una fila por escalón. Cumple la primera forma normal y permite validar cada escalón por separado. El segundo escalón es opcional: si no tiene fila, no hay segundo recargo (RN-09).

### 1.4 Imputación a cuatro tipos de deuda

Una imputación cancela una cuota, un recargo, una inscripción a evento o un pedido. Se resuelve con **cuatro claves foráneas opcionales** y una restricción que exige que haya exactamente una (`num_nonnulls(...) = 1`). Cada clave foránea mantiene la integridad referencial real con su tabla.

### 1.5 Operaciones del administrador

Las relaciones "quién y cuándo" del DER (sección *Operaciones del administrador*) pasan a columnas de la tabla que se modifica: por ejemplo, `anulada_por`, `anulada_en` y `motivo_anulacion` en la cuota. Hay dos excepciones, porque pueden repetirse para la misma fila:

- **Anular la apertura de un mes** (N:M): tabla `mes_anulacion`.
- **Acceso en modo soporte** (N:M): tabla `acceso_soporte`.

### 1.6 Estados

Los estados se guardan como texto con una restricción `CHECK` que enumera los valores válidos (por ejemplo, `estado IN ('vigente', 'anulada')`). Es más simple de migrar que un tipo `ENUM` de PostgreSQL y el ORM lo lee como texto.

### 1.7 Atributos derivados

Categoría, activo, deudor, saldo, saldo a favor (importe menos lo imputado y lo devuelto) y participantes **no se guardan**: se calculan con consultas o vistas (principio 3 del [modelo conceptual](index.md)).

### 1.8 Tipos y nombres

| Dato | Tipo |
|---|---|
| Claves | `bigint` generado (`GENERATED ALWAYS AS IDENTITY`); `uuid` en operación |
| Importes | `numeric(12,2)` |
| Porcentajes | `numeric(5,2)` |
| Fechas del negocio | `date` (hora de Argentina, RNF-24) |
| Momentos del sistema | `timestamptz` |
| Textos | `varchar(n)` o `text` |
| Datos sin estructura fija | `jsonb` |

Las tablas y columnas van en minúsculas, en singular, en español y sin acentos (`snake_case`).

## 2. Tablas

Abreviaturas: **PK** clave primaria, **FK** clave foránea, **UK** clave única. **No** en la columna *Nulo* significa obligatorio.

### 2.1 Escuelas y usuarios

#### escuela

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| nombre | varchar(120) | No | | |
| codigo | varchar(40) | No | UK | Identificador corto para la dirección de su portal y su sitio público, por ejemplo `rojas-fc` (RN-45, V9) |
| estado | varchar(20) | No | | `activa`, `baja` (RN-42) |
| fecha_alta | date | No | | RN-41 |
| fecha_baja | date | Sí | | Inicia el plazo de anonimización (RN-42) |
| fecha_anonimizacion | date | Sí | | El día en que se borraron sus datos personales. Solo si está dada de baja (V14) |

#### configuracion

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| escuela_id | bigint | No | PK, FK → escuela | Una configuración por escuela |
| logo_ruta | varchar(255) | Sí | | Ubicación del archivo, fuera de la tabla (RNF-31) |
| color_primario | varchar(7) | Sí | | Código hexadecimal |
| color_secundario | varchar(7) | Sí | | |
| telefono | varchar(30) | Sí | | |
| mail | varchar(120) | Sí | | |
| direccion | varchar(200) | Sí | | |
| dia_vencimiento | smallint | No | | Sugerido al abrir el mes (RN-05) |
| descuento_hermanos | numeric(5,2) | No | | Porcentaje (RN-06) |
| planilla_id | varchar(100) | Sí | UK | La planilla de Google con las respuestas del formulario de preinscripción (RN-25, V15). Única en la plataforma: ninguna escuela puede leer la de otra. |

#### configuracion_recargo

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| escuela_id | bigint | No | PK, FK → configuracion | |
| escalon | smallint | No | PK | 1 o 2 (RN-09) |
| porcentaje | numeric(5,2) | No | | RN-08 |
| dia | smallint | Sí | | Día fijo del mes. Vacío: se aplica al vencer (RN-09). |

#### disciplina

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | smallint | No | PK | |
| nombre | varchar(60) | No | UK | Catálogo global (ADR-004) |

#### escuela_disciplina

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| escuela_id | bigint | No | PK, FK → escuela | |
| disciplina_id | smallint | No | PK, FK → disciplina | |

#### forma_pago

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | smallint | No | PK | |
| nombre | varchar(40) | No | UK | Efectivo, transferencia (RN-11) |

#### escuela_forma_pago

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| escuela_id | bigint | No | PK, FK → escuela | |
| forma_pago_id | smallint | No | PK, FK → forma_pago | Formas que la escuela acepta o aceptó (RN-11) |
| habilitada | boolean | No | | Falso cuando la escuela deja de aceptarla; la fila no se borra porque la referencian pagos anteriores (RN-11) |

#### monto_cuota

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | FK → escuela, UK (escuela_id, fecha_desde) | |
| fecha_desde | date | No | UK | RN-02 |
| monto | numeric(12,2) | No | | RN-01 |

#### usuario

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| mail | varchar(120) | Sí | UK | Obligatorio para los administradores (RN-41). Se compara sin distinguir mayúsculas. |
| mail_verificado | boolean | No | | RN-41 |
| estado | varchar(20) | No | | `activo`, `baja` (RN-38) |
| es_superadmin | boolean | No | | RN-43 |
| contrasena_hash | varchar(100) | No | | BCrypt (RNF-07, ADR-011) |
| intentos_fallidos | smallint | No | | RN-46, RNF-09 |
| bloqueado_hasta | timestamptz | Sí | | RN-46 |
| debe_cambiar_contrasena | boolean | No | | Primer ingreso del tutor (RN-47) |
| nombre | varchar(60) | Sí | | De administradores y superadministradores (V10). El de los tutores está en `tutor`; sin nombre se muestra el mail. |
| apellido | varchar(60) | Sí | | Ídem |

Las columnas de contraseña y bloqueo se agregan en este paso porque el DER las dejó afuera por ser mecanismos de acceso.

#### restablecimiento_contrasena

Enlaces para que un administrador restablezca su contraseña (RN-47) o fije la primera al ser invitado (RN-38). Es una tabla técnica, agregada en V9 por el diseño de la API ([ADR-014](../adr/0014-convenciones-de-la-api.md)).

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| usuario_id | bigint | No | FK → usuario | |
| tipo | varchar(20) | No | | `restablecimiento` o `invitacion` (V11). El registro de una escuela usa `invitacion`. |
| token_hash | varchar(64) | No | UK | Solo el hash del enlace, nunca el enlace |
| creado_en | timestamptz | No | | |
| vence_en | timestamptz | No | | 1 hora después de creado, o 48 horas si es una invitación |
| usado_en | timestamptz | Sí | | Sirve una sola vez |

#### sesion

Sesiones abiertas en el servidor ([ADR-011](../adr/0011-inicio-de-sesion.md)). Es una tabla técnica, agregada en V10. Cerrar una sesión es borrar su fila.

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| token_hash | varchar(64) | No | PK | Solo el hash del identificador que va en la cookie |
| usuario_id | bigint | No | FK → usuario | |
| rol | varchar(20) | No | | `admin`, `tutor`, `superadmin` |
| escuela_id | bigint | Sí | FK → escuela | La escuela activa. Nula en el administrador de varias que todavía no eligió y en el superadministrador fuera del modo soporte. |
| creada_en | timestamptz | No | | |
| ultima_actividad | timestamptz | No | | Vence a los 30 minutos sin actividad |
| vence_en | timestamptz | No | | 8 horas desde el ingreso. Cambiar de escuela no lo alarga. |
| acceso_soporte_id | bigint | Sí | FK → acceso_soporte | Solo en modo soporte (V12): el superadministrador tiene escuela activa si y solo si tiene un acceso registrado |

#### usuario_escuela

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| usuario_id | bigint | No | PK, FK → usuario | |
| escuela_id | bigint | No | PK, FK → escuela | |
| estado | varchar(20) | No | | `activo`, `baja` (RN-38) |
| fecha_alta | date | No | | |

#### tutor

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| dni | varchar(12) | No | UK | Global a la plataforma (RN-29) |
| usuario_id | bigint | No | FK → usuario, UK | Su cuenta del portal (RN-45) |
| nombre | varchar(60) | No | | |
| apellido | varchar(60) | No | | |
| telefono | varchar(30) | No | | Teléfono o WhatsApp |
| mail | varchar(120) | Sí | | |
| telefono_emergencia | varchar(30) | Sí | | |

#### acceso_soporte

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| usuario_id | bigint | No | FK → usuario | Superadministrador |
| escuela_id | bigint | No | FK → escuela | |
| inicio | timestamptz | No | | RN-43 |
| fin | timestamptz | Sí | | La completa un *trigger* al borrarse la sesión, también si venció (V12). Nula mientras el acceso sigue abierto. |

### 2.2 Alumnos y familias

#### preinscripcion

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | FK → escuela | |
| recibida_en | timestamptz | No | | |
| estado | varchar(20) | No | | `pendiente`, `aprobada`, `rechazada` (RN-27) |
| dni_alumno | varchar(12) | Sí | | Copia del DNI del formulario, para avisar si hay otra preinscripción pendiente del mismo alumno (RN-29). Se vacía junto con `datos`. |
| datos | jsonb | Sí | | Datos del formulario, ya controlados: `alumno`, `salud` y `tutores`, con los nombres de la API. Se pueden corregir mientras está pendiente. Se vacía al aprobar, y en las rechazadas a los 30 días (RN-27). |
| resuelta_por | bigint | Sí | FK → usuario | |
| resuelta_en | timestamptz | Sí | | |
| alumno_id | bigint | Sí | FK → alumno | Alumno creado o reactivado al aprobarla. Puede repetirse: quien se fue y vuelve completa otra vez el formulario (V16) |
| origen_fila | varchar(100) | Sí | UK (escuela_id, origen_fila) | La planilla y la marca temporal de la respuesta, para no importarla dos veces (V9) |

#### grupo_familiar

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | FK → escuela, UK (escuela_id, id) | |

#### alumno

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | FK → escuela, UK (escuela_id, dni), UK (escuela_id, id) | |
| dni | varchar(12) | No | UK | Único por escuela (RN-29) |
| nombre | varchar(60) | No | | |
| apellido | varchar(60) | No | | |
| fecha_nacimiento | date | No | | La categoría es el año (RN-36) |
| domicilio | varchar(200) | No | | |
| escuela_asiste | varchar(120) | Sí | | |
| observaciones | text | Sí | | |
| grupo_familiar_id | bigint | Sí | FK (escuela_id, grupo_familiar_id) → grupo_familiar | Mismo grupo, misma escuela (RN-06) |

#### datos_salud

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| alumno_id | bigint | No | PK, FK (escuela_id, alumno_id) → alumno | Uno por alumno |
| escuela_id | bigint | No | | |
| alergias | text | Sí | | |
| condiciones_medicas | text | Sí | | |
| apto_medico_ruta | varchar(255) | Sí | | Ubicación del archivo (RNF-31) |

#### permanencia

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | | |
| alumno_id | bigint | No | FK (escuela_id, alumno_id) → alumno, UK (alumno_id, fecha_alta) | |
| fecha_alta | date | No | | |
| alta_por | bigint | No | FK → usuario | |
| fecha_baja | date | Sí | | Vacía mientras está vigente (RN-35) |
| motivo_baja | varchar(200) | Sí | | |
| baja_por | bigint | Sí | FK → usuario | |

#### alumno_tutor

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| alumno_id | bigint | No | PK, FK (escuela_id, alumno_id) → alumno | |
| tutor_id | bigint | No | PK, FK → tutor | |
| escuela_id | bigint | No | | Para la seguridad por filas |
| parentesco | varchar(30) | No | | RN-26 |

### 2.3 Cuotas

#### mes

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | FK → escuela, UK (escuela_id, anio, mes), UK (escuela_id, id) | |
| anio | smallint | No | UK | |
| mes | smallint | No | UK | 1 a 12 |
| estado | varchar(20) | No | | `abierto`, `anulado`, `sin_cobro` (RN-04, RN-61) |
| monto | numeric(12,2) | Sí | | Congelado al abrir (RN-02). Vacío si no hay cobro. |
| fecha_vencimiento | date | Sí | | RN-05 |
| abierto_por | bigint | Sí | FK → usuario | Última apertura |
| abierto_en | timestamptz | Sí | | |
| sin_cobro_por | bigint | Sí | FK → usuario | RN-04 |
| sin_cobro_en | timestamptz | Sí | | |

Si se anula la apertura y se vuelve a abrir, se usa la misma fila: cambia el estado y se actualizan el monto, el vencimiento y los recargos. Cada anulación queda en `mes_anulacion` y el valor anterior, en la auditoría.

#### mes_recargo

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| mes_id | bigint | No | PK, FK (escuela_id, mes_id) → mes | |
| escalon | smallint | No | PK | 1 o 2 (RN-09) |
| escuela_id | bigint | No | | |
| porcentaje | numeric(5,2) | No | | |
| fecha_aplicacion | date | No | | |

#### mes_anulacion

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | | |
| mes_id | bigint | No | FK (escuela_id, mes_id) → mes | |
| anulada_por | bigint | No | FK → usuario | |
| anulada_en | timestamptz | No | | |
| motivo | varchar(200) | No | | RN-61 |

#### cuota

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | UK (escuela_id, id) | |
| mes_id | bigint | No | FK (escuela_id, mes_id) → mes | |
| alumno_id | bigint | No | FK (escuela_id, alumno_id) → alumno, UK (alumno_id, mes_id, generada_en) | |
| generada_en | timestamptz | No | | Discriminador del DER (RN-61) |
| monto | numeric(12,2) | No | | Congelado (RN-02) |
| descuento | numeric(5,2) | No | | Porcentaje congelado (RN-06) |
| estado | varchar(20) | No | | `vigente`, `anulada` |
| anulada_por | bigint | Sí | FK → usuario | RN-33, RN-61 |
| anulada_en | timestamptz | Sí | | |
| motivo_anulacion | varchar(200) | Sí | | |

#### recargo

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | UK (escuela_id, id) | |
| cuota_id | bigint | No | FK (escuela_id, cuota_id) → cuota | |
| escalon | smallint | No | | 1 o 2 |
| porcentaje | numeric(5,2) | No | | Tomado del mes |
| importe | numeric(12,2) | No | | Congelado (RN-08) |
| fecha_aplicacion | date | No | | |
| estado | varchar(20) | No | | `vigente`, `condonado`, `anulado` (RN-10, RN-62) |
| cerrado_por | bigint | Sí | FK → usuario | Quien lo condonó o anuló |
| cerrado_en | timestamptz | Sí | | |
| motivo | varchar(200) | Sí | | |

En el DER, el escalón es el discriminador. Como un recargo anulado se puede volver a calcular (RN-62), una cuota puede tener dos filas del mismo escalón. Por eso la unicidad de cuota y escalón vale solo para los recargos vigentes (índice único parcial, en el paso de restricciones).

#### ajuste

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | | |
| cuota_id | bigint | No | FK (escuela_id, cuota_id) → cuota | |
| realizado_en | timestamptz | No | | |
| realizado_por | bigint | No | FK → usuario | |
| importe_anterior | numeric(12,2) | No | | |
| importe_nuevo | numeric(12,2) | No | | |
| motivo | varchar(200) | No | | RN-33 |

### 2.4 Eventos e indumentaria

#### evento

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | FK → escuela, UK (escuela_id, id) | |
| nombre | varchar(120) | No | | |
| fecha | date | No | | |
| descripcion | text | Sí | | |
| precio | numeric(12,2) | No | | RN-55 |

#### inscripcion_evento

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | UK (escuela_id, id) | |
| evento_id | bigint | No | FK (escuela_id, evento_id) → evento | |
| alumno_id | bigint | No | FK (escuela_id, alumno_id) → alumno | |
| inscripta_en | timestamptz | No | | Discriminador del DER |
| precio | numeric(12,2) | No | | Congelado (RN-56) |
| estado | varchar(20) | No | | `vigente`, `anulada` (RN-60) |
| anulada_por | bigint | Sí | FK → usuario | |
| anulada_en | timestamptz | Sí | | |
| motivo_anulacion | varchar(200) | Sí | | |

#### pedido_indumentaria

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | UK (escuela_id, id) | |
| alumno_id | bigint | No | FK (escuela_id, alumno_id) → alumno | |
| pedido_en | timestamptz | No | | Discriminador del DER |
| importe | numeric(12,2) | No | | RN-58 |
| descripcion | varchar(200) | Sí | | |
| estado | varchar(20) | No | | `vigente`, `anulado` (RN-60) |
| anulado_por | bigint | Sí | FK → usuario | |
| anulado_en | timestamptz | Sí | | |
| motivo_anulacion | varchar(200) | Sí | | |
| clave | uuid | Sí | UK (escuela_id, clave) | La genera la aplicación para que un pedido enviado dos veces quede una sola vez (V19, R-50) |

### 2.5 Pagos y recibos

#### operacion

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | uuid | No | PK | Generado donde se registra (CU-16) |
| escuela_id | bigint | No | UK (escuela_id, id) | |
| forma_pago_id | smallint | No | FK (escuela_id, forma_pago_id) → escuela_forma_pago | Una forma de la escuela; al registrar, debe estar habilitada (RN-11, S-18) |
| importe | numeric(12,2) | No | | |
| fecha_pago | date | No | | La carga el administrador (RN-12) |
| registrada_en | timestamptz | No | | La pone el servidor |
| registrada_por | bigint | No | FK → usuario | RN-39 |
| descripcion | varchar(200) | Sí | | |
| sin_conexion | boolean | No | | RN-17 |
| estado | varchar(20) | No | | `confirmada`, `en_espera`, `anulada` (RN-12, RN-18) |

#### pago

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | UK (escuela_id, id) | |
| operacion_id | uuid | No | FK (escuela_id, operacion_id) → operacion, UK (operacion_id, numero_parte) | |
| numero_parte | smallint | No | | |
| alumno_id | bigint | No | FK (escuela_id, alumno_id) → alumno | RN-16, RN-20 |
| concepto | varchar(20) | No | | `cuotas`, `evento`, `indumentaria` (RN-14, RN-60) |
| importe | numeric(12,2) | No | | |
| estado | varchar(20) | No | | `vigente`, `anulado` (RN-18) |
| anulado_por | bigint | Sí | FK → usuario | |
| anulado_en | timestamptz | Sí | | |
| motivo_anulacion | varchar(200) | Sí | | |

#### imputacion

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | | |
| pago_id | bigint | No | FK (escuela_id, pago_id) → pago | |
| imputada_en | timestamptz | No | | |
| importe | numeric(12,2) | No | | |
| estado | varchar(20) | No | | `vigente`, `revertida` (RN-18, RN-61) |
| cuota_id | bigint | Sí | FK (escuela_id, cuota_id) → cuota | Exactamente una de las cuatro (sección 1.4) |
| recargo_id | bigint | Sí | FK (escuela_id, recargo_id) → recargo | |
| inscripcion_evento_id | bigint | Sí | FK (escuela_id, inscripcion_evento_id) → inscripcion_evento | |
| pedido_indumentaria_id | bigint | Sí | FK (escuela_id, pedido_indumentaria_id) → pedido_indumentaria | |

#### recibo

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | UK (escuela_id, numero) | |
| numero | integer | No | UK | Correlativo por escuela (RN-21) |
| pago_id | bigint | No | FK (escuela_id, pago_id) → pago | |
| emitido_en | timestamptz | No | | |
| estado | varchar(20) | No | | `vigente`, `anulado` (RN-23) |
| anulado_por | bigint | Sí | FK → usuario | |
| anulado_en | timestamptz | Sí | | |
| motivo_anulacion | varchar(200) | Sí | | |

#### devolucion

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | | |
| pago_id | bigint | No | FK (escuela_id, pago_id) → pago | Solo pagos del concepto cuotas (RN-63) |
| forma_pago_id | smallint | No | FK (escuela_id, forma_pago_id) → escuela_forma_pago | Efectivo o transferencia |
| fecha_devolucion | date | No | | Mes en que resta de la recaudación (RN-50) |
| importe | numeric(12,2) | No | | No supera el saldo a favor del pago |
| motivo | varchar(200) | No | | RN-63 |
| registrada_por | bigint | No | FK → usuario | |
| registrada_en | timestamptz | No | | |
| estado | varchar(20) | No | | `vigente`, `anulada` (si se registró por error) |
| anulada_por | bigint | Sí | FK → usuario | |
| anulada_en | timestamptz | Sí | | |
| motivo_anulacion | varchar(200) | Sí | | |

#### numerador_recibo

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| escuela_id | bigint | No | PK, FK → escuela | |
| ultimo_numero | integer | No | | Se bloquea al numerar (ADR-009) |

### 2.6 Auditoría

#### auditoria

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | Solo inserción (ADR-008) |
| fecha | timestamptz | No | | |
| usuario_id | bigint | Sí | FK → usuario | Vacío en los procesos automáticos |
| escuela_id | bigint | Sí | FK → escuela | Vacío en las acciones de plataforma |
| entidad | varchar(40) | No | | Nombre de la tabla |
| entidad_id | varchar(40) | No | | Texto, porque la operación usa `uuid` |
| accion | varchar(40) | No | | |
| detalle | jsonb | Sí | | Valores anteriores y nuevos, sin datos de salud |

### 2.7 Mensajes

Se agregaron el 08/12/2026, después del DER, para los mensajes a los tutores (RN-65 a RN-67). Se crean con una migración nueva al construir el módulo, en el Sprint 8, con la seguridad por filas y los permisos de las demás tablas de una escuela.

#### mensaje

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| id | bigint | No | PK | |
| escuela_id | bigint | No | FK → escuela, UK (escuela_id, id) | |
| enviado_por | bigint | No | FK → usuario | |
| enviado_en | timestamptz | No | | |
| asunto | varchar(120) | No | | Se vacía al anonimizar la escuela (RN-42) |
| texto | text | No | | No se edita (RN-67). Se vacía al anonimizar la escuela. |

#### mensaje_alumno

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| mensaje_id | bigint | No | PK, FK (escuela_id, mensaje_id) → mensaje | |
| alumno_id | bigint | No | PK, FK (escuela_id, alumno_id) → alumno | Alumnos elegidos (RN-65) |
| escuela_id | bigint | No | | Para la seguridad por filas |

#### mensaje_tutor

| Columna | Tipo | Nulo | Clave | Observación |
|---|---|---|---|---|
| mensaje_id | bigint | No | PK, FK (escuela_id, mensaje_id) → mensaje | Un tutor una sola vez por mensaje (RN-65) |
| tutor_id | bigint | No | PK, FK → tutor | |
| escuela_id | bigint | No | | Para la seguridad por filas |
| estado_mail | varchar(20) | No | | `sin_mail`, `pendiente`, `enviado`, `fallido` (RN-66) |
| intentos_mail | smallint | No | | Reintentos de la cola de correo |
| mail_enviado_en | timestamptz | Sí | | |
| whatsapp_abierto_en | timestamptz | Sí | | Solo registra que se abrió el chat (RN-66) |

## 3. Correspondencia con el DER

| Elemento del DER | Tabla o columna |
|---|---|
| 24 entidades | 24 tablas con el mismo nombre |
| Recargos sugeridos (multivaluado) | `configuracion_recargo` |
| Escalones de recargo del mes (multivaluado) | `mes_recargo` |
| dicta (N:M) | `escuela_disciplina` |
| acepta (N:M) | `escuela_forma_pago` |
| administra (N:M, con atributos) | `usuario_escuela` |
| está a cargo de (N:M, con parentesco) | `alumno_tutor` |
| anula la apertura (N:M) | `mes_anulacion` |
| accede en modo soporte (N:M) | `acceso_soporte` |
| Relaciones 1:N y 1:1 | Clave foránea en la tabla del lado N, o del lado con participación total |
| Operaciones del administrador 1:N | Columnas `*_por` y `*_en` en la tabla afectada |
| Atributos derivados | No se guardan; se calculan |
| Numerador, auditoría, restablecimiento de contraseña y sesiones (fuera del DER) | `numerador_recibo`, `auditoria`, `restablecimiento_contrasena`, `sesion` |
| Mensajes a los tutores (fuera del DER, 08/12/2026) | `mensaje`, `mensaje_alumno`, `mensaje_tutor` |

En total son **36 tablas**: 24 de entidades, 6 de vínculos o atributos multivaluados, 2 de operaciones repetibles y 4 técnicas. `restablecimiento_contrasena` se agregó en V9 y `sesion` en V10. Con las 3 tablas de mensajes (sección 2.7) serán **39** cuando se agregue su migración.


## 4. Diagrama relacional

Un diagrama por área, como en el DER. Las tablas de otras áreas aparecen solo con su clave. En las áreas 2 a 5 no se dibujan las claves foráneas hacia `usuario` de las columnas `*_por`, para que se puedan leer.

### Vista 1 – Escuelas, usuarios y tablas técnicas

```mermaid
erDiagram
    escuela ||--o{ configuracion : ""
    configuracion ||--o{ configuracion_recargo : ""
    escuela ||--o{ escuela_disciplina : ""
    disciplina ||--o{ escuela_disciplina : ""
    escuela ||--o{ escuela_forma_pago : ""
    forma_pago ||--o{ escuela_forma_pago : ""
    escuela ||--o{ monto_cuota : ""
    usuario ||--o{ usuario_escuela : ""
    escuela ||--o{ usuario_escuela : ""
    usuario ||--o{ tutor : ""
    usuario ||--o{ acceso_soporte : ""
    escuela ||--o{ acceso_soporte : ""
    escuela ||--o{ numerador_recibo : ""
    usuario ||--o{ auditoria : ""
    usuario ||--o{ restablecimiento_contrasena : ""
    usuario ||--o{ sesion : ""
    escuela ||--o{ sesion : ""
    escuela ||--o{ auditoria : ""
    escuela {
        bigint id PK
        varchar nombre
        varchar codigo UK
        varchar estado
        date fecha_alta
        date fecha_baja
        date fecha_anonimizacion
    }
    configuracion {
        bigint escuela_id PK,FK
        varchar logo_ruta
        varchar color_primario
        varchar color_secundario
        varchar telefono
        varchar mail
        varchar direccion
        smallint dia_vencimiento
        numeric descuento_hermanos
        varchar planilla_id
    }
    configuracion_recargo {
        bigint escuela_id PK,FK
        smallint escalon PK
        numeric porcentaje
        smallint dia
    }
    disciplina {
        smallint id PK
        varchar nombre UK
    }
    escuela_disciplina {
        bigint escuela_id PK,FK
        smallint disciplina_id PK,FK
    }
    forma_pago {
        smallint id PK
        varchar nombre UK
    }
    escuela_forma_pago {
        bigint escuela_id PK,FK
        smallint forma_pago_id PK,FK
        boolean habilitada
    }
    monto_cuota {
        bigint id PK
        bigint escuela_id FK,UK
        date fecha_desde UK
        numeric monto
    }
    usuario {
        bigint id PK
        varchar mail UK
        boolean mail_verificado
        varchar estado
        boolean es_superadmin
        varchar contrasena_hash
        smallint intentos_fallidos
        timestamptz bloqueado_hasta
        boolean debe_cambiar_contrasena
        varchar nombre
        varchar apellido
    }
    sesion {
        varchar token_hash PK
        bigint usuario_id FK
        varchar rol
        bigint escuela_id FK
        timestamptz creada_en
        timestamptz ultima_actividad
        timestamptz vence_en
        bigint acceso_soporte_id FK
    }
    restablecimiento_contrasena {
        bigint id PK
        bigint usuario_id FK
        varchar tipo
        varchar token_hash UK
        timestamptz creado_en
        timestamptz vence_en
        timestamptz usado_en
    }
    usuario_escuela {
        bigint usuario_id PK,FK
        bigint escuela_id PK,FK
        varchar estado
        date fecha_alta
    }
    tutor {
        bigint id PK
        varchar dni UK
        bigint usuario_id FK,UK
        varchar nombre
        varchar apellido
        varchar telefono
        varchar mail
        varchar telefono_emergencia
    }
    acceso_soporte {
        bigint id PK
        bigint usuario_id FK
        bigint escuela_id FK
        timestamptz inicio
        timestamptz fin
    }
    numerador_recibo {
        bigint escuela_id PK,FK
        int ultimo_numero
    }
    auditoria {
        bigint id PK
        timestamptz fecha
        bigint usuario_id FK
        bigint escuela_id FK
        varchar entidad
        varchar entidad_id
        varchar accion
        jsonb detalle
    }
```

### Vista 2 – Alumnos y familias

```mermaid
erDiagram
    usuario ||--o{ tutor : ""
    escuela ||--o{ grupo_familiar : ""
    escuela ||--o{ alumno : ""
    grupo_familiar ||--o{ alumno : ""
    escuela ||--o{ preinscripcion : ""
    alumno ||--o{ preinscripcion : ""
    alumno ||--o{ datos_salud : ""
    alumno ||--o{ permanencia : ""
    tutor ||--o{ alumno_tutor : ""
    alumno ||--o{ alumno_tutor : ""
    escuela {
        bigint id PK
    }
    tutor {
        bigint id PK
    }
    usuario {
        bigint id PK
    }
    preinscripcion {
        bigint id PK
        bigint escuela_id FK
        timestamptz recibida_en
        varchar estado
        varchar dni_alumno
        jsonb datos
        bigint resuelta_por FK
        timestamptz resuelta_en
        bigint alumno_id FK
        varchar origen_fila
    }
    grupo_familiar {
        bigint id PK,UK
        bigint escuela_id FK,UK
    }
    alumno {
        bigint id PK,UK
        bigint escuela_id FK,UK
        varchar dni UK
        varchar nombre
        varchar apellido
        date fecha_nacimiento
        varchar domicilio
        varchar escuela_asiste
        text observaciones
        bigint grupo_familiar_id FK
    }
    datos_salud {
        bigint alumno_id PK,FK
        bigint escuela_id FK
        text alergias
        text condiciones_medicas
        varchar apto_medico_ruta
    }
    permanencia {
        bigint id PK
        bigint escuela_id FK
        bigint alumno_id FK,UK
        date fecha_alta UK
        bigint alta_por FK
        date fecha_baja
        varchar motivo_baja
        bigint baja_por FK
    }
    alumno_tutor {
        bigint alumno_id PK,FK
        bigint tutor_id PK,FK
        bigint escuela_id FK
        varchar parentesco
    }
```

### Vista 3 – Cuotas

```mermaid
erDiagram
    escuela ||--o{ alumno : ""
    escuela ||--o{ mes : ""
    mes ||--o{ mes_recargo : ""
    mes ||--o{ mes_anulacion : ""
    mes ||--o{ cuota : ""
    alumno ||--o{ cuota : ""
    cuota ||--o{ recargo : ""
    cuota ||--o{ ajuste : ""
    escuela {
        bigint id PK
    }
    alumno {
        bigint id PK
    }
    mes {
        bigint id PK,UK
        bigint escuela_id FK,UK
        smallint anio UK
        smallint mes UK
        varchar estado
        numeric monto
        date fecha_vencimiento
        bigint abierto_por FK
        timestamptz abierto_en
        bigint sin_cobro_por FK
        timestamptz sin_cobro_en
    }
    mes_recargo {
        bigint mes_id PK,FK
        smallint escalon PK
        bigint escuela_id FK
        numeric porcentaje
        date fecha_aplicacion
    }
    mes_anulacion {
        bigint id PK
        bigint escuela_id FK
        bigint mes_id FK
        bigint anulada_por FK
        timestamptz anulada_en
        varchar motivo
    }
    cuota {
        bigint id PK,UK
        bigint escuela_id FK,UK
        bigint mes_id FK,UK
        bigint alumno_id FK,UK
        timestamptz generada_en UK
        numeric monto
        numeric descuento
        varchar estado
        bigint anulada_por FK
        timestamptz anulada_en
        varchar motivo_anulacion
    }
    recargo {
        bigint id PK,UK
        bigint escuela_id FK,UK
        bigint cuota_id FK
        smallint escalon
        numeric porcentaje
        numeric importe
        date fecha_aplicacion
        varchar estado
        bigint cerrado_por FK
        timestamptz cerrado_en
        varchar motivo
    }
    ajuste {
        bigint id PK
        bigint escuela_id FK
        bigint cuota_id FK
        timestamptz realizado_en
        bigint realizado_por FK
        numeric importe_anterior
        numeric importe_nuevo
        varchar motivo
    }
```

### Vista 4 – Eventos e indumentaria

```mermaid
erDiagram
    escuela ||--o{ alumno : ""
    escuela ||--o{ evento : ""
    evento ||--o{ inscripcion_evento : ""
    alumno ||--o{ inscripcion_evento : ""
    alumno ||--o{ pedido_indumentaria : ""
    escuela {
        bigint id PK
    }
    alumno {
        bigint id PK
    }
    evento {
        bigint id PK,UK
        bigint escuela_id FK,UK
        varchar nombre
        date fecha
        text descripcion
        numeric precio
    }
    inscripcion_evento {
        bigint id PK,UK
        bigint escuela_id FK,UK
        bigint evento_id FK
        bigint alumno_id FK
        timestamptz inscripta_en
        numeric precio
        varchar estado
        bigint anulada_por FK
        timestamptz anulada_en
        varchar motivo_anulacion
    }
    pedido_indumentaria {
        bigint id PK,UK
        bigint escuela_id FK,UK
        bigint alumno_id FK
        timestamptz pedido_en
        numeric importe
        varchar descripcion
        varchar estado
        bigint anulado_por FK
        timestamptz anulado_en
        varchar motivo_anulacion
    }
```

### Vista 5 – Pagos y recibos

```mermaid
erDiagram
    escuela ||--o{ escuela_forma_pago : ""
    escuela ||--o{ alumno : ""
    alumno ||--o{ cuota : ""
    cuota ||--o{ recargo : ""
    alumno ||--o{ inscripcion_evento : ""
    alumno ||--o{ pedido_indumentaria : ""
    escuela_forma_pago ||--o{ operacion : ""
    operacion ||--o{ pago : ""
    alumno ||--o{ pago : ""
    pago ||--o{ imputacion : ""
    cuota ||--o{ imputacion : ""
    recargo ||--o{ imputacion : ""
    inscripcion_evento ||--o{ imputacion : ""
    pedido_indumentaria ||--o{ imputacion : ""
    pago ||--o{ recibo : ""
    pago ||--o{ devolucion : ""
    escuela_forma_pago ||--o{ devolucion : ""
    escuela {
        bigint id PK
    }
    alumno {
        bigint id PK
    }
    escuela_forma_pago {
        bigint escuela_id PK
        smallint forma_pago_id PK
        boolean habilitada
    }
    operacion {
        uuid id PK,UK
        bigint escuela_id FK,UK
        smallint forma_pago_id FK
        numeric importe
        date fecha_pago
        timestamptz registrada_en
        bigint registrada_por FK
        varchar descripcion
        boolean sin_conexion
        varchar estado
    }
    pago {
        bigint id PK,UK
        bigint escuela_id FK,UK
        uuid operacion_id FK,UK
        smallint numero_parte UK
        bigint alumno_id FK
        varchar concepto
        numeric importe
        varchar estado
        bigint anulado_por FK
        timestamptz anulado_en
        varchar motivo_anulacion
    }
    imputacion {
        bigint id PK
        bigint escuela_id FK
        bigint pago_id FK
        timestamptz imputada_en
        numeric importe
        varchar estado
        bigint cuota_id FK
        bigint recargo_id FK
        bigint inscripcion_evento_id FK
        bigint pedido_indumentaria_id FK
    }
    recibo {
        bigint id PK
        bigint escuela_id FK,UK
        int numero UK
        bigint pago_id FK
        timestamptz emitido_en
        varchar estado
        bigint anulado_por FK
        timestamptz anulado_en
        varchar motivo_anulacion
    }
    devolucion {
        bigint id PK
        bigint escuela_id FK
        bigint pago_id FK
        smallint forma_pago_id FK
        date fecha_devolucion
        numeric importe
        varchar motivo
        bigint registrada_por FK
        timestamptz registrada_en
        varchar estado
        bigint anulada_por FK
        timestamptz anulada_en
        varchar motivo_anulacion
    }
    cuota {
        bigint id PK
    }
    recargo {
        bigint id PK
    }
    inscripcion_evento {
        bigint id PK
    }
    pedido_indumentaria {
        bigint id PK
    }
```

## 5. Migraciones

El modelo se crea con migraciones SQL aplicadas con Flyway, en [`backend/db/migraciones`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db/migraciones), que se probaron sobre una base vacía de PostgreSQL 16:

| Versión | Contenido |
|---|---|
| V1 | Las 34 tablas de la sección 2, con sus claves primarias, foráneas y únicas. |
| V2 | Las [restricciones](restricciones.md). |
| V3 | Los [índices](indices-vistas-transacciones.md#2-indices). |
| V4 | Las [vistas](indices-vistas-transacciones.md#3-vistas). |
| V5 a V8 | Lo que depende de la operación del sistema, en el [modelo físico](modelo-fisico.md). |
| V9 | El código de la escuela, los enlaces para restablecer la contraseña y el origen de cada preinscripción, que pidió el diseño de la API ([ADR-014](../adr/0014-convenciones-de-la-api.md)). |
| V10 | Las sesiones abiertas y el nombre de los administradores (#49). |
| V11 | El tipo de cada enlace para la contraseña: restablecimiento o invitación (#50). |
| V12 | El modo soporte: el acceso que abrió la sesión, la hora de salida automática y el listado de todos los accesos (#52). |
| V13 | Búsqueda sin distinguir acentos ni mayúsculas (`para_buscar`) e identidad de un tutor de otra escuela (#58, #62). |
| V14 | La fecha en que se anonimizó cada escuela (#57). |
| V15 | La planilla de preinscripciones de cada escuela (#63). |
| V16 | Un alumno puede tener más de una preinscripción aprobada (#64). |
| V17 | El importe con descuento se redondea al peso y un mes se puede volver a abrir con otros recargos (#67). |
| V18 | El importe de todas las cuotas, también las anuladas (vista `v_cuota`), para listarlas (#69). |
| V19 | La clave que evita registrar dos veces un pedido de indumentaria (#79). |
| Pendiente (Sprint 8) | Las tablas de mensajes de la sección 2.7, su seguridad por filas, sus permisos y su anonimización. |

Para desarrollo hay además un juego de datos ficticios (una escuela de demostración con seis alumnos, pagos, recibos, un evento y un pedido) que se carga solo en ese entorno.
