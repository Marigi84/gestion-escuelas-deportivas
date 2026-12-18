# Plan de pruebas

Este plan define qué se prueba en la v1.0, en qué nivel, con qué herramientas y cuándo una funcionalidad se considera probada. Lo completan los [casos de prueba](casos-de-prueba.md) de las funcionalidades críticas y la [matriz de trazabilidad](trazabilidad.md).

## Objetivos

- Verificar que cada requisito funcional y cada regla de negocio se cumplen, con pruebas que se pueden repetir.
- Proteger lo que no puede fallar, en este orden:
    1. el aislamiento entre escuelas;
    2. los datos de salud;
    3. que un pago no se duplique ni se pierda;
    4. la numeración de los recibos;
    5. el cálculo de cuotas y recargos.
- Detectar los errores en el PR que los introduce, con la integración continua, y no en la validación con la escuela.

## Alcance

- **Entra:** el backend, el frontend de administración y del portal, la base de datos, el funcionamiento sin conexión, la integración con la planilla de preinscripciones, los correos y el despliegue.
- **Fuera:** el sitio público se prueba solo en su diseño adaptable, sus enlaces y su velocidad de carga (RNF-32), porque no tiene lógica de negocio. Los servicios de los proveedores (hosting, correo y almacenamiento) se prueban solo en su integración, no por dentro.

## Niveles de prueba

| Nivel | Qué prueba | Herramienta | Cuándo corre |
|---|---|---|---|
| **Base de datos** | Restricciones, seguridad por filas, permisos y anonimización, con la base creada como en producción | Scripts SQL sobre PostgreSQL 16 ([pruebas de la base](#pruebas-de-la-base-de-datos)) | En cada PR que toca la base |
| **Unitarias** | Reglas de los servicios: imputación, recargos, descuentos, estados, cálculo de fechas | Vitest (backend y frontend) | En cada PR |
| **Integración** | Cada endpoint contra una base PostgreSQL real, con la seguridad por filas activa y el usuario `gestion_app` | Vitest con Testcontainers para Node y Supertest | En cada PR |
| **Concurrencia** | Pagos simultáneos sin recibos duplicados ni saltos en la numeración (RNF-13, RNF-14) | Pruebas de integración con pedidos en paralelo, cada uno con su conexión | En cada PR que toca pagos o recibos |
| **De extremo a extremo** | Los flujos de las pantallas críticas en el navegador, en celular, tablet y computadora (RNF-18), incluido el modo sin conexión | Playwright | En cada PR, los flujos críticos; la suite completa antes de cada UAT |
| **Accesibilidad** | Contraste, etiquetas y uso con teclado (RNF-19) | axe dentro de Playwright, y revisión manual | Con las pruebas de extremo a extremo |
| **Carga** | Tiempos de respuesta con el volumen de referencia (RNF-01 a RNF-03) | k6 sobre datos ficticios masivos | Antes de la UAT de M2 y de M3 |
| **Seguridad** | Análisis estático y dependencias vulnerables | Análisis estático y revisión de dependencias en la integración continua | En cada PR |
| **Aceptación (UAT)** | Que la escuela piloto puede hacer su trabajo con el sistema | Casos de prueba de aceptación, con acta | Al cerrar cada hito |

La primera prueba de concurrencia (50 pagos a la vez y doble envío) está en el [informe de pagos simultáneos](informes/pagos-simultaneos.md), y la primera prueba del modo sin conexión, en el [informe de pagos sin conexión](informes/pagos-sin-conexion.md).

**Pruebas que no pueden faltar en ningún endpoint:**
- Un pedido con la sesión de otra escuela responde 404 (RNF-05, ADR-014).
- Un pedido sin sesión responde 401.
- Un pedido de un rol sin permiso responde 403.

Se escriben una vez como pruebas genéricas que recorren todos los endpoints.

## Técnicas de diseño de casos

Los casos se diseñan con técnicas de caja negra, a partir de las reglas de negocio:

- **Partición de equivalencia:** se agrupan los datos que el sistema debería tratar igual y se prueba uno de cada grupo. Por ejemplo, para el DNI: válidos de 7 u 8 dígitos y no válidos por largo o por letras.
- **Valores límite:** se prueban los bordes. Por ejemplo, el día del vencimiento, el anterior y el siguiente, a la medianoche de Argentina (RNF-24). También los archivos de 5 MB exactos y apenas más grandes.
- **Tabla de decisión:** se combinan las condiciones de una regla con varias entradas. Por ejemplo, para los recargos: cuota vencida o no, escalón alcanzado, recargo condonado y pago con fecha anterior al vencimiento.

Las reglas más complejas, como la imputación, los recargos y la apertura del mes, además tienen pruebas unitarias con cada combinación de la tabla de decisión.

## Datos de prueba

- **Siempre ficticios.** El repositorio es público y no tiene datos de personas reales.
- **Datos de demostración** (`V100__datos_ficticios.sql`): una escuela con seis alumnos, cuotas, pagos, recibos, un evento y un pedido. Se usan en las pruebas de integración y de extremo a extremo.
- **Segunda escuela:** las pruebas de aislamiento agregan otra escuela, con un tutor que tiene hijos en las dos.
- **Volumen de referencia** (`volumen-referencia.sql`): 5 escuelas y 500.000 cuotas, para las pruebas de carga y los planes de ejecución.
- Cada prueba de integración corre en una transacción que se deshace al terminar, o sobre una base nueva, para no depender del orden.

## Entornos

| Entorno | Para qué | Base de datos |
|---|---|---|
| Local | Desarrollo y pruebas antes del PR | Docker Compose con PostgreSQL 16 y almacenamiento compatible con S3; el backend corre con Node (ver `backend/README.md`) |
| Integración continua | Las pruebas automáticas de cada PR | PostgreSQL 16 en un contenedor, creado desde cero |
| Prueba (UAT) | La validación con la escuela piloto | Copia de producción con datos ficticios |
| Producción | Solo pruebas de humo después de cada despliegue | Base administrada |

## Criterios

**Para empezar a probar un paquete de trabajo:** el issue tiene criterios de aceptación y los casos de prueba de sus reglas están escritos.

**Para dar por probado un paquete** (parte de la [definición de terminado](../gestion/flujo-de-trabajo.md)):
- Todas las pruebas automáticas pasan en la integración continua.
- Los servicios del paquete tienen al menos un **80 % de cobertura de líneas**, y las reglas de negocio, el 100 % de sus casos de la tabla de decisión.
- Las pruebas de aislamiento entre escuelas y de permisos por rol pasan para sus endpoints.
- No quedan defectos abiertos de severidad crítica o alta.

**Para cerrar un hito:**
- La suite completa de extremo a extremo pasa.
- La prueba de carga cumple los RNF de rendimiento.
- La UAT con la escuela piloto termina con un acta firmada.

## Defectos

Los defectos se registran como issues con la etiqueta `defecto`.

| Severidad | Qué significa | Ejemplo |
|---|---|---|
| Crítica | Expone datos, pierde o duplica dinero, o impide cobrar | Un administrador ve alumnos de otra escuela |
| Alta | Una funcionalidad no cumple una regla, sin pérdida de datos | El recargo se calcula un día antes |
| Media | Funciona con un rodeo o un error de presentación que confunde | Un mensaje de error no dice qué hacer |
| Baja | Detalle estético | Un texto cortado en una pantalla |

Cada defecto registra:
- cómo reproducirlo;
- la severidad y la prioridad;
- la causa raíz al cerrarlo.

Se corrige junto con una prueba automática que lo reproduce, para que no vuelva (prueba de regresión).

## Pruebas de la base de datos

Ya están automatizadas. `backend/scripts/probar-base.sh` crea los usuarios, aplica las migraciones en una base vacía y corre las pruebas SQL. La integración continua lo ejecuta en cada PR que toca la base (`.github/workflows/base-de-datos.yml`), y falla si alguna prueba no pasa.

| Archivo | Casos |
|---|---|
| `pruebas-restricciones.sql` | 34 |
| `pruebas-seguridad.sql` | 33 |
| `pruebas-anonimizacion.sql` | 20 |

## Integración continua

| Flujo | Qué hace | Estado |
|---|---|---|
| Documentación | Compila el sitio con MkDocs en modo estricto y lo publica | Existe |
| Base de datos | Pruebas de la base en PostgreSQL 16 | Existe desde este plan |
| Backend | Compilación de TypeScript, pruebas unitarias y de integración, cobertura y análisis estático (ESLint) | Paquete 1.2.3.1 de la [EDT](../gestion/edt.md) |
| Frontend | Compilación, tipos, pruebas y análisis estático | Paquete 1.2.3.1 |
| Extremo a extremo | Flujos críticos con Playwright | Con el primer paquete que tenga pantalla |

La rama principal se protege en la configuración del repositorio, para que un PR solo se pueda fusionar con todos los flujos en verde.
