# Base de datos

El esquema de PostgreSQL se crea solo con migraciones de Flyway ([ADR-007](../../../../../docs/adr/0007-stack-tecnologico.md)). Nunca se genera desde Hibernate.

## Migraciones (`migration/`)

| Versión | Contenido | Documentación |
|---|---|---|
| V1 | Las 34 tablas, con sus claves primarias, foráneas y únicas | [Modelo lógico](../../../../../docs/04-modelo-de-datos/modelo-logico.md) |
| V2 | Restricciones de valores, unicidades según el estado y regla de no cambiar la escuela | [Claves y restricciones](../../../../../docs/04-modelo-de-datos/restricciones.md) |
| V3 | Índices | [Índices, vistas y transacciones](../../../../../docs/04-modelo-de-datos/indices-vistas-transacciones.md) |
| V4 | Vistas de deuda, saldo a favor, recaudación y estado del alumno | Ídem, sección 3 |

Una migración ya aplicada no se modifica: cualquier cambio va en una versión nueva.

V2 usa la extensión `btree_gist`, que viene con PostgreSQL y está disponible en los servicios administrados habituales.

## Datos ficticios (`datos-prueba/`)

`V100__datos_ficticios.sql` carga una escuela de demostración con seis alumnos, cuotas, pagos, recibos, un evento y un pedido. Ninguno de los datos corresponde a personas reales. La contraseña de todos los usuarios es `demo1234`.

Solo se carga en desarrollo, agregando esa carpeta a las ubicaciones de Flyway en el perfil de desarrollo:

```properties
spring.flyway.locations=classpath:db/migration,classpath:db/datos-prueba
```

Usa la extensión `pgcrypto` para generar las contraseñas.

## Pruebas (`src/test/resources/db/`)

| Archivo | Para qué |
|---|---|
| `pruebas-restricciones.sql` | 34 casos válidos e inválidos de las restricciones. Se ejecuta sobre una base vacía con V1 a V4 y muestra cuáles pasaron. |
| `volumen-referencia.sql` | Datos ficticios con el volumen de referencia de los RNF, en 5 escuelas (500.000 cuotas). |

`backend/scripts/medir-consultas.py` mide las consultas frecuentes con `EXPLAIN (ANALYZE, BUFFERS)` sobre esos datos.
