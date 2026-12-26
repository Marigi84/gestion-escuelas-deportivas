# ADR-011: Inicio de sesión con sesiones en el servidor y uso sin conexión acotado

- **Estado:** Aceptada
- **Fecha:** 2026-12-02

## Contexto

- **Quiénes entran.** El administrador entra con su mail verificado y contraseña ([RN-41](../03-reglas-de-negocio/usuarios-y-escuelas.md)). El tutor entra con DNI y contraseña en el portal de cada escuela, con una sola cuenta para toda la plataforma ([RN-45](../03-reglas-de-negocio/portal.md)). El superadministrador entra a una escuela solo en modo soporte ([RN-43](../03-reglas-de-negocio/usuarios-y-escuelas.md)).
- **Requisitos de seguridad.**
    - Contraseñas con un hash para contraseñas (RNF-07).
    - Sesión en una cookie HttpOnly, Secure y SameSite, con vencimiento (RNF-08).
    - Bloqueo tras 5 intentos fallidos durante 15 minutos (RN-46, RNF-09).
- **La sesión fija la escuela activa.** La seguridad por filas necesita, en cada transacción, la escuela activa y el usuario ([modelo físico](../04-modelo-de-datos/modelo-fisico.md), sección 1). Esos datos salen de la sesión, validados en el servidor (RNF-05).
- **Uso sin conexión.** El administrador puede cargar pagos sin internet, que quedan pendientes de sincronizar ([RN-17](../03-reglas-de-negocio/pagos.md), [ADR-003](0003-pagos-confirmados-por-servidor.md)). Sin conexión no hay contra quién verificar una contraseña.
- **Datos sensibles.** Hay datos de menores y de salud (RD-03), así que tiene que ser posible cortar una sesión en el momento.

## Decisión

### Sesión en el servidor

- Al iniciar sesión, el servidor guarda la sesión en la base: usuario, rol y escuela activa. El navegador recibe una cookie que solo tiene un identificador al azar, sin datos.
- En cada pedido, el backend busca la sesión, valida que siga vigente y fija la escuela activa y el usuario de la transacción.
- Las sesiones se guardan en una tabla de PostgreSQL, creada con una migración como el resto del esquema (RNF-28). Al principio se iba a usar Spring Session; con el backend en NestJS la tabla es propia y las reglas no cambian (actualizado el 2026-12-16, [ADR-016](0016-backend-nestjs-en-vercel.md)).
- **Cookie:** HttpOnly, Secure y SameSite=Lax, solo por HTTPS.
- **Protección CSRF:** además de SameSite, un token CSRF en un encabezado de los pedidos que modifican datos (actualizado el 2026-12-16, [ADR-016](0016-backend-nestjs-en-vercel.md)). Cómo funciona (actualizado el 2026-12-22, #32):
    - La aplicación pide el token con `GET /csrf`. El servidor lo guarda en la cookie `__Host-csrf` (HttpOnly, Secure, SameSite=Lax) y lo devuelve en la respuesta, porque la aplicación está en otro subdominio y no puede leer esa cookie. Solo las direcciones permitidas por CORS pueden leer la respuesta.
    - Cada pedido que modifica datos lleva el token en `X-CSRF-Token`. Si no coincide con el de la cookie, se rechaza con 403 y el código `CSRF`.
    - Vale para todos los endpoints, sin tener que acordarse de activarlo en cada uno.
    - El token se renueva al iniciar y al cerrar la sesión, y al cambiar de escuela (#49).

### Vencimiento y cierre

- La sesión se cierra tras **30 minutos sin actividad** y dura como **máximo 8 horas**, aunque esté en uso.
- Al dar de baja a un usuario, restablecer o cambiar su contraseña, o anonimizar su escuela, se cierran todas sus sesiones. Precisado el 2026-12-24 (#50): al cambiarla la propia persona, sigue abierta la sesión donde la cambió.
- Cerrar sesión borra la sesión del servidor y la copia de datos del dispositivo. Con pagos pendientes de sincronizar no se puede cerrar sesión hasta enviarlos ([ADR-012](0012-sincronizacion-sin-conexion.md)).

### Escuela activa

- Un administrador de varias escuelas elige una al iniciar sesión. Para cambiar de escuela pide una sesión nueva, que el servidor valida contra `usuario_escuela`. Con pagos pendientes de sincronizar no puede cambiar de escuela, igual que no puede cerrar sesión ([ADR-012](0012-sincronizacion-sin-conexion.md)). Precisado el 2026-12-24 (#49): cuentan los de la escuela activa; si quedaron pagos de otra, puede pasar a esa para enviarlos. La sesión nueva conserva el vencimiento de 8 horas de la anterior.
- El tutor tiene como escuela activa la del portal por el que entró (RN-45).
- El modo soporte del superadministrador fija la escuela a la que entra y registra el acceso en `acceso_soporte` (RN-43). Precisado el 2026-12-26 (#52): entrar y salir crean una sesión nueva que conserva el vencimiento de 8 horas; solo admite pedidos `GET`; no guarda copia sin conexión; y la hora de salida queda anotada también si la sesión se cierra o vence.

### Contraseñas e intentos

- **BCrypt** con un factor de costo de al menos 10, el mismo formato que usan los datos de demostración.
- 5 intentos fallidos bloquean el ingreso por 15 minutos (`usuario.intentos_fallidos` y `bloqueado_hasta`). El mensaje es siempre el mismo, también durante el bloqueo, para no revelar qué mails tienen cuenta (#49).
- La contraseña nueva tiene al menos 8 caracteres, sin exigir mayúsculas ni símbolos. El enlace para restablecerla se envía 3 veces por hora como máximo a cada cuenta (#50).
- La contraseña inicial del tutor es su DNI, con cambio obligatorio en el primer ingreso (RN-45, RN-47).

### Uso sin conexión

- Funciona solo en un dispositivo donde el administrador **ya inició sesión con conexión**. Sin conexión no hay inicio de sesión nuevo.
- **Sin conexión, la aplicación no se cierra por inactividad**, porque no podría volver a abrirse sin verificar la contraseña en el servidor. Se cierra al cumplirse las 8 horas desde el inicio de sesión. La protección del dispositivo queda a cargo de su bloqueo de pantalla y de que no guarda datos de salud.
- En el dispositivo se guarda lo mínimo para cobrar: alumnos, tutores y la deuda. **Nunca datos de salud.**
- La copia de datos se borra al cerrar sesión o tras **7 días sin sincronizar**. Los pagos pendientes **nunca se borran solos**: solo se descartan uno por uno, con confirmación ([ADR-012](0012-sincronizacion-sin-conexion.md)).
- Los pagos pendientes quedan a nombre del usuario que los cargó. Al volver la conexión, si la sesión venció, el usuario inicia sesión de nuevo y recién entonces se envían. Si en el dispositivo inicia sesión otra persona, no se envían a su nombre.
- El portal de familias no funciona sin conexión.

## Alternativas consideradas

- **JWT en la cookie,** como en el Trabajo Final. El servidor no guarda nada y verifica la firma, pero un token no se puede revocar antes de que venza sin una lista de tokens bloqueados, que vuelve a guardar estado en el servidor. Sirve cuando muchos servicios o dominios tienen que confiar en el token sin consultar una base. Acá hay un solo backend, y la aplicación está en el mismo sitio.
- **Inicio de sesión sin conexión con un PIN guardado en el dispositivo:** permitiría entrar sin internet, pero deja en el dispositivo algo que se puede atacar sin límite de intentos. Se descarta porque el caso real es cobrar después de haber entrado con conexión.
- **Bloqueo por inactividad también sin conexión:**
    - **Desbloqueo con un PIN local,** que borra los datos tras 5 errores. Agrega un mecanismo más que construir y probar.
    - **Bloqueo hasta recuperar la conexión.** Impediría seguir cobrando sin señal, que es el caso para el que existe el modo sin conexión.
- **Vencimiento de 2 horas sin actividad:** es demasiado para una computadora compartida en un club. La recomendación habitual para aplicaciones con datos sensibles es de 15 a 30 minutos.

## Consecuencias

- Una sesión se puede cortar al instante, por ejemplo ante un celular perdido o la baja de un administrador.
- Cada pedido hace una búsqueda por clave en la tabla de sesiones, de menos de un milisegundo.
- **Una app nativa futura** puede usar el mismo mecanismo: envía el identificador de sesión en un encabezado en lugar de una cookie y lo guarda en el almacenamiento seguro del teléfono. El backend tiene que aceptar la sesión por cualquiera de las dos vías.
- Al volver la conexión, si la sesión del servidor venció (por ejemplo, tras más de 30 minutos sin actividad), el administrador inicia sesión de nuevo antes de sincronizar. Lo mismo si pasaron más de 8 horas.
- Un dispositivo sin conexión y sin bloqueo de pantalla queda abierto hasta 8 horas. Se recomienda a las escuelas usar el bloqueo de pantalla del dispositivo.
- Pendiente: los valores de RNF-09 (5 intentos, 15 minutos) siguen a validar con la escuela piloto.
