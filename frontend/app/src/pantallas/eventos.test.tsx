import 'fake-indexeddb/auto';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Esquemas } from '../api/cliente.ts';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { rutas } from '../rutas/rutas.tsx';
import { SESIONES_DE_EJEMPLO } from '../sesion/fuentes.ts';
import { ProveedorSesion } from '../sesion/ProveedorSesion.tsx';
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Pantallas P-11, P-12 y P-13 (#77, #78, #79), con la API simulada. */
const EVENTO: Esquemas['Evento'] = { id: '1', nombre: 'Torneo de otoño', fecha: '2027-04-18', descripcion: 'Torneo ficticio', precio: '15000.00', anotados: 1 };
const LUCAS = { id: '5', nombre: 'Lucas', apellido: 'Prueba' };
const INSCRIPCION: Esquemas['Inscripcion'] = {
  id: '7', alumno: LUCAS, categoria: 2014, precio: '15000.00', pagado: '5000.00', saldo: '10000.00', estado: 'vigente', inscriptaEn: '2027-03-03T13:00:00Z', anulacion: null,
};
const PEDIDO: Esquemas['PedidoDeIndumentaria'] = {
  id: '3', alumno: LUCAS, categoria: 2014, fecha: '2027-03-05', descripcion: 'Camiseta talle 10', importe: '25000.00', pagado: '0.00', saldo: '25000.00', estado: 'vigente', anulacion: null, pagos: [],
};
const pagina = <T,>(...datos: T[]) => ({ datos, pagina: 0, tamano: 50, total: datos.length });
const ANULACION = { por: 'Ana Ejemplo', en: '2027-04-12T15:00:00Z', motivo: 'No va' };
const INSCRIPCIONES = 'GET /eventos/1/inscripciones?pagina=0&estado=vigente';
const ENCONTRADOS = pagina({ ...LUCAS, dni: '50555555', categoria: 2014, estado: 'activo', tutores: [] });

let respuestas: Record<string, object | (() => object)>;
let pedidos: { ruta: string; cuerpo: unknown }[];

async function api(pedido: Request): Promise<Response> {
  const url = new URL(pedido.url);
  const ruta = `${pedido.method} ${url.pathname.replace('/api/v1', '')}${url.search}`;
  if (ruta === 'GET /csrf') return Response.json({ token: 't' });
  if (pedido.method !== 'GET') pedidos.push({ ruta, cuerpo: await pedido.clone().json().catch(() => null) });
  const respuesta = respuestas[ruta];
  if (!respuesta) return Response.json({ detail: `Sin respuesta para ${ruta}` }, { status: 500 });
  const datos = typeof respuesta === 'function' ? (respuesta as () => object)() : respuesta;
  return Response.json(datos, { status: 'status' in datos ? (datos.status as number) : 200 });
}

async function abrir(ruta: string, como: 'admin' | 'soporte' = 'admin') {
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
}
const escribir = async (campo: string, texto: string) => {
  const control = await screen.findByLabelText(campo);
  await userEvent.clear(control);
  if (texto) await userEvent.type(control, texto);
};
const tocar = async (boton: string) => userEvent.click(await screen.findByRole('button', { name: boton }));

beforeEach(() => {
  // jsdom no trae los métodos del elemento dialog.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  olvidarTokenCsrf();
  pedidos = [];
  respuestas = {
    'GET /categorias': { categorias: [{ categoria: 2014, activos: 1 }] },
    'GET /eventos?pagina=0': pagina(EVENTO),
    'GET /eventos/1': EVENTO,
    [INSCRIPCIONES]: pagina(INSCRIPCION),
    'GET /pedidos-indumentaria?pagina=0': pagina(PEDIDO),
    'GET /pedidos-indumentaria/3': PEDIDO,
    'GET /alumnos?texto=luc&estado=activo&tamano=50': ENCONTRADOS,
  };
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('eventos (P-11, #77)', () => {
  it('lista con filtro por fechas', async () => {
    respuestas['GET /eventos?pagina=0&desde=2027-05-01'] = pagina();
    await abrir('/eventos');
    const celdas = (await screen.findAllByRole('cell')).map((c) => c.textContent);
    expect(celdas).toEqual(['Torneo de otoño', '18/04/2027', '$ 15.000,00', '1']);
    await userEvent.type(screen.getByLabelText('Desde'), '2027-05-01');
    expect(await screen.findByText('No encontramos eventos')).toBeTruthy();
  });

  it('crea un evento, con precio cero y sin descripción', async () => {
    respuestas['POST /eventos'] = { ...EVENTO, id: '2', nombre: 'Clínica', precio: '0.00', descripcion: null, anotados: 0 };
    await abrir('/eventos');
    await tocar('Nuevo evento');
    await tocar('Crear el evento');
    expect(screen.getByText('Escribí el nombre.')).toBeTruthy();
    expect(screen.getByText('Elegí la fecha.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Nombre'));
    expect(pedidos).toEqual([]);
    await escribir('Nombre', 'Clínica');
    await escribir('Fecha', '2027-06-01');
    await escribir('Precio ($)', '0');
    await tocar('Crear el evento');
    expect(await screen.findByText('Quedó creado el evento Clínica.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver y anotar alumnos' }).getAttribute('href')).toBe('/eventos/2');
    expect(pedidos).toEqual([{ ruta: 'POST /eventos', cuerpo: { nombre: 'Clínica', fecha: '2027-06-01', descripcion: null, precio: '0.00' } }]);
  });

  it('al cambiar el precio avisa que los anotados conservan el suyo', async () => {
    respuestas['PUT /eventos/1'] = { ...EVENTO, precio: '18000.00' };
    await abrir('/eventos/1');
    await tocar('Modificar el evento');
    expect(screen.queryByText(/conserva/)).toBeNull();
    await escribir('Precio ($)', '18.000');
    expect(screen.getByText(/El alumno ya anotado conserva su precio/)).toBeTruthy();
    await tocar('Guardar los cambios');
    expect(await screen.findByText('Los cambios quedaron guardados.')).toBeTruthy();
    expect(screen.getByText('$ 18.000,00')).toBeTruthy();
    expect(pedidos[0]?.cuerpo).toEqual({ nombre: 'Torneo de otoño', fecha: '2027-04-18', descripcion: 'Torneo ficticio', precio: '18000.00', precioAnterior: '15000.00' });
  });

  it('si el evento cambió mientras tanto, avisa y lo vuelve a pedir', async () => {
    respuestas['PUT /eventos/1'] = { status: 409, detail: 'El precio del evento cambió mientras tanto. Revisalo de nuevo.' };
    await abrir('/eventos/1');
    await tocar('Modificar el evento');
    await escribir('Precio ($)', '1');
    await tocar('Guardar los cambios');
    expect((await screen.findByRole('alert')).textContent).toMatch(/cambió mientras tanto/);
    respuestas['GET /eventos/1'] = { ...EVENTO, precio: '22000.00' };
    await tocar('Cancelar');
    expect(await screen.findByText('$ 22.000,00')).toBeTruthy();
  });
});

describe('participantes (P-12, #78)', () => {
  it('muestra lo pagado y el saldo, y filtra por categoría', async () => {
    respuestas['GET /eventos/1/inscripciones?pagina=0&categoria=2014&estado=vigente'] = pagina();
    await abrir('/eventos/1');
    const celdas = (await screen.findAllByRole('cell')).map((c) => c.textContent);
    expect(celdas).toEqual(['Prueba, Lucas', '2014', '03/03/2027', '$ 15.000,00', '$ 5.000,00', '$ 10.000,00', 'Debe', 'Anular']);
    await userEvent.selectOptions(screen.getByLabelText('Categoría'), '2014');
    expect(await screen.findByText('No encontramos participantes')).toBeTruthy();
  });

  it('anota a un alumno buscándolo', async () => {
    respuestas['POST /eventos/1/inscripciones'] = () => {
      respuestas['GET /eventos/1'] = { ...EVENTO, anotados: 2 };
      return INSCRIPCION;
    };
    await abrir('/eventos/1');
    await tocar('Anotar alumno');
    const dialogo = within(screen.getByRole('dialog', { name: 'Anotar alumno' }));
    expect(dialogo.getByText('Al elegirlo queda anotado y debe $ 15.000,00.')).toBeTruthy();
    await userEvent.type(dialogo.getByLabelText('Buscar alumno'), 'luc');
    await userEvent.click(await dialogo.findByRole('button', { name: 'Elegir a Lucas Prueba' }));
    expect(await screen.findByText('Lucas Prueba quedó en el evento, con un precio de $ 15.000,00.')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'POST /eventos/1/inscripciones', cuerpo: { alumnoId: '5' } }]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('2')).toBeTruthy();
  });

  it('si ya estaba anotado, lo dice adentro del diálogo', async () => {
    respuestas['POST /eventos/1/inscripciones'] = () => {
      respuestas['GET /eventos/1'] = { ...EVENTO, anotados: 2 };
      return { status: 409, detail: 'El alumno ya está anotado en este evento.' };
    };
    await abrir('/eventos/1');
    await tocar('Anotar alumno');
    await escribir('Buscar alumno', 'luc');
    await tocar('Elegir a Lucas Prueba');
    expect((await screen.findByRole('alert')).textContent).toBe('El alumno ya está anotado en este evento.');
    expect(screen.getByRole('dialog')).toBeTruthy();
    // Lo anotó otra persona: los datos del evento también se actualizan.
    expect(await screen.findByText('2')).toBeTruthy();
  });

  it('anula una inscripción con motivo', async () => {
    respuestas['POST /eventos/1/inscripciones/7/anulacion'] = () => {
      respuestas[INSCRIPCIONES] = pagina();
      return { ...INSCRIPCION, estado: 'anulada', anulacion: ANULACION };
    };
    await abrir('/eventos/1');
    await tocar('Anular la inscripción de Lucas Prueba');
    const dialogo = within(screen.getByRole('dialog', { name: '¿Anular la inscripción de Lucas Prueba?' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Anular la inscripción' }));
    expect(dialogo.getByText('Escribí el motivo.')).toBeTruthy();
    await userEvent.type(dialogo.getByLabelText('Motivo'), 'No va');
    await userEvent.click(dialogo.getByRole('button', { name: 'Anular la inscripción' }));
    expect(await screen.findByText('La inscripción de Lucas Prueba quedó anulada.')).toBeTruthy();
    expect(await screen.findByText('Todavía no hay alumnos anotados')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Participantes');
    expect(pedidos).toEqual([{ ruta: 'POST /eventos/1/inscripciones/7/anulacion', cuerpo: { motivo: 'No va' } }]);
  });

  it('si tiene pagos, explica qué hacer primero', async () => {
    respuestas['POST /eventos/1/inscripciones/7/anulacion'] = { status: 422, codigo: 'RN-33', detail: 'Esta inscripción tiene pagos. Primero hay que anular el pago y después la inscripción.' };
    await abrir('/eventos/1');
    await tocar('Anular la inscripción de Lucas Prueba');
    await escribir('Motivo', 'x');
    await tocar('Anular la inscripción');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Primero hay que anular el pago.*\(RN-33\)/);
  });

  it('en modo soporte se consulta sin poder modificar', async () => {
    await abrir('/eventos/1', 'soporte');
    expect(await screen.findByRole('table')).toBeTruthy();
    for (const boton of ['Modificar el evento', 'Anotar alumno', 'Anular la inscripción de Lucas Prueba']) expect(screen.queryByRole('button', { name: boton })).toBeNull();
  });
});

describe('pedidos de indumentaria (P-13, #79)', () => {
  it('filtra por alumno y categoría, y vuelve del detalle con los filtros', async () => {
    respuestas['GET /pedidos-indumentaria?pagina=0&categoria=2014'] = pagina(PEDIDO);
    respuestas['GET /pedidos-indumentaria?pagina=0&texto=ana&categoria=2014'] = pagina();
    await abrir('/indumentaria?categoria=2014');
    await userEvent.click(await screen.findByRole('link', { name: 'Prueba, Lucas, pedido del 05/03/2027' }));
    await userEvent.click(await screen.findByRole('link', { name: 'Volver a Pedidos de indumentaria' }));
    await screen.findByRole('table');
    await userEvent.type(screen.getByLabelText('Buscar'), 'ana');
    expect(await screen.findByText('No encontramos pedidos')).toBeTruthy();
  });

  it('registra un pedido y, si hay que reintentar, manda la misma clave', async () => {
    let intentos = 0;
    respuestas['POST /pedidos-indumentaria'] = () => (++intentos === 1 ? { status: 503, detail: 'El servidor está ocupado.' } : PEDIDO);
    await abrir('/indumentaria');
    await tocar('Nuevo pedido');
    await tocar('Registrar el pedido');
    expect(screen.getByText('Elegí el alumno.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Buscar alumno'));
    expect(pedidos).toEqual([]);
    await escribir('Buscar alumno', 'luc');
    await tocar('Elegir a Lucas Prueba');
    expect(document.activeElement).toBe(screen.getByLabelText('Fecha del pedido'));
    await escribir('Fecha del pedido', '2026-03-05');
    await escribir('Importe ($)', '25.000');
    await escribir('Descripción', 'Camiseta talle 10');
    await tocar('Registrar el pedido');
    expect((await screen.findByRole('alert')).textContent).toBe('El servidor está ocupado.');
    await tocar('Registrar el pedido');
    expect(await screen.findByText(/Quedó registrado el pedido de Lucas Prueba por \$ 25\.000,00/)).toBeTruthy();
    const [primero, segundo] = pedidos.map((p) => p.cuerpo as Esquemas['PedidoNuevo']);
    expect(primero).toEqual({ clave: expect.stringMatching(/^[0-9a-f-]{36}$/), alumnoId: '5', fecha: '2026-03-05', importe: '25000.00', descripcion: 'Camiseta talle 10' });
    expect(segundo).toEqual(primero);
    // Otro formulario, otra clave, y empieza vacío.
    await tocar('Nuevo pedido');
    expect(screen.getByLabelText<HTMLInputElement>('Importe ($)').value).toBe('');
    await escribir('Buscar alumno', 'luc');
    await tocar('Elegir a Lucas Prueba');
    await escribir('Importe ($)', '1');
    await tocar('Registrar el pedido');
    await screen.findByText(/Quedó registrado/);
    expect((pedidos[2]?.cuerpo as Esquemas['PedidoNuevo']).clave).not.toBe(primero?.clave);
  });

  it('anula un pedido con motivo desde su detalle', async () => {
    respuestas['POST /pedidos-indumentaria/3/anulacion'] = { ...PEDIDO, estado: 'anulado', saldo: '0.00', anulacion: ANULACION };
    await abrir('/indumentaria/3');
    await tocar('Anular el pedido');
    await escribir('Motivo', 'No va');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Anular el pedido' }));
    expect(await screen.findByText('El pedido quedó anulado.')).toBeTruthy();
    expect(screen.getByText('12/04/2027 12:00, Ana Ejemplo: No va')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Anular el pedido' })).toBeNull();
    expect(document.activeElement?.textContent).toBe('Pedido del 05/03/2027');
  });

  it('el detalle muestra los pagos y en modo soporte no se anula', async () => {
    respuestas['GET /pedidos-indumentaria/3'] = { ...PEDIDO, pagado: '5000.00', saldo: '20000.00', pagos: [{ id: '1', fecha: '2027-03-06', formaDePago: 'Efectivo', importe: '5000.00' }] };
    await abrir('/indumentaria/3', 'soporte');
    expect((await screen.findByRole('table', { name: 'Lo que se pagó de este pedido' })).textContent).toContain('Efectivo');
    expect(screen.queryByRole('button', { name: 'Anular el pedido' })).toBeNull();
  });
});
