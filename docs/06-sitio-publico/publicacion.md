# Publicación del sitio

Cómo se publica el sitio de cada escuela en su subdominio, por ejemplo `rojas-fc.sportgestor.com.ar` (issue #37). Los proveedores se eligieron en [proveedores](../05-arquitectura/proveedores.md): Cloudflare para el DNS y Cloudflare Pages para el sitio.

## Cómo funciona

El workflow **Sitio público** de GitHub Actions (`.github/workflows/sitio-publico.yml`) corre en cada PR que toca `frontend/sitio/` y en cada fusión a `main`:

1. Instala las dependencias, corre el análisis estático y las pruebas de Vitest.
2. Compila el sitio de cada escuela y corre las pruebas de punta a punta en Chrome, Firefox y Safari.
3. Si todo pasa, lo publica en Cloudflare Pages, en un proyecto por escuela (`sitio-<codigo>`):
    - **En un PR**, publica una **vista previa** con su propia dirección (por ejemplo `https://<rama>.sitio-rojas-fc.pages.dev`). La dirección queda en el resumen de la corrida del workflow.
    - **Al fusionar en `main`**, actualiza el sitio publicado.

Si algo falla, no se publica nada y el sitio sigue con la versión anterior. El certificado HTTPS lo renueva Cloudflare solo.

## Configuración (una sola vez)

Se hace desde la cuenta de Cloudflare de la plataforma y desde la configuración del repositorio. El token y el número de cuenta se guardan como secretos de GitHub, nunca en el repositorio.

### 1. Token de Cloudflare

1. Entrar a [dash.cloudflare.com](https://dash.cloudflare.com) con la cuenta de la plataforma.
2. Arriba a la derecha, ícono de usuario → **My Profile** → **API Tokens** → **Create Token**.
3. Elegir **Create Custom Token** → **Get started**.
4. Nombre: `GitHub - sitio público`.
5. En **Permissions**, una sola fila: **Account** → **Cloudflare Pages** → **Edit**.
6. En **Account Resources**: **Include** → la cuenta de la plataforma.
7. **Continue to summary** → **Create Token** y copiar el token (se muestra una sola vez).

### 2. Número de cuenta

En la página de inicio de la cuenta, menú de los tres puntos al lado del nombre de la cuenta → **Copy account ID**. También aparece en la columna derecha de **Workers & Pages**.

### 3. Secretos en GitHub

En el repositorio: **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, dos veces:

| Nombre | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | El token del paso 1 |
| `CLOUDFLARE_ACCOUNT_ID` | El número de cuenta del paso 2 |

Desde ese momento, la próxima corrida del workflow crea el proyecto `sitio-rojas-fc` en Cloudflare Pages y lo publica.

### 4. Subdominio de la escuela

Después de la primera publicación desde `main`:

1. En Cloudflare: **Workers & Pages** → proyecto **sitio-rojas-fc** → **Custom domains** → **Set up a custom domain**.
2. Escribir `rojas-fc.sportgestor.com.ar` → **Continue** → **Activate domain**. Como el DNS ya está en Cloudflare, el registro se crea solo.
3. Esperar a que el estado pase a **Active** (unos minutos) para que el certificado HTTPS esté listo.

### 5. Siempre por HTTPS

En Cloudflare: dominio **sportgestor.com.ar** → **SSL/TLS** → **Edge Certificates** → activar **Always Use HTTPS**. Así, quien entre por `http://` pasa solo a `https://`. Vale para todos los subdominios.

## Verificación

- `https://rojas-fc.sportgestor.com.ar` abre con el candado del navegador.
- `http://rojas-fc.sportgestor.com.ar` redirige a `https://`.
- En un PR que cambia el sitio, el resumen de la corrida de **Sitio público** muestra la dirección de la vista previa.

## Sitios publicados

| Escuela | Dirección | Proyecto en Pages | Publicado y verificado |
|---|---|---|---|
| Rojas FC | [rojas-fc.sportgestor.com.ar](https://rojas-fc.sportgestor.com.ar) | `sitio-rojas-fc` | 09/12/2026: HTTPS con certificado válido, redirección de HTTP a HTTPS y vista previa por PR |

La página de la plataforma, [sportgestor.com.ar](https://sportgestor.com.ar), se publica aparte, en el proyecto `sitio-sportgestor`: ver [página de SportGestor](pagina-sportgestor.md).
