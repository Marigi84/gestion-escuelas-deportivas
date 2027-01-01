# Publicación de la API, la base y la aplicación

Cómo se publican la API, la base y la aplicación web ([ADR-016](../adr/0016-backend-nestjs-en-vercel.md), issue #99).

## Qué hay y dónde

| Pieza | Dónde | Dirección | Se publica con |
|---|---|---|---|
| Aplicación web (PWA) | Cloudflare Pages, proyecto `app-sportgestor` | `https://app.sportgestor.com.ar` | `app.yml`, al fusionar en `main` un cambio de `frontend/app` |
| API (NestJS) | Vercel Hobby, proyecto `sportgestor-api`, región San Pablo (`gru1`) | `https://api.sportgestor.com.ar/api/v1` | `publicar-api.yml`, cuando pasa la integración continua del backend en `main` |
| Base (PostgreSQL 16) | Neon gratis, proyecto `sportgestor`, región San Pablo, base `gestion` | Solo desde la API y GitHub Actions | Migraciones con Flyway en `publicar-api.yml` |

```mermaid
flowchart LR
    F[Fusión en main] --> CI[Integración continua del backend]
    CI -->|pasa| M[Flyway aplica las migraciones<br/>como gestion_owner]
    M --> P[Vercel compila y publica la API]
    P --> S[Prueba de humo: /api/v1/salud]
    F --> A[app.yml compila la app<br/>con VITE_API_URL]
    A --> C[Cloudflare Pages: app.sportgestor.com.ar]
```

- **Primero las migraciones, después la API.** La publicación automática propia de Vercel está apagada (`backend/vercel.json`), así que la API nueva nunca queda en línea antes que su migración.
- **La API se conecta como `gestion_app` por el pooler de Neon** (la dirección con `-pooler`). Flyway usa la conexión directa como `gestion_owner`.
- **La aplicación llama a la API en su subdominio.** La API solo acepta pedidos con cookie desde `https://app.sportgestor.com.ar` (CORS, variable `ORIGENES_PERMITIDOS`). Las dos comparten el dominio `sportgestor.com.ar`, así que la cookie de sesión con `SameSite=Lax` viaja entre ellas (ADR-011, ADR-013).

## Entorno de prueba

Hasta pasar a producción, lo publicado es un **entorno de prueba**: la API corre con `ENTORNO=prueba` y la base tiene los **datos ficticios** de `V100` (escuela `escuela-demo`). Se entra con los usuarios de esos datos, que están en el [README de la base](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db). Como esas contraseñas son públicas, nunca se cargan datos reales en este entorno.

## Pasar a producción

Se hace una sola vez, con el inicio de sesión ya publicado (#50). La base de prueba no se toca: queda en su proyecto de Neon por si hace falta volver.

1. **Base limpia.** En Neon, crear el proyecto `sportgestor-produccion` (PostgreSQL 16, AWS San Pablo) con la base `gestion` y el dueño `gestion_owner`.
2. **Cambiar el entorno, antes que los secretos.** Crear la variable de GitHub `ENTORNO_API` con el valor `produccion`. En el orden inverso, una publicación automática cargaría los datos ficticios en la base nueva.
3. **Secretos y variables de GitHub.** Reemplazar `NEON_URL_ADMIN`, `DB_OWNER_PASSWORD` y `NEON_HOST` por los del proyecto nuevo, y `DB_APP_PASSWORD` por una contraseña nueva. Agregar `SUPERADMIN_MAIL`. Verificar que esté `RESEND_API_KEY`. Después, correr a mano "Preparar la publicación de la API", que crea los usuarios de la base.
4. **Publicar.** Correr a mano "Publicar la API". Flyway aplica solo las migraciones, sin `V100`. Después `backend/scripts/preparar-produccion.sh` comprueba que no haya datos ficticios y crea el superadministrador, sin contraseña.
5. **Primera contraseña.** En `https://app.sportgestor.com.ar`, el superadministrador entra a "Olvidé mi contraseña", recibe el enlace por mail y elige la suya.
6. **Respaldo.** Correr a mano "Respaldar la base" y después "Restauración de prueba": desde acá las copias son de la base de producción.

Para volver a la base de prueba, restaurar primero los valores anteriores y recién después borrar `ENTORNO_API`.

## Secretos y variables

Los secretos están solo en GitHub y en el proveedor, nunca en el repositorio. Se cargan en GitHub, en *Settings → Secrets and variables → Actions*.

| Nombre | Tipo | Qué es |
|---|---|---|
| `NEON_URL_ADMIN` | Secreto | Conexión directa (sin pooler) del dueño de la base `gestion`. Neon lo crea solo, con el nombre `gestion_owner`. Solo la usa "Preparar la publicación" para crear `gestion_app`. |
| `DB_OWNER_PASSWORD` | Secreto | Contraseña de `gestion_owner` (Flyway). En Neon, la que muestra *Connect → Show password*. |
| `DB_APP_PASSWORD` | Secreto | Contraseña de `gestion_app` (la API). Solo letras y números. |
| `VERCEL_TOKEN` | Secreto | Token de la cuenta de Vercel. |
| `RESEND_API_KEY` | Secreto | Clave de Resend, con permiso solo para enviar desde `sportgestor.com.ar`. Obligatoria en producción; sin ella, en prueba no se envían mails. |
| `SUPERADMIN_MAIL` | Secreto | Mail del superadministrador. Solo se usa en producción. Es un secreto porque los registros de GitHub Actions son públicos. |
| `B2_ARCHIVOS_KEY_ID`, `B2_ARCHIVOS_APPLICATION_KEY` | Secretos | Clave de Backblaze B2 que solo lee y escribe el depósito de los archivos. Es distinta de la de los [respaldos](respaldos.md). |
| `B2_ARCHIVOS_DEPOSITO` | Variable | Nombre del depósito privado de los archivos, por ejemplo `sportgestor-archivos`. |
| `REGISTRO_ABIERTO` | Variable, opcional | Con `si`, cualquiera puede registrar su escuela en `/registro`. Sin ella, el registro está cerrado. Después de cambiarla hay que correr *Publicar la API*. Se abre en la prueba con usuarios de M2. |
| `B2_ENDPOINT` | Variable | La misma de los respaldos: los dos depósitos están en la misma cuenta. |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Secretos | Los mismos que publican los sitios. |
| `NEON_HOST` | Variable | Host directo de Neon, por ejemplo `ep-algo-123.sa-east-1.aws.neon.tech`. El del pooler se arma agregando `-pooler`. |
| `TAREAS_CLAVE` | Secreto | La clave con la que GitHub Actions llama a las [tareas programadas](#tareas-programadas). Al azar, de 32 caracteres o más. Sin ella, la API las rechaza. |
| `GOOGLE_CUENTA_DE_SERVICIO` | Secreto | El archivo JSON de la clave de la cuenta de Google que lee las planillas de [preinscripciones](formulario-de-preinscripcion.md). Sin él, todo funciona menos importar. |
| `ENTORNO_API` | Variable (opcional) | `prueba` (si no está) o `produccion`. |

Las variables de la API en Vercel (`ENTORNO`, `DATABASE_URL`, `ORIGENES_PERMITIDOS`, `URL_APP`, `RESEND_API_KEY`, `ARCHIVOS_*`, `TAREAS_CLAVE`, `GOOGLE_CUENTA_DE_SERVICIO`, `REGISTRO_ABIERTO`) **las escribe `publicar-api.yml` en cada publicación**, a partir de los secretos de GitHub. Si cambia una contraseña, alcanza con cambiarla en la base y en GitHub y volver a publicar.

## Configuración inicial (una sola vez)

1. **Neon:** crear el proyecto `sportgestor` con PostgreSQL 16 en AWS San Pablo y la base `gestion`. Neon crea solo su dueño, `gestion_owner`. En *Connect*, con *Connection pooling* apagado, copiar la conexión a `NEON_URL_ADMIN` y su contraseña a `DB_OWNER_PASSWORD`. Cargar también `NEON_HOST` y `DB_APP_PASSWORD` (generada, solo letras y números).
2. **Vercel:** crear la cuenta Hobby y un token (*Account Settings → Tokens*). Cargar `VERCEL_TOKEN`.
3. **GitHub Actions:** correr a mano **"Preparar la publicación de la API"**. Crea `gestion_app` en Neon, y `gestion_owner` si no existe (`backend/scripts/crear-usuarios.sql`), el proyecto `sportgestor-api` en Vercel y su dominio. El resumen de la corrida dice qué registro DNS crear.
4. **Cloudflare DNS:** registro `CNAME` `api` hacia el destino que indicó el paso 3, **solo DNS** (nube gris: Vercel emite su propio certificado).
5. **Primera publicación:** correr a mano "Publicar la API" y, en "Aplicación web", *Run workflow* sobre `main`.
6. **Cloudflare Pages:** en el proyecto `app-sportgestor`, *Custom domains → Set up a domain* → `app.sportgestor.com.ar`. Cloudflare crea el registro DNS solo.

7. **Backblaze B2 (archivos):** crear un depósito privado para los escudos y los aptos médicos, que conserve las versiones anteriores 30 días, y una clave *Read and Write* limitada a ese depósito. Cargar `B2_ARCHIVOS_KEY_ID`, `B2_ARCHIVOS_APPLICATION_KEY` y `B2_ARCHIVOS_DEPOSITO`. Hasta que estén, la API funciona y solo la carga de archivos responde que no está disponible.
8. **Tareas programadas:** crear una clave al azar de 32 caracteres o más, por ejemplo con un administrador de contraseñas, y cargarla en `TAREAS_CLAVE`. Correr a mano "Publicar la API", para que llegue a Vercel, y después "Tareas diarias" para comprobarla.
9. **Google (preinscripciones):** en [Google Cloud](https://console.cloud.google.com), crear el proyecto `sportgestor` y habilitar **Google Sheets API**. En *IAM y administración → Cuentas de servicio*, crear `lectura-de-planillas`, sin ningún rol. En su pestaña *Claves*, *Agregar clave → Crear clave nueva → JSON*. Cargar el contenido completo del archivo en `GOOGLE_CUENTA_DE_SERVICIO`, borrar el archivo y correr "Publicar la API". No tiene costo ni pide una tarjeta. La cuenta ve solo las planillas que cada escuela comparte con ella.

## Tareas programadas

`tareas-diarias.yml` corre todos los días a las 3:47 de Argentina, después del respaldo, y llama con `TAREAS_CLAVE` a rutas de la API que no aceptan una sesión (ADR-016). GitHub no garantiza la hora: en diciembre de 2026 las corridas salieron entre 7 y 9 horas más tarde, algunas pasado el mediodía. Ninguna tarea depende de la hora exacta.

| Ruta | Qué hace | Si falla |
|---|---|---|
| `POST /tareas/recargos` | Aplica los recargos por mora que correspondan hasta ese día, en todas las escuelas activas (CU-24, #71). | La escuela que falló queda como estaba y al día siguiente se pone al día. La corrida queda en rojo. |
| `POST /tareas/anonimizacion` | Borra la carpeta privada de archivos de cada escuela dada de baja hace 6 meses y después anonimiza sus datos (RN-42, #57). | La escuela queda como estaba y se reintenta al día siguiente. La corrida queda en rojo. |
| `POST /tareas/preinscripciones-rechazadas` | Borra los datos personales de las preinscripciones rechazadas hace más de 30 días, en todas las escuelas (RN-27, #65). | No cambia nada y se reintenta al día siguiente. La corrida queda en rojo. |

La API responde solo cantidades, porque el registro de GitHub Actions es público. El motivo de una falla está en el registro de la API, en Vercel. Para cambiar la clave: cambiar el secreto y volver a correr "Publicar la API".

## Verificar

- `https://api.sportgestor.com.ar/api/v1/salud` responde `{"estado":"UP"}` (también lo prueba `publicar-api.yml` al final).
- `https://app.sportgestor.com.ar` muestra el ingreso (lo prueba `app.yml` al final, en un navegador), y con el administrador de los datos ficticios abre su escuela.

Entre publicaciones, UptimeRobot mira la aplicación y la API cada 5 minutos (plan gratis, sin consultar la base), y `vigilancia.yml` mira además la base. Si algo falla: [Incidentes y vuelta a la versión anterior](incidentes.md).

## Límites a tener en cuenta

- **Vercel Hobby** es de uso no comercial: se usa mientras SportGestor no cobre (R-18). Una función dura hasta 5 minutos por pedido (R-19).
- **Neon gratis** suspende la base a los 5 minutos sin uso; el primer pedido después tarda un poco más. Da 100 horas de cómputo por mes, unas 400 horas despierta: por eso la vigilancia consulta la base solo una vez por hora ([planes de Neon](https://neon.com/docs/introduction/plans)).
- **Resend gratis** envía hasta 100 mails por día. A las direcciones ficticias (`.test`, `example.com`) no se envía nada, porque los rebotes perjudican la reputación del dominio.
- **Vercel** recibe hasta 4,5 MB por pedido. Alcanza para el escudo (2 MB) y el apto médico (4 MB).
