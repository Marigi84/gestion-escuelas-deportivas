import { contarBloqueantes } from '../sin-conexion/bandeja.ts';
import { borrarCopias } from '../sin-conexion/copia.ts';
import { borrarSesionGuardada } from './fuentes.ts';
import { urlApi } from '../api.ts';

export type ResultadoCierre =
  | { cerrada: true }
  /** Hay pagos sin enviar, rechazados o a confirmar: no se cierra (ADR-012). */
  | { cerrada: false; motivo: 'pagos-sin-enviar'; cantidad: number }
  | { cerrada: false; motivo: 'sin-conexion' | 'error' };

/**
 * Cierra la sesión del administrador. Con pagos pendientes, rechazados o a confirmar no la cierra.
 * Al cerrarla borra la sesión guardada y la copia de la escuela; la bandeja se conserva.
 */
export async function cerrarSesion(usuario: string): Promise<ResultadoCierre> {
  const cantidad = await contarBloqueantes(usuario);
  if (cantidad > 0) return { cerrada: false, motivo: 'pagos-sin-enviar', cantidad };
  try {
    // TODO(#32): agregar el token CSRF cuando exista el cliente de la API.
    const respuesta = await fetch(urlApi('/api/v1/sesion'), { method: 'DELETE', credentials: 'include' });
    // Un 401 significa que la sesión ya estaba cerrada en el servidor.
    if (!respuesta.ok && respuesta.status !== 401) return { cerrada: false, motivo: 'error' };
  } catch {
    return { cerrada: false, motivo: 'sin-conexion' };
  }
  borrarSesionGuardada();
  await borrarCopias();
  return { cerrada: true };
}
