# ADR-014: Convenciones de la API REST

- **Estado:** Aceptada
- **Fecha:** 2026-12-04

## Contexto

- El frontend es una PWA en React que habla con el backend por una API REST ([ADR-007](0007-stack-tecnologico.md)). Más adelante podría sumarse una app de celular que use la misma API ([ADR-011](0011-inicio-de-sesion.md)).
- La escuela activa y el usuario salen de la sesión, y la seguridad por filas los usa en cada transacción ([ADR-006](0006-aislamiento-multiescuela.md), [modelo físico](../04-modelo-de-datos/modelo-fisico.md), sección 1). Toda operación verifica en el servidor el rol y la escuela (RNF-05).
- Hay cuatro tipos de uso: el administrador de una escuela, el tutor en el portal, el superadministrador y el sitio público sin sesión.
- Los listados no pueden devolver más de 100 filas (RNF-02), los datos de salud solo los ven los administradores (RNF-10) y los pagos cargados sin conexión se pueden reenviar sin duplicarse (RNF-15, [ADR-012](0012-sincronizacion-sin-conexion.md)).
- Fijar las reglas antes de escribir los endpoints evita que cada módulo resuelva lo mismo de una manera distinta.

## Decisión

### Direcciones

- **REST con JSON**, todo bajo `/api/v1`. Un cambio incompatible se publica como `/api/v2`, sin romper la v1 mientras haya clientes que la usen.
- **La escuela no va en la dirección.** El backend usa siempre la escuela de la sesión. Por ejemplo, `GET /api/v1/alumnos` y no `/api/v1/escuelas/3/alumnos`. Así no se puede pedir otra escuela cambiando un número.
- **Cuatro zonas**, una por tipo de uso:

| Zona | Prefijo | Quién |
|---|---|---|
| Escuela | `/api/v1/...` | Administrador de la escuela activa |
| Portal | `/api/v1/portal/...` | Tutor, en la escuela del portal por el que entró (RN-45) |
| Plataforma | `/api/v1/plataforma/...` | Superadministrador: escuelas y modo soporte (RN-43) |
| Público | `/api/v1/publico/{escuela}/...` | Sin sesión, para el sitio público de cada escuela |

- **Nombres en castellano, en plural y en minúscula**, con guiones si hace falta: `alumnos`, `pagos`, `pedidos-indumentaria`.
- **Las acciones que no son crear, leer, editar o borrar** se nombran con un sustantivo, como un recurso dentro de otro. Por ejemplo, `POST /pagos/{id}/anulacion` anula un pago y `POST /meses/2027-03/apertura` abre un mes.

### Pedidos y respuestas

- **Listados paginados** con `?pagina=0&tamano=50`, con un tamaño máximo de 100 (RNF-02). Los filtros van en la consulta, por ejemplo `?categoria=7&estado=activo`. La respuesta trae los datos, la página, el tamaño y el total.
- **Importes como texto** con dos decimales, por ejemplo `"12500.00"`, porque los números con decimales de JavaScript pueden perder centavos.
- **Fechas** en formato `AAAA-MM-DD` y meses en formato `AAAA-MM`. Los momentos exactos, como la hora de un pago, en ISO 8601 con zona horaria.
- **Los datos de las tablas no se exponen directo.** Cada endpoint tiene sus objetos de entrada y salida, con solo los campos que corresponden a ese uso.

### Errores

- Los errores usan el formato **Problem Details** (RFC 9457, `application/problem+json`).
- Cada error trae un código, que es la regla que se violó cuando la hay, y un mensaje para mostrar. Por ejemplo, el código `RN-18` con el mensaje "El pago ya está anulado".
- Códigos HTTP: 400 para datos inválidos, 401 sin sesión, 403 sin permiso, 404 si no existe **o es de otra escuela**, 409 por un conflicto con el estado actual y 422 por una regla de negocio.
- Pedir un dato de otra escuela responde 404, igual que si no existiera, para no revelar que existe.

### Pagos y datos sensibles

- **Pagos idempotentes.** El pago lleva el identificador que genera el dispositivo ([ADR-012](0012-sincronizacion-sin-conexion.md)). Si llega dos veces, la segunda respuesta es la misma que la primera y no se duplica nada.
- **Los datos de salud tienen su propio endpoint** (`/alumnos/{id}/salud`), solo para administradores. Nunca vienen dentro de un alumno ni de un listado (RNF-10). El apto médico se descarga con un enlace que vence en 5 minutos ([ADR-013](0013-archivos-y-despliegue.md)).
- **Seguridad de los pedidos.** La sesión va en una cookie, y los pedidos que modifican datos llevan el token CSRF ([ADR-011](0011-inicio-de-sesion.md)).

### Documentación

- La especificación **OpenAPI** se genera desde el código con `@nestjs/swagger` (actualizado el 2026-12-16, [ADR-016](0016-backend-nestjs-en-vercel.md)) y se publica como una página navegable donde se pueden probar los endpoints, solo en desarrollo.
- **De la especificación sale el cliente de la aplicación web** (actualizado el 2026-12-22, #32). El backend la guarda en `backend/openapi.json` y la aplicación genera de ahí sus tipos. La integración continua falla si alguno de los dos queda viejo.
- La [lista de endpoints por módulo](../05-arquitectura/api.md) es el diseño previo, y se mantiene al día con la especificación.

## Alternativas consideradas

- **La escuela en la dirección** (`/escuelas/{id}/alumnos`). Es común en sistemas con varios clientes, pero obliga a comparar en cada pedido el número de la dirección con la escuela de la sesión, y un olvido expone datos de otra escuela.
- **Nombres en inglés.** Son lo más común en APIs públicas, pero el dominio, las reglas y el modelo de datos están en castellano, y traducirlos agrega una capa de confusión.
- **Importes como números.** Son más cómodos, pero se arriesga a perder centavos en el navegador.
- **Escribir primero la especificación OpenAPI a mano** y generar el código desde ella. Sirve cuando varios equipos trabajan en paralelo sobre el mismo contrato. Acá la misma persona hace el frontend y el backend, y la lista de endpoints alcanza como diseño previo.
- **GraphQL.** Permite pedir solo los campos necesarios, pero agrega complejidad, y los permisos por campo se vuelven más difíciles de probar.

## Consecuencias

- Los endpoints de todos los módulos se ven parecidos, lo que facilita escribirlos, probarlos y documentarlos.
- Las pruebas de RNF-05 piden datos de otra escuela y esperan un 404.
- El frontend convierte los importes de texto con una biblioteca de decimales o con enteros en centavos.
- Una app de celular futura puede usar la misma API sin cambios.
