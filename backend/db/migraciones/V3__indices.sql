-- V3: índices medidos con EXPLAIN sobre datos del volumen de referencia.
-- Documentación: docs/04-modelo-de-datos/indices-vistas-transacciones.md (I-01 a I-15).

create index ix_cuota_mes on cuota (escuela_id, mes_id);
create index ix_imputacion_cuota on imputacion (escuela_id, cuota_id) include (importe) where cuota_id is not null and estado = 'vigente';
create index ix_imputacion_recargo on imputacion (escuela_id, recargo_id) where recargo_id is not null;
create index ix_imputacion_inscripcion on imputacion (escuela_id, inscripcion_evento_id) where inscripcion_evento_id is not null;
create index ix_imputacion_pedido on imputacion (escuela_id, pedido_indumentaria_id) where pedido_indumentaria_id is not null;
create index ix_imputacion_pago on imputacion (escuela_id, pago_id);
create index ix_pago_alumno on pago (escuela_id, alumno_id);
create index ix_operacion_fecha on operacion (escuela_id, fecha_pago);
create index ix_alumno_apellido on alumno (escuela_id, lower(apellido) text_pattern_ops);
create index ix_alumno_tutor_tutor on alumno_tutor (tutor_id);
create index ix_recargo_cuota on recargo (escuela_id, cuota_id);
create index ix_inscripcion_alumno on inscripcion_evento (escuela_id, alumno_id);
create index ix_pedido_alumno on pedido_indumentaria (escuela_id, alumno_id);
create index ix_devolucion_pago on devolucion (escuela_id, pago_id);
create index ix_ajuste_cuota on ajuste (escuela_id, cuota_id, realizado_en);
