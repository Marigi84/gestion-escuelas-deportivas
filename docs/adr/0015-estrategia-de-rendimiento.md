# ADR-015: Estrategia de rendimiento

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

- Los [RNF](../02-requisitos/requisitos-no-funcionales.md) de rendimiento piden respuestas de 2 s para las consultas simples (RNF-01), 3 s para los listados (RNF-02) y 5 s para los recibos y los reportes (RNF-03), en el 95 % de los casos. También piden que las consultas frecuentes usen índices (RNF-04) y que el sitio público cargue rápido en el celular (RNF-32).
- El volumen de referencia es de 2.000 alumnos, 4.000 tutores, 100.000 cuotas y 50.000 pagos por escuela, con 20 usuarios simultáneos.
- Varias decisiones que afectan el rendimiento ya se tomaron en otros documentos: los [índices medidos](../04-modelo-de-datos/indices-vistas-transacciones.md), la paginación de la [API](0014-convenciones-de-la-api.md), los recibos generados al pedirlos ([ADR-013](0013-archivos-y-despliegue.md)) y la prueba de carga del [plan de pruebas](../08-pruebas/plan-de-pruebas.md). Este ADR las reúne en un solo lugar y suma las reglas que faltaban para el backend.

## Decisión

El rendimiento se cuida en el diseño y se verifica con mediciones, en lugar de agregar mecanismos de optimización por adelantado.

| Capa | Decisión | Dónde se detalla |
|---|---|---|
| **Base** | Cada índice se mide con `EXPLAIN (ANALYZE)` sobre el volumen de referencia antes de adoptarlo. Las tablas con escuela tienen índices que empiezan por `escuela_id`. Un índice que no mejora una consulta no se crea. | [Índices, vistas y transacciones](../04-modelo-de-datos/indices-vistas-transacciones.md), sección 2 |
| **Base** | Los saldos y la recaudación se calculan con vistas comunes, no materializadas. | Ídem, sección 3 |
| **API** | Todo listado se pagina y se filtra en el servidor, con un máximo de 100 filas por pedido. | [ADR-014](0014-convenciones-de-la-api.md) |
| **API** | Los recibos en PDF se generan al pedirlos, con los datos congelados en la base. | [ADR-013](0013-archivos-y-despliegue.md) |
| **Backend** | Los listados se leen con consultas que traen solo las columnas que muestran, no con las entidades completas. Con Prisma cada consulta es explícita y elige sus columnas con `select`; las relaciones se traen solo cuando la consulta las pide (actualizado el 2026-12-16, [ADR-016](0016-backend-nestjs-en-vercel.md)). | Este ADR |
| **Backend** | Las pruebas de integración de los listados cuentan las consultas a la base, para detectar el problema de "una consulta por fila" (N+1). | Este ADR |
| **Backend** | Sin caché de aplicación en la v1.0. Las conexiones pasan por el grupo de conexiones de Neon, con la configuración por defecto, y se ajustan solo si la prueba de carga lo pide (actualizado el 2026-12-16, [ADR-016](0016-backend-nestjs-en-vercel.md)). | Este ADR |
| **Frontend** | Cada sección de la aplicación se descarga cuando se abre, no toda al inicio. Los logos y los archivos estáticos se sirven con caché del navegador. | Este ADR |
| **Verificación** | Prueba de carga con k6 sobre el volumen de referencia antes de la UAT de M2 y de M3. Lighthouse en modo móvil para el sitio público. | [Plan de pruebas](../08-pruebas/plan-de-pruebas.md) |

**Si una medición no cumple un RNF**, se busca la causa con el plan de ejecución o el perfil del backend y se corrige ahí. Las alternativas que se dejan preparadas para ese caso son una vista materializada para los deudores y una caché para los datos que casi no cambian (escuela, categorías, formas de pago). Cualquiera de las dos se decide con un ADR nuevo.

## Alternativas consideradas

- **Caché de aplicación desde el inicio** (por ejemplo, Redis o una caché en memoria). Acelera las lecturas repetidas, pero obliga a invalidarla en cada cambio y a separarla por escuela, con riesgo de mostrar datos viejos o de otra escuela. Con el volumen de referencia las consultas ya están muy por debajo de los límites (la más pesada, los deudores de la escuela, tarda unos 140 ms).
- **Saldos guardados en columnas** que se actualizan en cada pago. Las consultas serían más rápidas, pero un dato calculado puede quedar desincronizado con los pagos, que es justo lo que el sistema no puede permitirse.
- **Vista materializada para los deudores.** Se deja como plan B por el mismo motivo: agrega un dato calculado que hay que mantener al día.
- **No definir una estrategia** y optimizar cuando aparezca un problema. Se descarta porque algunas decisiones, como la paginación o la forma de leer los listados, son caras de cambiar con el sistema construido.

## Consecuencias

- Las decisiones de rendimiento quedan en un solo lugar, con enlaces a su detalle.
- Escribir los listados con consultas propias lleva un poco más de trabajo que usar las entidades completas.
- Sin caché, cada pedido llega a la base; la prueba de carga confirma si alcanza.
- Los tiempos medidos hasta ahora son de una sola conexión y sin red; la prueba de carga con 20 usuarios simultáneos es la que valida los RNF-01 a RNF-03.
