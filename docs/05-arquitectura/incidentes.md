# Incidentes y vuelta a la versión anterior

Qué hacer si algo deja de funcionar, si una publicación salió mal o si alguien entró donde no debía (#146, #147).

## Cómo te enterás

| Aviso por mail | Qué pasó | Seguir en |
|---|---|---|
| **UptimeRobot** | La aplicación o la API no responden | [No responde](#no-responde) |
| **Vigilancia** (GitHub) | La aplicación, la API o la base no responden | [No responde](#no-responde) |
| **Aplicación web**, paso "abre y se comunica con la API" | La versión recién publicada no funciona | [Volver a la versión anterior](#volver-a-la-version-anterior) |
| **Publicar la API** | Falló una migración o la API nueva no responde | [Volver a la versión anterior](#volver-a-la-version-anterior) |
| **Respaldar la base** o **Tareas diarias** | No salió la copia o una tarea de la noche | [Respaldos](respaldos.md#si-algo-falla) y [tareas programadas](publicacion.md#tareas-programadas) |

UptimeRobot mira la aplicación y la API cada 5 minutos, y avisa cuando se caen y cuando vuelven. Es el aviso más rápido.

La vigilancia de GitHub (`vigilancia.yml`) está programada cada 15 minutos, pero GitHub la demora: entre el 31/12/2026 y el 1/1/2027 pasó hasta 7 horas sin correr. Es la única que mira la base. Comprueba la aplicación y la API en cada corrida, y la base una vez por hora, para no gastar las horas gratis de Neon. Reintenta durante un minuto y medio antes de avisar. Mientras el problema sigue, llega un mail por corrida. Cuando se arregla, dejan de llegar.

GitHub además apaga las corridas programadas después de 60 días sin actividad en el repositorio. Los mails le llegan a quien creó o cambió por última vez el horario del flujo.

## No responde

1. Abrir [la aplicación](https://app.sportgestor.com.ar) y [la salud de la API](https://api.sportgestor.com.ar/api/v1/salud). Si las dos andan, fue un corte pasajero: el próximo control da verde.
2. Mirar si el problema es de un proveedor: [Vercel](https://www.vercel-status.com), [Neon](https://neonstatus.com), [Cloudflare](https://www.cloudflarestatus.com). Si es así, esperar y [avisar a las escuelas](#avisar-a-las-escuelas).
3. Si empezó después de una publicación, [volver a la versión anterior](#volver-a-la-version-anterior).
4. Si la API responde pero la base no, entrar a Neon. Si se terminaron las 100 horas de cómputo del mes, la base queda suspendida hasta el mes siguiente o hasta pasar al plan Launch.
5. El motivo exacto está en Vercel, en el proyecto `sportgestor-api`, pestaña *Logs*.

Mientras tanto se puede seguir cobrando: los pagos se cargan sin conexión y se envían solos después.

## Volver a la versión anterior

**Los datos no se tocan.** Se cambia solo el programa. La base queda como está, con lo que se haya cargado.

### La aplicación

1. En Cloudflare, *Workers & Pages → app-sportgestor → Deployments*.
2. En la versión anterior de producción, los tres puntos → *Rollback to this deployment* y confirmar.
3. Abrir la aplicación y recargar. Quien la tenía abierta recibe la versión anterior al volver a abrirla.

### La API

1. En Vercel, proyecto `sportgestor-api`, *Instant Rollback* en el recuadro de producción. El plan Hobby permite volver solo a la inmediata anterior.
2. Confirmar y abrir [la salud de la API](https://api.sportgestor.com.ar/api/v1/salud): tiene que decir `UP`.
3. **Al publicar el arreglo, tocar *Manage* en ese mismo recuadro y elegir la versión nueva.** Después de una vuelta atrás, Vercel deja de poner en línea las publicaciones nuevas hasta que se hace este paso, aunque "Publicar la API" termine en verde.

Si el error está en las dos, volver primero la aplicación y después la API.

### Las migraciones

Flyway no deshace migraciones, y no hace falta: la versión anterior de la API tiene que funcionar con la base nueva. Para que eso se cumpla:

- Una migración puede agregar tablas, columnas que acepten vacío e índices, o quitar restricciones.
- Para borrar o renombrar una columna se usan dos publicaciones: primero la API deja de usarla y, en la siguiente, se borra.
- Si una migración rompió algo, se corrige con otra migración. Las ya aplicadas no se editan.

Si una migración dañó datos, frenar los cambios y seguir [Recuperar la base de verdad](respaldos.md#recuperar-la-base-de-verdad). El historial de Neon guarda solo 6 horas.

### Dejar el código al día

La vuelta atrás no cambia `main`. Después hay que revertir el PR con el botón *Revert* de GitHub, o abrir uno con el arreglo.

## Alguien entró donde no debía

Primero cortar el acceso, después averiguar.

### Cerrar la entrada

| Situación | Qué hacer |
|---|---|
| Un administrador perdió el celular o alguien sabe su contraseña | Que pida un enlace en "Olvidé mi contraseña". Al usarlo se cierran todas sus sesiones. |
| Un administrador ya no tiene que entrar | Darlo de baja en *Configuración → Administradores*. Se cierran sus sesiones. |
| Toda una escuela está comprometida | Darla de baja desde la plataforma. Se cierran sus sesiones, y se puede reactivar dentro de los 6 meses. |
| No se sabe quién fue | Cerrar todas las sesiones, con la consulta de abajo. |

En Neon, *SQL Editor*, base `gestion`:

```sql
-- Las de una persona
delete from sesion where usuario_id = (select id from usuario where lower(mail) = lower('persona@ejemplo.com'));

-- Las de todos: cada uno tiene que volver a ingresar
delete from sesion;
```

### Si se filtró una clave

Crear la nueva en el proveedor, cargarla en los secretos de GitHub, correr "Publicar la API" y recién entonces borrar la vieja. Qué es cada una y dónde se crea está en [Secretos y variables](publicacion.md#secretos-y-variables). La de la base (`DB_APP_PASSWORD`) se cambia corriendo antes "Preparar la publicación de la API".

Un secreto que llegó al repositorio se considera filtrado aunque se borre: queda en el historial.

### Averiguar qué pasó

La auditoría guarda quién hizo cada cambio y no se puede modificar:

```sql
select a.fecha at time zone 'America/Argentina/Buenos_Aires' as fecha, u.mail, a.escuela_id, a.entidad, a.entidad_id, a.accion
from auditoria a left join usuario u on u.id = a.usuario_id
where a.fecha > now() - interval '2 days'
order by a.fecha desc;
```

Anotar desde cuándo, qué escuelas y qué datos quedaron expuestos. Las consultas que solo leen datos no quedan en la auditoría.

## Avisar a las escuelas

Avisar cuando el corte pasa de una hora en horario de uso, cuando se perdió algo que hay que volver a cargar, o siempre que se hayan expuesto datos.

> Hola. Desde las [hora] SportGestor no funciona bien: [qué no se puede hacer]. Lo que ya cargaste está guardado. Podés seguir registrando cobros en el celular: se envían solos cuando vuelva. Te aviso apenas esté resuelto.

Si se expusieron datos personales, decir además qué datos, de quiénes, desde cuándo y qué se hizo. Hay datos de menores y de salud: qué corresponde informar a las familias y a la autoridad se define en la consulta legal (#159).

## Después

Escribir en una minuta qué pasó, cuánto duró, cómo se detectó y qué se cambia para que no se repita. Si hace falta código, abrir un issue.

## Pruebas de esta guía

| Fecha | Qué se probó | Resultado |
|---|---|---|
| 31/12/2026 | En una base local con todas las migraciones, volver la API a la versión anterior (de la #145 a la #144, con la migración `V16` ya aplicada) | Arrancó, la sesión abierta siguió sirviendo y no se perdió ningún dato |
| 31/12/2026 | Cerrar las sesiones de una persona con la consulta de esta página, en la base local | La sesión dejó de servir en el momento |
| 31/12/2026 | El control de la vigilancia con la aplicación caída y con la base caída, en local | Falló y nombró lo que no respondía |
| Pendiente | Volver atrás en Cloudflare y en Vercel, y recibir el mail de aviso | |
