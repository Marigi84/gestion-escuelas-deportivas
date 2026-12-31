# Modelo físico

Este documento completa el [modelo lógico](modelo-logico.md) con lo que depende de PostgreSQL y de la operación del sistema: la seguridad por filas que separa las escuelas, los usuarios de la base y sus permisos, la anonimización de los datos personales y los respaldos.

| Migración | Contenido | Sección |
|---|---|---|
| V5 | Forma de pago habilitada o deshabilitada | [4](#4-formas-de-pago-deshabilitadas) |
| V6 | Seguridad por filas y funciones que cruzan escuelas | [1](#1-seguridad-por-filas) |
| V7 | Permisos del usuario de la aplicación | [2](#2-usuarios-de-la-base-y-permisos) |
| V8 | Anonimización y borrado de preinscripciones rechazadas | [3](#3-anonimizacion-y-borrado-de-datos-personales) |

## 1. Seguridad por filas

### 1.1 Para qué

[ADR-006](../adr/0006-aislamiento-multiescuela.md) pide una **doble barrera** entre escuelas. La primera es el filtro por escuela en cada consulta de la aplicación. La segunda es la seguridad por filas (*Row Level Security*, RLS) de PostgreSQL: cada tabla tiene una política que dice qué filas puede ver y modificar una conexión. Si una consulta se olvida del filtro, la base lo aplica igual, y una escuela nunca ve datos de otra.

### 1.2 Cómo funciona

Al empezar cada transacción, el backend fija la escuela activa y el usuario que inició sesión:

```sql
set local app.escuela_id = '1';
set local app.usuario_id = '2';
```

`set local` dura solo hasta el final de la transacción. Así, una conexión que vuelve al *pool* no conserva la escuela de la operación anterior.

Cada tabla con `escuela_id` tiene esta política:

```sql
alter table alumno enable row level security;
create policy rls_escuela on alumno using (escuela_id = escuela_activa());
```

`escuela_activa()` lee el valor fijado y devuelve nulo si no hay ninguno. La política vale para leer, insertar, modificar y borrar:

- Una consulta solo devuelve filas de la escuela activa, aunque no tenga `where`.
- Insertar o modificar una fila con otra escuela da error.
- **Sin escuela fijada no se ve ninguna fila.** Si el backend se olvida de fijarla, falla sin mostrar nada.

Las vistas usan `security_invoker = true`, así que aplican la política de las tablas que consultan. El filtro de la política usa los índices que empiezan por `escuela_id` (I-01 a I-15).

**Costo.** Se repitieron las mediciones de [índices, vistas y transacciones](indices-vistas-transacciones.md) sobre el volumen de referencia, como dueño de las tablas (sin seguridad por filas) y como `gestion_app` (con ella). Las diferencias son de décimas de milisegundo en las consultas de un alumno y de 102 a 119 ms en la más pesada, los deudores de la escuela. Las cuotas para el recargo diario (C-10) bajan de 46 a 4 ms porque, con la seguridad por filas, la consulta solo recorre la escuela activa; por eso el proceso automático trabaja escuela por escuela.

| Consulta | Sin seguridad por filas | Con seguridad por filas |
|---|---|---|
| C-01 Deuda de un alumno | 0,3 ms | 0,3 ms |
| C-03 Deudores de la escuela | 102 ms | 119 ms |
| C-04 Recaudación de un mes | 11 ms | 11 ms |
| C-06 Buscar alumno por apellido | 0,2 ms | 0,7 ms |
| C-07 Recibos de un alumno | 0,1 ms | 0,1 ms |
| C-10 Cuotas para el recargo diario | 46 ms (5 escuelas) | 4 ms (1 escuela) |

### 1.3 Escuela activa de cada usuario

| Usuario | Escuela activa |
|---|---|
| Administrador | La que eligió al iniciar sesión, validada contra `usuario_escuela`. Trabaja con una escuela a la vez (RF-03). |
| Superadministrador en modo soporte | La escuela a la que entra; el acceso queda en `acceso_soporte` (RN-43). |
| Tutor | La del portal por el que entra. Cada escuela tiene su portal, y en él el tutor ve solo a sus hijos de esa escuela (RN-45). |
| Formulario público de preinscripción | La de la página de la escuela. |
| Procesos automáticos (abrir el mes, recargos) | Recorren las escuelas de a una y fijan cada una. |

Que el tutor vea solo a sus hijos dentro de la escuela lo controla el backend, que valida el vínculo en `alumno_tutor` (HU-12, criterio 3). La base garantiza que nunca vea datos de otra escuela.

### 1.4 Tablas con una política propia

| Tabla | Política | Motivo |
|---|---|---|
| Las 26 restantes con `escuela_id` | Filas de la escuela activa | ADR-006 |
| `usuario_escuela` | Además, cada usuario ve sus propios vínculos | Elegir la escuela al iniciar sesión, antes de tener una escuela activa |
| `auditoria` | Leer los de la escuela activa; registrar los de la escuela activa o de plataforma (sin escuela) | Los eventos de plataforma no tienen escuela. No hay política para modificar ni borrar (ver 2.2). |
| `acceso_soporte` | Además, el superadministrador ve los de todas las escuelas (V12). Registrar uno exige tener esa escuela activa. | Listado de accesos en modo soporte (RN-43) |
| `tutor` (global) | La escuela ve los tutores vinculados a sus alumnos; el tutor se ve a sí mismo | Un tutor es una sola persona en toda la plataforma (RN-45) |

`escuela`, `usuario`, `disciplina` y `forma_pago` son globales y no tienen datos de una escuela en particular.

`sesion` (V10) tiene `escuela_id` pero **no tiene seguridad por filas**: se busca con el hash de la cookie antes de saber la escuela, y de ella sale la escuela activa que usan las demás. Es la única excepción.

### 1.5 Funciones que cruzan escuelas

Algunas operaciones necesitan mirar fuera de la escuela activa. Se hacen con funciones que corren con los permisos del dueño de las tablas (`security definer`). Cada una valida sus condiciones y devuelve solo lo necesario.

| Función | Para qué | Qué devuelve |
|---|---|---|
| `tutor_id_por_dni(dni)` | Saber si el tutor ya existe por un hijo en otra escuela | Solo el id, sin datos de la otra escuela |
| `identidad_de_tutor(dni)` | Confirmar quién es antes de vincularlo (V13, RN-29) | Nombre, apellido y si ya es tutor en la escuela activa |
| `vincular_tutor(alumno, dni, …)` | Vincular un alumno de la escuela activa con un tutor; si no existe, lo crea con su usuario | El id del tutor. Rechaza alumnos de otra escuela. |
| `usuario_id_tutor(dni)` | Inicio de sesión del tutor en el portal de la escuela activa | Su usuario, solo si tiene un hijo en esa escuela |
| `cerrar_acceso_soporte()` | *Trigger* de `sesion` (V12): anota la salida del modo soporte cuando se borra la sesión, sea cual sea la escuela activa | Nada |
| `mis_alumnos()` | Lista del portal | Los hijos del tutor en la escuela activa |
| `anonimizar_escuela(id)` y `borrar_preinscripciones_rechazadas()` | Sección 3 | Cantidad de filas afectadas |

## 2. Usuarios de la base y permisos

### 2.1 Mínimo privilegio

La aplicación no se conecta con un usuario que puede hacer todo. Si alguien aprovechara un error del backend, solo podría hacer lo que ese usuario tiene permitido.

| Usuario | Quién lo usa | Qué puede |
|---|---|---|
| `gestion_owner` | Flyway, al aplicar migraciones | Es dueño del esquema: crea y cambia tablas. No se le aplica la seguridad por filas. La aplicación nunca lo usa. |
| `gestion_app` | El backend | Leer, insertar y modificar datos, siempre filtrado por la seguridad por filas. No es superusuario, no es dueño de las tablas y no puede saltear la seguridad por filas. |

Los dos se crean una vez por servidor con [`crear-usuarios.sql`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/scripts/crear-usuarios.sql), antes de la primera migración. Flyway no crea usuarios. Las contraseñas llegan por variables de entorno y nunca se guardan en el repositorio.

### 2.2 Qué no puede hacer `gestion_app`

- **Borrar**, salvo `sesion`, porque cerrar una sesión es borrarla (V10), y cinco tablas de vínculos donde quitar algo es una operación normal: `escuela_disciplina`, `escuela_forma_pago`, `alumno_tutor`, `configuracion_recargo` (el segundo escalón es opcional) y `grupo_familiar` (un grupo que quedó vacío). Desde V17 también `mes_recargo`: al volver a abrir un mes anulado se reemplazan sus escalones, y los anteriores quedan en la auditoría. Lo contable nunca se borra ([ADR-008](../adr/0008-historial-y-auditoria.md)).
- **Modificar o borrar la auditoría.** Solo puede registrar y leer.
- **Crear, cambiar o vaciar tablas**, ni desactivar la seguridad por filas.

Las tablas que se creen en migraciones futuras reciben los mismos permisos básicos (leer, insertar y modificar). Una prueba falla si una tabla con `escuela_id` queda sin seguridad por filas, salvo `sesion` (ver 1.4).

### 2.3 Límites

| Límite | Valor | Para qué |
|---|---|---|
| `statement_timeout` | 30 s | Una consulta muy lenta se corta en lugar de ocupar el servidor. La consulta frecuente más lenta, los deudores de la escuela, tarda medio segundo ([índices, vistas y transacciones](indices-vistas-transacciones.md), sección 3). |
| `idle_in_transaction_session_timeout` | 60 s | Una transacción abierta sin actividad se cierra, para que no deje filas bloqueadas (por ejemplo, el numerador de recibos). |

## 3. Anonimización y borrado de datos personales

### 3.1 Escuela dada de baja (RN-42)

Seis meses después de la baja de una escuela, la [tarea diaria](../05-arquitectura/publicacion.md#tareas-programadas) llama a `anonimizar_escuela(id)`. La función también olvida su planilla de preinscripciones. Antes de llamarla, borra del almacenamiento la carpeta privada de la escuela, con los aptos médicos; si no puede, no la anonimiza y lo reintenta al día siguiente. Todo se hace en una transacción. Si la escuela no está dada de baja hace 6 meses o más, la función da error y no toca nada. Al terminar queda la fecha en `escuela.fecha_anonimizacion` (V14), así que no se repite. Si se restaura una copia anterior, esa fecha vuelve a estar vacía y la tarea la anonimiza de nuevo.

| Datos | Qué pasa |
|---|---|
| Alumnos | Nombre y apellido "Anonimizado"; sin domicilio, colegio ni observaciones. El DNI se reemplaza por un número que no puede ser real y sigue siendo único (`00000123`). De la fecha de nacimiento queda solo el año, que alcanza para las estadísticas por categoría. |
| Datos de salud | Se vacían. |
| Tutores | Se anonimizan **solo si no tienen hijos en otra escuela activa**, y su usuario queda de baja. Un tutor con un hijo en otra escuela conserva sus datos y su acceso a ese portal. |
| Administradores | Los que solo administraban esa escuela quedan sin nombre ni mail y de baja. El superadministrador no se toca. |
| Sesiones | Se cierran las de esa escuela y las de los usuarios que quedan de baja (V10). |
| Preinscripciones | Las pendientes se borran; las demás quedan sin datos. |
| Textos libres | Motivos de anulaciones, ajustes y bajas, descripciones de operaciones y pedidos: se reemplazan, porque pueden nombrar personas. |
| Auditoría | Se conservan la fecha, el usuario, la entidad y la acción; se quita el detalle. La anonimización queda registrada. |
| Importes, estados, fechas y numeración de recibos | **No cambian**, para que la información contable siga cerrando. |

### 3.2 Preinscripciones rechazadas (RN-27)

Una tarea diaria llama a `borrar_preinscripciones_rechazadas()`, que vacía los datos personales de las preinscripciones rechazadas hace más de 30 días, en todas las escuelas. La preinscripción queda con su estado, sus fechas y quién la resolvió.

## 4. Formas de pago deshabilitadas

Las pruebas de permisos mostraron que una escuela no podía dejar de aceptar una forma de pago que ya había usado: la fila de `escuela_forma_pago` no se puede borrar porque la referencian los pagos anteriores, y debe seguir así para que esos pagos conserven su forma. V5 agrega la columna `habilitada` (RN-11):

- Deshabilitar una forma de pago la quita de las opciones para pagos nuevos (S-18, que controla el servicio).
- Los pagos y devoluciones anteriores la conservan.
- La clave foránea R-49 sigue exigiendo que la forma sea una de las de la escuela.

## 5. Respaldos y recuperación

[RNF-23](../02-requisitos/requisitos-no-funcionales.md) pide perder como máximo 24 horas de datos (RPO) y recuperar el servicio en 4 horas o menos (RTO). El procedimiento, la configuración y cómo recuperar la base están en [Respaldos y restauración](../05-arquitectura/respaldos.md).

| Respaldo | Frecuencia | Dónde | Para qué |
|---|---|---|---|
| Historial del servicio administrado | Continuo (6 horas en Neon gratis) | En el proveedor | Deshacer un error reciente, a cualquier minuto |
| Copia lógica propia (`pg_dump`) | Diaria | Fuera del proveedor | Recuperar un error más viejo, o todo si falla el proveedor o se cierra la cuenta |

- **Retención: 30 días.** Lo que se anonimiza o se borra desaparece también de los respaldos en un mes (RN-42).
- **Cifrado:** los respaldos tienen datos de menores, así que se guardan cifrados y con acceso restringido.
- **Restauración de prueba mensual:** se restaura el último respaldo en una base aparte, se comprueban la seguridad y la cantidad de filas de cada tabla, y se anota cuánto tardó, para verificar las 4 horas.

## 6. Pruebas

Se probó en PostgreSQL 16, con los datos ficticios de V100 y una segunda escuela en la que Laura, madre de dos alumnos de la escuela 1, tiene otro hijo. La base se crea como en producción: `crear-usuarios.sql`, migraciones aplicadas por `gestion_owner` y consultas como `gestion_app`.

| Archivo | Casos | Resultado |
|---|---|---|
| [`pruebas-seguridad.sql`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db/pruebas/pruebas-seguridad.sql) | 50 | Pasan los 50 |
| [`pruebas-anonimizacion.sql`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db/pruebas/pruebas-anonimizacion.sql) | 24 | Pasan los 24 |
| [`pruebas-restricciones.sql`](https://github.com/Marigi84/gestion-escuelas-deportivas/tree/main/backend/db/pruebas/pruebas-restricciones.sql), con V5 a V10 aplicadas | 34 | Pasan los 34 |

| Grupo | Casos |
|---|---|
| Configuración | Ninguna tabla con `escuela_id` sin seguridad por filas; `gestion_app` no la saltea; límites de tiempo. |
| Sin escuela activa | Alumnos, tutores y deuda devuelven cero filas. |
| Aislamiento | La escuela 2 no ve cuotas, pagos ni tutores de la 1; no inserta, modifica ni vincula alumnos de la 1; no registra auditoría de la 1. |
| Tutores y portal | Vincular un tutor que ya existe en otra escuela; en cada portal, Laura ve solo sus hijos de esa escuela; un tutor sin hijos en la escuela no entra. |
| Inicio de sesión | Un administrador de dos escuelas ve solo sus vínculos. Abrir y cerrar una sesión: permitido; una sesión de tutor sin escuela: rechazada. |
| Permisos | Borrar un pago o una cuota, vaciar, crear o cambiar una tabla, desactivar la seguridad por filas, modificar o borrar la auditoría: permiso denegado. Registrar auditoría y quitar una disciplina: permitido. |
| Formas de pago | Quitar una forma con pagos: rechazado. Deshabilitarla: permitido, y los pagos anteriores la conservan. |
| Anonimización | Antes de los 6 meses o sobre una escuela activa: rechazada. Alumnos, salud, tutores y usuarios anonimizados; Laura y el administrador de dos escuelas conservan sus datos; importes, recibos y numeración sin cambios; registro en la auditoría. |
| Preinscripciones rechazadas | Se vacían las de más de 30 días; las recientes se conservan. |

## 7. Para el despliegue

- Elegir el proveedor de PostgreSQL administrado y verificar que ofrezca respaldos diarios, recuperación a un minuto y la extensión `btree_gist`.
- Los archivos (logos y aptos médicos) y su borrado al anonimizar quedan definidos en [ADR-013](../adr/0013-archivos-y-despliegue.md).
- Programar las tareas: anonimización (diaria, hecha en #57), preinscripciones rechazadas (diaria), copia lógica (diaria) y restauración de prueba (mensual).
- Definir la conservación y el archivado de la auditoría ([ADR-008](../adr/0008-historial-y-auditoria.md)).
