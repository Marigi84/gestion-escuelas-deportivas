import type { Esquemas } from '../api/cliente.ts';

/** Datos de la sesión actual, como los devuelve `GET /api/v1/sesion`. */
export type Sesion = Esquemas['Sesion'];

/** Rol del usuario de la sesión (ADR-011). */
export type Rol = Sesion['rol'];

/** De dónde sale la sesión: el backend o, en desarrollo, el simulador. */
export type FuenteSesion = () => Promise<Sesion | null>;
