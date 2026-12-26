import { api } from '../api/cliente.ts';
import type { FuenteSesion, Sesion } from './tipos.ts';

const CLAVE_GUARDADA = 'sesion-guardada';
/** Sin conexión la sesión dura 8 horas desde el inicio y no se cierra por inactividad (ADR-011). */
export const HORAS_SIN_CONEXION = 8;

interface SesionGuardada {
  sesion: Sesion;
  /** Cuándo se vio por primera vez esta sesión con conexión, en ISO. */
  iniciadaEn: string;
}

function leerSesionGuardada(): SesionGuardada | null {
  try {
    const texto = localStorage.getItem(CLAVE_GUARDADA);
    return texto ? (JSON.parse(texto) as SesionGuardada) : null;
  } catch {
    return null;
  }
}

function guardarSesion(sesion: Sesion, ahora: Date): void {
  const previa = leerSesionGuardada();
  const mismaSesion = previa && previa.sesion.usuarioId === sesion.usuarioId && previa.sesion.escuela?.codigo === sesion.escuela?.codigo;
  const guardada: SesionGuardada = { sesion, iniciadaEn: mismaSesion ? previa.iniciadaEn : ahora.toISOString() };
  localStorage.setItem(CLAVE_GUARDADA, JSON.stringify(guardada));
}

/** Borra la sesión guardada para uso sin conexión (al cerrar sesión o cuando el servidor dice que no hay). */
export function borrarSesionGuardada(): void {
  localStorage.removeItem(CLAVE_GUARDADA);
}

/**
 * Pide la sesión al backend con la cookie de sesión (ADR-011).
 * - Responde OK: la guarda en el dispositivo, con la hora en que se vio por primera vez.
 * - Responde 401: no hay sesión; borra la guardada.
 * - Falla la RED: si el administrador ya inició sesión en este dispositivo hace menos de 8 horas, sigue con esa
 *   sesión. Sin conexión no se cierra por inactividad, solo a las 8 horas.
 * - Cualquier otra falla del servidor se trata como "sin sesión", sin borrar la guardada.
 */
export function crearSesionDelBackend(ahora: () => Date = () => new Date()): FuenteSesion {
  return async () => {
    let resultado;
    try {
      resultado = await api.GET('/api/v1/sesion');
    } catch (error) {
      // Una respuesta que no es JSON tampoco es una caída de red.
      return error instanceof SyntaxError ? null : sesionSinConexion(ahora());
    }
    if (resultado.response.status === 401) {
      borrarSesionGuardada();
      return null;
    }
    if (!resultado.data) return null;
    guardarSesion(resultado.data, ahora());
    return resultado.data;
  };
}

function sesionSinConexion(ahora: Date): Sesion | null {
  const guardada = leerSesionGuardada();
  if (!guardada || guardada.sesion.rol !== 'admin') return null;
  const horas = (ahora.getTime() - new Date(guardada.iniciadaEn).getTime()) / (60 * 60 * 1000);
  if (horas >= HORAS_SIN_CONEXION) {
    borrarSesionGuardada();
    return null;
  }
  return guardada.sesion;
}

export const sesionDelBackend: FuenteSesion = crearSesionDelBackend();

const CLAVE_SIMULADA = 'sesion-simulada';

/** Sesiones de ejemplo para probar cada zona sin backend, en desarrollo. Datos ficticios. */
export const SESIONES_DE_EJEMPLO: Record<string, Sesion | null> = {
  'sin-sesion': null,
  admin: { usuarioId: '2', usuario: 'Administración de prueba', rol: 'admin', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC', color: '#3D982C', escudo: null }, modoSoporte: false, puedeCambiarDeEscuela: false, debeCambiarContrasena: false },
  'admin-sin-escuela': { usuarioId: '2', usuario: 'Administración de prueba', rol: 'admin', escuela: null, modoSoporte: false, puedeCambiarDeEscuela: true, debeCambiarContrasena: false },
  tutor: { usuarioId: '3', usuario: 'Tutor de prueba', rol: 'tutor', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC', color: '#3D982C', escudo: null }, modoSoporte: false, puedeCambiarDeEscuela: false, debeCambiarContrasena: false },
  'tutor-otra-escuela': { usuarioId: '3', usuario: 'Tutor de prueba', rol: 'tutor', escuela: { codigo: 'escuela-demo', nombre: 'Escuela Demo', color: '#1F3FA8', escudo: null }, modoSoporte: false, puedeCambiarDeEscuela: false, debeCambiarContrasena: false },
  superadmin: { usuarioId: '1', usuario: 'Superadministración de prueba', rol: 'superadmin', escuela: null, modoSoporte: false, puedeCambiarDeEscuela: false, debeCambiarContrasena: false },
  soporte: { usuarioId: '1', usuario: 'Superadministración de prueba', rol: 'superadmin', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC', color: '#3D982C', escudo: null }, modoSoporte: true, puedeCambiarDeEscuela: false, debeCambiarContrasena: false },
};

export function leerSesionSimulada(): string {
  return localStorage.getItem(CLAVE_SIMULADA) ?? 'sin-sesion';
}

export function guardarSesionSimulada(clave: string): void {
  localStorage.setItem(CLAVE_SIMULADA, clave);
}

/** Solo en desarrollo: la sesión elegida en el selector, guardada en el navegador. */
export const sesionSimulada: FuenteSesion = async () => SESIONES_DE_EJEMPLO[leerSesionSimulada()] ?? null;
