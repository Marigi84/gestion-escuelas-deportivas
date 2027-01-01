# Eventos e indumentaria

Además de las cuotas, la escuela cobra **eventos** (torneos, campamentos, viajes) e **indumentaria** por encargo. Son conceptos separados de la cuota: su deuda y sus ingresos se informan aparte.

## Eventos

**RN-55 – Evento.** El administrador crea cada evento con nombre, fecha, descripción y un **precio único** para todos los alumnos.

**RN-56 – Inscripción.** El administrador anota a cada alumno en el evento a medida que la familia reserva. La inscripción genera una deuda por el precio vigente en ese momento; si después cambia el precio del evento, los ya anotados conservan el suyo. Solo se anota a alumnos activos, y cada uno está anotado una sola vez en cada evento.

**RN-57 – Pago del evento.** El evento se puede pagar en partes, por lo general una seña y después el resto (RN-13). No tiene fecha límite de pago ni recargo: las excepciones las maneja el administrador. No se puede pagar más que el saldo pendiente de la inscripción (RN-14).

## Indumentaria

**RN-58 – Pedido.** El administrador registra cada pedido con el alumno, la fecha, el importe y una descripción opcional (por ejemplo, "camiseta talle 10"). No hay catálogo de artículos, talles, estados ni stock: el administrador se encarga del encargo fuera del sistema. Solo se le registra a un alumno activo, y la fecha del pedido no puede ser futura.

**RN-59 – Pago del pedido.** El pedido se paga con una seña y el saldo, o en las partes que haga falta (RN-13). No se puede pagar más que el saldo pendiente del pedido (RN-14).

## Para los dos

**RN-60 – Concepto separado.** Cada pago se aplica a un concepto elegido por el administrador (RN-14), y cada pago tiene su recibo (RN-19). La deuda y la recaudación de cuotas, eventos e indumentaria se muestran por separado en el dashboard, los reportes y el portal de familias (RN-48 a RN-50). Si un alumno no va al evento o se cancela un pedido, el administrador anula la deuda con motivo (RN-33), aunque el alumno ya esté dado de baja. Una inscripción o un pedido con pagos no se anula: primero hay que anular el pago, para que no quede plata sin destino.
