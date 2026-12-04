# Matriz de trazabilidad

La matriz relaciona cada requisito con los casos de uso, las reglas de negocio, los paquetes de trabajo de la [EDT](../gestion/edt.md), las pantallas y los casos de prueba. Sirve para tres cosas: comprobar que ningún requisito queda sin construir ni sin probar, saber qué pruebas hay que repetir cuando cambia una regla, y mostrar en cada UAT qué parte de los requisitos se aceptó.

## Cómo se mantiene

- Los identificadores salen de los documentos de origen: [requisitos funcionales](../02-requisitos/requisitos-funcionales.md), [requisitos no funcionales](../02-requisitos/requisitos-no-funcionales.md), [casos de uso](../02-requisitos/casos-de-uso.md), [reglas de negocio](../03-reglas-de-negocio/index.md), [EDT](../gestion/edt.md) e [inventario de pantallas](../07-pantallas/inventario.md). Si un documento de origen cambia, se actualiza la fila afectada.
- Cada PR que agrega pruebas actualiza la columna de casos de prueba de los requisitos que cubre. Los casos nuevos de caja negra se agregan en [casos de prueba](casos-de-prueba.md); las pruebas automáticas que los implementan se nombran con el mismo identificador.
- Mientras un requisito no tiene casos definidos, la celda dice "Se definen al planificar el sprint". Al planificar la historia se escriben sus casos y se reemplaza esa frase.
- Un requisito no se da por terminado si su fila no tiene casos de prueba y estos no pasan en la integración continua, según la definición de terminado del [flujo de trabajo](../gestion/flujo-de-trabajo.md).
- La estrategia por nivel y los criterios de cada UAT están en el [plan de pruebas](plan-de-pruebas.md).

## Requisitos funcionales

Los rangos (por ejemplo, RN-11 a RN-18) incluyen todos los identificadores intermedios.

| Requisito funcional | Casos de uso | Reglas | Paquetes de trabajo (EDT) | Pantallas | Casos de prueba |
|---|---|---|---|---|---|
| RF-01 Escuelas | CU-21, CU-22 | RN-40 a RN-42 | 1.4.1.1 a 1.4.1.5, 1.5.1.1 | P-20, P-27, P-28, P-33, P-34 | Se definen al planificar el sprint |
| RF-02 Usuarios y roles | CU-01, CU-21, CU-23, CU-29 | RN-37 a RN-39, RN-43, RN-45 a RN-47 | 1.4.2.1 a 1.4.2.4, 1.5.9.1 | P-01, P-21, P-22, P-26, P-29, P-30 a P-32, P-35 | PR-AIS-01; PR-CU29-01 a PR-CU29-06; PR-SOP-01, PR-SOP-02 |
| RF-03 Permisos en varias escuelas | CU-21, CU-29 | RN-40 | 1.4.2.1, 1.4.2.3 | P-01, P-21 | PR-CU29-01 |
| RF-04 Categoría por año de nacimiento | CU-20 | RN-36, RN-51 | 1.4.3.1 | P-04, P-19 | Se definen al planificar el sprint |
| RF-05 Importar respuestas de preinscripción | CU-05 | RN-25 | 1.4.4.1 | P-03 | PR-CU05-01 |
| RF-06 Importación genera preinscripciones | CU-05 | RN-25, RN-27 | 1.4.4.1 | P-03 | PR-CU05-01 |
| RF-07 Revisar, detectar duplicados, aprobar o rechazar | CU-05, CU-25 | RN-27, RN-29, RN-34 | 1.4.4.1 a 1.4.4.3 | P-03 | PR-CU05-02; PR-CU05-04 a PR-CU05-06 |
| RF-08 Aprobar crea alumno y vincula tutores | CU-05, CU-07 | RN-27, RN-29, RN-44 | 1.4.4.2, 1.4.3.5 | P-03, P-07 | PR-CU05-02, PR-CU05-03 |
| RF-09 Gestión de alumnos | CU-06, CU-07, CU-08 | RN-28, RN-30 a RN-35, RN-63 | 1.4.3.1 a 1.4.3.5 | P-04 a P-07 | PR-DNI-01 a PR-DNI-05 |
| RF-10 Varios tutores y varios alumnos | CU-06, CU-07 | RN-06, RN-29 | 1.4.3.2, 1.4.3.5 | P-05, P-07 | PR-CU05-03 |
| RF-11 Cuotas, apertura del mes, deuda y recargos | CU-09 a CU-12, CU-24 | RN-01 a RN-10, RN-33, RN-61, RN-62 | 1.4.5.1 a 1.4.5.6 | P-08, P-09, P-10 | PR-CU10-01 a PR-CU10-08; PR-CU24-01 a PR-CU24-08; PR-CU24-12 a PR-CU24-14 |
| RF-12 Registrar pagos con reparto | CU-15, CU-16, CU-17, CU-28 | RN-11 a RN-18, RN-62, RN-63 | 1.4.6.1, 1.4.6.2, 1.4.6.4, 1.4.6.5, 1.4.10.2, 1.4.10.3 | P-06, P-14 a P-16, P-18 | PR-CU15-01 a PR-CU15-10; PR-CU15-12; PR-CU15-14; PR-CU16-02; PR-CU24-09 a PR-CU24-11; PR-FP-01 a PR-FP-03; PR-IMP-01, PR-IMP-02; PR-IMP-04 |
| RF-13 Recibos numerados en PDF | CU-04, CU-15, CU-17, CU-18 | RN-19 a RN-24 | 1.4.6.1, 1.4.6.3, 1.4.6.4, 1.5.9.3 | P-17, P-25 | PR-CU15-01; PR-CU15-05; PR-CU15-11; PR-CU15-13 |
| RF-14 Portal de familias | CU-01 a CU-04 | RN-44 a RN-48, RN-60 | 1.5.9.1 a 1.5.9.4 | P-23 a P-26, P-35 | PR-CU02-01 a PR-CU02-04; PR-CU29-05; PR-SAL-02 |
| RF-15 Reportes y listados exportables | CU-19, CU-20, CU-26, CU-27 | RN-49 a RN-54, RN-64 | 1.4.8.1 a 1.4.8.4 | P-02, P-12, P-13, P-19 | PR-SAL-01 |
| RF-16 Auditoría | CU-23 (y todos los que modifican datos) | RN-39, RN-43 | 1.4.11.1, 1.4.2.4 | P-29 | PR-SOP-01; PR-SOP-03 |
| RF-17 Uso sin conexión | CU-16 | RN-12, RN-17 | 1.2.7.1, 1.4.10.1 a 1.4.10.3, 1.5.9.4 | P-14, P-15, P-16 | PR-CU16-01 a PR-CU16-10; PR-SAL-03 |
| RF-18 Correos transaccionales | CU-05, CU-22, CU-29 | RN-38, RN-41, RN-44, RN-47 | 1.4.1.4, 1.4.2.2, 1.4.4.2 | P-03, P-31, P-32, P-34 | PR-CU05-03; PR-CU29-04 |
| RF-19 Eventos | CU-13, CU-26 | RN-55 a RN-57, RN-60, RN-64 | 1.4.7.1, 1.4.7.2, 1.4.8.4 | P-11, P-12 | PR-CU15-06; PR-IMP-03 |
| RF-20 Indumentaria | CU-14, CU-27 | RN-58 a RN-60, RN-64 | 1.4.7.3, 1.4.8.4 | P-13 | PR-IMP-03 |

Los requisitos del sitio público (RFP-01 a RFP-11) se construyen en el paquete 1.3.12 y se aceptan en la UAT de M1 (paquete 1.6.2.1). No tienen caso de uso ni pantalla del sistema de gestión.

| Requisito | Paquetes de trabajo (EDT) | Casos de prueba |
|---|---|---|
| RFP-01 a RFP-08 | 1.3.12.1, 1.3.12.2, 1.3.12.3 | Se definen al planificar el sprint |
| RFP-09, RFP-10 | 1.3.12.2 | Se definen al planificar el sprint |
| RFP-11 | 1.3.12.3 | Se definen al planificar el sprint |

## Requisitos no funcionales verificables

La columna "Cómo se verifica" copia la verificación del documento de requisitos no funcionales. Los niveles de prueba son unitaria, integración, base, E2E, carga y UAT. Cuando la verificación no encaja en uno de ellos (restauraciones, análisis de la imagen) se aclara entre paréntesis.

| RNF | Cómo se verifica | Nivel de prueba | Paquete de trabajo | Casos de prueba |
|---|---|---|---|---|
| RNF-01 | Prueba de carga sobre la API. | Carga | 1.1.2, 1.2.3.1 | Se definen al planificar el sprint |
| RNF-02 | Prueba de carga y revisión de la API. | Carga, integración | 1.1.2, 1.2.2.2 | Se definen al planificar el sprint |
| RNF-03 | Prueba de carga. | Carga | 1.1.2, 1.4.6.3 | Se definen al planificar el sprint |
| RNF-04 | Revisión de planes con datos de prueba masivos. | Base | 1.2.1.2 | Se definen al planificar el sprint |
| RNF-05 | Pruebas de integración que piden datos de otra escuela y esperan un rechazo. | Integración | 1.2.1.2, 1.4.2.1 | PR-AIS-01 a PR-AIS-03; PR-AIS-05; PR-CU02-03 |
| RNF-06 | Prueba con seguridad por filas activa. | Base | 1.2.1.2, 1.2.3.2 | PR-AIS-04 |
| RNF-07 | Revisión de código y de la base. | Unitaria, base | 1.4.2.1, 1.4.2.2 | Se definen al planificar el sprint |
| RNF-08 | Revisión de cabeceras en el navegador. | Integración, E2E | 1.4.2.1, 1.2.2.2, 1.2.5.2 | PR-CU29-06 |
| RNF-09 | Prueba de valores límite: 4, 5 y 6 intentos. | Integración | 1.4.2.1 | PR-CU29-02 |
| RNF-10 | Pruebas por rol. | Integración | 1.4.3.4, 1.4.10.1 | PR-CU02-04; PR-SAL-01 a PR-SAL-04; PR-SOP-03 |
| RNF-11 | Pruebas por rol. | Integración | 1.4.6.3, 1.5.9.3 | PR-AIS-05; PR-CU02-03 |
| RNF-12 | Análisis estático y revisión de código. | Unitaria (análisis estático en la integración continua) | 1.2.3.1 | Se definen al planificar el sprint |
| RNF-13 | Prueba que fuerza un error a mitad de la transacción. | Integración, base | 1.2.7.2, 1.4.6.1 | PR-CU15-12 |
| RNF-14 | Prueba de concurrencia. | Integración (concurrencia) | 1.2.7.2 | PR-CU15-11 |
| RNF-15 | Prueba de doble envío. | Integración | 1.2.7.1, 1.4.10.2 | PR-CU16-03 |
| RNF-16 | Revisión del modelo y pruebas de anulación. | Base, integración | 1.4.5.4, 1.4.6.4, 1.4.11.1 | Se definen al planificar el sprint |
| RNF-17 | Pruebas que verifican el registro de auditoría. | Integración | 1.4.11.1 | PR-SOP-01 |
| RNF-18 | Pruebas E2E en tres tamaños de pantalla. | E2E | 1.2.8.3 | Se definen al planificar el sprint |
| RNF-19 | Revisión automática (por ejemplo, axe) y manual. | E2E, UAT | 1.2.8.3 | Se definen al planificar el sprint |
| RNF-20 | Revisión de pantallas. | UAT | 1.2.8.2 | Se definen al planificar el sprint |
| RNF-21 | Pruebas E2E. | E2E | 1.2.2.1, 1.2.3.1 | Se definen al planificar el sprint |
| RNF-22 | Prueba con un administrador de la escuela piloto. | UAT | 1.6.2.2 | Se definen al planificar el sprint |
| RNF-23 | Registro de las restauraciones. | Operación (restauración de prueba mensual) | 1.2.6.1 | Se definen al planificar el sprint |
| RNF-24 | Pruebas cerca de la medianoche y con textos con acentos. | Unitaria, integración | 1.2.1.1, 1.4.5.6 | PR-CU15-13, PR-CU15-14; PR-CU24-13, PR-CU24-14 |
| RNF-25 | Prueba de envío en el entorno de producción. | Integración (en producción) | 1.2.5.2, 1.4.2.2 | Se definen al planificar el sprint |
| RNF-26 | Prueba en modo avión. | E2E | 1.4.10.1 | PR-CU16-01 |
| RNF-27 | Revisión de código en cada PR. | Unitaria (revisión de código) | 1.2.3.1 | Se definen al planificar el sprint |
| RNF-28 | Revisión del repositorio. | Base (revisión de migraciones) | 1.2.1.2 | Se definen al planificar el sprint |
| RNF-29 | Informe de cobertura en la integración continua. | Unitaria | 1.2.3.1 | Se definen al planificar el sprint |
| RNF-30 | Análisis estático de la imagen. | Integración continua (análisis de la imagen) | 1.2.3.1 | Se definen al planificar el sprint |
| RNF-31 | Pruebas de carga de archivos con valores límite. | Integración | 1.4.1.1, 1.4.3.4 | PR-ARC-01 a PR-ARC-05; PR-SAL-04 |
| RNF-32 | Lighthouse en modo móvil. | E2E | 1.3.12.1, 1.3.12.4 | Se definen al planificar el sprint |
| RNF-33 | Revisión del repositorio del sitio. | UAT (revisión del repositorio) | 1.3.12.1 | Se definen al planificar el sprint |

Los requisitos de dominio RD-01 a RD-05 se verifican a través de las reglas que los cumplen (RN-26, RN-27, RN-42, RN-48, RN-22) y de los casos de datos de salud y de preinscripción.

## Cobertura


| Elemento | Total | Con casos de prueba definidos | Sin casos todavía |
|---|---|---|---|
| Requisitos funcionales (RF-01 a RF-20) | 20 | 18 | 2 (RF-01, RF-04) |
| Requisitos no funcionales (RNF-01 a RNF-33) | 33 | 13 | 20 |

Los RNF sin casos de caja negra se prueban con pruebas de otro tipo (carga, análisis estático, revisión del repositorio, restauración) que se definen en el [plan de pruebas](plan-de-pruebas.md) o al planificar cada sprint.

## Dudas

- **5 MB.** Los casos de archivos toman 5 MB como 5.242.880 bytes. Falta confirmar si el límite es 5 MiB o 5.000.000 bytes, y se debería escribir la cifra exacta en ADR-013 y RNF-31.
- **Pago con fecha igual al vencimiento.** RN-62 anula el recargo si la fecha de pago es anterior al vencimiento, y RN-08 aplica el recargo si hay saldo impago al vencimiento. No dicen qué pasa con un pago con fecha igual al vencimiento cargado después de aplicado el recargo. El caso PR-CU24-12 queda con resultado a confirmar.
- **RN-62 con dos escalones.** No se aclara si un pago anterior al vencimiento anula los dos escalones ya aplicados o solo el primero.
- **Saldo a favor mayor que la cuota.** RN-15 dice que el saldo a favor se imputa a la cuota al generarla. Se supuso que lo que excede la cuota sigue como saldo a favor (PR-CU10-03). Conviene escribirlo en la regla.
- **Vencimiento en un día que el mes no tiene.** R-02 permite un día de vencimiento hasta 31, y RN-05 no define qué pasa en febrero, abril, junio, septiembre y noviembre.
- **Formato del DNI.** R-11 y R-18 exigen 7 u 8 dígitos. No se define si el formulario acepta puntos o espacios y los normaliza.
- **Pruebas de carga y accesibilidad en la EDT.** La EDT no tiene un paquete propio para la prueba de carga (RNF-01 a RNF-03) ni para las revisiones de accesibilidad (RNF-19). Se asignaron a 1.1.2 y a los paquetes de interfaz y de integración continua.
- **Borradores de RF.** El documento de requisitos funcionales indica que debe conciliarse con los borradores RF-01 a RF-17 de la minuta del 26/11/2026. Si cambia la numeración, se actualizan las dos tablas.
