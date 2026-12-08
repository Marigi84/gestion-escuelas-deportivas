# Wireframes del sitio público

Wireframes sección por sección de la plantilla del sitio de cada escuela, con el estilo de la [identidad visual](identidad-visual.md). Aprobados el 07/12/2026 (issue #10). Los textos entre corchetes y las fotos son de ejemplo: cada escuela los completa en su archivo de contenido.

## Orden de las secciones

| N.º | Sección | Contenido | Requisitos |
|---|---|---|---|
| 1 | Encabezado y portada | Menú transparente sobre la foto de portada, frase principal en dos líneas, bajada, botones "Inscribite" y "Consultar por WhatsApp", barra de accesos rápidos (Categorías, Actividades, Galería, Ubicación). | RFP-04, RFP-05 |
| 2 | Sobre la escuela | Historia breve, dos fotos, año de fundación, misión, valores y propuesta formativa, y el equipo (foto, nombre y rol). | RFP-01 |
| 3 | Categorías y horarios | Una tarjeta por categoría con edades, días, horario y lugar. En el celular se muestran 3 y el enlace "Ver todas las categorías". | RFP-02 |
| 4 | Actividades especiales | Tarjetas con foto, fecha, lugar y "Ver detalle", que abre una ventana con fecha, lugar, descripción, requisitos e imágenes. En el celular se deslizan de costado. | RFP-03, RFP-10 |
| 5 | Galería | Una foto grande y varias chicas, con "Ver todas". Al tocar una foto se ve grande y se pasa a la siguiente; las fotos cargan a medida que se llega a ellas. | RFP-06 |
| 6 | Novedades | Próximo evento destacado con el color de la escuela y la lista de comunicados con fecha. | RFP-08, RFP-09 |
| 7 | Inscripción | Franja con el color de la escuela, requisitos y botón "Completar preinscripción" (abre el formulario en una pestaña nueva). | RFP-05 |
| 8 | Ubicación | Dirección, enlace "Cómo llegar" y mapa de Google Maps. | RFP-11 |
| 9 | Pie | Escudo y nombre, contacto, redes sociales y "Hecho con SportGestor". | RFP-07 |

## Reglas comunes

- Una sección oculta por la escuela, o sin contenido, no aparece (ver [secciones que se pueden ocultar](#secciones-que-se-pueden-ocultar)).
- El menú baja a cada sección; al bajar por la página, el encabezado toma el color de la escuela.
- En el celular, el menú se abre con un botón y el botón de WhatsApp queda flotando siempre visible.
- Tarjetas con esquinas redondeadas sobre fondo blanco, alternando con secciones de fondo gris claro para separar.

## Secciones que se pueden ocultar

Cada escuela elige qué secciones muestra en su archivo de contenido. El encabezado con la portada y el pie siempre están, porque llevan el menú, el botón "Inscribite" y el contacto. Las demás se pueden ocultar, y el menú y la barra de accesos rápidos se ajustan solos para no enlazar a una sección oculta.

```yaml
secciones:
  sobreLaEscuela: true
  categorias: true
  actividades: true
  galeria: false        # esta escuela no muestra fotos
  novedades: true
  inscripcion: true
  ubicacion: true
```

Una sección activada pero sin contenido tampoco aparece.

## Computadora

![Wireframe de la página completa en computadora](img/wireframe-computadora.webp)

## Celular (360 px)

![Wireframe de la página completa en un celular de 360 px](img/wireframe-celular.webp){ width="360" }
