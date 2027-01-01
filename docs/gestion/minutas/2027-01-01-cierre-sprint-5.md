# Minuta – Revisión y retrospectiva del Sprint 5 – 1/1/2027

**Participantes:** Marina · **Escuela de referencia:** Rojas FC

El Sprint 5 terminó el 1/1/2027 con 14 de sus 15 tareas cerradas (37 de 38 puntos). El calendario lo preveía para el 22/1/2027, así que se suman tres semanas de adelanto. Queda abierta la #147: la guía de incidentes está escrita, pero falta probar una vuelta real a la versión anterior.

## Qué quedó funcionando

| Entrega | Tareas | Puntos | PR |
|---|---|---|---|
| Aviso de caídas, guía de incidentes, versiones y contraseñas muy conocidas | #146 a #151 | 7 | #161 |
| Monto de la cuota y apertura del mes | #66, #67 | 10 | #162 |
| Corregir meses, cuotas y recargos | #68, #69, #70 | 8 | #163 |
| Recargos por mora automáticos | #71 | 5 | #164 |
| Eventos, inscripciones e indumentaria | #77, #78, #79 | 8 | #165 |

Los puntos de la primera entrega incluyen el de la #147.

## Qué funcionó

- **Una segunda revisión de lo que toca dinero.** Encontró errores antes de publicar. Por ejemplo, quien pagaba en término podía recibir un recargo, porque ese pago todavía no se descontaba de la cuota.
- **Correr las pruebas nuevas en Safari y Firefox antes de abrir el PR.** Ningún PR falló por eso, a diferencia del Sprint 4.
- **Guías cortas con una comprobación al final.** El aviso de caídas se dio por bueno recién cuando llegó el mail de prueba.

## Qué falló

- **La vigilancia de GitHub corre tarde.** Estaba prevista cada 15 minutos y pasó hasta 7 horas sin mirar. Se sumó UptimeRobot, que mira cada 5 minutos.
- **UptimeRobot agregó solo 10 direcciones que no existen** durante el registro. Hubo que borrarlas para no recibir un aviso por cada una.

## Decisiones

- **Recargos:** el segundo se calcula sobre lo que falta pagar de la cuota, sin contar el primero.
- **Cuotas:** solo se abre el mes en curso. A quien entra con el mes abierto se le agrega la cuota a mano.
- **Eventos e indumentaria:** con pagos, primero se anula el pago y después la inscripción o el pedido.
- **Imagen de la aplicación:** el diseño final se define al terminar el proyecto. Hasta entonces sigue el actual.
- **Calendario:** los sprints 6 a 8 se adelantan tres semanas ([roadmap](../roadmap.md)). La UAT de M2 se coordina con la escuela y puede quedar para febrero.
- **Riesgos:** no cambian.

## Qué cambia en el Sprint 6

- El pago se descuenta de la cuota, el evento o el pedido en el momento. Hasta entonces, un pago cargado para un evento o un pedido no figura como pagado.
- Los horarios de GitHub se usan solo para tareas que toleran varias horas de demora.
