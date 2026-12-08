# Alcance de la versión 1.0

## Incluye

### Área pública
- Sitio institucional por escuela, generado a partir de una plantilla configurable (ver [sitio público](../06-sitio-publico/rojas-fc.md)).
- Acceso al formulario de preinscripción.

### Administración
Escuelas, usuarios, alumnos, tutores, categorías, preinscripciones, cuotas, recargos, eventos, indumentaria, pagos, recibos, deudas, observaciones, auditoría y reportes.

### Portal de familias
Acceso privado de consulta a los alumnos vinculados: situación de cuotas, deuda, historial de pagos y descarga de recibos.

### Partes opcionales por escuela
La administración es la base y siempre está. El sitio público y el portal de familias son opcionales: cada escuela decide si los usa (decidido el 07/12/2026).

- **Sitio público:** si la escuela no lo quiere, no se publica. La preinscripción sigue funcionando con el enlace al formulario.
- **Portal de familias:** se activa o desactiva en la configuración de la escuela. Desactivado, no se envían invitaciones, se ocultan sus opciones en la administración y los recibos no lo mencionan.
- **Secciones del sitio:** cada escuela elige qué secciones mostrar (ver [wireframes del sitio](../06-sitio-publico/wireframes.md#secciones-que-se-pueden-ocultar)).

### Personalización por escuela
- Nombre, logo, colores y datos de contacto.
- Disciplina o disciplinas que dicta.
- Configuración administrativa: monto de la cuota, vencimiento sugerido, descuento por hermanos, recargos y formas de pago.

La categoría de cada alumno es su año de nacimiento, calculado por el sistema.

Las categorías propias con horarios, el vocabulario propio y los campos adicionales del alumno quedan para una versión futura.

### Comunicaciones
- Botón "Compartir por WhatsApp" para recibos y datos de acceso; el envío lo hace el administrador.
- Correos transaccionales: verificación de mail y acceso al portal.
- Mensajes a los tutores: el administrador escribe un mensaje y elige los alumnos (por nombre, por categoría o todos los activos); el sistema lo envía por mail a sus tutores y arma un botón de WhatsApp por tutor ([RN-65 a RN-67](../03-reglas-de-negocio/mensajes.md)).

### Acceso
Aplicación web *responsive* y PWA, con funcionamiento offline controlado, incluido el registro de pagos pendientes de confirmar ([RN-17](../03-reglas-de-negocio/pagos.md)).

## No incluye en la v1.0

- Pagos en línea.
- Envío automático por WhatsApp Business (los recibos se comparten manualmente).
- Avisos automáticos por correo (deuda, vencimientos) y notificaciones push. Los mensajes que escribe el administrador sí están incluidos.
- Módulo de control de asistencia (sí planillas imprimibles).

Ver el [backlog de versiones futuras](backlog-futuro.md).
