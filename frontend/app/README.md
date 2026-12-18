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

Mientras no exista el backend (#29), en modo desarrollo la sesión es **simulada**: abajo a la derecha hay un selector para elegir "Sin sesión", administrador, tutor de Rojas FC, tutor de otra escuela o superadministrador, con datos ficticios. Para usar el backend real en desarrollo: `VITE_USAR_BACKEND=si npm run dev`. En la versión compilada siempre se usa el backend (`GET /api/v1/sesion`).

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Revisa los tipos y compila en `dist/` |
| `npm run lint` | Análisis estático con ESLint |
| `npm test` | Pruebas de Vitest |
| `npm run e2e` | Pruebas de punta a punta con Playwright (Chromium, Firefox y WebKit; `MOTORES=chromium` corre uno solo) |
| `npm run e2e:sin-conexion` | Pruebas de punta a punta del modo sin conexión: compila la app, la sirve con su service worker y corta la red de verdad (ver [Sin conexión](#sin-conexión)) |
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
├── sesion/                Tipos de la sesión, de dónde se obtiene (con la copia para uso sin conexión) y su contexto
├── sin-conexion/          Base local (IndexedDB), bandeja de pagos, copia de la escuela y envío
├── rutas/                 Rutas por zona, porteros y reglas de redirección (con sus pruebas)
├── pantallas/             Pantallas con lógica propia (ingreso, no encontrada)
├── componentes/           Marco de cada zona, pantalla provisoria y simulador de sesión
└── estilos/base.css       Base neutra provisoria
public/
├── manifest.webmanifest   Manifiesto de la PWA
├── iconos/                Íconos de la PWA (provisorios)
├── _headers, _redirects   Encabezados y ruteo para el servicio de sitios estáticos
e2e/                       Pruebas de punta a punta (y el servidor simulado del backend)
```

## Sin conexión

Prueba de concepto de #39 ([ADR-011](../../docs/adr/0011-inicio-de-sesion.md), [ADR-012](../../docs/adr/0012-sincronizacion-sin-conexion.md)). Solo se puede **registrar pagos** sin conexión, en un dispositivo donde el administrador ya inició sesión con conexión.

**Qué se guarda en el dispositivo**

- **Service worker** (`vite-plugin-pwa` con Workbox, solo en la versión compilada): guarda el "cascarón" de la aplicación para que abra sin red. No guarda nada de `/api`.
- **IndexedDB** (Dexie, base `sportgestor`, en `src/sin-conexion/`):
  - `copia`: la copia de la escuela (alumnos, deuda por concepto y formas de pago, nunca datos de salud) que baja `GET /api/v1/copia-escuela` cada vez que se abre la aplicación con conexión y después de cada envío. Se borra a los 7 días sin actualizarse y al cerrar sesión.
  - `bandeja`: los pagos pendientes, cada uno con su uuid, su usuario y la hora del dispositivo. **No se borra sola nunca.**
- **Sesión:** `GET /api/v1/sesion` guarda la sesión en `localStorage`. Sin red, el administrador sigue con la sesión guardada hasta 8 horas después de la primera vez que se la vio, sin cierre por inactividad.

**Cómo se envía**

- Todo pago, con o sin conexión, se guarda primero en la bandeja (un solo camino) y se envía enseguida si hay conexión.
- Se envían **de a uno y en el orden de carga** con `POST /api/v1/pagos`, siempre con el mismo `id`: si se pierde la respuesta, el reintento no duplica el pago en el servidor.
- Disparadores: al abrir con conexión, al volver la conexión, al volver a mirar la pestaña, cada 30 segundos mientras haya pendientes y a mano ("Enviar ahora"). Una sola ejecución a la vez, también entre pestañas (Web Locks).
- Un corte de red, de más de 15 segundos o un 5xx frena el envío y se reintenta a los 2, 4, 8… hasta 60 segundos. Un 401/403 lo frena hasta volver a ingresar. Un 422 deja el pago como *rechazado* con su motivo; un 409 como *posible duplicado* hasta que el administrador lo confirme.
- "Cerrar sesión" no cierra si quedan pagos pendientes, rechazados o a confirmar.

**Pantallas provisorias:** Registrar pago (`/cobros/nuevo`, P-14) y Pagos pendientes de envío (`/cobros/pendientes`, P-15), más el indicador de conexión de la barra superior. En `npm run dev` con la sesión simulada y sin backend dicen "Sin copia de la escuela".

**Pruebas**

```bash
npm test                      # incluye src/sin-conexion/*.test.ts (fake-indexeddb y fetch simulado)
npm run e2e:sin-conexion      # compila, sirve con `vite preview` y usa e2e/servidor-simulado.mjs
```

Las pruebas de punta a punta corren la aplicación compilada con un servidor simulado de la API (`e2e/servidor-simulado.mjs`, puerto 4174; con rutas `/__control/...` para cortar una respuesta después de guardar el pago y dar de baja un alumno) y cortan la red con `context.setOffline`. `MOTORES=chromium` corre un solo motor.

## Qué todavía no hace

- **Sin conexión, lo que falta:** repartir un pago entre hermanos y conceptos, el diálogo de posible duplicado al cargar con conexión, resolver los pagos *en espera* con `/operaciones` y el token CSRF en los pedidos (#32).
- **Cliente de la API** con CSRF y Problem Details: #32.
- **Barra superior y menú:** #41. **Guía de estilo** (colores, tipografía e ícono definitivos): #43.
- **Publicación** en `app.sportgestor.com.ar`: con el despliegue del backend (#99).
