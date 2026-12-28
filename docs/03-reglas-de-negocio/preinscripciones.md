# Preinscripciones y datos de inscripción

**RN-25 – Circuito de preinscripción.** El administrador envía el formulario de inscripción a la familia por WhatsApp o mail. El tutor lo completa y la respuesta ingresa al sistema como **preinscripción** cuando el administrador importa las respuestas nuevas de la planilla con un botón (cada respuesta se importa una sola vez), nunca como alumno activo ([ADR-002](../adr/0002-preinscripciones-con-aprobacion.md)).

**RN-26 – Datos requeridos.**

| Persona | Obligatorios | Opcionales |
|---|---|---|
| Alumno | Nombre y apellido, DNI, fecha de nacimiento, domicilio | Escuela a la que asiste, alergias o condiciones médicas, apto médico |
| Tutor | Nombre, apellido, DNI, teléfono/WhatsApp | Mail, contacto de emergencia |

Los datos de salud (alergias, condiciones médicas y apto médico) son sensibles: solo los ven los administradores de la escuela y no aparecen en listados ni exportaciones. El apto médico es opcional y se guarda como archivo (PDF o imagen), sin control de vencimiento. Los campos propios por escuela quedan para una versión futura ([ADR-004](../adr/0004-plataforma-multidisciplina.md)).

**RN-27 – Aprobación.** Una preinscripción está **pendiente**, **aprobada** o **rechazada**. Como los campos obligatorios se exigen en el formulario, no hay estado "incompleta". El administrador la revisa: si la aprueba, se crea el alumno y se crea o vincula el tutor; si la rechaza, no genera alumno.

Para no duplicar datos, al aprobarla se borran los datos personales de la preinscripción y quedan su estado, la fecha, quién la aprobó y el alumno que generó. Los datos de una preinscripción rechazada se borran a los 30 días.

**RN-28 – Carga directa.** El administrador también puede dar de alta un alumno cargando los datos él mismo en el momento, sin pasar por el formulario.

**RN-29 – Duplicados.** El DNI identifica al alumno dentro de su escuela y al tutor en toda la plataforma (RN-45). Se acepta escrito con puntos o espacios, y se guardan solo sus dígitos. Al revisar una preinscripción:

- si ya existe un tutor con ese DNI, se vincula en lugar de crear uno nuevo, y conserva los datos de contacto que ya tenía. Si es de otra escuela, el administrador ve solo su nombre y apellido para confirmar, sin sus datos de contacto ni nada de la otra escuela;
- si el alumno ya existe en la escuela, el sistema lo advierte y ofrece reactivarlo (RN-34): al aprobar, se reactiva ese alumno, sus datos se actualizan con los que la familia acaba de completar y la preinscripción queda aprobada. Conserva sus tutores, su deuda y su historial, y un dato de salud en blanco no borra el que estaba. Si el alumno está activo, no se puede aprobar;
- si hay otra preinscripción pendiente con el mismo DNI de alumno, el sistema lo advierte.
