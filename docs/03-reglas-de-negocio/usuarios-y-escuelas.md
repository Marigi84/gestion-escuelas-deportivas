# Usuarios y escuelas

## Usuarios de la escuela

**RN-37 – Administradores.** Del lado de la escuela solo usan el sistema los administradores. Los profesores no tienen acceso en la v1.0.

**RN-38 – Gestión de administradores.** Un administrador puede dar de alta y de baja a otros administradores de su misma escuela. Una escuela siempre debe tener al menos un administrador activo. El administrador nuevo recibe por mail una **invitación**: un enlace que vence en 48 horas y sirve una sola vez, con el que fija su contraseña. Nadie más la conoce. Si vence, se le puede reenviar.

**RN-39 – Permisos iguales y trazabilidad.** Todos los administradores de una escuela tienen los mismos permisos. Por eso cada operación relevante (pagos, anulaciones, ajustes, condonaciones, bajas) registra qué administrador la hizo y cuándo.

## Escuelas

**RN-40 – Independencia.** Cada escuela se gestiona de forma independiente, con sus propios administradores, configuración y datos ([ADR-001](../adr/0001-sistema-multiescuela.md)). Técnicamente, un mismo usuario puede tener permisos de administrador en más de una escuela; en la v1.0 la interfaz trabaja con una escuela a la vez.

**RN-41 – Alta de escuelas.** Una escuela nueva se registra sola en la plataforma y crea su primer administrador, que debe verificar su mail antes de operar. El superadministrador también puede crear una escuela. Precisado el 2026-12-26 (#56): el mail se verifica con el mismo enlace de 48 horas con el que la persona elige su contraseña. El registro público se puede abrir o cerrar para toda la plataforma.

**RN-42 – Baja de una escuela.** Cuando una escuela deja de usar el sistema, se desactiva y sus datos se conservan durante **6 meses como máximo**. En ese plazo puede reactivarse o pedir sus datos: el superadministrador genera un archivo con una planilla por tema (alumnos, tutores, cuotas y pagos). Vencido el plazo, los datos personales se **anonimizan** (nombres, DNI, teléfonos, mails y datos de salud), en línea con la Ley 25.326 de protección de datos personales. Se conservan los importes, cuotas y recibos sin datos personales, para que la información contable siga cerrando.

## Superadministrador

**RN-43 – Soporte.** El superadministrador gestiona escuelas y administradores. Para consultar los datos de una escuela (alumnos, pagos) entra en **modo soporte**, que es de **solo lectura**, y cada acceso queda registrado con fecha, usuario y escuela. Solo se puede entrar a escuelas activas.
