import type { RouteObject } from 'react-router';
import { MarcoAbierto, MarcoZona } from '../componentes/MarcoZona.tsx';
import { Cargando } from '../componentes/ui/Estados.tsx';
import { PantallaProvisoria } from '../componentes/PantallaProvisoria.tsx';
import { Ingreso, IngresoPortal } from '../pantallas/Ingreso.tsx';
import { NoEncontrada } from '../pantallas/NoEncontrada.tsx';
import { PagosPendientes } from '../pantallas/PagosPendientes.tsx';
import { RegistrarPago } from '../pantallas/RegistrarPago.tsx';
import { RutaProtegida } from './RutaProtegida.tsx';

/**
 * Rutas de la aplicación por zona (mapa de navegación, docs/07-pantallas/navegacion.md).
 * Cada pantalla del inventario se agrega en su propio issue.
 */
export const rutas: RouteObject[] = [
  // Sin sesión
  {
    element: <MarcoAbierto />,
    children: [
      { path: '/ingreso', element: <Ingreso /> },
      { path: '/contrasena-olvidada', element: <PantallaProvisoria id="P-31" titulo="Contraseña olvidada" issue={50} /> },
      { path: '/nueva-contrasena/:token', element: <PantallaProvisoria id="P-32" titulo="Nueva contraseña" issue={50} /> },
      { path: '/registro', element: <PantallaProvisoria id="P-33" titulo="Registro de escuela" issue={56} /> },
      { path: '/verificacion', element: <PantallaProvisoria id="P-34" titulo="Verificación de mail" issue={56} /> },
      { path: '/:escuela/portal/ingreso', element: <IngresoPortal /> },
    ],
  },
  // Administración de la escuela
  {
    element: <RutaProtegida zona="admin" />,
    children: [
      {
        element: <MarcoZona nombre="Administración" />,
        children: [
          { path: '/', element: <PantallaProvisoria id="P-02" titulo="Inicio" issue={80} /> },
          { path: '/alumnos', element: <PantallaProvisoria id="P-04" titulo="Alumnos" issue={58} /> },
          { path: '/cobros/nuevo', element: <RegistrarPago /> },
          { path: '/cobros/pendientes', element: <PagosPendientes /> },
        ],
      },
    ],
  },
  // Portal de familias: la escuela sale de la dirección
  {
    path: '/:escuela/portal',
    element: <RutaProtegida zona="portal" />,
    children: [
      {
        element: <MarcoZona nombre="Portal de familias" />,
        children: [
          { index: true, element: <PantallaProvisoria id="P-23" titulo="Mis alumnos y deuda" issue={89} /> },
          { path: 'pagos', element: <PantallaProvisoria id="P-24" titulo="Historial de pagos" issue={90} /> },
        ],
      },
    ],
  },
  // Superadministración
  {
    path: '/plataforma',
    element: <RutaProtegida zona="plataforma" />,
    children: [
      {
        element: <MarcoZona nombre="Superadministración" />,
        children: [
          { index: true, element: <PantallaProvisoria id="P-27" titulo="Escuelas" issue={55} /> },
          { path: 'accesos-soporte', element: <PantallaProvisoria id="P-29" titulo="Accesos en modo soporte" issue={52} /> },
        ],
      },
    ],
  },
  // Guía de estilo navegable (#43). Se descarga solo si se abre.
  { path: '/guia-de-estilo', HydrateFallback: Cargando, lazy: async () => ({ Component: (await import('../pantallas/guia-de-estilo/GuiaDeEstilo.tsx')).GuiaDeEstilo }) },
  { path: '*', element: <NoEncontrada /> },
];
