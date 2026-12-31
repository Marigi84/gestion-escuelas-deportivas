-- V18: el importe de todas las cuotas, también el de las anuladas, para el listado y el detalle (CU-12, RN-33).
-- Documentación: docs/04-modelo-de-datos/indices-vistas-transacciones.md

-- El último ajuste o, si no hay, el monto con el descuento redondeado al peso (RN-06). Dos ajustes del mismo instante
-- se ordenan por id.
create view v_cuota with (security_invoker = true) as
select c.id as cuota_id, c.escuela_id, c.alumno_id, c.mes_id, c.estado,
       coalesce(aj.importe_nuevo, case when c.descuento = 0 then c.monto else round(c.monto * (1 - c.descuento / 100)) end) as importe
from cuota c
left join lateral (
  select a.importe_nuevo from ajuste a
  where a.escuela_id = c.escuela_id and a.cuota_id = c.id
  order by a.realizado_en desc, a.id desc limit 1
) aj on true;

-- Las que cuentan para la deuda: la regla del importe queda escrita una sola vez.
create or replace view v_cuota_importe with (security_invoker = true) as
select cuota_id, escuela_id, alumno_id, mes_id, importe from v_cuota where estado = 'vigente';
