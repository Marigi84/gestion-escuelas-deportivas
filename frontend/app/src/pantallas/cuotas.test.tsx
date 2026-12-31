import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Esquemas } from '../api/cliente.ts';
import { olvidarTokenCsrf } from '../api/csrf.ts';
import { rutas } from '../rutas/rutas.tsx';
import { SESIONES_DE_EJEMPLO } from '../sesion/fuentes.ts';
import { ProveedorSesion } from '../sesion/ProveedorSesion.tsx';
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Pantallas P-08 y P-09 (#66, #67), con la API simulada. */
const SIN_ABRIR: Esquemas['Mes'] = {
  periodo: '2027-04', estado: 'sin_abrir', puedeAbrirse: true, monto: '30000.00', fechaVencimiento: '2027-04-10',
  recargos: [{ porcentaje: 10, alVencer: true, fechaAplicacion: '2027-04-11' }], descuentoHermanos: 10,
  abiertoEn: null, abiertoPor: null, resumen: { cuotas: 5, conDescuento: 2, conSaldoAFavor: 1 },
};
const ABIERTO: Esquemas['Mes'] = { ...SIN_ABRIR, estado: 'abierto', puedeAbrirse: false, abiertoEn: '2027-04-05T15:00:00Z', abiertoPor: 'Ana Ejemplo' };
const RUTA = '/meses/2027-04';
const vacio = { estado: 'sin_abrir' as const, puedeAbrirse: false, monto: null, fechaVencimiento: null };
const MESES: Esquemas['MesesDelAnio'] = {
  anio: 2027, mesEnCurso: '2027-04',
  meses: [
    { ...vacio, periodo: '2027-01', estado: 'sin_cobro' },
    { periodo: '2027-03', estado: 'abierto', puedeAbrirse: false, monto: '30000.00', fechaVencimiento: '2027-03-10' },
    { ...vacio, periodo: '2027-04', puedeAbrirse: true },
  ],
};
const VIGENTE = { id: '1', monto: '30000.00', fechaDesde: '2027-01-01', estado: 'vigente' as const };

let respuestas: Record<string, object | (() => object)>;
let pedidos: { ruta: string; cuerpo: unknown }[];

async function api(pedido: Request): Promise<Response> {
  const url = new URL(pedido.url);
  const ruta = `${pedido.method} ${url.pathname.replace('/api/v1', '')}${url.search}`;
  if (ruta === 'GET /csrf') return Response.json({ token: 't' });
  if (pedido.method !== 'GET') pedidos.push({ ruta, cuerpo: await pedido.clone().json() });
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
const valor = (campo: string) => screen.getByLabelText<HTMLInputElement>(campo).value;

beforeEach(() => {
  // jsdom no trae los métodos del elemento dialog.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  olvidarTokenCsrf();
  pedidos = [];
  respuestas = { [`GET ${RUTA}`]: SIN_ABRIR, 'GET /meses?anio=2027': MESES, 'GET /montos-cuota': { montos: [VIGENTE] } };
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('meses y monto (P-08)', () => {
  it('muestra los meses con su estado y avisa cuál falta abrir', async () => {
    await abrir('/cuotas/meses?anio=2027');
    const tabla = await screen.findByRole('table', { name: 'Estado de cada mes de 2027' });
    const filas = within(tabla).getAllByRole('row').slice(1).map((f) => within(f).getAllByRole('cell').map((c) => c.textContent));
    expect(filas).toEqual([
      ['Enero de 2027', 'Sin cobro', '—', '—'],
      ['Marzo de 2027', 'Abierto', '10/03/2027', '$ 30.000,00'],
      ['Abril de 2027', 'Sin abrir', '—', '—'],
    ]);
    expect(screen.getByRole('link', { name: 'Revisar y abrir' }).getAttribute('href')).toBe('/cuotas/meses/2027-04');
    respuestas['GET /meses?anio=2026'] = { ...MESES, anio: 2026, meses: [{ ...vacio, periodo: '2026-01' }] };
    await tocar('Ver 2026');
    expect(await screen.findByRole('link', { name: 'Enero de 2026' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Revisar y abrir' })).toBeNull();
  });

  it('carga un monto nuevo y lo suma al historial', async () => {
    respuestas['POST /montos-cuota'] = { montos: [{ id: '2', monto: '35000.00', fechaDesde: '2027-05-01', estado: 'futuro' }, VIGENTE] };
    await abrir('/cuotas/meses?anio=2027');
    await tocar('Guardar monto');
    expect(screen.getByText('Escribí un importe mayor que cero, por ejemplo 30.000.')).toBeTruthy();
    expect(pedidos).toEqual([]);
    await escribir('Monto nuevo ($)', '35.000');
    await escribir('Rige desde', '2027-05-01');
    await tocar('Guardar monto');
    expect(await screen.findByText('El monto nuevo quedó guardado.')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'POST /montos-cuota', cuerpo: { monto: '35000.00', fechaDesde: '2027-05-01' } }]);
    expect(within(screen.getByRole('table', { name: 'Historial' })).getByText('Próximo')).toBeTruthy();
    expect(valor('Monto nuevo ($)')).toBe('');
  });

  it('si la fecha se repite, muestra el motivo y conserva lo escrito', async () => {
    respuestas['POST /montos-cuota'] = { status: 409, detail: 'Ya hay un monto que rige desde esa fecha. Elegí otra.' };
    await abrir('/cuotas/meses?anio=2027');
    await escribir('Monto nuevo ($)', '35000');
    await tocar('Guardar monto');
    expect((await screen.findByRole('alert')).textContent).toBe('Ya hay un monto que rige desde esa fecha. Elegí otra.');
    expect(valor('Monto nuevo ($)')).toBe('35000');
  });
});

describe('apertura del mes (P-09)', () => {
  it('confirma lo que propone la escuela y muestra el resultado', async () => {
    respuestas[`POST ${RUTA}/apertura`] = ABIERTO;
    await abrir('/cuotas/meses/2027-04');
    expect(await screen.findByText('Se van a generar 5 cuotas, una por alumno activo.')).toBeTruthy();
    expect(screen.getByText('2 con el 10 % de descuento por hermanos.')).toBeTruthy();
    expect(screen.getByText(/Hay 1 alumno con saldo a favor/)).toBeTruthy();
    expect([valor('Monto de la cuota ($)'), valor('Vencimiento'), valor('Recargo (%)')]).toEqual(['30000', '2027-04-10', '10']);
    await tocar('Abrir el mes');
    const dialogo = screen.getByRole('dialog', { name: '¿Abrir abril de 2027?' });
    expect(dialogo.textContent).toContain('Cuota de $ 30.000,00, con vencimiento el 10/04/2027.');
    expect(pedidos).toEqual([]);
    await tocar('Sí, abrir el mes');
    expect(await screen.findByText('Listo: abril de 2027 quedó abierto y se generaron 5 cuotas.')).toBeTruthy();
    expect(document.activeElement?.textContent).toBe('Abril de 2027');
    expect(screen.getByText('Ana Ejemplo, el 05/04/2027 12:00')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abrir el mes' })).toBeNull();
    expect(pedidos).toEqual([
      { ruta: `POST ${RUTA}/apertura`, cuerpo: { monto: '30000.00', montoPropuesto: '30000.00', esMontoNuevo: false, fechaVencimiento: '2027-04-10', recargos: [{ porcentaje: 10, fechaAplicacion: null }] } },
    ]);
  });

  it('se pueden cambiar todos los valores, y el monto puede quedar como el de la escuela', async () => {
    respuestas[`POST ${RUTA}/apertura`] = ABIERTO;
    await abrir('/cuotas/meses/2027-04');
    const casilla = 'Es el nuevo monto de la escuela, desde hoy';
    await escribir('Monto de la cuota ($)', '30.000,00');
    expect(screen.queryByLabelText(casilla)).toBeNull();
    await escribir('Monto de la cuota ($)', '32.500,50');
    await userEvent.click(screen.getByLabelText(casilla));
    await escribir('Vencimiento', '2027-04-15');
    await userEvent.click(screen.getByLabelText('En una fecha'));
    await userEvent.click(screen.getByLabelText('Agregar un segundo recargo más adelante'));
    await tocar('Abrir el mes');
    expect(screen.getAllByText('Elegí la fecha.')).toHaveLength(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    await escribir('Fecha del recargo', '2027-04-18');
    await escribir('Segundo recargo (%)', '7,5');
    await escribir('Fecha del segundo recargo', '2027-04-25');
    await tocar('Abrir el mes');
    await tocar('Sí, abrir el mes');
    await screen.findByText(/quedó abierto/);
    expect(pedidos[0]?.cuerpo).toEqual({
      monto: '32500.50', montoPropuesto: '30000.00', esMontoNuevo: true, fechaVencimiento: '2027-04-15',
      recargos: [{ porcentaje: 10, fechaAplicacion: '2027-04-18' }, { porcentaje: 7.5, fechaAplicacion: '2027-04-25' }],
    });
  });

  it('una regla que no se cumple se explica, y al cerrar queda lo escrito', async () => {
    respuestas[`POST ${RUTA}/apertura`] = { status: 422, codigo: 'RN-05', detail: 'El vencimiento no puede ser anterior a hoy: las cuotas nacerían vencidas.' };
    await abrir('/cuotas/meses/2027-04');
    await escribir('Vencimiento', '2027-04-01');
    await tocar('Abrir el mes');
    await tocar('Sí, abrir el mes');
    expect((await screen.findByRole('alert')).textContent).toMatch(/nacerían vencidas. \(RN-05\)/);
    await tocar('Revisar');
    expect(valor('Vencimiento')).toBe('2027-04-01');
  });

  it('si otra persona lo abrió antes, avisa y muestra el mes abierto', async () => {
    respuestas[`POST ${RUTA}/apertura`] = { status: 409, detail: 'El mes ya está abierto. Las cuotas se generaron una sola vez.' };
    await abrir('/cuotas/meses/2027-04');
    await tocar('Abrir el mes');
    await tocar('Sí, abrir el mes');
    expect((await screen.findByRole('alert')).textContent).toMatch(/ya está abierto/);
    respuestas[`GET ${RUTA}`] = ABIERTO;
    await tocar('Revisar');
    expect(await screen.findByText('Ana Ejemplo, el 05/04/2027 12:00')).toBeTruthy();
  });

  it('mientras se abre, Escape no cierra el aviso ni esconde el error', async () => {
    let responder: (respuesta: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn((pedido: Request) => (pedido.url.endsWith('/apertura') ? new Promise<Response>((r) => { responder = r; }) : api(pedido))));
    await abrir('/cuotas/meses/2027-04');
    await tocar('Abrir el mes');
    await tocar('Sí, abrir el mes');
    const dialogo = screen.getByRole<HTMLDialogElement>('dialog');
    fireEvent(dialogo, new Event('cancel', { cancelable: true }));
    // Con un segundo Escape, el navegador lo cierra sin preguntar.
    dialogo.open = false;
    fireEvent(dialogo, new Event('close'));
    expect(within(screen.getByRole('dialog')).getByText('Abriendo el mes…')).toBeTruthy();
    await act(async () => responder(Response.json({ detail: 'El servidor está ocupado.' }, { status: 503 })));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sin monto cargado, el que se escribe queda como el de la escuela', async () => {
    respuestas[`GET ${RUTA}`] = { ...SIN_ABRIR, monto: null, resumen: { cuotas: 0, conDescuento: 0, conSaldoAFavor: 0 } };
    respuestas[`POST ${RUTA}/apertura`] = ABIERTO;
    await abrir('/cuotas/meses/2027-04');
    expect(await screen.findByText('No hay alumnos activos: no se va a generar ninguna cuota.')).toBeTruthy();
    await tocar('Abrir el mes');
    expect(screen.queryByRole('dialog')).toBeNull();
    await escribir('Monto de la cuota ($)', '28000');
    await tocar('Abrir el mes');
    expect(screen.getByRole('dialog').textContent).toContain('No hay alumnos activos');
    await tocar('Sí, abrir el mes');
    await screen.findByText(/quedó abierto/);
    expect(pedidos[0]?.cuerpo).toMatchObject({ monto: '28000.00', montoPropuesto: null, esMontoNuevo: true });
  });

  it.each([
    ['uno que no empezó', { ...SIN_ABRIR, periodo: '2090-01', puedeAbrirse: false }, /Todavía no empezó/],
    ['uno que ya pasó', { ...SIN_ABRIR, periodo: '2025-01', puedeAbrirse: false }, /Este mes terminó/],
    ['uno sin cobro', { ...SIN_ABRIR, periodo: '2025-01', estado: 'sin_cobro', puedeAbrirse: false, monto: null }, /no se cobra/],
  ])('no ofrece abrir %s', async (_, mes, texto) => {
    respuestas[`GET /meses/${mes.periodo}`] = mes;
    await abrir(`/cuotas/meses/${mes.periodo}`);
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abrir el mes' })).toBeNull();
  });

  it('en modo soporte se ve, sin poder tocarlo', async () => {
    await abrir('/cuotas/meses/2027-04', 'soporte');
    expect((await screen.findByRole('group', { name: 'Abrir el mes (solo lectura)' })).hasAttribute('disabled')).toBe(true);
  });
});
