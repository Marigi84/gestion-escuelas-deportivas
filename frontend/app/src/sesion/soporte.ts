import { api, datosDe } from '../api/cliente.ts';
import { terminarSesion, type ResultadoCierre } from './cierre.ts';

/** Entra en modo soporte a una escuela (RN-43): el servidor registra el acceso y crea una sesión que solo consulta. */
export const entrarEnSoporte = (id: string): Promise<ResultadoCierre> =>
  terminarSesion(() => datosDe(api.POST('/api/v1/plataforma/escuelas/{id}/soporte', { params: { path: { id } } })));

/** Vuelve a la plataforma. El servidor registra la hora de salida. */
export const salirDeSoporte = (): Promise<ResultadoCierre> => terminarSesion(() => datosDe(api.DELETE('/api/v1/plataforma/soporte')));
