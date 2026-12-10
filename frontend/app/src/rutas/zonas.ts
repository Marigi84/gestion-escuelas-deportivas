import type { Sesion } from '../sesion/tipos.ts';

/** Las tres zonas con sesión de la aplicación (inventario de pantallas). */
export type Zona = 'admin' | 'portal' | 'plataforma';

/** Pantalla de inicio de cada usuario según su sesión. */
export function inicioDe(sesion: Sesion): string {
  switch (sesion.rol) {
    case 'admin':
      return '/';
    case 'tutor':
      return `/${sesion.escuela?.codigo}/portal`;
    case 'superadmin':
      return '/plataforma';
  }
}

/** Pantalla de ingreso de cada zona: P-30 para administración y superadministración, P-35 para el portal. */
export function ingresoDe(zona: Zona, codigoEscuela?: string): string {
  return zona === 'portal' ? `/${codigoEscuela}/portal/ingreso` : '/ingreso';
}

/**
 * Decide si la sesión puede ver una zona. Devuelve `null` si puede, o la dirección a la que hay que llevarla.
 * - Sin sesión: al ingreso de la zona.
 * - Con sesión de otro rol: al inicio de su propia zona.
 * - Tutor de otra escuela: al ingreso del portal de esta escuela, porque las escuelas no se mezclan (RN-45).
 */
export function destinoSiNoPuede(sesion: Sesion | null, zona: Zona, codigoEscuela?: string): string | null {
  if (!sesion) return ingresoDe(zona, codigoEscuela);
  const rolDeLaZona = { admin: 'admin', portal: 'tutor', plataforma: 'superadmin' }[zona];
  if (sesion.rol !== rolDeLaZona) return inicioDe(sesion);
  if (zona === 'portal' && sesion.escuela?.codigo !== codigoEscuela) return ingresoDe(zona, codigoEscuela);
  return null;
}
