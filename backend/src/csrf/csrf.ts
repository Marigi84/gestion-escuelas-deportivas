import { timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';
import { crearToken } from '../comun/cookies.js';
import type { Configuracion } from '../comun/configuracion.js';

/** El encabezado que lleva el token en los pedidos que modifican datos (ADR-011). */
export const ENCABEZADO_CSRF = 'x-csrf-token';

/**
 * La cookie del token. Con el prefijo `__Host-` el navegador solo la acepta si la puso este mismo host por
 * HTTPS: otro subdominio de sportgestor.com.ar no puede pisarla. En desarrollo no hay HTTPS, así que va sin él.
 */
export function cookieCsrf(configuracion: Configuracion): { nombre: string; segura: boolean } {
  return configuracion.entorno === 'local'
    ? { nombre: 'csrf', segura: false }
    : { nombre: '__Host-csrf', segura: true };
}

/** Guarda el token en la cookie y lo devuelve. Sin `token`, crea uno nuevo: al iniciar y al cerrar la sesión (ADR-011). */
export function guardarCookieCsrf(respuesta: Response, configuracion: Configuracion, token = crearToken()): string {
  const { nombre, segura } = cookieCsrf(configuracion);
  respuesta.cookie(nombre, token, { httpOnly: true, secure: segura, sameSite: 'lax', path: '/' });
  return token;
}

export function coinciden(uno: string, otro: string): boolean {
  const [a, b] = [Buffer.from(uno), Buffer.from(otro)];
  return a.length === b.length && timingSafeEqual(a, b);
}
