-- Pruebas de la seguridad (docs/04-modelo-de-datos/modelo-fisico.md).
-- Se ejecutan con un superusuario sobre una base con V1 a V8 y los datos ficticios de V100,
-- creada con backend/scripts/crear-usuarios.sql. Las consultas corren como gestion_app.
set client_min_messages = warning;
create temp table resultado (n serial, prueba text, ok boolean);
grant all on resultado, resultado_n_seq to gestion_app;

create function pg_temp.debe_fallar(prueba text, sentencia text) returns void language plpgsql as $$
begin
  begin
    execute sentencia;
    insert into resultado (prueba, ok) values (prueba, false);
  exception when others then
    insert into resultado (prueba, ok) values (prueba || ' [' || sqlstate || ']', true);
  end;
end $$;

create function pg_temp.debe_dar(prueba text, consulta text, esperado text) returns void language plpgsql as $$
declare obtenido text;
begin
  begin
    execute consulta into obtenido;
    insert into resultado (prueba, ok) values (prueba || ' → ' || coalesce(obtenido, 'nulo'), obtenido is not distinct from esperado);
  exception when others then
    insert into resultado (prueba, ok) values (prueba || ' → ' || sqlerrm, false);
  end;
end $$;

-- Segunda escuela, con un hijo de Laura (tutor 1, usuario 3), cargada por el dueño
set role gestion_owner;
insert into escuela (nombre, codigo, estado, fecha_alta) values ('Otra Escuela Demo', 'otra-escuela-demo', 'activa', date '2027-01-05');
insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (2, '50999999', 'Pablo', 'Ejemplo', date '2015-01-01', 'Calle Demo 1');
insert into alumno_tutor (alumno_id, tutor_id, escuela_id, parentesco) values (7, 1, 2, 'Madre');
insert into usuario_escuela values (2, 2, 'activo', date '2027-01-05');
reset role;

-- Ninguna tabla con escuela_id queda sin seguridad por filas, salvo sesion: se busca antes de saber la escuela (V10)
select pg_temp.debe_dar('Tablas con escuela_id sin seguridad por filas',
  $$select string_agg(c.relname, ',') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
      and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'escuela_id')$$, 'sesion');

set role gestion_app;

-- Usuario de la aplicación
select pg_temp.debe_dar('gestion_app no saltea la seguridad por filas',
  $$select (rolsuper or rolbypassrls)::text from pg_roles where rolname = current_user$$, 'false');
select pg_temp.debe_dar('Límites de tiempo de gestion_app', $$select (select string_agg(x, ', ' order by x) from unnest(rolconfig) x) from pg_roles where rolname = 'gestion_app'$$,
  'idle_in_transaction_session_timeout=60s, statement_timeout=30s');

-- Sin escuela activa no se ve nada
select pg_temp.debe_dar('Sin escuela: alumnos', $$select count(*)::text from alumno$$, '0');
select pg_temp.debe_dar('Sin escuela: tutores', $$select count(*)::text from tutor$$, '0');
select pg_temp.debe_dar('Sin escuela: deuda', $$select count(*)::text from v_deuda$$, '0');

-- Escuela 2 no ve nada de la escuela 1
set app.escuela_id = '2';
select pg_temp.debe_dar('Escuela 2: alumnos', $$select count(*)::text from alumno$$, '1');
select pg_temp.debe_dar('Escuela 2: cuotas de la escuela 1', $$select count(*)::text from cuota$$, '0');
select pg_temp.debe_dar('Escuela 2: pagos de la escuela 1', $$select count(*)::text from pago$$, '0');
select pg_temp.debe_dar('Escuela 2: solo el tutor de su alumno', $$select string_agg(nombre, ',') from tutor$$, 'Laura');
select pg_temp.debe_fallar('Escuela 2 inserta un alumno en la escuela 1',
  $$insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (1, '51111111', 'X', 'Y', date '2015-01-01', 'Z')$$);
select pg_temp.debe_dar('Escuela 2 modifica alumnos de la escuela 1', $$with u as (update alumno set domicilio = 'X' where escuela_id = 1 returning 1) select count(*)::text from u$$, '0');
select pg_temp.debe_fallar('Escuela 2 vincula un alumno de la escuela 1',
  $$select vincular_tutor(1, '20555555', 'Nuevo', 'Tutor', '011', null, 'Abuela', 'hash')$$);
select pg_temp.debe_dar('Escuela 2 vincula a un tutor que ya existe en la 1',
  $$select vincular_tutor(7, '20222222', null, null, null, null, 'Padre', null)::text$$, '2');
select pg_temp.debe_fallar('Escuela 2 registra auditoría de la escuela 1',
  $$insert into auditoria (fecha, escuela_id, entidad, entidad_id, accion) values (now(), 1, 'alumno', '1', 'prueba')$$);

-- Búsqueda y tutores de otras escuelas (V13)
select pg_temp.debe_dar('Escuela 2: de un tutor de la 1 ve solo quién es',
  $$select nombre || ' ' || apellido || ' ' || en_la_escuela from identidad_de_tutor('20333333')$$, 'Sofía Prueba false');
select pg_temp.debe_dar('Escuela 2: no ve su contacto', $$select telefono from tutor where dni = '20333333'$$, null);
select pg_temp.debe_dar('Escuela 2: un DNI que no existe', $$select nombre from identidad_de_tutor('29999999')$$, null);
reset app.escuela_id;
select pg_temp.debe_dar('Sin escuela activa no se puede identificar a nadie', $$select nombre from identidad_de_tutor('20333333')$$, null);
set app.escuela_id = '2';
select pg_temp.debe_dar('Buscar sin acentos ni mayúsculas', $$select para_buscar('ÁNGEL Ñandú Güemes')$$, 'angel nandu guemes');

-- Portal (RN-45): misma cuenta, cada escuela muestra solo sus hijos
select pg_temp.debe_dar('Portal escuela 2: Sofía no entra', $$select usuario_id_tutor('20333333')::text$$, null);
select pg_temp.debe_dar('Portal escuela 2: Laura entra', $$select usuario_id_tutor('20111111')::text$$, '3');
set app.usuario_id = '3';
select pg_temp.debe_dar('Portal escuela 2: hijos de Laura', $$select string_agg(nombre, ',' order by nombre) from mis_alumnos()$$, 'Pablo');
set app.escuela_id = '1';
select pg_temp.debe_dar('Portal escuela 1: hijos de Laura', $$select string_agg(nombre, ',' order by nombre) from mis_alumnos()$$, 'Julia,Tomás');
reset app.usuario_id;

-- Inicio de sesión de un administrador de dos escuelas
reset app.escuela_id;
set app.usuario_id = '2';
select pg_temp.debe_dar('Admin ve solo sus propias escuelas', $$select string_agg(escuela_id::text, ',' order by escuela_id) from usuario_escuela$$, '1,2');
reset app.usuario_id;

-- Permisos (mínimo privilegio)
set app.escuela_id = '1';
select pg_temp.debe_fallar('Borrar un pago', $$delete from pago where id = 1$$);
select pg_temp.debe_fallar('Borrar una cuota', $$delete from cuota where id = 1$$);
select pg_temp.debe_fallar('Vaciar una tabla', $$truncate cuota cascade$$);
select pg_temp.debe_fallar('Crear una tabla', $$create table intrusa (id int)$$);
select pg_temp.debe_fallar('Cambiar una tabla', $$alter table alumno add column x int$$);
select pg_temp.debe_fallar('Desactivar la seguridad por filas', $$alter table alumno disable row level security$$);
select pg_temp.debe_dar('Registrar auditoría', $$with i as (insert into auditoria (fecha, escuela_id, entidad, entidad_id, accion) values (now(), 1, 'alumno', '1', 'prueba') returning 1) select count(*)::text from i$$, '1');
select pg_temp.debe_fallar('Modificar la auditoría', $$update auditoria set accion = 'otra'$$);
select pg_temp.debe_fallar('Borrar la auditoría', $$delete from auditoria$$);
select pg_temp.debe_dar('Quitar una disciplina de la escuela', $$with d as (delete from escuela_disciplina where disciplina_id = 1 returning 1) select count(*)::text from d$$, '1');
select pg_temp.debe_fallar('Quitar una forma de pago que ya tiene pagos', $$delete from escuela_forma_pago where forma_pago_id = 2$$);
select pg_temp.debe_dar('Abrir una sesión', $$with i as (insert into sesion values ('hash', 2, 'admin', 1, now(), now(), now() + interval '8 hours') returning 1) select count(*)::text from i$$, '1');
select pg_temp.debe_dar('Cerrar una sesión la borra', $$with d as (delete from sesion where token_hash = 'hash' returning 1) select count(*)::text from d$$, '1');
select pg_temp.debe_fallar('Sesión de tutor sin escuela', $$insert into sesion values ('otro', 3, 'tutor', null, now(), now(), now() + interval '8 hours')$$);

-- Modo soporte (V12)
select pg_temp.debe_fallar('Superadministrador en una escuela sin acceso registrado', $$insert into sesion values ('sop', 1, 'superadmin', 1, now(), now(), now() + interval '8 hours')$$);
select pg_temp.debe_dar('Entrar en modo soporte', $$with a as (insert into acceso_soporte (usuario_id, escuela_id, inicio) values (1, 1, now()) returning id) select count(*)::text from a$$, '1');
insert into sesion select 'sop', 1, 'superadmin', 1, now(), now(), now() + interval '8 hours', id from acceso_soporte;
select pg_temp.debe_fallar('Registrar un acceso a otra escuela', $$insert into acceso_soporte (usuario_id, escuela_id, inicio) values (1, 2, now())$$);
set app.escuela_id = '2';
select pg_temp.debe_dar('Escuela 2: accesos a la escuela 1', $$select count(*)::text from acceso_soporte$$, '0');
select pg_temp.debe_dar('Borrar la sesión desde otra escuela', $$with d as (delete from sesion where token_hash = 'sop' returning 1) select count(*)::text from d$$, '1');
reset app.escuela_id;
set app.usuario_id = '2';
select pg_temp.debe_dar('Un administrador no ve los accesos sin la escuela activa', $$select count(*)::text from acceso_soporte$$, '0');
set app.usuario_id = '1';
select pg_temp.debe_dar('El superadministrador los ve todos, con la hora de salida', $$select string_agg((fin is not null)::text, ',') from acceso_soporte$$, 'true');
reset app.usuario_id;
set app.escuela_id = '1';

select pg_temp.debe_dar('Deshabilitar una forma de pago que ya tiene pagos', $$with u as (update escuela_forma_pago set habilitada = false where forma_pago_id = 2 returning 1) select count(*)::text from u$$, '1');
select pg_temp.debe_dar('Los pagos viejos conservan su forma de pago', $$select count(*)::text from operacion where forma_pago_id = 2$$, '1');

-- Recargos de un mes que se abre de nuevo (V17)
set app.escuela_id = '2';
select pg_temp.debe_dar('Escuela 2 quita los recargos de un mes de la escuela 1', $$with d as (delete from mes_recargo where mes_id = 3 returning 1) select count(*)::text from d$$, '0');
set app.escuela_id = '1';
select pg_temp.debe_dar('Quitar los recargos de un mes propio', $$with d as (delete from mes_recargo where mes_id = 3 returning 1) select count(*)::text from d$$, '1');

reset role;
reset app.escuela_id;
select n, case when ok then 'OK ' else 'MAL' end as res, prueba from resultado order by n;
select count(*) filter (where ok) as ok, count(*) filter (where not ok) as mal from resultado;
