# Plantilla del sitio

Cómo está hecho el sitio público de cada escuela (issues #44, #45 y #46). El diseño sigue la [identidad visual](identidad-visual.md) y los [wireframes](wireframes.md).

## Idea general

Hay **una sola plantilla** y **un archivo de contenido por escuela**. Al compilar se elige la escuela y sale un sitio estático de una sola página, listo para publicar. Cambiar un texto, una foto o un horario es editar el archivo de contenido, sin tocar ningún componente (RNF-33).

```text
frontend/sitio/
├── escuelas/
│   └── rojas-fc/
│       ├── contenido.yaml    ← textos, horarios, color, secciones y contacto
│       ├── escudo.png
│       └── fotos/
├── src/                      ← plantilla (React y TypeScript)
├── plugins/escuela.ts        ← lee el contenido y optimiza las fotos
└── scripts/prerender.mjs     ← arma el HTML final, sitemap.xml y robots.txt
```

## Cómo se arma

1. **Lectura y validación.** El plugin `escuela` lee `escuelas/<codigo>/contenido.yaml` y lo valida. Si falta un dato obligatorio o un color está mal escrito, la compilación se corta con un mensaje en castellano que dice qué corregir.
2. **Fotos.** Cada foto se convierte a AVIF y WebP en varios anchos (la portada hasta 1920 px; el resto hasta 1200 px). El navegador baja solo el tamaño que necesita, y las fotos de más abajo cargan recién cuando se llega a ellas.
3. **HTML armado al compilar.** La página se genera con React al compilar, así llega lista: se ve antes y los buscadores leen el contenido sin ejecutar JavaScript. Después React toma el control para el menú, las ventanas y la galería.
4. **Buscadores y redes.** Se agregan el título, la descripción, la imagen para compartir (1200 × 630, sale de la foto de portada), los datos de la escuela para Google (`SportsOrganization`), `sitemap.xml` y `robots.txt`.

## Secciones

Las secciones salen en el orden de los wireframes. Una sección aparece solo si la escuela no la ocultó en `secciones:` y si tiene contenido. El menú y la barra de accesos rápidos enlazan solo a las secciones que aparecen.

| Sección | Aparece si tiene |
|---|---|
| Sobre la escuela | Historia, misión, propuesta, valores, fotos o equipo |
| Categorías y horarios | Al menos una categoría |
| Actividades especiales | Al menos una actividad |
| Galería | Al menos una foto |
| Novedades | Al menos un comunicado |
| Inscripción | Formulario de preinscripción o WhatsApp |
| Ubicación | Dirección |

## Colores automáticos

Cada escuela carga un solo color (`tema.colorPrincipal`). La plantilla calcula el resto para cumplir el contraste de la [guía de estilo](../07-pantallas/guia-de-estilo.md):

| Dónde | Regla |
|---|---|
| Texto sobre el color de la escuela (botones, encabezado al bajar, franja de inscripción) | Blanco o negro, el que tenga más contraste. |
| Segunda línea del título, sobre la foto | El color de la escuela si llega a 3 a 1; si no, blanco. |
| Íconos sobre blanco | El color de la escuela si llega a 3 a 1; si no, negro. |
| Etiquetas y enlaces de color sobre blanco o gris | El color de la escuela si llega a 4,5 a 1; si no, el mismo color oscurecido hasta llegar. |

## Botón "Inscribite"

Abre en una pestaña nueva el formulario de preinscripción de la escuela (`inscripcion.formulario`, ADR-002). Si la escuela todavía no tiene formulario, abre WhatsApp con un mensaje de inscripción ya escrito.

## Archivo de contenido

El de Rojas FC sirve de ejemplo completo: [`contenido.yaml`](https://github.com/Marigi84/gestion-escuelas-deportivas/blob/main/frontend/sitio/escuelas/rojas-fc/contenido.yaml). Un campo vacío o una lista vacía no se muestra.

| Bloque | Campos |
|---|---|
| `escuela` | `nombre`, `nombreCorto`, `codigo` (subdominio), `dominio` (opcional, si la escuela tiene uno propio) |
| `tema` | `escudo`, `colorPrincipal`, `fotoPortada` |
| `secciones` | `sobreLaEscuela`, `categorias`, `actividades`, `galeria`, `novedades`, `inscripcion`, `ubicacion` (`true` o `false`) |
| `portada` | `etiqueta` (opcional), `titulo.linea1`, `titulo.linea2`, `bajada` |
| `sobreLaEscuela` | `titulo`, `fundacion`, `historia`, `mision`, `propuesta`, `valores`, `fotos`, `equipo` (`nombre`, `rol`, `foto`) |
| `categorias` | `intro`, `lista` (`nombre`, `edades`, `dias`, `horario`, `lugar`) |
| `actividades` | `intro`, `lista` (`titulo`, `fecha`, `lugar`, `descripcion`, `requisitos`, `fotos`) |
| `galeria` | `intro`, `fotos` |
| `novedades` | Lista de `fecha`, `titulo`, `resumen`, `lugar` y `destacado` (el destacado va como "Próximo evento") |
| `inscripcion` | `texto`, `requisitos`, `nota`, `formulario` |
| `ubicacion` | `direccion`, `ciudad`, `mapa` (enlace "Cómo llegar", opcional) |
| `contacto` | `whatsapp` (con código de país, sin `+`), `mensajeWhatsapp`, `email`, `redes` (`instagram`, `facebook`, `tiktok`, `youtube`, `x`) |
| `seo` | `descripcion` (opcional; si no está, se usa la bajada de la portada) |

## Agregar una escuela

1. Copiar la carpeta `escuelas/rojas-fc` con el código de la escuela nueva y reemplazar el contenido, el escudo y las fotos. Las caras de menores van difuminadas.
2. Probarla en la computadora: `ESCUELA=<codigo> npm run dev`.
3. Sumar el código a la lista `escuela` del workflow `sitio-publico.yml` y seguir los pasos de [publicación](publicacion.md) para su subdominio.

## Trabajar en la computadora

```bash
cd frontend/sitio
npm ci
npm run dev          # sitio de Rojas FC en http://localhost:5173
npm test             # pruebas de las reglas y de los componentes (Vitest)
npm run build        # sitio listo en dist/
npm run e2e          # pruebas de punta a punta sobre dist/ (Playwright)
```

La primera compilación tarda un par de minutos porque optimiza todas las fotos; después solo vuelve a procesar las que cambian.

## Pruebas

- **Vitest:** qué secciones se muestran, los colores según el contraste, los enlaces de WhatsApp e inscripción, la validación del contenido y que el sitio de otra escuela no muestre nada de Rojas FC (ADR-004).
- **Playwright:** en Chrome, Firefox y Safari (WebKit), con 360, 768 y 1280 px de ancho: sin desplazamiento horizontal, menú, ventana de actividad, galería, carga diferida de fotos, etiquetas para buscadores y enlaces que abren en pestaña nueva (RNF-18, RNF-21).
- **Lighthouse en modo móvil** (medido el 08/12/2026 con Rojas FC): rendimiento 99, accesibilidad 100, buenas prácticas 100, SEO 100; Largest Contentful Paint de 2,1 s (RNF-32, RNF-19).
