# EDT

La Estructura de Desglose del Trabajo (EDT) ordena todo lo que hay que entregar para terminar la v1.0 del sistema. Está orientada a entregables: cada rama describe un producto o resultado verificable y no una actividad. Los cuatro hitos del [roadmap](roadmap.md) son la base del primer nivel de detalle, y dentro de cada hito el trabajo se agrupa por módulo, con los números de la [propuesta de módulos](../02-requisitos/modulos.md).

Cada paquete de trabajo es una funcionalidad completa de punta a punta: incluye la parte del servidor, la pantalla y las pruebas, y no se separa el endpoint de su pantalla. Las únicas excepciones son los paquetes de infraestructura, las tareas programadas y la auditoría, que no tienen pantalla propia. Las estimaciones no están en este documento: se agregan en otro, a partir de estos paquetes.

El módulo 10 (funcionamiento sin conexión) está en M2 y no en M3, como indican el [roadmap](roadmap.md) y [ADR-012](../adr/0012-sincronizacion-sin-conexion.md). M3 tiene el módulo 9 (portal de familias), la PWA instalable y el módulo 13 (mensajes a los tutores), que se sumó el 08/12/2026.

## Árbol

```mermaid
flowchart LR
    R["1 Sistema de gestión de escuelas deportivas v1.0"]

    R --> M0["1.1 M0 Documentación base"]
    R --> INF["1.2 Infraestructura"]
    R --> M1["1.3 M1 Sitio público"]
    R --> M2["1.4 M2 Administración"]
    R --> M3["1.5 M3 Portal y mensajes a familias"]
    R --> GP["1.6 Gestión del proyecto"]

    M0 --> M01["1.1.1 EDT y estimaciones"]
    M0 --> M02["1.1.2 Plan de pruebas"]

    INF --> I1["1.2.1 Esqueleto del backend y la base"]
    INF --> I2["1.2.2 Esqueleto del frontend"]
    INF --> I3["1.2.3 Integración continua"]
    INF --> I4["1.2.4 Entorno local"]
    INF --> I5["1.2.5 Despliegue"]
    INF --> I6["1.2.6 Respaldos"]
    INF --> I7["1.2.7 Pruebas de concepto"]
    INF --> I8["1.2.8 Elementos comunes de la interfaz"]
    INF --> I9["1.2.9 Seguridad y operación"]

    M1 --> S12["1.3.12 Sitio público"]

    M2 --> A11["1.4.11 Auditoría"]
    M2 --> A2["1.4.2 Usuarios y acceso"]
    M2 --> A1["1.4.1 Escuelas y configuración"]
    M2 --> A3["1.4.3 Alumnos, tutores y categorías"]
    M2 --> A4["1.4.4 Preinscripciones"]
    M2 --> A5["1.4.5 Cuotas"]
    M2 --> A6["1.4.6 Pagos y recibos"]
    M2 --> A7["1.4.7 Eventos e indumentaria"]
    M2 --> A8["1.4.8 Dashboard y reportes"]
    M2 --> A10["1.4.10 Funcionamiento sin conexión"]

    M3 --> B1["1.5.1 Escuelas y configuración"]
    M3 --> B9["1.5.9 Portal de familias"]
    M3 --> B13["1.5.13 Mensajes"]

    GP --> G1["1.6.1 Sprints"]
    GP --> G2["1.6.2 UAT de cada hito"]
    GP --> G3["1.6.3 Gestión de riesgos"]
    GP --> G4["1.6.4 Aspectos legales"]
```

## Paquetes de trabajo

### 1.1 M0 Documentación base

Casi terminado. Solo se listan los entregables que faltan. La integración continua de la documentación ya existe (`.github/workflows/docs.yml`) y no es un paquete.

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.1.1 | EDT y estimaciones | Este documento y el documento de estimaciones en puntos, ajustables con la velocidad real de los primeros sprints (ADR-010) | Sin CU ni pantallas | Ninguno |
| 1.1.2 | Plan de pruebas | Estrategia de pruebas por nivel (unitarias, de integración, de la base, de concurrencia, de interfaz y de aceptación), datos de prueba y criterios de cada UAT | Sin CU ni pantallas | 1.1.1 |

### 1.2 Infraestructura

Es transversal: se construye al principio de cada hito que la necesita y sostiene a los paquetes funcionales. Los entregables verificables están en el [diccionario](#diccionario-de-la-edt).

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.2.1.1 | Esqueleto del backend | Proyecto NestJS que se despliega en Vercel ([ADR-016](../adr/0016-backend-nestjs-en-vercel.md)), con configuración por entorno (local, prueba y producción) en variables de entorno, Prisma con la escuela fijada en cada transacción, hora de Argentina para las fechas de negocio, UTF-8 y rutas protegidas para las tareas programadas | Sin CU ni pantallas | Ninguno |
| 1.2.1.2 | Migraciones Flyway y usuarios de la base | Migraciones V1 a V9, datos ficticios V100, script de usuarios `gestion_owner` y `gestion_app`, seguridad por filas y permisos (ADR-006) | Sin CU ni pantallas | Ninguno |
| 1.2.2.1 | Esqueleto del frontend | Proyecto React con TypeScript y Vite, PWA base, ruteo por zona (administrador, portal, superadministrador y sin sesión) y rutas protegidas | Sin CU ni pantallas | Ninguno |
| 1.2.2.2 | Cliente de la API | Cliente generado desde OpenAPI, cookie de sesión y token CSRF (ADR-011), manejo de Problem Details, paginación y formato de importes y fechas (ADR-014) | Sin CU ni pantallas | 1.2.1.1, 1.2.2.1 |
| 1.2.3.1 | Integración continua del código | Compilación, pruebas y análisis estático en cada PR | Sin CU ni pantallas | 1.2.1.1, 1.2.2.1 |
| 1.2.3.2 | Integración continua de la base | Pruebas de restricciones, de seguridad por filas y de permisos sobre PostgreSQL 16, con la base creada como en producción | Sin CU ni pantallas | 1.2.1.2, 1.2.3.1 |
| 1.2.4.1 | Entorno local con Docker Compose | PostgreSQL 16 con `btree_gist` y almacenamiento compatible con S3, con el backend corriendo en Node y archivo de ejemplo de variables | Sin CU ni pantallas | 1.2.1.1, 1.2.1.2 |
| 1.2.5.1 | Elección de proveedores | Comparación de planes y precios vigentes de hosting, base, correo transaccional y almacenamiento, según los requisitos de ADR-013, en el hito M1 | Sin CU ni pantallas | Ninguno |
| 1.2.5.2 | Dominio, HTTPS y publicación del sitio | Dominio propio, HTTPS y publicación del frontend estático, con el sitio público, en el servicio de sitios estáticos | Sin CU ni pantallas | 1.2.5.1 |
| 1.2.5.3 | Despliegue del backend y la base | Subdominios `app.` y `api.`, backend en Vercel, base administrada en Neon, migraciones con Flyway desde la integración continua, tareas programadas con GitHub Actions, almacenamiento de archivos, correo transaccional, secretos y variables de entorno | Sin CU ni pantallas | 1.2.5.2, 1.2.1.1, 1.2.3.1, 1.2.4.1 |
| 1.2.6.1 | Respaldos y restauración de prueba | Respaldo diario de la base y versiones de archivos por 30 días (ADR-013), restauración de prueba mensual (RNF-23) | Sin CU ni pantallas | 1.2.5.3 |
| 1.2.7.1 | Prueba de concepto de pagos sin conexión | Service worker, copia local, bandeja y reenvío idempotente de un pago de punta a punta (ADR-012), temprano en M2 | CU-16 | 1.2.1.1, 1.2.2.1 |
| 1.2.7.2 | Prueba de concepto de pagos simultáneos | Pruebas de concurrencia sobre pagos y numeración de recibos con bloqueo y restricciones de unicidad (ADR-009, RNF-13, RNF-14), temprano en M2 | CU-15 | 1.2.1.2 |
| 1.2.8.1 | Barra superior y menú | Escuela activa, usuario, cierre de sesión, indicador de conexión y menú por zona | Elementos comunes | 1.2.2.2 |
| 1.2.8.2 | Diálogos, errores y estados | Diálogos de confirmación con motivo, avisos de error con el código de la regla, y estados de carga, vacío y error en listados y paneles | Elementos comunes | 1.2.2.2 |
| 1.2.8.3 | Guía de estilo | Componentes base, tipografía, colores por escuela, accesibilidad y diseño adaptable | Elementos comunes | 1.2.2.1 |
| 1.2.9.1 | Aviso si se cae la aplicación o la API | Control periódico de la aplicación y de la API en producción, con aviso por mail | Sin CU ni pantallas | 1.2.5.3 |
| 1.2.9.2 | Guía de incidentes y vuelta a la versión anterior | Una página con cómo cortar accesos, volver a la versión anterior, restaurar y avisar | Sin CU ni pantallas | 1.2.5.3, 1.2.6.1 |
| 1.2.9.3 | Revisar las dependencias de la aplicación y de los sitios | Control de vulnerabilidades en la integración continua de la aplicación y de los sitios | Sin CU ni pantallas | 1.2.3.1 |
| 1.2.9.4 | Marcar las versiones publicadas | Tags con versionado semántico y CHANGELOG ordenado por versión | Sin CU ni pantallas | Ninguno |
| 1.2.9.5 | Comprobar la aplicación después de publicarla | Prueba de humo de la aplicación al terminar cada publicación | Sin CU ni pantallas | 1.2.5.3 |
| 1.2.9.6 | Rechazar contraseñas muy conocidas | Rechazo de las contraseñas más usadas y filtradas, con el mínimo en 8 caracteres | Sin CU ni pantallas | 1.4.2.2 |
| 1.2.9.7 | Segundo factor para administradores | Verificación en dos pasos y recuperación del acceso | Sin CU ni pantallas | 1.4.2.1, 1.4.2.2 |
| 1.2.9.8 | Límite de pedidos y pruebas de ataques | Límite por origen y pruebas de inyección SQL y XSS en un ambiente de prueba | Sin CU ni pantallas | 1.2.1.1 |
| 1.2.9.9 | Identificador por pedido y medidas básicas | Registros con el mismo formato e identificador, tiempo de respuesta, errores y disponibilidad | Sin CU ni pantallas | 1.2.1.1 |
| 1.2.9.10 | Cargar cada pantalla al abrirla | Descarga del código de cada pantalla recién cuando se abre, sin perder el uso sin conexión | Sin CU ni pantallas | 1.2.2.1 |
| 1.2.9.11 | Prueba de carga | Tiempos de respuesta con el volumen de referencia (RNF-01 a RNF-03) | Sin CU ni pantallas | 1.4.6.1 |
| 1.2.9.12 | Accesibilidad WCAG 2.2 | Meta de accesibilidad en WCAG 2.2 nivel AA y revisión de las pantallas (RNF-19) | Sin CU ni pantallas | 1.2.8.3 |
| 1.2.9.13 | Manual de uso y rutina de mantenimiento | Manual corto para administradores y rutina con frecuencia y responsable | Sin CU ni pantallas | 1.4.6.1 |

### 1.3 M1 Sitio público

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.3.12.1 | Plantilla del sitio | Estructura de una sola página (encabezado, banner principal, secciones y pie), contenido editable aparte de la estructura visual, diseño adaptable | Sin CU ni pantallas | 1.2.5.1 |
| 1.3.12.2 | Secciones de contenido | Sobre la escuela, categorías y horarios, actividades especiales, galería y novedades | Sin CU ni pantallas | 1.3.12.1 |
| 1.3.12.3 | Contacto, ubicación e inscripción | Botón de WhatsApp, redes, mapa y acceso al formulario de preinscripción | Sin CU ni pantallas | 1.3.12.1 |
| 1.3.12.4 | Sitio de Rojas FC y publicación | Contenido, logo y fotos de la escuela piloto, SEO básico y publicación en el dominio | Sin CU ni pantallas | 1.3.12.2, 1.3.12.3, 1.2.5.2 |

### 1.4 M2 Administración

#### Módulo 11, Auditoría

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.11.1 | Registro de auditoría | Mecanismo común que anota quién hizo cada operación y cuándo, incluidos los accesos en modo soporte, sin borrar nada contable (ADR-008, RN-39, RN-43). Sin pantalla propia | Sin pantalla | 1.2.1.2 |

#### Módulo 2, Usuarios y acceso

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.2.1 | Inicio de sesión y elección de escuela | Ingreso con mail y contraseña, bloqueo tras 5 intentos por 15 minutos, elección y cambio de escuela, cierre de sesión (ADR-011), también para el superadministrador | CU-29, P-30, P-01 | 1.2.2.2, 1.2.8.1, 1.4.11.1 |
| 1.4.2.2 | Contraseña olvidada y cambio de contraseña | Enlace por mail de 1 hora y un solo uso, invitación de 48 horas, cambio obligatorio y voluntario (RN-38, RN-47), correos transaccionales | CU-29, P-31, P-32, P-22 | 1.4.2.1, 1.2.5.3 |
| 1.4.2.3 | Gestión de administradores | Listado, alta con invitación, reenvío y baja, sin permitir la baja del último activo (RN-38) | CU-21, P-21 | 1.4.2.2, 1.4.1.1 |
| 1.4.2.4 | Modo soporte | Entrada de solo lectura a una escuela, aviso fijo, rechazo de los pedidos que modifican y registro de accesos (RN-43) | CU-23, P-29 | 1.4.1.3, 1.4.11.1 |

#### Módulo 1, Escuelas y configuración

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.1.1 | Datos, colores y logo de la escuela | Datos de contacto, colores y logo en almacenamiento de objetos, reemplazo con borrado del archivo anterior (ADR-013) | CU-21, P-20 | 1.4.2.1, 1.2.5.3 |
| 1.4.1.2 | Reglas de cobro, disciplinas y formas de pago | Día de vencimiento sugerido, descuento por hermanos, escalones de recargo, disciplinas y habilitación de formas de pago (RN-11) | CU-21, P-20 | 1.4.1.1 |
| 1.4.1.3 | Escuelas desde la plataforma | Listado con filtro, alta con su primer administrador, detalle, modificación, baja con plazo de 6 meses y reactivación (RN-41, RN-42) | CU-22, P-27, P-28 | 1.4.2.1 |
| 1.4.1.4 | Registro de escuela y verificación de mail | Autorregistro público, verificación del mail con enlace antes de operar | CU-22, P-33, P-32 | 1.4.1.3, 1.4.2.2 |
| 1.4.1.5 | Tarea programada de anonimización de escuelas | Anonimiza escuelas dadas de baja pasado el plazo y borra antes su carpeta privada de archivos, con reintento si falla (RN-42) | CU-25 | 1.4.1.3, 1.4.3.4, 1.2.1.1 |

#### Módulo 3, Alumnos, tutores y categorías

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.3.1 | Listado y búsqueda de alumnos | Búsqueda por nombre, DNI, estado, categoría o tutor, categoría calculada por año de nacimiento y cantidad de activos por categoría, sin datos de salud | CU-08, CU-20, P-04 | 1.4.2.1 |
| 1.4.3.2 | Alta directa de alumno | Alta en pasos con datos personales, tutores existentes o nuevos con confirmación por DNI repetido, grupo familiar y datos de salud (RN-28) | CU-06, CU-07, P-05 | 1.4.3.1, 1.4.3.5 |
| 1.4.3.3 | Ficha del alumno, baja y reactivación | Datos, modificación, baja con motivo, reactivación y permanencias (RN-31 a RN-35) | CU-06, CU-08, P-06 | 1.4.3.2 |
| 1.4.3.4 | Datos de salud y apto médico | Alergias y condiciones, apto médico en carpeta privada con enlace firmado de 5 minutos, borrado y ocultamiento en modo soporte (RNF-10) | CU-06, P-06, P-05 | 1.4.3.2, 1.4.1.1 |
| 1.4.3.5 | Tutores y grupo familiar | Búsqueda de tutores, vínculo y desvinculación, hermanos y corrección de contacto (RN-29) | CU-07, P-07, P-06 | 1.4.3.1, 1.4.2.2 |

#### Módulo 4, Preinscripciones

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.4.1 | Importación y revisión de preinscripciones | Importación de las respuestas del formulario sin repetir filas, filtro por estado, detalle, corrección y control de duplicados (RN-25, RN-26) | CU-05, P-03 | 1.4.3.1 |
| 1.4.4.2 | Aprobación y rechazo | Aprobar creando o reactivando el alumno con sus tutores, y rechazar (RN-29) | CU-05, P-03, P-07 | 1.4.4.1, 1.4.3.2, 1.4.3.5 |
| 1.4.4.3 | Tarea programada de borrado de rechazadas | Borra los datos de las preinscripciones rechazadas a los 30 días (RN-27) | CU-25 | 1.4.4.1, 1.2.1.1 |

#### Módulo 5, Cuotas

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.5.1 | Monto de la cuota | Historial de montos y alta de un monto con la fecha desde la que rige (RN-01, RN-02) | CU-09, P-08 | 1.4.1.2 |
| 1.4.5.2 | Apertura del mes | Valores sugeridos, generación de cuotas con descuento por hermanos y resultado de la apertura, estados de los meses del año (RN-03, RN-05, RN-06) | CU-10, P-09, P-08 | 1.4.5.1, 1.4.3.3 |
| 1.4.5.3 | Anulación de la apertura y mes sin cobro | Anular la apertura con motivo si ninguna cuota tiene pagos, marcar un mes sin cobro (RN-04, RN-61) | CU-10, CU-11, P-09 | 1.4.5.2 |
| 1.4.5.4 | Cuotas y ajustes | Listado por alumno, período y estado, detalle con recargos y pagos imputados, ajuste y anulación con motivo (RN-10, RN-33) | CU-12, P-10 | 1.4.5.2 |
| 1.4.5.5 | Condonación y anulación de recargos | Condonar o anular un recargo con motivo y diálogo de confirmación (RN-10) | CU-12, P-10 | 1.4.5.4 |
| 1.4.5.6 | Tarea programada de recargos | Aplica los recargos de uno o dos escalones al vencer una cuota, con la hora de Argentina (RN-08, RN-09, RNF-24) | CU-24 | 1.4.5.2, 1.2.1.1 |

#### Módulo 6, Pagos y recibos

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.6.1 | Registrar un pago | Búsqueda del alumno o la familia, reparto por alumno y concepto, imputación, saldo a favor, aviso de posible duplicado y recibo numerado emitido en la misma transacción (RN-11 a RN-16, ADR-009) | CU-15, P-14 | 1.4.5.2, 1.2.7.2 |
| 1.4.6.2 | Deuda y pagos en la ficha del alumno | Deuda por concepto, saldo a favor, pagos y recibos del alumno, con acceso a cobrar y a ajustar | CU-15, CU-17, P-06 | 1.4.6.1, 1.4.3.3 |
| 1.4.6.3 | Recibos | Búsqueda por número, alumno y fechas, detalle, PDF generado al pedirlo y compartir por WhatsApp (RN-24, ADR-013) | CU-17, CU-18, P-17 | 1.4.6.1 |
| 1.4.6.4 | Anulación de pagos y recibos | Anular un pago o un recibo con motivo, con emisión de un recibo nuevo con el número siguiente (RN-18, RN-23) | CU-17, P-16, P-17 | 1.4.6.3 |
| 1.4.6.5 | Devoluciones de saldo a favor | Elegir el pago con saldo a devolver, registrar la devolución y listarlas (RN-50, RN-63) | CU-28, P-18 | 1.4.6.1 |

#### Módulo 7, Eventos e indumentaria

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.7.1 | Eventos | Crear, modificar y listar eventos con precio único, que se conserva en los alumnos ya anotados (RN-55) | CU-13, P-11 | 1.4.3.1 |
| 1.4.7.2 | Inscripciones a eventos | Anotar alumnos, anular una inscripción con motivo y pasar a cobrar (RN-56) | CU-13, P-12 | 1.4.7.1, 1.4.3.3 |
| 1.4.7.3 | Pedidos de indumentaria | Registrar un pedido en un diálogo, ver su detalle con los pagos, anularlo con motivo y pasar a cobrar (RN-58) | CU-14, P-13 | 1.4.3.1 |

#### Módulo 8, Dashboard y reportes

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.8.1 | Dashboard | Alumnos activos y por categoría, deuda por concepto, recaudación del mes y aviso de mes sin abrir (RN-49) | CU-19, P-02 | 1.4.5.2, 1.4.6.1 |
| 1.4.8.2 | Reportes de alumnos y deudores | Alumnos por categoría y deudores con paso a la ficha, con exportación a Excel y PDF y vista de impresión | CU-20, P-19 | 1.4.3.1, 1.4.5.4 |
| 1.4.8.3 | Reportes de recaudación y de altas y bajas | Cobrado, devuelto y neto por período, forma de pago y concepto, y altas y bajas, con exportación | CU-19, CU-20, P-19 | 1.4.6.3, 1.4.3.3 |
| 1.4.8.4 | Participantes de eventos y pedidos de indumentaria | Participantes con lo pagado y el saldo, filtro por categoría, listado de pedidos y exportación (RN-64) | CU-26, CU-27, P-12, P-13 | 1.4.7.2, 1.4.7.3, 1.4.6.1 |

#### Módulo 10, Funcionamiento sin conexión

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.4.10.1 | Copia local de la escuela | Descarga de la copia sin datos de salud, almacenamiento local, búsqueda de alumnos sin conexión, fecha de la última actualización y borrado al cerrar sesión o a los 7 días (ADR-011, ADR-012) | CU-16, P-14 | 1.2.7.1, 1.4.6.1 |
| 1.4.10.2 | Pago sin conexión y bandeja de pendientes | Registrar el pago sin internet, bandeja con estados, envío en orden de carga, corrección, reenvío y descarte, y bloqueo de cierre de sesión y cambio de escuela con pendientes (RN-17) | CU-16, P-14, P-15 | 1.4.10.1 |
| 1.4.10.3 | Operaciones en espera | Ver las operaciones en espera por posible duplicado, confirmarlas o anularlas con motivo (RN-12) | CU-16, P-16 | 1.4.10.2, 1.4.6.4 |

### 1.5 M3 Portal y mensajes a familias

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.5.1.1 | Exportación de datos de una escuela dada de baja | Archivo con una planilla por tema, generado por el superadministrador antes de anonimizar (RN-42) | CU-22, P-28 | 1.4.1.3 |
| 1.5.9.1 | Ingreso al portal y cambio de contraseña inicial | Ingreso con DNI en el portal de cada escuela, que se identifica por su código, con nombre, logo y colores, cambio obligatorio en el primer ingreso, compartir o enviar el acceso y restablecer la contraseña del tutor a su DNI (RN-44 a RN-47) | CU-01, P-35, P-26 | 1.4.2.2, 1.4.1.2 |
| 1.5.9.2 | Mis alumnos y deuda | Alumnos vinculados, datos y deuda separada en cuotas, eventos e indumentaria, solo lectura (RN-48, RN-60) | CU-02, P-23 | 1.5.9.1, 1.4.6.2 |
| 1.5.9.3 | Historial de pagos y recibos | Pagos con filtro por alumno y descarga del PDF de cada recibo | CU-03, CU-04, P-24, P-25 | 1.5.9.1, 1.4.6.3 |
| 1.5.9.4 | PWA instalable | Manifiesto, íconos, instalación en el dispositivo y aviso de que el portal necesita conexión | Sin CU ni pantallas | 1.5.9.1, 1.4.10.1 |
| 1.5.13.1 | Mensajes a los tutores | Escribir un mensaje, elegir alumnos por nombre, categoría o todos los activos, vista previa de los tutores sin repetir, cola de mails que respeta el cupo diario, botón de WhatsApp por tutor, historial con el estado de cada envío y la migración de sus tablas (RN-65 a RN-67) | CU-30, P-36, P-37 | 1.4.3.5, 1.4.2.2 |

### 1.6 Gestión del proyecto

| Código | Paquete de trabajo | Incluye | Casos de uso / pantallas | Depende de |
|---|---|---|---|---|
| 1.6.1.1 | Sprints | Planificación, revisión con la escuela piloto y retrospectiva de cada sprint de 2 semanas, y mantenimiento del tablero (ADR-010) | Sin CU ni pantallas | 1.1.1 |
| 1.6.2.1 | UAT de M1 | Prueba de aceptación del sitio público con la escuela piloto, con acta | Sin CU ni pantallas | 1.3.12.4, 1.1.2 |
| 1.6.2.2 | UAT de M2 | Prueba de aceptación de la administración, con medición de los pasos del pago (RNF-22) y acta | Sin CU ni pantallas | 1.4.6.1, 1.4.10.3, 1.1.2 |
| 1.6.2.3 | UAT de M3 | Prueba de aceptación del portal y de la instalación de la PWA, con acta | Sin CU ni pantallas | 1.5.9.4, 1.1.2 |
| 1.6.3.1 | Gestión de riesgos | Revisión de los [riesgos](riesgos.md) en cada retrospectiva y registro de los cambios | Sin CU ni pantallas | 1.6.1.1 |
| 1.6.4.1 | Consulta legal sobre datos personales | Inscripción de la base en el Registro Nacional, datos guardados fuera del país y tratamiento de datos de menores y de salud, consultados con un profesional | Sin CU ni pantallas | Ninguno |

## Diccionario de la EDT

### Criterio de terminado común

Todos los paquetes de trabajo se dan por terminados con la [definición de terminado](flujo-de-trabajo.md#definicion-de-terminado) del flujo de trabajo, que ADR-010 adopta con las pruebas de la historia pasando en la integración continua:

- El issue tiene criterios de aceptación cumplidos.
- La documentación afectada está actualizada.
- El PR fue revisado y los checks pasan.
- Las pruebas de la historia pasan en la integración continua.

### Entregables de infraestructura

| Código | Entregable verificable |
|---|---|
| 1.2.1.1 | La aplicación arranca en cada perfil y responde un chequeo de salud, y una prueba confirma que las fechas de negocio usan la hora de Argentina. |
| 1.2.1.2 | Las migraciones V1 a V9 se aplican en una base vacía con `gestion_owner`, y `gestion_app` solo tiene los permisos previstos. |
| 1.2.2.1 | La aplicación compila, abre en el navegador y redirige a cada zona según la sesión. |
| 1.2.2.2 | Una prueba ejecuta un pedido con CSRF y muestra un error 422 con el código de la regla. |
| 1.2.3.1 | Un PR con una prueba fallida o un hallazgo del análisis estático queda bloqueado. |
| 1.2.3.2 | La integración continua corre las pruebas de restricciones y de seguridad por filas, y falla si alguna no pasa. |
| 1.2.4.1 | Con un solo comando se levantan la base, el backend y el almacenamiento, y se aplican las migraciones. |
| 1.2.5.1 | Un registro de la comparación con los proveedores elegidos y la verificación contra ADR-013. |
| 1.2.5.2 | El sitio responde por HTTPS en el dominio propio y cada cambio fusionado en main se publica. |
| 1.2.5.3 | La aplicación y la API responden por HTTPS en el dominio propio y la cookie de sesión funciona entre ambos. |
| 1.2.6.1 | Existe un respaldo diario y un acta de la restauración de prueba mensual en una base aparte. |
| 1.2.7.1 | Un informe de la prueba de concepto muestra un pago cargado sin conexión que se envía una sola vez al volver la red. |
| 1.2.7.2 | Una prueba lanza pagos simultáneos y verifica que no hay recibos duplicados ni saltos en la numeración. |
| 1.2.8.1 | La barra y el menú se muestran según la zona y el rol, e indican el estado de la conexión. |
| 1.2.8.2 | Cada componente se ve en sus estados de carga, vacío y error, y el diálogo con motivo exige confirmar. |
| 1.2.8.3 | Una guía de estilo navegable con los componentes base, que respeta los colores de cada escuela. |
| 1.2.9.1 | Una falla provocada a propósito genera un aviso. |
| 1.2.9.2 | La guía se probó una vez y el resultado está anotado. |
| 1.2.9.3 | Un PR con una dependencia vulnerable queda bloqueado. |
| 1.2.9.4 | Cada sprint publicado tiene su tag y su sección en el CHANGELOG. |
| 1.2.9.5 | La publicación queda en rojo si la aplicación no abre. |
| 1.2.9.6 | Una contraseña muy conocida se rechaza con una explicación. |
| 1.2.9.7 | Sin el código no se abre la sesión. |
| 1.2.9.8 | Las pruebas de ataques pasan y el exceso de pedidos recibe un 429. |
| 1.2.9.9 | Un error informado por un usuario se encuentra en los registros. |
| 1.2.9.10 | El primer ingreso descarga menos, con las dos medidas anotadas. |
| 1.2.9.11 | Un informe muestra los tiempos medidos contra cada requisito. |
| 1.2.9.12 | La revisión automática y la manual de las pantallas principales pasan. |
| 1.2.9.13 | Un administrador nuevo hace las tareas diarias con el manual, sin ayuda. |

## Cobertura

| Elemento | Total | Con paquete | Sin paquete |
|---|---|---|---|
| Casos de uso (CU-01 a CU-30) | 30 | 30 | 0 |
| Pantallas (P-01 a P-37) | 37 | 37 | 0 |

Los casos de uso sin pantalla son CU-24 (paquete 1.4.5.6) y CU-25 (paquetes 1.4.1.5 y 1.4.4.3). Las pantallas del portal (P-23 a P-26 y P-35) y las de mensajes (P-36 y P-37) están en M3, y las demás en M2.

## Dudas

- **Exportación de datos de una escuela.** [La API](../05-arquitectura/api.md) la ubica en M3 (RN-42), aunque pertenece al módulo 1 y el resto de la baja de escuelas está en M2. Se dejó en M3 como paquete 1.5.1.1. Hay que confirmar que la anonimización (1.4.1.5) no necesita la exportación en M2.
- **PWA y funcionamiento sin conexión.** El service worker y la copia local se construyen en M2 (módulo 10), pero la instalación de la PWA es de M3. Se dejó el manifiesto y la instalación en 1.5.9.4. Conviene confirmar que no hace falta instalar la aplicación para la UAT de M2.
- **Ingreso del tutor.** CU-01 está en el módulo 2 de [modulos.md](../02-requisitos/modulos.md), pero su pantalla (P-35, P-26) es del portal. Se asignó a M3 junto con el módulo 9.
- **Plan de pruebas.** No existe un documento previo. El paquete 1.1.2 lo crea, y varios criterios de UAT dependen de él.
- **Migraciones V1 a V4.** El [modelo lógico](../04-modelo-de-datos/modelo-logico.md) describe V1 a V4 y el modelo físico V5 a V8. V9 solo se menciona en la API (código de escuela, restablecimiento de contraseña, origen de fila). No hay un documento que liste V9 completa.
