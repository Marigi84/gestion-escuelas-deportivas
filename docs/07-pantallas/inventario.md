# Inventario de pantallas

Este documento lista las pantallas de la v1.0 por zona, con lo que permite hacer cada una, los casos de uso que cubre y los endpoints que usa. Sirve como base para el diseño de la interfaz: los identificadores P-xx se usan en el mapa de navegación y en los wireframes. Cada pantalla contempla los tres estados básicos: carga (mientras llegan los datos), vacío (cuando no hay nada para mostrar, con una indicación de qué hacer) y error (con el mensaje y el código de la regla, ver [Elementos comunes](#elementos-comunes)). Las acciones como anular, confirmar o dar de baja no son pantallas aparte: son diálogos o paneles dentro de la pantalla que se indica.

El sitio público de cada escuela es estático y se edita aparte de la gestión ([sitio público](../06-sitio-publico/rojas-fc.md)), así que no entra en este inventario. La única pantalla que se toma de esa zona es el ingreso al portal (P-35).

Los endpoints son relativos a `/api/v1` y están descritos en la [API](../05-arquitectura/api.md). La columna "Sin conexión" es "Sí" solo para lo que funciona sin internet según [ADR-012](../adr/0012-sincronizacion-sin-conexion.md): registrar pagos, la bandeja de pagos pendientes y la búsqueda de alumnos dentro de la copia local. El resto necesita conexión. La estrella (⭐) marca las pantallas de los casos de uso principales (CU-02, CU-05, CU-10, CU-15 y CU-16) y la de ingreso.

## Administrador de la escuela

Es la zona de gestión diaria. Todas las pantallas trabajan con la escuela activa de la sesión.

| ID | Pantalla | Qué permite hacer | Casos de uso | Endpoints principales | Sin conexión |
|---|---|---|---|---|---|
| P-01 | Elegir escuela | Elegir con qué escuela trabajar cuando el administrador tiene permisos en varias, y cambiar de escuela con la sesión abierta (se crea una sesión nueva). Con una sola escuela se omite y se entra directo al inicio. | CU-29 | `GET /sesion/escuelas`, `POST /sesion`, `GET /sesion` | No |
| P-02 | Inicio (dashboard) | Ver alumnos activos y por categoría, deuda total por concepto, recaudación del mes y el aviso de mes sin abrir, con acceso directo a abrirlo (P-09). Desde los deudores se pasa a la ficha del alumno (P-06). | CU-19 | `GET /dashboard`, `GET /reportes/deudores`, `GET /reportes/recaudacion` | No |
| P-03 | ⭐ Preinscripciones | Conectar la planilla del formulario, importar las respuestas nuevas, filtrar por estado y revisar cada una en un panel de detalle: ver duplicados, corregir datos, aprobar (crear el alumno o reactivar el existente, con sus tutores) o rechazar. Con el portal (Sprint 8) se suma compartir el acceso por WhatsApp o por mail después de aprobar. | CU-05 | `GET /preinscripciones/planilla`, `PUT /preinscripciones/planilla`, `POST /preinscripciones/importacion`, `GET /preinscripciones`, `GET /preinscripciones/{id}`, `GET /preinscripciones/{id}/duplicados`, `PUT /preinscripciones/{id}`, `POST /preinscripciones/{id}/aprobacion`, `POST /preinscripciones/{id}/rechazo`, `POST /tutores/{id}/envio-acceso` | No |
| P-04 | Alumnos | Listar y buscar alumnos por nombre, apellido, DNI, estado, categoría o tutor, con la cantidad de activos de cada categoría. Desde acá se va al alta (P-05) o a la ficha (P-06). Nunca muestra datos de salud. | CU-06, CU-08, CU-20 | `GET /alumnos`, `GET /categorias` | No |
| P-05 | Alta de alumno | Cargar un alumno directamente en pasos: datos personales, tutores (buscar uno existente o crear uno nuevo, con diálogo de confirmación si el DNI ya existe en la plataforma), grupo familiar de hermanos y datos de salud con apto médico. | CU-06, CU-07 | `POST /alumnos/busqueda-por-dni`, `POST /tutores/busqueda-por-dni`, `GET /alumnos`, `POST /alumnos`, `PUT /alumnos/{id}/salud`, `PUT /alumnos/{id}/salud/apto-medico` | No |
| P-06 | Ficha del alumno | Una sola pantalla con pestañas. **Datos:** ver y modificar los datos, y dar de baja (con motivo) o reactivar. **Familia:** vincular y desvincular tutores, y agregar o quitar hermanos del grupo familiar. **Salud:** alergias, condiciones médicas y apto médico (subir un PDF o una foto, que se achica sola; ver con un enlace que vence en 5 minutos; borrar). **Deuda:** deuda por concepto y saldo a favor, con acceso a cobrar (P-14) y a ajustar (P-10). **Pagos:** pagos y recibos del alumno, con acceso a anular (P-16, P-17). **Permanencias:** períodos en que estuvo activo. | CU-06, CU-07, CU-08, CU-15, CU-17 | `GET /alumnos/{id}`, `PUT /alumnos/{id}`, `POST /alumnos/{id}/baja`, `POST /alumnos/{id}/reactivacion`, `POST /tutores/busqueda-por-dni`, `POST /alumnos/{id}/tutores`, `DELETE /alumnos/{id}/tutores/{tutorId}`, `POST /alumnos/{id}/hermanos`, `DELETE /alumnos/{id}/grupo-familiar`, `GET /alumnos/{id}/salud`, `PUT /alumnos/{id}/salud`, `PUT /alumnos/{id}/salud/apto-medico`, `GET /alumnos/{id}/salud/apto-medico`, `DELETE /alumnos/{id}/salud/apto-medico`, `GET /alumnos/{id}/deuda`, `GET /pagos` | No |
| P-07 | Tutores | Buscar tutores por DNI, nombre, apellido o alumno, ver sus alumnos en la escuela y corregir sus datos. Se agregan desde la ficha del alumno (P-06). Con el portal (Sprint 8) se suman restablecer su contraseña al DNI, con confirmación, y reenviar el acceso por mail. | CU-05, CU-07 | `GET /tutores`, `GET /tutores/{id}`, `PUT /tutores/{id}`, `POST /tutores/{id}/restablecimiento-contrasena`, `POST /tutores/{id}/envio-acceso` | No |
| P-08 | Meses y monto de la cuota | Ver el historial de montos y registrar uno nuevo con la fecha desde la que rige, y ver los meses del año con su estado (abierto, anulado, sin cobro o sin abrir), con acceso al detalle de cada uno (P-09). | CU-09, CU-10, CU-11 | `GET /montos-cuota`, `POST /montos-cuota`, `GET /meses` | No |
| P-09 | ⭐ Mes (apertura) | Revisar los valores sugeridos del mes (monto, vencimiento, recargos, descuento por hermanos), abrirlo y ver el resultado, anular la apertura con motivo si ninguna cuota tiene pagos, marcar el mes como sin cobro o quitarle la marca, y agregar la cuota a los alumnos activos que no la tienen. | CU-10, CU-11 | `GET /meses/{periodo}`, `POST /meses/{periodo}/apertura`, `POST /meses/{periodo}/apertura/anulacion`, `POST /meses/{periodo}/sin-cobro`, `DELETE /meses/{periodo}/sin-cobro`, `GET /meses/{periodo}/alumnos-sin-cuota`, `POST /cuotas` | No |
| P-10 | Cuotas | Listar cuotas por alumno, período y estado (al entrar, las del mes en curso), avisar si faltan cuotas, ver el detalle de una (recargos, ajustes y pagos imputados) y, en diálogos con motivo, ajustar el importe, anular la cuota, condonar un recargo o anular un recargo. | CU-12 | `GET /cuotas`, `GET /meses/{periodo}/alumnos-sin-cuota`, `GET /cuotas/{id}`, `POST /cuotas/{id}/ajustes`, `POST /cuotas/{id}/anulacion`, `POST /recargos/{id}/condonacion`, `POST /recargos/{id}/anulacion` | No |
| P-11 | Eventos | Listar eventos por fechas y crear uno (nombre, fecha, descripción y precio único). | CU-13 | `GET /eventos`, `POST /eventos` | No |
| P-12 | Evento (participantes) | Ver el evento y modificarlo (los alumnos ya anotados conservan su precio). Ver los participantes con lo pagado y el saldo, filtrar por categoría y estado, anotar alumnos activos buscándolos y anular una inscripción con motivo. Exportar y pasar a cobrar (P-14) llegan con sus sprints. | CU-13, CU-26 | `GET /eventos/{id}`, `PUT /eventos/{id}`, `GET /eventos/{id}/inscripciones`, `POST /eventos/{id}/inscripciones`, `POST /eventos/{id}/inscripciones/{inscripcionId}/anulacion`, `GET /alumnos`, `GET /categorias` | No |
| P-13 | Pedidos de indumentaria | Listar pedidos por alumno, fechas y categoría, con lo pagado y el saldo. Registrar un pedido en un diálogo, ver su detalle con los pagos y anularlo con motivo. Exportar y pasar a cobrar (P-14) llegan con sus sprints. | CU-14, CU-27 | `GET /pedidos-indumentaria`, `POST /pedidos-indumentaria`, `GET /pedidos-indumentaria/{id}`, `POST /pedidos-indumentaria/{id}/anulacion`, `GET /alumnos`, `GET /categorias` | No |
| P-14 | ⭐ Registrar pago | Buscar al alumno (o a su familia), ver la deuda por concepto, repartir el importe entre alumnos y conceptos, elegir la forma de pago y confirmar. Si el pago parece repetido, un diálogo pide confirmar el posible duplicado. Sin conexión usa la copia local, guarda el pago en la bandeja (P-15) y muestra la fecha de la última actualización. | CU-15, CU-16 | `GET /alumnos`, `GET /alumnos/{id}/deuda`, `POST /pagos`, `GET /copia-escuela` | Sí |
| P-15 | ⭐ Pagos pendientes de envío | Ver la bandeja de pagos cargados sin conexión con su estado (pendiente, confirmado, en espera o rechazado), enviarlos de a uno en el orden de carga, ver el motivo de un rechazo, corregirlo y reenviar, o descartar un pago con confirmación. Impide cerrar sesión mientras queden pendientes o rechazados. | CU-16 | `POST /pagos`, `GET /operaciones`, `GET /copia-escuela` | Sí |
| P-16 | Pagos y operaciones | Dos pestañas. **Pagos:** listar por alumno, concepto, forma de pago, fechas y estado, ver el detalle con su recibo y anular un pago con motivo. **Operaciones:** ver las operaciones en espera, confirmarlas o anularlas (descartarlas) con motivo. | CU-16, CU-17 | `GET /pagos`, `GET /pagos/{id}`, `POST /pagos/{id}/anulacion`, `GET /operaciones`, `GET /operaciones/{id}`, `POST /operaciones/{id}/confirmacion`, `POST /operaciones/{id}/anulacion` | No |
| P-17 | Recibos | Buscar recibos por número, alumno, fechas y estado, ver su detalle, descargar el PDF, compartirlo por WhatsApp (descarga el PDF y abre el chat) y anular un recibo con motivo, que emite uno nuevo con el número siguiente. | CU-17, CU-18 | `GET /recibos`, `GET /recibos/{id}`, `GET /recibos/{id}/pdf`, `POST /recibos/{id}/anulacion` | No |
| P-18 | Devoluciones | Ver las devoluciones por alumno y fechas, y registrar una nueva eligiendo, entre los pagos del alumno con saldo a favor, el pago a devolver, con fecha, importe, forma de pago y motivo. | CU-28 | `GET /devoluciones`, `POST /pagos/{id}/devoluciones`, `GET /pagos` | No |
| P-19 | Reportes | Cuatro pestañas: alumnos por categoría, deudores (con paso a la ficha del alumno), recaudación por períodos, forma de pago y concepto (cobrado, devuelto y neto) y altas y bajas. Cada una se exporta a Excel o PDF y tiene vista de impresión. | CU-19, CU-20 | `GET /reportes/alumnos-por-categoria`, `GET /reportes/deudores`, `GET /reportes/recaudacion`, `GET /reportes/altas-y-bajas`, `GET /categorias` | No |
| P-20 | Configuración de la escuela | Pestañas para los datos y colores de la escuela, el logo, el día de vencimiento sugerido, el descuento por hermanos, los escalones de recargo, las disciplinas que ofrece y la habilitación de las formas de pago. | CU-21 | `GET /escuela`, `PUT /escuela`, `PUT /escuela/logo`, `PUT /escuela/cobro`, `GET /disciplinas`, `PUT /escuela/disciplinas`, `GET /formas-pago`, `PUT /formas-pago/{id}` | No |
| P-21 | Administradores | Listar los administradores de la escuela, dar de alta a otro (le llega una invitación por mail), reenviar la invitación y dar de baja a uno con confirmación. Se rechaza dar de baja al último activo que ya haya ingresado. | CU-21 | `GET /administradores`, `POST /administradores`, `POST /administradores/{id}/invitacion`, `POST /administradores/{id}/baja` | No |
| P-22 | Cambiar contraseña | Cambiar la contraseña propia, o fijar una nueva cuando el sistema lo exige. Es la misma pantalla para el administrador y el superadministrador. | RN-47 (sin CU propio) | `PUT /sesion/contrasena`, `GET /sesion` | No |
| P-36 | Nuevo mensaje | Escribir el asunto y el texto, y elegir alumnos: buscarlos por nombre, agregar una categoría completa o marcar todos los activos, y quitar los que no van. Un resumen muestra cuántos tutores lo reciben, cuántos por mail y cuántos solo por WhatsApp, y avisa de los alumnos sin tutores. Enviar pide confirmación y lleva al detalle (P-37). | CU-30 | `GET /alumnos`, `GET /categorias`, `POST /mensajes/vista-previa`, `POST /mensajes` | No |
| P-37 | Mensajes enviados | Listar los mensajes por fecha y abrir uno: texto, alumnos elegidos y tutores con el estado del mail (enviado, pendiente o fallido). Cada tutor tiene su botón de WhatsApp, que abre el chat con el texto escrito y lo marca "abierto"; primero aparecen los que no tienen mail. | CU-30 | `GET /mensajes`, `GET /mensajes/{id}`, `POST /mensajes/{id}/tutores/{tutorId}/whatsapp` | No |

## Portal de familias

Es de solo consulta (RN-48) y siempre trabaja con la escuela del portal por el que entró el tutor. No funciona sin conexión.

| ID | Pantalla | Qué permite hacer | Casos de uso | Endpoints principales | Sin conexión |
|---|---|---|---|---|---|
| P-23 | ⭐ Mis alumnos y deuda | Ver los alumnos vinculados y, al elegir uno, sus datos y su deuda separada en cuotas, eventos e indumentaria, con el detalle de cada concepto y el saldo a favor. | CU-02 | `GET /portal/alumnos`, `GET /portal/alumnos/{id}`, `GET /portal/alumnos/{id}/deuda` | No |
| P-24 | Historial de pagos | Ver los pagos de los alumnos vinculados, con filtro por alumno. | CU-03 | `GET /portal/pagos` | No |
| P-25 | Mis recibos | Ver los recibos y descargar el PDF de cada uno. | CU-04 | `GET /portal/recibos`, `GET /portal/recibos/{id}/pdf` | No |
| P-26 | Cambio de contraseña | Cambiar la contraseña. Es obligatorio en el primer ingreso, y hasta hacerlo el tutor no accede al resto del portal. | CU-01 | `PUT /sesion/contrasena`, `GET /sesion` | No |

## Superadministrador

Entra con mail y contraseña por la misma pantalla de ingreso que el administrador (P-30) y usa P-22 para cambiar su contraseña. Para consultar los datos de una escuela entra en **modo soporte**, que es de solo lectura: reutiliza las pantallas de la zona del administrador (P-02 a P-21) con el aviso visible descrito en [Elementos comunes](#elementos-comunes), sin los botones que modifican datos.

| ID | Pantalla | Qué permite hacer | Casos de uso | Endpoints principales | Sin conexión |
|---|---|---|---|---|---|
| P-27 | Escuelas | Listar las escuelas con filtro por estado y crear una nueva, con su primer administrador, en un diálogo. | CU-22 | `GET /plataforma/escuelas`, `POST /plataforma/escuelas` | No |
| P-28 | Detalle de la escuela | Ver y modificar los datos de una escuela, ver y dar de alta a sus administradores, darla de baja (se inicia el plazo de 6 meses antes de anonimizar), reactivarla dentro del plazo, generar la exportación de sus datos (hito M3) y entrar en modo soporte. | CU-22, CU-23 | `GET /plataforma/escuelas/{id}`, `PUT /plataforma/escuelas/{id}`, `GET /plataforma/escuelas/{id}/administradores`, `POST /plataforma/escuelas/{id}/administradores`, `POST /plataforma/escuelas/{id}/baja`, `POST /plataforma/escuelas/{id}/reactivacion`, `POST /plataforma/escuelas/{id}/exportacion`, `POST /plataforma/escuelas/{id}/soporte` | No |
| P-29 | Accesos en modo soporte | Ver el registro de accesos en modo soporte, con usuario, escuela y hora de entrada y de salida. | CU-23 | `GET /plataforma/accesos-soporte` | No |

## Pantallas sin sesión

Son las únicas que se abren sin haber iniciado sesión. Ninguna funciona sin conexión: sin conexión no hay inicio de sesión nuevo (ADR-011).

| ID | Pantalla | Qué permite hacer | Casos de uso | Endpoints principales | Sin conexión |
|---|---|---|---|---|---|
| P-30 | ⭐ Ingreso de administradores | Ingresar con mail y contraseña (también para el superadministrador). Avisa del bloqueo tras 5 intentos fallidos durante 15 minutos sin revelar si el mail existe, y enlaza a "Olvidé mi contraseña" (P-31). Al ingresar sigue con P-01 si administra varias escuelas, o con P-02. | CU-29 | `POST /sesion`, `GET /sesion/escuelas` | No |
| P-31 | Contraseña olvidada | Pedir un enlace para restablecer la contraseña de administrador. La respuesta es la misma exista o no el mail. | CU-29 | `POST /publico/restablecimientos-contrasena` | No |
| P-32 | Nueva contraseña con enlace | Fijar una contraseña nueva con el enlace recibido por mail, que vence en 1 hora y sirve una sola vez. Al usarlo se cierran las sesiones abiertas del administrador. | CU-29 | `PUT /publico/restablecimientos-contrasena/{token}` | No |
| P-33 | Registro de escuela | Registrar una escuela nueva y su primer administrador. Después avisa que le llega un mail con el enlace para confirmar la dirección y elegir su contraseña (P-32). Con el registro cerrado, muestra a dónde escribir. | CU-22 | `GET /publico/registro`, `POST /publico/escuelas` | No |
| P-35 | Ingreso al portal | Ingresar con DNI y contraseña en el portal de una escuela, que se identifica por su código en la dirección y muestra su nombre, logo y colores. Si es el primer ingreso, lleva a P-26. | CU-01 | `POST /sesion`, `GET /publico/{escuela}` | No |

P-34 (verificación de mail) se quitó el 2026-12-26: el enlace de P-32 confirma el mail y fija la contraseña en un solo paso (#56). Su número no se reutiliza.

El tutor que olvida su contraseña no tiene una pantalla propia: la restablece el administrador desde P-07 (RN-47).

## Elementos comunes

Estos elementos aparecen en todas las pantallas de las zonas con sesión y no se repiten en la tabla.

- **Barra superior.** Muestra la escuela activa (con acceso a cambiarla, P-01, si el administrador tiene varias), el usuario y el cierre de sesión. Incluye el indicador de conexión, con la fecha y hora de la última actualización de la copia local (RNF-26), y el contador de pagos pendientes de sincronizar, que lleva a P-15. Cerrar sesión con pagos pendientes o rechazados no se permite hasta enviarlos o descartarlos (ADR-012). En el portal solo hay escuela, usuario y cierre de sesión.
- **Menú.** El del administrador agrupa Inicio, Alumnos (alumnos, tutores, preinscripciones), Cuotas (meses y monto, cuotas), Eventos e indumentaria, Cobros (registrar pago, pagos pendientes, pagos y operaciones, recibos, devoluciones), Mensajes (nuevo mensaje, mensajes enviados), Reportes y Configuración (escuela, administradores). El del portal tiene Mis alumnos, Pagos y Recibos. El del superadministrador tiene Escuelas y Accesos en modo soporte. Sin conexión solo quedan activas las opciones que funcionan sin internet (P-14 y P-15). Queda como pendiente definir con qué pantalla abre la aplicación en ese caso (ver Dudas).
- **Aviso de modo soporte.** Una franja fija y bien visible, en todas las pantallas de la sesión de soporte, con el nombre de la escuela, el aviso de que es solo para consultar y el botón para salir. Las pantallas para cobrar no aparecen en el menú, y no se guarda la copia para usar sin conexión. Las acciones que modifican datos se ocultan o se muestran deshabilitadas, y el servidor rechaza igual los pedidos que modifican (RN-43).
- **Diálogos de confirmación con motivo.** Anular un pago, un recibo, una operación, una cuota, un recargo, un pedido o una inscripción, ajustar o condonar, dar de baja a un alumno o devolver un saldo piden el motivo, muestran qué se va a afectar y exigen confirmar. Descartar un pago pendiente de la bandeja pide confirmación sin motivo, porque es plata que la familia ya entregó.
- **Mensajes de error.** Se muestran en un aviso junto a la acción que falló, con el mensaje del servidor y, cuando lo hay, el código de la regla violada, por ejemplo "El pago ya está anulado (RN-18)". Los códigos HTTP se traducen así: 400 datos inválidos (se marcan los campos), 401 sesión vencida (se vuelve al ingreso), 403 sin permiso, 404 no existe, 409 conflicto con el estado actual (por ejemplo, posible pago duplicado) y 422 regla de negocio. Un pago rechazado al sincronizar queda en la bandeja con ese motivo (ADR-012, ADR-014).
- **Paginación.** Todos los listados se paginan con 50 filas por página por defecto y un máximo de 100 (RNF-02), con los filtros en la consulta y el total de resultados. Las exportaciones a Excel y PDF son archivos completos, sin ese máximo.
- **Estados de carga, vacío y error.** Cada listado y cada panel muestra un indicador mientras carga, un texto con la acción sugerida cuando no hay datos y un botón para reintentar si falló la carga.

## Cobertura de casos de uso

| CU | Caso de uso | Pantallas |
|---|---|---|
| CU-01 | Ingresar al portal y cambiar la contraseña inicial | P-35, P-26 |
| CU-02 | Consultar la deuda de sus hijos por concepto | P-23 |
| CU-03 | Ver el historial de pagos | P-24 |
| CU-04 | Descargar un recibo | P-25 |
| CU-05 | Revisar y aprobar o rechazar una preinscripción | P-03, P-07 |
| CU-06 | Dar de alta un alumno directamente | P-05, P-06 |
| CU-07 | Vincular tutores y hermanos | P-05, P-06, P-07 |
| CU-08 | Dar de baja o reactivar a un alumno | P-04, P-06 |
| CU-09 | Actualizar el monto de la cuota | P-08 |
| CU-10 | Abrir el mes y anular la apertura | P-08, P-09 |
| CU-11 | Marcar un mes como sin cobro | P-08, P-09 |
| CU-12 | Ajustar, condonar o anular una deuda | P-10 |
| CU-13 | Crear un evento y anotar alumnos | P-11, P-12 |
| CU-14 | Registrar un pedido de indumentaria | P-13 |
| CU-15 | Registrar un pago | P-14, P-06 |
| CU-16 | Registrar un pago sin conexión y sincronizarlo | P-14, P-15, P-16 |
| CU-17 | Anular un pago o un recibo | P-16, P-17, P-06 |
| CU-18 | Compartir un recibo por WhatsApp | P-17 |
| CU-19 | Ver el dashboard | P-02, P-19 |
| CU-20 | Sacar listados y reportes | P-19, P-04 |
| CU-21 | Gestionar otros administradores y la configuración de la escuela | P-20, P-21 |
| CU-22 | Registrar o crear una escuela | P-33, P-32, P-27, P-28 |
| CU-23 | Entrar a una escuela en modo soporte | P-28, P-29, y el aviso de modo soporte |
| CU-24 | Aplicar recargos al vencer una cuota | Sin pantalla: es una tarea programada. Sus efectos se ven en P-10 y P-06. |
| CU-25 | Borrar preinscripciones rechazadas y anonimizar escuelas | Sin pantalla: es una tarea programada. Sus efectos se ven en P-03 y P-28. |
| CU-26 | Ver los participantes de un evento | P-12 |
| CU-27 | Ver los pedidos de indumentaria | P-13 |
| CU-28 | Registrar la devolución de un saldo a favor | P-18 |
| CU-29 | Iniciar sesión y elegir la escuela | P-30, P-31, P-32, P-01 |
| CU-30 | Enviar un mensaje a los tutores de varios alumnos | P-36, P-37 |

## Decisiones y pendientes

Resueltas al revisar el inventario, siguiendo reglas que ya estaban decididas:

- **Apertura sin conexión.** Sin conexión, la aplicación abre en Registrar pago (P-14), con acceso a la bandeja (P-15). La búsqueda de alumnos se hace sobre la copia guardada en el dispositivo, sin pedir nada al servidor.
- **Ingreso del superadministrador.** Usa la misma pantalla de ingreso (P-30) y el mismo caso de uso (CU-29).
- **Datos de salud en modo soporte.** La pestaña Salud de la ficha del alumno no se muestra en la sesión de soporte, porque los datos de salud solo los ven los administradores de la escuela (RNF-10).
- **Verificación de mail.** El enlace que llega al registrar una escuela abre P-32: elegir la contraseña confirma el mail (#56).
- **Grupo familiar.** Los datos del alumno traen el identificador de su grupo familiar.
- **Pagos con saldo a devolver.** `GET /pagos` acepta el filtro `?conSaldoAFavor=true`, que usa P-18.
- **Cambio de escuela con pagos pendientes.** Igual que al cerrar sesión, no se puede cambiar de escuela mientras haya pagos pendientes o rechazados en la bandeja (ADR-011, ADR-012).

- **Contraseña de un administrador nuevo.** Recibe una invitación por mail que vence en 48 horas y fija su contraseña en P-32 (RN-38). En P-21 se puede reenviar la invitación.
