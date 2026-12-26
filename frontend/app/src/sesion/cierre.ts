import { api, datosDe } from '../api/cliente.ts';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { ErrorDeApi } from '../api/errores.ts';
import { contarBloqueantes } from '../sin-conexion/bandeja.ts';
import { borrarCopias } from '../sin-conexion/copia.ts';
import { borrarSesionGuardada } from './fuentes.ts';

/** Por qué no se pudo cerrar la sesión o cambiar de escuela. */
export type MotivoSinCerrar =
  /** Hay pagos sin enviar, rechazados o a confirmar (ADR-012). `deOtraEscuela`: ninguno es de la escuela activa. */
  | { motivo: 'pagos-sin-enviar'; cantidad: number; deOtraEscuela: boolean }
  | { motivo: 'sin-conexion' }
  | { motivo: 'error'; error: ErrorDeApi };

export type ResultadoCierre = { cerrada: true } | ({ cerrada: false } & MotivoSinCerrar);

/** Hace el pedido y olvida lo de la sesión anterior: el token CSRF, la sesión guardada y la copia. La bandeja se conserva. */
export async function terminarSesion(pedido: () => Promise<unknown>): Promise<ResultadoCierre> {
  try {
    await pedido();
  } catch (error) {
    if (!(error instanceof ErrorDeApi)) return { cerrada: false, motivo: 'sin-conexion' };
    return { cerrada: false, motivo: 'error', error };
  }
  olvidarTokenCsrf();
  borrarSesionGuardada();
  await borrarCopias();
  return { cerrada: true };
}

/** Cierra la sesión del administrador. Con pagos pendientes, rechazados o a confirmar, de cualquier escuela, no la cierra. */
export async function cerrarSesion(usuarioId: string, escuela?: string): Promise<ResultadoCierre> {
  const cantidad = await contarBloqueantes(usuarioId);
  if (cantidad > 0) {
    const deOtraEscuela = (await contarBloqueantes(usuarioId, escuela)) === 0;
    return { cerrada: false, motivo: 'pagos-sin-enviar', cantidad, deOtraEscuela };
  }
  return terminarSesion(() =>
    datosDe(api.DELETE('/api/v1/sesion')).catch((error: unknown) => {
      // Un 401 significa que la sesión ya estaba cerrada en el servidor.
      if (!(error instanceof ErrorDeApi && error.estado === 401)) throw error;
    }),
  );
}

/**
 * Elige la escuela al ingresar, o la cambia: el servidor crea una sesión nueva. Con pagos sin enviar de la escuela
 * activa no se puede (ADR-012); los de otra no lo impiden, porque se envían justamente al pasar a esa.
 */
export async function elegirEscuela(usuarioId: string, actual: string | undefined, nueva: string): Promise<ResultadoCierre> {
  const cantidad = actual === undefined ? 0 : await contarBloqueantes(usuarioId, actual);
  if (cantidad > 0) return { cerrada: false, motivo: 'pagos-sin-enviar', cantidad, deOtraEscuela: false };
  return terminarSesion(() => datosDe(api.POST('/api/v1/sesion', { body: { escuela: nueva } })));
}
