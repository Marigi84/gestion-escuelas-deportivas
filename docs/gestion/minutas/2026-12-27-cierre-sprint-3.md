# Minuta – Revisión y retrospectiva del Sprint 3 – 27/12/2026

**Participantes:** Marina · **Escuela de referencia:** Rojas FC

El Sprint 3 terminó el 26/12/2026 con sus 11 tareas cerradas (38 puntos) y todo publicado en producción. El calendario lo preveía para el 22/1/2027, así que el proyecto lleva unas cuatro semanas de adelanto.

## Qué quedó funcionando

| Entrega | Tareas | Puntos | PR |
|---|---|---|---|
| Menú por rol, diálogos con motivo y auditoría común | #41, #42, #48 | 10 | #134 |
| Inicio de sesión y elección de escuela | #49 | 5 | #135 |
| Contraseña olvidada, cambio de contraseña y paso a producción | #50 | 5 | #136, #137 |
| Datos y escudo de la escuela, reglas de cobro y alta de escuelas | #53, #54, #55 | 9 | #138 |
| Administradores, modo soporte y registro de escuelas | #51, #52, #56 | 9 | #139 |

Se probaron en producción el ingreso, el escudo de Rojas FC, los administradores, el modo soporte y el registro cerrado, con buen resultado.

Quedó un solo criterio para después: comprobar que el modo soporte no muestra los datos de salud. Se prueba en el Sprint 4, con la ficha del alumno.

## Qué funcionó

- Dividir el sprint en cinco entregas chicas, cada una revisada con capturas antes de abrir el PR.
- Escribir los criterios de aceptación de las 11 tareas antes de empezar.
- Pasar a producción a mitad del sprint, con la base todavía vacía. Los problemas aparecieron sin datos reales en juego.

## Qué falló

- **La restauración de prueba dio error el 24/12.** Dos comprobaciones no contemplaban una base sin escuelas ni la tabla de sesiones. Los datos se habían restaurado bien. Ahora esas comprobaciones corren en cada PR que toca la base.
- **La aplicación no se publicó después del PR #134.** Una prueba falló por un error real: un diálogo cerrado con Escape y reabierto enseguida podía no aparecer. Se corrigió en el PR #135.
- **Los pasos escritos para pasar a producción tenían un orden riesgoso.** Podían cargar datos ficticios en la base real. Se detectó antes de usarlos y se corrigió la guía.

## Tiempo dedicado

Entre 1 y 2 horas por día de atención plena, en paralelo con otras tareas. La planificación suponía 3 horas por día. Es un cálculo aproximado, no una medición, y conviene repetirlo en el Sprint 4 antes de cambiar las [estimaciones](../estimaciones.md).

## Decisiones

- **Sprint 4:** se adelanta y empieza el 28/12/2026. Los sprints siguientes se corren cuatro semanas ([roadmap](../roadmap.md)).
- **Escuela piloto:** ve el sistema cuando la administración esté terminada, en la prueba de aceptación de M2. Hasta entonces la validación queda pendiente (supuesto S-01 de los [riesgos](../riesgos.md)).
- **Riesgos:** R-10 (correos bloqueados) baja de 6 a 2, porque Resend ya envía mails en producción. R-02 (exposición de datos) sigue en 6: en el Sprint 4 entran datos de menores y de salud.

## Qué cambia en el Sprint 4

- Después de cada PR fusionado, comprobar que se haya publicado antes de seguir con la próxima entrega.
- Definir cómo subir el apto médico antes de construirlo (#61): admite 5 MB, y Vercel recibe hasta 4,5 MB por pedido.
- Anotar las dudas sobre cómo trabaja Rojas FC a medida que aparezcan, para consultarlas sin esperar a la prueba de aceptación.
