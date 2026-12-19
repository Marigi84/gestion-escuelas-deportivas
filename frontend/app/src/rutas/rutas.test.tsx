import 'fake-indexeddb/auto';
import { act, cleanup, render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { SESIONES_DE_EJEMPLO } from '../sesion/fuentes.ts';
import { ProveedorSesion } from '../sesion/ProveedorSesion.tsx';
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';
import { rutas } from './rutas.tsx';

afterEach(cleanup);

/** Abre la app en `ruta` con la sesión de ejemplo indicada y devuelve el router para ver a dónde terminó. */
async function abrir(ruta: string, clave: keyof typeof SESIONES_DE_EJEMPLO) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  await act(async () => {
    render(
      <ProveedorSesion fuente={async () => SESIONES_DE_EJEMPLO[clave]}>
        <ProveedorSinConexion>
          <RouterProvider router={router} />
        </ProveedorSinConexion>
      </ProveedorSesion>,
    );
  });
  return router;
}

describe('visitante sin sesión', () => {
  it.each([
    ['/', '/ingreso', 'Ingreso'],
    ['/alumnos', '/ingreso', 'Ingreso'],
    ['/plataforma', '/ingreso', 'Ingreso'],
    ['/rojas-fc/portal', '/rojas-fc/portal/ingreso', 'Ingreso al portal'],
    ['/rojas-fc/portal/pagos', '/rojas-fc/portal/ingreso', 'Ingreso al portal'],
  ])('al entrar a %s va a %s', async (ruta, destino, titulo) => {
    const router = await abrir(ruta, 'sin-sesion');
    expect(router.state.location.pathname).toBe(destino);
    expect(screen.getByRole('heading', { name: titulo })).toBeTruthy();
  });

  it('las pantallas sin sesión se abren directamente', async () => {
    const router = await abrir('/contrasena-olvidada', 'sin-sesion');
    expect(router.state.location.pathname).toBe('/contrasena-olvidada');
    expect(screen.getByRole('heading', { name: 'Contraseña olvidada' })).toBeTruthy();
  });
});

describe('con sesión', () => {
  it('el administrador ve la administración', async () => {
    await abrir('/alumnos', 'admin');
    expect(screen.getByRole('heading', { name: 'Alumnos' })).toBeTruthy();
    expect(screen.getByText('Administración')).toBeTruthy();
  });

  it('el tutor ve el portal de su escuela', async () => {
    await abrir('/rojas-fc/portal', 'tutor');
    expect(screen.getByRole('heading', { name: 'Mis alumnos y deuda' })).toBeTruthy();
  });

  it('el superadministrador ve la plataforma', async () => {
    await abrir('/plataforma', 'superadmin');
    expect(screen.getByRole('heading', { name: 'Escuelas' })).toBeTruthy();
  });

  it('un tutor que entra a la administración vuelve a su portal', async () => {
    const router = await abrir('/alumnos', 'tutor');
    expect(router.state.location.pathname).toBe('/rojas-fc/portal');
  });

  it('un tutor de otra escuela no ve el portal de Rojas FC', async () => {
    const router = await abrir('/rojas-fc/portal', 'tutor-otra-escuela');
    expect(router.state.location.pathname).toBe('/rojas-fc/portal/ingreso');
    expect(screen.queryByRole('heading', { name: 'Mis alumnos y deuda' })).toBeNull();
  });

  it('después de ingresar vuelve a donde quería ir', async () => {
    const router = createMemoryRouter(rutas, { initialEntries: [{ pathname: '/ingreso', state: { desde: '/alumnos' } }] });
    await act(async () => {
      render(
        <ProveedorSesion fuente={async () => SESIONES_DE_EJEMPLO.admin}>
          <RouterProvider router={router} />
        </ProveedorSesion>,
      );
    });
    expect(router.state.location.pathname).toBe('/alumnos');
  });
});

it('una dirección que no existe muestra "No encontramos esta página"', async () => {
  await abrir('/escuela/otra/cosa', 'admin');
  expect(screen.getByRole('heading', { name: 'No encontramos esta página' })).toBeTruthy();
});
