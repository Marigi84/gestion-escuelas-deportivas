import {
  IconBuilding, IconCalendarDollar, IconCash, IconChartBar, IconHistory, IconHome, IconReceipt, IconSettings, IconShirt, IconTrophy, IconUsers, type Icon,
} from '@tabler/icons-react';
import type { Sesion } from '../sesion/tipos.ts';

export interface OpcionDeMenu {
  texto: string;
  ruta: string;
  /** Funciona sin internet: Registrar pago (P-14) y Pagos pendientes (P-15). */
  sinConexion?: boolean;
}

export interface GrupoDeMenu {
  texto: string;
  icono: Icon;
  opciones: OpcionDeMenu[];
}

export interface MenuDeZona {
  nombre: string;
  /** Una opción suelta lleva directo a su pantalla; un grupo se despliega. */
  entradas: ((OpcionDeMenu & { icono: Icon }) | GrupoDeMenu)[];
}

/** Menú del administrador (inventario de pantallas, "Elementos comunes"). Mensajes se agrega con #109, en M3. */
const ADMINISTRACION: MenuDeZona = {
  nombre: 'Menú de administración',
  entradas: [
    { texto: 'Inicio', ruta: '/', icono: IconHome },
    {
      texto: 'Alumnos',
      icono: IconUsers,
      opciones: [
        { texto: 'Listado', ruta: '/alumnos' },
        { texto: 'Tutores', ruta: '/tutores' },
        { texto: 'Preinscripciones', ruta: '/preinscripciones' },
      ],
    },
    {
      texto: 'Cuotas',
      icono: IconCalendarDollar,
      opciones: [
        { texto: 'Meses y monto', ruta: '/cuotas/meses' },
        { texto: 'Cuotas del mes', ruta: '/cuotas' },
      ],
    },
    { texto: 'Eventos', ruta: '/eventos', icono: IconTrophy },
    { texto: 'Indumentaria', ruta: '/indumentaria', icono: IconShirt },
    {
      texto: 'Cobros',
      icono: IconCash,
      opciones: [
        { texto: 'Registrar pago', ruta: '/cobros/nuevo', sinConexion: true },
        { texto: 'Pagos pendientes', ruta: '/cobros/pendientes', sinConexion: true },
        { texto: 'Pagos y operaciones', ruta: '/cobros/operaciones' },
        { texto: 'Recibos', ruta: '/cobros/recibos' },
        { texto: 'Devoluciones', ruta: '/cobros/devoluciones' },
      ],
    },
    { texto: 'Reportes', ruta: '/reportes', icono: IconChartBar },
    {
      texto: 'Configuración',
      icono: IconSettings,
      opciones: [
        { texto: 'Escuela', ruta: '/configuracion' },
        { texto: 'Administradores', ruta: '/administradores' },
      ],
    },
  ],
};

const PLATAFORMA: MenuDeZona = {
  nombre: 'Menú de la plataforma',
  entradas: [
    { texto: 'Escuelas', ruta: '/plataforma', icono: IconBuilding },
    { texto: 'Accesos en modo soporte', ruta: '/plataforma/accesos-soporte', icono: IconHistory },
  ],
};

const portal = (escuela: string): MenuDeZona => ({
  nombre: 'Menú del portal',
  entradas: [
    { texto: 'Mis alumnos', ruta: `/${escuela}/portal`, icono: IconUsers },
    { texto: 'Pagos', ruta: `/${escuela}/portal/pagos`, icono: IconCash },
    { texto: 'Recibos', ruta: `/${escuela}/portal/recibos`, icono: IconReceipt },
  ],
});

/** En modo soporte, el del administrador sin las pantallas para cobrar: solo se consulta (RN-43). */
const SOPORTE: MenuDeZona = {
  ...ADMINISTRACION,
  entradas: ADMINISTRACION.entradas.map((entrada) =>
    'opciones' in entrada ? { ...entrada, opciones: entrada.opciones.filter((opcion) => !opcion.sinConexion) } : entrada,
  ),
};

/** El menú de cada rol. Cada usuario ve solo el suyo. */
export function menuDe(sesion: Sesion): MenuDeZona {
  switch (sesion.rol) {
    case 'admin':
      return ADMINISTRACION;
    case 'tutor':
      return portal(sesion.escuela?.codigo ?? '');
    case 'superadmin':
      return sesion.modoSoporte ? SOPORTE : PLATAFORMA;
  }
}
