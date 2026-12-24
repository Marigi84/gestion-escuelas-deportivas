-- V10: sesiones en el servidor y nombre de los administradores (ADR-011, #49).
-- Documentación: docs/04-modelo-de-datos/modelo-logico.md y modelo-fisico.md

-- 1. Nombre y apellido de administradores y superadministradores: se muestran en la barra y en la auditoría.
--    Son opcionales porque el nombre de los tutores está en la tabla tutor; sin nombre se muestra el mail.
alter table usuario add column nombre varchar(60);
alter table usuario add column apellido varchar(60);

-- 2. Sesiones abiertas. La cookie lleva un identificador al azar y acá se guarda solo su hash.
--    La sesión se busca antes de saber la escuela, así que esta tabla no tiene seguridad por filas:
--    de ella sale la escuela activa que usa la de las demás.
create table sesion (
    token_hash varchar(64) primary key,
    usuario_id bigint not null references usuario (id),
    rol varchar(20) not null,
    escuela_id bigint references escuela (id),
    creada_en timestamptz not null,
    ultima_actividad timestamptz not null,
    vence_en timestamptz not null,
    constraint ck_sesion_rol check (rol in ('admin', 'tutor', 'superadmin')),
    -- El administrador de varias escuelas todavía no eligió; el superadministrador no tiene escuela.
    constraint ck_sesion_escuela check ((rol = 'admin') or (rol = 'tutor' and escuela_id is not null) or (rol = 'superadmin' and escuela_id is null)),
    constraint ck_sesion_vence check (vence_en > creada_en)
);
create index ix_sesion_usuario on sesion (usuario_id);
create index ix_sesion_escuela on sesion (escuela_id);
create index ix_sesion_vence on sesion (vence_en);
-- Leer, insertar y modificar llegan por los privilegios por defecto de V7. Cerrar una sesión es borrarla.
grant delete on sesion to gestion_app;

-- 3. La anonimización de una escuela (V8) también borra el nombre de sus administradores y las sesiones.
create or replace function anonimizar_escuela(p_escuela bigint) returns integer
  language plpgsql security definer set search_path = public
  as $$
declare
  v_alumnos integer;
  v_texto constant varchar := 'Anonimizado';
begin
  if not exists (select 1 from escuela where id = p_escuela and estado = 'baja'
                 and fecha_baja <= current_date - interval '6 months') then
    raise exception 'La escuela % no está dada de baja hace 6 meses o más', p_escuela;
  end if;

  -- Alumnos: el DNI se reemplaza por un número que no puede ser real y sigue siendo único;
  -- de la fecha de nacimiento queda solo el año, que alcanza para las estadísticas por categoría.
  update alumno set
    dni = lpad(id::text, 8, '0'),
    nombre = v_texto, apellido = v_texto,
    fecha_nacimiento = make_date(extract(year from fecha_nacimiento)::int, 1, 1),
    domicilio = v_texto, escuela_asiste = null, observaciones = null
  where escuela_id = p_escuela;
  get diagnostics v_alumnos = row_count;

  update datos_salud set alergias = null, condiciones_medicas = null, apto_medico_ruta = null
  where escuela_id = p_escuela;

  -- Tutores: solo los que no tienen hijos en otra escuela activa. Su usuario queda dado de baja.
  with solo_esta as (
    select at.tutor_id from alumno_tutor at
    where at.escuela_id = p_escuela
      and not exists (select 1 from alumno_tutor otro join escuela e on e.id = otro.escuela_id
                      where otro.tutor_id = at.tutor_id and otro.escuela_id <> p_escuela and e.estado = 'activa')
  ), tutores as (
    update tutor set dni = lpad(id::text, 8, '0'), nombre = v_texto, apellido = v_texto,
      telefono = v_texto, mail = null, telefono_emergencia = null
    where id in (select tutor_id from solo_esta)
    returning usuario_id
  )
  update usuario set mail = null, mail_verificado = false, estado = 'baja', contrasena_hash = 'x'
  where id in (select usuario_id from tutores);

  -- Administradores que solo administraban esta escuela (no el superadministrador)
  update usuario u set nombre = null, apellido = null, mail = null, mail_verificado = false, estado = 'baja', contrasena_hash = 'x'
  where not u.es_superadmin
    and exists (select 1 from usuario_escuela ue where ue.usuario_id = u.id and ue.escuela_id = p_escuela)
    and not exists (select 1 from usuario_escuela ue join escuela e on e.id = ue.escuela_id
                    where ue.usuario_id = u.id and ue.escuela_id <> p_escuela and e.estado = 'activa');

  -- Sesiones abiertas en esta escuela, o de los usuarios que quedaron dados de baja (ADR-011)
  delete from sesion s using usuario u
  where u.id = s.usuario_id and (s.escuela_id = p_escuela or u.estado = 'baja');

  -- Preinscripciones: las pendientes se borran (no tienen valor contable); las demás quedan sin datos
  delete from preinscripcion where escuela_id = p_escuela and estado = 'pendiente';
  update preinscripcion set datos = null, dni_alumno = null where escuela_id = p_escuela;

  -- Textos libres que pueden nombrar personas
  update ajuste set motivo = v_texto where escuela_id = p_escuela;
  update cuota set motivo_anulacion = v_texto where escuela_id = p_escuela and motivo_anulacion is not null;
  update recargo set motivo = v_texto where escuela_id = p_escuela and motivo is not null;
  update mes_anulacion set motivo = v_texto where escuela_id = p_escuela;
  update permanencia set motivo_baja = v_texto where escuela_id = p_escuela and motivo_baja is not null;
  update operacion set descripcion = null where escuela_id = p_escuela;
  update pago set motivo_anulacion = v_texto where escuela_id = p_escuela and motivo_anulacion is not null;
  update recibo set motivo_anulacion = v_texto where escuela_id = p_escuela and motivo_anulacion is not null;
  update devolucion set motivo = v_texto, motivo_anulacion = case when motivo_anulacion is not null then v_texto end
  where escuela_id = p_escuela;
  update inscripcion_evento set motivo_anulacion = v_texto where escuela_id = p_escuela and motivo_anulacion is not null;
  update pedido_indumentaria set descripcion = v_texto,
    motivo_anulacion = case when motivo_anulacion is not null then v_texto end
  where escuela_id = p_escuela;

  -- Auditoría: se conserva quién, cuándo y qué entidad; se quita el detalle
  update auditoria set detalle = null where escuela_id = p_escuela;

  insert into auditoria (fecha, usuario_id, escuela_id, entidad, entidad_id, accion, detalle)
    values (now(), null, p_escuela, 'escuela', p_escuela::text, 'anonimizacion', jsonb_build_object('alumnos', v_alumnos));
  return v_alumnos;
end $$;
