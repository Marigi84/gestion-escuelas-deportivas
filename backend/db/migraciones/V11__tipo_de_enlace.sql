-- V11: distinguir los enlaces para restablecer la contraseña de las invitaciones (RN-38, RN-47, #50).
-- Documentación: docs/04-modelo-de-datos/modelo-logico.md

-- El enlace de restablecimiento vence en 1 hora y la invitación en 48. Cada uno tiene su mail y su límite de envíos.
alter table restablecimiento_contrasena add column tipo varchar(20) not null default 'restablecimiento';
alter table restablecimiento_contrasena alter column tipo drop default;
alter table restablecimiento_contrasena add constraint restablecimiento_tipo_ck check (tipo in ('restablecimiento', 'invitacion'));
