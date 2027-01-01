# Casos de prueba

Este documento reúne los casos de prueba de caja negra de las funcionalidades críticas de la v1.0. Guían la construcción (cada historia nace con sus pruebas, [ADR-010](../adr/0010-modelo-de-desarrollo.md)) y sirven de base para las pruebas de aceptación (UAT) de cada hito. La estrategia, los niveles y los criterios de salida están en el [plan de pruebas](plan-de-pruebas.md), y la relación de cada caso con los requisitos está en la [matriz de trazabilidad](trazabilidad.md).

## Formato

Cada funcionalidad tiene una tabla con estas columnas:

| Columna | Contenido |
|---|---|
| ID | Identificador del caso, por ejemplo PR-CU15-01. El prefijo indica la funcionalidad y el número es correlativo. |
| Requisito / regla | Requisitos funcionales y no funcionales, reglas de negocio, restricciones de la base y criterios de aceptación que el caso verifica. |
| Técnica | Partición de equivalencia, valores límite, tabla de decisión o escenario (un recorrido derivado de un criterio de aceptación Dado, Cuando, Entonces). |
| Precondiciones y datos | El estado inicial y los datos de prueba. |
| Pasos | Lo que hace quien prueba, numerado. |
| Resultado esperado | Lo que el sistema debe hacer. Incluye lo que no debe pasar. |

Las columnas **Resultado obtenido**, **Estado** y **Evidencia** no figuran en las tablas: se completan al ejecutar cada caso, en el registro de ejecución de la prueba (por ejemplo, la ejecución automática en la integración continua o el acta de cada UAT). Un caso solo cambia de estado ahí, nunca en este documento.

## Técnicas

- **Partición de equivalencia:** se divide el dominio de un dato en clases que el sistema trata igual (por ejemplo, el DNI válido y el inválido) y se prueba un representante de cada clase.
- **Valores límite:** se prueba en el borde de cada clase y a los costados (el día anterior al vencimiento, el mismo día y el siguiente; $0, $0,01 y la deuda exacta; 4 MB y 4 MB más 1 byte).
- **Tabla de decisión:** se combinan las condiciones que determinan una acción, como los recargos, y se prueba cada regla de la tabla.
- **Escenario:** recorrido de un criterio de aceptación de las [historias de usuario](../02-requisitos/historias-de-usuario.md), con sus casos negativos.

## Datos de prueba

Todos los datos son ficticios. Se usan dos escuelas de prueba, Club Demo A (código `demo-a`) y Club Demo B (código `demo-b`), con estos valores salvo que un caso indique otra cosa:

| Dato | Valor |
|---|---|
| Cuota mensual | $20.000 |
| Vencimiento | Día 10 de cada mes (el caso de referencia es el 10/03/2027) |
| Descuento por hermanos | 10 % |
| Recargo | Escalón 1 de 10 % al vencer y, cuando se indica, escalón 2 de 15 % desde el día 20 |
| Formas de pago | Efectivo y transferencia |
| Zona horaria | America/Argentina/Buenos_Aires (RNF-24) |

Los nombres de personas (Ana, Bruno, Carla, Laura) y los DNI son inventados. Cada caso se ejecuta sobre datos que él mismo prepara, sin depender del resultado de otro. Los códigos de error siguen [ADR-014](../adr/0014-convenciones-de-la-api.md): 400 datos inválidos, 401 sin sesión, 403 sin permiso, 404 no existe o es de otra escuela, 409 conflicto con el estado actual y 422 regla de negocio.

## Cantidad de casos

| Funcionalidad | Prefijo | Casos |
|---|---|---|
| CU-15 Registrar un pago | PR-CU15 | 14 |
| Importes: valores límite | PR-IMP | 4 |
| Formas de pago: partición de equivalencia | PR-FP | 3 |
| CU-16 Pago sin conexión | PR-CU16 | 10 |
| CU-10 Apertura del mes | PR-CU10 | 10 |
| CU-12 Ajustar, condonar o anular una deuda | PR-CU12 | 6 |
| CU-13 Eventos | PR-CU13 | 7 |
| CU-14 Pedidos de indumentaria | PR-CU14 | 6 |
| CU-24 Recargos por mora | PR-CU24 | 15 |
| CU-05 Preinscripción | PR-CU05 | 6 |
| DNI: partición de equivalencia | PR-DNI | 6 |
| Archivos: valores límite y tipos | PR-ARC | 5 |
| CU-02 Portal de familias | PR-CU02 | 4 |
| CU-29 Ingreso y sesión | PR-CU29 | 6 |
| Aislamiento entre escuelas | PR-AIS | 5 |
| Datos de salud | PR-SAL | 4 |
| Modo soporte | PR-SOP | 3 |
| CU-30 Mensajes a los tutores | PR-CU30 | 6 |
| **Total** | | **120** |

## CU-15 Registrar un pago

Cubre el reparto entre alumnos y conceptos, la imputación a la deuda más antigua, el saldo a favor, el aviso de posible duplicado, la numeración correlativa de recibos y la atomicidad. Los límites de importes están en la sección de importes.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU15-01 | RF-12, RF-13, RN-14, RN-19, RN-20 | Escenario | Ana tiene la cuota de marzo de $20.000 sin pagos, antes del vencimiento. | Registrar un pago en efectivo de $20.000 para Ana, concepto cuotas, con la fecha de hoy. | Se crean una operación, un pago y su imputación.<br>La cuota de marzo queda con saldo $0.<br>Se emite un recibo a nombre de Ana con el siguiente número de la escuela.<br>La auditoría registra qué administrador lo hizo y cuándo. |
| PR-CU15-02 | RF-12, RN-14, HU-10 | Partición de equivalencia | Ana tiene las cuotas de marzo y abril impagas de $20.000 cada una. | Registrar un pago de $20.000 en concepto cuotas. | Se cancela la cuota de marzo, que es la más antigua.<br>La cuota de abril sigue con $20.000 pendientes. |
| PR-CU15-03 | RF-12, RN-13, RN-20 | Escenario | Ana tiene la cuota de marzo de $20.000 sin pagos. | Registrar un pago de $8.000 en concepto cuotas. | La cuota queda con saldo $12.000 y sigue vigente.<br>El recibo muestra el saldo pendiente de $12.000. |
| PR-CU15-04 | RF-12, RN-14, RN-15 | Escenario | Ana está al día, sin deuda. | Registrar un pago de $20.000 en concepto cuotas. | No hay deuda que cancelar: el importe queda como saldo a favor de Ana por $20.000.<br>El recibo se emite igual y la deuda sigue en $0. |
| PR-CU15-05 | RF-12, RF-13, RN-16, RN-19 | Escenario | Ana y Bruno son hermanos. Ana debe $18.000 (cuota con descuento) y Bruno $20.000. | 1. Registrar una transferencia de $30.000.<br>2. Repartir $18.000 a Ana y $12.000 a Bruno, ambos en concepto cuotas.<br>3. Confirmar. | Se crea una operación con dos pagos vinculados.<br>Se emiten dos recibos, uno a nombre de cada alumno.<br>La cuota de Ana queda en $0 y la de Bruno con $8.000 pendientes. |
| PR-CU15-06 | RF-12, RF-19, RN-16, RN-14 | Escenario | Ana debe una cuota de $20.000. Bruno está anotado en un viaje con saldo de $10.000. | 1. Registrar un pago de $30.000.<br>2. Repartir $20.000 a la cuota de Ana y $10.000 al evento de Bruno.<br>3. Confirmar. | Se crean dos pagos, uno por concepto, con un recibo cada uno.<br>Ambas deudas quedan en $0. |
| PR-CU15-07 | RF-12, RN-16, HU-10 | Partición de equivalencia | Ana y Bruno con deuda de cuotas. | 1. Registrar un pago de $30.000 y repartir $28.000 entre los dos (suma menor).<br>2. Repetir repartiendo $32.000 (suma mayor).<br>3. Repartir exactamente $30.000. | Con $28.000 y con $32.000 el sistema no deja confirmar y no guarda nada.<br>Con $30.000 la operación se confirma. |
| PR-CU15-08 | RF-12, RN-14, RN-60 | Escenario | Ana tiene cuotas impagas y una inscripción a un torneo con saldo de $5.000. | Registrar un pago de $5.000 con concepto evento. | Se cancela la inscripción al torneo.<br>Las cuotas impagas no cambian. |
| PR-CU15-09 | RF-12, RN-12, S-15 | Escenario | Existe una operación del 10/03 por $20.000 para Ana. | 1. Intentar registrar otra operación por $20.000, con la misma fecha de pago y solo Ana.<br>2. Responder que ya estaba cargada y cancelar. | Antes de guardar, el sistema responde 409 y pregunta si ya se cargó.<br>Al cancelar no se guarda nada. |
| PR-CU15-10 | RF-12, RN-12, S-15 | Partición de equivalencia | Existe una operación del 10/03 por $20.000 para Ana. | 1. Registrar una operación por $20.000, fecha 10/03, para Bruno (alumno distinto).<br>2. Registrar otra por $20.000 para Ana, fecha 11/03 (fecha distinta).<br>3. Registrar otra igual a la original y reenviarla con confirmarPosibleDuplicado: true. | Los dos primeros intentos se guardan sin aviso, porque difiere un dato.<br>El tercero, con la confirmación explícita, se guarda con su propio recibo. |
| PR-CU15-11 | RF-13, RN-21, RNF-14 | Escenario | El último recibo emitido de la escuela es el 120. Dos administradores con deuda de alumnos distintos. | 1. Registrar un pago normal.<br>2. Registrar dos pagos al mismo tiempo desde dos sesiones. | El pago normal recibe el número 121.<br>Los simultáneos reciben el 122 y el 123, sin repetidos ni huecos. |
| PR-CU15-12 | RF-12, RNF-13, ADR-009 | Escenario | Ana con cuota impaga. Entorno de prueba que permite forzar un error al emitir el recibo. | 1. Forzar un error durante la emisión del recibo al registrar un pago.<br>2. Registrar luego un pago correcto. | Tras el error no queda ni operación, ni pago, ni imputación, ni recibo.<br>La deuda de Ana no cambia y el número de recibo no se consumió.<br>El pago correcto recibe el número siguiente al último emitido, sin hueco. |
| PR-CU15-13 | RF-13, RN-20, RN-22, RNF-24 | Escenario | Alumna llamada Ñusta Muñoz Peña con una cuota de $20.000. | 1. Registrar un pago de $20.000 con transferencia y descripción libre.<br>2. Descargar el PDF del recibo. | El PDF muestra los datos de la escuela, número, fecha de pago, alumna, concepto, período, importe y forma de pago.<br>Indica que es un comprobante interno.<br>Los acentos y la eñe se ven bien. |
| PR-CU15-14 | RF-12, RN-12, RNF-24, S-17 | Valores límite | Hora actual en Argentina: 22:30 del 10/03 (01:30 UTC del 11/03). | 1. Abrir el formulario de pago y ver la fecha de pago propuesta.<br>2. Cambiar la fecha de pago a una fecha posterior a hoy y confirmar. | La fecha de pago propuesta es 10/03, la de Argentina.<br>Con una fecha futura el sistema rechaza el pago con un mensaje claro.<br>La fecha de registro la pone el sistema. |

## Importes: valores límite

Valores límite del importe de un pago y de una devolución, contra la deuda y contra el saldo. La cuota de Ana es de $20.000.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-IMP-01 | RF-12, R-38, RN-13 | Valores límite | Ana con la cuota de marzo de $20.000 impaga. | 1. Intentar registrar un pago de $0 en concepto cuotas.<br>2. Registrar un pago de $0,01 en concepto cuotas. | El de $0 se rechaza (el importe debe ser mayor que cero) y no se guarda nada.<br>El de $0,01 se acepta y la cuota queda con saldo $19.999,99.<br>Se emite el recibo por $0,01. |
| PR-IMP-02 | RF-12, RN-14, RN-15 | Valores límite | Ana con la cuota de marzo de $20.000 impaga y sin otras deudas. | 1. Registrar un pago de $20.000 (igual a la deuda).<br>2. Con otra deuda de $20.000, registrar un pago de $20.000,01.<br>3. Con otra deuda de $20.000, registrar un pago de $25.000. | Con $20.000 la cuota queda en saldo $0 y no hay saldo a favor.<br>Con $20.000,01 la cuota se cancela y $0,01 queda como saldo a favor.<br>Con $25.000 se cancelan $20.000 y $5.000 quedan como saldo a favor. |
| PR-IMP-03 | RF-19, RF-20, RN-14, RN-57, RN-59, S-06 | Valores límite | Bruno tiene una inscripción al torneo con saldo pendiente de $8.000 y un pedido de indumentaria con saldo de $6.000. | 1. Registrar un pago de $8.000 con concepto evento.<br>2. Con otra inscripción de saldo $8.000, intentar un pago de $8.000,01.<br>3. Sobre el pedido de saldo $6.000, intentar un pago de $6.000,01. | El pago de $8.000 se acepta y el saldo queda en $0.<br>Los pagos que superan el saldo se rechazan con error 422 y el código RN-14, sin guardar nada.<br>La deuda no cambia. |
| PR-IMP-04 | RF-12, RN-63, S-05, S-09 | Valores límite | Un pago de cuotas de $25.000 que dejó $5.000 de saldo a favor. | 1. Registrar una devolución de $5.000 en efectivo con motivo.<br>2. Intentar una devolución de $0,01 más sobre el mismo pago.<br>3. Intentar una devolución sobre un pago de evento. | La primera devolución se acepta y el saldo a favor queda en $0.<br>La segunda se rechaza porque supera el saldo del pago.<br>La tercera se rechaza porque solo se devuelve saldo del concepto cuotas.<br>El pago original sigue vigente. |

## Formas de pago: partición de equivalencia

Dos clases: forma de pago habilitada y deshabilitada. Club Demo A acepta efectivo y transferencia.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-FP-01 | RF-12, RN-11 | Partición de equivalencia | Efectivo y transferencia habilitadas. | 1. Registrar un pago en efectivo.<br>2. Registrar otro por transferencia con una descripción con el número de la transferencia. | Ambos se aceptan y cada recibo muestra su forma de pago.<br>La descripción queda guardada en la operación. |
| PR-FP-02 | RF-12, RN-11, S-18 | Partición de equivalencia | El administrador deshabilita la transferencia en la configuración. | 1. Intentar registrar un pago nuevo por transferencia.<br>2. Intentar registrar una devolución por transferencia. | Ambos se rechazan con un error que indica que la forma de pago no está habilitada.<br>No se guarda nada. |
| PR-FP-03 | RF-12, RN-11, R-49 | Partición de equivalencia | Hay pagos anteriores por transferencia y luego se deshabilita esa forma. | Abrir el detalle de un pago anterior y su recibo. | El pago y su recibo conservan la forma de pago transferencia.<br>Si se vuelve a habilitar, se puede usar de nuevo. |

## CU-16 Pago sin conexión

Los casos que dependen del dispositivo se ejecutan con la aplicación instalada y con el modo avión. El administrador ya inició sesión y sincronizó la copia con conexión.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU16-01 | RF-17, RN-17, ADR-012, RNF-26 | Escenario | Sesión iniciada con conexión hace menos de 8 horas. Copia de Club Demo A sincronizada. Ana con cuota de $20.000. Modo avión. | 1. Registrar un pago de $20.000 en efectivo para Ana.<br>2. Cerrar la aplicación, abrirla de nuevo sin conexión y mirar la pantalla de inicio. | El pago queda pendiente de sincronizar en la bandeja, con un identificador generado en el dispositivo.<br>Puede verse un comprobante provisorio sin número.<br>En el servidor la deuda de Ana no cambió y no hay recibo numerado.<br>Se ve la fecha y hora de la última sincronización y, aparte, el pago pendiente de enviar. |
| PR-CU16-02 | RF-17, RF-12, RN-17 | Escenario | Un pago pendiente cargado con fecha de pago 09/03. | Desactivar el modo avión y esperar el envío. | El servidor confirma el pago con la fecha de pago original (09/03).<br>La operación queda marcada como cargada sin conexión.<br>Se emite el recibo numerado y la aplicación lo muestra. |
| PR-CU16-03 | RF-17, RNF-15, ADR-012 | Escenario | Un pago pendiente que el servidor ya confirmó, pero la aplicación no recibió la respuesta (corte de red). | Volver a enviar el mismo pago con el mismo identificador. | El servidor responde con la operación existente.<br>No se crea un segundo pago, ni un segundo recibo, ni se consume otro número. |
| PR-CU16-04 | RF-17, RN-17, ADR-012 | Escenario | Ana con cuotas de marzo y abril de $20.000. Dos pagos de $20.000 cargados sin conexión, el primero a las 10:00 y el segundo a las 10:05. | Recuperar la conexión y sincronizar. | Se envían de a uno, en el orden de carga.<br>El primero cancela marzo y el segundo abril.<br>Los recibos tienen números correlativos en el mismo orden. |
| PR-CU16-05 | RF-17, RN-12, ADR-012 | Escenario | Otro administrador ya registró con conexión una operación igual (importe, fecha de pago y alumno). Un pago pendiente idéntico en el dispositivo. | 1. Sincronizar.<br>2. Abrir las operaciones en espera y confirmar una; en otro caso similar, descartarla con motivo. | El pago queda en espera, sin recibo, hasta decidir.<br>Al confirmarlo se registra con recibo.<br>Al descartarlo queda anulado con el motivo y no afecta la deuda. |
| PR-CU16-06 | RF-17, RN-14, RN-15, ADR-012 | Escenario | Un pago pendiente de cuotas por $20.000 y un pago pendiente por $8.000 a un evento. Mientras tanto otro administrador cobró la deuda de ambos. | Sincronizar los dos pagos. | El pago de cuotas se imputa a lo que quede pendiente y lo que sobra queda como saldo a favor.<br>El pago del evento queda en espera, porque no se puede pagar más que el saldo.<br>El administrador ve el resultado y puede anularlo. |
| PR-CU16-07 | RF-17, RN-17, RN-11 | Escenario | Un pago pendiente en transferencia. Mientras tanto se deshabilitó la transferencia y se dio de baja al alumno de otro pago pendiente. | 1. Sincronizar.<br>2. Corregir la forma de pago del primero y reenviarlo.<br>3. Descartar el segundo con confirmación. | Ambos quedan en la bandeja como rechazados, con el motivo y el código de la regla (error 422).<br>El reenvío corregido se confirma con su recibo.<br>El descarte exige confirmación y solo entonces desaparece. |
| PR-CU16-08 | RF-17, RN-17, ADR-011 | Escenario | Dos pagos pendientes de la administradora Laura. La sesión venció antes de sincronizar. | 1. Intentar sincronizar con la sesión vencida.<br>2. Ingresar como Laura.<br>3. Repetir, pero ingresar con otro administrador. | La aplicación pide ingresar de nuevo y los pagos siguen guardados.<br>Con Laura se envían y se confirman.<br>Con otro administrador los pagos no se envían a su nombre y siguen a nombre de Laura. |
| PR-CU16-09 | RF-17, ADR-012 | Escenario | Un pago pendiente y uno rechazado en la bandeja. | 1. Intentar cerrar la sesión.<br>2. Intentar cambiar de escuela.<br>3. Enviar uno y descartar el otro, y volver a cerrar la sesión. | La aplicación impide cerrar sesión y cambiar de escuela y ofrece enviar o descartar uno por uno.<br>Con la bandeja vacía se puede cerrar sesión. |
| PR-CU16-10 | RF-17, RN-17, ADR-011 | Valores límite | Dispositivo A con sesión iniciada con conexión. Dispositivo B donde nunca se inició sesión. | 1. En B, sin conexión, intentar cargar un pago.<br>2. En A, con la sesión iniciada hace 7 h 59 min, cargar un pago sin conexión.<br>3. En A, repetir con la sesión iniciada hace 8 h 01 min. | En B no se puede cargar el pago.<br>En A, a las 7 h 59 min se puede cargar.<br>A las 8 h 01 min no se puede. |

## CU-10 Apertura del mes

Cuota de referencia de $20.000, vencimiento el 10 y descuento por hermanos del 10 %.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU10-01 | RF-11, RN-03, RN-31, S-10 | Escenario | Club Demo A con 3 alumnos activos y 1 dado de baja. Marzo sin abrir. | Abrir el mes de marzo con el monto vigente y el vencimiento sugerido. | Se generan 3 cuotas de $20.000, ninguna para el alumno dado de baja.<br>El aviso del dashboard sobre mes sin abrir desaparece. |
| PR-CU10-02 | RF-11, RN-06 | Escenario | Ana y Bruno son hermanos en el mismo grupo familiar, activos. Carla es hija única. | 1. Abrir el mes.<br>2. Dar de baja a Bruno y abrir el mes siguiente. | Las cuotas de Ana y Bruno son de $18.000 cada una (10 % de descuento). La de Carla es de $20.000.<br>La cuota de Ana ya generada no cambia, pero la del mes siguiente es de $20.000. |
| PR-CU10-03 | RF-11, RN-15 | Escenario | Ana tiene $5.000 de saldo a favor y Bruno $25.000. | Abrir el mes. | A Ana se le imputan $5.000 y su cuota queda con $15.000 pendientes.<br>A Bruno se le imputan $20.000 (la cuota completa) y le quedan $5.000 de saldo a favor. |
| PR-CU10-04 | RF-11, RN-02, RN-15 | Escenario | Ana pagó por adelantado $20.000 para abril. Antes de abrir abril, el monto sube a $22.000. | Abrir abril. | Se imputan los $20.000 y la diferencia de $2.000 queda pendiente en abril.<br>Las cuotas ya generadas no cambian. |
| PR-CU10-05 | RF-11, CU-10, R-29 | Escenario | El administrador 1 y el 2 abren marzo casi al mismo tiempo. | Confirmar la apertura desde las dos sesiones. | Una apertura se acepta. La otra se rechaza (409) y avisa que el mes ya está abierto.<br>Ningún alumno tiene dos cuotas de marzo. |
| PR-CU10-06 | RF-11, RN-61, S-11 | Escenario | Marzo abierto sin pagos. Ana con $5.000 de saldo a favor imputado. | 1. Anular la apertura indicando un motivo.<br>2. Abrir marzo de nuevo. | El mes y las cuotas quedan anulados, no borrados, con motivo, usuario y fecha.<br>El saldo a favor de Ana vuelve a estar disponible.<br>Al reabrir se generan las cuotas y se imputa de nuevo. |
| PR-CU10-07 | RF-11, RN-61, S-11 | Escenario | Marzo abierto y una cuota con un pago registrado después de la apertura. | Intentar anular la apertura. | El sistema rechaza la anulación (422, RN-61) y sugiere corregir con ajustes.<br>Las cuotas siguen vigentes. |
| PR-CU10-08 | RF-11, RN-04, RN-49 | Escenario | Enero no se cobra. El dashboard avisa que el mes no está abierto. | Marcar enero como sin cobro. | El mes queda sin cobro y no se genera ninguna cuota.<br>El aviso del dashboard desaparece. |
| PR-CU10-09 | RF-11, RN-30 | Escenario | Marzo abierto. Diego se da de alta el 15/03. | 1. Ver los alumnos sin cuota de marzo.<br>2. Agregarle la cuota con $10.000.<br>3. Intentar agregársela otra vez. | El aviso muestra a Diego y propone $20.000.<br>La cuota queda en $10.000 y el aviso desaparece.<br>La segunda se rechaza (409). |
| PR-CU10-10 | RF-11, RN-61 | Escenario | Marzo abierto sin pagos. Hoy es 02/04. | Anular la apertura de marzo. | Las cuotas quedan anuladas.<br>El sistema avisó antes de confirmar que marzo no se puede volver a abrir. |

## CU-12 Ajustar, condonar o anular una deuda

Cuota de marzo de $20.000, vencida el 10/03, con un recargo de $2.000.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU12-01 | RF-11, RN-33 | Escenario | Sin pagos. | Ajustar la cuota a $15.000 con un motivo. | La deuda es $17.000: el recargo no cambia.<br>El historial muestra el importe anterior, el nuevo, el motivo, quién y cuándo. |
| PR-CU12-02 | RF-11, RN-33 | Partición de equivalencia | Sin pagos. | Intentar ajustar a: -1; $20.000 (el mismo); $15.000 sin motivo. | Los tres se rechazan y la cuota no cambia. |
| PR-CU12-03 | RF-11, RN-33, RN-14, RN-15 | Escenario | Ana pagó $20.000 de marzo y debe $4.000 de abril. | Ajustar marzo a $15.000. | De los $5.000 que sobran, $4.000 pagan abril y $1.000 quedan a favor. |
| PR-CU12-04 | RF-11, RN-33 | Escenario | Sin pagos. | Anular la cuota con un motivo. | La cuota y su recargo quedan anulados, no borrados, y Ana deja de deberlos. |
| PR-CU12-05 | RF-11, RN-10 | Escenario | Sin pagos. | 1. Intentar condonar el recargo sin motivo.<br>2. Condonarlo con un motivo. | Sin motivo se rechaza.<br>Después, la deuda es $20.000 y queda registrado quién lo condonó y cuándo. |
| PR-CU12-06 | RF-11, RN-33 | Escenario | Dos administradores ven la cuota en $20.000. | El primero la ajusta a $15.000 y el segundo a $18.000. | El segundo se rechaza (409) y ve el importe nuevo antes de decidir. |

## CU-13 Crear un evento y anotar alumnos

Viaje de $40.000. Ana y Bruno están activos; Carla está dada de baja.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU13-01 | RF-19, RN-55, R-34 | Valores límite | Sin eventos. | Crear un evento con precio: -$1; $0; $40.000. Repetir sin descripción y sin nombre. | El de -$1 y el que no tiene nombre se rechazan (400).<br>Con $0 y con $40.000 se crean, con o sin descripción. |
| PR-CU13-02 | RF-19, RN-56 | Escenario | Ana está anotada a $40.000. | Cambiar el precio a $50.000 y anotar a Bruno. | Ana sigue debiendo $40.000 y Bruno debe $50.000. |
| PR-CU13-03 | RF-19, RN-56, R-36 | Escenario | Bruno no está anotado. | Enviar dos veces a la vez la inscripción de Bruno. | Queda una sola inscripción y una sola deuda; el otro envío responde 409. |
| PR-CU13-04 | RF-19, RN-33, RN-60 | Transición de estados | Bruno está anotado y no pagó. | 1. Intentar anular sin motivo.<br>2. Anular con motivo.<br>3. Anotarlo otra vez. | Sin motivo se rechaza.<br>Anulada, deja de sumar deuda y queda en el historial.<br>Se lo puede anotar de nuevo. |
| PR-CU13-05 | RF-19, RN-33, S-20 | Escenario | Ana pagó una seña de su inscripción. | Intentar anularla. | Se rechaza (422, RN-33) y el mensaje pide anular primero el pago. No cambia nada. |
| PR-CU13-06 | RF-19, RN-56, S-19 | Partición de equivalencia | Carla está dada de baja. | 1. Intentar anotarla.<br>2. Anular una inscripción anterior suya sin pagos. | No se la puede anotar (422, RN-56).<br>La anulación se acepta. |
| PR-CU13-07 | RF-19, RN-55 | Escenario | Dos administradores ven el evento a $40.000. | El primero lo cambia a $45.000 y el segundo a $50.000. | El segundo se rechaza (409) y ve el precio nuevo antes de decidir. |

## CU-14 Registrar un pedido de indumentaria

Fecha de hoy: 05/04/2027.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU14-01 | RF-20, RN-58, RN-60 | Escenario | Ana activa. | Registrar un pedido de $18.000 con descripción. | Ana debe $18.000 en indumentaria, aparte de sus cuotas. |
| PR-CU14-02 | RF-20, RN-58, R-37 | Valores límite | Ana activa. | Intentar con importe $0; con descripción de 201 caracteres; con fecha 06/04. Repetir con $0,01, 200 caracteres y fecha 05/04. | Los tres primeros se rechazan.<br>Los segundos se aceptan. |
| PR-CU14-03 | RF-20, RN-58, R-50 | Escenario | Ana activa. | 1. Enviar dos veces a la vez el mismo formulario.<br>2. Reenviar la misma clave con otro importe. | Queda un solo pedido y los dos envíos devuelven el mismo.<br>La clave con otros datos se rechaza (409). |
| PR-CU14-04 | RF-20, RN-33, RN-60 | Transición de estados | Pedido de Ana sin pagos. | Anularlo con un motivo. | Queda en el historial, anulado, y no suma deuda. |
| PR-CU14-05 | RF-20, RN-33, S-20 | Escenario | Pedido de Ana con una seña. | Intentar anularlo. | Se rechaza (422, RN-33) y el mensaje pide anular primero el pago. |
| PR-CU14-06 | RF-20, RN-58, S-19 | Partición de equivalencia | Carla está dada de baja. | Intentar registrarle un pedido. | Se rechaza (422, RN-58). |

## CU-24 Recargos por mora

Los recargos se aplican por un proceso diario con la hora de Argentina (RNF-24). Datos comunes: cuota de marzo de $20.000 con vencimiento el 10/03/2027, escalón 1 de 10 % al vencer y escalón 2 de 15 % desde el día 20, cada uno sobre el saldo impago de la cuota al aplicarse, sin contar otros recargos. La hora se fija en las pruebas (reloj simulado).

### Tabla de decisión de los recargos

Condiciones y acciones de la aplicación diaria de recargos (RN-08 a RN-10) y de la corrección por pago anterior al vencimiento (RN-62). Cada columna es una regla y tiene su caso de prueba (se indica entre paréntesis en la columna Requisito / regla de la tabla de casos, por ejemplo D3).

| | D1 | D2 | D3 | D4 | D5 | D6 | D7 | D8 | D9 |
|---|---|---|---|---|---|---|---|---|---|
| C1 Cuota vencida con saldo impago | No | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí |
| C2 Escalón alcanzado | Cualquiera | Ninguno | 1 | 1 | 2 | 2 | 1 | 1 | 1 |
| C3 Recargo del escalón condonado | No | No | No | Sí | No | Sí (el 2) | No | No | No |
| C4 Pago con fecha de pago anterior al vencimiento o igual a él, cargado después de aplicado el recargo | No | No | No | No | No | No | Sí, cubre todo | Sí, cubre una parte | No (fecha posterior) |
| **Acciones** | | | | | | | | | |
| A1 No se aplica recargo | X | X | | X | | | | | |
| A2 Aplicar escalón 1 sobre el saldo impago, una sola vez | | | X | | X | X | | | |
| A3 Aplicar escalón 2 sobre el saldo impago, una sola vez | | | | | X | | | | |
| A4 Anular el recargo con el motivo "pagó antes del vencimiento" | | | | | | | X | X | |
| A5 Recalcular el recargo sobre lo impago al vencimiento | | | | | | | | X | |
| A6 Mantener el recargo ya aplicado | | | | | | | | | X |

En D4 el escalón condonado no se aplica ni se vuelve a aplicar (R-32). En D6 el escalón 1 se aplica y el 2 no. Los valores límite de fecha y hora se prueban aparte, al final de esta sección.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU24-01 | RF-11, RN-08 (D1) | Tabla de decisión | Ana pagó $20.000 el 09/03. Bruno tiene una cuota con saldo, pero la fecha es 10/03. | Correr el proceso diario el 10/03 a las 12:00. | No se crea ningún recargo: la de Ana no tiene saldo y la de Bruno todavía no venció. |
| PR-CU24-02 | RF-11, RN-09 (D2) | Tabla de decisión | Escalón 1 configurado con día fijo 15. Cuota vencida el 10/03 con saldo. | 1. Correr el proceso el 12/03.<br>2. Correr el proceso el 15/03. | El 12/03 no se aplica recargo, porque el escalón todavía no se alcanzó.<br>El 15/03 se aplica el escalón 1. |
| PR-CU24-03 | RF-11, RN-08 (D3) | Tabla de decisión | Cuota de $20.000 sin pagos. Escalón 1 de 10 % al vencer. | Correr el proceso el 11/03. | Se crea un recargo vigente de $2.000, escalón 1.<br>La deuda total es $22.000 y queda auditado. |
| PR-CU24-04 | RF-11, RN-08, RN-06 (D3) | Tabla de decisión | Ana tiene cuota de $20.000 con 10 % de descuento ($18.000) y no pagó. Bruno tiene cuota de $20.000 y pagó $8.000 el 05/03. | Correr el proceso el 11/03. | El recargo de Ana es $1.800 (10 % de $18.000, ya con descuento).<br>El recargo de Bruno es $1.200 (10 % de $12.000 impagos). |
| PR-CU24-05 | RF-11, RN-09 (D3) | Tabla de decisión | Cuota con el recargo del escalón 1 ya aplicado el 11/03. | Correr el proceso de nuevo el 11/03 y el 12/03. | No se crea un segundo recargo del escalón 1: se cobra una sola vez. |
| PR-CU24-06 | RF-11, RN-10 (D4) | Tabla de decisión | El administrador condona el recargo del escalón 1 de Ana con un motivo. | 1. Correr el proceso el 11/03 y el 12/03.<br>2. Intentar condonar otro recargo sin motivo. | No se aplica ni se vuelve a aplicar el recargo condonado (R-32).<br>Queda registrado quién y cuándo.<br>Sin motivo, la condonación se rechaza. |
| PR-CU24-07 | RF-11, RN-09 (D5) | Tabla de decisión | Cuota sin pagos. Escalones 1 y 2 configurados. | Correr el proceso el 11/03 y el 20/03. | El 11/03 se aplica el escalón 1 de $2.000.<br>El 20/03 se aplica el escalón 2 de $3.000 (15 % de $20.000).<br>Cada escalón queda una sola vez. La deuda es $25.000. |
| PR-CU24-08 | RF-11, RN-09, RN-10 (D6) | Tabla de decisión | Cuota sin pagos con escalón 2 condonado por el administrador. | Correr el proceso el 20/03. | El escalón 1 sigue vigente y el escalón 2 no se aplica. |
| PR-CU24-09 | RF-12, RN-62 (D7) | Tabla de decisión | Cuota de $20.000 con recargo de $2.000 aplicado el 11/03. | El 15/03 registrar un pago de $20.000 con fecha de pago 08/03. | El recargo se anula automáticamente con el motivo pagó antes del vencimiento.<br>La cuota queda en $0 y todo queda en el historial. |
| PR-CU24-10 | RF-12, RN-62 (D8) | Tabla de decisión | Cuota de $20.000 con recargo de $2.000 aplicado el 11/03. | El 15/03 registrar un pago de $12.000 con fecha de pago 08/03. | El recargo se anula y se vuelve a calcular sobre lo impago al vencimiento: $8.000, por lo que el nuevo recargo es $800.<br>La deuda pendiente es $8.800. |
| PR-CU24-11 | RF-12, RN-62 (D9) | Tabla de decisión | Cuota de $20.000 con recargo de $2.000 aplicado el 11/03. | El 15/03 registrar un pago de $22.000 con fecha de pago 12/03. | El recargo se mantiene, porque la fecha de pago es posterior al vencimiento.<br>El pago cancela el recargo y la cuota. |
| PR-CU24-12 | RF-11, RN-62, RN-05 | Valores límite | Cuota de $20.000 con recargo aplicado el 11/03. | El 15/03 registrar un pago de $20.000 con fecha de pago 10/03 (el mismo día del vencimiento). | El pago cuenta como hecho a tiempo (RN-62): el recargo se anula con el motivo pagó antes del vencimiento y la cuota queda en $0. |
| PR-CU24-15 | RF-12, RN-62 | Escenario | Cuota de $20.000 sin pagos, escalón 1 de 10 % aplicado el 11/03 ($2.000) y escalón 2 de 15 % aplicado el 20/03 ($3.000). | El 22/03 registrar un pago de $12.000 con fecha de pago 09/03. | Se anulan los dos recargos y se recalculan sobre lo impago al vencimiento ($8.000): escalón 1 de $800 y escalón 2 de $1.200. La deuda pendiente es $10.000. |
| PR-CU24-13 | RF-11, RN-08, RNF-24 | Valores límite | Vencimiento el 10/03/2027. Cuota sin pagos. | 1. Correr el proceso el 09/03 a las 12:00 (día anterior).<br>2. Correr el proceso el 10/03 a las 00:00:00 y a las 23:59:59, hora de Argentina (el segundo instante es 02:59:59 UTC del 11/03). | En los tres momentos no se aplica recargo: el día del vencimiento todavía no hay mora. |
| PR-CU24-14 | RF-11, RN-08, RN-09, RNF-24 | Valores límite | Vencimiento el 10/03/2027. Escalón 1 al vencer y escalón 2 desde el día 20. | 1. Correr el proceso el 11/03 a las 00:00:00 hora de Argentina (03:00:00 UTC).<br>2. Correr el proceso el 19/03 a las 23:59:59.<br>3. Correr el proceso el 20/03 a las 00:00:00. | El 11/03 a las 00:00:00 se aplica el escalón 1.<br>El 19/03 a las 23:59:59 solo existe el escalón 1.<br>El 20/03 a las 00:00:00 se aplica el escalón 2. |

## CU-05 Preinscripción

Importación de respuestas, aprobación, duplicados, reactivación y rechazo.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU05-01 | RF-05, RF-06, RN-25 | Escenario | Planilla con 2 respuestas nuevas del formulario. | 1. Importar las respuestas nuevas.<br>2. Volver a importar sin respuestas nuevas. | Se crean 2 preinscripciones pendientes y ningún alumno.<br>La segunda importación no repite ninguna respuesta.<br>Una respuesta con datos que faltan o no son válidos se informa con su fila, y las demás entran. |
| PR-CU05-02 | RF-07, RF-08, RN-27, HU-09 | Escenario | Una preinscripción pendiente sin duplicados. | Aprobar la preinscripción. | Se crea el alumno activo con su primera permanencia y se crean los tutores.<br>La preinscripción queda aprobada, sin datos personales, con quién la aprobó, cuándo y el alumno creado. |
| PR-CU05-03 | RF-08, RF-10, RF-18, RN-29, RN-44 | Escenario | Tutora existente en Club Demo B con el mismo DNI que la de la preinscripción en Club Demo A. Sin WhatsApp. | 1. Abrir la preinscripción en Club Demo A.<br>2. Aprobarla. | El administrador ve solo nombre y apellido de la tutora, sin contacto ni datos de la otra escuela.<br>La tutora se vincula y no se crea otra.<br>Como no tiene WhatsApp, el sistema le envía el acceso por mail. |
| PR-CU05-04 | RF-07, RN-29, RN-34, RN-32 | Escenario | Un alumno dado de baja con deuda y una segunda preinscripción pendiente con el mismo DNI de alumno. | 1. Abrir una preinscripción con el DNI del alumno dado de baja.<br>2. Aprobarla reactivándolo. | El sistema advierte que el alumno existe y que hay otra preinscripción pendiente.<br>Muestra la deuda anterior.<br>Al aprobar se reactiva el mismo alumno y no se crea otro. |
| PR-CU05-05 | RF-07, RN-27, CU-25 | Valores límite | Preinscripciones rechazadas hace 29 días y hace 31 días. | 1. Rechazar una preinscripción pendiente.<br>2. Correr el proceso diario. | La rechazada queda registrada con quién y cuándo, sin crear alumno.<br>El proceso borra los datos de la de 31 días y conserva los de la de 29. |
| PR-CU05-06 | RF-07, RN-27, HU-09 | Escenario | Dos administradores abren la misma preinscripción pendiente. | 1. El primero la aprueba.<br>2. El segundo intenta aprobarla. | El segundo es rechazado (409) y ve el estado actual. |

## DNI: partición de equivalencia

El DNI de alumnos y de tutores debe tener 7 u 8 dígitos (R-11, R-18). Cada caso se repite para el alumno (alta directa) y para el tutor.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-DNI-01 | RF-09, RN-26, R-18, R-11 | Partición de equivalencia | Alta directa de alumno con DNI de 7 dígitos: 1234567 (dato ficticio). | Completar el alta con ese DNI de alumno y de tutor. | Se acepta. |
| PR-DNI-02 | RF-09, RN-26, R-18, R-11 | Partición de equivalencia | DNI de 8 dígitos: 12345678 (ficticio). | Completar el alta con ese DNI de alumno y de tutor. | Se acepta. |
| PR-DNI-03 | RF-09, RN-26, R-18, R-11 | Valores límite | DNI de 6 dígitos: 123456. | Intentar el alta con ese DNI. | Se rechaza con error 400 que indica el formato del DNI. No se guarda nada. |
| PR-DNI-04 | RF-09, RN-26, R-18, R-11 | Valores límite | DNI de 9 dígitos: 123456789. | Intentar el alta con ese DNI. | Se rechaza con error 400. No se guarda nada. |
| PR-DNI-06 | RF-09, RN-29 | Partición de equivalencia | DNI escrito con puntos y con espacios: 12.345.678 y 12 345 678 (ficticio). | Completar el alta con cada forma. | Se acepta y se guarda 12345678. La segunda vez se detecta como el mismo DNI. |
| PR-DNI-05 | RF-09, RN-26, R-18, R-11 | Partición de equivalencia | DNI con letras: 12A45678 y 1234567X. | Intentar el alta con cada DNI. | Ambos se rechazan con error 400. No se guarda nada. |

## Archivos: valores límite y tipos

Aplica al logo de la escuela y al apto médico (RNF-31, ADR-013). Los límites son 2 MB (2.097.152 bytes) para el logo y 4 MB (4.194.304 bytes) para el apto médico (RNF-31).

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-ARC-01 | RNF-31, RN-26, ADR-013 | Valores límite | Un PDF de 4.194.304 bytes y un PNG de 2.097.152 bytes. | 1. Subir el PDF como apto médico.<br>2. Subir el PNG como logo. | Ambos se aceptan y quedan guardados. |
| PR-ARC-02 | RNF-31, ADR-013 | Valores límite | Un PDF de 4.194.305 bytes y un PNG de 2.097.153 bytes (1 byte más que su límite). | Intentar subir cada uno. | Ambos se rechazan con un mensaje claro sobre el tamaño. No se guarda nada y el archivo anterior no se reemplaza. |
| PR-ARC-03 | RNF-31, RN-26 | Partición de equivalencia | Archivos de 100 KB en formato PDF, JPG y PNG. | Subir cada uno como apto médico. | Los tres se aceptan. |
| PR-ARC-04 | RNF-31, ADR-013 | Partición de equivalencia | Archivos de 100 KB en formato GIF, DOCX y TXT. | Intentar subir cada uno. | Los tres se rechazan por tipo no permitido. |
| PR-ARC-05 | RNF-31, ADR-013 | Partición de equivalencia | Un archivo ejecutable renombrado como apto.pdf. | Intentar subirlo como apto médico. | Se rechaza: el tipo se verifica por el contenido y no por la extensión. |

## CU-02 Portal de familias

El tutor ingresa con su DNI al portal de cada escuela (RN-45) y solo consulta.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU02-01 | RF-14, RN-48, RN-60, HU-12 | Escenario | Un tutor con un hijo que debe una cuota de $20.000 y una seña de evento de $5.000, y una cuota anulada. | Abrir la deuda en el portal. | La deuda se ve separada en cuotas y eventos, con el total de $25.000.<br>La cuota anulada no suma. |
| PR-CU02-02 | RF-14, RN-45, HU-12 | Escenario | Una tutora con una hija en Club Demo A y un hijo en Club Demo B, con el mismo DNI y contraseña. | 1. Ingresar al portal de Club Demo A.<br>2. Ingresar al portal de Club Demo B. | En A ve solo a su hija. En B ve solo a su hijo.<br>Los datos de las dos escuelas nunca aparecen juntos. |
| PR-CU02-03 | RF-14, RN-48, RNF-05, RNF-11 | Escenario | Un tutor autenticado y un alumno de la misma escuela que no está vinculado a él. | 1. Pedir la deuda del alumno ajeno.<br>2. Pedir el PDF de un recibo del alumno ajeno.<br>3. Pedir el recibo de uno de sus hijos. | Los dos primeros pedidos responden 404.<br>El recibo propio se descarga a nombre del alumno. |
| PR-CU02-04 | RF-14, RN-48, RNF-10 | Escenario | Un alumno con alergias y apto médico cargados. | 1. Abrir la ficha del alumno en el portal y revisar la respuesta.<br>2. Buscar en el portal cualquier opción para modificar un dato. | No aparecen datos de salud.<br>El portal no ofrece modificar nada. |

## CU-29 Ingreso y sesión

Inicio de sesión de administradores y tutores, bloqueo por intentos fallidos y duración de la sesión.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU29-01 | RF-02, RF-03, RN-40 | Escenario | Una administradora de una escuela y otro de dos escuelas. | 1. Ingresar con la primera.<br>2. Ingresar con el segundo y elegir Club Demo A.<br>3. Cambiar de escuela a Club Demo B. | La primera entra directo al dashboard de su escuela.<br>El segundo ve la lista de sus escuelas y entra a la elegida.<br>Al cambiar se crea una sesión nueva con la otra escuela. |
| PR-CU29-02 | RF-02, RN-46, RNF-09, RN-45 | Valores límite | Administrador con la contraseña conocida. | 1. Fallar la contraseña 4 veces y luego ingresar bien.<br>2. Fallar 5 veces seguidas.<br>3. Intentar un sexto ingreso con la contraseña correcta.<br>4. Con un tutor en el portal, fallar 5 veces la contraseña. | Con 4 fallos el ingreso correcto funciona y el contador vuelve a cero.<br>Con 5 fallos se bloquea el ingreso por 15 minutos y se avisa.<br>El sexto intento falla aunque la contraseña sea correcta.<br>Para el tutor el bloqueo también es de 15 minutos y el mensaje no revela si el DNI existe. |
| PR-CU29-03 | RF-02, RN-46 | Valores límite | Cuenta bloqueada a las 10:00:00. | 1. Ingresar a las 10:14:59.<br>2. Ingresar a las 10:15:00 con la contraseña correcta. | A las 10:14:59 sigue bloqueada.<br>A las 10:15:00 el ingreso funciona. |
| PR-CU29-04 | RF-02, RF-18, RN-47, ADR-011 | Valores límite | Una administradora con un enlace de restablecimiento recibido por mail. | 1. Usar el enlace a los 59 minutos.<br>2. Intentar usarlo otra vez.<br>3. Pedir otro enlace y usarlo a los 61 minutos. | A los 59 minutos fija la contraseña nueva y se cierran sus sesiones abiertas.<br>El segundo uso se rechaza: sirve una sola vez.<br>A los 61 minutos se rechaza por vencido. |
| PR-CU29-05 | RF-02, RF-14, RN-45, RN-47 | Escenario | Un tutor nuevo con la contraseña inicial igual a su DNI. | 1. Ingresar por primera vez.<br>2. Intentar entrar a otra pantalla antes de cambiarla.<br>3. Un administrador restablece su contraseña. | El sistema lo obliga a cambiar la contraseña.<br>No puede avanzar hasta cambiarla.<br>Tras el restablecimiento vuelve a ser el DNI, con cambio obligatorio, y se cierran sus sesiones. |
| PR-CU29-06 | RF-02, RNF-08, ADR-011 | Valores límite | Sesión de administrador iniciada. | 1. Dejar 29 minutos sin actividad y actuar.<br>2. Dejar 31 minutos sin actividad y actuar.<br>3. Mantener actividad hasta las 8 h 01 min.<br>4. Enviar un pedido que modifica datos sin token CSRF. | A los 29 minutos la sesión sigue.<br>A los 31 minutos vence.<br>A las 8 horas vence aunque haya actividad.<br>El pedido sin token CSRF se rechaza.<br>La cookie es HttpOnly, Secure y SameSite=Lax. |

## Aislamiento entre escuelas

Administradores de Club Demo A que piden datos de Club Demo B. La respuesta debe ser 404 (ADR-014), igual que si el dato no existiera.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-AIS-01 | RNF-05, ADR-014, RF-02 | Escenario | Un alumno de Club Demo B con un identificador conocido. | 1. Como administrador de A, pedir el alumno de B, su deuda, un pago y un recibo de B.<br>2. Pedir un identificador inexistente. | Todos los pedidos de B responden 404, con el mismo cuerpo que el inexistente.<br>La respuesta no revela que el dato existe. |
| PR-AIS-02 | RNF-05, ADR-006 | Escenario | Una cuota, un evento y una preinscripción de Club Demo B. | Como administrador de A intentar modificar, anular o aprobar cada uno, incluso enviando el identificador de escuela de B en el cuerpo. | Todos responden 404 y nada cambia.<br>La escuela se toma siempre de la sesión. |
| PR-AIS-03 | RNF-05, RN-52 | Escenario | Un alumno y un tutor con el mismo nombre en A y B. | Buscar alumnos y tutores por nombre en A. | Los listados solo incluyen filas de A. |
| PR-AIS-04 | RNF-06, R-47, R-48, ADR-006 | Escenario | Conexión a la base con el usuario de la aplicación (gestion_app). | 1. Consultar las tablas sin filtro de escuela, con la escuela activa A.<br>2. Intentar cambiar el escuela_id de una fila de A.<br>3. Intentar imputar un pago de A a una cuota de B. | La consulta devuelve solo filas de A.<br>El cambio de escuela se rechaza (R-47).<br>La imputación se rechaza por clave foránea compuesta (R-48). |
| PR-AIS-05 | RNF-05, RNF-11, RN-45 | Escenario | Un tutor de Club Demo A, con un hijo en B vinculado solo en el portal de B. | En el portal de A pedir el alumno y el recibo del hijo de B. | Ambos pedidos responden 404. |

## Datos de salud

Alergias, condiciones médicas y apto médico solo los ve el administrador de la escuela (RN-26, RNF-10).

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-SAL-01 | RF-15, RNF-10, RN-26, RN-54 | Escenario | Un alumno con alergias y apto médico cargados. | Revisar el listado de alumnos, la ficha del alumno y los reportes exportados a Excel y PDF. | Ninguno muestra datos de salud.<br>Solo el endpoint de salud, con el rol administrador de esa escuela, los devuelve. |
| PR-SAL-02 | RNF-10, RN-26, RF-14 | Escenario | El mismo alumno. | 1. Pedir datos desde el portal del tutor.<br>2. Pedir la salud de un alumno de otra escuela como administrador. | El portal no devuelve datos de salud.<br>La salud de otra escuela responde 404. |
| PR-SAL-03 | RNF-10, ADR-012, RF-17 | Escenario | Administrador con la copia local descargada. | Inspeccionar el contenido de la copia. | La copia no incluye alergias, condiciones ni apto médico. |
| PR-SAL-04 | RNF-10, RNF-31, ADR-013 | Valores límite | Un apto médico cargado. | 1. Pedir el enlace al archivo y abrirlo a los 4 minutos.<br>2. Abrirlo a los 6 minutos. | A los 4 minutos se descarga.<br>A los 6 minutos el enlace venció y se rechaza. |

## Modo soporte

El superadministrador consulta una escuela en modo soporte, de solo lectura (RN-43).

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-SOP-01 | RF-02, RF-16, RN-43, RNF-17 | Escenario | Un superadministrador y Club Demo A. | 1. Entrar en modo soporte a Club Demo A.<br>2. Consultar alumnos y pagos.<br>3. Salir del modo soporte y abrir los accesos en modo soporte. | Se ve un aviso fijo de modo soporte.<br>La consulta funciona.<br>El acceso queda registrado con fecha, usuario y escuela. |
| PR-SOP-02 | RF-02, RN-43 | Escenario | Sesión en modo soporte en Club Demo A. | Intentar registrar un pago, editar un alumno y anular una cuota. | El servidor rechaza cada pedido con 403 y no cambia nada. |
| PR-SOP-03 | RF-16, RN-43, RNF-10 | Escenario | Sesión en modo soporte con un alumno con datos de salud. | Abrir la ficha del alumno y pedir los datos de salud. | Los datos de salud no se muestran. |

## CU-30 Mensajes a los tutores

El administrador elige alumnos y el mensaje llega a sus tutores sin repetir (RN-65 a RN-67). El proveedor de correo se reemplaza por uno de prueba que guarda los mails sin enviarlos.

| ID | Requisito / regla | Técnica | Precondiciones y datos | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PR-CU30-01 | RF-21, RN-65, HU-17 | Escenario | Los hermanos Ana y Bruno con la misma tutora Laura, y Carla con madre y padre vinculados. Todos con mail. | 1. Elegir a Ana, Bruno y Carla.<br>2. Revisar la vista previa.<br>3. Enviar. | La vista previa muestra 3 tutores.<br>Laura recibe un solo mail, que nombra a Ana y a Bruno.<br>La madre y el padre de Carla reciben un mail cada uno. |
| PR-CU30-02 | RF-21, RN-65, HU-17 | Partición de equivalencia | La categoría 2015 con 12 alumnos activos y 1 dado de baja. | 1. Agregar la categoría 2015.<br>2. Quitar a un alumno de la lista.<br>3. Revisar la vista previa. | Se agregan los 12 activos y no el dado de baja.<br>Después de quitar uno quedan 11, y sus tutores no figuran salvo que tengan otro hijo elegido. |
| PR-CU30-03 | RF-21, RN-66, HU-17 | Partición de equivalencia | Un tutor con mail y otro sin mail. Un alumno sin tutores. | 1. Elegir a sus alumnos y al alumno sin tutores.<br>2. Enviar.<br>3. Abrir el detalle del mensaje. | La vista previa avisa del alumno sin tutores.<br>Solo el tutor con mail recibe mail.<br>En el detalle, el tutor sin mail aparece primero, marcado "sin mail", con su botón de WhatsApp. |
| PR-CU30-04 | RF-21, RN-66, RN-67, HU-17 | Escenario | Un mensaje enviado a 3 tutores. | 1. Tocar el botón de WhatsApp del primero.<br>2. Salir y volver a abrir el mensaje desde "Mensajes enviados". | Se abre `wa.me` con el teléfono y el texto del mensaje.<br>El primero queda "abierto" con la fecha y hora; los otros dos no. |
| PR-CU30-05 | RF-21, RN-66, HU-17 | Valores límite | Proveedor de prueba con un cupo diario de 100 mails, ya usado en 98. | 1. Enviar un mensaje a 5 tutores con mail.<br>2. Simular el paso al día siguiente. | Salen 2 mails y 3 quedan "pendiente".<br>Al día siguiente salen los 3 y quedan "enviado". Ningún tutor recibe el mail dos veces. |
| PR-CU30-06 | RF-21, RNF-05, RN-67, HU-17 | Escenario | Un administrador de Club Demo A y un alumno de Club Demo B. | 1. Pedir la vista previa con el alumno de B.<br>2. Pedir el detalle de un mensaje de B.<br>3. Intentar modificar o borrar un mensaje enviado. | Los dos primeros pedidos responden 404.<br>No hay forma de modificar ni borrar un mensaje enviado. |
