-- V12: modo soporte del superadministrador (RN-43, #52).
-- Documentación: docs/04-modelo-de-datos/modelo-logico.md y modelo-fisico.md

-- 1. En modo soporte, la sesión del superadministrador tiene una escuela y el acceso que la abrió.
alter table sesion add column acceso_soporte_id bigint references acceso_soporte (id);
alter table sesion drop constraint ck_sesion_escuela;
alter table sesion add constraint ck_sesion_escuela check (
  (rol = 'admin' and acceso_soporte_id is null)
  or (rol = 'tutor' and escuela_id is not null and acceso_soporte_id is null)
  or (rol = 'superadmin' and (escuela_id is null) = (acceso_soporte_id is null)));

-- 2. La hora de salida se anota al borrarse la sesión, sea por salir, por cerrar la sesión, por la baja de la escuela o
--    porque venció. Si venció, vale la hora en que dejó de servir (ADR-011), no la de la limpieza.
--    Corre con los permisos del dueño: la limpieza borra sesiones de cualquier escuela.
create function cerrar_acceso_soporte() returns trigger
  language plpgsql security definer set search_path = public
  as $$
begin
  update acceso_soporte
  set fin = greatest(inicio, least(now(), old.vence_en, old.ultima_actividad + interval '30 minutes'))
  where id = old.acceso_soporte_id and fin is null;
  return null;
end $$;
create trigger tr_sesion_cerrar_acceso after delete on sesion
  for each row when (old.acceso_soporte_id is not null) execute function cerrar_acceso_soporte();

-- 3. El superadministrador ve los accesos de todas las escuelas. Registrarlos sigue pidiendo la escuela activa (V6).
create policy rls_superadministrador on acceso_soporte for select
  using (exists (select 1 from usuario u where u.id = usuario_activo() and u.es_superadmin and u.estado = 'activo'));
