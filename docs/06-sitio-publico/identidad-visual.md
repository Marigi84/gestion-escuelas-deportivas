# Identidad visual del sitio público

Decisión del 07/12/2026 (issue #10). El sitio público es una **plantilla estándar**: todas las escuelas usan el mismo diseño, y cada una lo personaliza con su escudo, su color y su foto de portada desde su archivo de contenido, sin tocar componentes (RNF-33, [ADR-004](../adr/0004-plataforma-multidisciplina.md)).

![Estilo elegido: foto de fondo con menú transparente, en computadora y en celular](img/estilo-foto-de-fondo.webp)

*El color rojo y los textos son de ejemplo. La foto de portada la elige cada escuela.*

## Dos capas de identidad

| Capa | Qué incluye | Quién la cambia |
|---|---|---|
| **SportGestor** (la plataforma) | Base neutra (fondos, textos, bordes), colores de estado (error, aviso, éxito, sin conexión), tipografía y la marca de SportGestor en la app de gestión. | Nadie: es igual en todas las escuelas. |
| **Tema de la escuela** | Escudo, color principal, foto de portada, textos y fotos. | Cada escuela, en su archivo de contenido. |

En el pie del sitio de cada escuela figura "Hecho con SportGestor", con un enlace a `sportgestor.com.ar` (ver [personalización como servicio](#personalizacion-como-servicio)).

## Estilo elegido: foto de fondo

Se evaluaron cuatro estilos: A (oscuro y enérgico), B (claro y cercano), C (escudo al centro) y D (foto de fondo). Se eligió **D**: la energía de una foto grande arriba y el resto de la página claro, como B.

### Encabezado

- **Transparente sobre la foto**, con el escudo, el nombre de la escuela y el menú en blanco, y el botón "Inscribite" con el color de la escuela.
- **Al bajar por la página**, el encabezado deja de ser transparente y toma el color de la escuela, para que el menú se siga leyendo sobre las secciones claras.
- En el celular, el menú se abre y se cierra con un botón (#44).

### Portada (banner principal)

- **Foto a pantalla completa** elegida por la escuela, con un velo oscuro degradado para que el texto se lea con cualquier foto.
- Título en dos líneas: la segunda va con el color de la escuela ("Más que una escuela **de fútbol.**").
- Bajada corta y dos botones: "Inscribite" (color de la escuela) y "Consultar por WhatsApp" (contorno blanco).
- **Barra de accesos rápidos** apoyada sobre el borde inferior de la foto: Categorías y horarios, Actividades, Galería y Ubicación. En el celular pasa a una grilla de 2 por 2 debajo de la foto.

### Resto de la página

- Fondo blanco, esquinas redondeadas y tarjetas con borde suave (estilo B).
- Títulos de sección en negro; el color de la escuela solo en detalles: íconos, etiquetas y botones.
- Botón flotante de WhatsApp en el celular, siempre visible (RFP-04).
- No se muestran cifras como "500 jugadores" salvo que la escuela las cargue: una sección sin contenido no aparece (#45).

## Tema de la escuela en el archivo de contenido

```yaml
tema:
  escudo: escudo.svg            # SVG, o PNG de al menos 512 px
  colorPrincipal: "#C8102E"     # ejemplo
  fotoPortada: portada.jpg      # horizontal, al menos 1920 px de ancho
```

Un solo color por escuela alcanza para este estilo. Si más adelante una escuela quiere un segundo color, se agrega como opción sin cambiar la plantilla.

## Colores

**Base de SportGestor** (igual en todas las escuelas, a validar):

| Uso | Color |
|---|---|
| Texto principal | `#14181F` |
| Texto secundario | `#4A5260` |
| Bordes | `#D5D9E0` |
| Fondo de la página | `#FFFFFF` y `#F5F6F8` |
| Error | `#B42318` |
| Aviso | `#B54708` |
| Éxito | `#067647` |
| Sin conexión | `#475467` |
| WhatsApp | `#1A7F45` (con texto blanco cumple 4,5 a 1) |

**Color de la escuela.** La plantilla calcula el contraste y decide sola (guía de estilo):

- Texto sobre el color de la escuela (botones, encabezado al bajar): blanco o negro, el que tenga más contraste.
- Segunda línea del título sobre la foto oscura: el color de la escuela si llega a 3 a 1 (texto grande); si no, blanco.
- Íconos sobre fondo blanco: el color de la escuela si llega a 3 a 1; si no, negro.

## Tipografía

- **Nunito** (títulos, pesos 800 y 900) y **Nunito Sans** (texto, pesos 400 y 700). Licencia libre (SIL Open Font License).
- Se sirven desde el propio sitio en formato WOFF2, solo con los pesos usados, y con `font-display: swap`, para no demorar la carga (RNF-32).

## Rendimiento y accesibilidad de la portada

- La foto de portada es el elemento más grande de la pantalla, así que define el Largest Contentful Paint: se precarga, se sirve en AVIF o WebP y en varios tamaños según la pantalla (#47).
- El velo oscuro garantiza el contraste del texto blanco sobre cualquier foto (4,5 a 1 en el texto normal).
- La foto es decorativa (sin texto alternativo); el mensaje está en el texto.
- Todo lo demás según la [guía de estilo y accesibilidad](../07-pantallas/guia-de-estilo.md).

## Personalización como servicio

Además de la plantilla estándar, se ofrece a cada escuela una personalización aparte (decidido el 07/12/2026):

- **Liviana:** elegir entre variantes de la plantilla (tipo de portada, orden de las secciones) desde el archivo de contenido.
- **A medida:** un sitio con diseño propio que usa igual la plataforma para la preinscripción y el portal de familias.

Rojas FC sale con la plantilla estándar y puede ser el primer caso de personalización.

### Cómo llegan los pedidos

| Puerta de entrada | v1.0 | Después |
|---|---|---|
| **App de gestión**, configuración del sitio público de la escuela: recuadro "¿Querés un sitio con diseño propio?" para el administrador. | El botón abre WhatsApp o el mail de contacto de SportGestor con un mensaje ya escrito que incluye el nombre de la escuela. | Formulario corto; el pedido llega por mail y queda registrado en el panel del superadministrador, con estado (nuevo, en charla, presupuestado, hecho). |
| **Pie del sitio de cada escuela:** "Hecho con SportGestor" enlaza a `sportgestor.com.ar`. | Página corta que presenta la plataforma y el servicio de personalización, con el contacto. | Sin cambios. |

El contacto de SportGestor (WhatsApp y mail) es configuración de la plataforma, no de cada escuela.
