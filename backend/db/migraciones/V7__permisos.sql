-- V7: permisos del usuario de la aplicación (gestion_app), con mínimo privilegio.
-- Documentación: docs/04-modelo-de-datos/modelo-fisico.md
-- Los usuarios se crean una vez por servidor con backend/scripts/crear-usuarios.sql.

grant usage on schema public to gestion_app;

-- Leer, insertar y modificar datos (siempre filtrado por la seguridad por filas de V6)
grant select, insert, update on all tables in schema public to gestion_app;
grant usage on all sequences in schema public to gestion_app;

-- Auditoría: solo insertar y leer (ADR-008)
revoke update, delete, truncate on auditoria from gestion_app;

-- Borrar solo en vínculos donde quitar algo es una operación normal. Lo contable nunca se borra (ADR-008).
grant delete on escuela_disciplina, escuela_forma_pago, alumno_tutor, configuracion_recargo, grupo_familiar to gestion_app;

-- Funciones que cruzan escuelas de forma controlada (V6)
grant execute on function escuela_activa(), usuario_activo(), tutor_id_por_dni(varchar),
  vincular_tutor(bigint, varchar, varchar, varchar, varchar, varchar, varchar, varchar),
  usuario_id_tutor(varchar), mis_alumnos() to gestion_app;

-- Lo que se cree en migraciones futuras recibe los mismos permisos básicos (sin borrar).
alter default privileges in schema public grant select, insert, update on tables to gestion_app;
alter default privileges in schema public grant usage on sequences to gestion_app;
