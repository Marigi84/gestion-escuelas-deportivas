import type { Esquemas } from './cliente.ts';
import type { Problema } from './errores.ts';
import { direccionDeLaApi } from './url.ts';

const ENCABEZADO = 'X-CSRF-Token';
const SOLO_LECTURA = ['GET', 'HEAD', 'OPTIONS'];

let tokenGuardado: string | null = null;

/** Olvida el token: el próximo pedido que modifique datos pide uno nuevo. */
export function olvidarTokenCsrf(): void {
  tokenGuardado = null;
}

async function obtenerToken(signal: AbortSignal): Promise<string> {
  if (tokenGuardado) return tokenGuardado;
  const respuesta = await fetch(new Request(`${direccionDeLaApi()}/api/v1/csrf`, { credentials: 'include', signal }));
  if (!respuesta.ok) throw new Error(`No se pudo pedir el token CSRF (${respuesta.status})`);
  tokenGuardado = ((await respuesta.json()) as Esquemas['TokenCsrf']).token;
  return tokenGuardado;
}

async function esRechazoPorCsrf(respuesta: Response): Promise<boolean> {
  if (respuesta.status !== 403) return false;
  const problema = (await respuesta.clone().json().catch(() => null)) as Problema | null;
  return problema?.codigo === 'CSRF';
}

/**
 * `fetch` con la protección CSRF (ADR-011): a los pedidos que modifican datos les agrega el token en el encabezado
 * `X-CSRF-Token`. El token se pide una vez y queda en memoria. Si el servidor ya no lo acepta (por ejemplo, el
 * navegador borró la cookie), pide otro y reintenta una sola vez: el pedido rechazado no llegó a hacer nada.
 */
export async function fetchConCsrf(pedido: Request): Promise<Response> {
  if (SOLO_LECTURA.includes(pedido.method)) return fetch(pedido);

  const reintento = pedido.clone();
  pedido.headers.set(ENCABEZADO, await obtenerToken(pedido.signal));
  const respuesta = await fetch(pedido);
  if (!(await esRechazoPorCsrf(respuesta))) return respuesta;

  olvidarTokenCsrf();
  reintento.headers.set(ENCABEZADO, await obtenerToken(pedido.signal));
  return fetch(reintento);
}
