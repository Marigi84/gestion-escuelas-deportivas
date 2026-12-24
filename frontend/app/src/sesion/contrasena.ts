import { api, datosDe } from '../api/cliente.ts';

/** El mismo mínimo que exige la API. */
export const LARGO_MINIMO = 8;

/** Pide el enlace por mail. Responde igual exista o no la cuenta (RN-47). */
export const pedirEnlace = (mail: string): Promise<unknown> =>
  datosDe(api.POST('/api/v1/publico/restablecimientos-contrasena', { body: { mail } }));

/** Fija la contraseña con el enlace del mail. Se cierran todas las sesiones de la persona. */
export const usarEnlace = (token: string, contrasena: string): Promise<unknown> =>
  datosDe(api.PUT('/api/v1/publico/restablecimientos-contrasena/{token}', { params: { path: { token } }, body: { contrasena } }));

/** Cambia la contraseña propia. Se cierran las demás sesiones. */
export const cambiarContrasena = (actual: string, nueva: string): Promise<unknown> =>
  datosDe(api.PUT('/api/v1/sesion/contrasena', { body: { actual, nueva } }));
