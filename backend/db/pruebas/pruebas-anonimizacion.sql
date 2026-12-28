-- Pruebas de la anonimización (RN-42) y del borrado de preinscripciones rechazadas (RN-27).
-- Se ejecutan con un superusuario sobre una base con V1 a V8 y los datos ficticios de V100,
-- creada con backend/scripts/crear-usuarios.sql. Las funciones se llaman como gestion_app.
set client_min_messages = warning;
create temp table resultado (n serial, prueba text, ok boolean);
grant all on resultado, resultado_n_seq to gestion_app, gestion_owner;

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

-- Preparación (como dueño): Laura también tiene un hijo en una segunda escuela activa,
-- el administrador 2 administra las dos, y hay preinscripciones rechazadas viejas y recientes.
set role gestion_owner;
insert into escuela (nombre, codigo, estado, fecha_alta) values ('Otra Escuela Demo', 'otra-escuela-demo', 'activa', date '2025-01-05');
insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (2, '50999999', 'Pablo', 'Ejemplo', date '2015-01-01', 'Calle Demo 1');
insert into alumno_tutor (alumno_id, tutor_id, escuela_id, parentesco) values (7, 1, 2, 'Madre');
insert into usuario_escuela values (2, 2, 'activo', date '2025-01-05');
insert into preinscripcion (escuela_id, recibida_en, estado, dni_alumno, datos, resuelta_por, resuelta_en) values
  (2, now() - interval '50 days', 'rechazada', '50888888', '{"alumno": {"nombre": "Vieja"}}', 2, now() - interval '40 days'),
  (2, now() - interval '20 days', 'rechazada', '50888889', '{"alumno": {"nombre": "Reciente"}}', 2, now() - interval '10 days');
create temp table antes as
  select (select sum(importe) from pago where escuela_id = 1) as pagado,
         (select count(*) from recibo where escuela_id = 1) as recibos,
         (select string_agg(numero::text, ',' order by numero) from recibo where escuela_id = 1) as numeros;
grant select on antes to gestion_app;
-- Sesiones abiertas: el administrador en cada escuela, Martín (que queda de baja) y Laura en la escuela 2
insert into sesion select h, u, r, e, now(), now(), now() + interval '8 hours'
  from (values ('a1', 2, 'admin', 1), ('a2', 2, 'admin', 2), ('m1', 4, 'tutor', 1), ('l2', 3, 'tutor', 2)) as s (h, u, r, e);
-- La escuela 1 se dio de baja hace 4 meses
update escuela set fecha_alta = date '2025-01-01', estado = 'baja', fecha_baja = current_date - interval '4 months' where id = 1;
reset role;

set role gestion_app;
select pg_temp.debe_fallar('Anonimizar antes de los 6 meses', $$select anonimizar_escuela(1)$$);
select pg_temp.debe_fallar('Anonimizar una escuela activa', $$select anonimizar_escuela(2)$$);
reset role;
update escuela set fecha_baja = current_date - interval '7 months' where id = 1;

set role gestion_app;
select pg_temp.debe_dar('Anonimizar la escuela 1 (alumnos)', $$select anonimizar_escuela(1)::text$$, '6');
select pg_temp.debe_fallar('Anonimizar dos veces la misma escuela', $$select anonimizar_escuela(1)$$);
reset role;

-- Resultados (consultados como dueño, que ve todas las escuelas)
set role gestion_owner;
select pg_temp.debe_dar('Alumnos con nombre real en la escuela 1', $$select count(*)::text from alumno where escuela_id = 1 and nombre <> 'Anonimizado'$$, '0');
select pg_temp.debe_dar('DNI de alumnos reemplazados', $$select count(*)::text from alumno where escuela_id = 1 and dni like '0000%'$$, '6');
select pg_temp.debe_dar('Solo queda el año de nacimiento', $$select count(*)::text from alumno where escuela_id = 1 and extract(doy from fecha_nacimiento) <> 1$$, '0');
select pg_temp.debe_dar('Datos de salud vacíos', $$select count(*)::text from datos_salud where escuela_id = 1 and alergias is not null$$, '0');
select pg_temp.debe_dar('Tutores anonimizados (Martín y Sofía)', $$select string_agg(id::text, ',' order by id) from tutor where nombre = 'Anonimizado'$$, '2,3');
select pg_temp.debe_dar('Laura conserva sus datos (tiene un hijo en la escuela 2)', $$select nombre || ' ' || dni from tutor where id = 1$$, 'Laura 20111111');
select pg_temp.debe_dar('Usuarios de tutores anonimizados, de baja', $$select string_agg(id::text, ',' order by id) from usuario where estado = 'baja'$$, '4,5');
select pg_temp.debe_dar('El administrador de las dos escuelas sigue activo', $$select estado from usuario where id = 2$$, 'activo');
select pg_temp.debe_dar('Se cierran las sesiones de la escuela 1 y siguen las de la 2', $$select string_agg(token_hash, ',' order by token_hash) from sesion$$, 'a2,l2');
select pg_temp.debe_dar('El hijo de Laura en la escuela 2 no cambia', $$select nombre from alumno where id = 7$$, 'Pablo');
select pg_temp.debe_dar('Preinscripción pendiente borrada', $$select count(*)::text from preinscripcion where escuela_id = 1$$, '0');
select pg_temp.debe_dar('Descripciones de operaciones vacías', $$select count(*)::text from operacion where escuela_id = 1 and descripcion is not null$$, '0');
select pg_temp.debe_dar('Total pagado sin cambios', $$select ((select sum(importe) from pago where escuela_id = 1) = pagado)::text from antes$$, 'true');
select pg_temp.debe_dar('Recibos y numeración sin cambios', $$select ((select string_agg(numero::text, ',' order by numero) from recibo where escuela_id = 1) = numeros)::text from antes$$, 'true');
select pg_temp.debe_dar('Queda registrada en la auditoría', $$select accion || ' ' || (detalle->>'alumnos') from auditoria where escuela_id = 1 order by id desc limit 1$$, 'anonimizacion 6');
select pg_temp.debe_dar('Queda la fecha de la anonimización', $$select (fecha_anonimizacion is not null)::text from escuela where id = 1$$, 'true');
select pg_temp.debe_fallar('Reactivar una escuela anonimizada', $$update escuela set estado = 'activa', fecha_baja = null where id = 1$$);
reset role;

-- Laura sigue entrando al portal de la escuela 2
set role gestion_app;
set app.escuela_id = '2';
select pg_temp.debe_dar('Laura entra al portal de la escuela 2', $$select usuario_id_tutor('20111111')::text$$, '3');
reset app.escuela_id;

-- Preinscripciones rechazadas (RN-27)
select pg_temp.debe_dar('Borrar datos de rechazadas hace más de 30 días', $$select borrar_preinscripciones_rechazadas()::text$$, '1');
reset role;
select pg_temp.debe_dar('La rechazada reciente conserva sus datos', $$select string_agg(dni_alumno, ',') from preinscripcion where escuela_id = 2 and datos is not null$$, '50888889');

select n, case when ok then 'OK ' else 'MAL' end as res, prueba from resultado order by n;
select count(*) filter (where ok) as ok, count(*) filter (where not ok) as mal from resultado;
