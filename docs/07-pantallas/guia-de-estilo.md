# Guía de estilo y accesibilidad

Esta guía fija el estilo de la aplicación de gestión y del portal: los colores, la letra, los componentes y los criterios de accesibilidad (#43). El sitio público tiene su propia [identidad visual](../06-sitio-publico/identidad-visual.md), con la misma letra y los mismos colores de estado.

La **guía navegable** muestra cada componente en sus estados, con los colores de dos escuelas o de cualquier otro color. Está en la dirección `/guia-de-estilo` de la aplicación y se construye con los mismos componentes que usan las pantallas, así que no queda desactualizada.

## Estilo elegido: menú oscuro

Decisión del 23/12/2026. Se evaluaron tres estilos: encabezado con el color de la escuela, menú oscuro y todo blanco con el menú arriba. Se eligió el **menú oscuro**, porque se ve igual de sobrio con el color de cualquier escuela.

![Estilo elegido: menú oscuro, en computadora y en celular, con los colores de dos escuelas](img/estilo-menu-oscuro.webp)

*Boceto con datos ficticios. El inicio se construye en #80.*

- Menú casi negro a la izquierda, con el escudo y el nombre de la escuela arriba. En el celular pasa a ser una barra oscura con una línea del color de la escuela.
- Fondo gris claro, con el contenido en paneles blancos sin sombra y con esquinas de 8 px.
- El color de la escuela va solo en el botón principal, la opción activa del menú, los enlaces y la opción elegida.
- Hay un solo botón principal por pantalla.

## Criterios generales

- **Celular primero.** El administrador cobra en la cancha y las familias entran desde el teléfono. Cada pantalla se diseña primero para 360 px de ancho, sin desplazamiento horizontal, y después se aprovecha el espacio en tablet y computadora (RNF-18).
- **Pocos pasos para lo frecuente.** Registrar el pago de un alumno y un concepto lleva 4 pasos o menos (RNF-22). Las acciones frecuentes tienen un botón principal visible, sin menús intermedios.
- **Lenguaje claro.** Se usan los términos del [glosario](../03-reglas-de-negocio/glosario.md), sin palabras técnicas. Los mensajes de error dicen qué pasó y qué hacer (RNF-20).
- **Lo irreversible se confirma.** Anular, dar de baja o descartar un pago pendiente muestra qué se va a afectar y pide confirmar. Las anulaciones piden un motivo.

## Colores de cada escuela

Para el sitio público, el estilo, los colores de la base y la tipografía están en [identidad visual del sitio](../06-sitio-publico/identidad-visual.md).

- La interfaz tiene una base neutra (fondos, textos, bordes y estados) que no cambia entre escuelas.
- Cada escuela aporta su color principal y su logo (configuración de la escuela). El color secundario se guarda, pero este estilo no lo usa.
- Ningún color se rechaza: la aplicación calcula el contraste y lo ajusta (`src/estilos/tema.ts`), como muestra la tabla.
- Una escuela que todavía no eligió su color, y las zonas sin escuela, usan el turquesa de SportGestor (`#22B8CF`).
- Los estados (error, aviso, éxito, sin conexión) usan siempre los colores de la base, para que signifiquen lo mismo en todas las escuelas.

| Uso | Cómo se obtiene | Contraste mínimo |
|---|---|---|
| Botón principal | El color de la escuela, con texto blanco o negro, el de más contraste. | 4,5 a 1 |
| Enlaces, bordes y opción elegida, sobre fondo claro | El color de la escuela, más oscuro si hace falta. | 4,5 a 1 |
| Detalle de la opción activa, sobre el menú oscuro | El color de la escuela, más claro si hace falta. | 3 a 1 |

### Base neutra

| Uso | Color |
|---|---|
| Texto y menú | `#14181F` |
| Opción activa del menú | `#2B323D` |
| Texto secundario | `#4A5260` |
| Fondo de la pantalla | `#ECEEF2` |
| Paneles y campos | `#FFFFFF` |
| Líneas divisorias | `#D5D9E0` |
| Bordes de los campos | `#6B7484` |
| Error | `#B42318`, sobre `#FDECEB` |
| Atención | `#B54708`, sobre `#FEF4E6` |
| Éxito | `#067647`, sobre `#E6F5EE` |
| Sin conexión | `#475467`, con texto blanco |

## Letra e íconos

- **Nunito** (peso 800) en los títulos y los importes destacados, y **Nunito Sans** (400 y 700) en el resto. Son las del sitio público y se sirven desde la aplicación, para que también se vean sin conexión.
- El texto normal es de 16 px. Los importes de una columna usan cifras del mismo ancho y van a la derecha.
- **Íconos de Tabler** (licencia MIT), de trazo. Siempre acompañan a un texto.
- El ícono de la aplicación usa el fondo oscuro y el turquesa de SportGestor.

## Componentes comunes

| Componente | Uso |
|---|---|
| Barra superior | Escuela activa, usuario, estado de la conexión y pagos pendientes de envío ([inventario](inventario.md#elementos-comunes)). |
| Menú | Lateral en computadora. En celular se abre con un botón y se cierra al elegir una opción o con Escape. Las opciones de un mismo tema van en un grupo que se despliega; Cobros empieza abierto. Sin conexión se apagan las opciones que necesitan internet. La barra inferior del portal se construye en M3. |
| Tabla o lista | En computadora, tabla con filtros y paginación. En celular, cada fila pasa a ser una tarjeta. |
| Formulario | Una columna en celular. Cada campo con su etiqueta visible, el error debajo del campo y el foco en el primer error. |
| Diálogo de confirmación | Título con la acción, qué se afecta, motivo si corresponde, y los botones "Cancelar" y la acción. Si el servidor rechaza la acción, queda abierto con el error y el motivo escrito. |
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

- La guía navegable se revisa con axe en tres tamaños de pantalla, con los colores de dos escuelas y con un color muy claro, y el diálogo se prueba solo con el teclado (`frontend/app/e2e/guia-de-estilo.spec.ts`).
- El ajuste de los colores tiene sus pruebas con colores difíciles (`src/estilos/tema.test.ts`).
- Revisión automática con axe en las pruebas de extremo a extremo de cada pantalla, y revisión manual con teclado y con lector de pantalla en las pantallas críticas.
- Pruebas en tres tamaños de pantalla (RNF-18) y en los navegadores de RNF-21.
- Prueba de RNF-22 con un administrador de la escuela piloto, durante la validación del hito (UAT).
