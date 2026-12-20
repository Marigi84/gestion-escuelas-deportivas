-- Crea los usuarios de la base. Se ejecuta UNA vez por servidor, con un usuario administrador,
-- antes de la primera migración. No es una migración de Flyway.
-- Las contraseñas llegan como variables de psql desde variables de entorno; nunca se escriben acá:
--   psql -v base=gestion -v clave_owner="$DB_OWNER_PASSWORD" -v clave_app="$DB_APP_PASSWORD" -f crear-usuarios.sql

-- Dueño del esquema: lo usa solo Flyway para aplicar migraciones.
create role gestion_owner login password :'clave_owner';

-- Usuario del backend: sin privilegios especiales; la seguridad por filas se le aplica siempre.
create role gestion_app login password :'clave_app' nosuperuser nocreatedb nocreaterole nobypassrls;
alter role gestion_app set statement_timeout = '30s';
alter role gestion_app set idle_in_transaction_session_timeout = '60s';

-- En un servicio administrado (Neon) este script no corre como superusuario, sino con un usuario con
-- CREATEROLE. Desde PostgreSQL 16 ese usuario tiene que ser miembro de gestion_owner para pasarle la base.
grant gestion_owner to current_user;

-- La base pertenece al dueño; nadie más crea objetos en el esquema.
alter database :"base" owner to gestion_owner;
\connect :base
alter schema public owner to gestion_owner;
revoke create on schema public from public;
revoke all on database :"base" from public;
grant connect on database :"base" to gestion_app;
