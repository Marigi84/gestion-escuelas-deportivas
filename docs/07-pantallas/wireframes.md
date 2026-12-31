# Wireframes

Estos wireframes son de baja fidelidad: están en gris y sin diseño final, y sirven para acordar qué va en cada pantalla y cómo se relacionan sus elementos. El estilo final (colores, tipografía e íconos) se define antes de empezar el frontend. Las pantallas que no figuran acá siguen los mismos patrones de las que sí están, y se describen en el [inventario de pantallas](inventario.md). Las fuentes HTML de cada imagen están en `wireframes/fuentes`. Todos los datos son ficticios.

## P-14 Registrar pago (CU-15, CU-16)

![Registrar pago, en celular y sin conexión](wireframes/p14-registrar-pago.png)

1. Nombre de la escuela activa, que forma parte de la barra superior común a las pantallas con sesión.
2. Indicador de conexión con la fecha y hora de la última actualización de la copia local (RNF-26, ADR-012). Sin conexión, la deuda que se ve es la de esa copia.
3. Contador de pagos pendientes de envío. Lleva a la bandeja de pagos pendientes (P-15).
4. Buscador de alumno o familia. Consulta `GET /alumnos`, o la copia local si no hay conexión.
5. Deuda del alumno separada en cuotas, eventos e indumentaria (RN-60), con el recargo visible. Sale de `GET /alumnos/{id}/deuda`. Los hermanos de la familia se muestran uno debajo del otro.
6. Importe recibido, que es el total de la operación (CU-15, paso 1).
7. Reparto automático por alumno y concepto, editable. La suma de las partes tiene que coincidir con el importe recibido (RN-16). En cuotas se imputa primero a la deuda más antigua, y en eventos e indumentaria no se puede pagar más que el saldo (RN-14).
8. Forma de pago, limitada a las habilitadas en la escuela (RN-11).
9. Fecha del pago, que por defecto es hoy (CU-15, paso 1).
10. Botón principal. Con conexión envía `POST /pagos`. Sin conexión guarda el pago en la bandeja del dispositivo (RN-17, CU-16).
11. Nota que avisa que el pago queda pendiente hasta que se envíe y que todavía no tiene recibo numerado (RN-17).

## P-15 Pagos pendientes de envío (CU-16)

![Bandeja de pagos pendientes de envío, en celular](wireframes/p15-pagos-pendientes.png)

1. Título de la bandeja. La lista respeta el orden en que se cargaron los pagos (ADR-012).
2. Aviso de que no se puede cerrar sesión ni cambiar de escuela mientras haya pagos pendientes o rechazados (ADR-012, CU-16 excepción E2).
3. Pendiente: todavía no se envió. Solo se puede esperar la conexión o descartarlo con confirmación.
4. Confirmado: el servidor lo registró y emitió el recibo, cuyo número se muestra. Sale de la bandeja.
5. En espera: el servidor lo registró pero necesita revisión, por ejemplo por un posible duplicado (RN-12). Se resuelve en Pagos y operaciones (P-16, `GET /operaciones`).
6. Rechazado: el servidor no pudo registrarlo y se muestra el motivo, en este caso una forma de pago deshabilitada (S-18).
7. Corregir y reenviar, o descartar con confirmación. Descartar pide confirmación porque es dinero que la familia ya entregó (ADR-012).
8. Botón principal para enviar los pagos de a uno con `POST /pagos`. Está deshabilitado mientras no haya conexión.

## P-09 Mes (apertura) (CU-10)

![Apertura del mes, en escritorio](wireframes/p09-abrir-mes.png)

1. Título con el período y su estado. Los meses sin abrir se avisan también en el inicio. Se lee de `GET /meses/{periodo}`.
2. Valores sugeridos y editables: monto vigente de la cuota (RN-01, RN-02), día de vencimiento (RN-05), dos escalones de recargo (RN-08, RN-09) y descuento por hermanos (RN-06).
3. Vista previa del resultado: cantidad de cuotas, cuántas llevan descuento por hermanos y a cuántos alumnos se les imputa saldo a favor (CU-10, pasos 3 y 4, RN-15).
4. Botón principal que abre el mes con `POST /meses/{periodo}/apertura` (RN-03).
5. Marca el mes como sin cobro con `POST /meses/{periodo}/sin-cobro` (RN-04, CU-11). Se deshace con `DELETE /meses/{periodo}/sin-cobro`.
6. Aviso de que la apertura se puede anular con motivo mientras ninguna cuota tenga pagos (RN-61, `POST /meses/{periodo}/apertura/anulacion`).

## P-03 Preinscripciones (CU-05)

![Preinscripciones, en escritorio](wireframes/p03-preinscripciones.png)

1. Importa las respuestas nuevas del formulario con `POST /preinscripciones/importacion`. La primera vez, antes se conecta la planilla en una pantalla aparte.
2. Filtro por estado, con la cantidad de pendientes. Usa `GET /preinscripciones`.
3. Lista de preinscripciones pendientes. La elegida se resalta.
4. Panel de detalle con los datos del alumno y de sus tutores, que sale de `GET /preinscripciones/{id}`.
5. Aviso de duplicados. El tutor se identifica por DNI en toda la plataforma y, si ya existe, se vincula en lugar de crear otro (RN-29, `GET /preinscripciones/{id}/duplicados`).
6. Sección de salud, visible solo para administradores de la escuela (RN-26).
7. Enlace para corregir los datos antes de resolver (`PUT /preinscripciones/{id}`).
8. Rechazar (secundario) con `POST /preinscripciones/{id}/rechazo`, y Aprobar (principal) con `POST /preinscripciones/{id}/aprobacion`. Al aprobar se crea el alumno y se borran los datos personales de la preinscripción (RN-27).

## P-23 Mis alumnos y deuda, en el portal de familias (CU-02)

![Portal de familias, deuda de un alumno, en celular](wireframes/p23-portal-deuda.png)

1. Cabecera con el logo, el nombre de la escuela y el nombre del portal.
2. Pestañas con los alumnos vinculados al tutor en esa escuela (`GET /portal/alumnos`).
3. Total adeudado del alumno elegido, de `GET /portal/alumnos/{id}/deuda`.
4. Cuotas, desplegable con el mes, el vencimiento y el recargo de cada una (CU-02, paso 3).
5. Eventos, con lo que falta pagar.
6. Indumentaria. Sin deuda se muestra "Al día" (CU-02, flujo alternativo 2a).
7. Saldo a favor, aparte de la deuda (CU-02, flujo alternativo 2b).
8. Menú inferior del portal. No hay botones de pago porque el portal es de solo consulta (RN-48).

## P-30 Ingreso de administradores y P-01 Elegir escuela (CU-29)

![Ingreso y elección de escuela, en celular](wireframes/p30-ingreso.png)

1. Logo de la plataforma.
2. Aviso de error de ejemplo. No revela si el mail existe y informa el bloqueo de 15 minutos después de 5 intentos fallidos (RN-46, RNF-09).
3. Campo de mail.
4. Campo de contraseña.
5. Botón principal, que envía `POST /sesion`.
6. Enlace "Olvidé mi contraseña", que lleva a la pantalla P-31 (RN-47).
7. Segundo bloque de la imagen: la pantalla P-01, que aparece solo si el administrador administra varias escuelas y se arma con `GET /sesion/escuelas`. Con una sola escuela se entra directo al inicio (CU-29, flujos 4 y 4a).

## Estados de carga, vacío y error

![Estados de carga, vacío y error de un listado de alumnos](wireframes/estados.png)

1. Carga: filas grises tipo esqueleto mientras llegan los datos.
2. Vacío: un texto que explica qué hacer y botones con las acciones sugeridas.
3. Error: mensaje de que no se pudo cargar, con el código de la regla cuando lo hay, y un botón para reintentar. El patrón se describe en los elementos comunes del [inventario](inventario.md#elementos-comunes) y vale para todos los listados y paneles.
