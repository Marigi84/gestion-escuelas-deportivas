import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoSesion } from '../sesion/contexto.ts';
import { cargarPago } from './bandeja.ts';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { reiniciarConectividad } from './conectividad.ts';
import { pagoDeEjemplo, ServidorFalso, vaciarBaseLocal } from './servidor-falso.ts';
import { ProveedorSinConexion, useSinConexion } from './useSinConexion.tsx';

const SESION = { usuarioId: '2', usuario: 'Administración de prueba', rol: 'admin' as const, escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC', color: '#3D982C', escudo: null }, modoSoporte: false, puedeCambiarDeEscuela: false, debeCambiarContrasena: false };

function Indicador() {
  const { enLinea, pendientes } = useSinConexion();
  return <p>{`${enLinea ? 'En línea' : 'Sin conexión'} · ${pendientes} pendientes`}</p>;
}

function montar() {
  const sesion = { cargando: false, sesion: SESION, recargar: async () => undefined };
  return render(
    <ContextoSesion.Provider value={sesion}>
      <ProveedorSinConexion>
        <Indicador />
      </ProveedorSinConexion>
    </ContextoSesion.Provider>,
  );
}

const navegador = (valor: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(valor);
const turnoReal = () => new Promise<void>((r) => setImmediate(r));
/** Avanza el reloj de a 500 ms; entre paso y paso deja correr IndexedDB (fake-indexeddb usa setImmediate, que no se simula). */
async function avanzar(ms: number): Promise<void> {
  for (let transcurrido = 0; transcurrido < ms; transcurrido += 500) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(500, ms - transcurrido));
      for (let i = 0; i < 5; i++) await turnoReal();
    });
  }
  await act(async () => {
    for (let i = 0; i < 10; i++) await turnoReal();
  });
}

let servidor: ServidorFalso;
/** Cuando es `true`, todo pedido falla como sin internet (el fetch rechaza), aunque `navigator.onLine` diga `true`. */
let redCortada: boolean;
let pedidos: string[];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  await vaciarBaseLocal();
  reiniciarConectividad();
  olvidarTokenCsrf();
  servidor = new ServidorFalso();
  servidor.instalar();
  const conServidor = globalThis.fetch;
  redCortada = false;
  pedidos = [];
  vi.stubGlobal('fetch', async (pedido: Request) => {
    pedidos.push(`${pedido.method} ${new URL(pedido.url).pathname}`);
    if (redCortada) throw new TypeError('Failed to fetch');
    return conServidor(pedido);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Con la red cortada, cada intento de envío falla en su primer pedido: el del token CSRF. */
const intentosSinRed = () => pedidos.filter((p) => p === 'GET /api/v1/csrf').length;

describe('indicador "En línea / Sin conexión" con navigator.onLine mentiroso', () => {
  it('pasa a "Sin conexión" si la copia falla por la red aunque el navegador diga que hay red, y vuelve cuando un pedido sale bien', async () => {
    navegador(true);
    redCortada = true;
    montar();
    await avanzar(50);
    expect(screen.getByText(/Sin conexión/)).toBeTruthy();

    redCortada = false;
    await cargarPago('rojas-fc', SESION.usuarioId, pagoDeEjemplo('1000.00'), new Date(), true);
    await avanzar(11_000);
    expect(screen.getByText('En línea · 0 pendientes')).toBeTruthy();
  });

  it('el evento offline lo pasa a "Sin conexión" y el evento online baja la copia y lo devuelve a "En línea"', async () => {
    const spy = navegador(true);
    montar();
    await avanzar(50);
    expect(screen.getByText(/En línea/)).toBeTruthy();

    spy.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByText(/Sin conexión/)).toBeTruthy();

    spy.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    await avanzar(50);
    expect(screen.getByText(/En línea/)).toBeTruthy();
  });

  it('si el evento online no llega pero el navegador dice true, un pedido que sale bien alcanza para volver a "En línea"', async () => {
    navegador(true);
    redCortada = true;
    await cargarPago('rojas-fc', SESION.usuarioId, pagoDeEjemplo('1000.00'), new Date(), true);
    montar();
    await avanzar(50);
    expect(screen.getByText('Sin conexión · 1 pendientes')).toBeTruthy();

    redCortada = false;
    await avanzar(10_000);
    await avanzar(10_000);
    expect(screen.getByText('En línea · 0 pendientes')).toBeTruthy();
  });
});

describe('envío de los pagos pendientes sin depender de navigator.onLine', () => {
  it('con pendientes y sin éxito reciente intenta cada 10 s respetando la espera creciente, y envía apenas la red anda (sin evento online)', async () => {
    navegador(true);
    redCortada = true;
    await cargarPago('rojas-fc', SESION.usuarioId, pagoDeEjemplo('1000.00'), new Date(), true);
    montar();
    await avanzar(50);
    // Al abrir: la copia falla y el envío falla (1.er intento). Espera de 2 s antes del 2.º.
    expect(intentosSinRed()).toBe(1);

    await avanzar(2_100); // termina la espera del reintento programado: 2.º intento; ahora hay que esperar 4 s
    expect(intentosSinRed()).toBe(2);
    await avanzar(10_000); // el intervalo de 10 s ya pasó la espera de 4 s: 3.er intento (espera de 8 s)
    expect(intentosSinRed()).toBe(3);
    await avanzar(10_000);
    expect(intentosSinRed()).toBe(4);

    redCortada = false;
    await avanzar(30_000);
    expect(screen.getByText('En línea · 0 pendientes')).toBeTruthy();
    expect(servidor.recibidos).toHaveLength(1);
  });

  it('si el navegador dice que no hay red (=== false) no intenta enviar', async () => {
    navegador(false);
    await cargarPago('rojas-fc', SESION.usuarioId, pagoDeEjemplo('1000.00'), new Date(), true);
    montar();
    await avanzar(60_000);
    expect(pedidos).toEqual([]);
  });
});
