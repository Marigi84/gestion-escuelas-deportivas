-- V5: una escuela puede dejar de aceptar una forma de pago sin perder la historia (RN-11).
-- Por defecto una forma que se agrega queda habilitada. La fila no se borra porque los pagos y devoluciones anteriores la referencian; se marca como no habilitada.
-- Que una operación o devolución nueva use una forma habilitada lo controla el servicio (S-18).
-- Documentación: docs/04-modelo-de-datos/modelo-logico.md y restricciones.md

alter table escuela_forma_pago add column habilitada boolean not null default true;
