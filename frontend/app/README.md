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
├── sesion/                Tipos de la sesión, de dónde se obtiene y su contexto
├── rutas/                 Rutas por zona, porteros y reglas de redirección (con sus pruebas)
├── pantallas/             Pantallas con lógica propia (ingreso, no encontrada)
├── componentes/           Marco de cada zona, pantalla provisoria y simulador de sesión
└── estilos/base.css       Base neutra provisoria
public/
├── manifest.webmanifest   Manifiesto de la PWA
├── iconos/                Íconos de la PWA (provisorios)
├── _headers, _redirects   Encabezados y ruteo para el servicio de sitios estáticos
e2e/                       Pruebas de punta a punta
```

## Qué todavía no hace

- **Sin conexión:** se puede instalar, pero todavía no abre sin conexión. El service worker y la copia local llegan con la prueba de concepto de pagos sin conexión (#39, [ADR-012](../../docs/adr/0012-sincronizacion-sin-conexion.md)).
- **Cliente de la API** con CSRF y Problem Details: #32.
- **Barra superior y menú:** #41. **Guía de estilo** (colores, tipografía e ícono definitivos): #43.
- **Publicación** en `app.sportgestor.com.ar`: con el despliegue del backend (#99).
