# Guía de estilo y accesibilidad

Esta guía fija los criterios de la interfaz que no dependen del diseño visual. Los colores, la tipografía y los íconos definitivos se deciden antes de empezar el frontend, y se agregan acá.

## Criterios generales

- **Celular primero.** El administrador cobra en la cancha y las familias entran desde el teléfono. Cada pantalla se diseña primero para 360 px de ancho, sin desplazamiento horizontal, y después se aprovecha el espacio en tablet y computadora (RNF-18).
- **Pocos pasos para lo frecuente.** Registrar el pago de un alumno y un concepto lleva 4 pasos o menos (RNF-22). Las acciones frecuentes tienen un botón principal visible, sin menús intermedios.
- **Lenguaje claro.** Se usan los términos del [glosario](../03-reglas-de-negocio/glosario.md), sin palabras técnicas. Los mensajes de error dicen qué pasó y qué hacer (RNF-20).
- **Lo irreversible se confirma.** Anular, dar de baja o descartar un pago pendiente muestra qué se va a afectar y pide confirmar. Las anulaciones piden un motivo.

## Colores de cada escuela

Para el sitio público, el estilo, los colores de la base y la tipografía están en [identidad visual del sitio](../06-sitio-publico/identidad-visual.md).

- La interfaz tiene una base neutra (fondos, textos, bordes y estados) que no cambia entre escuelas.
- Cada escuela aporta su color primario y secundario y su logo (configuración de la escuela). Se usan en la barra superior, el botón principal y los elementos destacados.
- Si un color de la escuela no tiene contraste suficiente con el texto, la aplicación usa texto blanco o negro, el que cumpla el contraste, en lugar de rechazar el color.
- Los estados (error, aviso, éxito, sin conexión) usan siempre los colores de la base, para que signifiquen lo mismo en todas las escuelas.

## Componentes comunes

| Componente | Uso |
|---|---|
| Barra superior | Escuela activa, usuario, estado de la conexión y pagos pendientes de envío ([inventario](inventario.md#elementos-comunes)). |
| Menú | Lateral en computadora; en celular, un menú desplegable para el administrador y una barra inferior para el portal. |
| Tabla o lista | En computadora, tabla con filtros y paginación. En celular, cada fila pasa a ser una tarjeta. |
| Formulario | Una columna en celular. Cada campo con su etiqueta visible, el error debajo del campo y el foco en el primer error. |
| Diálogo de confirmación | Título con la acción, qué se afecta, motivo si corresponde, y los botones "Cancelar" y la acción. |
| Aviso | Mensajes de éxito, error y sin conexión, cerca de la acción que los generó. |
| Estados de carga, vacío y error | Según el [patrón de los wireframes](wireframes.md#estados-de-carga-vacio-y-error). |
| Indicador de sin conexión | Siempre visible mientras no hay conexión, con la fecha de la última actualización de la copia (RNF-26). |
| Franja de modo soporte | Fija y visible en toda la sesión de soporte, con el botón para salir. |

## Accesibilidad

El objetivo es WCAG 2.1 nivel AA en lo básico (RNF-19):

- **Contraste** de al menos 4,5 a 1 en el texto normal y 3 a 1 en el texto grande y en los bordes de los controles.
- **Botones y enlaces** de al menos 44 por 44 px en el celular, con espacio entre ellos.
- **Teclado:** todo se puede usar con el teclado, en un orden lógico y con el foco siempre visible. Los diálogos retienen el foco y se cierran con Escape.
- **Etiquetas:** cada campo tiene una etiqueta asociada. Los íconos solos llevan un texto alternativo.
- **El color no es el único indicador:** los estados también se distinguen con texto o con un ícono. Por ejemplo, "Rechazado", no solo un borde rojo.
- **Texto ampliable** hasta el 200 % sin que se corte ni se superponga.
- **Formatos de Argentina:** importes como `$25.000,50`, fechas como `10/03/2027` y la hora de Argentina (RNF-24).

## Cómo se verifica

- Revisión automática con axe en las pruebas de extremo a extremo, y revisión manual con teclado y con lector de pantalla en las pantallas críticas.
- Pruebas en tres tamaños de pantalla (RNF-18) y en los navegadores de RNF-21.
- Prueba de RNF-22 con un administrador de la escuela piloto, durante la validación del hito (UAT).
