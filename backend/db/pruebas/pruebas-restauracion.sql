-- Comprobaciones de una base restaurada (docs/05-arquitectura/respaldos.md).
-- A diferencia de las otras pruebas, no dependen de los datos: sirven con los ficticios y con los reales.
-- No cambian nada: todo corre en una transacción que se deshace. Se ejecutan con un administrador.
set client_min_messages = warning;
begin;
create temp table resultado (n serial, prueba text, ok boolean);
grant all on resultado, resultado_n_seq to gestion_app;

create function pg_temp.debe_dar(prueba text, consulta text, esperado text) returns void language plpgsql as $$
declare obtenido text;
begin
  execute consulta into obtenido;
  insert into resultado (prueba, ok) values (prueba || ' → ' || coalesce(obtenido, 'nulo'), obtenido is not distinct from esperado);
exception when others then
  insert into resultado (prueba, ok) values (prueba || ' → ' || sqlerrm, false);
end $$;

-- Solo vale el rechazo por permisos (42501): otro error significaría que la prueba no probó nada
create function pg_temp.debe_negar(prueba text, sentencia text) returns void language plpgsql as $$
begin
  execute sentencia;
  insert into resultado (prueba, ok) values (prueba, false);
exception
  when insufficient_privilege then insert into resultado (prueba, ok) values (prueba, true);
  when others then insert into resultado (prueba, ok) values (prueba || ' → ' || sqlerrm, false);
end $$;

-- Hay uno desde la primera publicación, aunque todavía no haya escuelas
select pg_temp.debe_dar('Hay al menos un superadministrador', $$select (count(*) > 0)::text from usuario where es_superadmin$$, 'true');
select pg_temp.debe_dar('Migraciones con error', $$select count(*)::text from flyway_schema_history where not success$$, '0');
select pg_temp.debe_dar('Restricciones sin validar', $$select count(*)::text from pg_constraint where not convalidated$$, '0');
select pg_temp.debe_dar('Tablas que no son de gestion_owner',
  $$select count(*)::text from pg_tables where schemaname = 'public' and tableowner <> 'gestion_owner'$$, '0');
-- Salvo sesion: se busca antes de saber la escuela (V10)
select pg_temp.debe_dar('Tablas con escuela_id sin seguridad por filas',
  $$select string_agg(c.relname, ', ' order by c.relname) from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity
      and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'escuela_id' and not a.attisdropped)$$, 'sesion');
select pg_temp.debe_dar('gestion_app no saltea la seguridad por filas',
  $$select (rolsuper or rolbypassrls)::text from pg_roles where rolname = 'gestion_app'$$, 'false');

-- Cada escuela ve todos sus alumnos y ninguno de otra
create temp table alumnos_por_escuela as
  select e.id, (select count(*) from alumno a where a.escuela_id = e.id) as cantidad from escuela e;
grant select on alumnos_por_escuela to gestion_app;

set local role gestion_app;
select pg_temp.debe_dar('Sin escuela: alumnos', $$select count(*)::text from alumno$$, '0');
select pg_temp.debe_dar('Sin escuela: pagos', $$select count(*)::text from pago$$, '0');
do $$
declare e record; vistos bigint; ajenos bigint; mal int := 0;
begin
  for e in select * from alumnos_por_escuela loop
    perform set_config('app.escuela_id', e.id::text, true);
    select count(*), count(*) filter (where escuela_id <> e.id) into vistos, ajenos from alumno;
    if vistos <> e.cantidad or ajenos > 0 then mal := mal + 1; end if;
  end loop;
  insert into resultado (prueba, ok) values ('Escuelas que ven alumnos de más o de menos → ' || mal, mal = 0);
end $$;
select pg_temp.debe_negar('Borrar pagos', $$delete from pago$$);
select pg_temp.debe_negar('Modificar la auditoría', $$update auditoria set accion = 'otra'$$);
select pg_temp.debe_negar('Crear una tabla', $$create table public.intrusa (id int)$$);
reset role;

select n, case when ok then 'OK ' else 'MAL' end, prueba from resultado order by n;
select count(*) filter (where ok), count(*) filter (where not ok) from resultado;
rollback;
