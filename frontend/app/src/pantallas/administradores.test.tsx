import 'fake-indexeddb/auto';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Esquemas } from '../api/cliente.ts';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { rutas } from '../rutas/rutas.tsx';
import { SESIONES_DE_EJEMPLO } from '../sesion/fuentes.ts';
import { ProveedorSesion } from '../sesion/ProveedorSesion.tsx';
import type { Sesion } from '../sesion/tipos.ts';
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Administradores (#51), modo soporte (#52) y registro de escuelas (#56), con la API simulada. */
type Administrador = Esquemas['Administradores']['administradores'][number];
const YO: Administrador = { id: '2', nombre: 'Marta', apellido: 'Ejemplo', mail: 'marta@club.test', estado: 'activo', invitacionVencida: false, fechaAlta: '2026-12-24' };
const ANA: Administrador = { ...YO, id: '5', nombre: 'Ana', mail: 'ana@club.test', estado: 'invitado', invitacionVencida: true };
const CLUB: Esquemas['DetalleDeEscuela'] = {
  id: '7', codigo: 'club-vecino', nombre: 'Club Vecino', estado: 'activa', fechaAlta: '2026-12-24', fechaBaja: null, fechaLimite: null,
  telefono: null, mail: null, direccion: null, puedeReactivarse: false, fechaAnonimizacion: null,
};

type Respuesta = object | (() => object);
let respuestas: Record<string, Respuesta>;
let pedidos: { ruta: string; cuerpo: unknown }[];
let sesion: Sesion | null;

async function api(pedido: Request): Promise<Response> {
  const url = new URL(pedido.url);
  const ruta = `${pedido.method} ${url.pathname.replace('/api/v1', '')}${url.search}`;
  if (ruta === 'GET /csrf') return Response.json({ token: 't' });
  if (pedido.method !== 'GET') pedidos.push({ ruta, cuerpo: await pedido.clone().json().catch(() => undefined) });
  const respuesta = respuestas[ruta];
  if (!respuesta) return Response.json({ detail: `Sin respuesta para ${ruta}` }, { status: 500 });
  const datos = typeof respuesta === 'function' ? (respuesta as () => object)() : respuesta;
  const estado = 'status' in datos ? (datos.status as number) : 200;
  return estado === 204 ? new Response(null, { status: 204 }) : Response.json(datos, { status: estado });
}

async function abrir(ruta: string, como: string) {
  sesion = SESIONES_DE_EJEMPLO[como] ?? null;
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  await act(async () => {
    render(
      <ProveedorSesion fuente={async () => sesion}>
        <ProveedorSinConexion sinServidor>
          <RouterProvider router={router} />
        </ProveedorSinConexion>
      </ProveedorSesion>,
    );
  });
  return router;
}
const tocar = async (nombre: string | RegExp) => userEvent.click(await screen.findByRole('button', { name: nombre }));
async function completarPersona() {
  await userEvent.type(screen.getByLabelText('Nombre'), ' Ana ');
  await userEvent.type(screen.getByLabelText('Apellido'), 'Ejemplo');
  await userEvent.type(screen.getByLabelText('Mail'), 'ana@club.test');
}
const PERSONA = { nombre: 'Ana', apellido: 'Ejemplo', mail: 'ana@club.test' };

beforeEach(() => {
  // jsdom no trae los métodos del elemento dialog.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  olvidarTokenCsrf();
  respuestas = { 'GET /administradores': { administradores: [YO] } };
  pedidos = [];
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('administradores (P-21, #51)', () => {
  it('el alta envía la invitación y suma a la persona al listado', async () => {
    respuestas['POST /administradores'] = { administradores: [YO, { ...ANA, invitacionVencida: false }], yaTeniaCuenta: false, mailEnviado: true };
    await abrir('/administradores', 'admin');
    expect(await screen.findByText('Marta Ejemplo (vos)')).toBeTruthy();
    await tocar('Nuevo administrador');
    await tocar('Enviar invitación');
    expect(pedidos).toEqual([]);
    await completarPersona();
    await tocar('Enviar invitación');
    expect(await screen.findByText(/Le enviamos una invitación a ana@club.test/)).toBeTruthy();
    expect(screen.getByText('Invitación enviada')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'POST /administradores', cuerpo: PERSONA }]);
  });

  it.each([
    [{ yaTeniaCuenta: true, mailEnviado: true }, /entra con su contraseña de siempre/],
    [{ yaTeniaCuenta: false, mailEnviado: false }, /no se pudo enviar el mail.*Reenviá la invitación/],
  ])('avisa cómo sigue: %j', async (resultado, mensaje) => {
    respuestas['POST /administradores'] = { administradores: [YO, ANA], ...resultado };
    await abrir('/administradores', 'admin');
    await tocar('Nuevo administrador');
    await completarPersona();
    await tocar('Enviar invitación');
    expect(await screen.findByText(mensaje)).toBeTruthy();
  });

  it('reenvía la invitación vencida', async () => {
    respuestas['GET /administradores'] = { administradores: [YO, ANA] };
    respuestas['POST /administradores/5/invitacion'] = { administradores: [YO, { ...ANA, invitacionVencida: false }] };
    await abrir('/administradores', 'admin');
    expect(await screen.findByText('Invitación vencida')).toBeTruthy();
    await tocar('Reenviar invitación a Ana Ejemplo');
    expect(await screen.findByText(/Le enviamos otra invitación/)).toBeTruthy();
    expect(screen.queryByText('Invitación vencida')).toBeNull();
  });

  it('la baja se confirma; si es el último, el diálogo queda abierto con el motivo', async () => {
    respuestas['POST /administradores/2/baja'] = { status: 422, codigo: 'RN-38', detail: 'La escuela tiene que quedar con al menos un administrador.' };
    await abrir('/administradores', 'admin');
    await tocar('Dar de baja a Marta Ejemplo');
    const dialogo = screen.getByRole('dialog', { name: '¿Darte de baja?' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Dar de baja' }));
    expect(await within(dialogo).findByText(/al menos un administrador/)).toBeTruthy();

    respuestas['POST /administradores/2/baja'] = () => {
      sesion = null;
      return { administradores: [] };
    };
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Dar de baja' }));
    expect(await screen.findByRole('heading', { name: 'Ingreso' })).toBeTruthy();
  });
});

describe('modo soporte (#52)', () => {
  beforeEach(() => {
    respuestas['GET /plataforma/escuelas/7'] = CLUB;
    respuestas['GET /plataforma/escuelas/7/administradores'] = { administradores: [YO] };
  });

  it('entra desde la escuela, muestra el aviso y al salir vuelve a la plataforma', async () => {
    respuestas['POST /plataforma/escuelas/7/soporte'] = () => {
      sesion = SESIONES_DE_EJEMPLO.soporte ?? null;
      return { ...sesion };
    };
    respuestas['DELETE /plataforma/soporte'] = () => {
      sesion = SESIONES_DE_EJEMPLO.superadmin ?? null;
      return { ...sesion };
    };
    respuestas['GET /plataforma/escuelas?pagina=0'] = { datos: [], pagina: 0, tamano: 50, total: 0 };
    const router = await abrir('/plataforma/escuelas/7', 'superadmin');
    await tocar('Entrar en modo soporte');
    expect(await screen.findByText(/Estás viendo Rojas FC, solo para consultar/)).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('navigation', { name: 'Menú de administración' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Registrar pago' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Cambiar contraseña' })).toBeNull();

    await tocar('Salir del modo soporte');
    await waitFor(() => expect(router.state.location.pathname).toBe('/plataforma'));
    expect(screen.queryByText(/solo para consultar/)).toBeNull();
  });

  it('no ofrece nada que modifique', async () => {
    respuestas['GET /disciplinas'] = { disciplinas: [{ id: 1, nombre: 'Fútbol', ofrecida: true }] };
    await abrir('/administradores', 'soporte');
    expect(await screen.findByText('Marta Ejemplo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nuevo administrador|Dar de baja|Reenviar/ })).toBeNull();
    cleanup();
    await abrir('/configuracion/disciplinas', 'soporte');
    expect((await screen.findByLabelText('Fútbol')).matches(':disabled')).toBe(true);
  });

  it('en una escuela dada de baja no se puede entrar', async () => {
    respuestas['GET /plataforma/escuelas/7'] = { ...CLUB, estado: 'baja', fechaBaja: '2026-12-24', fechaLimite: '2027-06-24', puedeReactivarse: true };
    await abrir('/plataforma/escuelas/7', 'superadmin');
    expect(await screen.findByRole('button', { name: 'Reactivar escuela' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Entrar en modo soporte' })).toBeNull();
  });

  it('lista los accesos con la salida o en curso', async () => {
    const acceso = { usuario: 'Soporte', escuela: 'Club Vecino', inicio: '2026-12-26T14:00:00.000Z' };
    respuestas['GET /plataforma/accesos-soporte?pagina=0'] = { datos: [{ ...acceso, id: '2', fin: null }, { ...acceso, id: '1', fin: '2026-12-26T14:20:00.000Z' }], pagina: 0, tamano: 50, total: 2 };
    await abrir('/plataforma/accesos-soporte', 'superadmin');
    expect(await screen.findByText('En curso')).toBeTruthy();
    expect(screen.getByText('26/12/2026 11:20')).toBeTruthy();
  });
});

describe('registro de escuela (P-33, #56)', () => {
  it('cerrado, lo explica y no muestra el formulario', async () => {
    respuestas['GET /publico/registro'] = { abierto: false };
    await abrir('/registro', 'sin-sesion');
    expect(await screen.findByText(/el registro está cerrado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar escuela' })).toBeNull();
  });

  it('abierto, registra y pide confirmar el mail sin decir si tenía cuenta', async () => {
    respuestas['GET /publico/registro'] = { abierto: true };
    respuestas['POST /publico/escuelas'] = { status: 204 };
    await abrir('/registro', 'sin-sesion');
    await userEvent.type(await screen.findByLabelText('Nombre de la escuela'), 'Club Ejemplo');
    await completarPersona();
    await tocar('Registrar escuela');
    expect(await screen.findByText(/Te enviamos un mail a ana@club.test con el paso siguiente/)).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'POST /publico/escuelas', cuerpo: { nombre: 'Club Ejemplo', administrador: PERSONA } }]);
  });
});
