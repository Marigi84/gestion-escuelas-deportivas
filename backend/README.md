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

El entorno local con un solo comando (base, usuarios y backend con Docker Compose) llega con la historia #35.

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
scripts/               usuarios de la base y pruebas SQL
```
