-- V2: restricciones de valores, unicidades según el estado y regla de no cambiar la escuela.
-- Documentación: docs/04-modelo-de-datos/restricciones.md (R-01 a R-49).

create extension if not exists btree_gist;

alter table escuela
  add constraint ck_escuela_estado check (estado in ('activa', 'baja')),
  add constraint ck_escuela_baja check ((estado = 'baja') = (fecha_baja is not null)),
  add constraint ck_escuela_fechas check (fecha_baja is null or fecha_baja >= fecha_alta),
  add constraint ck_escuela_nombre check (btrim(nombre) <> '');

alter table configuracion
  add constraint ck_configuracion_dia check (dia_vencimiento between 1 and 31),
  add constraint ck_configuracion_descuento check (descuento_hermanos between 0 and 100),
  add constraint ck_configuracion_colores check (color_primario ~ '^#[0-9A-Fa-f]{6}$' and color_secundario ~ '^#[0-9A-Fa-f]{6}$');

alter table configuracion_recargo
  add constraint ck_configuracion_recargo_escalon check (escalon in (1, 2)),
  add constraint ck_configuracion_recargo_porcentaje check (porcentaje > 0 and porcentaje <= 100),
  add constraint ck_configuracion_recargo_dia check (dia between 1 and 31),
  add constraint ck_configuracion_recargo_segundo check (escalon = 1 or dia is not null);

alter table disciplina add constraint ck_disciplina_nombre check (btrim(nombre) <> '');
alter table forma_pago add constraint ck_forma_pago_nombre check (btrim(nombre) <> '');
alter table monto_cuota add constraint ck_monto_cuota_monto check (monto > 0);

alter table usuario
  add constraint ck_usuario_estado check (estado in ('activo', 'baja')),
  add constraint ck_usuario_intentos check (intentos_fallidos >= 0),
  add constraint ck_usuario_mail_verificado check (mail is not null or not mail_verificado);
create unique index ux_usuario_mail on usuario (lower(mail));

alter table usuario_escuela add constraint ck_usuario_escuela_estado check (estado in ('activo', 'baja'));

alter table tutor
  add constraint ck_tutor_dni check (dni ~ '^[0-9]{7,8}$'),
  add constraint ck_tutor_nombre check (btrim(nombre) <> '' and btrim(apellido) <> '');

alter table acceso_soporte add constraint ck_acceso_soporte_fechas check (fin is null or fin >= inicio);

alter table preinscripcion
  add constraint ck_preinscripcion_estado check (estado in ('pendiente', 'aprobada', 'rechazada')),
  add constraint ck_preinscripcion_pendiente check (estado <> 'pendiente' or (datos is not null and resuelta_por is null and resuelta_en is null and alumno_id is null)),
  add constraint ck_preinscripcion_resuelta check (estado = 'pendiente' or (resuelta_por is not null and resuelta_en is not null)),
  add constraint ck_preinscripcion_aprobada check (estado <> 'aprobada' or (alumno_id is not null and datos is null and dni_alumno is null)),
  add constraint ck_preinscripcion_rechazada check (estado <> 'rechazada' or alumno_id is null),
  add constraint ck_preinscripcion_dni check ((datos is null) = (dni_alumno is null));

alter table alumno
  add constraint ck_alumno_dni check (dni ~ '^[0-9]{7,8}$'),
  add constraint ck_alumno_nombre check (btrim(nombre) <> '' and btrim(apellido) <> ''),
  add constraint ck_alumno_nacimiento check (fecha_nacimiento >= date '1900-01-01');

alter table permanencia
  add constraint ck_permanencia_fechas check (fecha_baja is null or fecha_baja >= fecha_alta),
  add constraint ck_permanencia_baja check ((fecha_baja is null and baja_por is null and motivo_baja is null) or (fecha_baja is not null and baja_por is not null and coalesce(btrim(motivo_baja), '') <> '')),
  add constraint ex_permanencia_superpuesta exclude using gist (alumno_id with =, daterange(fecha_alta, fecha_baja, '[]') with &&);

alter table alumno_tutor add constraint ck_alumno_tutor_parentesco check (btrim(parentesco) <> '');

alter table mes
  add constraint ck_mes_mes check (mes between 1 and 12),
  add constraint ck_mes_anio check (anio between 2020 and 2100),
  add constraint ck_mes_estado check (estado in ('abierto', 'anulado', 'sin_cobro')),
  add constraint ck_mes_abierto check (estado <> 'abierto' or (monto is not null and monto > 0 and fecha_vencimiento is not null and abierto_por is not null and abierto_en is not null)),
  add constraint ck_mes_sin_cobro check (estado <> 'sin_cobro' or (monto is null and sin_cobro_por is not null and sin_cobro_en is not null));

alter table mes_recargo
  add constraint ck_mes_recargo_escalon check (escalon in (1, 2)),
  add constraint ck_mes_recargo_porcentaje check (porcentaje > 0 and porcentaje <= 100);

alter table mes_anulacion add constraint ck_mes_anulacion_motivo check (btrim(motivo) <> '');

alter table cuota
  add constraint ck_cuota_monto check (monto > 0),
  add constraint ck_cuota_descuento check (descuento between 0 and 100),
  add constraint ck_cuota_estado check (estado in ('vigente', 'anulada')),
  add constraint ck_cuota_anulada check ((estado = 'anulada') = (anulada_por is not null and anulada_en is not null and coalesce(btrim(motivo_anulacion), '') <> ''));
create unique index ux_cuota_vigente on cuota (alumno_id, mes_id) where estado = 'vigente';

alter table recargo
  add constraint ck_recargo_escalon check (escalon in (1, 2)),
  add constraint ck_recargo_porcentaje check (porcentaje > 0 and porcentaje <= 100),
  add constraint ck_recargo_importe check (importe > 0),
  add constraint ck_recargo_estado check (estado in ('vigente', 'condonado', 'anulado')),
  add constraint ck_recargo_cerrado check ((estado = 'vigente') = (cerrado_por is null and cerrado_en is null and motivo is null)),
  add constraint ck_recargo_motivo check (motivo is null or btrim(motivo) <> '');
create unique index ux_recargo_escalon on recargo (cuota_id, escalon) where estado in ('vigente', 'condonado');

alter table ajuste
  add constraint ck_ajuste_importe check (importe_nuevo >= 0 and importe_nuevo <> importe_anterior),
  add constraint ck_ajuste_motivo check (btrim(motivo) <> '');

alter table evento
  add constraint ck_evento_precio check (precio >= 0),
  add constraint ck_evento_nombre check (btrim(nombre) <> '');

alter table inscripcion_evento
  add constraint ck_inscripcion_precio check (precio >= 0),
  add constraint ck_inscripcion_estado check (estado in ('vigente', 'anulada')),
  add constraint ck_inscripcion_anulada check ((estado = 'anulada') = (anulada_por is not null and anulada_en is not null and coalesce(btrim(motivo_anulacion), '') <> ''));
create unique index ux_inscripcion_vigente on inscripcion_evento (evento_id, alumno_id) where estado = 'vigente';

alter table pedido_indumentaria
  add constraint ck_pedido_importe check (importe > 0),
  add constraint ck_pedido_estado check (estado in ('vigente', 'anulado')),
  add constraint ck_pedido_anulado check ((estado = 'anulado') = (anulado_por is not null and anulado_en is not null and coalesce(btrim(motivo_anulacion), '') <> ''));

alter table operacion
  add constraint ck_operacion_importe check (importe > 0),
  add constraint ck_operacion_estado check (estado in ('confirmada', 'en_espera', 'anulada'));

alter table pago
  add constraint ck_pago_parte check (numero_parte >= 1),
  add constraint ck_pago_importe check (importe > 0),
  add constraint ck_pago_concepto check (concepto in ('cuotas', 'evento', 'indumentaria')),
  add constraint ck_pago_estado check (estado in ('vigente', 'anulado')),
  add constraint ck_pago_anulado check ((estado = 'anulado') = (anulado_por is not null and anulado_en is not null and coalesce(btrim(motivo_anulacion), '') <> ''));

alter table imputacion
  add constraint ck_imputacion_importe check (importe > 0),
  add constraint ck_imputacion_estado check (estado in ('vigente', 'revertida'));

alter table recibo
  add constraint ck_recibo_numero check (numero > 0),
  add constraint ck_recibo_estado check (estado in ('vigente', 'anulado')),
  add constraint ck_recibo_anulado check ((estado = 'anulado') = (anulado_por is not null and anulado_en is not null and coalesce(btrim(motivo_anulacion), '') <> ''));
create unique index ux_recibo_vigente on recibo (pago_id) where estado = 'vigente';

alter table numerador_recibo add constraint ck_numerador_ultimo check (ultimo_numero >= 0);

alter table devolucion
  add constraint ck_devolucion_importe check (importe > 0),
  add constraint ck_devolucion_motivo check (btrim(motivo) <> ''),
  add constraint ck_devolucion_estado check (estado in ('vigente', 'anulada')),
  add constraint ck_devolucion_anulada check ((estado = 'anulada') = (anulada_por is not null and anulada_en is not null and coalesce(btrim(motivo_anulacion), '') <> ''));

-- La escuela de una fila no cambia nunca
create function impedir_cambio_escuela() returns trigger language plpgsql as $$
begin
  if new.escuela_id <> old.escuela_id then
    raise exception 'No se puede cambiar la escuela de una fila de %', tg_table_name using errcode = 'check_violation';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'escuela_id'
             and table_name not in ('auditoria', 'acceso_soporte')
  loop
    execute format('create trigger tg_%s_escuela before update of escuela_id on %I for each row execute function impedir_cambio_escuela()', t, t);
  end loop;
end $$;
