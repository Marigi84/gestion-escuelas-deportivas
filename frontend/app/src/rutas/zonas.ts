import type { Sesion } from '../sesion/tipos.ts';

/** Las tres zonas con sesión de la aplicación (inventario de pantallas). */
export type Zona = 'admin' | 'portal' | 'plataforma';

/** P-01: el administrador de varias escuelas elige con cuál trabaja. */
export const ELEGIR_ESCUELA = '/elegir-escuela';

/** P-22: cambiar la contraseña propia. */
export const CAMBIAR_CONTRASENA = '/cambiar-contrasena';

/** Pantalla de inicio de cada usuario según su sesión. */
export function inicioDe(sesion: Sesion): string {
  if (sesion.debeCambiarContrasena) return CAMBIAR_CONTRASENA;
  switch (sesion.rol) {
    case 'admin':
      return sesion.escuela ? '/' : ELEGIR_ESCUELA;
    case 'tutor':
      return `/${sesion.escuela?.codigo}/portal`;
    case 'superadmin':
      return sesion.modoSoporte ? '/' : '/plataforma';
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
 * - Con cambio de contraseña obligatorio: a cambiarla, antes que cualquier otra cosa (RN-47).
 * - Administrador que todavía no eligió la escuela: a elegirla.
 * - Superadministrador en modo soporte: usa la zona de la escuela, no la plataforma (RN-43).
 * - Tutor de otra escuela: al ingreso del portal de esta escuela, porque las escuelas no se mezclan (RN-45).
 */
export function destinoSiNoPuede(sesion: Sesion | null, zona: Zona, codigoEscuela?: string): string | null {
  if (!sesion) return ingresoDe(zona, codigoEscuela);
  if (sesion.debeCambiarContrasena) return CAMBIAR_CONTRASENA;
  const zonaDelRol = { admin: 'admin', tutor: 'portal', superadmin: sesion.modoSoporte ? 'admin' : 'plataforma' }[sesion.rol];
  if (zona !== zonaDelRol) return inicioDe(sesion);
  if (zona === 'admin' && !sesion.escuela) return ELEGIR_ESCUELA;
  if (zona === 'portal' && sesion.escuela?.codigo !== codigoEscuela) return ingresoDe(zona, codigoEscuela);
  return null;
}
