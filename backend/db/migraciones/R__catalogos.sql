-- Catálogos de la plataforma: disciplinas (ADR-004) y formas de pago (RN-11). Los comparten todas las escuelas; cada una
-- elige las suyas en Configuración (#54).
--
-- Es una migración repetible: Flyway la aplica después de las versionadas y otra vez cada vez que cambia. Para agregar
-- un valor, sumarlo a la lista. No borra ni cambia los que ya están, porque hay datos que los usan.

insert into disciplina (nombre)
  select n from unnest(array['Fútbol', 'Hockey', 'Natación', 'Atletismo', 'Básquet', 'Gimnasia artística', 'Handball', 'Patín', 'Rugby', 'Tenis', 'Vóley']) with ordinality as c (n, orden)
  where not exists (select 1 from disciplina where nombre = n)
  order by orden;

insert into forma_pago (nombre)
  select n from unnest(array['Efectivo', 'Transferencia', 'Tarjeta de débito', 'Tarjeta de crédito', 'Mercado Pago']) with ordinality as c (n, orden)
  where not exists (select 1 from forma_pago where nombre = n)
  order by orden;
