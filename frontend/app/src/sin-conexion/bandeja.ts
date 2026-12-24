import { baseLocal } from './base-local.ts';
import type { DatosPago, EstadoOperacion, OperacionBandeja } from './tipos.ts';

/** Cuántos pagos ya resueltos (confirmados o en espera) se guardan para mostrar "Últimos confirmados". */
const RESUELTOS_A_CONSERVAR = 10;

const ESTADOS_BLOQUEANTES: EstadoOperacion[] = ['pendiente', 'rechazado', 'requiere_confirmacion'];
const ESTADOS_DESCARTABLES: EstadoOperacion[] = ['pendiente', 'rechazado', 'requiere_confirmacion'];

async function siguienteOrden(): Promise<number> {
  const ultima = await baseLocal.bandeja.orderBy('orden').last();
  return (ultima?.orden ?? 0) + 1;
}

/** Guarda un pago nuevo como pendiente, al final de la bandeja. Su uuid no cambia en los reintentos. */
export function cargarPago(
  escuela: string,
  usuario: string,
  pago: DatosPago,
  ahora: Date = new Date(),
  sinConexion: boolean = typeof navigator === 'undefined' ? true : !navigator.onLine,
): Promise<OperacionBandeja> {
  return baseLocal.transaction('rw', baseLocal.bandeja, async () => {
    const operacion: OperacionBandeja = {
      id: crypto.randomUUID(),
      escuela,
      usuario,
      orden: await siguienteOrden(),
      cargadoEn: ahora.toISOString(),
      pago,
      sinConexion,
      estado: 'pendiente',
      intentos: 0,
    };
    await baseLocal.bandeja.add(operacion);
    return operacion;
  });
}

/** Los pagos que cargó el usuario (`usuarioId` de la sesión), en orden de carga. Con `escuela`, solo los de esa. */
export function listar(usuario: string, escuela?: string): Promise<OperacionBandeja[]> {
  const pagos = baseLocal.bandeja.where('usuario').equals(usuario);
  return (escuela === undefined ? pagos : pagos.filter((o) => o.escuela === escuela)).sortBy('orden');
}

/** Los pendientes del usuario en la escuela, en el orden en que se cargaron: es el orden de envío. */
export async function pendientesDeEnvio(escuela: string, usuario: string): Promise<OperacionBandeja[]> {
  return (await listar(usuario, escuela)).filter((o) => o.estado === 'pendiente');
}

/**
 * Descarta un pago de la bandeja. Solo se puede si está pendiente, rechazado o requiere confirmación.
 * La confirmación ("es plata que la familia ya entregó") la pide la pantalla antes de llamar acá.
 */
export async function descartar(id: string): Promise<void> {
  await baseLocal.transaction('rw', baseLocal.bandeja, async () => {
    const operacion = await baseLocal.bandeja.get(id);
    if (!operacion) return;
    if (!ESTADOS_DESCARTABLES.includes(operacion.estado)) {
      throw new Error(`No se puede descartar un pago ${operacion.estado}`);
    }
    await baseLocal.bandeja.delete(id);
  });
}

/**
 * Corrige un pago rechazado y lo reenvía: crea una operación NUEVA (uuid nuevo, al final de la bandeja)
 * y quita la rechazada, porque el servidor nunca la registró.
 */
export function corregirYReenviar(id: string, pagoCorregido: DatosPago, ahora: Date = new Date()): Promise<OperacionBandeja> {
  return baseLocal.transaction('rw', baseLocal.bandeja, async () => {
    const vieja = await baseLocal.bandeja.get(id);
    if (!vieja) throw new Error('El pago ya no está en la bandeja');
    if (vieja.estado !== 'rechazado') throw new Error('Solo se corrige un pago rechazado');
    const nueva: OperacionBandeja = {
      id: crypto.randomUUID(),
      escuela: vieja.escuela,
      usuario: vieja.usuario,
      orden: await siguienteOrden(),
      cargadoEn: ahora.toISOString(),
      pago: pagoCorregido,
      sinConexion: vieja.sinConexion,
      estado: 'pendiente',
      intentos: 0,
    };
    await baseLocal.bandeja.delete(id);
    await baseLocal.bandeja.add(nueva);
    return nueva;
  });
}

/** El administrador confirma un posible duplicado (RN-12): vuelve a pendiente y se reenvía con la confirmación. */
export async function confirmarPosibleDuplicado(id: string): Promise<void> {
  await baseLocal.transaction('rw', baseLocal.bandeja, async () => {
    const operacion = await baseLocal.bandeja.get(id);
    if (operacion?.estado !== 'requiere_confirmacion') throw new Error('El pago no está esperando confirmación');
    await baseLocal.bandeja.update(id, { estado: 'pendiente', confirmarPosibleDuplicado: true, motivo: undefined, codigo: undefined, intentos: 0, ultimoIntentoEn: undefined });
  });
}

/** Hay pagos que faltan resolver: pendientes, rechazados o a confirmar. Con esto no se puede cerrar sesión. */
export async function hayBloqueantes(usuario: string): Promise<boolean> {
  return (await contarBloqueantes(usuario)) > 0;
}

export async function contarBloqueantes(usuario: string, escuela?: string): Promise<number> {
  return (await listar(usuario, escuela)).filter((o) => ESTADOS_BLOQUEANTES.includes(o.estado)).length;
}

/** Guarda lo que respondió el servidor y deja solo los últimos pagos resueltos. */
export async function guardarResultado(id: string, cambios: Partial<OperacionBandeja>): Promise<void> {
  await baseLocal.transaction('rw', baseLocal.bandeja, async () => {
    await baseLocal.bandeja.update(id, cambios);
    const operacion = await baseLocal.bandeja.get(id);
    if (!operacion || (operacion.estado !== 'confirmado' && operacion.estado !== 'en_espera')) return;
    const resueltas = (await listar(operacion.usuario)).filter((o) => o.estado === 'confirmado' || o.estado === 'en_espera');
    const sobran = resueltas.slice(0, Math.max(0, resueltas.length - RESUELTOS_A_CONSERVAR));
    await baseLocal.bandeja.bulkDelete(sobran.map((o) => o.id));
  });
}

/** Cuántos pagos sin resolver hay en este dispositivo, de cualquier usuario: se avisa en la pantalla de ingreso. */
export function contarSinEnviarEnElDispositivo(): Promise<number> {
  return baseLocal.bandeja.filter((o) => ESTADOS_BLOQUEANTES.includes(o.estado)).count();
}
