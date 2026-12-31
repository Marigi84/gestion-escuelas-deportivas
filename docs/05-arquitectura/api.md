# API REST

Este documento lista los endpoints REST de la v1.0, agrupados por módulo. Las convenciones (direcciones, zonas, paginación, errores, importes y fechas) están en [ADR-014](../adr/0014-convenciones-de-la-api.md), y la especificación completa se genera con OpenAPI desde el código.

Todas las rutas son relativas a `/api/v1`. Las rutas sin prefijo son de la zona del administrador de escuela, y la escuela sale siempre de la sesión. Las del tutor empiezan con `/portal`, las del superadministrador con `/plataforma` y las del sitio público con `/publico`. En la columna "Quién", "Admin" es el administrador de la escuela activa, "Tutor" es el tutor en el portal, "Superadmin" es el superadministrador y "Público" es quien entra sin sesión.

Reglas que valen para todos los endpoints:

- Los listados se paginan con `?pagina=0&tamano=50` (máximo 100, RNF-02) y se filtran por la consulta.
- Los errores usan Problem Details (RFC 9457) con el código de la regla violada, por ejemplo `RN-18`.
- Los importes van como texto (`"12500.00"`) y las fechas como `AAAA-MM-DD`. Los períodos se escriben `AAAA-MM`.
- Los pedidos que modifican datos llevan el token CSRF en el encabezado `X-CSRF-Token` (ADR-011). Sin él, o con uno viejo, responden 403 con el código `CSRF`. Pedir un dato de otra escuela responde 404 (RNF-05).

## 1. Escuelas y configuración

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/escuela` | Devuelve los datos y la configuración de la escuela activa: nombre, colores, contacto, día de vencimiento sugerido y descuento por hermanos. | Admin | CU-21, RN-05, RN-06 |
| PUT | `/escuela` | Modifica el nombre, los colores y el contacto de la escuela activa. | Admin | CU-21, RN-40 |
| PUT | `/escuela/logo` | Sube o reemplaza el escudo (multipart, campo `archivo`, JPG o PNG de hasta 2 MB). | Admin | CU-21, ADR-013 |
| PUT | `/escuela/cobro` | Define juntas las reglas de cobro sugeridas: día de vencimiento, descuento por hermanos y los escalones de recargo (uno o dos, con porcentaje y fecha de aplicación). | Admin | CU-21, RN-05, RN-06, RN-08, RN-09 |
| GET | `/disciplinas` | Lista el catálogo de disciplinas de la plataforma. | Admin | CU-21, ADR-004 |
| PUT | `/escuela/disciplinas` | Define las disciplinas que ofrece la escuela. | Admin | CU-21, ADR-004 |
| GET | `/formas-pago` | Lista las formas de pago de la escuela, con su estado habilitada o no. | Admin | CU-21, RN-11 |
| PUT | `/formas-pago/{id}` | Habilita o deshabilita una forma de pago. Los pagos anteriores la conservan. | Admin | CU-21, RN-11 |
| GET | `/plataforma/escuelas` | Lista las escuelas de la plataforma, con filtro por estado. | Superadmin | CU-22 |
| POST | `/plataforma/escuelas` | Crea una escuela y su primer administrador. | Superadmin | CU-22, RN-41 |
| GET | `/plataforma/escuelas/{id}` | Devuelve los datos de una escuela. | Superadmin | CU-22 |
| PUT | `/plataforma/escuelas/{id}` | Modifica los datos de una escuela. | Superadmin | CU-22, RN-40 |
| POST | `/plataforma/escuelas/{id}/baja` | Desactiva una escuela e inicia el plazo de 6 meses antes de anonimizar sus datos. | Superadmin | CU-22, RN-42 |
| POST | `/plataforma/escuelas/{id}/exportacion` | Genera un archivo con una planilla por tema (alumnos, tutores, cuotas y pagos) de una escuela dada de baja, dentro del plazo. Hito M3. | Superadmin | RN-42 |
| POST | `/plataforma/escuelas/{id}/reactivacion` | Reactiva una escuela dada de baja, dentro del plazo. | Superadmin | CU-22, RN-42 |
| GET | `/publico/registro` | Indica si el registro de escuelas está abierto. | Público | CU-22, RN-41 |
| POST | `/publico/escuelas` | Registra una escuela nueva y su primer administrador, que recibe un enlace por mail para verificarlo y elegir su contraseña. Responde lo mismo aunque el mail ya tenga cuenta. Con el registro cerrado, responde 403 con el código `REGISTRO_CERRADO`. | Público | CU-22, RN-41 |

## 2. Usuarios y acceso

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| POST | `/sesion` | Inicia sesión: mail y contraseña para administradores y superadministrador, DNI, contraseña y escuela del portal para tutores. También se usa para elegir o cambiar la escuela, mandando su código: crea una sesión nueva. Renueva el token CSRF. | Admin, Tutor, Superadmin | CU-01, CU-29, RN-45, RN-46, ADR-011 |
| GET | `/sesion` | Devuelve los datos de la sesión actual: usuario, rol, escuela activa (con su color y su escudo; nula si falta elegirla), si administra más de una y si debe cambiar la contraseña. | Admin, Tutor, Superadmin | CU-01, ADR-011 |
| GET | `/csrf` | Devuelve el token CSRF del navegador y lo guarda en una cookie. | Todos, también sin sesión | ADR-011 |
| DELETE | `/sesion` | Cierra la sesión. Con pagos pendientes de sincronizar, la aplicación no deja cerrarla hasta enviarlos (ADR-012). | Admin, Tutor, Superadmin | ADR-011, ADR-012 |
| GET | `/sesion/escuelas` | Lista las escuelas donde el administrador tiene permisos, para elegir una al iniciar sesión. | Admin | CU-29, RN-40, ADR-011 |
| PUT | `/sesion/contrasena` | Cambia la contraseña del usuario de la sesión. Es obligatorio en el primer ingreso del tutor. | Admin, Tutor, Superadmin | CU-01, RN-45, RN-47, ADR-011 |
| POST | `/tutores/{id}/restablecimiento-contrasena` | Restablece la contraseña del tutor a su DNI, con cambio obligatorio, y cierra sus sesiones. | Admin | RN-47, ADR-011 |
| POST | `/tutores/{id}/envio-acceso` | Envía por mail los datos de acceso al portal, para el tutor sin WhatsApp. | Admin | CU-05, RN-44 |
| POST | `/publico/restablecimientos-contrasena` | Envía al mail del administrador un enlace para restablecer la contraseña, que vence en 1 hora. Responde lo mismo aunque el mail no exista, con una demora mínima fija. Envía 3 enlaces por hora como máximo a cada cuenta. | Público | RN-47 |
| PUT | `/publico/restablecimientos-contrasena/{token}` | Fija la contraseña nueva con el enlace, que sirve una sola vez, y cierra las sesiones del administrador. Lo usan también las invitaciones de administradores nuevos. | Público | RN-47, ADR-011 |
| GET | `/administradores` | Lista los administradores de la escuela. | Admin | CU-21, RN-37, RN-38 |
| POST | `/administradores` | Da de alta a otro administrador de la escuela y le envía una invitación por mail, que vence en 48 horas. | Admin | CU-21, RN-38 |
| POST | `/administradores/{id}/invitacion` | Reenvía la invitación a un administrador que todavía no fijó su contraseña, 3 veces por hora como máximo. La anterior deja de servir. | Admin | CU-21, RN-38 |
| POST | `/administradores/{id}/baja` | Da de baja a un administrador y cierra sus sesiones. Se rechaza si no queda otro activo que ya haya fijado su contraseña. | Admin | CU-21, RN-38, ADR-011 |
| GET | `/plataforma/escuelas/{id}/administradores` | Lista los administradores de una escuela. | Superadmin | RN-43 |
| POST | `/plataforma/escuelas/{id}/administradores` | Da de alta un administrador en una escuela y le envía una invitación por mail. | Superadmin | RN-43 |
| POST | `/plataforma/escuelas/{id}/soporte` | Entra en modo soporte a una escuela y registra el acceso. La sesión de soporte usa las rutas de la escuela, solo para consultar. | Superadmin | CU-23, RN-43 |
| DELETE | `/plataforma/soporte` | Sale del modo soporte y cierra el registro del acceso. | Superadmin | CU-23, RN-43 |
| GET | `/plataforma/accesos-soporte` | Lista los accesos en modo soporte, con fecha, usuario y escuela. | Superadmin | CU-23, RN-43 |

## 3. Alumnos, tutores y categorías

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/alumnos` | Lista alumnos, con filtros por estado, categoría y texto (nombre, apellido o DNI del alumno o de un tutor). Nunca incluye datos de salud. | Admin | RN-36, RN-52, RNF-10 |
| POST | `/alumnos/busqueda-por-dni` | Dice si ya hay un alumno con ese DNI en la escuela y si está dado de baja, para no cargarlo dos veces. | Admin | CU-06, RN-29 |
| POST | `/alumnos` | Da de alta un alumno directamente, con su primera permanencia, sus tutores y, si se indica, un hermano. Se crea todo o nada. | Admin | CU-06, RN-26, RN-28, RN-29 |
| GET | `/alumnos/{id}` | Devuelve la ficha del alumno: datos, categoría, estado, tutores, hermanos, permanencias, deuda total y saldo a favor, sin datos de salud. | Admin | CU-07, CU-08, RN-35, RN-36, RNF-10 |
| PUT | `/alumnos/{id}` | Modifica los datos del alumno. | Admin | CU-06, RN-29 |
| POST | `/alumnos/{id}/baja` | Da de baja al alumno, con motivo. La deuda queda registrada. | Admin | CU-08, RN-31, RN-32, RN-63 |
| POST | `/alumnos/{id}/reactivacion` | Reactiva al alumno con sus datos y muestra la deuda anterior. | Admin | CU-08, RN-34, RN-35 |
| GET | `/alumnos/{id}/salud` | Devuelve alergias, condiciones médicas y si tiene apto médico cargado. | Admin | RN-26, RNF-10 |
| PUT | `/alumnos/{id}/salud` | Guarda alergias y condiciones médicas. | Admin | CU-06, RN-26, RNF-10 |
| PUT | `/alumnos/{id}/salud/apto-medico` | Sube o reemplaza el apto médico (multipart, hasta 4 MB, PDF, JPG o PNG). | Admin | RN-26, RNF-10, ADR-013 |
| GET | `/alumnos/{id}/salud/apto-medico` | Devuelve un enlace firmado al apto médico, que vence en 5 minutos. | Admin | RN-26, RNF-10, ADR-013 |
| DELETE | `/alumnos/{id}/salud/apto-medico` | Borra el apto médico. | Admin | RN-26, ADR-013 |
| POST | `/alumnos/{id}/tutores` | Vincula un tutor por su DNI, con su parentesco. Los datos se mandan solo si no hay nadie con ese DNI en la plataforma, y entonces se crea con su usuario. | Admin | CU-07, RN-29, RN-45 |
| DELETE | `/alumnos/{id}/tutores/{tutorId}` | Desvincula un tutor del alumno. Se rechaza si es el único. | Admin | CU-07, RN-26 |
| GET | `/tutores` | Lista los tutores de los alumnos de la escuela, con búsqueda por nombre, apellido o DNI del tutor o de un alumno. | Admin | RN-52 |
| POST | `/tutores/busqueda-por-dni` | Dice si ya hay un tutor con ese DNI en la plataforma, con solo su nombre y apellido, para confirmar el vínculo. Es un `POST` para que el DNI no quede en la dirección ni en los registros. | Admin | CU-06, CU-07, RN-29 |
| GET | `/tutores/{id}` | Devuelve los datos del tutor y sus alumnos en la escuela. | Admin | RN-52 |
| PUT | `/tutores/{id}` | Modifica los datos del tutor, menos el DNI. Es una sola persona en la plataforma: el cambio vale en todas sus escuelas. | Admin | CU-07, RN-45 |
| POST | `/alumnos/{id}/hermanos` | Marca a otro alumno como hermano. Si los dos ya tenían grupo familiar, los grupos se unen. | Admin | CU-07, RN-06 |
| DELETE | `/alumnos/{id}/grupo-familiar` | Quita al alumno de su grupo familiar. Si queda uno solo, el grupo se borra. | Admin | CU-07, RN-06 |
| GET | `/categorias` | Lista las categorías (años de nacimiento) con la cantidad de alumnos activos de cada una. | Admin | RN-36, RN-49 |

## 4. Preinscripciones

Los datos personales de una preinscripción se borran al aprobarla y, si se rechaza, a los 30 días. Ese borrado lo hace una tarea programada (CU-25) y no es parte del contrato. Qué se importa y cómo está en [Formulario de preinscripción](formulario-de-preinscripcion.md).

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| POST | `/preinscripciones/importacion` | Importa las respuestas nuevas de la planilla del formulario. Cada una queda como preinscripción pendiente, y una fila ya importada no se vuelve a importar. | Admin | CU-05, RN-25, ADR-002 |
| GET | `/preinscripciones/planilla` | Devuelve la planilla conectada y la dirección con la que hay que compartirla. | Admin | CU-05, RN-25 |
| PUT | `/preinscripciones/planilla` | Conecta la planilla de la escuela, después de comprobar que se puede leer y que tiene las preguntas. | Admin | CU-05, RN-25, RN-26 |
| GET | `/preinscripciones` | Lista preinscripciones, con filtro por estado y la cantidad de pendientes. Sin datos de salud. | Admin | CU-05, RN-27 |
| GET | `/preinscripciones/{id}` | Devuelve los datos de una preinscripción. En modo soporte, sin los de salud. | Admin | CU-05, RN-27 |
| GET | `/preinscripciones/{id}/duplicados` | Busca tutores, alumnos y otras preinscripciones pendientes con el mismo DNI. | Admin | CU-05, RN-29 |
| PUT | `/preinscripciones/{id}` | Corrige los datos de una preinscripción pendiente. | Admin | CU-05, RN-26 |
| POST | `/preinscripciones/{id}/aprobacion` | Aprueba la preinscripción: crea el alumno, o reactiva el existente si se indica, y crea o vincula sus tutores, todo en una transacción. | Admin | CU-05, RN-27, RN-29, ADR-002 |
| POST | `/preinscripciones/{id}/rechazo` | Rechaza la preinscripción. | Admin | CU-05, RN-27 |

## 5. Cuotas

La aplicación de recargos al vencer (CU-24) es una [tarea programada](publicacion.md#tareas-programadas), que no usa la aplicación web. Los recargos que se anulan o se recalculan por un pago con fecha anterior al vencimiento (RN-62) los resuelve el servidor al registrar el pago.

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/montos-cuota` | Lista el historial de montos de la cuota. | Admin | CU-09, RN-01, RN-02 |
| POST | `/montos-cuota` | Registra un nuevo monto con la fecha desde la que rige, que no se puede repetir. | Admin | CU-09, RN-02 |
| GET | `/meses` | Lista los doce meses de un año con su estado (sin abrir, abierto, anulado o sin cobro). Sin filtro, el año en curso. | Admin | CU-10, CU-11, RN-03, RN-04 |
| GET | `/meses/{periodo}` | Devuelve un mes con su monto, vencimiento y recargos. Si todavía no se abrió, devuelve los valores sugeridos y cuántas cuotas se generarían. | Admin | CU-10, RN-03, RN-05 |
| POST | `/meses/{periodo}/apertura` | Abre el mes en curso: genera una cuota por alumno activo, con el descuento por hermanos, e imputa los saldos a favor. Si ya está abierto, o si el monto de la escuela cambió desde que se propuso, responde 409 y no genera nada. | Admin | CU-10, RN-03, RN-05, RN-06, RN-08, RN-09, RN-15 |
| POST | `/meses/{periodo}/apertura/anulacion` | Anula la apertura del mes, con motivo. Se rechaza si alguna cuota tiene pagos registrados después de abrirlo. | Admin | CU-10, RN-61 |
| POST | `/meses/{periodo}/sin-cobro` | Marca el mes como sin cobro, también por adelantado. Se rechaza si está abierto. | Admin | CU-11, RN-04 |
| DELETE | `/meses/{periodo}/sin-cobro` | Quita la marca de sin cobro. | Admin | CU-11, RN-04 |
| GET | `/meses/{periodo}/alumnos-sin-cuota` | Lista los alumnos activos que no tienen cuota de un mes abierto, con el importe sugerido para cada uno. | Admin | CU-10, RN-30 |
| GET | `/cuotas` | Lista cuotas, con filtros por alumno, período y estado (por vencer, vencida, pagada o anulada). | Admin | CU-12, RN-33 |
| POST | `/cuotas` | Agrega la cuota de un mes abierto a un alumno activo que no la tiene, con el importe que se indique, y le imputa sus saldos a favor. | Admin | CU-10, RN-30 |
| GET | `/cuotas/{id}` | Devuelve una cuota con sus recargos, ajustes y pagos imputados. | Admin | CU-12, RN-33 |
| POST | `/cuotas/{id}/ajustes` | Modifica el importe de una cuota, con motivo. Queda el importe anterior y el nuevo. Se manda el importe que se estaba viendo: si otro administrador lo cambió, se rechaza (409). | Admin | CU-12, RN-30, RN-33 |
| POST | `/cuotas/{id}/anulacion` | Anula una cuota, con motivo. | Admin | CU-12, RN-33 |
| POST | `/recargos/{id}/condonacion` | Condona un recargo, con motivo. | Admin | CU-12, RN-10 |
| POST | `/recargos/{id}/anulacion` | Anula un recargo que no correspondía, con motivo. | Admin | CU-12, RN-33 |

## 6. Pagos y recibos

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/alumnos/{id}/deuda` | Devuelve la deuda del alumno separada por concepto (cuotas, eventos e indumentaria) y su saldo a favor. | Admin | CU-15, RN-14, RN-60 |
| POST | `/pagos` | Registra una operación con su uuid generado en el dispositivo, la reparte en un pago por alumno y concepto, imputa y emite un recibo por pago. Reenviar el mismo uuid devuelve la operación existente. Si parece repetida (RN-12) y se cargó con conexión, responde 409 y el administrador la reenvía con `confirmarPosibleDuplicado: true`. Si llega desde la bandeja (`sinConexion: true`), la registra en espera sin 409 (ADR-012). Acepta pagos de alumnos dados de baja con deuda (RN-32). | Admin | CU-15, CU-16, RN-11 a RN-16, RN-19, RN-62, RNF-13, RNF-15, ADR-009, ADR-012 |
| GET | `/pagos` | Lista pagos, con filtros por alumno, concepto, forma de pago, fechas, estado y `conSaldoAFavor`. | Admin | CU-17, RN-60 |
| GET | `/pagos/{id}` | Devuelve un pago con sus imputaciones y su recibo. | Admin | CU-17, RN-18 |
| POST | `/pagos/{id}/anulacion` | Anula un pago, con motivo. Revierte su imputación y anula su recibo. | Admin | CU-17, RN-18, RN-23 |
| GET | `/operaciones` | Lista operaciones, con filtros por estado (por ejemplo, en espera) y fechas. | Admin | CU-16, RN-12 |
| GET | `/operaciones/{id}` | Devuelve una operación con sus pagos. | Admin | CU-16, RN-16 |
| POST | `/operaciones/{id}/confirmacion` | Confirma una operación que quedó en espera por un posible duplicado o por un saldo menor al pago. | Admin | CU-16, RN-12, RN-14 |
| POST | `/operaciones/{id}/anulacion` | Anula una operación completa, con motivo. Descartar una operación en espera también es anularla. | Admin | CU-16, CU-17, RN-18 |
| POST | `/pagos/{id}/devoluciones` | Registra la devolución del saldo a favor de un pago de cuotas, con fecha, importe, forma de pago y motivo. No supera el saldo de ese pago. La pantalla muestra los pagos del alumno que tienen saldo. | Admin | CU-28, RN-50, RN-63 |
| GET | `/devoluciones` | Lista devoluciones, con filtros por alumno y fechas. | Admin | CU-28, RN-63 |
| GET | `/recibos` | Lista recibos, con filtros por número, alumno, fechas y estado. | Admin | CU-17, CU-18, RN-19 |
| GET | `/recibos/{id}` | Devuelve los datos de un recibo. | Admin | CU-18, RN-20 |
| GET | `/recibos/{id}/pdf` | Genera y devuelve el recibo en PDF al pedirlo, con el logo actual de la escuela. | Admin | CU-18, RN-20, RN-24, RNF-11, ADR-013 |
| POST | `/recibos/{id}/anulacion` | Anula un recibo, con motivo, y emite en la misma transacción uno nuevo para el mismo pago, con el número siguiente. Devuelve el recibo nuevo. Para anular el pago se usa `/pagos/{id}/anulacion`. | Admin | CU-17, RN-23 |

El botón "Compartir por WhatsApp" (CU-18) lo resuelve la aplicación: descarga el PDF con `GET /recibos/{id}/pdf` y abre el chat. No hay envío automático (RN-24).

## 7. Eventos e indumentaria

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/eventos` | Lista eventos, con filtro por fechas. | Admin | CU-13, RN-55 |
| POST | `/eventos` | Crea un evento con nombre, fecha, descripción y precio único. | Admin | CU-13, RN-55 |
| GET | `/eventos/{id}` | Devuelve un evento. | Admin | CU-13, RN-55 |
| PUT | `/eventos/{id}` | Modifica un evento. Los alumnos ya anotados conservan su precio. | Admin | CU-13, RN-56 |
| GET | `/eventos/{id}/inscripciones` | Lista los participantes del evento, con lo pagado y el saldo, y filtro por categoría. | Admin | CU-26, RN-64 |
| POST | `/eventos/{id}/inscripciones` | Anota un alumno en el evento y genera su deuda con el precio vigente. | Admin | CU-13, RN-56 |
| POST | `/eventos/{id}/inscripciones/{inscripcionId}/anulacion` | Anula la inscripción de un alumno, con motivo. | Admin | CU-13, RN-33, RN-60 |
| GET | `/pedidos-indumentaria` | Lista pedidos, con filtros por alumno, fechas y categoría, con lo pagado y el saldo. | Admin | CU-27, RN-64 |
| POST | `/pedidos-indumentaria` | Registra un pedido con alumno, fecha, importe y descripción opcional. | Admin | CU-14, RN-58 |
| GET | `/pedidos-indumentaria/{id}` | Devuelve un pedido con sus pagos. | Admin | CU-14, RN-59 |
| POST | `/pedidos-indumentaria/{id}/anulacion` | Anula un pedido, con motivo. | Admin | CU-14, RN-33, RN-60 |

Los pagos de eventos y pedidos se registran con `POST /pagos`.

- **Listados.** Van paginados (`pagina`, `tamano`). `GET /eventos` acepta `desde` y `hasta` y va del evento de fecha más nueva al más viejo, con la cantidad de anotados vigentes. Las inscripciones se filtran por `categoria` y `estado` (`vigente`, `anulada`). Los pedidos, por `texto` (nombre, apellido o DNI del alumno), `desde`, `hasta` y `categoria`.
- **Cambiar un evento.** `PUT /eventos/{id}` lleva todos sus datos y `precioAnterior`, el precio que se mostró: si cambió mientras tanto, responde 409.
- **Envíos repetidos.** Un alumno tiene una sola inscripción vigente por evento: el segundo intento responde 409. Un pedido lleva una `clave` (uuid) que genera la aplicación al abrir el formulario. Si llega otra vez con los mismos datos, responde 200 con el pedido ya registrado; con otros datos, 409.
- **Alumnos dados de baja.** No se los puede anotar (422, RN-56) ni registrarles un pedido (422, RN-58). Lo que ya deben se puede anular.
- **Anular.** Una inscripción o un pedido con pagos imputados no se anula (422, RN-33): primero hay que anular el pago.
- **Fecha del pedido.** Es un día, en hora de Argentina, y no puede ser futuro.

## 8. Dashboard y reportes

Los reportes aceptan `?formato=xlsx` o `?formato=pdf` para exportar. Sin ese parámetro devuelven JSON paginado. Las exportaciones son archivos completos y no tienen el máximo de 100 filas de RNF-02, que vale para los listados en pantalla. La vista de impresión la arma la aplicación. Ningún reporte incluye datos de salud (RN-54).

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/dashboard` | Devuelve los indicadores: alumnos activos y por categoría, deuda total y cuotas adeudadas por concepto, recaudación del mes y aviso de mes sin abrir. | Admin | CU-19, RN-49, RN-50 |
| GET | `/reportes/alumnos-por-categoria` | Lista los alumnos activos por categoría. | Admin | CU-20, RN-51, RN-54 |
| GET | `/reportes/deudores` | Lista los deudores con su deuda por concepto, y de cada uno se pasa al detalle del alumno. | Admin | CU-19, CU-20, RN-49, RN-54 |
| GET | `/reportes/recaudacion` | Devuelve la recaudación de uno o varios períodos (`?desde=AAAA-MM&hasta=AAAA-MM`), por forma de pago y concepto, con lo cobrado, lo devuelto y el neto. | Admin | CU-19, CU-20, RN-50, RN-54 |
| GET | `/reportes/altas-y-bajas` | Lista las altas y bajas de alumnos en un período. | Admin | CU-20, RN-53, RN-54 |

Los participantes de un evento y los pedidos de indumentaria (CU-26, CU-27) se consultan en el módulo 7 y aceptan el mismo parámetro `formato`.

## 9. Portal de familias

El ingreso y el cambio de contraseña del tutor usan los endpoints de sesión del módulo 2. Todo el portal es de solo lectura (RN-48) y siempre usa la escuela del portal por el que entró el tutor. Un alumno que no está vinculado al tutor responde 404.

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/portal/alumnos` | Lista los alumnos vinculados al tutor en la escuela del portal. | Tutor | CU-02, RN-45, RN-48 |
| GET | `/portal/alumnos/{id}` | Devuelve los datos de un alumno vinculado, sin datos de salud. | Tutor | CU-02, RN-48, RNF-10 |
| GET | `/portal/alumnos/{id}/deuda` | Devuelve la deuda del alumno separada en cuotas, eventos e indumentaria, con el detalle de cada concepto y el saldo a favor. | Tutor | CU-02, RN-48, RN-60 |
| GET | `/portal/pagos` | Lista el historial de pagos de los alumnos vinculados, con filtro por alumno. | Tutor | CU-03, RN-48 |
| GET | `/portal/recibos` | Lista los recibos de los alumnos vinculados. | Tutor | CU-04, RN-48 |
| GET | `/portal/recibos/{id}/pdf` | Genera y devuelve el recibo en PDF, si es de un alumno vinculado. | Tutor | CU-04, RN-24, RNF-11 |

## 10. Funcionamiento sin conexión

Este módulo tiene un solo endpoint propio. El envío de los pagos pendientes usa `POST /pagos` (módulo 6), de a uno y en el orden en que se cargaron, y la resolución de los que quedan en espera usa `/operaciones` (módulo 6). Un pago rechazado responde un error 422 con el código de la regla, y la aplicación lo deja en la bandeja con ese motivo.

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/copia-escuela` | Descarga completa la copia de la escuela para uso sin conexión: alumnos activos, tutores, deuda por concepto, formas de pago habilitadas, eventos y pedidos vigentes, y la fecha de generación. Nunca incluye datos de salud. | Admin | CU-16, RN-17, RNF-10, RNF-26, ADR-012 |

## 11. Auditoría

No tiene endpoints en la v1.0. Los demás módulos escriben en la auditoría como parte de cada operación, y el módulo no tiene pantallas propias (ADR-008). La consulta del historial queda en los pendientes.

## 12. Sitio público

El contenido del sitio (categorías y horarios, galería, novedades, actividades especiales) se edita aparte de la gestión y no usa estos endpoints. La zona pública ofrece solo los datos básicos de la escuela. El escudo se sirve por su propia dirección, sin sesión (ADR-013).

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| GET | `/publico/escudos/{escuela}/{archivo}` | Devuelve la imagen del escudo de una escuela. La dirección cambia con cada escudo nuevo, así que el navegador puede guardarla. | Público | ADR-013 |
| GET | `/publico/{escuela}` | Devuelve los datos públicos de la escuela: nombre, logo, colores, contacto y disciplinas. | Público | RFP-01, RFP-04 |

## 13. Mensajes

El administrador elige alumnos y el servidor resuelve los tutores sin repetir (RN-65). Los mails se mandan en segundo plano desde una cola que respeta el cupo diario del proveedor de correo, así que `POST /mensajes` responde enseguida y el estado de cada mail se consulta en el detalle. El enlace de WhatsApp es `https://wa.me/<teléfono>?text=<texto>`.

| Método | Ruta | Qué hace | Quién | Reglas / CU |
|---|---|---|---|---|
| POST | `/mensajes/vista-previa` | Recibe alumnos, categorías o "todos los activos" y devuelve los alumnos resultantes, los tutores sin repetir (con o sin mail) y los alumnos sin tutores. No guarda nada. | Admin | CU-30, RN-65 |
| POST | `/mensajes` | Guarda el mensaje con su asunto, texto, alumnos y tutores, y pone en cola un mail por cada tutor con mail. | Admin | CU-30, RN-65, RN-66, RN-67 |
| GET | `/mensajes` | Lista los mensajes enviados, con filtro por fechas y la cantidad de tutores de cada uno. | Admin | CU-30, RN-67 |
| GET | `/mensajes/{id}` | Devuelve el texto, los alumnos y los tutores con el estado del mail y si se abrió el WhatsApp. | Admin | CU-30, RN-67 |
| POST | `/mensajes/{id}/tutores/{tutorId}/whatsapp` | Marca el WhatsApp del tutor como abierto y devuelve el enlace con el texto escrito. | Admin | CU-30, RN-66 |

## Decisiones de diseño

Decididas el 2026-12-04, al revisar esta lista:

- **Código de la escuela.** Cada escuela tiene un código corto y único, por ejemplo `rojas-fc`, que va en la dirección de su portal y de su sitio público (`escuela.codigo`, V9). `POST /sesion` del tutor lo recibe en el cuerpo.
- **Excepciones de la zona pública.** El autorregistro y el restablecimiento de contraseña no llevan `{escuela}`, porque no dependen de una escuela.
- **Contraseña olvidada del administrador.** Un enlace por mail que vence en 1 hora y sirve una sola vez (`restablecimiento_contrasena`, V9, RN-47). En la base queda solo su hash. Al usarlo se anulan los otros enlaces, se cierran las sesiones y se quita el bloqueo por intentos.
- **Cambio de contraseña.** `PUT /sesion/contrasena` pide la actual, y los intentos fallidos cuentan para el bloqueo de RN-46. La nueva tiene 8 caracteres como mínimo y 72 bytes como máximo, el límite de BCrypt. Con cambio obligatorio pendiente, los demás endpoints responden 403 con el código `RN-47`.
- **Contraseña de un administrador nuevo.** Recibe una invitación por mail con el mismo mecanismo, que vence en 48 horas (RN-38; columna `tipo`, V11). Hasta usarla, su contraseña guardada es un valor al azar que no sirve para ingresar.
- **Registro de una escuela.** Precisado el 2026-12-26 (#56). El formulario no pide contraseña: el enlace del mail, de 48 horas, confirma la dirección y fija la contraseña a la vez, con el mismo mecanismo de las invitaciones. Por eso no hay un endpoint aparte para verificar el mail. El código de la escuela sale del nombre (`club-ejemplo`, `club-ejemplo-2`). Si el mail ya tiene cuenta no se crea nada y se le avisa a esa dirección; la respuesta y la demora son iguales, para no revelar qué mails existen. Se aceptan 20 registros por día como máximo. La variable `REGISTRO_ABIERTO` lo abre o lo cierra ([publicación](publicacion.md)).
- **Modo soporte.** Es de solo lectura (RN-43): con la sesión de soporte, el backend solo acepta pedidos `GET`, salir del modo soporte y cerrar la sesión. A lo demás responde 403 con el código `RN-43`. La salida no lleva el id de la escuela, porque sale de la sesión.
- **Exportación al dar de baja una escuela.** El superadministrador genera un archivo con una planilla por tema, en el hito M3 (RN-42).
- **Importación de preinscripciones.** El administrador la dispara con un botón. Cada preinscripción guarda de qué respuesta de la planilla salió, para no importarla dos veces (`preinscripcion.origen_fila`, V9). Precisado el 2026-12-28 (#63): la respuesta se identifica por su marca temporal y no por el número de fila, que cambia al ordenar o borrar. Las respuestas con problemas no se guardan: se informan con su fila y se reintentan en la importación siguiente.
- **Preinscripción de un alumno que ya existe.** La aprobación reactiva ese alumno y la preinscripción queda aprobada (RN-29, CU-05). Precisado el 2026-12-28 (#64): sus datos se actualizan con los del formulario. El pedido lleva el alumno que se reactiva y los tutores existentes que vio el administrador. Si algo de eso cambió, responde 409 en lugar de vincular a alguien sin confirmarlo.
- **Tutor que ya existe en otra escuela.** El administrador ve solo su nombre y apellido para confirmar el vínculo (RN-29). La consulta de alguien de otra escuela queda en la auditoría.
- **Tutores y hermanos desde la ficha del alumno.** Precisado el 2026-12-27 (#62). Se agregan y se quitan sobre el alumno, y cada pedido devuelve su ficha actualizada. El grupo familiar no tiene dirección propia: se crea al marcar al primer hermano y se borra cuando queda uno solo.
- **Baja y reactivación.** Precisado el 2026-12-27 (#60). Las dos valen desde el día en que se registran. Reactivar a un alumno el mismo día de su baja la deshace, en lugar de abrir otra permanencia, porque los períodos no se superponen; las dos acciones quedan en la auditoría.
- **Consulta de la auditoría.** En la v1.0 no hay pantalla de auditoría, salvo los accesos en modo soporte. Quedó en el [backlog futuro](../01-vision-y-alcance/backlog-futuro.md).
- **Datos públicos de la escuela.** `GET /publico/{escuela}` se mantiene, porque la pantalla de ingreso al portal muestra el nombre, el logo y los colores de la escuela.

## Cobertura de casos de uso

| CU | Caso de uso | Endpoints |
|---|---|---|
| CU-01 | Ingresar al portal y cambiar la contraseña inicial | `POST /sesion`, `GET /sesion`, `PUT /sesion/contrasena`, `DELETE /sesion` |
| CU-02 | Consultar la deuda de sus hijos | `GET /portal/alumnos`, `GET /portal/alumnos/{id}/deuda` |
| CU-03 | Ver el historial de pagos | `GET /portal/pagos` |
| CU-04 | Descargar un recibo | `GET /portal/recibos`, `GET /portal/recibos/{id}/pdf` |
| CU-05 | Revisar y aprobar o rechazar una preinscripción | `POST /preinscripciones/importacion`, `GET /preinscripciones`, `GET /preinscripciones/{id}`, `GET /preinscripciones/{id}/duplicados`, `PUT /preinscripciones/{id}`, `POST /preinscripciones/{id}/aprobacion`, `POST /preinscripciones/{id}/rechazo`, `POST /tutores/{id}/envio-acceso` |
| CU-06 | Dar de alta un alumno directamente | `POST /alumnos/busqueda-por-dni`, `POST /tutores/busqueda-por-dni`, `POST /alumnos`, `PUT /alumnos/{id}`, `PUT /alumnos/{id}/salud`, `PUT /alumnos/{id}/salud/apto-medico` |
| CU-07 | Vincular tutores y hermanos | `GET /alumnos/{id}`, `POST /tutores/busqueda-por-dni`, `POST /alumnos/{id}/tutores`, `DELETE /alumnos/{id}/tutores/{tutorId}`, `GET /tutores`, `GET /tutores/{id}`, `PUT /tutores/{id}`, `POST /alumnos/{id}/hermanos`, `DELETE /alumnos/{id}/grupo-familiar` |
| CU-08 | Dar de baja o reactivar a un alumno | `GET /alumnos/{id}`, `POST /alumnos/{id}/baja`, `POST /alumnos/{id}/reactivacion` |
| CU-09 | Actualizar el monto de la cuota | `GET /montos-cuota`, `POST /montos-cuota` |
| CU-10 | Abrir el mes y anular la apertura | `GET /meses`, `GET /meses/{periodo}`, `POST /meses/{periodo}/apertura`, `POST /meses/{periodo}/apertura/anulacion`, `GET /meses/{periodo}/alumnos-sin-cuota`, `POST /cuotas` |
| CU-11 | Marcar un mes como sin cobro | `POST /meses/{periodo}/sin-cobro`, `DELETE /meses/{periodo}/sin-cobro` |
| CU-12 | Ajustar, condonar o anular una deuda | `GET /cuotas`, `GET /cuotas/{id}`, `POST /cuotas/{id}/ajustes`, `POST /cuotas/{id}/anulacion`, `POST /recargos/{id}/condonacion`, `POST /recargos/{id}/anulacion` |
| CU-13 | Crear un evento y anotar alumnos | `POST /eventos`, `GET /eventos`, `GET /eventos/{id}`, `PUT /eventos/{id}`, `POST /eventos/{id}/inscripciones`, `POST /eventos/{id}/inscripciones/{inscripcionId}/anulacion` |
| CU-14 | Registrar un pedido de indumentaria | `POST /pedidos-indumentaria`, `GET /pedidos-indumentaria/{id}`, `POST /pedidos-indumentaria/{id}/anulacion` |
| CU-15 | Registrar un pago | `GET /alumnos/{id}/deuda`, `POST /pagos` |
| CU-16 | Registrar un pago sin conexión y sincronizarlo | `GET /copia-escuela`, `POST /pagos`, `GET /operaciones`, `GET /operaciones/{id}`, `POST /operaciones/{id}/confirmacion`, `POST /operaciones/{id}/anulacion` |
| CU-17 | Anular un pago o un recibo | `POST /pagos/{id}/anulacion`, `POST /operaciones/{id}/anulacion`, `POST /recibos/{id}/anulacion` |
| CU-18 | Compartir un recibo por WhatsApp | `GET /recibos/{id}/pdf` (el chat lo abre la aplicación) |
| CU-19 | Ver el dashboard | `GET /dashboard`, `GET /reportes/deudores`, `GET /reportes/recaudacion` |
| CU-20 | Sacar listados y reportes | `GET /reportes/alumnos-por-categoria`, `GET /reportes/deudores`, `GET /reportes/recaudacion`, `GET /reportes/altas-y-bajas`, `GET /categorias` |
| CU-21 | Gestionar otros administradores y la configuración de la escuela | `GET /administradores`, `POST /administradores`, `POST /administradores/{id}/invitacion`, `POST /administradores/{id}/baja`, `GET /escuela`, `PUT /escuela`, `PUT /escuela/logo`, `PUT /escuela/cobro`, `GET /disciplinas`, `PUT /escuela/disciplinas`, `GET /formas-pago`, `PUT /formas-pago/{id}` |
| CU-22 | Registrar o crear una escuela | `GET /publico/registro`, `POST /publico/escuelas`, `POST /plataforma/escuelas/{id}/exportacion`, `GET /plataforma/escuelas`, `POST /plataforma/escuelas`, `GET /plataforma/escuelas/{id}`, `PUT /plataforma/escuelas/{id}`, `POST /plataforma/escuelas/{id}/baja`, `POST /plataforma/escuelas/{id}/reactivacion` |
| CU-23 | Entrar a una escuela en modo soporte | `POST /plataforma/escuelas/{id}/soporte`, `DELETE /plataforma/soporte`, `GET /plataforma/accesos-soporte` |
| CU-24 | Aplicar recargos al vencer una cuota | Tarea programada: `POST /tareas/recargos` |
| CU-25 | Borrar preinscripciones rechazadas y anonimizar escuelas | Sin endpoint: tarea programada |
| CU-26 | Ver los participantes de un evento | `GET /eventos/{id}/inscripciones` |
| CU-27 | Ver los pedidos de indumentaria | `GET /pedidos-indumentaria` |
| CU-28 | Registrar la devolución de un saldo a favor | `POST /pagos/{id}/devoluciones`, `GET /devoluciones` |
| CU-29 | Iniciar sesión y elegir la escuela | `POST /sesion`, `GET /sesion/escuelas`, `GET /sesion`, `POST /publico/restablecimientos-contrasena`, `PUT /publico/restablecimientos-contrasena/{token}` |
| CU-30 | Enviar un mensaje a los tutores de varios alumnos | `POST /mensajes/vista-previa`, `POST /mensajes`, `GET /mensajes`, `GET /mensajes/{id}`, `POST /mensajes/{id}/tutores/{tutorId}/whatsapp` |
