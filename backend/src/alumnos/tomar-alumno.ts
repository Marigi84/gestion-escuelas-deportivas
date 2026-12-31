import type { Transaccion } from '../comun/base-de-datos.js';
import { NoEncontradoError } from '../comun/errores.js';
import { NO_EXISTE_EL_ALUMNO } from './alumnos.service.js';

/**
 * Bloquea al alumno hasta el final de la transacción y dice si está activo. Mientras tanto, nadie lo da de baja ni toca
 * sus deudas: primero se toma al alumno y después la deuda, en todas las transacciones.
 */
export async function tomarAlumno(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<{ activo: boolean }> {
  const filas = await tx.$queryRaw<unknown[]>`select 1 as ok from alumno where escuela_id = ${escuelaId} and id = ${id} for update`;
  if (filas.length === 0) throw new NoEncontradoError(NO_EXISTE_EL_ALUMNO);
  // Aparte del bloqueo, para ver una baja que se confirmó mientras se esperaba.
  const activa = await tx.permanencia.findFirst({ where: { escuela_id: escuelaId, alumno_id: id, fecha_baja: null }, select: { id: true } });
  return { activo: activa !== null };
}
