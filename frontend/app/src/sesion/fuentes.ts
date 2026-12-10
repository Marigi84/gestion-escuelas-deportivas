import type { FuenteSesion, Sesion } from './tipos.ts';

/**
 * Pide la sesión al backend con la cookie de sesión (ADR-011).
 * Sin sesión el backend responde 401; cualquier otra falla también se trata como "sin sesión".
 * El cliente completo de la API (CSRF, Problem Details) llega con #32.
 */
export const sesionDelBackend: FuenteSesion = async () => {
  try {
    const respuesta = await fetch('/api/v1/sesion', { credentials: 'include', headers: { Accept: 'application/json' } });
    if (!respuesta.ok) return null;
    return (await respuesta.json()) as Sesion;
  } catch {
    return null;
  }
};

const CLAVE_SIMULADA = 'sesion-simulada';

/** Sesiones de ejemplo para probar cada zona mientras no exista el backend (#29). Datos ficticios. */
export const SESIONES_DE_EJEMPLO: Record<string, Sesion | null> = {
  'sin-sesion': null,
  admin: { usuario: 'Administración de prueba', rol: 'admin', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC' }, debeCambiarContrasena: false },
  tutor: { usuario: 'Tutor de prueba', rol: 'tutor', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC' }, debeCambiarContrasena: false },
  'tutor-otra-escuela': { usuario: 'Tutor de prueba', rol: 'tutor', escuela: { codigo: 'escuela-demo', nombre: 'Escuela Demo' }, debeCambiarContrasena: false },
  superadmin: { usuario: 'Superadministración de prueba', rol: 'superadmin', escuela: null, debeCambiarContrasena: false },
};

export function leerSesionSimulada(): string {
  return localStorage.getItem(CLAVE_SIMULADA) ?? 'sin-sesion';
}

export function guardarSesionSimulada(clave: string): void {
  localStorage.setItem(CLAVE_SIMULADA, clave);
}

/** Solo en desarrollo: la sesión elegida en el selector, guardada en el navegador. */
export const sesionSimulada: FuenteSesion = async () => SESIONES_DE_EJEMPLO[leerSesionSimulada()] ?? null;
