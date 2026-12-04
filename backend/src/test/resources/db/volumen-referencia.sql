-- Datos ficticios con el volumen de referencia de los RNF, para medir las consultas con EXPLAIN.
-- Se ejecuta sobre una base vacía con las migraciones V1 a V4 (docs/04-modelo-de-datos/indices-vistas-transacciones.md).
select setseed(0.42);

insert into forma_pago (nombre) values ('efectivo'), ('transferencia');
insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
  values ('admin@ejemplo.com', true, 'activo', false, 'x', 0, false);

insert into escuela (nombre, codigo, estado, fecha_alta)
  select 'Escuela ' || e, 'escuela-' || e, 'activa', date '2022-01-01' from generate_series(1, 5) e;
insert into escuela_forma_pago select e.id, f.id from escuela e cross join forma_pago f;
insert into numerador_recibo select id, 0 from escuela;

-- 2.000 alumnos por escuela
insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio)
  select e, (30000000 + e * 100000 + a)::text, 'Nombre' || a,
         (array['García','Fernández','González','Rodríguez','López','Martínez','Pérez','Gómez','Díaz','Romero','Sosa','Álvarez','Ruiz','Torres','Benítez'])[1 + (a % 15)] || ' ' || a,
         date '2008-01-01' + (random() * 365 * 12)::int, 'Calle ' || a
  from generate_series(1, 5) e, generate_series(1, 2000) a;

insert into permanencia (escuela_id, alumno_id, fecha_alta, alta_por, fecha_baja, baja_por, motivo_baja)
  select escuela_id, id, date '2022-03-01', 1,
         case when id % 10 = 0 then date '2026-06-30' end,
         case when id % 10 = 0 then 1 end,
         case when id % 10 = 0 then 'Dejó de venir' end
  from alumno;

-- 4.000 tutores por escuela, dos por alumno
insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
  select null, false, 'activo', false, 'x', 0, true from generate_series(1, 20000);
insert into tutor (dni, usuario_id, nombre, apellido, telefono)
  select (20000000 + t)::text, t + 1, 'Tutor' || t, 'Apellido' || t, '11' || t from generate_series(1, 20000) t;
insert into alumno_tutor (alumno_id, tutor_id, escuela_id, parentesco)
  select a.id, 2 * a.id - 1, a.escuela_id, 'Madre' from alumno a
  union all
  select a.id, 2 * a.id, a.escuela_id, 'Padre' from alumno a;

-- 50 meses abiertos por escuela (enero de 2023 a febrero de 2027)
insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en)
  select e.id, extract(year from m)::int, extract(month from m)::int, 'abierto', 30000,
         (m + interval '9 days')::date, 1, m
  from escuela e, generate_series(date '2023-01-01', date '2027-02-01', interval '1 month') m;
insert into mes_recargo (mes_id, escalon, escuela_id, porcentaje, fecha_aplicacion)
  select id, 1, escuela_id, 10, fecha_vencimiento + 1 from mes;

-- 100.000 cuotas por escuela: una por alumno y mes
insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
  select a.escuela_id, m.id, a.id, m.abierto_en, 30000, case when a.id % 7 = 0 then 10 else 0 end, 'vigente'
  from alumno a join mes m on m.escuela_id = a.escuela_id;

-- Recargo en el 15 % de las cuotas
insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado)
  select c.escuela_id, c.id, 1, 10, 3000, m.fecha_vencimiento + 1, 'vigente'
  from cuota c join mes m on m.id = c.mes_id where random() < 0.15;

-- 50.000 operaciones y pagos por escuela, cada uno imputado a una cuota con su recibo
create temp table pagadas as
  select c.id as cuota_id, c.escuela_id, c.alumno_id, m.fecha_vencimiento,
         row_number() over (partition by c.escuela_id order by c.id) as n
  from cuota c join mes m on m.id = c.mes_id
  where random() < 0.5;
delete from pagadas where n > 50000;

insert into operacion (id, escuela_id, forma_pago_id, importe, fecha_pago, registrada_en, registrada_por, sin_conexion, estado)
  select md5(p.escuela_id || '-' || p.n)::uuid, p.escuela_id, 1 + (p.n % 2), 30000,
         p.fecha_vencimiento - (random() * 12)::int, p.fecha_vencimiento, 1, false, 'confirmada'
  from pagadas p;
insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado)
  select p.escuela_id, md5(p.escuela_id || '-' || p.n)::uuid, 1, p.alumno_id, 'cuotas', 30000, 'vigente'
  from pagadas p;
insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id)
  select pg.escuela_id, pg.id, o.registrada_en, 30000, 'vigente', p.cuota_id
  from pagadas p
  join pago pg on pg.operacion_id = md5(p.escuela_id || '-' || p.n)::uuid
  join operacion o on o.id = pg.operacion_id;
insert into recibo (escuela_id, numero, pago_id, emitido_en, estado)
  select escuela_id, row_number() over (partition by escuela_id order by id), id, now(), 'vigente' from pago;
update numerador_recibo n set ultimo_numero = (select count(*) from recibo r where r.escuela_id = n.escuela_id);

-- Eventos e indumentaria
insert into evento (escuela_id, nombre, fecha, precio)
  select e.id, 'Torneo ' || g, date '2026-01-01' + g * 30, 50000 from escuela e, generate_series(1, 10) g;
insert into inscripcion_evento (escuela_id, evento_id, alumno_id, inscripta_en, precio, estado)
  select ev.escuela_id, ev.id, a.id, now(), ev.precio, 'vigente'
  from evento ev join alumno a on a.escuela_id = ev.escuela_id where random() < 0.1;
insert into pedido_indumentaria (escuela_id, alumno_id, pedido_en, importe, descripcion, estado)
  select escuela_id, id, now() - (random() * 300 || ' days')::interval, 25000, 'Camiseta', 'vigente' from alumno where random() < 0.3;

analyze;
