import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';

const FORMATO = /^[\w-]{43}$/;

/** Un valor al azar de 256 bits, imposible de adivinar: el token CSRF, el identificador de sesión y los enlaces por mail. */
export function crearToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Lo que se guarda en la base de un identificador: solo su hash, que no sirve para usarlo. */
export const hashDeToken = (token: string): string => createHash('sha256').update(token).digest('hex');

/** El token de una cookie, o `null` si no está o no tiene el formato de los que crea la API. */
export function leerTokenDeCookie(pedido: Request, nombre: string): string | null {
  for (const cookie of (pedido.headers.cookie ?? '').split(';')) {
    const [clave, valor = ''] = cookie.trim().split('=');
    if (clave === nombre) return FORMATO.test(valor) ? valor : null;
  }
  return null;
}
