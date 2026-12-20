import { baseLocal } from './base-local.ts';
import { registrarPedido } from './conectividad.ts';
import type { CopiaEscuela, RegistroCopia } from './tipos.ts';
import { urlApi } from '../api.ts';

/** A los 7 días sin sincronizar se borra la copia de la escuela (ADR-011, ADR-012). */
export const DIAS_DE_VIDA_DE_LA_COPIA = 7;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

/**
 * Descarga la copia completa de la escuela y la guarda con la hora de la descarga.
 * Si el pedido falla no toca la copia que ya había.
 */
export async function descargarCopia(escuela: string, ahora: Date = new Date()): Promise<RegistroCopia> {
  let respuesta: Response;
  try {
    respuesta = await fetch(urlApi('/api/v1/copia-escuela'), { credentials: 'include', headers: { Accept: 'application/json' } });
  } catch (error) {
    registrarPedido(false);
    throw error;
  }
  registrarPedido(true);
  if (!respuesta.ok) throw new Error(`No se pudo descargar la copia de la escuela (${respuesta.status})`);
  const datos = (await respuesta.json()) as CopiaEscuela;
  const registro: RegistroCopia = { escuela, datos, actualizadaEn: ahora.toISOString() };
  await baseLocal.copia.put(registro);
  return registro;
}

export function leerCopia(escuela: string): Promise<RegistroCopia | undefined> {
  return baseLocal.copia.get(escuela);
}

/** Borra las copias de más de 7 días. La bandeja no se toca nunca. Devuelve cuántas copias borró. */
export async function borrarCopiaVencida(ahora: Date = new Date()): Promise<number> {
  const limite = ahora.getTime() - DIAS_DE_VIDA_DE_LA_COPIA * MS_POR_DIA;
  const vencidas = (await baseLocal.copia.toArray()).filter((c) => new Date(c.actualizadaEn).getTime() < limite);
  await baseLocal.copia.bulkDelete(vencidas.map((c) => c.escuela));
  return vencidas.length;
}

/** Al cerrar sesión se borra toda la copia. La bandeja se conserva (ADR-012). */
export async function borrarCopias(): Promise<void> {
  await baseLocal.copia.clear();
}
