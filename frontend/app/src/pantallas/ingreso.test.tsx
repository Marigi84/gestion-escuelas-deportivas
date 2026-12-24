import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { rutas } from '../rutas/rutas.tsx';
import { SESIONES_DE_EJEMPLO, sesionDelBackend } from '../sesion/fuentes.ts';
import { ProveedorSesion } from '../sesion/ProveedorSesion.tsx';
import type { Sesion } from '../sesion/tipos.ts';
import { cargarPago } from '../sin-conexion/bandeja.ts';
import { pagoDeEjemplo, problema, respuesta, vaciarBaseLocal } from '../sin-conexion/servidor-falso.ts';
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Una API mínima con sesión: la contraseña correcta es "correcta" y hay dos escuelas. */
let sesion: Sesion | null;
let pedidos: { metodo: string; ruta: string; cuerpo?: unknown }[];
let vencida: boolean;
const ADMIN = SESIONES_DE_EJEMPLO.admin!;
const SIN_ESCUELA = SESIONES_DE_EJEMPLO['admin-sin-escuela']!;
const RECHAZO = 'El mail o la contraseña no son correctos. Después de 5 intentos fallidos, el ingreso se bloquea por 15 minutos.';

async function api(pedido: Request): Promise<Response> {
  const ruta = new URL(pedido.url).pathname.replace('/api/v1', '');
  const cuerpo = pedido.method === 'POST' ? ((await pedido.json()) as Record<string, string>) : undefined;
  if (ruta !== '/csrf') pedidos.push({ metodo: pedido.method, ruta, cuerpo });
  if (ruta === '/csrf') return respuesta(200, { token: 'token' });
  if (ruta === '/sesion' && cuerpo?.escuela) {
    sesion = { ...ADMIN, puedeCambiarDeEscuela: true };
    return respuesta(201, sesion);
  }
  if (ruta === '/sesion' && cuerpo) {
    if (cuerpo.contrasena !== 'correcta') return problema(401, RECHAZO);
    sesion = cuerpo.mail === 'dos@ejemplo.test' ? SIN_ESCUELA : ADMIN;
    return respuesta(201, sesion);
  }
  if (!sesion || vencida) return problema(401, 'No hay una sesión iniciada.');
  if (ruta === '/sesion/escuelas') return respuesta(200, { escuelas: [{ codigo: 'club-vecino', nombre: 'Club Vecino' }, { codigo: 'rojas-fc', nombre: 'Rojas FC' }] });
  return ruta === '/sesion' ? respuesta(200, sesion) : respuesta(200, { escuela: ADMIN.escuela, alumnos: [], formasPago: [], generadaEn: '2027-01-01T00:00:00Z' });
}

async function abrir(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  await act(async () => {
    render(
      <ProveedorSesion fuente={sesionDelBackend}>
        <ProveedorSinConexion>
          <RouterProvider router={router} />
        </ProveedorSinConexion>
      </ProveedorSesion>,
    );
  });
  return router;
}
async function completar(mail: string, contrasena: string) {
  await userEvent.type(await screen.findByLabelText('Mail'), mail);
  await userEvent.type(screen.getByLabelText('Contraseña'), contrasena);
  await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
}

beforeEach(async () => {
  await vaciarBaseLocal();
  localStorage.clear();
  olvidarTokenCsrf();
  sesion = null;
  pedidos = [];
  vencida = false;
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ingreso (P-30)', () => {
  it('con los datos correctos vuelve a la pantalla que quería abrir', async () => {
    const router = await abrir('/alumnos');
    await completar(' admin@ejemplo.test ', 'correcta');
    expect(await screen.findByRole('heading', { name: 'Alumnos' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/alumnos');
    expect(pedidos.find((p) => p.metodo === 'POST')?.cuerpo).toEqual({ mail: 'admin@ejemplo.test', contrasena: 'correcta' });
  });

  it('con datos incorrectos muestra el aviso, borra la contraseña y conserva el mail', async () => {
    await abrir('/ingreso');
    await completar('admin@ejemplo.test', 'otra');
    expect((await screen.findByRole('alert')).textContent).toBe(RECHAZO);
    expect(screen.getByLabelText<HTMLInputElement>('Mail').value).toBe('admin@ejemplo.test');
    expect(screen.getByLabelText<HTMLInputElement>('Contraseña').value).toBe('');
    expect(screen.queryByText('Escribí tu contraseña.')).toBeNull();
  });

  it('sin completar no llama al servidor e indica qué falta', async () => {
    await abrir('/ingreso');
    await userEvent.click(await screen.findByRole('button', { name: 'Ingresar' }));
    expect(screen.getByText('Escribí tu mail.')).toBeTruthy();
    expect(screen.getByText('Escribí tu contraseña.')).toBeTruthy();
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false);
  });

  it('avisa si quedaron pagos sin enviar en el dispositivo', async () => {
    await cargarPago('rojas-fc', '2', pagoDeEjemplo());
    await abrir('/ingreso');
    expect(await screen.findByText(/hay 1 pago sin enviar/)).toBeTruthy();
  });

  it('si la sesión vence mientras se usa la aplicación, lleva al ingreso', async () => {
    sesion = { ...ADMIN, puedeCambiarDeEscuela: true };
    const router = await abrir('/');
    vencida = true;
    await act(async () => { await router.navigate('/elegir-escuela'); });
    expect(await screen.findByRole('heading', { name: 'Ingreso' })).toBeTruthy();
    expect(localStorage.getItem('sesion-guardada')).toBeNull();
  });
});

describe('elegir escuela (P-01)', () => {
  it('quien administra varias elige una y sigue a la pantalla que quería abrir', async () => {
    const router = await abrir('/alumnos');
    await completar('dos@ejemplo.test', 'correcta');
    await userEvent.click(await screen.findByRole('button', { name: /Rojas FC/ }));
    expect(await screen.findByRole('heading', { name: 'Alumnos' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/alumnos');
    expect(pedidos.filter((p) => p.metodo === 'POST').at(-1)?.cuerpo).toEqual({ escuela: 'rojas-fc' });
  });

  it('con pagos sin enviar no deja cambiar de escuela y dice cómo resolverlo', async () => {
    sesion = { ...ADMIN, puedeCambiarDeEscuela: true };
    vi.stubGlobal('fetch', vi.fn((p: Request) => (p.url.endsWith('/pagos') ? Promise.reject(new TypeError('sin red')) : api(p))));
    await cargarPago('rojas-fc', '2', pagoDeEjemplo());
    await abrir('/elegir-escuela');
    expect((await screen.findByRole<HTMLButtonElement>('button', { name: /Rojas FC/ })).disabled).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: /Club Vecino/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/No se puede cambiar de escuela: hay 1 pago sin enviar/);
    expect(pedidos.some((p) => p.metodo === 'POST' && p.ruta === '/sesion')).toBe(false);
  });
});
