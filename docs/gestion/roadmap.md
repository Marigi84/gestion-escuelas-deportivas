# Roadmap

| Hito | Objetivo | Estado | Fechas estimadas |
|---|---|---|---|
| **M0 – Documentación base** | Visión, alcance, requisitos, reglas de negocio, modelo de datos, arquitectura y ADR | Terminado | Hasta el 5/12/2026 |
| **M1 – Sitio público** | Plantilla del sitio público + implementación de Rojas FC | Terminado | Previsto del 14/12/2026 al 24/12/2026; terminado el 11/12/2026 (Sprint 1 adelantado) |
| **M2 – Administración** | Escuelas, usuarios, alumnos, tutores, preinscripciones, cuotas, pagos, recibos y reportes; incluye el registro de pagos sin conexión (ADR-012) | En curso | 14/12/2026 al 29/1/2027 |
| **M3 – Portal y mensajes a familias** | Consulta de cuotas, deuda, pagos y recibos; PWA instalable (el portal no funciona sin conexión); mensajes a los tutores eligiendo alumnos | Pendiente | 1/2/2027 al 12/2/2027 |

Cada hito se cierra con una prueba de aceptación (UAT) con la escuela piloto. Dentro de M2, el modo sin conexión y los pagos simultáneos se prueban temprano con una prueba de concepto ([ADR-010](../adr/0010-modelo-de-desarrollo.md)).

## Calendario

Las fechas salen de las [estimaciones](estimaciones.md): 15 horas por semana de revisión y decisión, con la construcción delegada. El valor más probable es de unas 17 semanas; el rango va de 12 a 27 semanas, así que en el peor caso la v1.0 terminaría a mediados de junio de 2027. Los sprints 5 a 7 llevan 37 o 38 puntos, lo mismo que se terminó en los sprints 3 y 4. Se recalculan al cerrar cada sprint. El 27/12/2026 los sprints 4 a 8 se adelantaron cuatro semanas ([minuta](minutas/2026-12-27-cierre-sprint-3.md)), y el 1/1/2027 los sprints 6 a 8, tres semanas más ([minuta](minutas/2027-01-01-cierre-sprint-5.md)).

| Sprint | Fechas | Hito | Objetivo |
|---|---|---|---|
| 1 | Terminado el 11/12/2026 | M1 | Esqueleto del frontend, proveedores, dominio y sitio público de Rojas FC publicado |
| 2 | Terminado el 23/12/2026 | M2 | Esqueleto del backend, integración continua, despliegue del backend y la base, y pruebas de concepto de pagos sin conexión y simultáneos (ADR-010) |
| 3 | Terminado el 26/12/2026 | M2 | Usuarios y acceso, escuelas y configuración, auditoría |
| 4 | Terminado el 29/12/2026 | M2 | Alumnos, tutores, categorías y preinscripciones |
| 5 | Terminado el 1/1/2027 | M2 | Cuotas, apertura del mes, eventos e indumentaria, aviso de caídas y guía de incidentes |
| 6 | 4/1/2027 al 15/1/2027 | M2 | Pagos y recibos, segundo factor y pruebas de ataques |
| 7 | 18/1/2027 al 29/1/2027 | M2 | Pagos sin conexión, dashboard, reportes, prueba de carga, accesibilidad, manual de uso y UAT de M2 |
| 8 | 1/2/2027 al 12/2/2027 | M3 | Portal de familias, PWA instalable, mensajes a los tutores y UAT de M3 (21 puntos) |

La administración queda lista para la UAT a fines de enero; la fecha se coordina con la escuela y puede quedar para febrero, antes de que empiecen las actividades del año en las escuelas deportivas, que suele ser en marzo. Las fechas no descuentan los feriados: se compensan adelantando trabajo.

## Orden de trabajo de M0

1. Reglas de negocio.
2. Casos de uso.
3. Modelo conceptual y relacional.
4. Arquitectura y API.
5. Diseño de pantallas.
6. Plan de desarrollo y despliegue.
