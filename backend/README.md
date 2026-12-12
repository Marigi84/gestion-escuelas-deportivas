# Backend

API REST de SportGestor: Java 25, Spring Boot 4.2, Spring Data JPA, PostgreSQL 16 y Flyway ([ADR-007](../docs/adr/0007-stack-tecnologico.md)). Hoy es el esqueleto: arranca, aplica las migraciones, expone la salud y responde errores con Problem Details. La autenticación llega en el Sprint 3 ([roadmap](../docs/gestion/roadmap.md)).

## Requisitos

- **JDK 25** (por ejemplo Temurin 25).
- **Docker**, para las pruebas de integración (Testcontainers levanta un `postgres:16`).
- Maven no hace falta instalarlo: se usa el Maven Wrapper. En Linux y macOS, `./mvnw`; en Windows, `mvnw.cmd`.

## Pruebas

Desde la carpeta `backend/`:

```bash
./mvnw verify        # Windows: mvnw.cmd verify
```

- `verify` también corre el análisis estático: el compilador con `-Xlint:all -Werror` (cualquier advertencia falla) y [SpotBugs](https://spotbugs.github.io/) con umbral medio. En GitHub lo ejecuta el workflow [`backend.yml`](../.github/workflows/backend.yml), que además verifica que la imagen Docker no corra como root.
- Las pruebas `*Test` son unitarias y no necesitan base de datos.
- Las pruebas `*IT` son de integración: levantan PostgreSQL 16 con Testcontainers, crean los usuarios con [`scripts/crear-usuarios.sql`](scripts/crear-usuarios.sql), arrancan Spring con el perfil `prueba` y verifican las migraciones, los permisos de `gestion_app`, la salud y el UTF-8.

## Perfiles

| Perfil | Uso | Flyway carga |
|---|---|---|
| `local` | Desarrollo en la máquina de cada persona. Lee las variables también de un archivo `.env`. | `db/migration` y `db/datos-prueba` (V100) |
| `prueba` | Pruebas automáticas con Testcontainers. | `db/migration` y `db/datos-prueba` (V100) |
| `produccion` | Servidor real. | Solo `db/migration` |

El perfil se elige con `SPRING_PROFILES_ACTIVE`. No hay perfil por defecto: sin perfil o sin alguna variable, la aplicación no arranca y lo dice en el error.

## Variables de entorno

Ninguna credencial ni dirección está en el repositorio. Para desarrollo local se copia [`.env.example`](.env.example) a `.env` (git lo ignora) y se ajusta.

| Variable | Qué es |
|---|---|
| `DB_URL` | Dirección JDBC de la base, por ejemplo `jdbc:postgresql://localhost:5432/gestion`. |
| `DB_APP_USER` | Usuario con el que la aplicación consulta la base: `gestion_app`. |
| `DB_APP_PASSWORD` | Contraseña de `gestion_app`. |
| `DB_OWNER_USER` | Usuario con el que Flyway migra: `gestion_owner`. |
| `DB_OWNER_PASSWORD` | Contraseña de `gestion_owner`. |
| `SPRING_PROFILES_ACTIVE` | `local`, `prueba` o `produccion`. |

Antes de la primera migración hay que crear esos dos usuarios una vez por servidor con [`scripts/crear-usuarios.sql`](scripts/crear-usuarios.sql). Los detalles están en [`src/main/resources/db/README.md`](src/main/resources/db/README.md).

Para correr la aplicación a mano (con una base ya preparada y el `.env` completo):

```bash
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
```

El entorno completo con un solo comando está en la sección siguiente.

## Entorno local con Docker

Con [Docker Compose](../compose.yaml), en la raíz del repositorio, se levanta todo el entorno de desarrollo sin instalar PostgreSQL ni el JDK: la base, el almacenamiento de archivos y el backend. Solo hace falta Docker (en Windows, **Docker Desktop** con WSL 2 activado).

| Servicio | Qué es | Puerto en tu máquina |
|---|---|---|
| `base` | PostgreSQL 16 con la base `gestion`. La primera vez crea `gestion_owner` y `gestion_app` ejecutando [`scripts/crear-usuarios.sql`](scripts/crear-usuarios.sql) (el mismo script de siempre, vía [`scripts/docker/iniciar-base.sh`](scripts/docker/iniciar-base.sh)). | `5432` |
| `almacenamiento` | Almacenamiento compatible con S3 (SeaweedFS) con el bucket `gestion-archivos` ya creado. El backend todavía no lo usa: llega en el Sprint 3. | `8333` |
| `backend` | Esta aplicación, construida con el [`Dockerfile`](Dockerfile) y el perfil `local`. Flyway aplica V1 a V9 y los datos ficticios V100. | `8080` |

Los puertos se publican solo en `127.0.0.1`: no quedan visibles para otras máquinas de la red.

**Pasos** (desde la raíz del repositorio):

1. Copiar el archivo de variables:
   - Linux y macOS: `cp .env.example .env`
   - Windows (PowerShell o CMD): `copy .env.example .env`
2. Levantar el entorno: `docker compose up -d --build` (la primera vez tarda unos minutos porque descarga imágenes y dependencias).
3. Comprobar que funciona: `curl http://localhost:8080/actuator/health` debe responder `{"status":"UP"...}`. En Windows con PowerShell se puede usar `curl.exe` o abrir esa dirección en el navegador.

**Comandos útiles**

| Comando | Para qué |
|---|---|
| `docker compose ps` | Ver el estado y la salud de los servicios. |
| `docker compose logs -f backend` | Seguir los registros del backend. |
| `docker compose up -d --build backend` | Reconstruir y reiniciar solo el backend después de cambiar código. |
| `docker compose down` | Apagar el entorno conservando los datos. |
| `docker compose down -v` | Apagar y **borrar** los datos (base y archivos). La próxima vez se crea una base nueva con los usuarios, las migraciones y los datos ficticios. |

Notas:

- Los usuarios de la base se crean solo cuando el volumen está vacío. Si cambiás las contraseñas en `.env` con datos ya creados, hay que correr `docker compose down -v`.
- Si un puerto ya está ocupado (por ejemplo otro PostgreSQL en el `5432`), cambialo en `.env` con `BASE_PUERTO`, `S3_PUERTO` o `BACKEND_PUERTO`.
- Para trabajar desde el IDE con el backend fuera de Docker, alcanza con levantar solo la base y el almacenamiento (`docker compose up -d base almacenamiento`) y copiar [`.env.example`](.env.example) de esta carpeta a `backend/.env` (usa `localhost`).
- Las variables `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY` y `S3_SECRET_KEY` del `.env` de la raíz las usa `almacenamiento`; el backend aún no las lee.
- **Por qué SeaweedFS.** MinIO dejó de publicar imágenes Docker de su edición comunitaria en 2025; SeaweedFS está activamente mantenido, tiene licencia Apache 2.0, una imagen oficial en Docker Hub (`chrislusf/seaweedfs`) y con `weed mini` levanta un S3 completo y crea el bucket al arrancar.
- Las claves de `.env.example` son solo para desarrollo. Nunca se usan en un servidor real ni se suben credenciales al repositorio.

## Convenciones del esqueleto

- **Hora.** El servidor y la JVM trabajan en UTC. La fecha del negocio sale de `RelojDeNegocio.hoy()`, que usa la zona `America/Argentina/Buenos_Aires`; no se usa `LocalDate.now()` suelto.
- **Errores.** Problem Details (RFC 9457, `application/problem+json`) con títulos en español. Una regla de negocio no cumplida se lanza con `ReglaDeNegocioException(codigo, mensaje)` y se responde 422 con la propiedad `codigo`.
- **JPA.** `ddl-auto=validate` y `open-in-view=false`: el esquema lo crea solo Flyway.
- **Salud.** `GET /actuator/health` es lo único que expone Actuator.
- **Tareas programadas.** Están activadas (`@EnableScheduling`); todavía no hay ninguna.

## Estructura

El código se organiza por módulo de negocio, no por capas técnicas. Cada módulo tendrá dentro sus propios controladores, servicios y repositorios.

```
src/main/java/ar/com/sportgestor/
  AplicacionSportGestor.java
  comun/     configuración, reloj de negocio, manejo de errores
  sesion/    controlador provisorio de la sesión (hasta el Sprint 3)
src/main/resources/
  application.yml, application-<perfil>.yml
  db/migration/        migraciones V1 a V9
  db/datos-prueba/     datos ficticios (V100), solo local y prueba
scripts/               usuarios de la base, pruebas SQL y arranque de la base en Docker
Dockerfile             imagen del backend (usuario sin privilegios)
```
