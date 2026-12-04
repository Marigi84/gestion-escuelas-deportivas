-- Pruebas de las restricciones (docs/04-modelo-de-datos/restricciones.md, sección 5).
-- Se ejecutan sobre una base vacía con las migraciones V1 a V4. Los datos son ficticios.
set client_min_messages = notice;
create temp table resultado (n serial, prueba text, ok boolean);

create function pg_temp.debe_fallar(prueba text, sentencia text) returns void language plpgsql as $$
begin
  begin
    execute sentencia;
    insert into resultado (prueba, ok) values (prueba, false);
  exception when others then
    insert into resultado (prueba, ok) values (prueba || ' [' || sqlstate || ']', true);
  end;
end $$;

create function pg_temp.debe_andar(prueba text, sentencia text) returns void language plpgsql as $$
begin
  begin
    execute sentencia;
    insert into resultado (prueba, ok) values (prueba, true);
  exception when others then
    insert into resultado (prueba, ok) values (prueba || ' → ' || sqlerrm, false);
  end;
end $$;

-- Datos válidos de base
insert into escuela (nombre, codigo, estado, fecha_alta) values ('Escuela A', 'escuela-a', 'activa', '2027-01-01'), ('Escuela B', 'escuela-b', 'activa', '2027-01-01');
insert into forma_pago (nombre) values ('efectivo'), ('transferencia');
insert into escuela_forma_pago values (1, 1), (1, 2), (2, 1);
insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
  values ('admin@ejemplo.com', true, 'activo', false, 'x', 0, false), (null, false, 'activo', false, 'x', 0, true);
insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (1, '40111222', 'Ana', 'Prueba', '2015-03-01', 'Calle 1'), (2, '40111333', 'Leo', 'Prueba', '2016-05-01', 'Calle 2');
insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en) values (1, 2027, 3, 'abierto', 30000, '2027-03-10', 1, now());
insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado) values (1, 1, 1, now(), 30000, 0, 'vigente');
insert into operacion values ('00000000-0000-0000-0000-000000000001', 1, 1, 30000, '2027-03-05', now(), 1, null, false, 'confirmada');
insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) values (1, '00000000-0000-0000-0000-000000000001', 1, 1, 'cuotas', 30000, 'vigente');
insert into recibo (escuela_id, numero, pago_id, emitido_en, estado) values (1, 1, 1, now(), 'vigente');
insert into permanencia (escuela_id, alumno_id, fecha_alta, alta_por) values (1, 1, '2027-01-10', 1);

-- Aislamiento por escuela (ADR-006)
insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en) values (2, 2027, 3, 'abierto', 25000, '2027-03-10', 1, now());
select pg_temp.debe_fallar('Cuota de la escuela B para un alumno de la escuela A',
  $$insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
    values (2, (select id from mes where escuela_id = 2), (select id from alumno where escuela_id = 1 and dni = '40111222'), now(), 1, 0, 'vigente')$$);
select pg_temp.debe_fallar('Cambiar la escuela de un alumno',
  $$update alumno set escuela_id = 2 where id = 1$$);
select pg_temp.debe_fallar('Operación con una forma de pago que la escuela no habilitó',
  $$insert into operacion values ('00000000-0000-0000-0000-000000000002', 2, 2, 100, '2027-03-05', now(), 1, null, false, 'confirmada')$$);

-- Unicidad
select pg_temp.debe_fallar('Dos alumnos con el mismo DNI en la misma escuela (RN-29)',
  $$insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (1, '40111222', 'Otra', 'Prueba', '2015-01-01', 'x')$$);
select pg_temp.debe_andar('Mismo DNI en otra escuela (RN-29)',
  $$insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (2, '40111222', 'Ana', 'Prueba', '2015-03-01', 'Calle 1')$$);
select pg_temp.debe_fallar('Mail de usuario repetido con otras mayúsculas',
  $$insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena) values ('Admin@Ejemplo.com', false, 'activo', false, 'x', 0, false)$$);
select pg_temp.debe_fallar('Segunda cuota vigente del mismo alumno y mes (RN-03)',
  $$insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado) values (1, 1, 1, now() + interval '1 second', 30000, 0, 'vigente')$$);
select pg_temp.debe_andar('Nueva cuota después de anular la anterior (RN-61)',
  $$update cuota set estado = 'anulada', anulada_por = 1, anulada_en = now(), motivo_anulacion = 'Apertura anulada' where id = 1;
    insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado) values (1, 1, 1, now() + interval '2 second', 30000, 0, 'vigente')$$);
select pg_temp.debe_fallar('Número de recibo repetido en la escuela (RN-21)',
  $$insert into recibo (escuela_id, numero, pago_id, emitido_en, estado, anulado_por, anulado_en, motivo_anulacion) values (1, 1, 1, now(), 'anulado', 1, now(), 'Prueba')$$);
select pg_temp.debe_fallar('Segundo recibo vigente para el mismo pago (RN-19)',
  $$insert into recibo (escuela_id, numero, pago_id, emitido_en, estado) values (1, (select max(id) from cuota), 1, now(), 'vigente')$$);

-- Estados y datos de anulación
select pg_temp.debe_fallar('Estado inexistente',
  $$update pago set estado = 'borrado' where id = 1$$);
select pg_temp.debe_fallar('Anular un pago sin motivo (RN-18)',
  $$update pago set estado = 'anulado', anulado_por = 1, anulado_en = now() where id = 1$$);
select pg_temp.debe_fallar('Mes abierto sin vencimiento (RN-05)',
  $$insert into mes (escuela_id, anio, mes, estado, monto, abierto_por, abierto_en) values (1, 2027, 4, 'abierto', 30000, 1, now())$$);
select pg_temp.debe_fallar('Mes abierto sin monto (RN-02)',
  $$insert into mes (escuela_id, anio, mes, estado, fecha_vencimiento, abierto_por, abierto_en) values (1, 2027, 5, 'abierto', '2027-05-10', 1, now())$$);
select pg_temp.debe_fallar('Baja de un alumno sin motivo (RN-35)',
  $$update permanencia set fecha_baja = '2027-02-01', baja_por = 1 where alumno_id = 1$$);
select pg_temp.debe_fallar('Mes 13',
  $$insert into mes (escuela_id, anio, mes, estado, sin_cobro_por, sin_cobro_en) values (1, 2027, 13, 'sin_cobro', 1, now())$$);

-- Importes
select pg_temp.debe_fallar('Pago con importe cero',
  $$insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) values (1, '00000000-0000-0000-0000-000000000001', 2, 1, 'cuotas', 0, 'vigente')$$);
select pg_temp.debe_fallar('Descuento mayor a 100 %',
  $$update cuota set descuento = 150 where id = (select max(id) from cuota)$$);
select pg_temp.debe_fallar('Ajuste sin cambio de importe (RN-33)',
  $$insert into ajuste (escuela_id, cuota_id, realizado_en, realizado_por, importe_anterior, importe_nuevo, motivo) values (1, (select max(id) from cuota), now(), 1, 30000, 30000, 'x')$$);

-- Imputación
select pg_temp.debe_fallar('Imputación sin deuda',
  $$insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado) values (1, 1, now(), 100, 'vigente')$$);
select pg_temp.debe_fallar('Imputación a dos deudas a la vez',
  $$insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado) values (1, (select max(id) from cuota), 1, 10, 3000, '2027-03-11', 'vigente');
    insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id, recargo_id) values (1, 1, now(), 100, 'vigente', (select max(id) from cuota), currval('recargo_id_seq'))$$);
select pg_temp.debe_andar('Imputación a una cuota (RN-14)',
  $$insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id) values (1, 1, now(), 30000, 'vigente', (select max(id) from cuota))$$);

-- Recargos
select pg_temp.debe_andar('Recargo del escalón 1',
  $$insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado) values (1, (select max(id) from cuota), 1, 10, 3000, '2027-03-11', 'vigente')$$);
select pg_temp.debe_fallar('Segundo recargo vigente del mismo escalón (RN-09)',
  $$insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado) values (1, (select max(id) from cuota), 1, 10, 3000, '2027-03-11', 'vigente')$$);
select pg_temp.debe_andar('Recalcular un recargo anulado (RN-62)',
  $$update recargo set estado = 'anulado', cerrado_por = 1, cerrado_en = now(), motivo = 'Pagó antes del vencimiento' where cuota_id = (select max(id) from cuota) and escalon = 1 and estado = 'vigente';
    insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado) values (1, (select max(id) from cuota), 1, 10, 1000, '2027-03-11', 'vigente')$$);
select pg_temp.debe_fallar('Segundo escalón de configuración al vencer (RN-09)',
  $$insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) values (1, 10, 10);
    insert into configuracion_recargo values (1, (select max(id) from cuota), 5, null)$$);
select pg_temp.debe_andar('Primer escalón al vencer (RN-09)',
  $$insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) values (1, 10, 10);
    insert into configuracion_recargo values (1, 1, 10, null)$$);

-- Permanencias (RN-35)
select pg_temp.debe_fallar('Segunda permanencia superpuesta',
  $$insert into permanencia (escuela_id, alumno_id, fecha_alta, alta_por) values (1, 1, '2027-02-01', 1)$$);
select pg_temp.debe_fallar('Baja anterior al alta',
  $$update permanencia set fecha_baja = '2027-01-01', baja_por = 1, motivo_baja = 'x' where alumno_id = 1$$);
select pg_temp.debe_andar('Baja y nueva alta posterior (reincorporación)',
  $$update permanencia set fecha_baja = '2027-05-31', baja_por = 1, motivo_baja = 'Se mudó' where alumno_id = 1;
    insert into permanencia (escuela_id, alumno_id, fecha_alta, alta_por) values (1, 1, '2027-08-01', 1)$$);

-- Preinscripción (RN-27)
select pg_temp.debe_fallar('Preinscripción aprobada que conserva los datos',
  $$insert into preinscripcion (escuela_id, recibida_en, estado, dni_alumno, datos, resuelta_por, resuelta_en, alumno_id) values (1, now(), 'aprobada', '40111222', '{}', 1, now(), 1)$$);
select pg_temp.debe_andar('Preinscripción aprobada sin datos personales',
  $$insert into preinscripcion (escuela_id, recibida_en, estado, resuelta_por, resuelta_en, alumno_id) values (1, now(), 'aprobada', 1, now(), 1)$$);
select pg_temp.debe_fallar('DNI de tutor con letras',
  $$insert into tutor (dni, usuario_id, nombre, apellido, telefono) values ('ABC', 2, 'Tutor', 'Prueba', '1')$$);

-- Nada contable se borra (ADR-008)
select pg_temp.debe_fallar('Borrar un pago con recibo',
  $$delete from pago where id = 1$$);

select n, case when ok then 'OK ' else 'MAL' end as res, prueba from resultado order by n;
select count(*) filter (where ok) as ok, count(*) filter (where not ok) as mal from resultado;
