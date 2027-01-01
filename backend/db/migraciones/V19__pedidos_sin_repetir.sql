-- V19: un pedido de indumentaria que se envía dos veces queda una sola vez (CU-14, #79).
-- Documentación: docs/04-modelo-de-datos/restricciones.md (R-50)

-- La aplicación genera la clave al abrir el formulario y la repite si reintenta. Es anulable: los pedidos anteriores
-- no la tienen, y los nulos no chocan entre sí.
alter table pedido_indumentaria add column clave uuid;
create unique index ux_pedido_clave on pedido_indumentaria (escuela_id, clave);
