-- Datos ficticios para desarrollo y demostración. Ninguno corresponde a personas reales.
-- Solo se cargan en el entorno de desarrollo (ver backend/src/main/resources/db/README.md).
-- Contraseña de todos los usuarios: demo1234

create extension if not exists pgcrypto;

-- Catálogos
insert into disciplina (nombre) values ('Fútbol'), ('Hockey'), ('Natación');
insert into forma_pago (nombre) values ('Efectivo'), ('Transferencia');

-- Escuela de demostración
insert into escuela (nombre, codigo, estado, fecha_alta) values ('Escuela Deportiva Demo', 'escuela-demo', 'activa', date '2027-01-05');
insert into configuracion (escuela_id, color_primario, color_secundario, telefono, mail, direccion, dia_vencimiento, descuento_hermanos)
  values (1, '#1B5E20', '#FFFFFF', '011 5555-0000', 'contacto@escuela-demo.test', 'Av. Siempreviva 742', 10, 10);
insert into configuracion_recargo (escuela_id, escalon, porcentaje, dia) values (1, 1, 10, null);
insert into escuela_disciplina values (1, 1);
insert into escuela_forma_pago values (1, 1), (1, 2);
insert into monto_cuota (escuela_id, fecha_desde, monto) values (1, date '2027-01-01', 30000);
insert into numerador_recibo values (1, 0);

-- Usuarios: un superadministrador, un administrador y tres tutores (ingresan con su DNI)
insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena) values
  ('soporte@plataforma-demo.test', true, 'activo', true,  crypt('demo1234', gen_salt('bf', 10)), 0, false),
  ('admin@escuela-demo.test',      true, 'activo', false, crypt('demo1234', gen_salt('bf', 10)), 0, false),
  (null, false, 'activo', false, crypt('demo1234', gen_salt('bf', 10)), 0, false),
  (null, false, 'activo', false, crypt('demo1234', gen_salt('bf', 10)), 0, false),
  (null, false, 'activo', false, crypt('demo1234', gen_salt('bf', 10)), 0, true);
insert into usuario_escuela values (2, 1, 'activo', date '2027-01-05');

insert into tutor (dni, usuario_id, nombre, apellido, telefono, mail) values
  ('20111111', 3, 'Laura', 'Ejemplo', '011 5555-0101', 'laura@correo-demo.test'),
  ('20222222', 4, 'Martín', 'Muestra', '011 5555-0202', null),
  ('20333333', 5, 'Sofía', 'Prueba', '011 5555-0303', null);

-- Alumnos: dos hermanos (grupo familiar) y otros cuatro, uno dado de baja
insert into grupo_familiar (escuela_id) values (1);
insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio, grupo_familiar_id) values
  (1, '50111111', 'Tomás',  'Ejemplo', date '2015-04-12', 'Calle Falsa 123', 1),
  (1, '50222222', 'Julia',  'Ejemplo', date '2017-09-03', 'Calle Falsa 123', 1),
  (1, '50333333', 'Bruno',  'Muestra', date '2015-01-20', 'Pasaje Demo 45', null),
  (1, '50444444', 'Camila', 'Prueba',  date '2016-06-30', 'Diagonal Ficticia 9', null),
  (1, '50555555', 'Lucas',  'Prueba',  date '2014-11-08', 'Diagonal Ficticia 9', null),
  (1, '50666666', 'Mía',    'Muestra', date '2016-02-14', 'Pasaje Demo 45', null);
insert into alumno_tutor (alumno_id, tutor_id, escuela_id, parentesco) values
  (1, 1, 1, 'Madre'), (2, 1, 1, 'Madre'), (3, 2, 1, 'Padre'), (6, 2, 1, 'Padre'), (4, 3, 1, 'Madre'), (5, 3, 1, 'Madre');
insert into datos_salud (alumno_id, escuela_id, alergias) values (4, 1, 'Alergia ficticia a la penicilina');
insert into permanencia (escuela_id, alumno_id, fecha_alta, alta_por, fecha_baja, baja_por, motivo_baja) values
  (1, 1, date '2027-02-01', 2, null, null, null),
  (1, 2, date '2027-02-01', 2, null, null, null),
  (1, 3, date '2027-02-01', 2, null, null, null),
  (1, 4, date '2027-02-01', 2, null, null, null),
  (1, 5, date '2027-02-01', 2, date '2027-02-28', 2, 'Cambió de horario de colegio'),
  (1, 6, date '2027-02-01', 2, null, null, null);

-- Una preinscripción pendiente
insert into preinscripcion (escuela_id, recibida_en, estado, dni_alumno, datos) values
  (1, timestamptz '2027-03-02 18:30-03', 'pendiente', '50777777',
   '{"alumno": {"nombre": "Valentín", "apellido": "Demo", "dni": "50777777", "fecha_nacimiento": "2016-08-21", "domicilio": "Calle Inventada 1"},
     "tutor": {"nombre": "Ana", "apellido": "Demo", "dni": "20444444", "telefono": "011 5555-0404"}}');

-- Enero sin cobro; febrero y marzo abiertos (recargo al vencer, 10 %)
insert into mes (escuela_id, anio, mes, estado, sin_cobro_por, sin_cobro_en) values (1, 2027, 1, 'sin_cobro', 2, timestamptz '2027-01-05 10:00-03');
insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en) values
  (1, 2027, 2, 'abierto', 30000, date '2027-02-10', 2, timestamptz '2027-02-01 09:00-03'),
  (1, 2027, 3, 'abierto', 30000, date '2027-03-10', 2, timestamptz '2027-03-01 09:00-03');
insert into mes_recargo (mes_id, escalon, escuela_id, porcentaje, fecha_aplicacion) values (2, 1, 1, 10, date '2027-02-11'), (3, 1, 1, 10, date '2027-03-11');

-- Cuotas: los hermanos con 10 % de descuento; Lucas no recibe la de marzo porque se dio de baja
insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
  select 1, m.id, a.id, m.abierto_en, 30000, case when a.grupo_familiar_id is not null then 10 else 0 end, 'vigente'
  from mes m cross join alumno a
  where m.estado = 'abierto' and not (a.id = 5 and m.mes = 3);

-- Recargo de febrero para Bruno, que pagó tarde
insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado)
  select 1, c.id, 1, 10, 3000, date '2027-02-11', 'vigente' from cuota c join mes m on m.id = c.mes_id where c.alumno_id = 3 and m.mes = 2;

-- Pago familiar de febrero: una transferencia de $54.000 para los dos hermanos
insert into operacion values ('0b0f6a52-7c3e-4c1d-9a51-000000000001', 1, 2, 54000, date '2027-02-08', timestamptz '2027-02-08 19:15-03', 2, 'Transferencia de prueba', false, 'confirmada');
insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) values
  (1, '0b0f6a52-7c3e-4c1d-9a51-000000000001', 1, 1, 'cuotas', 27000, 'vigente'),
  (1, '0b0f6a52-7c3e-4c1d-9a51-000000000001', 2, 2, 'cuotas', 27000, 'vigente');
insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id)
  select 1, p.id, timestamptz '2027-02-08 19:15-03', 27000, 'vigente', c.id
  from pago p join cuota c on c.alumno_id = p.alumno_id join mes m on m.id = c.mes_id and m.mes = 2
  where p.operacion_id = '0b0f6a52-7c3e-4c1d-9a51-000000000001';

-- Pago de Bruno en efectivo: cuota de febrero más el recargo, y $3.000 parciales de marzo
insert into operacion values ('0b0f6a52-7c3e-4c1d-9a51-000000000002', 1, 1, 36000, date '2027-02-15', timestamptz '2027-02-15 18:00-03', 2, null, false, 'confirmada');
insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) values
  (1, '0b0f6a52-7c3e-4c1d-9a51-000000000002', 1, 3, 'cuotas', 36000, 'vigente');
insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id, recargo_id)
  select 1, 3, timestamptz '2027-02-15 18:00-03', 30000, 'vigente', c.id, null from cuota c join mes m on m.id = c.mes_id where c.alumno_id = 3 and m.mes = 2
  union all
  select 1, 3, timestamptz '2027-02-15 18:00-03', 3000, 'vigente', null, r.id from recargo r
  union all
  select 1, 3, timestamptz '2027-03-01 09:00-03', 3000, 'vigente', c.id, null from cuota c join mes m on m.id = c.mes_id where c.alumno_id = 3 and m.mes = 3;

-- Recibos, uno por pago, y el numerador al día
insert into recibo (escuela_id, numero, pago_id, emitido_en, estado)
  select 1, row_number() over (order by p.id), p.id, o.registrada_en, 'vigente'
  from pago p join operacion o on o.id = p.operacion_id;
update numerador_recibo set ultimo_numero = (select max(numero) from recibo) where escuela_id = 1;

-- Un evento con dos inscriptos (uno pagó la seña) y un pedido de indumentaria
insert into evento (escuela_id, nombre, fecha, descripcion, precio) values (1, 'Torneo de otoño', date '2027-04-18', 'Torneo ficticio de un día', 15000);
insert into inscripcion_evento (escuela_id, evento_id, alumno_id, inscripta_en, precio, estado) values
  (1, 1, 1, timestamptz '2027-03-03 10:00-03', 15000, 'vigente'),
  (1, 1, 4, timestamptz '2027-03-04 11:00-03', 15000, 'vigente');
insert into operacion values ('0b0f6a52-7c3e-4c1d-9a51-000000000003', 1, 1, 5000, date '2027-03-04', timestamptz '2027-03-04 11:05-03', 2, 'Seña del torneo', false, 'confirmada');
insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) values
  (1, '0b0f6a52-7c3e-4c1d-9a51-000000000003', 1, 4, 'evento', 5000, 'vigente');
insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, inscripcion_evento_id) values (1, 4, timestamptz '2027-03-04 11:05-03', 5000, 'vigente', 2);
insert into recibo (escuela_id, numero, pago_id, emitido_en, estado) values (1, 4, 4, timestamptz '2027-03-04 11:05-03', 'vigente');
update numerador_recibo set ultimo_numero = 4 where escuela_id = 1;
insert into pedido_indumentaria (escuela_id, alumno_id, pedido_en, importe, descripcion, estado) values
  (1, 6, timestamptz '2027-03-05 17:00-03', 25000, 'Camiseta talle 10', 'vigente');
