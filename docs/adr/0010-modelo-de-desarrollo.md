# ADR-010: Modelo de desarrollo incremental con Scrum adaptado y prácticas de XP

- **Estado:** Aceptada
- **Fecha:** 2026-12-02

## Contexto

- **Requisitos estables, uso por validar.** Las reglas de negocio (RN-01 a RN-64), los casos de uso y el modelo de datos están documentados y revisados. Lo que todavía no se validó es el uso: cómo trabaja un administrador con las pantallas y si registrar un pago le resulta más rápido que la planilla (RNF-22, riesgo R-16).
- **Riesgos técnicos concentrados.** El mayor riesgo técnico es el funcionamiento sin conexión y la sincronización de pagos (R-04). Le siguen las operaciones simultáneas sobre pagos y recibos (R-07).
- **Equipo.** Una sola persona desarrolla, con dedicación parcial (C-01, R-15). La escuela piloto valida las reglas y prueba el sistema (S-01).
- **Entregas.** El roadmap ya está dividido en hitos que se pueden usar por separado: sitio público (M1), administración (M2) y portal de familias (M3).

## Decisión

Se adopta un modelo **incremental e iterativo**, con **Scrum adaptado** a un equipo de una persona y **prácticas de XP**.

- **Incrementos.** Cada hito del roadmap es un incremento: termina con algo que la escuela piloto puede usar, y se cierra con una prueba de aceptación (UAT) registrada.
- **Iteraciones.** Sprints de 2 semanas, con el backlog y el tablero de GitHub Projects ([flujo de trabajo](../gestion/flujo-de-trabajo.md)).
- **Ceremonias, en versión corta:**
    - **Planificación:** se eligen las historias del sprint según la prioridad de los módulos y su estimación en puntos.
    - **Revisión:** se muestra lo terminado a un administrador de la escuela piloto, y sus observaciones vuelven al backlog.
    - **Retrospectiva:** qué cambiar en el próximo sprint, junto con la revisión de los [riesgos](../gestion/riesgos.md).
- **Prácticas de XP:**
    - **Integración continua:** cada PR compila y corre las pruebas.
    - **Pruebas primero en lo crítico:** cuotas, recargos, pagos, imputación y recibos.
    - **Entregas chicas:** un PR por historia o tarea, con commits convencionales.
    - **Refactorización** con las pruebas como red de seguridad.
- **Riesgo primero.** Dentro de M2, el funcionamiento sin conexión y la concurrencia de pagos se prueban temprano, con una prueba de concepto, en lugar de dejarlos para el final.
- **Roles.** Marina es la desarrolladora y también ordena el backlog. Un administrador de la escuela piloto valida en las revisiones y en la UAT.
- **Definición de terminado:** la del [flujo de trabajo](../gestion/flujo-de-trabajo.md), con las pruebas de la historia pasando en la integración continua.

## Alternativas consideradas

- **Cascada:** los requisitos están documentados, pero la usabilidad y el modo sin conexión solo se validan usándolos. Descubrirlos al final sería caro.
- **Scrum completo:** sus roles y ceremonias suponen un equipo de varias personas. Con una sola, se conservan las iteraciones, el backlog y la revisión con el usuario, en versión corta.
- **Kanban sin iteraciones:** da flexibilidad, pero sin un ritmo fijo de revisión con la escuela piloto. Igual se usa el tablero para ver el flujo.

## Consecuencias

- La escuela piloto participa en cada revisión. Si no puede, se acumulan validaciones pendientes (S-01).
- Las estimaciones en puntos se ajustan con la velocidad real de los primeros sprints.
- El roadmap se actualiza al cerrar cada hito, con lo implementado separado de lo pendiente.
- Pendiente: la EDT y las estimaciones, después de definir la arquitectura y las pantallas.
