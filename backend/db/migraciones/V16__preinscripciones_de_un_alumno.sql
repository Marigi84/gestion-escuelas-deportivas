-- V16: un alumno puede tener más de una preinscripción aprobada (RN-29, #64).
-- Documentación: docs/04-modelo-de-datos/modelo-logico.md

-- Si entró con el formulario, se dio de baja y volvió a completarlo, la segunda aprobación reactiva al mismo alumno.
-- La unicidad de V1 lo impedía. El índice queda, para buscar por alumno.
alter table preinscripcion drop constraint preinscripcion_alumno_id_key;
create index preinscripcion_alumno_ix on preinscripcion (alumno_id) where alumno_id is not null;
