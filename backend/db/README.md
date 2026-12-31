# Base de datos

El esquema de PostgreSQL se crea solo con migraciones SQL, aplicadas con Flyway por línea de comandos ([`scripts/migrar.sh`](../scripts/migrar.sh), [ADR-016](../../docs/adr/0016-backend-nestjs-en-vercel.md)). Nunca se genera desde Prisma.

## Migraciones (`migraciones/`)

| Versión | Contenido | Documentación |
|---|---|---|
| V1 | Las 34 tablas, con sus claves primarias, foráneas y únicas | [Modelo lógico](../../docs/04-modelo-de-datos/modelo-logico.md) |
| V2 | Restricciones de valores, unicidades según el estado y regla de no cambiar la escuela | [Claves y restricciones](../../docs/04-modelo-de-datos/restricciones.md) |
| V3 | Índices | [Índices, vistas y transacciones](../../docs/04-modelo-de-datos/indices-vistas-transacciones.md) |
| V4 | Vistas de deuda, saldo a favor, recaudación y estado del alumno | Ídem, sección 3 |
| V5 | Forma de pago habilitada o deshabilitada | [Modelo físico](../../docs/04-modelo-de-datos/modelo-fisico.md) |
| V6 | Seguridad por filas entre escuelas y funciones que cruzan escuelas | Ídem, sección 1 |
| V7 | Permisos del usuario de la aplicación | Ídem, sección 2 |
| V8 | Anonimización de escuelas dadas de baja y borrado de preinscripciones rechazadas | Ídem, sección 3 |
| V9 | Código de la escuela, enlaces para restablecer la contraseña y origen de cada preinscripción | [Modelo lógico](../../docs/04-modelo-de-datos/modelo-logico.md) y [API](../../docs/05-arquitectura/api.md) |
| V10 | Sesiones abiertas y nombre de los administradores | [ADR-011](../../docs/adr/0011-inicio-de-sesion.md) y [modelo lógico](../../docs/04-modelo-de-datos/modelo-logico.md) |
| V11 | Distinguir los enlaces para restablecer la contraseña de las invitaciones | [Modelo lógico](../../docs/04-modelo-de-datos/modelo-logico.md) |
| V12 | Modo soporte: acceso que abrió cada sesión, hora de salida y listado de todos los accesos | Ídem y [modelo físico](../../docs/04-modelo-de-datos/modelo-fisico.md) |
| V13 | Búsqueda sin acentos e identidad de un tutor de otra escuela | Ídem |
| V14 | Fecha en que se anonimizó cada escuela | Ídem |
| V15 | Planilla de preinscripciones de cada escuela | Ídem |
| V16 | Más de una preinscripción aprobada por alumno | Ídem |
| V17 | Importe con descuento al peso y recargos de un mes que se abre de nuevo | Ídem |
| V18 | Importe de todas las cuotas, también las anuladas | [Vistas](../../docs/04-modelo-de-datos/indices-vistas-transacciones.md) |
| V19 | La clave que evita registrar dos veces un pedido de indumentaria | [Restricciones](../../docs/04-modelo-de-datos/restricciones.md) |
| R (`R__catalogos.sql`) | Catálogos de la plataforma: disciplinas y formas de pago | [Modelo lógico](../../docs/04-modelo-de-datos/modelo-logico.md) |

`R__catalogos.sql` es una migración *repetible*: Flyway la corre después de las demás, y de nuevo cada vez que cambia. Solo agrega lo que falta; no borra ni renombra. Para sumar una disciplina, se agrega a la lista.

En los entornos con datos ficticios, V100 ya está aplicada cuando llega una versión nueva. Por eso `migrar.sh --con-datos-prueba` deja que Flyway aplique números menores (`outOfOrder`); en producción el orden es estricto.

Una migración con versión (V) ya aplicada no se modifica: cualquier cambio va en una versión nueva. Después de agregarla, se aplica y se actualiza el modelo de Prisma con `npm run prisma:leer-base` (ver el [README del backend](../README.md)).

V2 usa la extensión `btree_gist`, que viene con PostgreSQL y está disponible en los servicios administrados habituales.

## Usuarios de la base

Antes de la primera migración se crean, una vez por servidor, los usuarios `gestion_owner` (Flyway) y `gestion_app` (backend) con [`backend/scripts/crear-usuarios.sql`](../scripts/crear-usuarios.sql). Flyway se conecta como `gestion_owner` y el backend como `gestion_app`, para que se le aplique la seguridad por filas. Las contraseñas van en variables de entorno.

## Datos ficticios (`datos-prueba/`)

`V100__datos_ficticios.sql` carga una escuela de demostración con seis alumnos, cuotas, pagos, recibos, un evento y un pedido. Ninguno de los datos corresponde a personas reales. La contraseña de todos los usuarios es `demo1234`. `V101` completa su preinscripción con todos los datos que guarda la importación.

Solo se carga en desarrollo y en las pruebas: el servicio `migraciones` de Docker Compose y `scripts/migrar.sh --con-datos-prueba` agregan esa carpeta. En producción se usa solo `migraciones/`.

Usa la extensión `pgcrypto` para generar las contraseñas.

## Pruebas (`pruebas/`)

| Archivo | Para qué |
|---|---|
| `pruebas-restricciones.sql` | 34 casos válidos e inválidos de las restricciones. Se ejecuta sobre una base vacía con las migraciones y muestra cuáles pasaron. |
| `pruebas-seguridad.sql` | 33 casos de aislamiento entre escuelas y permisos, con los datos ficticios de V100. Las consultas corren como `gestion_app`. |
| `pruebas-anonimizacion.sql` | 24 casos de la anonimización y del borrado de preinscripciones rechazadas, con los datos ficticios de V100. |
| `pruebas-restauracion.sql` | 12 comprobaciones de una base restaurada, que no dependen de los datos. La corren `backend/scripts/restaurar-base.sh` y `probar-base.sh`. |
| `volumen-referencia.sql` | Datos ficticios con el volumen de referencia de los RNF, en 5 escuelas (500.000 cuotas). |

`backend/scripts/probar-base.sh` crea una base desde cero como en producción y corre esas pruebas, salvo la de volumen; la integración continua lo ejecuta en cada PR que toca la base.

`backend/scripts/medir-consultas.py` mide las consultas frecuentes con `EXPLAIN (ANALYZE, BUFFERS)` sobre esos datos.
