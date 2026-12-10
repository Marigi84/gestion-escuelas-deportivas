/** Rol del usuario de la sesión (ADR-011). */
export type Rol = 'admin' | 'tutor' | 'superadmin';

/** Datos de la sesión actual, como los devuelve `GET /api/v1/sesion` (api.md). */
export interface Sesion {
  usuario: string;
  rol: Rol;
  /** Escuela activa: la elegida por el administrador o la del portal por el que entró el tutor. */
  escuela: { codigo: string; nombre: string } | null;
  debeCambiarContrasena: boolean;
}

/** De dónde sale la sesión: el backend o, en desarrollo, el simulador. */
export type FuenteSesion = () => Promise<Sesion | null>;
