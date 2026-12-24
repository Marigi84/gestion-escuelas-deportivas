import type { RouteObject } from 'react-router';
import { MarcoAbierto, MarcoZona } from '../componentes/MarcoZona.tsx';
import { Cargando } from '../componentes/ui/Estados.tsx';
import { PantallaProvisoria } from '../componentes/PantallaProvisoria.tsx';
import { CambiarContrasena } from '../pantallas/CambiarContrasena.tsx';
import { Cobro } from '../pantallas/configuracion/Cobro.tsx';
import { Configuracion } from '../pantallas/configuracion/Configuracion.tsx';
import { DatosDeEscuela } from '../pantallas/configuracion/DatosDeEscuela.tsx';
import { Disciplinas } from '../pantallas/configuracion/Disciplinas.tsx';
import { ContrasenaOlvidada } from '../pantallas/ContrasenaOlvidada.tsx';
import { ElegirEscuela } from '../pantallas/ElegirEscuela.tsx';
import { Ingreso, IngresoPortal } from '../pantallas/Ingreso.tsx';
import { NoEncontrada } from '../pantallas/NoEncontrada.tsx';
import { NuevaContrasena } from '../pantallas/NuevaContrasena.tsx';
import { PagosPendientes } from '../pantallas/PagosPendientes.tsx';
import { DetalleDeEscuela } from '../pantallas/plataforma/DetalleDeEscuela.tsx';
import { Escuelas } from '../pantallas/plataforma/Escuelas.tsx';
import { RegistrarPago } from '../pantallas/RegistrarPago.tsx';
import { RutaProtegida } from './RutaProtegida.tsx';
import { CAMBIAR_CONTRASENA, ELEGIR_ESCUELA } from './zonas.ts';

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
      { path: ELEGIR_ESCUELA, element: <ElegirEscuela /> },
      { path: CAMBIAR_CONTRASENA, element: <CambiarContrasena /> },
      { path: '/contrasena-olvidada', element: <ContrasenaOlvidada /> },
      { path: '/nueva-contrasena/:token', element: <NuevaContrasena /> },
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
          { path: '/tutores', element: <PantallaProvisoria id="P-07" titulo="Tutores" issue={62} /> },
          { path: '/preinscripciones', element: <PantallaProvisoria id="P-03" titulo="Preinscripciones" issue={63} /> },
          { path: '/cuotas/meses', element: <PantallaProvisoria id="P-08" titulo="Meses y monto" issue={67} /> },
          { path: '/cuotas', element: <PantallaProvisoria id="P-10" titulo="Cuotas" issue={69} /> },
          { path: '/eventos', element: <PantallaProvisoria id="P-11" titulo="Eventos" issue={77} /> },
          { path: '/indumentaria', element: <PantallaProvisoria id="P-13" titulo="Pedidos de indumentaria" issue={79} /> },
          { path: '/cobros/nuevo', element: <RegistrarPago /> },
          { path: '/cobros/pendientes', element: <PagosPendientes /> },
          { path: '/cobros/operaciones', element: <PantallaProvisoria id="P-16" titulo="Pagos y operaciones" issue={75} /> },
          { path: '/cobros/recibos', element: <PantallaProvisoria id="P-17" titulo="Recibos" issue={74} /> },
          { path: '/cobros/devoluciones', element: <PantallaProvisoria id="P-18" titulo="Devoluciones" issue={76} /> },
          { path: '/reportes', element: <PantallaProvisoria id="P-19" titulo="Reportes" issue={81} /> },
          {
            path: '/configuracion',
            element: <Configuracion />,
            children: [
              { index: true, element: <DatosDeEscuela /> },
              { path: 'cobro', element: <Cobro /> },
              { path: 'disciplinas', element: <Disciplinas /> },
            ],
          },
          { path: '/administradores', element: <PantallaProvisoria id="P-21" titulo="Administradores" issue={51} /> },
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
          { path: 'recibos', element: <PantallaProvisoria id="P-25" titulo="Mis recibos" issue={90} /> },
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
          { index: true, element: <Escuelas /> },
          { path: 'escuelas/:id', element: <DetalleDeEscuela /> },
          { path: 'accesos-soporte', element: <PantallaProvisoria id="P-29" titulo="Accesos en modo soporte" issue={52} /> },
        ],
      },
    ],
  },
  // Guía de estilo navegable (#43). Se descarga solo si se abre.
  { path: '/guia-de-estilo', HydrateFallback: Cargando, lazy: async () => ({ Component: (await import('../pantallas/guia-de-estilo/GuiaDeEstilo.tsx')).GuiaDeEstilo }) },
  { path: '*', element: <NoEncontrada /> },
];
