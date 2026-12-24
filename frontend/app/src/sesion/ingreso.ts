import { api, datosDe } from '../api/cliente.ts';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { borrarSesionGuardada } from './fuentes.ts';

/** Inicia sesión. El servidor renueva el token CSRF y las 8 horas sin conexión empiezan a contar de nuevo (ADR-011). */
export async function ingresar(mail: string, contrasena: string): Promise<void> {
  await datosDe(api.POST('/api/v1/sesion', { body: { mail, contrasena } }));
  olvidarTokenCsrf();
  borrarSesionGuardada();
}
