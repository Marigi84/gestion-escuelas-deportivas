import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { problema, respuesta } from '../sin-conexion/servidor-falso.ts';
import { api, datosDe } from './cliente.ts';
import { olvidarTokenCsrf } from './csrf.ts';
import { ErrorDeApi } from './errores.ts';

/** Backend que da un token nuevo cada vez que se lo piden y solo acepta el último, como si la cookie cambiara. */
let tokenVigente: number;
let pedidos: Request[];
let responder: (pedido: Request) => Response;

beforeEach(() => {
  olvidarTokenCsrf();
  tokenVigente = 0;
  pedidos = [];
  responder = () => new Response(null, { status: 204 });
  vi.stubGlobal('fetch', async (pedido: Request) => {
    pedidos.push(pedido);
    if (pedido.url.endsWith('/api/v1/csrf')) return respuesta(200, { token: `token-${++tokenVigente}` });
    if (pedido.method !== 'GET' && pedido.headers.get('X-CSRF-Token') !== `token-${tokenVigente}`) return problema(403, 'Falta el token.', 'CSRF');
    return responder(pedido);
  });
});
afterEach(() => vi.unstubAllGlobals());

const lista = () => pedidos.map((p) => `${p.method} ${new URL(p.url).pathname}`);
const PAGO = {
  operacionId: '7d5f1f0e-3f43-4a55-8a53-0e6b0f1c2d3e',
  formaPagoId: 1,
  fechaPago: '2026-12-24',
  importe: '12500.00',
  sinConexion: false,
  partes: [{ alumnoId: '101', concepto: 'cuotas' as const, importe: '12500.00' }],
};

describe('token CSRF', () => {
  it('las consultas no lo piden y mandan la cookie de sesión', async () => {
    responder = () => respuesta(200, {});
    await api.GET('/api/v1/sesion');
    expect(lista()).toEqual(['GET /api/v1/sesion']);
    expect(pedidos[0].credentials).toBe('include');
  });

  it('lo pide antes del primer pedido que modifica y después lo reutiliza', async () => {
    await api.DELETE('/api/v1/sesion');
    await api.DELETE('/api/v1/sesion');
    expect(lista()).toEqual(['GET /api/v1/csrf', 'DELETE /api/v1/sesion', 'DELETE /api/v1/sesion']);
  });

  it('si el servidor ya no acepta el token, pide otro y reenvía el mismo pedido completo', async () => {
    await api.DELETE('/api/v1/sesion');
    tokenVigente = 7;
    responder = () => respuesta(201, { repetida: false });
    const { response } = await api.POST('/api/v1/pagos', { body: PAGO });
    expect(response.status).toBe(201);
    expect(lista().slice(2)).toEqual(['POST /api/v1/pagos', 'GET /api/v1/csrf', 'POST /api/v1/pagos']);
    expect(await pedidos.at(-1)!.json()).toEqual(PAGO);
  });

  it('reintenta una sola vez, y nunca si el 403 es por falta de permiso', async () => {
    responder = () => problema(403, 'Falta el token.', 'CSRF');
    expect((await api.DELETE('/api/v1/sesion')).response.status).toBe(403);
    expect(lista().filter((p) => p.startsWith('DELETE'))).toHaveLength(2);

    pedidos = [];
    responder = () => problema(403, 'No tenés permiso.');
    expect((await api.DELETE('/api/v1/sesion')).response.status).toBe(403);
    expect(lista()).toEqual(['DELETE /api/v1/sesion']);
  });
});

describe('datosDe', () => {
  it('devuelve los datos', async () => {
    responder = () => respuesta(200, { usuario: 'Administración de prueba' });
    expect(await datosDe(api.GET('/api/v1/sesion'))).toMatchObject({ usuario: 'Administración de prueba' });
  });

  it('con un 422 lanza el error con el mensaje y el código de la regla', async () => {
    responder = () => problema(422, 'Ya hay un pago igual de este alumno.', 'RN-12');
    const error = await datosDe(api.POST('/api/v1/pagos', { body: PAGO })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDeApi);
    expect(error).toMatchObject({ estado: 422, codigo: 'RN-12', message: 'Ya hay un pago igual de este alumno. (RN-12)' });
  });

  it('con un error que no es Problem Details lanza un mensaje general', async () => {
    responder = () => new Response('<html>Bad gateway</html>', { status: 502 });
    await expect(datosDe(api.GET('/api/v1/sesion'))).rejects.toMatchObject({ estado: 502, message: 'Ocurrió un error inesperado. Probá de nuevo.' });
  });
});
