# Página de SportGestor

Página de presentación de la plataforma en [sportgestor.com.ar](https://sportgestor.com.ar) (issue #103). Es a donde lleva el enlace "Hecho con SportGestor" del pie del sitio de cada escuela.

## Qué muestra

Una sola página, en este orden:

1. **Portada:** qué es SportGestor, botón de WhatsApp y enlace a un sitio de ejemplo (Rojas FC).
2. **Qué incluye:** sitio de la escuela (disponible), inscripciones, cuotas y pagos y portal de familias (con la etiqueta "Próximamente" hasta que salgan en M2 y M3).
3. **Cómo empezar:** tres pasos.
4. **Personalización:** estándar (incluida), liviana y a medida ("Consultanos"); ver [personalización como servicio](identidad-visual.md#personalizacion-como-servicio).
5. **Contacto:** WhatsApp y `hola@sportgestor.com.ar`, con un mensaje ya escrito.

No muestra datos de ninguna escuela, fotos de menores ni cifras. Usa la base neutra de SportGestor y Nunito, como el sitio de las escuelas, con turquesa como color de la marca. La personalización fina de la página queda para más adelante.

## Código y publicación

- Código: `frontend/plataforma/`, HTML y CSS estáticos compilados con Vite (sin React: no hace falta para una página fija).
- Workflow **Página de SportGestor** (`.github/workflows/pagina-sportgestor.yml`): análisis estático, compilación y pruebas de punta a punta en Chrome, Firefox y Safari a 360, 768 y 1280 px. Publica en el proyecto `sitio-sportgestor` de Cloudflare Pages: vista previa en cada PR y producción al fusionar en `main`. Usa los mismos secretos que el [sitio de las escuelas](publicacion.md).
- Lighthouse en modo móvil (10/12/2026): 100 en rendimiento, accesibilidad, buenas prácticas y SEO; Largest Contentful Paint de 1,2 s.

## Configuración en Cloudflare (una sola vez)

Después de la primera publicación desde `main`, con la cuenta de la plataforma:

### 1. Dirección principal

1. **Workers & Pages** → proyecto **sitio-sportgestor** → **Custom domains** → **Set up a custom domain**.
2. Escribir `sportgestor.com.ar` → **Continue** → **Activate domain**.
3. Repetir con `www.sportgestor.com.ar`.
4. Esperar a que los dos queden en **Active**.

### 2. De www a la dirección principal

1. Dominio **sportgestor.com.ar** → **Rules** → **Redirect Rules** → **Create rule** → plantilla **Redirect from WWW to Root**.
2. Revisar que redirija `www.sportgestor.com.ar` a `https://sportgestor.com.ar` con código **301** y conservando la ruta → **Deploy**.

### 3. Mail de contacto

1. Dominio **sportgestor.com.ar** → **Email** → **Email Routing** → **Get started**.
2. **Custom address:** `hola`; **Destination:** el mail personal donde se quieren recibir las consultas.
3. Confirmar el mail de verificación que llega a esa casilla.
4. Aceptar que Cloudflare agregue los registros DNS del correo (**Add records and enable**).

## Verificación

- `https://sportgestor.com.ar` abre la página con el candado del navegador.
- `https://www.sportgestor.com.ar` redirige a `https://sportgestor.com.ar`.
- "Hecho con SportGestor", en el pie de [rojas-fc.sportgestor.com.ar](https://rojas-fc.sportgestor.com.ar), abre la página.
- Un mail a `hola@sportgestor.com.ar` llega a la casilla de destino.

Verificado el 11/12/2026: la página abre por HTTPS, `www` redirige a la dirección principal, el enlace del pie del sitio de Rojas FC abre la página y el reenvío del mail funciona.
