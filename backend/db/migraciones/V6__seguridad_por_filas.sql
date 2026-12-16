-- V6: seguridad por filas (Row Level Security), segunda barrera del aislamiento entre escuelas (ADR-006).
-- Documentación: docs/04-modelo-de-datos/modelo-fisico.md
--
-- La aplicación fija en cada transacción:
--   set local app.escuela_id = '<id>';   escuela activa: la que administra el usuario, o la del portal por el que entró el tutor
--   set local app.usuario_id = '<id>';   usuario que inició sesión
-- Sin escuela fijada, las tablas de escuela no devuelven filas.
-- Las políticas se aplican al usuario de la aplicación; el dueño de las tablas (migraciones) no las tiene.

create function escuela_activa() returns bigint
  language sql stable
  as $$ select nullif(current_setting('app.escuela_id', true), '')::bigint $$;

create function usuario_activo() returns bigint
  language sql stable
  as $$ select nullif(current_setting('app.usuario_id', true), '')::bigint $$;

-- 1. Tablas con escuela_id: solo las filas de la escuela activa, para leer y para escribir
do $$
declare t text;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb using (table_schema, table_name)
    where c.table_schema = current_schema() and c.column_name = 'escuela_id'
      and tb.table_type = 'BASE TABLE'
      and c.table_name not in ('usuario_escuela', 'auditoria')
    order by 1
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy rls_escuela on %I using (escuela_id = escuela_activa())', t);
  end loop;
end $$;

-- 2. usuario_escuela: la escuela activa ve sus administradores; cada usuario ve sus propias escuelas (para elegir al iniciar sesión)
alter table usuario_escuela enable row level security;
create policy rls_escuela on usuario_escuela using (escuela_id = escuela_activa());
create policy rls_propias on usuario_escuela for select using (usuario_id = usuario_activo());

-- 3. auditoria: se lee la de la escuela activa; se registran eventos de la escuela activa o de plataforma (sin escuela)
alter table auditoria enable row level security;
create policy rls_escuela_leer on auditoria for select using (escuela_id = escuela_activa());
create policy rls_escuela_registrar on auditoria for insert with check (escuela_id is null or escuela_id = escuela_activa());

-- 4. tutor (global): la escuela ve los tutores de sus alumnos; el tutor se ve a sí mismo.
--    Altas y búsquedas por DNI entre escuelas pasan por las funciones de abajo.
alter table tutor enable row level security;
create policy rls_tutor_escuela on tutor
  using (exists (select 1 from alumno_tutor at where at.tutor_id = tutor.id and at.escuela_id = escuela_activa()));
create policy rls_tutor_propio on tutor for select using (usuario_id = usuario_activo());

-- 5. Funciones que cruzan escuelas de forma controlada. Corren con los permisos del dueño
--    (security definer) y devuelven solo lo necesario.

-- Busca un tutor por DNI en toda la plataforma (RN-45: una cuenta por persona). Devuelve solo el id.
create function tutor_id_por_dni(p_dni varchar) returns bigint
  language sql stable security definer set search_path = public
  as $$ select id from tutor where dni = p_dni $$;

-- Vincula un alumno de la escuela activa con un tutor. Si el DNI no existe, crea el tutor y su usuario
-- (que deberá cambiar la contraseña). Devuelve el id del tutor.
create function vincular_tutor(p_alumno_id bigint, p_dni varchar, p_nombre varchar, p_apellido varchar,
                               p_telefono varchar, p_mail varchar, p_parentesco varchar, p_contrasena_hash varchar)
  returns bigint
  language plpgsql security definer set search_path = public
  as $$
declare
  v_escuela bigint := escuela_activa();
  v_tutor bigint;
  v_usuario bigint;
begin
  if v_escuela is null or not exists (select 1 from alumno where id = p_alumno_id and escuela_id = v_escuela) then
    raise exception 'El alumno no pertenece a la escuela activa';
  end if;
  select id into v_tutor from tutor where dni = p_dni;
  if v_tutor is null then
    insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
      values (null, false, 'activo', false, p_contrasena_hash, 0, true) returning id into v_usuario;
    insert into tutor (dni, usuario_id, nombre, apellido, telefono, mail)
      values (p_dni, v_usuario, p_nombre, p_apellido, p_telefono, p_mail) returning id into v_tutor;
  end if;
  insert into alumno_tutor (alumno_id, tutor_id, escuela_id, parentesco) values (p_alumno_id, v_tutor, v_escuela, p_parentesco);
  return v_tutor;
end $$;

-- Inicio de sesión del tutor por DNI en el portal de la escuela activa (RN-45): devuelve su usuario
-- solo si tiene algún hijo en esa escuela.
create function usuario_id_tutor(p_dni varchar) returns bigint
  language sql stable security definer set search_path = public
  as $$
  select t.usuario_id from tutor t
  where t.dni = p_dni
    and exists (select 1 from alumno_tutor at where at.tutor_id = t.id and at.escuela_id = escuela_activa())
  $$;

-- Portal: los hijos del tutor que inició sesión que pertenecen a la escuela activa (RN-45).
create function mis_alumnos()
  returns table (alumno_id bigint, nombre varchar, apellido varchar)
  language sql stable security definer set search_path = public
  as $$
  select a.id, a.nombre, a.apellido
  from tutor t
  join alumno_tutor at on at.tutor_id = t.id
  join alumno a on a.id = at.alumno_id
  where t.usuario_id = usuario_activo()
    and a.escuela_id = escuela_activa()
  order by a.apellido, a.nombre
  $$;

revoke execute on function tutor_id_por_dni(varchar), vincular_tutor(bigint, varchar, varchar, varchar, varchar, varchar, varchar, varchar),
  usuario_id_tutor(varchar), mis_alumnos() from public;
