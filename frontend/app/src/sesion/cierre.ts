import { api, datosDe } from '../api/cliente.ts';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { ErrorDeApi } from '../api/errores.ts';
import { contarBloqueantes } from '../sin-conexion/bandeja.ts';
import { borrarCopias } from '../sin-conexion/copia.ts';
import { borrarSesionGuardada } from './fuentes.ts';

export type ResultadoCierre =
  | { cerrada: true }
  /** Hay pagos sin enviar, rechazados o a confirmar: no se cierra (ADR-012). */
  | { cerrada: false; motivo: 'pagos-sin-enviar'; cantidad: number }
  | { cerrada: false; motivo: 'sin-conexion' }
  | { cerrada: false; motivo: 'error'; error: ErrorDeApi };

/**
 * Cierra la sesión del administrador. Con pagos pendientes, rechazados o a confirmar no la cierra.
 * Al cerrarla borra la sesión guardada y la copia de la escuela; la bandeja se conserva.
 */
export async function cerrarSesion(usuario: string): Promise<ResultadoCierre> {
  const cantidad = await contarBloqueantes(usuario);
  if (cantidad > 0) return { cerrada: false, motivo: 'pagos-sin-enviar', cantidad };
  try {
    await datosDe(api.DELETE('/api/v1/sesion'));
  } catch (error) {
    if (!(error instanceof ErrorDeApi)) return { cerrada: false, motivo: 'sin-conexion' };
    // Un 401 significa que la sesión ya estaba cerrada en el servidor.
    if (error.estado !== 401) return { cerrada: false, motivo: 'error', error };
  }
  olvidarTokenCsrf();
  borrarSesionGuardada();
  await borrarCopias();
  return { cerrada: true };
}
