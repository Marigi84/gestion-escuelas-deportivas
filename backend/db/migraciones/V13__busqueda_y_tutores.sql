-- V13: búsqueda de personas y tutores de otras escuelas (RN-29, #58 y #62).
-- Documentación: docs/04-modelo-de-datos/modelo-fisico.md

-- 1. Texto en minúsculas y sin acentos, para que "perez" encuentre a "Pérez".
--    Las mayúsculas con acento van escritas: con algunas configuraciones regionales, lower() no las cambia.
create function para_buscar(p_texto text) returns text
  language sql immutable parallel safe
  as $$ select translate(lower(p_texto), 'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇáàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuuncaaaaeeeeiiiioooouuuunc') $$;

-- 2. Antes de vincular a un tutor que ya existe, la escuela confirma quién es (RN-29). Si es de otra escuela, ve solo
--    su nombre y apellido: nada de su contacto ni de la otra escuela. Sin escuela activa no devuelve nada.
create function identidad_de_tutor(p_dni varchar) returns table (nombre varchar, apellido varchar, en_la_escuela boolean)
  language sql stable security definer set search_path = public
  as $$
  select t.nombre, t.apellido,
         exists (select 1 from alumno_tutor at where at.tutor_id = t.id and at.escuela_id = escuela_activa())
  from tutor t
  where t.dni = p_dni and escuela_activa() is not null
  $$;

revoke execute on function identidad_de_tutor(varchar) from public;
grant execute on function para_buscar(text), identidad_de_tutor(varchar) to gestion_app;
