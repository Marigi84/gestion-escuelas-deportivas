# Normalización

Este documento verifica que las tablas del [modelo lógico](modelo-logico.md) estén en **tercera forma normal (3FN)**. Para cada tabla identifica sus claves candidatas y sus dependencias funcionales. Las excepciones son intencionales y se explican al final, con la forma en que se evita que generen inconsistencias.

## 1. Criterios

Una **dependencia funcional** X → Y significa que un valor de X determina un único valor de Y. Por ejemplo, en la tabla alumno, `(escuela_id, dni) → nombre`: en una escuela, el DNI determina el nombre del alumno.

| Forma normal | Condición | Qué evita |
|---|---|---|
| 1FN | Valores atómicos, sin grupos repetidos. | Columnas como "recargo1, recargo2" o listas dentro de un campo. |
| 2FN | 1FN, y ningún atributo que no es clave depende de solo una parte de una clave candidata. | Datos que se repiten en cada fila de una clave compuesta. |
| 3FN | 2FN, y ningún atributo que no es clave depende de otro atributo que no es clave (dependencia transitiva). | Datos que hay que actualizar en muchas filas cuando cambian. |
| FNBC | Todo determinante es una clave candidata. | Es una 3FN más estricta. Se indica dónde se cumple. |

Las claves artificiales (`id`) no ocultan las dependencias: el análisis se hace sobre las **claves candidatas**, que en el modelo lógico son las claves únicas ([sección 1.1](modelo-logico.md#11-claves-primarias)).

## 2. Primera forma normal

Todas las columnas guardan un solo valor:

- Los **escalones de recargo**, que en el DER son atributos multivaluados, se pasaron a las tablas `configuracion_recargo` y `mes_recargo`, con una fila por escalón.
- El **contacto** de la escuela se separó en teléfono, mail y dirección.
- El **nombre** de alumnos y tutores se separó en nombre y apellido.
- Los **vínculos N:M** (escuela–disciplina, usuario–escuela, alumno–tutor, etc.) son tablas propias, no listas de valores.

Hay dos columnas `jsonb`, que guardan un documento y no un valor atómico. Se aceptan porque la base nunca consulta ni modifica sus partes:

| Columna | Por qué no se normaliza |
|---|---|
| `preinscripcion.datos` | Es la copia de lo que llegó del formulario, tal como llegó. Se usa solo para revisarla y se vacía al resolverla (RN-27). Los datos aprobados se guardan normalizados en `alumno`, `tutor` y `datos_salud`. |
| `auditoria.detalle` | Es el registro de los valores anteriores y nuevos de cualquier tabla. Su forma cambia según la tabla auditada y solo se agrega, nunca se modifica (ADR-008). |

## 3. Análisis por tabla

Notación: **CC** clave candidata. Las dependencias que parten de una clave candidata y llegan al resto de las columnas se resumen como "CC → resto".

### Escuelas y usuarios

| Tabla | Claves candidatas | Dependencias funcionales | Forma normal |
|---|---|---|---|
| escuela | id | id → resto | FNBC |
| configuracion | escuela_id | escuela_id → resto | FNBC |
| configuracion_recargo | (escuela_id, escalon) | CC → porcentaje, dia | FNBC |
| disciplina | id; nombre | CC → resto | FNBC |
| escuela_disciplina | (escuela_id, disciplina_id) | Sin atributos propios | FNBC |
| forma_pago | id; nombre | CC → resto | FNBC |
| escuela_forma_pago | (escuela_id, forma_pago_id) | (escuela_id, forma_pago_id) → habilitada | FNBC |
| monto_cuota | id; (escuela_id, fecha_desde) | CC → monto | FNBC |
| usuario | id; mail (cuando no es nulo) | CC → resto | FNBC |
| usuario_escuela | (usuario_id, escuela_id) | CC → estado, fecha_alta | FNBC |
| tutor | id; dni; usuario_id | CC → resto | FNBC |
| acceso_soporte | id | id → resto | FNBC |
| numerador_recibo | escuela_id | escuela_id → ultimo_numero | FNBC |
| auditoria | id | id → resto | FNBC (con la excepción de 1FN de la sección 2) |

En `tutor`, el mail es un dato de contacto y `usuario.mail` es el que usa un administrador para ingresar. Son datos distintos: un tutor ingresa con su DNI (RN-45), aunque tenga mail.

### Alumnos y familias

| Tabla | Claves candidatas | Dependencias funcionales | Forma normal |
|---|---|---|---|
| preinscripcion | id; alumno_id (cuando no es nulo) | CC → resto (`dni_alumno` es una copia del DNI que está en `datos`, para buscar duplicados; se vacían juntos) | FNBC (con la excepción de 1FN de la sección 2) |
| grupo_familiar | id | id → escuela_id | FNBC |
| alumno | id; (escuela_id, dni) | CC → resto | FNBC |
| datos_salud | alumno_id | alumno_id → resto | FNBC |
| permanencia | id; (alumno_id, fecha_alta) | CC → resto; **alumno_id → escuela_id** | 1FN (ver sección 4) |
| alumno_tutor | (alumno_id, tutor_id) | CC → parentesco; **alumno_id → escuela_id** | 1FN (ver sección 4) |

En `alumno`, la categoría depende de la fecha de nacimiento (RN-36). Si se guardara, sería una dependencia transitiva; por eso no se guarda y se calcula.

### Cuotas

| Tabla | Claves candidatas | Dependencias funcionales | Forma normal |
|---|---|---|---|
| mes | id; (escuela_id, anio, mes) | CC → resto | FNBC |
| mes_recargo | (mes_id, escalon) | CC → porcentaje, fecha_aplicacion; **mes_id → escuela_id** | 1FN (ver sección 4) |
| mes_anulacion | id | id → resto; **mes_id → escuela_id** | 2FN (ver sección 4) |
| cuota | id; (alumno_id, mes_id, generada_en) | CC → resto; **alumno_id → escuela_id**; **mes_id → escuela_id** | 1FN (ver sección 4) |
| recargo | id | id → resto; **cuota_id → escuela_id** | 2FN (ver sección 4) |
| ajuste | id | id → resto; **cuota_id → escuela_id** | 2FN (ver sección 4) |

### Eventos e indumentaria

| Tabla | Claves candidatas | Dependencias funcionales | Forma normal |
|---|---|---|---|
| evento | id | id → resto | FNBC |
| inscripcion_evento | id | id → resto; **evento_id → escuela_id**; **alumno_id → escuela_id** | 2FN (ver sección 4) |
| pedido_indumentaria | id | id → resto; **alumno_id → escuela_id** | 2FN (ver sección 4) |

### Pagos y recibos

| Tabla | Claves candidatas | Dependencias funcionales | Forma normal |
|---|---|---|---|
| operacion | id | id → resto | FNBC |
| pago | id; (operacion_id, numero_parte) | CC → resto; **operacion_id → escuela_id**; **alumno_id → escuela_id** | 1FN (ver sección 4) |
| imputacion | id | id → resto; **pago_id → escuela_id** | 2FN (ver sección 4) |
| recibo | id; (escuela_id, numero) | CC → resto; pago_id → escuela_id | 3FN |
| devolucion | id | id → resto; **pago_id → escuela_id** | 2FN (ver sección 4) |

`recibo` está en 3FN pero no en FNBC: `pago_id` determina `escuela_id` sin ser clave. La 3FN lo admite porque `escuela_id` forma parte de una clave candidata (escuela y número). No genera inconsistencias porque la clave foránea `(escuela_id, pago_id)` obliga a que coincida con la escuela del pago.

## 4. Excepción: la columna de escuela

Todas las dependencias marcadas en **negrita** tienen la misma causa: la columna `escuela_id` se repite en tablas que ya conocen su escuela a través de su dueña. Por ejemplo, una cuota conoce su escuela por su alumno (`alumno_id → escuela_id`).

Según la tabla, eso es una dependencia parcial (no cumple 2FN, cuando la dueña forma parte de una clave compuesta, como en `alumno_tutor`) o transitiva (no cumple 3FN, como en `recargo`). Sin esa columna, todas estas tablas estarían en FNBC.

**Por qué se acepta.** Es una redundancia intencional decidida en [ADR-006](../adr/0006-aislamiento-multiescuela.md): la seguridad por filas de PostgreSQL necesita la escuela en cada fila para filtrarla sin joins. Además, las consultas de una escuela usan índices que empiezan por esa columna.

**Por qué no produce anomalías.** La normalización busca evitar que un dato repetido quede distinto en dos lugares. Acá eso no puede pasar:

| Anomalía | Cómo se evita |
|---|---|
| Inserción con una escuela distinta de la de su dueña | La clave foránea incluye la escuela: `(escuela_id, alumno_id)` → `alumno (escuela_id, id)`. La base rechaza la fila si no coincide. |
| Actualización: la escuela de la dueña cambia y las hijas no | La escuela de una fila no cambia nunca: un alumno que pasa a otra escuela es otro alumno (RN-29). En el paso de restricciones se agrega una regla que impide modificar `escuela_id`. |
| Borrado | Nada contable se borra (ADR-008), y las claves foráneas impiden borrar una dueña con hijas. |

## 5. Valores congelados

Algunas columnas parecen copias de otra tabla, pero no son dependencias funcionales: guardan el valor que estaba vigente en un momento, y no tienen que cambiar si después cambia el original.

| Columna | Valor original | Por qué se guarda | Regla |
|---|---|---|---|
| `cuota.monto` | `mes.monto` | Si se anula la apertura y se vuelve a abrir con otro monto, las cuotas anuladas conservan el anterior. | RN-02, RN-61 |
| `cuota.descuento` | `configuracion.descuento_hermanos` | El porcentaje puede cambiar después. | RN-06 |
| `mes.monto` | `monto_cuota.monto` | El administrador lo confirma o corrige al abrir el mes. | RN-02, RN-03 |
| `mes_recargo.*` | `configuracion_recargo.*` | Son los recargos sugeridos, que el administrador confirma al abrir el mes. | RN-09 |
| `recargo.porcentaje` | `mes_recargo.porcentaje` | Explica cómo se calculó el importe, aunque el mes se vuelva a abrir con otros recargos. | RN-08 |
| `inscripcion_evento.precio` | `evento.precio` | El precio del evento puede cambiar después de anotar al alumno. | RN-56 |
| `ajuste.importe_anterior` | Importe de la cuota antes del ajuste | Es el historial de la corrección. | RN-33, ADR-008 |

Como no existe la dependencia `mes_id → cuota.monto` (dos cuotas del mismo mes pueden tener montos distintos), estas columnas no rompen la 3FN.

## 6. Datos que no se guardan

Estos datos se pueden calcular a partir de otros. Guardarlos crearía dependencias transitivas y el riesgo de que queden desactualizados:

| Dato | Cómo se calcula |
|---|---|
| Categoría del alumno | Año de la fecha de nacimiento (RN-36). |
| Alumno activo | Tiene una permanencia sin fecha de baja (RN-35). |
| Alumno deudor | Tiene alguna deuda vencida con saldo (RN-49). |
| Saldo de una deuda | Importe menos las imputaciones vigentes. |
| Saldo a favor de un pago | Importe menos las imputaciones y las devoluciones vigentes (RN-15, RN-63). |
| Participantes de un evento | Cantidad de inscripciones vigentes (RN-64). |

`operacion.importe` no es la suma de sus pagos: es el total que carga el administrador, y sirve para controlar que los pagos sumen lo mismo (RN-16). Si después se anula un pago, la suma de los vigentes deja de coincidir, y el importe original se conserva.

## 7. Conclusión

- **21 tablas** están en FNBC y **1** (`recibo`) en 3FN.
- **12 tablas** no llegan a 3FN solo por repetir `escuela_id`. Es una redundancia intencional (ADR-006), que la base mantiene consistente con claves foráneas compuestas y que se completa con la regla de no modificar la escuela.
- No hay otras desnormalizaciones. Si más adelante se agrega alguna para mejorar el rendimiento, tiene que justificarse con mediciones (EXPLAIN) y documentar cómo se mantiene sincronizada.
