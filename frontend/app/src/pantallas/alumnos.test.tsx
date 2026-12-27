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
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Alumnos (#58) y su familia (#62), con la API simulada. */
const LAURA = { id: '1', nombre: 'Laura', apellido: 'Ejemplo' };
const FILA: Esquemas['ListadoDeAlumnos']['datos'][number] = { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', dni: '50111111', categoria: 2015, estado: 'activo', tutores: [LAURA] };
const JULIA = { ...FILA, id: '2', nombre: 'Julia', dni: '50222222', categoria: 2017 };
const MADRE = { ...LAURA, parentesco: 'Madre', telefono: '011 5555-0101', mail: null };
const FICHA: Esquemas['FichaDeAlumno'] = {
  ...FILA, fechaNacimiento: '2015-04-12', domicilio: 'Calle Falsa 123', escuelaAsiste: null, observaciones: null, tutores: [MADRE], hermanos: [],
};
const ROSA = { id: '9', nombre: 'Rosa', apellido: 'Vecina', parentesco: 'Tía', telefono: '011 5555-7777', mail: null };
const TUTORA: Esquemas['FichaDeTutor'] = {
  ...LAURA, dni: '20111111', telefono: '011 5555-0101', mail: 'laura@correo.test', telefonoEmergencia: null, alumnos: [{ id: '1', nombre: 'Tomás', apellido: 'Ejemplo', parentesco: 'Madre', estado: 'activo' }],
};
const pagina = <F,>(datos: F[], total = datos.length, numero = 0) => ({ datos, pagina: numero, tamano: 50, total });

let respuestas: Record<string, object>;
let pedidos: { ruta: string; cuerpo: unknown }[];
let consultas: string[];

async function api(pedido: Request): Promise<Response> {
  const url = new URL(pedido.url);
  const ruta = `${pedido.method} ${url.pathname.replace('/api/v1', '')}${url.search}`;
  if (ruta === 'GET /csrf') return Response.json({ token: 't' });
  if (pedido.method === 'GET') consultas.push(ruta);
  else pedidos.push({ ruta, cuerpo: await pedido.clone().json().catch(() => undefined) });
  const datos = respuestas[ruta] ?? { status: 500, detail: `Sin respuesta para ${ruta}` };
  return Response.json(datos, { status: 'status' in datos ? (datos.status as number) : 200 });
}

async function abrir(ruta: string, como = 'admin') {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  await act(async () => {
    render(
      <ProveedorSesion fuente={async () => SESIONES_DE_EJEMPLO[como] ?? null}>
        <ProveedorSinConexion sinServidor>
          <RouterProvider router={router} />
        </ProveedorSinConexion>
      </ProveedorSesion>,
    );
  });
  return router;
}
const tocar = async (nombre: string | RegExp) => userEvent.click(await screen.findByRole('button', { name: nombre }));

beforeEach(() => {
  // jsdom no trae los métodos del elemento dialog.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  olvidarTokenCsrf();
  respuestas = {
    'GET /categorias': { categorias: [{ categoria: 2015, activos: 1 }, { categoria: 2017, activos: 3 }] },
    'GET /alumnos?pagina=0&estado=activo': pagina([JULIA, FILA], 60),
    'GET /alumnos/1': FICHA,
    'GET /tutores/1': TUTORA,
  };
  pedidos = [];
  consultas = [];
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('listado de alumnos (P-04, #58)', () => {
  it('empieza por los activos, con categoría, DNI y tutores', async () => {
    await abrir('/alumnos');
    const fila = (await screen.findByRole('link', { name: 'Ejemplo, Tomás' })).closest('tr') as HTMLElement;
    expect(within(fila).getByText('50.111.111')).toBeTruthy();
    expect(within(fila).getByText('Laura Ejemplo')).toBeTruthy();
    expect(screen.getByText('60 alumnos')).toBeTruthy();
    expect(screen.getByRole('option', { name: '2017 (3 activos)' })).toBeTruthy();
  });

  it('busca mientras se escribe, una sola vez, y vuelve a la primera página', async () => {
    respuestas['GET /alumnos?pagina=1&estado=activo'] = pagina([FILA], 60, 1);
    respuestas['GET /alumnos?pagina=0&texto=laura&estado=activo'] = pagina([FILA]);
    const router = await abrir('/alumnos?pagina=2');
    await userEvent.type(await screen.findByLabelText('Buscar'), 'laura ');
    expect(await screen.findByText('1 alumno')).toBeTruthy();
    expect(router.state.location.search).toBe('?texto=laura');
    expect(consultas.filter((c) => c.includes('texto='))).toEqual(['GET /alumnos?pagina=0&texto=laura&estado=activo']);
  });

  it('al volver de la ficha, el listado queda con sus filtros', async () => {
    respuestas['GET /alumnos?pagina=0&categoria=2015'] = pagina([FILA]);
    const router = await abrir('/alumnos?categoria=2015&estado=todos');
    await userEvent.click(await screen.findByRole('link', { name: 'Ejemplo, Tomás' }));
    await userEvent.click(await screen.findByRole('link', { name: 'Familia' }));
    await userEvent.click(screen.getByRole('link', { name: 'Volver a Alumnos' }));
    expect(router.state.location.search).toBe('?categoria=2015&estado=todos');
    expect(((await screen.findByLabelText('Categoría')) as HTMLSelectElement).value).toBe('2015');
  });

  it('sin resultados, dice qué probar', async () => {
    respuestas['GET /alumnos?pagina=0&estado=baja'] = pagina([]);
    await abrir('/alumnos?estado=baja');
    expect(await screen.findByText('No encontramos alumnos')).toBeTruthy();
  });
});

describe('familia del alumno (P-06, #62)', () => {
  it('a quien ya tiene cuenta lo confirma por su nombre antes de vincularlo', async () => {
    respuestas['POST /tutores/busqueda-por-dni'] = { tutor: { nombre: 'Rosa', apellido: 'Vecina', enLaEscuela: false } };
    respuestas['POST /alumnos/1/tutores'] = { ...FICHA, tutores: [MADRE, ROSA] };
    await abrir('/alumnos/1/familia');
    await tocar('Agregar tutor');
    await userEvent.type(screen.getByLabelText('DNI del tutor'), '20.777.777');
    await tocar('Continuar');
    expect(await screen.findByText('Rosa Vecina')).toBeTruthy();
    expect(screen.queryByLabelText('Nombre')).toBeNull();
    await userEvent.type(screen.getByLabelText('Parentesco'), 'Tía');
    await tocar('Sí, agregar');
    expect(await screen.findByText('Rosa quedó como tutor de Tomás.')).toBeTruthy();
    expect(pedidos).toEqual([
      { ruta: 'POST /tutores/busqueda-por-dni', cuerpo: { dni: '20777777' } },
      { ruta: 'POST /alumnos/1/tutores', cuerpo: { dni: '20777777', parentesco: 'Tía', datos: null } },
    ]);
    expect(screen.getByRole('link', { name: 'Vecina, Rosa' })).toBeTruthy();
  });

  it('a quien no está lo carga, y pide lo que falta', async () => {
    respuestas['POST /tutores/busqueda-por-dni'] = { tutor: null };
    respuestas['POST /alumnos/1/tutores'] = { ...FICHA, tutores: [MADRE, ROSA] };
    await abrir('/alumnos/1/familia');
    await tocar('Agregar tutor');
    await tocar('Continuar');
    expect(screen.getByText('El DNI tiene 7 u 8 números.')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('DNI del tutor'), '20777777');
    await tocar('Continuar');
    await userEvent.type(await screen.findByLabelText('Nombre'), 'Rosa');
    const dialogo = within(screen.getByRole('dialog', { name: 'Agregar tutor' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar tutor' }));
    expect(pedidos).toHaveLength(1);
    await userEvent.type(screen.getByLabelText('Apellido'), 'Vecina');
    await userEvent.type(screen.getByLabelText('Teléfono'), '011 5555-7777');
    await userEvent.type(screen.getByLabelText('Parentesco'), 'Tía');
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar tutor' }));
    await waitFor(() => expect(pedidos).toHaveLength(2));
    expect(pedidos[1]?.cuerpo).toEqual({
      dni: '20777777', parentesco: 'Tía', datos: { nombre: 'Rosa', apellido: 'Vecina', telefono: '011 5555-7777', mail: null, telefonoEmergencia: null },
    });
  });

  it('no ofrece quitar al único tutor; con dos, se confirma', async () => {
    await abrir('/alumnos/1/familia');
    expect(await screen.findByText(/Para quitarlo, primero agregá a otra persona/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Quitar/ })).toBeNull();
    cleanup();

    respuestas['GET /alumnos/1'] = { ...FICHA, tutores: [MADRE, ROSA] };
    respuestas['DELETE /alumnos/1/tutores/9'] = FICHA;
    await abrir('/alumnos/1/familia');
    await tocar('Quitar a Rosa Vecina');
    await tocar('Quitar tutor');
    expect(await screen.findByText('Rosa ya no es tutor de Tomás.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Vecina, Rosa' })).toBeNull();
  });

  it('agrega un hermano: sugiere los del mismo apellido, sin el propio alumno', async () => {
    respuestas['GET /alumnos?texto=Ejemplo&tamano=50'] = pagina([JULIA, FILA]);
    respuestas['POST /alumnos/1/hermanos'] = { ...FICHA, hermanos: [JULIA] };
    respuestas['DELETE /alumnos/1/grupo-familiar'] = FICHA;
    await abrir('/alumnos/1/familia');
    await tocar('Agregar hermano');
    expect(await screen.findAllByRole('button', { name: /Elegir a/ })).toHaveLength(1);
    await tocar('Elegir a Julia Ejemplo');
    expect(await screen.findByRole('link', { name: 'Ejemplo, Julia' })).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'POST /alumnos/1/hermanos', cuerpo: { alumnoId: '2' } }]);

    await tocar('Quitar a Tomás del grupo');
    await tocar('Quitar del grupo');
    expect(await screen.findByText('No tiene hermanos cargados')).toBeTruthy();
  });

  it('en modo soporte solo se consulta', async () => {
    await abrir('/alumnos/1/familia', 'soporte');
    expect(await screen.findByRole('link', { name: 'Ejemplo, Laura' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Agregar|Quitar/ })).toBeNull();
    cleanup();
    await abrir('/tutores/1', 'soporte');
    expect((await screen.findByLabelText('Teléfono')).matches(':disabled')).toBe(true);
  });
});

describe('tutores (P-07, #62)', () => {
  it('busca, abre la ficha y corrige sus datos', async () => {
    respuestas['GET /tutores?pagina=0'] = pagina([{ ...LAURA, dni: '20111111', telefono: '011 5555-0101', mail: null, alumnos: [{ id: '1', nombre: 'Tomás', apellido: 'Ejemplo' }] }]);
    respuestas['PUT /tutores/1'] = { ...TUTORA, telefono: '011 5555-9999', mail: null };
    await abrir('/tutores');
    expect(await screen.findByText('Tomás Ejemplo')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Ejemplo, Laura' }));
    const telefono = await screen.findByLabelText('Teléfono');
    await userEvent.clear(telefono);
    await tocar('Guardar datos');
    expect(pedidos).toEqual([]);
    await userEvent.type(telefono, '011 5555-9999');
    await userEvent.clear(screen.getByLabelText('Mail (opcional)'));
    await tocar('Guardar datos');
    expect(await screen.findByText('Los datos quedaron guardados.')).toBeTruthy();
    expect(pedidos[0]?.cuerpo).toEqual({ nombre: 'Laura', apellido: 'Ejemplo', telefono: '011 5555-9999', mail: null, telefonoEmergencia: null });
  });
});
