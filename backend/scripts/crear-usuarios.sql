-- Crea los usuarios de la base. Se ejecuta UNA vez por servidor, con un usuario administrador,
-- antes de la primera migración. No es una migración de Flyway.
-- Las contraseñas llegan como variables de psql desde variables de entorno; nunca se escriben acá:
--   psql -v base=gestion -v clave_owner="$DB_OWNER_PASSWORD" -v clave_app="$DB_APP_PASSWORD" -f crear-usuarios.sql
--
-- En Neon, al crear la base `gestion` el servicio ya crea su dueño `gestion_owner`, y este script corre
-- conectado como ese usuario: entonces no lo vuelve a crear (y clave_owner no se usa).

select not exists (select 1 from pg_roles where rolname = 'gestion_owner') as crear_owner,
       current_user <> 'gestion_owner' as admin_aparte
\gset

-- Dueño del esquema: lo usa solo Flyway para aplicar migraciones.
\if :crear_owner
create role gestion_owner login password :'clave_owner';
\endif

-- Usuario del backend: sin privilegios especiales; la seguridad por filas se le aplica siempre.
create role gestion_app login password :'clave_app' nosuperuser nocreatedb nocreaterole nobypassrls;
alter role gestion_app set statement_timeout = '30s';
alter role gestion_app set idle_in_transaction_session_timeout = '60s';

-- Si el script no corre como superusuario sino con un usuario con CREATEROLE, desde PostgreSQL 16 ese
-- usuario tiene que ser miembro de gestion_owner para pasarle la base.
\if :admin_aparte
grant gestion_owner to current_user;
\endif

-- La base pertenece al dueño; nadie más crea objetos en el esquema.
alter database :"base" owner to gestion_owner;
\connect :base
alter schema public owner to gestion_owner;
revoke create on schema public from public;
revoke all on database :"base" from public;
grant connect on database :"base" to gestion_app;
