import type { CookieOptions, Response } from 'express';
import type { Configuracion } from '../comun/configuracion.js';

const segura = (configuracion: Configuracion): boolean => configuracion.entorno !== 'local';

/** Con `__Host-` el navegador solo la acepta si la puso este mismo host por HTTPS. En desarrollo no hay HTTPS. */
export const nombreDeLaCookie = (configuracion: Configuracion): string => (segura(configuracion) ? '__Host-sesion' : 'sesion');

const opciones = (configuracion: Configuracion): CookieOptions => ({
  httpOnly: true,
  secure: segura(configuracion),
  sameSite: 'lax',
  path: '/',
});

/** La cookie dura lo mismo que la sesión como máximo; que siga vigente lo decide siempre el servidor. */
export function guardarCookieDeSesion(respuesta: Response, configuracion: Configuracion, token: string, venceEn: Date): void {
  respuesta.cookie(nombreDeLaCookie(configuracion), token, { ...opciones(configuracion), expires: venceEn });
}

export function borrarCookieDeSesion(respuesta: Response, configuracion: Configuracion): void {
  respuesta.clearCookie(nombreDeLaCookie(configuracion), opciones(configuracion));
}
