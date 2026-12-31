# Cuotas, descuentos y recargos

## Monto

**RN-01 – Monto único.** Cada escuela define un monto de cuota mensual único para todos sus alumnos. No varía por categoría.

**RN-02 – Actualización con vigencia.** El administrador registra cada nuevo monto con una fecha desde la cual rige. El sistema conserva el historial de montos. Cada cuota guarda el monto vigente al momento de generarse; un aumento no modifica cuotas ya generadas, salvo lo previsto en RN-15 para pagos adelantados. La fecha puede ser cualquiera desde el primer día del mes en curso, y no puede haber dos montos con la misma.

## Generación y vencimiento

**RN-03 – Apertura del mes.** Las cuotas no se generan solas. Cada mes el administrador **abre el mes**, que solo puede ser el mes en curso: revisa o modifica el monto (RN-02), fija la fecha de vencimiento (RN-05) y los recargos (RN-08, RN-09). Al confirmar, el sistema genera una cuota del mes en curso para cada alumno activo e imputa los saldos a favor (RN-15). Si el mes en curso todavía no se abrió, el dashboard lo avisa (RN-49).

**RN-61 – Anulación de la apertura.** Si el administrador se equivocó al abrir el mes, puede anular la apertura mientras ninguna cuota de ese mes tenga pagos registrados. Las cuotas quedan anuladas (no se borran) y los saldos a favor que se habían imputado pagan las otras cuotas que el alumno deba (RN-14) o vuelven a estar disponibles. Después puede abrir el mes de nuevo, si sigue siendo el mes en curso. Los ajustes y recargos de esas cuotas quedan anulados con ellas. Usar un saldo a favor que ya existía al abrir no cuenta como pago. Queda registrado el motivo, quién y cuándo.

**RN-04 – Meses sin cuota.** Un mes que no se cobra (en Rojas FC, enero) simplemente no se abre. Para que el aviso del dashboard no aparezca, el administrador marca ese mes como **sin cobro**. Puede hacerlo por adelantado con cualquier mes que no esté abierto, y deshacerlo si se equivocó.

**RN-05 – Vencimiento.** El vencimiento no es un día fijo: se define para cada mes al abrirlo (RN-03). La escuela configura un día sugerido (Rojas FC: el 10), que el sistema propone siempre; el administrador lo confirma o lo modifica. No hay calendario de feriados: si el día sugerido es feriado, el administrador lo corre. Si el mes no tiene ese día (por ejemplo, el 31 en abril), se propone el último día del mes. Si el mes se abre cuando el día sugerido ya pasó, también se propone el último. El vencimiento no puede ser anterior al día de la apertura, para que ninguna cuota nazca vencida, ni posterior al último día del mes siguiente.

## Descuentos

**RN-06 – Descuento por hermanos.** Los alumnos que tienen al menos un hermano activo en la misma escuela reciben un descuento porcentual sobre la cuota.

- El porcentaje es configurable por escuela.
- Se aplica por igual a **todos** los hermanos, incluido el primero.
- El porcentaje es el mismo sin importar la cantidad de hermanos.
- El importe con el descuento se redondea al peso más cercano. Una cuota sin descuento conserva el monto tal como se cargó.
- Dos alumnos son hermanos cuando el administrador los vincula a mano en un mismo **grupo familiar**. No se deduce de que compartan tutor.
- El descuento se calcula al generar la cuota y queda guardado en ella. Si un hermano se da de baja, el que sigue pierde el descuento desde la próxima cuota que se genere; las cuotas ya generadas no cambian.

**RN-07 – Sin otros descuentos.** En la v1.0 el único descuento es el de hermanos. Becas u otros descuentos quedan fuera de alcance.

## Recargos por mora

**RN-08 – Recargo.** Si al vencimiento la cuota tiene saldo impago, se aplica un recargo porcentual. La escuela configura un valor sugerido y el administrador lo confirma al abrir el mes (RN-03). El recargo se calcula sobre el **saldo impago de la cuota con el descuento ya aplicado**.

**RN-09 – Escalones.** La escuela puede configurar hasta dos escalones de recargo, cada uno con su porcentaje y su fecha de aplicación. La fecha puede ser **al vencer** (el día siguiente al vencimiento de ese mes) o un **día fijo** del mes (por ejemplo, desde el día 20). El segundo escalón es opcional: al abrir el mes, el administrador confirma uno o los dos. Cada escalón se cobra una sola vez. Rojas FC usa un solo escalón, al vencer.

Los recargos los aplica una tarea automática una vez por día, entre la madrugada y las primeras horas de la tarde (el horario exacto no está garantizado), nunca antes de la fecha:

- Cuentan solo las cuotas que todavía tienen saldo cuando corre la tarea. Antes se les descuenta el saldo a favor que tenga el alumno (RN-15). Si un día no corre, al siguiente se aplican los que faltaban, con la fecha que les correspondía.
- El importe se redondea al peso. El segundo escalón se calcula sobre el saldo de la cuota, sin contar el primer recargo.
- Una cuota agregada a un mes abierto (RN-30) solo recibe los recargos con fecha posterior al día en que se agregó.
- También se aplican a la deuda de un alumno dado de baja (RN-32). No se aplican mientras la escuela está dada de baja; si se reactiva, se aplican los que hayan quedado pendientes.
- Si se aumenta el importe de una cuota que estaba al día (RN-33), no recibe los recargos cuya fecha ya pasó.

**RN-10 – Condonación.** El administrador puede no aplicar un recargo en casos puntuales. Debe indicar un motivo, y el sistema registra quién lo hizo y cuándo. Un recargo condonado no se vuelve a aplicar. Condonar es para un recargo que correspondía y se decide no cobrar; si no correspondía, se anula (RN-33). Uno anulado por el administrador tampoco se vuelve a aplicar; solo se recalcula en el caso de RN-62.

**RN-62 – Pago con fecha anterior al vencimiento.** Si el administrador registra un pago con una fecha de pago anterior al vencimiento **o igual a él** (RN-12), porque el recargo recién corre desde el día siguiente (RN-09), y el recargo ya se había aplicado: si el pago cubría todo el saldo, el recargo se anula automáticamente con el motivo "pagó antes del vencimiento"; si cubría una parte, el recargo se anula y se vuelve a calcular sobre lo que quedó impago al vencimiento. Si ya se habían aplicado los dos escalones, se anulan y se recalculan los dos. Todo queda en el historial.
