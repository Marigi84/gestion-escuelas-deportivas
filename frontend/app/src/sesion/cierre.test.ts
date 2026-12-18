import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cargarPago } from '../sin-conexion/bandeja.ts';
import { descargarCopia, leerCopia } from '../sin-conexion/copia.ts';
import { pagoDeEjemplo, ServidorFalso, vaciarBaseLocal } from '../sin-conexion/servidor-falso.ts';
import { cerrarSesion } from './cierre.ts';

const USUARIO = 'Administración de prueba';
let servidor: ServidorFalso;

beforeEach(async () => {
  await vaciarBaseLocal();
  localStorage.setItem('sesion-guardada', '{}');
  servidor = new ServidorFalso();
  servidor.instalar();
});
afterEach(() => vi.unstubAllGlobals());

describe('cerrar sesión', () => {
  it('con pagos sin enviar no cierra, no llama al servidor y avisa cuántos son', async () => {
    await cargarPago('rojas-fc', USUARIO, pagoDeEjemplo());
    await cargarPago('rojas-fc', USUARIO, pagoDeEjemplo());
    expect(await cerrarSesion(USUARIO)).toEqual({ cerrada: false, motivo: 'pagos-sin-enviar', cantidad: 2 });
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem('sesion-guardada')).not.toBeNull();
  });

  it('sin pendientes cierra: DELETE /sesion, borra la sesión guardada y la copia, pero no la bandeja', async () => {
    await descargarCopia('rojas-fc');
    vi.mocked(fetch).mockImplementationOnce(async () => new Response(null, { status: 204 }));
    expect(await cerrarSesion(USUARIO)).toEqual({ cerrada: true });
    expect(vi.mocked(fetch).mock.calls.at(-1)).toEqual(['/api/v1/sesion', { method: 'DELETE', credentials: 'include' }]);
    expect(localStorage.getItem('sesion-guardada')).toBeNull();
    expect(await leerCopia('rojas-fc')).toBeUndefined();
  });

  it('sin conexión no cierra y no borra nada', async () => {
    await descargarCopia('rojas-fc');
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await cerrarSesion(USUARIO)).toEqual({ cerrada: false, motivo: 'sin-conexion' });
    expect(await leerCopia('rojas-fc')).toBeTruthy();
  });
});
