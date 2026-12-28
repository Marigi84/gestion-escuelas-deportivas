# ADR-013: Almacenamiento de archivos y estructura de despliegue

- **Estado:** Aceptada
- **Fecha:** 2026-12-04

## Contexto

- **Archivos del sistema.** Cada escuela tiene un logo, que aparece en el sitio y en los recibos (`escuela.logo_ruta`). Cada alumno puede tener un apto médico en PDF o imagen (`datos_salud.apto_medico_ruta`, [preinscripciones](../03-reglas-de-negocio/preinscripciones.md)). Los recibos se descargan en PDF (RNF-11). La base guarda solo la ubicación de cada archivo, nunca el archivo (RNF-31).
- **Datos de salud.** El apto médico solo lo ven los administradores de la escuela (RNF-10) y se borra al anonimizar una escuela dada de baja (RN-42, [modelo físico](../04-modelo-de-datos/modelo-fisico.md), sección 4).
- **Lecciones del Trabajo Final.** El plan gratuito del hosting bloqueaba los correos (R-10, RNF-25), las fechas se calculaban con la zona horaria del servidor (R-11, RNF-24) y el contenedor corría con privilegios de administrador (R-13).
- **La sesión usa una cookie** que el navegador tiene que enviar a la API ([ADR-011](0011-inicio-de-sesion.md)), así que la aplicación y la API tienen que estar en el mismo sitio.
- **La base** necesita PostgreSQL 16 con `btree_gist`, respaldo diario y, si se puede, recuperación a un minuto ([modelo físico](../04-modelo-de-datos/modelo-fisico.md), sección 5).
- Es un proyecto con presupuesto acotado: conviene usar servicios administrados con planes gratuitos o baratos.

## Decisión

### Archivos

| Archivo | Dónde se guarda | Cómo se accede |
|---|---|---|
| **Logo de la escuela** | Almacenamiento de objetos compatible con S3, en la carpeta `escudos/` de un depósito **privado** | Por su dirección en la API, sin sesión: aparece en el sitio público y en los recibos. La API lo lee del depósito y el navegador lo guarda. |
| **Apto médico** | El mismo almacenamiento, en una carpeta **privada** | Solo a través del backend, que verifica que quien lo pide es administrador de esa escuela y devuelve un enlace firmado que **vence en 5 minutos**. |
| **Recibo en PDF** | **No se guarda** | Se genera al pedirlo, con los datos congelados del recibo en la base. |

- **Nombres de los archivos.** Cada archivo se guarda con un identificador al azar, dentro de una carpeta por escuela (por ejemplo, `privado/escuela-3/9f2c….pdf`). El nombre original no se usa, porque puede tener datos personales.
- **Límites.** El logo, hasta **2 MB** (2.097.152 bytes), en JPG o PNG. El apto médico, hasta **4 MB** (4.194.304 bytes), en PDF, JPG o PNG. El backend verifica el tipo por el contenido del archivo, no solo por la extensión.
- **Apto médico, precisado el 2026-12-28 (#61).** El límite bajó de 5 a 4 MB, porque Vercel recibe hasta 4,5 MB por pedido y así el archivo pasa por el backend, que controla su contenido. La aplicación achica las fotos antes de subirlas. La carpeta privada de cada escuela es `privados/escuela-{id}/`.
- **Borrado.** Al reemplazar un logo o un apto médico, se borra el archivo anterior. Al anonimizar una escuela, el backend borra su carpeta privada antes de anonimizar la base. Si el borrado de archivos falla, no se anonimiza y se reintenta en la próxima ejecución.
- **Recibos reimpresos.** Un recibo reimpreso sale con el **logo actual** de la escuela. El número, la fecha, el alumno y los importes son siempre los originales.
- **Respaldo de archivos.** El almacenamiento guarda versiones de los archivos durante 30 días, igual que la retención de los respaldos de la base.

### Despliegue

| Pieza | Cómo se despliega |
|---|---|
| **Frontend** | La PWA ya compilada, como archivos estáticos, en un servicio de sitios estáticos. |
| **Backend** | Una función serverless en Vercel, sin contenedor propio (actualizado el 2026-12-16, [ADR-016](0016-backend-nestjs-en-vercel.md)). Al principio era una imagen Docker con un usuario sin privilegios, en un servicio de contenedores administrado. |
| **Base** | PostgreSQL 16 administrado, con `btree_gist`, respaldo diario y recuperación a un minuto si el plan la ofrece. Las migraciones las aplica Flyway, por línea de comandos desde la integración continua, con el usuario `gestion_owner`; el backend se conecta con `gestion_app` por el grupo de conexiones del proveedor. |
| **Correo** | Un proveedor de correo transaccional desde el inicio. |
| **Archivos** | Almacenamiento de objetos compatible con S3. |

- **Dominio propio.** La aplicación y la API comparten el dominio, por ejemplo `app.` y `api.`, para que la cookie de sesión funcione. HTTPS en todo.
- **Entornos.** Desarrollo local con Docker Compose (PostgreSQL y un almacenamiento compatible con S3, con el backend corriendo en Node) y producción. Más adelante se puede sumar un entorno de prueba para la validación con la escuela (UAT).
- **Configuración y secretos.** En variables de entorno del servicio, nunca en el repositorio. Un archivo de ejemplo documenta las variables sin valores reales.
- **Hora.** Los servidores trabajan en UTC. Las fechas del negocio se calculan con la hora de Argentina (RNF-24).
- **Proveedores.** Se eligen justo antes del primer despliegue, en el hito M1, comparando los planes y precios vigentes. Cada uno tiene que cumplir los requisitos de esta tabla.

## Alternativas consideradas

- **Guardar los archivos en la base,** en columnas binarias. Es más simple de respaldar, pero agranda la base y los respaldos, y cada descarga pasa por la base. Se descarta por RNF-31.
- **Guardar los archivos en el disco del servidor.** Los servicios de contenedores suelen borrar el disco en cada despliegue, y no escala a más de un servidor.
- **Guardar cada recibo en PDF.** Serían miles de archivos para respaldar y borrar, cuando el recibo se puede volver a generar igual a partir de la base.
- **Guardar el logo que tenía la escuela en cada fecha,** para que un recibo reimpreso salga con el logo original. Agrega una tabla y versiones de archivos para un caso poco frecuente. Si una escuela lo necesita, se puede agregar después.
- **Elegir los proveedores ahora.** Los planes gratuitos y los precios cambian seguido, así que conviene compararlos cuando se vayan a usar.

## Consecuencias

- La base solo guarda ubicaciones, y los respaldos de la base y de los archivos se manejan por separado.
- Un enlace a un apto médico deja de servir a los 5 minutos, así que no sirve compartirlo.
- Generar un recibo en PDF tarda un poco más que descargar uno guardado. Tiene que cumplir los 5 segundos de RNF-03.
- El desarrollo local necesita Docker.
- El dominio propio tiene un costo anual bajo.
- Pendiente para M1: elegir los proveedores y verificar que cumplan esta decisión y la sección 5 del modelo físico.
