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
import { problema, respuesta, vaciarBaseLocal } from '../sin-conexion/servidor-falso.ts';
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Una API mínima: el enlace "vencido" no sirve y la contraseña actual es "actual-1234". */
let sesion: Sesion | null;
let pedidos: { ruta: string; cuerpo: unknown }[];
const ADMIN = SESIONES_DE_EJEMPLO.admin!;
const PUBLICO = '/publico/restablecimientos-contrasena';

async function api(pedido: Request): Promise<Response> {
  const ruta = new URL(pedido.url).pathname.replace('/api/v1', '');
  if (ruta === '/csrf') return respuesta(200, { token: 'token' });
  if (pedido.method !== 'GET') {
    const cuerpo = (await pedido.json()) as Record<string, string>;
    pedidos.push({ ruta, cuerpo });
    if (ruta === `${PUBLICO}/vencido`) return problema(404, 'El enlace venció o ya se usó. Pedí uno nuevo.');
    if (cuerpo.contrasena === 'password') return problema(422, 'Esa contraseña es muy conocida.', 'RN-47');
    if (ruta === '/sesion/contrasena') {
      if (cuerpo.actual !== 'actual-1234') return problema(422, 'La contraseña actual no es correcta.', 'RN-46');
      sesion = { ...sesion!, debeCambiarContrasena: false };
    }
    return new Response(null, { status: 204 });
  }
  if (!sesion) return problema(401, 'No hay una sesión iniciada.');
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
async function completarNueva(nueva: string, repetida = nueva) {
  await userEvent.type(await screen.findByLabelText('Contraseña nueva'), nueva);
  await userEvent.type(screen.getByLabelText('Repetir la contraseña nueva'), repetida);
  await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
}

beforeEach(async () => {
  await vaciarBaseLocal();
  localStorage.clear();
  olvidarTokenCsrf();
  sesion = null;
  pedidos = [];
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('contraseña olvidada (P-31)', () => {
  it('pide el enlace y avisa sin decir si la cuenta existe', async () => {
    await abrir('/contrasena-olvidada');
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar enlace' }));
    expect(screen.getByText('Escribí tu mail.')).toBeTruthy();
    expect(pedidos).toEqual([]);
    await userEvent.type(screen.getByLabelText('Mail'), ' ana@ejemplo.test ');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(await screen.findByText(/Si ana@ejemplo.test tiene una cuenta, le enviamos un enlace/)).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: PUBLICO, cuerpo: { mail: 'ana@ejemplo.test' } }]);
  });
});

describe('nueva contraseña con enlace (P-32)', () => {
  it('revisa el largo y que sean iguales antes de enviarla', async () => {
    await abrir('/nueva-contrasena/abc');
    await completarNueva('corta', 'otra');
    expect(screen.getByText('Escribí 8 caracteres o más.')).toBeTruthy();
    expect(screen.getByText('Las dos contraseñas no son iguales.')).toBeTruthy();
    expect(pedidos).toEqual([]);
  });

  it('la guarda y lleva al ingreso', async () => {
    await abrir('/nueva-contrasena/abc');
    await completarNueva('nueva-1234');
    expect(await screen.findByText(/tu contraseña quedó guardada/)).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: `${PUBLICO}/abc`, cuerpo: { contrasena: 'nueva-1234' } }]);
    await userEvent.click(screen.getByRole('link', { name: 'Ir al ingreso' }));
    expect(await screen.findByRole('heading', { name: 'Ingreso' })).toBeTruthy();
  });

  it('si es muy conocida, dice por qué y deja elegir otra (#151)', async () => {
    await abrir('/nueva-contrasena/abc');
    await completarNueva('password');
    expect((await screen.findByRole('alert')).textContent).toBe('Esa contraseña es muy conocida. (RN-47)');
    expect(screen.getByLabelText('Contraseña nueva')).toBeTruthy();
  });

  it('con un enlace vencido ofrece pedir otro', async () => {
    await abrir('/nueva-contrasena/vencido');
    await completarNueva('nueva-1234');
    expect((await screen.findByRole('alert')).textContent).toMatch(/El enlace venció o ya se usó/);
    expect(screen.queryByLabelText('Contraseña nueva')).toBeNull();
    expect(screen.getByRole('link', { name: 'Pedir otro enlace' })).toBeTruthy();
  });
});

describe('cambiar contraseña (P-22)', () => {
  it('si es obligatorio, ninguna otra pantalla se abre hasta cambiarla; después sigue a la que quería', async () => {
    sesion = { ...ADMIN, debeCambiarContrasena: true };
    const router = await abrir('/alumnos');
    expect(await screen.findByRole('heading', { name: 'Cambiar contraseña' })).toBeTruthy();
    await act(async () => { await router.navigate('/elegir-escuela'); });
    expect(router.state.location.pathname).toBe('/cambiar-contrasena');
    expect(screen.queryByRole('link', { name: 'Volver' })).toBeNull();
    await act(async () => { await router.navigate('/alumnos'); });
    await userEvent.type(await screen.findByLabelText('Contraseña actual'), 'actual-1234');
    await completarNueva('nueva-1234');
    expect(await screen.findByRole('heading', { name: 'Alumnos' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/alumnos');
  });

  it('por decisión propia: se entra desde el menú y avisa si la actual está mal', async () => {
    sesion = ADMIN;
    await abrir('/');
    await userEvent.click(await screen.findByRole('link', { name: 'Cambiar contraseña' }));
    await userEvent.type(await screen.findByLabelText('Contraseña actual'), 'otra');
    await completarNueva('nueva-1234');
    expect((await screen.findByRole('alert')).textContent).toBe('La contraseña actual no es correcta. (RN-46)');
    await userEvent.clear(screen.getByLabelText('Contraseña actual'));
    await userEvent.type(screen.getByLabelText('Contraseña actual'), 'actual-1234');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText(/Tu contraseña quedó cambiada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver' })).toBeTruthy();
  });
});
