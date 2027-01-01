# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto usa [versionado semántico](https://semver.org/lang/es/).

## [Sin publicar]

## [0.5.0] - 2027-01-01

Cuotas, recargos, eventos e indumentaria, y aviso de caídas: el Sprint 5.

### Agregado
- Pedidos de indumentaria (#79): se registran con alumno, fecha, importe y descripción, se listan con lo pagado y el saldo, y se pueden anular con un motivo. Un pedido enviado dos veces queda una sola vez (migración V19).
- Anotar alumnos en un evento y anular una inscripción con un motivo (#78), con lo que pagó cada uno y filtro por categoría. Una inscripción o un pedido con pagos no se anula hasta anular el pago.
- Eventos (#77), con un precio único que se puede cambiar: los ya anotados conservan el suyo.
- Recargos por mora automáticos (#71): una tarea diaria aplica uno o dos, según las condiciones de cada mes, sobre lo que falta pagar de la cuota.
- Listado de cuotas por alumno, mes y estado, con el detalle de cada una (#69). Se puede ajustar el importe o anular la cuota con un motivo, y agregar la cuota a quien entró con el mes ya abierto.
- Condonar o anular un recargo, con un motivo (#70).
- Anular la apertura de un mes mientras nadie haya pagado, y marcar un mes como sin cobro (#68).
- Apertura del mes (#67): el administrador revisa el monto, el vencimiento y los recargos que propone la escuela, y se genera una cuota por alumno activo, con el descuento por hermanos y los saldos a favor ya descontados.
- Monto de la cuota (#66), con su historial y la fecha desde la que rige cada uno, y el estado de los meses del año.
- Vigilancia (#146): cada 15 minutos se comprueba que la aplicación y la API respondan, y una vez por hora la base. Si algo falla, llega un mail. Además, UptimeRobot mira la aplicación y la API cada 5 minutos.
- Guía de incidentes (#147): volver a la versión anterior, cerrar accesos, cambiar claves y avisar a las escuelas.
- Las contraseñas muy conocidas se rechazan al elegir una (#151). El mínimo sigue en 8 caracteres y las que ya existen siguen sirviendo.
- La aplicación se comprueba en un navegador después de cada publicación (#150).
- La integración continua revisa las vulnerabilidades de la aplicación y de los sitios, como ya hacía con el backend (#148).

### Cambiado
- El importe de una cuota con descuento se redondea al peso (migración V17).
- Las versiones se marcan al cerrar cada sprint (#149).
- La pantalla para conectar la planilla aclara que se comparte la planilla y no el formulario.

## [0.4.0] - 2026-12-29

Primera versión marcada: reúne lo publicado desde el inicio hasta el cierre del Sprint 4.

### Corregido
- La restauración de prueba daba error con la base de producción recién creada: pedía al menos una escuela y no aceptaba la tabla `sesion`, que no lleva seguridad por filas a propósito. La integración continua ahora corre esas comprobaciones en cada PR que toca la base.
- Un diálogo que se cerraba con Escape y se volvía a abrir enseguida podía no aparecer.
- La publicación con datos ficticios no podía aplicar migraciones nuevas, porque `V100` ya estaba aplicada y Flyway las rechazaba por su número.
- Dos envíos a la vez del mismo pago podían responder un error en lugar de registrarlo una sola vez: el choque podía saltar en el segundo índice único de `operacion`.

### Cambiado
- El logo de la escuela se guarda en un depósito privado, lo sirve la API y admite hasta 2 MB (ADR-013). Las reglas de cobro se guardan juntas en `PUT /escuela/cobro`, que reemplaza a `PUT /escuela/recargos`.
- El esqueleto del backend pasa de Spring Boot a NestJS con Prisma: salud de la API, errores en Problem Details, hora de Argentina y acceso a la base con la escuela fijada en cada transacción. Las migraciones se mudan a `backend/db` y se aplican con Flyway por línea de comandos; el esquema de Prisma se lee de la base y la integración continua verifica que coincida. Docker Compose ya no corre el backend, y el check `Backend - imagen sin privilegios` se reemplaza por `Backend - migraciones, esquema de Prisma y dependencias`.
- El backend pasa de Spring Boot a NestJS con Prisma, desplegado en Vercel (ADR-016). Se mantienen las sesiones en el servidor, la seguridad por filas y las migraciones SQL con Flyway. Se actualizan la arquitectura, los proveedores, el plan de pruebas, los riesgos (R-13 cerrado, R-18 y R-19 nuevos), la EDT y las estimaciones.
- El despliegue se divide en dos paquetes: la publicación del sitio en M1 (1.2.5.2) y el despliegue del backend y la base en M2 (1.2.5.3), porque este necesita la integración continua y el entorno local del Sprint 2.

### Agregado
- Aprobar o rechazar una preinscripción (#64): avisa si el alumno o los tutores ya existen, crea o reactiva al alumno y guarda el motivo del rechazo.
- Preinscripciones desde el formulario de Google de cada escuela (#63): se conecta la planilla y se importan las respuestas nuevas, sin repetir. Los datos de las rechazadas se borran a los 30 días (#65).
- Datos de salud y apto médico (#61), visibles solo para los administradores de la escuela, y anonimización de las escuelas dadas de baja hace 6 meses (#57).
- Ficha del alumno (#60): modificar los datos, dar de baja con motivo, reactivar con aviso de la deuda anterior e historial de permanencias.
- Alta directa de alumnos (#59): en tres pasos (datos, tutores y hermanos), que se guardan juntos al final, con aviso si el DNI ya está en la escuela.
- Tutores y hermanos (#62): agregar un tutor por su DNI, con confirmación si ya existe en la plataforma, quitarlo sin dejar al alumno sin ninguno, armar el grupo de hermanos y corregir los datos de contacto.
- Listado y búsqueda de alumnos (#58): por nombre, apellido, DNI, categoría, estado o tutor, sin distinguir acentos, y ficha del alumno con sus datos y su familia.
- Registro público de escuelas (#56): la escuela y su primer administrador se crean desde `/registro`, y el enlace del mail confirma la dirección y fija la contraseña. Se abre con la variable `REGISTRO_ABIERTO`; en producción empieza cerrado.
- Modo soporte del superadministrador (#52): entrada de solo lectura a una escuela, con aviso fijo, rechazo en el servidor de lo que modifica datos y listado de accesos con hora de entrada y de salida.
- Gestión de administradores (#51): listado, invitación por mail, reenvío y baja con cierre de sesiones, sin permitir que la escuela se quede sin nadie que pueda ingresar.
- Alta de escuelas desde la plataforma (#55): listado con filtro por estado, escuela nueva con su primer administrador, que recibe una invitación de 48 horas, edición, baja con cierre de sesiones y reactivación dentro de los 6 meses.
- Reglas de cobro, disciplinas y formas de pago de cada escuela (#54), con los catálogos de la plataforma cargados por una migración repetible.
- Datos, colores y escudo de la escuela (#53): la aplicación toma el color y el escudo apenas se guardan.
- Contraseña olvidada y cambio de contraseña (#50): enlace por mail que vence en 1 hora y sirve una sola vez, cambio voluntario y obligatorio, cierre de las otras sesiones y límite de 3 envíos por hora. Los mails salen con Resend. La publicación en producción exige una base sin datos ficticios y crea el superadministrador, que elige su contraseña con el enlace.
- Inicio de sesión de administradores y superadministradores (#49): ingreso con mail y contraseña, bloqueo de 15 minutos tras 5 intentos fallidos, elección y cambio de escuela, sesión en el servidor que vence a los 30 minutos sin actividad y a las 8 horas, y control de acceso en todos los endpoints. Se elimina la sesión de demostración.
- Menú completo por rol y barra superior (#41): grupos desplegables, menú con botón en el celular, opciones apagadas sin conexión, y el color de la escuela, que ahora devuelve `GET /sesion`.
- Diálogo de confirmación con motivo obligatorio y listados con sus estados de carga, vacío y error con reintento (#42).
- Registro de auditoría común (#48): cada operación anota quién, cuándo, en qué escuela y qué hizo en su misma transacción, y rechaza credenciales y datos de salud en el detalle.
- Respaldos de la base (#38): copia diaria cifrada fuera de Neon, con 30 días de retención, restauración de prueba mensual con acta y guía para recuperar la base.
- Cliente de la API (#32): el backend publica su contrato OpenAPI (`backend/openapi.json`) y la aplicación genera de ahí los tipos de lo que envía y recibe. Los pedidos que modifican datos exigen un token CSRF. Los errores se muestran con el código de la regla, y los importes y las fechas con formato argentino.
- Publicación de la API en Vercel (región San Pablo), la base en Neon y la aplicación web en Cloudflare Pages (#99): GitHub Actions aplica las migraciones con Flyway antes de publicar la API, la aplicación llama a la API en su subdominio con CORS, y un flujo manual crea los usuarios de la base y el proyecto de Vercel. Hasta el inicio de sesión es un entorno de prueba con datos ficticios y sesión de demostración.
- Prueba de concepto de pagos sin conexión en la aplicación web (#39): service worker para abrir sin red, copia de la escuela y bandeja de pagos en IndexedDB, envío de a uno y en orden con reintentos sin duplicar, pantallas provisorias de Registrar pago y Pagos pendientes, sesión de hasta 8 horas sin conexión y cierre de sesión bloqueado con pagos pendientes.
- Esqueleto de la aplicación web (`frontend/app`): React, TypeScript y Vite, rutas por zona (administración, portal de familias, superadministración y sin sesión), rutas protegidas según la sesión, manifiesto e íconos para instalarla como PWA, y su integración continua con análisis estático, Vitest y Playwright.
- Mensajes a los tutores: el administrador escribe un mensaje, elige alumnos (por nombre, por categoría o todos los activos) y el sistema lo envía por mail a sus tutores y arma un botón de WhatsApp por tutor (RF-21, HU-17, CU-30, RN-65 a RN-67, P-36 y P-37, paquete 1.5.13.1 en M3).
- Elección de proveedores y direcciones de la plataforma (SportGestor): Cloudflare para el DNS y el sitio, Render para el backend, Neon para la base, Resend para el correo y Backblaze B2 para los archivos.
- ADR-015: estrategia de rendimiento, que reúne índices medidos, paginación, recibos generados al pedirlos, lectura de listados sin consultas ocultas, sin caché en la v1.0 y prueba de carga con k6.
- Plan de pruebas por niveles, 93 casos de prueba de caja negra de las funcionalidades críticas y matriz de trazabilidad.
- Integración continua de la base de datos: crea la base desde cero y corre las 87 pruebas SQL en cada PR que la toca.
- EDT con 70 paquetes de trabajo y estimaciones en puntos y PERT, con la construcción delegada y la revisión como límite del ritmo.
- Pantallas: inventario de 35 pantallas con sus casos de uso y endpoints, mapa de navegación por tipo de usuario y wireframes de baja fidelidad de las seis pantallas críticas.
- CU-29: iniciar sesión y elegir la escuela.
- Guía de estilo y accesibilidad: celular primero, colores de cada escuela sobre una base neutra, componentes comunes y WCAG 2.1 AA básico.
- Invitación por mail para los administradores nuevos (RN-38).
- ADR-014: convenciones de la API REST, y lista de endpoints por módulo con la cobertura de los casos de uso.
- Migración V9: código de la escuela para la dirección de su portal, enlaces para restablecer la contraseña del administrador y origen de cada preinscripción importada.
- ADR-013: almacenamiento de archivos (logos públicos, aptos médicos privados con enlaces que vencen, recibos generados al pedirlos) y estructura de despliegue.
- ADR-010: modelo de desarrollo incremental con Scrum adaptado y prácticas de XP.
- ADR-011: inicio de sesión con sesiones en el servidor, vencimiento de 30 minutos sin actividad y 8 horas como máximo, y uso sin conexión acotado.
- ADR-012: sincronización de pagos cargados sin conexión, con bandeja de salida que nunca se borra sola.
- Modelo físico: seguridad por filas entre escuelas, usuarios de la base con mínimo privilegio, auditoría de solo inserción, anonimización de escuelas dadas de baja, borrado de preinscripciones rechazadas y procedimiento de respaldos (migraciones V5 a V8, con 53 pruebas).
- Modelo lógico: 34 tablas con columnas, claves primarias, foráneas y únicas, decisiones de diseño y diagrama relacional en cinco vistas.
- Normalización del modelo lógico: dependencias funcionales y forma normal de cada tabla, con la redundancia intencional de la columna de escuela justificada.
- Migraciones de Flyway del modelo lógico (V1 a V4), datos ficticios de demostración y scripts de prueba y de volumen.
- Índices medidos con EXPLAIN sobre datos ficticios del volumen de referencia, vistas de deuda, saldo a favor y recaudación, y transacciones críticas con su estrategia de bloqueo.
- Claves y restricciones del modelo lógico: CHECK, índices únicos parciales, exclusión de permanencias superpuestas y reglas que controla el servicio, probadas en PostgreSQL.
- Devolución de saldo a favor (RN-63, CU-28), que resta en la recaudación del mes (RN-50).
- Requisitos no funcionales numerados y verificables (RNF-01 a RNF-33) y requisitos de dominio (RD-01 a RD-05).
- Criterios de aceptación Dado / Cuando / Entonces para HU-09, HU-10, HU-12, HU-15 y HU-16 (nuevas).
- Registro de interesados con matriz poder / interés.
- Riesgos con probabilidad, impacto, respuesta, mitigación y contingencia; supuestos y restricciones.
- Casos de uso por actor, con diagramas y el formato completo (disparador, precondiciones, flujos, excepciones y postcondiciones) para CU-02, CU-05, CU-10, CU-15 y CU-16.
- DER conceptual en notación de Chen: diagrama completo y cinco vistas, atributos, relaciones con cardinalidad y participación, operaciones del administrador, restricciones no representables y elementos que pasan al modelo físico.
- Propuesta de módulos: 12 módulos con su responsabilidad, requisitos cubiertos, casos de uso y prioridad.
- RN-64: reportes de participantes de eventos y pedidos de indumentaria.
- Modelo conceptual de datos revisado.
- Reglas de eventos e indumentaria (RN-55 a RN-60) y RN-61 a RN-63; pagos sin conexión en la v1.0.
- ADR-006 a ADR-009 (aceptadas el 2026-11-27): aislamiento multiescuela, stack tecnológico, historial y auditoría, y numeración de recibos.
- Glosario del dominio.
- Conciliación de requisitos, historias, ADR y reglas antes del modelo de datos: apertura del mes, saldo a favor, anulación parcial de pagos familiares, cuenta única de tutor, anonimización y alcance configurable de la v1.0. RF-18 y HU-14.
- ADR-004 aceptada.
- Reglas de negocio RN-30 a RN-54: alumnos, usuarios y escuelas, portal de familias, dashboard y reportes.
- Antecedentes: trabajos previos para Rojas FC.
- Reglas de negocio RN-01 a RN-29: cuotas, descuentos, recargos, pagos, recibos y preinscripciones.
- Estructura inicial del repositorio y documentación como código con MkDocs.
- Visión, alcance v1.0, requisitos e historias de usuario a partir de la minuta del 26/11/2026 y del relevamiento de Rojas FC.
- ADR-001 a ADR-004.
- Plantillas de issues y pull requests.

### Cambiado
- RN-05, RN-15, RN-29, RN-62 y RNF-31: vencimiento en meses cortos, saldo a favor mayor que la cuota, DNI con puntos o espacios, pago el mismo día del vencimiento y con dos escalones, y límite exacto de 5 MB.
- RN-29, RN-42, RN-43, RN-45, RN-47, RN-25 y CU-05: tutor de otra escuela, exportación al dar de baja, modo soporte de solo lectura, código de la escuela en el portal, contraseña olvidada del administrador, importación de preinscripciones y reactivación al aprobar.
- Requisitos, reglas, casos de uso, riesgos, roadmap y arquitectura alineados con ADR-010 a ADR-012: BCrypt, sesión en el servidor, 5 intentos y 15 minutos de bloqueo, sin conexión solo para registrar pagos y UAT al cerrar cada hito.
- En el portal de cada escuela, el tutor ve solo a sus hijos de esa escuela, con la misma cuenta en todas (RN-45, HU-12).
- Una escuela puede deshabilitar una forma de pago sin perder la de los pagos anteriores (RN-11, S-18).
- El saldo a favor existe solo en las cuotas: un pago de un evento o un pedido no supera su saldo (RN-14, RN-57, RN-59).
- El primer escalón de recargo puede aplicarse al vencer y el segundo es opcional (RN-09).
- La restricción de la operación usa la suma de todos sus pagos, vigentes o anulados (RN-16, RN-18).
