import type { RouteObject } from 'react-router';
import { MarcoAbierto, MarcoZona } from '../componentes/MarcoZona.tsx';
import { Cargando } from '../componentes/ui/Estados.tsx';
import { PantallaProvisoria } from '../componentes/PantallaProvisoria.tsx';
import { Administradores } from '../pantallas/administradores/Administradores.tsx';
import { Alumnos } from '../pantallas/alumnos/Alumnos.tsx';
import { AltaDeAlumno } from '../pantallas/alumnos/AltaDeAlumno.tsx';
import { DatosDelAlumno } from '../pantallas/alumnos/DatosDelAlumno.tsx';
import { Familia } from '../pantallas/alumnos/Familia.tsx';
import { FichaDeAlumno } from '../pantallas/alumnos/FichaDeAlumno.tsx';
import { Permanencias } from '../pantallas/alumnos/Permanencias.tsx';
import { SaludDelAlumno } from '../pantallas/alumnos/SaludDelAlumno.tsx';
import { CambiarContrasena } from '../pantallas/CambiarContrasena.tsx';
import { Cobro } from '../pantallas/configuracion/Cobro.tsx';
import { Configuracion } from '../pantallas/configuracion/Configuracion.tsx';
import { DatosDeEscuela } from '../pantallas/configuracion/DatosDeEscuela.tsx';
import { Disciplinas } from '../pantallas/configuracion/Disciplinas.tsx';
import { ContrasenaOlvidada } from '../pantallas/ContrasenaOlvidada.tsx';
import { Cuotas } from '../pantallas/cuotas/Cuotas.tsx';
import { DetalleDeCuota } from '../pantallas/cuotas/DetalleDeCuota.tsx';
import { Mes } from '../pantallas/cuotas/Mes.tsx';
import { MesesYMonto } from '../pantallas/cuotas/MesesYMonto.tsx';
import { ElegirEscuela } from '../pantallas/ElegirEscuela.tsx';
import { Evento } from '../pantallas/eventos/Evento.tsx';
import { Eventos } from '../pantallas/eventos/Eventos.tsx';
import { DetalleDePedido } from '../pantallas/indumentaria/DetalleDePedido.tsx';
import { Pedidos } from '../pantallas/indumentaria/Pedidos.tsx';
import { Ingreso, IngresoPortal } from '../pantallas/Ingreso.tsx';
import { NoEncontrada } from '../pantallas/NoEncontrada.tsx';
import { NuevaContrasena } from '../pantallas/NuevaContrasena.tsx';
import { PagosPendientes } from '../pantallas/PagosPendientes.tsx';
import { AccesosDeSoporte } from '../pantallas/plataforma/AccesosDeSoporte.tsx';
import { DetalleDeEscuela } from '../pantallas/plataforma/DetalleDeEscuela.tsx';
import { Escuelas } from '../pantallas/plataforma/Escuelas.tsx';
import { RegistrarPago } from '../pantallas/RegistrarPago.tsx';
import { Registro } from '../pantallas/Registro.tsx';
import { DetalleDePreinscripcion } from '../pantallas/preinscripciones/DetalleDePreinscripcion.tsx';
import { Planilla } from '../pantallas/preinscripciones/Planilla.tsx';
import { Preinscripciones } from '../pantallas/preinscripciones/Preinscripciones.tsx';
import { FichaDeTutor } from '../pantallas/tutores/FichaDeTutor.tsx';
import { Tutores } from '../pantallas/tutores/Tutores.tsx';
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
      { path: '/registro', element: <Registro /> },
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
          { path: '/alumnos', element: <Alumnos /> },
          { path: '/alumnos/nuevo', element: <AltaDeAlumno /> },
          {
            path: '/alumnos/:id',
            element: <FichaDeAlumno />,
            children: [
              { index: true, element: <DatosDelAlumno /> },
              { path: 'familia', element: <Familia /> },
              { path: 'salud', element: <SaludDelAlumno /> },
              { path: 'permanencias', element: <Permanencias /> },
            ],
          },
          { path: '/tutores', element: <Tutores /> },
          { path: '/tutores/:id', element: <FichaDeTutor /> },
          { path: '/preinscripciones', element: <Preinscripciones />, children: [{ path: ':id', element: <DetalleDePreinscripcion /> }] },
          { path: '/preinscripciones/planilla', element: <Planilla /> },
          { path: '/cuotas/:id', element: <DetalleDeCuota /> },
          { path: '/cuotas/meses', element: <MesesYMonto /> },
          { path: '/cuotas/meses/:periodo', element: <Mes /> },
          { path: '/cuotas', element: <Cuotas /> },
          { path: '/eventos', element: <Eventos /> },
          { path: '/eventos/:id', element: <Evento /> },
          { path: '/indumentaria', element: <Pedidos /> },
          { path: '/indumentaria/:id', element: <DetalleDePedido /> },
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
          { path: '/administradores', element: <Administradores /> },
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
          { path: 'accesos-soporte', element: <AccesosDeSoporte /> },
        ],
      },
    ],
  },
  // Guía de estilo navegable (#43). Se descarga solo si se abre.
  { path: '/guia-de-estilo', HydrateFallback: Cargando, lazy: async () => ({ Component: (await import('../pantallas/guia-de-estilo/GuiaDeEstilo.tsx')).GuiaDeEstilo }) },
  { path: '*', element: <NoEncontrada /> },
];
