# Sitio público – Rojas Fútbol Club

Sitio publicado el 09/12/2026 en [rojas-fc.sportgestor.com.ar](https://rojas-fc.sportgestor.com.ar), con la [plantilla](plantilla.md) y el [contenido de la escuela](https://github.com/Marigi84/gestion-escuelas-deportivas/blob/main/frontend/sitio/escuelas/rojas-fc/contenido.yaml).

Relevamiento original del sitio web de Rojas FC. A partir de [ADR-004](../adr/0004-plataforma-multidisciplina.md), este diseño se convierte en la **plantilla del sitio público** que cada escuela completa con su contenido.

## Objetivo

Informar, atraer nuevos alumnos, organizar consultas e inscripciones y fortalecer la presencia digital de la escuela.

## Conceptos de diseño

La web debe transmitir **energía, comunidad, formación, familia y deporte**. El público principal son las madres, padres y tutores.

## Estrategia de captación

Las escuelas suelen mostrar solo horarios y teléfonos, pero las familias valoran la **experiencia**. El sitio debe destacar entrenamientos, torneos, campamentos, viajes, actividades recreativas y valores formativos.

Mensaje sugerido:

> "Más que una escuela de fútbol, formamos valores, amistades y pasión por el deporte."

## Mapa del sitio

```
INICIO
├── Banner principal (presentación, Inscribite, WhatsApp)
├── Sobre nosotros (historia, misión, valores, equipo)
├── Categorías y horarios
├── Actividades especiales (torneos, campamentos, viajes, encuentros, eventos)
├── Galería (entrenamientos, partidos, torneos, actividades)
├── Novedades (comunicados, próximos eventos, resultados)
├── Inscripción (preinscripción, requisitos, contacto)
└── Contacto (WhatsApp, redes, ubicación, datos)
```

## Wireframe general

Landing page de una sola página, en este orden:

1. **Header:** logo, menú y botón de WhatsApp.
2. **Hero:** foto fuerte, frase principal, botones "Inscribite" y "Consultar por WhatsApp".
3. **Sobre la escuela:** historia breve, misión, valores y propuesta formativa.
4. **Categorías y horarios:** tarjetas con edades, días, horarios y lugar.
5. **Actividades especiales:** torneos, campamentos, viajes y encuentros.
6. **Galería:** fotos grandes.
7. **Novedades:** avisos y próximos eventos.
8. **Preinscripción / contacto:** acceso al formulario y WhatsApp.
9. **Ubicación:** dirección y mapa.
10. **Footer:** redes, contacto y derechos.

Prioridad visual: hero, categorías y horarios, actividades especiales, galería y WhatsApp.

## Pendientes

- ~~Recolectar contenido institucional.~~ Hecho: [`frontend/sitio/escuelas/rojas-fc/contenido.yaml`](https://github.com/Marigi84/gestion-escuelas-deportivas/blob/main/frontend/sitio/escuelas/rojas-fc/contenido.yaml).
- ~~Obtener logo y fotografías.~~ Hecho: escudo y fotos con las caras de los chicos difuminadas.
- ~~Definir identidad visual.~~ Hecho: [identidad visual](identidad-visual.md).
- ~~Wireframes detallados.~~ Hecho: [wireframes del sitio](wireframes.md).
- Estrategia SEO y plan de publicación.
