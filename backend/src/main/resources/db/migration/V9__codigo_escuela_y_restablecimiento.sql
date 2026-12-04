-- V9: datos que pide el diseño de la API (ADR-014, docs/05-arquitectura/api.md).
-- Documentación: docs/04-modelo-de-datos/modelo-logico.md

-- 1. Código corto de la escuela para la dirección de su portal y su sitio público (RN-45), por ejemplo 'rojas-fc'.
--    Minúsculas, números y guiones. No cambia la escuela_id de nada: es solo un identificador visible.
alter table escuela add column codigo varchar(40);
update escuela set codigo = 'escuela-' || id where codigo is null;
alter table escuela alter column codigo set not null;
alter table escuela add constraint escuela_codigo_uk unique (codigo);
alter table escuela add constraint escuela_codigo_ck check (codigo ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(codigo) between 3 and 40);

-- 2. Enlaces para restablecer la contraseña de un administrador (RN-47).
--    Se guarda solo el hash del enlace, que vence en 1 hora y sirve una sola vez (lo controla el servicio).
--    No tiene escuela: es del usuario, como la tabla usuario.
create table restablecimiento_contrasena (
    id bigint generated always as identity primary key,
    usuario_id bigint not null references usuario (id),
    token_hash varchar(64) not null,
    creado_en timestamptz not null default now(),
    vence_en timestamptz not null,
    usado_en timestamptz,
    constraint restablecimiento_token_uk unique (token_hash),
    constraint restablecimiento_vence_ck check (vence_en > creado_en),
    constraint restablecimiento_usado_ck check (usado_en is null or usado_en >= creado_en)
);
create index restablecimiento_usuario_ix on restablecimiento_contrasena (usuario_id);
-- Los permisos de gestion_app (leer, insertar y modificar) llegan por los privilegios por defecto de V7.

-- 3. Identificador de la fila de la planilla de la que se importó cada preinscripción, para no importarla dos veces.
alter table preinscripcion add column origen_fila varchar(100);
create unique index preinscripcion_origen_fila_uk on preinscripcion (escuela_id, origen_fila) where origen_fila is not null;
