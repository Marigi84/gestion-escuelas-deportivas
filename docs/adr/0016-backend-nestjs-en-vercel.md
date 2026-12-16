# ADR-016: Backend en NestJS con Prisma, desplegado en Vercel

- **Estado:** Propuesta
- **Fecha:** 2026-12-16
- **Modifica:** [ADR-007](0007-stack-tecnologico.md) (fila del backend y migraciones), [ADR-013](0013-archivos-y-despliegue.md) (despliegue del backend) y [ADR-015](0015-estrategia-de-rendimiento.md) (reglas del backend)

## Contexto

- [ADR-007](0007-stack-tecnologico.md) eligió Java con Spring Boot para el backend, en parte para aprovechar la experiencia del Trabajo Final. En `main` ya hay un esqueleto de Spring Boot con Flyway, Docker Compose e integración continua (Sprint 2).
- Un backend en Java necesita un servidor encendido todo el tiempo. Las opciones evaluadas cuestan entre USD 7 y 25 por mes ([proveedores](../05-arquitectura/proveedores.md)). Las gratuitas se apagan sin uso y Java tarda casi un minuto en volver a arrancar (R-14).
- Mientras ninguna escuela pague la suscripción de SportGestor, el objetivo es que la infraestructura cueste USD 0 (restricción C-02).
- El frontend ya está en TypeScript (`frontend/app`). Un solo lenguaje en todo el proyecto simplifica el mantenimiento, que hace una sola persona (C-01, R-15).
- Hay decisiones tomadas que no dependen del lenguaje y se mantienen: sesiones guardadas en el servidor ([ADR-011](0011-inicio-de-sesion.md)), seguridad por filas con la escuela fijada en cada transacción ([ADR-006](0006-aislamiento-multiescuela.md)), migraciones en SQL V1 a V9 ([modelo físico](../04-modelo-de-datos/modelo-fisico.md)), convenciones de la API ([ADR-014](0014-convenciones-de-la-api.md)) y archivos en un almacenamiento compatible con S3 ([ADR-013](0013-archivos-y-despliegue.md)).

## Decisión

El backend se escribe en **TypeScript con NestJS** y se despliega en **Vercel** como una función serverless. El frontend, la base y el resto de las decisiones de arquitectura no cambian.

### Stack

| Capa | Antes (ADR-007) | Ahora |
|---|---|---|
| Frontend | React + TypeScript + Vite, PWA | Sin cambios |
| Backend | Java + Spring Boot + Spring Data JPA | **Node.js (versión LTS vigente) + NestJS**, API REST |
| Acceso a datos | Spring Data JPA (Hibernate) | **Prisma**, solo para consultar y modificar datos. No crea ni cambia tablas. |
| Migraciones | Flyway dentro del backend | **Flyway por línea de comandos**, con los mismos archivos `V1`… en SQL. Las aplica la integración continua con el usuario `gestion_owner`. |
| Validación | Bean Validation | DTO con `class-validator`, y Zod para los datos que llegan de fuera de la API (por ejemplo, la importación de preinscripciones) |
| Sesiones | Spring Session en PostgreSQL | **Tabla de sesiones propia** en PostgreSQL, creada con una migración. Mismas reglas de ADR-011. |
| Contraseñas | BCrypt | BCrypt con factor de costo 10 o más, el mismo formato. Los usuarios de demostración no cambian. |
| CSRF | Token de Spring Security | Token CSRF propio, enviado en un encabezado en los pedidos que modifican datos, además de SameSite=Lax |
| Documentación de la API | OpenAPI | OpenAPI con `@nestjs/swagger` |
| Recibos en PDF | Librería Java | **Librería de PDF que no usa navegador** (por ejemplo, pdfkit o pdfmake), con fuentes incluidas para los acentos (R-12) |
| Pruebas | JUnit + Testcontainers | Vitest o Jest + Testcontainers para Node, contra PostgreSQL 16 real |
| Desarrollo local | Docker Compose con el backend en un contenedor | Docker Compose solo para PostgreSQL y el almacenamiento S3. El backend corre con Node. |

### Lo que no cambia

- **Sesiones en el servidor, no JWT** ([ADR-011](0011-inicio-de-sesion.md)): cookie HttpOnly, Secure y SameSite=Lax con un identificador al azar, 30 minutos sin actividad y 8 horas como máximo, revocables al instante. Una función serverless no cambia el motivo de la decisión: la sesión tiene que poder cortarse en el momento.
- **Seguridad por filas** ([ADR-006](0006-aislamiento-multiescuela.md)). Cada pedido abre una transacción y fija la escuela y el usuario con `set_config('app.escuela_id', …, true)` y `set_config('app.usuario_id', …, true)`. Con el valor `true` el dato dura solo esa transacción, así que funciona con el grupo de conexiones compartido de Neon. Nunca se usa `SET` sin `LOCAL`. El backend se conecta con `gestion_app`, que no puede saltear la seguridad por filas.
- **El esquema sale solo de las migraciones SQL** (RNF-28). El modelo de Prisma se genera leyendo la base (`prisma db pull`), nunca al revés.
- Convenciones de la API, archivos, hora de Argentina para las fechas de negocio (RNF-24) y estrategia de rendimiento: mismas reglas, con las herramientas de Node.

### Despliegue

| Pieza | Dónde | Plan |
|---|---|---|
| Aplicación web (PWA) | Cloudflare Pages, como el sitio público | Gratis, permite uso comercial |
| API | Vercel, como una sola función, en `api.sportgestor.com.ar`, en la región más cercana a la base | Hobby (gratis) |
| Base | Neon, PostgreSQL 16, región San Pablo, conectando por su grupo de conexiones (pooler) | Gratis |
| Correo | Resend | Gratis |
| Archivos | Almacenamiento compatible con S3 ([proveedores](../05-arquitectura/proveedores.md)) | Gratis hasta 10 GB |
| Tareas programadas | GitHub Actions llama, con un secreto, a rutas protegidas de la API (por ejemplo, los mails que quedaron para el día siguiente, la anonimización y el respaldo semanal) | Gratis |

- La aplicación y la API siguen compartiendo el dominio `sportgestor.com.ar`, así que la cookie de sesión funciona igual (ADR-013).
- **Cuándo pasar a un plan pago.** A Vercel Pro (unos USD 20 por mes) cuando alguna escuela pague la suscripción de SportGestor o cuando el uso se acerque a los límites del plan gratuito. Las cuotas que cobra una escuela a sus familias no cuentan como pago a SportGestor. Lo mismo vale para Neon: plan pago antes de la UAT de marzo si hace falta la recuperación a un momento dado de 7 días.

## Alternativas consideradas

- **Seguir con Spring Boot.** Aprovecha el esqueleto que ya está en `main`, la experiencia del Trabajo Final y suma un perfil Java al portafolio. Pero necesita un servidor siempre encendido (USD 7 a 25 por mes), o aceptar que la app tarde casi un minuto en responder después de estar sin uso.
- **JWT con Passport,** como sugería la propuesta inicial. Es lo más común en NestJS, pero un token no se puede cortar antes de que venza sin guardar una lista de bloqueados en el servidor. Se descarta por los mismos motivos que en ADR-011.
- **Prisma también para las migraciones** (`prisma migrate`). Generaría el esquema desde el modelo de Prisma, que no expresa seguridad por filas, restricciones de exclusión con `btree_gist`, índices parciales ni permisos por usuario. Habría que reescribir V1 a V9. Se descarta.
- **Supabase en lugar de Neon.** Trae autenticación, almacenamiento y una API propia que no se usan, y el plan gratuito se pausa a los 7 días sin uso.
- **Frontend también en Vercel.** Es posible, pero Cloudflare Pages ya está configurado para los sitios, es gratis y permite uso comercial.
- **Un servidor Node siempre encendido** (Render, Fly.io). Evita los límites de una función, pero vuelve a costar dinero por mes, que es lo que se busca evitar.

## Consecuencias

- **Costo USD 0 por mes** hasta que haya ingresos, y un solo lenguaje (TypeScript) en frontend, backend y pruebas.
- **El arranque en frío baja** de casi un minuto a uno o dos segundos en el primer pedido después de un rato sin uso. La base de Neon gratuita también se suspende y despierta en menos de un segundo. R-14 sigue abierto, con menos impacto.
- **Se reemplaza el esqueleto de Spring Boot** y su integración continua. Las migraciones V1 a V9, las pruebas de la base y la integración continua de la base se mantienen.
- **No se reutiliza código del backend del Trabajo Final,** que es Java. Sigue sirviendo como referencia de reglas, pantallas y casos de prueba ([ADR-005](0005-desarrollo-desde-cero.md)).
- **Límites de una función:** hasta 5 minutos por pedido y sin procesos en segundo plano. Las tareas largas o periódicas se parten en tandas y se disparan desde GitHub Actions.
- **PDF sin navegador:** el recibo se arma con una librería de PDF en lugar de convertir una página HTML. Es más liviano y entra en una función, pero el diseño se dibuja por código.
- **Dependencia de Vercel:** baja. La API es una aplicación NestJS común, que puede correr en cualquier servidor Node o contenedor si hace falta cambiar de proveedor.
- **Condiciones del plan Hobby:** Vercel lo define como de uso no comercial. Mientras SportGestor no cobre, se usa Hobby. El riesgo de que Vercel lo considere uso comercial antes de tiempo se registra en [riesgos](../gestion/riesgos.md), con la contingencia de pasar a Pro.
- **Portafolio:** el proyecto muestra Node y TypeScript en lugar de Java. El Trabajo Final queda como muestra de Spring Boot.
- **Pendientes:** actualizar los documentos que nombran Spring Boot (stack, ADR-013, ADR-015, proveedores, plan de pruebas, riesgos, EDT y estimaciones, Sprint 2), reemplazar el esqueleto y la integración continua, y ajustar los issues del Sprint 2.
