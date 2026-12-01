-- V4: vistas de deuda, saldo a favor, recaudación y estado del alumno.
-- Documentación: docs/04-modelo-de-datos/indices-vistas-transacciones.md, sección 3.
-- Todas usan security_invoker: respetan la seguridad por filas de quien las consulta.

-- Importe vigente de cada cuota: el último ajuste, o el monto con descuento (RN-06, RN-33)
create view v_cuota_importe with (security_invoker = true) as
select c.id as cuota_id, c.escuela_id, c.alumno_id, c.mes_id,
       coalesce(aj.importe_nuevo, round(c.monto * (1 - c.descuento / 100), 2)) as importe
from cuota c
left join lateral (
  select a.importe_nuevo from ajuste a
  where a.escuela_id = c.escuela_id and a.cuota_id = c.id
  order by a.realizado_en desc limit 1
) aj on true
where c.estado = 'vigente';

-- Todas las deudas vigentes con su saldo, por concepto (RN-14, RN-48, RN-49, RN-60)
create view v_deuda with (security_invoker = true) as
select ci.escuela_id, ci.alumno_id, 'cuotas'::text as concepto, 'cuota'::text as tipo, ci.cuota_id as deuda_id,
       m.fecha_vencimiento as vencimiento, ci.importe,
       ci.importe - coalesce((select sum(i.importe) from imputacion i
                              where i.escuela_id = ci.escuela_id and i.cuota_id = ci.cuota_id and i.estado = 'vigente'), 0) as saldo
from v_cuota_importe ci join mes m on m.escuela_id = ci.escuela_id and m.id = ci.mes_id
union all
select r.escuela_id, c.alumno_id, 'cuotas', 'recargo', r.id, r.fecha_aplicacion, r.importe,
       r.importe - coalesce((select sum(i.importe) from imputacion i
                             where i.escuela_id = r.escuela_id and i.recargo_id = r.id and i.estado = 'vigente'), 0)
from recargo r join cuota c on c.escuela_id = r.escuela_id and c.id = r.cuota_id
where r.estado = 'vigente' and c.estado = 'vigente'
union all
select ie.escuela_id, ie.alumno_id, 'evento', 'inscripcion', ie.id, null::date, ie.precio,
       ie.precio - coalesce((select sum(i.importe) from imputacion i
                             where i.escuela_id = ie.escuela_id and i.inscripcion_evento_id = ie.id and i.estado = 'vigente'), 0)
from inscripcion_evento ie where ie.estado = 'vigente'
union all
select pe.escuela_id, pe.alumno_id, 'indumentaria', 'pedido', pe.id, null::date, pe.importe,
       pe.importe - coalesce((select sum(i.importe) from imputacion i
                              where i.escuela_id = pe.escuela_id and i.pedido_indumentaria_id = pe.id and i.estado = 'vigente'), 0)
from pedido_indumentaria pe where pe.estado = 'vigente';

-- Saldo a favor de cada pago de cuotas (RN-15, RN-63)
create view v_saldo_a_favor with (security_invoker = true) as
select p.escuela_id, p.alumno_id, p.id as pago_id,
       p.importe
       - coalesce((select sum(i.importe) from imputacion i where i.escuela_id = p.escuela_id and i.pago_id = p.id and i.estado = 'vigente'), 0)
       - coalesce((select sum(d.importe) from devolucion d where d.escuela_id = p.escuela_id and d.pago_id = p.id and d.estado = 'vigente'), 0) as saldo
from pago p
join operacion o on o.escuela_id = p.escuela_id and o.id = p.operacion_id
where p.concepto = 'cuotas' and p.estado = 'vigente' and o.estado = 'confirmada';

-- Recaudación por mes, forma de pago y concepto: cobrado, devuelto y neto (RN-50)
create view v_recaudacion with (security_invoker = true) as
select escuela_id, mes, forma_pago_id, concepto,
       sum(cobrado) as cobrado, sum(devuelto) as devuelto, sum(cobrado) - sum(devuelto) as neto
from (
  select o.escuela_id, date_trunc('month', o.fecha_pago)::date as mes, o.forma_pago_id, p.concepto, p.importe as cobrado, 0::numeric as devuelto
  from operacion o join pago p on p.escuela_id = o.escuela_id and p.operacion_id = o.id
  where o.estado = 'confirmada' and p.estado = 'vigente'
  union all
  select d.escuela_id, date_trunc('month', d.fecha_devolucion)::date, d.forma_pago_id, 'cuotas', 0, d.importe
  from devolucion d where d.estado = 'vigente'
) movimientos
group by escuela_id, mes, forma_pago_id, concepto;

-- Estado de cada alumno: categoría y si está activo (RN-35, RN-36). Sin datos de salud (RN-26).
create view v_alumno with (security_invoker = true) as
select a.id, a.escuela_id, a.dni, a.nombre, a.apellido, a.fecha_nacimiento,
       extract(year from a.fecha_nacimiento)::int as categoria,
       exists (select 1 from permanencia p where p.escuela_id = a.escuela_id and p.alumno_id = a.id and p.fecha_baja is null) as activo
from alumno a;
