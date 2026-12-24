import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cargarPago } from '../sin-conexion/bandeja.ts';
import { descargarCopia, leerCopia } from '../sin-conexion/copia.ts';
import { pagoDeEjemplo, problema, ServidorFalso, vaciarBaseLocal } from '../sin-conexion/servidor-falso.ts';
import { cerrarSesion, elegirEscuela } from './cierre.ts';

const USUARIO = '2';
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
    expect(await cerrarSesion(USUARIO, 'rojas-fc')).toEqual({ cerrada: false, motivo: 'pagos-sin-enviar', cantidad: 2, deOtraEscuela: false });
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem('sesion-guardada')).not.toBeNull();
  });

  it('sin pendientes cierra: DELETE /sesion, borra la sesión guardada y la copia, pero no la bandeja', async () => {
    await descargarCopia('rojas-fc');
    expect(await cerrarSesion(USUARIO, 'rojas-fc')).toEqual({ cerrada: true });
    const pedido = vi.mocked(fetch).mock.calls.at(-1)?.[0] as Request;
    expect([pedido.method, new URL(pedido.url).pathname, pedido.credentials]).toEqual(['DELETE', '/api/v1/sesion', 'include']);
    expect(localStorage.getItem('sesion-guardada')).toBeNull();
    expect(await leerCopia('rojas-fc')).toBeUndefined();
  });

  it('sin conexión no cierra y no borra nada', async () => {
    await descargarCopia('rojas-fc');
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await cerrarSesion(USUARIO, 'rojas-fc')).toEqual({ cerrada: false, motivo: 'sin-conexion' });
    expect(await leerCopia('rojas-fc')).toBeTruthy();
  });

  it('si el servidor responde con un error no cierra, no borra nada y devuelve el error para mostrarlo', async () => {
    await descargarCopia('rojas-fc');
    servidor.responderCierreCon = () => problema(500, 'Ocurrió un error inesperado.');
    expect(await cerrarSesion(USUARIO, 'rojas-fc')).toMatchObject({ cerrada: false, motivo: 'error', error: { estado: 500, message: 'Ocurrió un error inesperado.' } });
    expect(await leerCopia('rojas-fc')).toBeTruthy();
  });
});

describe('elegir o cambiar de escuela', () => {
  it('crea la sesión nueva y borra la copia de la anterior', async () => {
    await descargarCopia('rojas-fc');
    expect(await elegirEscuela(USUARIO, 'rojas-fc', 'club-vecino')).toEqual({ cerrada: true });
    expect(servidor.escuelasElegidas).toEqual(['club-vecino']);
    expect(localStorage.getItem('sesion-guardada')).toBeNull();
    expect(await leerCopia('rojas-fc')).toBeUndefined();
  });

  it('con pagos sin enviar de la escuela activa no cambia ni llama al servidor', async () => {
    await cargarPago('rojas-fc', USUARIO, pagoDeEjemplo());
    expect(await elegirEscuela(USUARIO, 'rojas-fc', 'club-vecino')).toEqual({ cerrada: false, motivo: 'pagos-sin-enviar', cantidad: 1, deOtraEscuela: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('los pagos que quedaron de otra escuela no lo dejan trabado: puede pasar a esa para enviarlos, pero no cerrar', async () => {
    await cargarPago('club-vecino', USUARIO, pagoDeEjemplo());
    expect(await cerrarSesion(USUARIO, 'rojas-fc')).toEqual({ cerrada: false, motivo: 'pagos-sin-enviar', cantidad: 1, deOtraEscuela: true });
    expect(await elegirEscuela(USUARIO, 'rojas-fc', 'club-vecino')).toEqual({ cerrada: true });
  });
});
