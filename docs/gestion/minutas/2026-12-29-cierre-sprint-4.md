# Minuta – Revisión y retrospectiva del Sprint 4 – 29/12/2026

**Participantes:** Marina · **Escuela de referencia:** Rojas FC

El Sprint 4 terminó el 29/12/2026 con sus nueve tareas cerradas (38 puntos) y todo publicado en producción. El calendario lo preveía para el 8/1/2027, así que se suman unos diez días de adelanto.

## Qué quedó funcionando

| Entrega | Tareas | Puntos | PR |
|---|---|---|---|
| Listado y búsqueda de alumnos, tutores y grupo familiar | #58, #62 | 8 | #141 |
| Alta directa, ficha, baja y reactivación | #59, #60 | 10 | #142 |
| Datos de salud, apto médico y anonimización diaria | #57, #61 | 6 | #143 |
| Formulario de Google, importación y borrado de rechazadas | #63, #65 | 9 | #144 |
| Aprobar y rechazar preinscripciones | #64 | 5 | #145 |

En producción se probaron los datos de salud, el apto médico y la conexión con la planilla de Rojas FC. También se cerró el criterio que había quedado del Sprint 3: el modo soporte no muestra los datos de salud.

## Qué funcionó

- Resolver antes de construir lo que dependía de un proveedor: cómo leer la planilla de Google y el límite de 4 MB del apto médico.
- Comprobar la publicación después de cada PR fusionado. Así se detectó que la primera entrega no había salido.
- Tener una guía escrita para los pasos en Google y resolver las dudas con capturas en el momento.

## Qué falló

- **La aplicación no se publicó después del PR #141.** Una prueba encontró un error real: el foco llegaba tarde al primer campo con error. Se corrigió en el PR #143.
- **Una prueba nueva falló solo en Safari, en el PR #143.** El error estaba en la prueba, no en la aplicación.
- **Conectar la planilla se prestó a confusión.** Es fácil compartir el formulario en lugar de la planilla, y no quedaba claro dónde pegar el enlace.

## Tiempo dedicado

Unas 2 horas por día de atención plena. Ninguna tarea resultó difícil. Lo que pidió más atención fue la configuración y las claves secretas.

## Decisiones

- **Seguridad y operación:** se suman 13 paquetes (1.2.9) y la consulta legal (1.6.4.1), repartidos en los sprints 5 a 7 ([EDT](../edt.md)). El calendario no cambia.
- **Contraseñas:** el mínimo sigue en 8 caracteres. Se van a rechazar las muy conocidas (#151).
- **Riesgos:** R-02 (exposición de datos) sigue en 6, porque el sistema ya guarda datos de salud. R-06 (cambios en Google) sigue en 2.

## Qué cambia en el Sprint 5

- Correr las pruebas nuevas también en Safari y Firefox antes de abrir el PR.
- Aclarar en la pantalla que se comparte la planilla y no el formulario.
- Para cada clave o servicio nuevo, dar una guía corta con un paso final que compruebe que quedó bien.
