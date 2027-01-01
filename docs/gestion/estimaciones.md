# Estimaciones

Estimación de los paquetes de trabajo de la [EDT](edt.md). Es la estimación inicial: se ajusta con la velocidad real de los primeros sprints ([ADR-010](../adr/0010-modelo-de-desarrollo.md)).

## Supuestos

- **Forma de trabajo.** La arquitectura y las decisiones se tomaron en conjunto, paso a paso. La construcción se delega: el código, las pruebas y la documentación de cada paquete los prepara un equipo asistido, y Marina define, revisa cada PR, prueba y aprueba. Por eso **el límite del ritmo es el tiempo de revisión y decisión de Marina**, no el de escribir código.
- **Capacidad de Marina:** 3 horas por día de lunes a viernes, es decir **15 horas por semana** y **30 horas por sprint** de 2 semanas.
- **Escala de puntos:** 1, 2, 3, 5 y 8 ([flujo de trabajo](flujo-de-trabajo.md)). Los puntos miden el tamaño y la complejidad de cada paquete, no las horas, así que sirven para cualquier forma de trabajo. Un paquete de más de 8 puntos se divide.
- **Horas de Marina por punto:** **0,75 horas** como valor más probable (revisar el PR, probar la funcionalidad y resolver dudas), entre 0,5 y 1,25 horas.
- **Tareas que solo puede hacer Marina,** con horas fijas: elegir los proveedores y crear las cuentas (6 h), definir el estilo visual antes del frontend (3 h), dar acceso a la planilla de preinscripciones (2 h) y cada prueba de aceptación (UAT) con la escuela piloto (6 h por hito).
- **Gestión:** la planificación y la revisión de cada sprint y la revisión de riesgos (paquetes 1.6) se cubren con una reserva del **10 %** de las horas.

## Puntos por paquete


### 1.1 M0 Documentación base

| Código | Paquete | Puntos |
|---|---|---|
| 1.1.1 | EDT y estimaciones | 2 |
| 1.1.2 | Plan de pruebas | 3 |

### 1.2 Infraestructura

| Código | Paquete | Puntos | Hito |
|---|---|---|---|
| 1.2.1.1 | Esqueleto del backend | 3 | M2 |
| 1.2.1.2 | Migraciones Flyway y usuarios de la base | 2 | M2 |
| 1.2.2.1 | Esqueleto del frontend | 3 | M1 |
| 1.2.2.2 | Cliente de la API | 3 | M2 |
| 1.2.3.1 | Integración continua del código | 3 | M2 |
| 1.2.3.2 | Integración continua de la base | 2 | M2 |
| 1.2.4.1 | Entorno local con Docker Compose | 2 | M2 |
| 1.2.5.1 | Elección de proveedores | 1 | M1 |
| 1.2.5.2 | Dominio, HTTPS y publicación del sitio | 2 | M1 |
| 1.2.5.3 | Despliegue del backend y la base | 3 | M2 |
| 1.2.6.1 | Respaldos y restauración de prueba | 2 | M2 |
| 1.2.7.1 | Prueba de concepto de pagos sin conexión | 8 | M2 |
| 1.2.7.2 | Prueba de concepto de pagos simultáneos | 5 | M2 |
| 1.2.8.1 | Barra superior y menú | 5 | M2 |
| 1.2.8.2 | Diálogos, errores y estados | 2 | M2 |
| 1.2.8.3 | Guía de estilo | 3 | M2 |
| 1.2.9.1 | Aviso si se cae la aplicación o la API | 2 | M2 |
| 1.2.9.2 | Guía de incidentes y vuelta a la versión anterior | 1 | M2 |
| 1.2.9.3 | Revisar las dependencias de la aplicación y de los sitios | 1 | M2 |
| 1.2.9.4 | Marcar las versiones publicadas | 1 | M2 |
| 1.2.9.5 | Comprobar la aplicación después de publicarla | 1 | M2 |
| 1.2.9.6 | Rechazar contraseñas muy conocidas | 1 | M2 |
| 1.2.9.7 | Segundo factor para administradores | 5 | M2 |
| 1.2.9.8 | Límite de pedidos y pruebas de ataques | 3 | M2 |
| 1.2.9.9 | Identificador por pedido y medidas básicas | 2 | M2 |
| 1.2.9.10 | Cargar cada pantalla al abrirla | 1 | M2 |
| 1.2.9.11 | Prueba de carga | 3 | M2 |
| 1.2.9.12 | Accesibilidad WCAG 2.2 | 2 | M2 |
| 1.2.9.13 | Manual de uso y rutina de mantenimiento | 3 | M2 |

### 1.3 M1 Sitio público

| Código | Paquete | Puntos |
|---|---|---|
| 1.3.12.1 | Plantilla del sitio | 3 |
| 1.3.12.2 | Secciones de contenido | 3 |
| 1.3.12.3 | Contacto, ubicación e inscripción | 2 |
| 1.3.12.4 | Sitio de Rojas FC y publicación | 3 |

### 1.4 M2 Administración

| Código | Paquete | Puntos |
|---|---|---|
| 1.4.11.1 | Registro de auditoría | 3 |
| 1.4.2.1 | Inicio de sesión y elección de escuela | 5 |
| 1.4.2.2 | Contraseña olvidada y cambio de contraseña | 5 |
| 1.4.2.3 | Gestión de administradores | 3 |
| 1.4.2.4 | Modo soporte | 3 |
| 1.4.1.1 | Datos, colores y logo de la escuela | 3 |
| 1.4.1.2 | Reglas de cobro, disciplinas y formas de pago | 3 |
| 1.4.1.3 | Escuelas desde la plataforma | 3 |
| 1.4.1.4 | Registro de escuela y verificación de mail | 3 |
| 1.4.1.5 | Tarea programada de anonimización de escuelas | 3 |
| 1.4.3.1 | Listado y búsqueda de alumnos | 3 |
| 1.4.3.2 | Alta directa de alumno | 5 |
| 1.4.3.3 | Ficha del alumno, baja y reactivación | 5 |
| 1.4.3.4 | Datos de salud y apto médico | 3 |
| 1.4.3.5 | Tutores y grupo familiar | 5 |
| 1.4.4.1 | Importación y revisión de preinscripciones | 8 |
| 1.4.4.2 | Aprobación y rechazo | 5 |
| 1.4.4.3 | Tarea programada de borrado de rechazadas | 1 |
| 1.4.5.1 | Monto de la cuota | 2 |
| 1.4.5.2 | Apertura del mes | 8 |
| 1.4.5.3 | Anulación de la apertura y mes sin cobro | 3 |
| 1.4.5.4 | Cuotas y ajustes | 3 |
| 1.4.5.5 | Condonación y anulación de recargos | 2 |
| 1.4.5.6 | Tarea programada de recargos | 5 |
| 1.4.6.1 | Registrar un pago | 8 |
| 1.4.6.2 | Deuda y pagos en la ficha del alumno | 3 |
| 1.4.6.3 | Recibos | 5 |
| 1.4.6.4 | Anulación de pagos y recibos | 5 |
| 1.4.6.5 | Devoluciones de saldo a favor | 3 |
| 1.4.7.1 | Eventos | 2 |
| 1.4.7.2 | Inscripciones a eventos | 3 |
| 1.4.7.3 | Pedidos de indumentaria | 3 |
| 1.4.8.1 | Dashboard | 3 |
| 1.4.8.2 | Reportes de alumnos y deudores | 5 |
| 1.4.8.3 | Reportes de recaudación y de altas y bajas | 5 |
| 1.4.8.4 | Participantes de eventos y pedidos de indumentaria | 3 |
| 1.4.10.1 | Copia local de la escuela | 5 |
| 1.4.10.2 | Pago sin conexión y bandeja de pendientes | 8 |
| 1.4.10.3 | Operaciones en espera | 3 |

### 1.5 M3 Portal y mensajes a familias

| Código | Paquete | Puntos |
|---|---|---|
| 1.5.1.1 | Exportación de datos de una escuela dada de baja | 3 |
| 1.5.9.1 | Ingreso al portal y cambio de contraseña inicial | 3 |
| 1.5.9.2 | Mis alumnos y deuda | 3 |
| 1.5.9.3 | Historial de pagos y recibos | 2 |
| 1.5.9.4 | PWA instalable | 2 |
| 1.5.13.1 | Mensajes a los tutores | 8 |

La infraestructura se reparte entre los hitos: el esqueleto del frontend, la elección de proveedores y la publicación del sitio se hacen en M1, y el resto, incluido el despliegue del backend y la base, al empezar M2.

## Estimación PERT de los paquetes con más incertidumbre

Para estos paquetes se estimó cuánto llevaría construirlos a mano, en horas. Indican dónde está el riesgo técnico: son los que conviene revisar con más cuidado y los primeros candidatos a retrasarse. Horas esperadas E = (O + 4M + P) / 6 y desvío σ = (P - O) / 6.

| Código | Paquete | Optimista | Más probable | Pesimista | Esperado | Desvío | Por qué es incierto |
|---|---|---|---|---|---|---|---|
| 1.2.7.1 | Prueba de concepto de pagos sin conexión | 12 h | 20 h | 40 h | 22,0 h | 4,7 h | Primera vez con service worker y almacenamiento local; el comportamiento varía entre navegadores, sobre todo en iPhone. |
| 1.2.7.2 | Prueba de concepto de pagos simultáneos | 6 h | 10 h | 20 h | 11,0 h | 2,3 h | Las pruebas de concurrencia son difíciles de reproducir. |
| 1.2.5.3 | Despliegue del backend y la base | 6 h | 12 h | 30 h | 14,0 h | 4,0 h | Depende del proveedor que se elija, y en el Trabajo Final hubo sorpresas con el correo. |
| 1.4.2.1 | Inicio de sesión y elección de escuela | 8 h | 12 h | 24 h | 13,3 h | 2,7 h | Fijar la escuela activa de la seguridad por filas en cada transacción, con Prisma y el grupo de conexiones de Neon, es nuevo. |
| 1.4.4.1 | Importación y revisión de preinscripciones | 8 h | 16 h | 36 h | 18,0 h | 4,7 h | Depende del acceso a la planilla de Google y del formato de sus respuestas. |
| 1.4.6.3 | Recibos | 6 h | 12 h | 24 h | 13,0 h | 3,0 h | Generar el PDF con acentos, logo y formato (riesgo R-12), con una librería sin navegador que entre en una función de Vercel. |
| 1.4.10.2 | Pago sin conexión y bandeja de pendientes | 12 h | 20 h | 40 h | 22,0 h | 4,7 h | Estados de la bandeja, reenvío ordenado y casos de error al volver la conexión. |

En conjunto suman **113 horas esperadas**, con un desvío de 10 horas: con un 95 % de confianza, entre 93 y 134 horas.

## Totales por hito

Horas de Marina con el valor más probable (0,75 horas por punto):

| Hito | Puntos | Revisión y prueba | Tareas propias | Total con gestión | Semanas |
|---|---|---|---|---|---|
| M0 | 5 | 4 | 0 | 4 | 0,3 |
| M1 | 17 | 13 | 12 | 27 | 1,8 |
| M2 | 225 | 169 | 14 | 201 | 13,4 |
| M3 | 21 | 16 | 6 | 24 | 1,6 |
| **Total** | **268** | **202** | **32** | **256** | **17,1** |

La v1.0 completa lleva unas **17 semanas**, unos 4 meses, sin contar vacaciones ni feriados. Con los extremos del rango, entre **12 semanas** (0,5 horas por punto) y **27 semanas** (1,25 horas por punto).

El 08/12/2026 se sumó el paquete 1.5.13.1 (mensajes a los tutores, 8 puntos) en M3: el total pasó de 233 a 241 puntos.

El 24/12/2026, al planificar el Sprint 3, la barra y el menú (1.2.8.1) pasaron de 3 a 5 puntos, porque se sumaron el color y el escudo de cada escuela, y los diálogos y estados (1.2.8.2) de 3 a 2, porque la guía de estilo ya resolvió una parte. El total pasó a 242 puntos.

Al cerrar el Sprint 3, el 27/12/2026, la velocidad fue de 38 puntos, igual a lo planificado. La dedicación fue de 1 a 2 horas por día, menos que las 3 previstas ([minuta](minutas/2026-12-27-cierre-sprint-3.md)).

Al cerrar el Sprint 4, el 29/12/2026, la velocidad fue otra vez de 38 puntos, con unas 2 horas por día ([minuta](minutas/2026-12-29-cierre-sprint-4.md)).

El 29/12/2026, al comparar el proyecto con la guía general para comenzar proyectos, se sumaron 13 paquetes de seguridad y operación (1.2.9, 26 puntos) y la consulta legal (1.6.4.1, unas 3 horas de Marina). El total pasó a 268 puntos. El calendario no cambia, porque entran en los sprints 5 a 7 sin superar los 38 puntos.

Al cerrar el Sprint 5, el 1/1/2027, la velocidad fue de 37 puntos sobre 38 ([minuta](minutas/2027-01-01-cierre-sprint-5.md)).

Como referencia, la misma v1.0 desarrollada a mano por una sola persona, a 2,5 horas por punto, llevaría unas 43 semanas. Esa equivalencia sale de comparar los puntos de los paquetes con estimación PERT con sus horas esperadas.

## Cómo se ajusta

- Al cerrar cada sprint se registra la velocidad (puntos terminados) y se recalcula la fecha de cada hito.
- Después de los primeros tres sprints, las horas de Marina por punto se reemplazan por las reales, medidas en la revisión de cada PR.
- Si la velocidad queda por debajo de lo estimado, se protegen primero los módulos de prioridad alta ([módulos](../02-requisitos/modulos.md)).
