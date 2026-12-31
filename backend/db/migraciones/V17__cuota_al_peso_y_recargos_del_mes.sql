-- V17: el importe con descuento se redondea al peso (RN-06) y un mes se puede volver a abrir con otros recargos (RN-61).
-- Documentación: docs/04-modelo-de-datos/indices-vistas-transacciones.md y modelo-fisico.md

-- Un monto sin descuento queda como se cargó. El calculado se redondea al peso más cercano.
create or replace view v_cuota_importe with (security_invoker = true) as
select c.id as cuota_id, c.escuela_id, c.alumno_id, c.mes_id,
       coalesce(aj.importe_nuevo, case when c.descuento = 0 then c.monto else round(c.monto * (1 - c.descuento / 100)) end) as importe
from cuota c
left join lateral (
  select a.importe_nuevo from ajuste a
  where a.escuela_id = c.escuela_id and a.cuota_id = c.id
  order by a.realizado_en desc limit 1
) aj on true
where c.estado = 'vigente';

-- Al abrir de nuevo un mes anulado, sus escalones se reemplazan. Los anteriores quedan en la auditoría de cada apertura.
grant delete on mes_recargo to gestion_app;
