import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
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

const FORMATO = /^[\w-]{43}$/;

export function crearToken(): string {
  return randomBytes(32).toString('base64url');
}

/** El token de la cookie, o `null` si no hay o no tiene el formato de los que crea la API. */
export function leerCookieCsrf(pedido: Request, nombre: string): string | null {
  for (const cookie of (pedido.headers.cookie ?? '').split(';')) {
    const [clave, valor = ''] = cookie.trim().split('=');
    if (clave === nombre) return FORMATO.test(valor) ? valor : null;
  }
  return null;
}

export function coinciden(uno: string, otro: string): boolean {
  const [a, b] = [Buffer.from(uno), Buffer.from(otro)];
  return a.length === b.length && timingSafeEqual(a, b);
}
