# Aplicación web

Aplicación de gestión (PWA) con React, TypeScript y Vite: administración de la escuela, portal de familias y superadministración, en una sola aplicación que se publica en `app.sportgestor.com.ar` ([ADR-013](../../docs/adr/0013-archivos-y-despliegue.md)).

Por ahora es el **esqueleto** (#31): las rutas de cada zona, el control de acceso según la sesión, el manifiesto para instalarla y pantallas provisorias. Cada pantalla del [inventario](../../docs/07-pantallas/inventario.md) se construye en su propio issue.

## Cómo correrla

Requiere Node 22 o posterior.

```bash
cd frontend/app
npm install
npm run dev        # abre en http://localhost:5173
```

En modo desarrollo la sesión es **simulada**, para recorrer las zonas sin backend: abajo a la derecha hay un selector para elegir "Sin sesión", administrador, administrador sin escuela elegida, tutor de Rojas FC, tutor de otra escuela o superadministrador, con datos ficticios. Para usar el backend real en desarrollo: `VITE_USAR_BACKEND=si npm run dev`. En la versión compilada siempre se usa el backend (`GET /api/v1/sesion`).

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Revisa los tipos y compila en `dist/` |
| `npm run api:generar` | Genera los tipos de la API (`src/api/contrato.ts`) desde `backend/openapi.json` |
| `npm run lint` | Análisis estático con ESLint |
| `npm test` | Pruebas de Vitest |
| `npm run e2e` | Pruebas de punta a punta con Playwright (Chromium, Firefox y WebKit; `MOTORES=chromium` corre uno solo) |
| `npm run e2e:sin-conexion` | Pruebas de punta a punta del modo sin conexión: compila la app, la sirve con su service worker y corta la red de verdad (ver [Sin conexión](#sin-conexión)) |
| `npm run e2e:sin-conexion:real` | Lo mismo contra el **backend real** y su base, a través de un proxy que corta una respuesta después de que el pago se guardó. Necesita el backend y la base ya levantados (ver [Sin conexión](#sin-conexión)) |
| `npm run iconos` | Regenera los íconos PNG desde `scripts/icono.svg` |

## Zonas y rutas

```mermaid
flowchart TD
    V["Visitante"] --> Z{"¿A qué zona entra?"}
    Z -->|"/ , /alumnos, ..."| A["Administración<br/>rol: administrador"]
    Z -->|"/rojas-fc/portal/..."| P["Portal de familias<br/>rol: tutor de esa escuela"]
    Z -->|"/plataforma/..."| S["Superadministración<br/>rol: superadministrador"]
    A & S -->|Sin sesión| I["/ingreso (P-30)"]
    P -->|"Sin sesión o tutor de otra escuela"| IP["/rojas-fc/portal/ingreso (P-35)"]
    A & P & S -->|"Sesión de otro rol"| H["Inicio de su propia zona"]
```

- Cada zona tiene un "portero" (`src/rutas/RutaProtegida.tsx`) que pide la sesión y decide con `destinoSiNoPuede` (`src/rutas/zonas.ts`).
- Al mandar al ingreso guarda a dónde quería ir, y después de ingresar vuelve ahí.
- El tutor solo ve el portal de la escuela por la que entró: la escuela sale de la dirección y las escuelas no se mezclan ([RN-45](../../docs/03-reglas-de-negocio/portal.md), [ADR-011](../../docs/adr/0011-inicio-de-sesion.md)).
- Las pantallas sin sesión (ingreso, contraseña olvidada, nueva contraseña, registro y verificación) se abren siempre.

## Estructura

```
src/
├── main.tsx, App.tsx      Arranque: sesión + rutas (+ simulador en desarrollo)
├── api/                   Cliente de la API: contrato generado, token CSRF, errores y paginación
├── formato/               Importes (`$ 12.500,00`) y fechas (`24/12/2026`) para mostrar
├── sesion/                Tipos de la sesión, de dónde se obtiene (con la copia para uso sin conexión) y su contexto
├── sin-conexion/          Base local (IndexedDB), bandeja de pagos, copia de la escuela y envío
├── rutas/                 Rutas por zona, porteros y reglas de redirección (con sus pruebas)
├── pantallas/             Pantallas con lógica propia (ingreso, no encontrada)
├── componentes/           Marco y menú de cada zona, componentes comunes (`ui/`) y simulador de sesión
│   └── ui/                Componentes de la guía de estilo: botones, campos, tablas, avisos, diálogos y estados
└── estilos/               Base neutra (base.css), letra y colores derivados del de la escuela (tema.ts)
public/
├── manifest.webmanifest   Manifiesto de la PWA
├── iconos/                Íconos de la PWA
├── _headers, _redirects   Encabezados y ruteo para el servicio de sitios estáticos
e2e/                       Pruebas de punta a punta, el servidor simulado del backend y el proxy con cortes para el backend real
```

## Estilo

La [guía de estilo](../../docs/07-pantallas/guia-de-estilo.md) se ve en `/guia-de-estilo`, con los colores de dos escuelas o de cualquier otro color. Las pantallas se arman con los componentes de `src/componentes/ui/`, sin colores escritos a mano:

```tsx
<Campo etiqueta="Motivo" error={error}>{(control) => <input {...control} name="motivo" />}</Campo>
<Boton variante="principal" ocupado={guardando} textoOcupado="Guardando…">Guardar</Boton>
<Aviso tipo="ok">Pago registrado.</Aviso>
```

`Marco` recibe el color de la escuela y calcula los demás (`src/estilos/tema.ts`). El color sale de `GET /sesion`; una escuela sin color usa el turquesa de SportGestor. El escudo llega con #53: mientras tanto se ven las iniciales.

El menú de cada rol está en `src/componentes/menus.ts`. Para lo que no se puede deshacer se usa `DialogoDeConfirmacion`, y para un listado o un panel, `usePedido` con `ContenidoDePedido`, que resuelven la carga, el vacío y el error con reintento.

## Llamar a la API

Todo pedido pasa por `api` (`src/api/cliente.ts`). Las rutas, los datos que piden y los que devuelven salen del contrato del backend: no se escriben a mano, y si el backend cambia, la aplicación no compila hasta adaptarse.

```tsx
const copia = await datosDe(api.GET('/api/v1/copia-escuela')); // si falla, lanza un ErrorDeApi
<AvisoDeError error={error} />                                 // "Ya hay un pago igual… (RN-12)"
```

- **Tipos:** `Esquemas['Sesion']`, con el nombre que tienen en el contrato.
- **CSRF:** el cliente pide el token, lo agrega a los pedidos que modifican datos y lo renueva si el servidor ya no lo acepta (ADR-011).
- **Errores:** `AvisoDeError` muestra el mensaje con el código de la regla, o avisa que no hay conexión.
- **Formato:** `formatearPesos`, `formatearFecha` y `formatearFechaHora`, en `src/formato/`.

## Sin conexión

Prueba de concepto de #39 ([ADR-011](../../docs/adr/0011-inicio-de-sesion.md), [ADR-012](../../docs/adr/0012-sincronizacion-sin-conexion.md)). Solo se puede **registrar pagos** sin conexión, en un dispositivo donde el administrador ya inició sesión con conexión.

**Qué se guarda en el dispositivo**

- **Service worker** (`vite-plugin-pwa` con Workbox, solo en la versión compilada): guarda el "cascarón" de la aplicación para que abra sin red. No guarda nada de `/api`.
- **IndexedDB** (Dexie, base `sportgestor`, en `src/sin-conexion/`):
  - `copia`: la copia de la escuela (alumnos, deuda por concepto y formas de pago, nunca datos de salud) que baja `GET /api/v1/copia-escuela` cada vez que se abre la aplicación con conexión y después de cada envío. Se borra a los 7 días sin actualizarse y al cerrar sesión.
  - `bandeja`: los pagos pendientes, cada uno con su uuid, su escuela, su usuario y la hora del dispositivo. **No se borra sola nunca.**
- **Sesión:** `GET /api/v1/sesion` guarda la sesión en `localStorage`. Si el servidor responde que venció, la aplicación lleva al ingreso y los pagos esperan en la bandeja hasta que ingrese quien los cargó. Sin red, el administrador sigue con la sesión guardada hasta 8 horas después de la primera vez que se la vio, sin cierre por inactividad.

**Cómo se envía**

- Todo pago, con o sin conexión, se guarda primero en la bandeja (un solo camino) y se envía enseguida si hay conexión.
- Se envían **de a uno y en el orden de carga** con `POST /api/v1/pagos`, siempre con el mismo `operacionId`: si se pierde la respuesta, el reintento no duplica el pago en el servidor.
- Disparadores: al abrir con conexión, al volver la conexión, al volver a mirar la pestaña, cada 30 segundos mientras haya pendientes y a mano ("Enviar ahora"). Una sola ejecución a la vez, también entre pestañas (Web Locks).
- El cuerpo es el de `POST /api/v1/pagos` (`backend/src/pagos/pagos.esquemas.ts`): `operacionId`, `formaPagoId` (número), `fechaPago`, `importe`, `descripcion`, `sinConexion: true`, `cargadoEn` (la hora del dispositivo, que va a la auditoría) y `partes` con solo `alumnoId`, `concepto` (`cuotas`, `evento` o `indumentaria`) e `importe`. El `referenciaId` de la deuda se queda en el dispositivo.
- Un corte de red, de más de 15 segundos o un 5xx frena el envío y se reintenta a los 2, 4, 8… hasta 60 segundos. Un 401/403 lo frena hasta volver a ingresar. Un 422 (RN-16, RN-11), un 400, un 404 o un 409 que no sea RN-12 (por ejemplo, el uuid ya lo usó otra escuela) dejan el pago como *rechazado* con su motivo y su código. Solo un 409 con el código RN-12 queda como *posible duplicado* hasta que el administrador lo confirme (el servidor todavía no lo devuelve). Un 200 con `repetida: true` es el reintento de un pago que ya estaba guardado y se confirma igual que un 201; si `operacion.estado` es `en_espera`, queda *en espera*.
- "Cerrar sesión" no cierra si quedan pagos pendientes, rechazados o a confirmar.

**Pantallas provisorias:** Registrar pago (`/cobros/nuevo`, P-14) y Pagos pendientes de envío (`/cobros/pendientes`, P-15), más el indicador de conexión de la barra superior. En `npm run dev` con la sesión simulada y sin backend dicen "Sin copia de la escuela".

**Pruebas**

```bash
npm test                      # incluye src/sin-conexion/*.test.ts (fake-indexeddb y fetch simulado)
npm run e2e:sin-conexion      # compila, sirve con `vite preview` y usa e2e/servidor-simulado.mjs
npm run e2e:sin-conexion:real # lo mismo contra el backend real (ver abajo)
```

Las pruebas de punta a punta corren la aplicación compilada con un servidor simulado de la API (`e2e/servidor-simulado.mjs`, puerto 4174) que responde con el contrato real de `POST /pagos` y de `GET /copia-escuela` (201, 200 con `repetida`, 400, 404, 409, 422). Tiene rutas `/__control/...` para cortar una respuesta después de guardar el pago, deshabilitar una forma de pago y simular un uuid de otra escuela. La red se corta con `context.setOffline`. `MOTORES=chromium` corre un solo motor.

**Contra el backend real** (`playwright.sin-conexion-real.config.ts`, `e2e/sin-conexion-real.spec.ts`). El navegador habla con `vite preview` (puerto 4175), que manda `/api` a `e2e/proxy-con-cortes.mjs` (puerto 4176), y este al backend. El proxy reenvía todo y tiene `POST /__control/cortar-proxima-respuesta-de-pagos`: el próximo `POST /pagos` llega al backend, se espera su respuesta (el pago ya quedó guardado) y se destruye el socket del cliente sin contestar. Las pruebas ingresan con el administrador de los datos ficticios y consultan la base por SQL con `docker exec` (y la cambian para provocar un 422 real por RN-11). El backend y la base **tienen que estar levantados antes**:

```bash
# 1. Base con las migraciones y los datos ficticios V100 (contenedor gestion-e2e-base, puerto 55432).
#    Si Docker Hub limita las descargas: IMAGEN_POSTGRES=mirror.gcr.io/library/postgres:16
e2e/preparar-base-real.sh
# 2. Backend en otra terminal (desde backend/), con la dirección que muestra el paso 1
ENTORNO=local PORT=3000 DATABASE_URL=postgresql://gestion_app:e2e-app@localhost:55432/gestion npm run dev
# 3. Las pruebas (desde frontend/app)
npm run e2e:sin-conexion:real
```

Variables: `BACKEND_URL` (por defecto `http://localhost:3000`) y `CONTENEDOR_BASE` (por defecto `gestion-e2e-base`). Con `docker compose up -d` (raíz del repositorio) también se arma la base, pero hay que usar su contenedor y usuarios en esas variables.

## Qué todavía no hace

- **Sin conexión, lo que falta:** repartir un pago entre hermanos y conceptos, el diálogo de posible duplicado al cargar con conexión y resolver los pagos *en espera* con `/operaciones`.
- **Escudo de la escuela:** #53. **Barra inferior del portal en el celular:** M3.
- **Publicación** en `app.sportgestor.com.ar`: con el despliegue del backend (#99).
