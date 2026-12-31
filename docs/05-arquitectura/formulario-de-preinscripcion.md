# Formulario de preinscripción

Cada escuela recibe las preinscripciones con su propio formulario de Google (RN-25, [ADR-002](../adr/0002-preinscripciones-con-aprobacion.md)). Las respuestas caen en una planilla, y la aplicación las lee de ahí cuando el administrador toca **Importar respuestas nuevas**.

## Preguntas

La aplicación reconoce cada dato por el **título de la pregunta**. No distingue mayúsculas, acentos ni aclaraciones entre paréntesis, y el orden no importa: "DNI del/la tutor/a (sin puntos)" vale lo mismo que "DNI del tutor".

| Sección | Título de la pregunta | Tipo en Google | Obligatoria |
|---|---|---|---|
| 1. Alumno | Nombre del alumno | Respuesta corta | Sí |
| | Apellido del alumno | Respuesta corta | Sí |
| | DNI del alumno | Respuesta corta, con validación | Sí |
| | Fecha de nacimiento del alumno | Fecha | Sí |
| | Domicilio del alumno | Respuesta corta | Sí |
| | Escuela a la que asiste | Respuesta corta | No |
| 2. Tutor | Nombre del tutor | Respuesta corta | Sí |
| | Apellido del tutor | Respuesta corta | Sí |
| | DNI del tutor | Respuesta corta, con validación | Sí |
| | Parentesco del tutor | Varias opciones: Madre, Padre, Abuela, Abuelo, Tutor legal, Otro | Sí |
| | WhatsApp del tutor | Respuesta corta | Sí |
| | Mail del tutor | Respuesta corta, con validación | No |
| | Teléfono de emergencia | Respuesta corta | No |
| | ¿Querés cargar otro tutor? | Varias opciones: "Sí" va a la sección 3 y "No", a la 4 | Sí |
| 3. Segundo tutor | Nombre del segundo tutor | Respuesta corta | Sí |
| | Apellido del segundo tutor | Respuesta corta | Sí |
| | DNI del segundo tutor | Respuesta corta, con validación | Sí |
| | Parentesco del segundo tutor | Las mismas opciones | Sí |
| | WhatsApp del segundo tutor | Respuesta corta | Sí |
| | Mail del segundo tutor | Respuesta corta, con validación | No |
| 4. Salud y consentimiento | Alergias | Párrafo | No |
| | Condiciones médicas | Párrafo | No |
| | Autorizo el uso de estos datos | Casillas, con una sola opción: "Sí, autorizo" | Sí |

- **Validación del DNI:** en los tres puntos de la pregunta, *Validación de respuestas* → Número → Entre → 1000000 y 99999999. Mensaje: "Escribí solo los números, sin puntos".
- **Validación del mail:** *Validación de respuestas* → Texto → Correo electrónico.
- **Más preguntas:** la escuela puede agregar las que quiera con otros títulos. No se importan.
- **Apto médico:** no se pide en el formulario, porque Google obliga a iniciar sesión para subir archivos. Se carga después, en la ficha del alumno.

La descripción de la sección 4 informa para qué se usan los datos (RD-01):

> Los datos de este formulario los usa la escuela para la inscripción, las cuotas y el contacto con la familia. Los de salud son opcionales y los ven solo los administradores de la escuela. Podés pedir en cualquier momento verlos, corregirlos o borrarlos.

## Configuración del formulario

En *Configuración* → *Respuestas*: no recopilar direcciones de correo, **no permitir editar la respuesta** (Google cambiaría su hora y entraría de nuevo) y no limitar a una respuesta, porque obliga a iniciar sesión y una familia puede inscribir a varios hermanos.

## Conectar la planilla

1. En la pestaña **Respuestas** del formulario, *Vincular a Hojas de cálculo* → crear una planilla nueva. Las respuestas tienen que estar en la primera hoja.
2. En esa planilla, no en el formulario, **Compartir** con la dirección que muestra la aplicación en *Preinscripciones → Planilla del formulario*, como **Lector** y sin notificar.
3. Pegar el enlace de la planilla en esa pantalla y tocar **Conectar planilla**. La aplicación comprueba que se pueda leer y que estén todas las preguntas obligatorias.

Una planilla es de una sola escuela: si ya la usa otra, se rechaza.

## Cómo se importan

- Cada respuesta se identifica por la planilla y su marca temporal, que tiene milésimas de segundo (`preinscripcion.origen_fila`). Por eso no entra dos veces aunque se ordene la planilla o se borren filas, ni después de borrar los datos de una rechazada (RN-27).
- Si a una respuesta le falta un dato o no es válido, no entra: la aplicación dice en qué fila está y qué corregir. Las demás entran igual. Al corregirla en la planilla, entra en la importación siguiente.
- Una corrección hecha en la planilla después de importar no cambia la preinscripción: se corrige en la aplicación.
- Los datos siguen en la planilla de Google, que es de la escuela. Borrar ahí las respuestas viejas es responsabilidad de la escuela (RD-04).
