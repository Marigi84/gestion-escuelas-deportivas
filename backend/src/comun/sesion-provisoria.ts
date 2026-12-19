import type { ContextoDeEscuela } from './base-de-datos';
import type { Configuracion } from './configuracion';
import { NoAutenticadoError } from './errores';

/**
 * PROVISORIO hasta el inicio de sesión (ADR-011): escuela 1 y su administrador de los datos
 * ficticios. Se usa solo fuera de producción; en producción responde 401.
 * Lo comparten los endpoints que todavía no tienen sesión (pagos y copia de la escuela).
 */
export function contextoProvisorio(configuracion: Configuracion): ContextoDeEscuela {
  if (configuracion.entorno === 'produccion') throw new NoAutenticadoError();
  return { escuelaId: 1n, usuarioId: 2n };
}
