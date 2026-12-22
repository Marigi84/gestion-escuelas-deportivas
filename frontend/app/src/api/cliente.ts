import createClient from 'openapi-fetch';
import type { components, paths } from './contrato.ts';
import { fetchConCsrf } from './csrf.ts';
import { ErrorDeApi, type Problema } from './errores.ts';
import { direccionDeLaApi } from './url.ts';

/** Los datos que viajan por la API, con el nombre que tienen en el contrato: `Esquemas['Sesion']`. */
export type Esquemas = components['schemas'];

/**
 * Cliente de la API. Las rutas, los datos que piden y los que devuelven salen del contrato del backend
 * (`contrato.ts`, generado con `npm run api:generar`): si el backend cambia, la aplicación no compila hasta
 * adaptarse. Manda siempre la cookie de sesión y, en los pedidos que modifican datos, el token CSRF (ADR-011).
 *
 * Devuelve `{ data, error, response }` sin lanzar los errores de la API; para que los lance, ver `datosDe`.
 */
export const api = createClient<paths>({
  baseUrl: direccionDeLaApi(),
  credentials: 'include',
  headers: { Accept: 'application/json' },
  fetch: fetchConCsrf,
});

/**
 * Los datos de una respuesta, o un `ErrorDeApi` si la API respondió con un error:
 * `const copia = await datosDe(api.GET('/api/v1/copia-escuela'))`.
 */
export async function datosDe<Datos>(pedido: Promise<{ data?: Datos; error?: unknown; response: Response }>): Promise<Datos> {
  const { data, error, response } = await pedido;
  if (!response.ok) throw new ErrorDeApi(response.status, comoProblema(error));
  return data as Datos;
}

/** El error de una respuesta como Problem Details, o `undefined` si no lo es (por ejemplo, la página de error de un proxy). */
export function comoProblema(error: unknown): Problema | undefined {
  return typeof error === 'object' && error !== null ? (error as Problema) : undefined;
}
