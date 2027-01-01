# Backend

API REST de SportGestor: Node.js 24, NestJS 12, Prisma 7 y PostgreSQL 16, desplegada en Vercel como una función ([ADR-016](../docs/adr/0016-backend-nestjs-en-vercel.md)). Hoy es el esqueleto: arranca, expone la salud, responde errores con Problem Details y trae el acceso a la base con la escuela fijada en cada transacción. La autenticación llega en el Sprint 3 ([roadmap](../docs/gestion/roadmap.md)).

## Requisitos

- **Node.js 24** (LTS) con npm.
- **Docker**, para la base local, las migraciones con Flyway y las pruebas de integración (Testcontainers levanta un `postgres:16`). En Windows, **Docker Desktop** con WSL 2 activado.

## Primeros pasos

Desde la raíz del repositorio:

1. Copiar los archivos de variables:
   - Linux y macOS: `cp .env.example .env` y `cp backend/.env.example backend/.env`
   - Windows: `copy .env.example .env` y `copy backend\.env.example backend\.env`
2. Levantar la base, aplicar las migraciones y el almacenamiento: `docker compose up -d`.
3. Instalar y arrancar el backend:

```bash
cd backend
npm install
npm run dev        # recompila solo al guardar
```

4. Comprobar que funciona: `http://localhost:3000/api/v1/salud` responde `{"estado":"UP"}`.

## Comandos

| Comando | Para qué |
|---|---|
| `npm run dev` | Arranca la API en modo desarrollo, leyendo `backend/.env`. |
| `npm test` | Pruebas unitarias. No necesitan base. |
| `npm run test:integracion` | Pruebas de integración. Levantan PostgreSQL 16 con Testcontainers, crean los usuarios y aplican las migraciones y los datos ficticios. |
| `npm run test:todo` | Todas las pruebas, con el informe de cobertura en `coverage/`. |
| `npm run lint` | Análisis estático con ESLint y reglas que usan los tipos. |
| `npm run typecheck` | Genera el cliente de Prisma y verifica los tipos. |
| `npm run build` | Compila a `dist/`. |
| `npm run contrato` | Vuelve a escribir `openapi.json`, el contrato de la API (ver más abajo). |
| `npm run prisma:leer-base` | Vuelve a leer el esquema de la base (ver más abajo). |

En GitHub los corre el workflow [`backend.yml`](../.github/workflows/backend.yml).

## Variables de entorno

Ninguna credencial ni dirección está en el repositorio. En desarrollo van en `backend/.env`, copiado de [`.env.example`](.env.example) (git lo ignora). En Vercel las escribe el flujo `publicar-api.yml` a partir de los secretos de GitHub ([publicación](../docs/05-arquitectura/publicacion.md)).

| Variable | Qué es |
|---|---|
| `ENTORNO` | `local`, `prueba` o `produccion`. |
| `DATABASE_URL` | Conexión como `gestion_app`, el usuario al que se le aplica la seguridad por filas. En Neon, la dirección del grupo de conexiones (con `-pooler`) y `?sslmode=require`. |
| `DATABASE_URL_DUENO` | Conexión como `gestion_owner`. Solo para `npm run prisma:leer-base`; el backend nunca la usa. |
| `REGISTRO_ABIERTO` | `si` o `no`. Permite que una escuela se registre sola (RN-41). Por defecto, `no`. |
| `PORT` | Puerto local. Por defecto, 3000. |

Si falta una variable o no es válida, la API no arranca y el error dice cuál es.

## Base de datos

- **El esquema lo crean solo las migraciones SQL** de [`db/migraciones`](db/migraciones), aplicadas con Flyway por línea de comandos como `gestion_owner` ([`scripts/migrar.sh`](scripts/migrar.sh)). Prisma no crea ni cambia tablas: nunca se usa `prisma migrate`. Los detalles están en [`db/README.md`](db/README.md).
- **El contrato sale del código.** Cada endpoint declara con un esquema de Zod lo que recibe (`@Body({ schema })`, que además lo valida) y lo que responde (`@ApiResponse({ standardSchema })`), y sus errores con `@ApiErrores`. Con eso se arma [`openapi.json`](openapi.json), de donde la aplicación web genera su cliente. Al cambiar un endpoint: `npm run contrato` acá y `npm run api:generar` en `frontend/app`. Una prueba falla si el archivo quedó viejo. En desarrollo, la página para ver y probar los endpoints está en `http://localhost:3000/api/v1/docs`.
- **CSRF en todos los pedidos que modifican datos** (ADR-011): lo exige `GuardiaCsrf` en toda la API, sin activarlo en cada endpoint.
- **Listados:** `esquemaDePaginacion` y `esquemaDePagina` (`src/comun/paginacion.ts`) resuelven `?pagina=0&tamano=50`, con 100 filas como máximo.
- **Prisma lee la base.** [`prisma/schema.prisma`](prisma/schema.prisma) se genera con `npm run prisma:leer-base` desde una base migrada, y no se edita a mano. Al agregar una migración, se aplica y se vuelve a leer la base. La integración continua falla si el esquema no coincide con las migraciones.
- **La escuela en cada transacción.** Las tablas con escuela se consultan solo con `baseDeDatos.enEscuela({ escuelaId, usuarioId }, (tx) => ...)`. Abre una transacción y fija la escuela y el usuario con `set_config(..., true)`, que dura solo esa transacción y funciona con el grupo de conexiones de Neon. Fuera de `enEscuela` la base no devuelve filas de esas tablas.
- **Pagos.** `POST /api/v1/pagos` registra una operación con sus pagos y recibos en una sola transacción, y es idempotente por el `operacionId` que genera el dispositivo. Los resultados de la prueba de concurrencia están en el [informe de pagos simultáneos](../docs/08-pruebas/informes/pagos-simultaneos.md).
- **Copia de la escuela.** `GET /api/v1/copia-escuela` ([ADR-012](../docs/adr/0012-sincronizacion-sin-conexion.md)) devuelve lo mínimo para cobrar sin conexión: la escuela, los alumnos activos con su categoría y grupo familiar y su deuda con saldo por concepto (`cuotas`, `evento` o `indumentaria`, de la vista `v_deuda`), y las formas de pago habilitadas. Nunca lleva datos de salud ni otros datos personales. Lee todo en una transacción con `enEscuela` y con cuatro consultas fijas, no una por alumno (ADR-015). Los ids de los alumnos viajan como texto y los de las formas de pago como número, igual que los acepta `POST /pagos`.
- **Auditoría.** Toda operación que cambia datos llama a `AuditoriaService.registrar(tx, autor, evento)` ([`auditoria/`](src/auditoria/auditoria.service.ts)) con la transacción de la operación: se guardan las dos o ninguna (ADR-008). El detalle no acepta credenciales, enlaces ni datos de salud. Las operaciones de la plataforma van con `escuelaId: null`.
- **Inicio de sesión** ([ADR-011](../docs/adr/0011-inicio-de-sesion.md), [`sesion/`](src/sesion/)). `POST /api/v1/sesion` verifica la contraseña (BCrypt), guarda la sesión en la tabla `sesion` y pone su identificador en una cookie; en la base queda solo el hash. Vence a los 30 minutos sin actividad, que se anota como mucho una vez por minuto, y siempre a las 8 horas. Las respuestas de un ingreso rechazado son iguales exista o no el mail.
- **Contraseñas** ([`contrasena/`](src/contrasena/)). El enlace por mail y el cambio propio cierran las sesiones que correspondan y anulan los enlaces pendientes. Pedir un enlace tarda siempre 1,5 segundos como mínimo, para que la demora no revele si el mail tiene cuenta.
- **Correo** ([`correo/`](src/correo/correo.service.ts)). Los mails salen con Resend. En desarrollo, sin `RESEND_API_KEY`, el mail se muestra en la consola con su enlace. A direcciones ficticias (`.test`) nunca se envía.
- **Archivos** ([`archivos/`](src/archivos/archivos.service.ts)). Los escudos y los aptos médicos van a un depósito privado compatible con S3 (`ARCHIVOS_*`). Los escudos los sirve la API; un apto médico se baja con un enlace firmado que vence en 5 minutos. Sin esas variables la API arranca igual y la carga responde 503. El tipo se controla por el contenido, no por la extensión.
- **Alta de escuelas** ([`plataforma/`](src/plataforma/)). Crea la escuela, su configuración inicial y su primer administrador en una transacción, y recién después envía la invitación: si el mail falla, la escuela queda creada y el administrador puede usar "Olvidé mi contraseña".
- **Registro de una escuela** ([`registro/`](src/registro/)). Es público y responde siempre igual, con una demora mínima, exista o no el mail. Usa la misma alta que la plataforma.
- **Modo soporte** ([`plataforma/soporte.service.ts`](src/plataforma/soporte.service.ts)). El superadministrador entra a una escuela con una sesión que solo admite `GET`. Lo que se permite además se marca con `@PermitidoEnSoporte()`. La hora de salida la anota la base al borrarse la sesión (V12). Un controlador con datos de salud lleva `@ProhibidoEnSoporte()`, que rechaza también las consultas (RNF-10).
- **Tareas programadas** ([`tareas/`](src/tareas/)). Las llama GitHub Actions todos los días con `Authorization: Bearer` y la clave `TAREAS_CLAVE`, sin sesión ni token CSRF. Tienen que poder repetirse sin efectos y responder solo cantidades.
- **Alumnos y tutores** ([`alumnos/`](src/alumnos/), [`tutores/`](src/tutores/)). Los listados buscan en la base con `contiene()` ([`comun/busqueda.ts`](src/comun/busqueda.ts)): todas las palabras, en cualquier orden y sin distinguir acentos. Los tutores vienen en la misma consulta, no en una por alumno (ADR-015). Los cambios de la familia toman las filas antes de controlar las reglas, para que dos pedidos a la vez no dejen a un alumno sin tutores ni un grupo partido. El alta crea el alumno, su permanencia, sus tutores y su grupo en una sola transacción.
- **Preinscripciones** ([`preinscripciones/`](src/preinscripciones/)). La planilla de cada escuela se lee con la cuenta de servicio de `GOOGLE_CUENTA_DE_SERVICIO`, con permiso de solo lectura. `respuestas.ts` reconoce las preguntas por su título ([lista](../docs/05-arquitectura/formulario-de-preinscripcion.md)) y controla cada fila con el mismo esquema que la corrección. Google se consulta fuera de la transacción. Aprobar (`resolucion.service.ts`) reúne en una sola transacción lo mismo que usan el alta, la reactivación, la familia y la salud, con la preinscripción tomada. La auditoría dice quién corrigió, sin los datos, que se tienen que poder borrar (RN-27).
- **Acceso.** `GuardiaDeSesion` vale para todos los endpoints: **si no indican nada, exigen un administrador con una escuela activa**. Las excepciones se marcan con `@SinSesion()`, `@CualquierSesion()` o `@SoloRol('superadmin')`. La escuela y el usuario llegan con `@Contexto()`, nunca en los datos del pedido.

Para aplicar las migraciones en un servidor (por ejemplo, Neon) se usa la conexión directa, sin `-pooler`:

```bash
FLYWAY_URL="jdbc:postgresql://<servidor>/gestion?sslmode=require" FLYWAY_USER=gestion_owner FLYWAY_PASSWORD=... \
  backend/scripts/migrar.sh
```

## Entorno local con Docker

[`compose.yaml`](../compose.yaml), en la raíz del repositorio, levanta lo que el backend necesita. El backend corre con Node en tu máquina.

| Servicio | Qué es | Puerto en tu máquina |
|---|---|---|
| `base` | PostgreSQL 16 con la base `gestion`. La primera vez crea `gestion_owner` y `gestion_app` con [`scripts/crear-usuarios.sql`](scripts/crear-usuarios.sql). | `5432` |
| `migraciones` | Flyway: aplica las migraciones y los datos ficticios V100, y termina. | — |
| `almacenamiento` | Almacenamiento compatible con S3 (SeaweedFS) con el bucket `gestion-archivos`. El backend todavía no lo usa: llega en el Sprint 3. | `8333` |

| Comando | Para qué |
|---|---|
| `docker compose ps -a` | Ver el estado de los servicios. `migraciones` termina con código 0 cuando aplicó todo. |
| `docker compose logs migraciones` | Ver qué migraciones aplicó Flyway. |
| `docker compose up -d migraciones` | Aplicar una migración nueva. |
| `docker compose down` | Apagar el entorno conservando los datos. |
| `docker compose down -v` | Apagar y **borrar** los datos. La próxima vez se crea una base nueva. |

Notas:

- Los puertos se publican solo en `127.0.0.1`: no quedan visibles para otras máquinas de la red.
- Los usuarios de la base se crean solo cuando el volumen está vacío. Si cambiás las contraseñas en `.env` con datos ya creados, hay que correr `docker compose down -v`.
- Si un puerto ya está ocupado, cambialo en `.env` con `BASE_PUERTO` o `S3_PUERTO`, y también en `backend/.env`.
- **Por qué SeaweedFS.** MinIO dejó de publicar imágenes Docker de su edición comunitaria en 2025. SeaweedFS tiene licencia Apache 2.0 y una imagen oficial, y con `weed mini` levanta un S3 completo.
- Las claves de los `.env.example` son solo para desarrollo.

## Convenciones del esqueleto

- **Hora.** El servidor trabaja en UTC. La fecha del negocio sale de `RelojDeNegocio.hoy()`, con la zona `America/Argentina/Buenos_Aires` (RNF-24). No se usa `new Date()` suelto para fechas del negocio.
- **Errores.** Problem Details (RFC 9457, `application/problem+json`) con títulos en español. Una regla de negocio no cumplida se lanza con `new ReglaDeNegocioError(codigo, mensaje)` y se responde 422 con la propiedad `codigo`. Un error inesperado responde 500 sin mostrar detalles internos.
- **Rutas.** Todas bajo `/api/v1` (ADR-014). `GET /api/v1/salud` consulta la base y responde `{"estado":"UP"}`.
- **Tareas programadas.** No hay procesos en segundo plano: cada tarea será una ruta protegida con un secreto, que GitHub Actions llama según un horario (ADR-016).

## Estructura

El código se organiza por módulo de negocio, no por capas técnicas.

```
src/
  main.ts                    punto de entrada (Vercel lo detecta solo)
  app.module.ts              módulo raíz
  configurar-aplicacion.ts   prefijo /api/v1 y filtro de errores
  comun/                     configuración, base de datos, reloj de negocio, cookies y errores
  auditoria/                 quién hizo cada operación, cuándo y qué cambió
  pagos/                     registro de pagos (POST /pagos)
  sincronizacion/            copia de la escuela para uso sin conexión (GET /copia-escuela)
  salud/                     salud de la API
  sesion/                    inicio de sesión, escuela activa y control de acceso
  generado/                  cliente de Prisma (se genera; git lo ignora)
test/
  unitarias/                 sin base
  integracion/               con PostgreSQL 16 en Testcontainers
prisma/schema.prisma         modelo leído de la base
db/
  migraciones/               V1 a V18, en SQL
  datos-prueba/              datos ficticios (V100), solo local y pruebas
  pruebas/                   pruebas SQL de la base y datos de volumen
scripts/                     usuarios de la base, migraciones, pruebas SQL y lectura del esquema
```
