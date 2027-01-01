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
  abiertoEn: null, abiertoPor: null, anulaciones: [], resumen: { cuotas: 5, conDescuento: 2, conSaldoAFavor: 1 },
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
const valor = (campo: string) => screen.getByLabelText<HTMLInputElement>(campo).value;

beforeEach(() => {
  // jsdom no trae los métodos del elemento dialog.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  olvidarTokenCsrf();
  pedidos = [];
  respuestas = { [`GET ${RUTA}`]: SIN_ABRIR, [`GET ${RUTA}/alumnos-sin-cuota`]: { alumnos: [] }, 'GET /meses?anio=2027': MESES, 'GET /montos-cuota': { montos: [VIGENTE] } };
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

const LUCAS = { id: '5', nombre: 'Lucas', apellido: 'Prueba' };

describe('corregir un mes (#68, #69)', () => {
  const CON_MOTIVO = { motivo: 'Fecha equivocada' };

  it('anula la apertura con motivo y se puede abrir de nuevo', async () => {
    respuestas[`GET ${RUTA}`] = ABIERTO;
    respuestas[`POST ${RUTA}/apertura/anulacion`] = { ...SIN_ABRIR, estado: 'anulado', anulaciones: [{ por: 'Ana Ejemplo', en: '2027-04-05T15:10:00Z', motivo: 'Fecha equivocada' }] };
    await abrir('/cuotas/meses/2027-04');
    await tocar('Anular la apertura');
    const dialogo = within(screen.getByRole('dialog', { name: '¿Anular la apertura de abril de 2027?' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Anular la apertura' }));
    expect(dialogo.getByText('Escribí el motivo.')).toBeTruthy();
    expect(document.activeElement).toBe(dialogo.getByLabelText('Motivo'));
    expect(pedidos).toEqual([]);
    await userEvent.type(dialogo.getByLabelText('Motivo'), CON_MOTIVO.motivo);
    await userEvent.click(dialogo.getByRole('button', { name: 'Anular la apertura' }));
    expect(await screen.findByText('La apertura de abril de 2027 quedó anulada.')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: `POST ${RUTA}/apertura/anulacion`, cuerpo: CON_MOTIVO }]);
    expect(screen.getByRole('button', { name: 'Abrir el mes' })).toBeTruthy();
    expect(screen.getByText('05/04/2027 12:10, Ana Ejemplo: Fecha equivocada')).toBeTruthy();
  });

  it('si el mes tiene pagos, explica por qué no se puede', async () => {
    respuestas[`GET ${RUTA}`] = ABIERTO;
    respuestas[`POST ${RUTA}/apertura/anulacion`] = { status: 422, codigo: 'RN-61', detail: 'No se puede anular la apertura: 2 cuotas ya tienen pagos registrados.' };
    await abrir('/cuotas/meses/2027-04');
    await tocar('Anular la apertura');
    const dialogo = within(screen.getByRole('dialog'));
    await userEvent.type(dialogo.getByLabelText('Motivo'), 'x');
    await userEvent.click(dialogo.getByRole('button', { name: 'Anular la apertura' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/2 cuotas ya tienen pagos/);
  });

  it('marca un mes sin cobro, también por adelantado, y lo deshace', async () => {
    const enero = { ...SIN_ABRIR, periodo: '2090-01', puedeAbrirse: false };
    respuestas['GET /meses/2090-01'] = enero;
    respuestas['POST /meses/2090-01/sin-cobro'] = { ...enero, estado: 'sin_cobro', monto: null };
    respuestas['DELETE /meses/2090-01/sin-cobro'] = enero;
    await abrir('/cuotas/meses/2090-01');
    await tocar('Marcar como sin cobro');
    expect(await screen.findByText('Enero de 2090 quedó marcado como sin cobro.')).toBeTruthy();
    await tocar('Quitar la marca');
    expect(await screen.findByText('Enero de 2090 ya no está marcado como sin cobro.')).toBeTruthy();
    expect(pedidos.map(({ ruta }) => ruta)).toEqual(['POST /meses/2090-01/sin-cobro', 'DELETE /meses/2090-01/sin-cobro']);
  });

  it('si otra persona ya cambió el mes, muestra cómo quedó', async () => {
    respuestas[`POST ${RUTA}/sin-cobro`] = { status: 409, detail: 'El mes ya está marcado como sin cobro.' };
    await abrir('/cuotas/meses/2027-04');
    await screen.findByRole('button', { name: 'Marcar como sin cobro' });
    respuestas[`GET ${RUTA}`] = { ...SIN_ABRIR, estado: 'sin_cobro', puedeAbrirse: false, monto: null };
    await tocar('Marcar como sin cobro');
    expect(await screen.findByRole('button', { name: 'Quitar la marca' })).toBeTruthy();
  });

  it('si no se puede comprobar quién no tiene cuota, lo dice y deja reintentar', async () => {
    respuestas[`GET ${RUTA}`] = ABIERTO;
    respuestas[`GET ${RUTA}/alumnos-sin-cuota`] = { status: 503 };
    await abrir('/cuotas/meses/2027-04');
    expect(await screen.findByText('No pudimos comprobar si falta la cuota de algún alumno.')).toBeTruthy();
    respuestas[`GET ${RUTA}/alumnos-sin-cuota`] = { alumnos: [{ ...LUCAS, importeSugerido: '30000.00', anulada: false }] };
    await tocar('Reintentar');
    expect(await screen.findByText(/Hay 1 alumno sin cuota/)).toBeTruthy();
  });

  it('avisa qué alumnos activos no tienen cuota y se la agrega', async () => {
    respuestas[`GET ${RUTA}`] = ABIERTO;
    respuestas[`GET ${RUTA}/alumnos-sin-cuota`] = { alumnos: [{ ...LUCAS, importeSugerido: '30000.00', anulada: false }, { id: '2', nombre: 'Julia', apellido: 'Ejemplo', importeSugerido: '27000.00', anulada: true }] };
    respuestas['POST /cuotas'] = { ...CUOTA, id: '40', alumno: LUCAS, importe: '15000.00' };
    await abrir('/cuotas/meses/2027-04');
    expect(await screen.findByText(/Hay 1 alumno sin cuota/)).toBeTruthy();
    expect(screen.getByText('(tenía una y se anuló)', { exact: false })).toBeTruthy();
    await tocar('Agregar cuota de Lucas Prueba');
    expect(valor('Importe ($)')).toBe('30000');
    await escribir('Importe ($)', '');
    await tocar('Agregar cuota');
    expect(screen.getByText(/Escribí un importe mayor que cero/)).toBeTruthy();
    await escribir('Importe ($)', '15.000');
    respuestas[`GET ${RUTA}/alumnos-sin-cuota`] = { alumnos: [] };
    respuestas[`GET ${RUTA}`] = { ...ABIERTO, resumen: { ...ABIERTO.resumen, cuotas: 6 } };
    await tocar('Agregar cuota');
    expect((await screen.findByRole('link', { name: 'Ver la cuota' })).parentElement?.textContent).toMatch(/Lucas Prueba ya tiene su cuota de \$ 15\.000,00/);
    expect(screen.getByText('Ver 6 cuotas')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'POST /cuotas', cuerpo: { periodo: '2027-04', alumnoId: '5', importe: '15000.00' } }]);
    expect(screen.queryByText('Alumnos activos sin cuota de este mes')).toBeNull();
  });
});

const CUOTA: Esquemas['Cuota'] = {
  id: '17', alumno: LUCAS, periodo: '2027-04', fechaVencimiento: '2027-04-10', estado: 'vencida', importe: '27000.00', recargo: '2700.00', pagado: '5000.00', saldo: '24700.00',
  monto: '30000.00', descuento: 10, generadaEn: '2027-04-05T15:00:00Z', anulacion: null, ajustes: [],
  recargos: [{ id: '8', porcentaje: 10, importe: '2700.00', pagado: '0.00', fechaAplicacion: '2027-04-11', estado: 'vigente', cierre: null }],
  pagos: [{ id: '3', fecha: '2027-04-08', formaDePago: 'Efectivo', importe: '5000.00', deRecargo: false }],
};

describe('cuotas (P-10, #69)', () => {
  const listado = (...datos: Esquemas['Cuota'][]) => ({ datos, pagina: 0, tamano: 50, total: datos.length });

  it('filtra por alumno, mes y estado, y vuelve con los filtros', async () => {
    respuestas['GET /cuotas?pagina=0&periodo=2027-04'] = listado(CUOTA);
    respuestas['GET /cuotas?pagina=0'] = listado(CUOTA, { ...CUOTA, id: '9', periodo: '2027-03', estado: 'pagada', saldo: '0.00' });
    respuestas['GET /cuotas?pagina=0&texto=luc'] = listado();
    respuestas['GET /cuotas/17'] = CUOTA;
    respuestas[`GET ${RUTA}/alumnos-sin-cuota`] = { alumnos: [{ ...LUCAS, importeSugerido: '1.00', anulada: false }] };
    await abrir('/cuotas?periodo=2027-04');
    const celdas = (await screen.findAllByRole('cell')).map((c) => c.textContent);
    expect(celdas).toEqual(['Prueba, Lucas, abril de 2027', '10/04/2027', '$ 27.000,00', '$ 2.700,00', '$ 5.000,00', '$ 24.700,00', 'Vencida']);
    expect(screen.getByText(/Hay 1 alumno activo sin cuota de abril de 2027/)).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText('Mes'), 'todos');
    expect(await screen.findByRole('cell', { name: 'Marzo de 2027' })).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Prueba, Lucas, abril de 2027' }));
    await userEvent.click(await screen.findByRole('link', { name: 'Volver a Cuotas' }));
    expect(await screen.findByRole('cell', { name: 'Marzo de 2027' })).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Buscar'), 'luc');
    expect(await screen.findByText('No encontramos cuotas')).toBeTruthy();
  });

  it('ajusta el importe con motivo y muestra el historial', async () => {
    respuestas['GET /cuotas/17'] = CUOTA;
    respuestas['POST /cuotas/17/ajustes'] = { ...CUOTA, importe: '3000.00', ajustes: [{ id: '1', importeAnterior: '27000.00', importeNuevo: '3000.00', motivo: 'Vino una semana', por: 'Ana Ejemplo', en: '2027-04-12T15:00:00Z' }] };
    await abrir('/cuotas/17');
    expect(await screen.findByText('$ 30.000,00, con el 10 % de descuento por hermanos')).toBeTruthy();
    await tocar('Ajustar el importe');
    await tocar('Guardar el ajuste');
    expect(screen.getByText('Escribí un importe distinto del que ya tiene.')).toBeTruthy();
    expect(screen.getByText('Escribí el motivo.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Importe nuevo ($)'));
    await escribir('Importe nuevo ($)', '3000');
    expect(screen.getByText(/Ya pagó más que eso/)).toBeTruthy();
    await escribir('Motivo', 'Vino una semana');
    await tocar('Guardar el ajuste');
    expect(await screen.findByText('El importe de la cuota ahora es $ 3.000,00.')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'POST /cuotas/17/ajustes', cuerpo: { importeAnterior: '27000.00', importeNuevo: '3000.00', motivo: 'Vino una semana' } }]);
    expect(screen.getByRole('table', { name: 'Cambios del importe' }).textContent).toContain('12/04/2027 12:00, Ana Ejemplo');
  });

  it('si la cuota cambió mientras tanto, avisa y la vuelve a pedir', async () => {
    respuestas['GET /cuotas/17'] = CUOTA;
    respuestas['POST /cuotas/17/ajustes'] = { status: 409, detail: 'El importe de la cuota cambió mientras tanto. Revisala de nuevo.' };
    await abrir('/cuotas/17');
    await tocar('Ajustar el importe');
    await escribir('Importe nuevo ($)', '0');
    await escribir('Motivo', 'x');
    await tocar('Guardar el ajuste');
    expect((await screen.findByRole('alert')).textContent).toMatch(/cambió mientras tanto/);
    respuestas['GET /cuotas/17'] = { ...CUOTA, importe: '11000.00' };
    await tocar('Cancelar');
    expect(await screen.findByText('$ 11.000,00')).toBeTruthy();
  });

  it('anula la cuota con motivo', async () => {
    respuestas['GET /cuotas/17'] = CUOTA;
    respuestas['POST /cuotas/17/anulacion'] = { ...CUOTA, estado: 'anulada', saldo: '0.00', anulacion: { por: 'Ana Ejemplo', en: '2027-04-12T15:00:00Z', motivo: 'Se cargó de más' } };
    await abrir('/cuotas/17');
    await tocar('Anular la cuota');
    const dialogo = within(screen.getByRole('dialog'));
    expect(dialogo.getByText(/Lo que ya pagó, \$ 5\.000,00, pasa a otras cuotas/)).toBeTruthy();
    await userEvent.type(dialogo.getByLabelText('Motivo'), 'Se cargó de más');
    await userEvent.click(dialogo.getByRole('button', { name: 'Anular la cuota' }));
    expect(await screen.findByText('La cuota quedó anulada.')).toBeTruthy();
    expect(screen.getByText('12/04/2027 12:00, Ana Ejemplo: Se cargó de más')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ajustar el importe' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Condonar' })).toBeNull();
  });

  it.each([
    ['Condonar', 'condonacion', 'condonado'],
    ['Anular', 'anulacion', 'anulado'],
  ] as const)('%s un recargo pide el motivo y lo deja en el historial (#70)', async (boton, accion, estado) => {
    respuestas['GET /cuotas/17'] = CUOTA;
    const recargo = { ...CUOTA.recargos[0]!, estado, cierre: { por: 'Ana Ejemplo', en: '2027-04-12T15:00:00Z', motivo: 'Avisó antes' } };
    respuestas[`POST /recargos/8/${accion}`] = { ...CUOTA, recargo: '0.00', saldo: '22000.00', recargos: [recargo] };
    await abrir('/cuotas/17');
    await tocar(boton);
    expect(screen.getByRole('dialog', { name: `¿${boton} el recargo de $ 2.700,00?` })).toBeTruthy();
    await escribir('Motivo', 'Avisó antes');
    await tocar(`${boton} el recargo`);
    expect(await screen.findByText(`El recargo quedó ${estado}.`)).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: `POST /recargos/8/${accion}`, cuerpo: { motivo: 'Avisó antes' } }]);
    expect(screen.getByText('12/04/2027 12:00, Ana Ejemplo: Avisó antes')).toBeTruthy();
    expect(screen.queryByRole('button', { name: boton })).toBeNull();
  });

  it('en modo soporte se consulta sin poder corregir', async () => {
    respuestas['GET /cuotas/17'] = CUOTA;
    await abrir('/cuotas/17', 'soporte');
    expect(await screen.findByRole('table', { name: 'Recargos de la cuota' })).toBeTruthy();
    for (const boton of ['Ajustar el importe', 'Anular la cuota', 'Condonar', 'Anular']) expect(screen.queryByRole('button', { name: boton })).toBeNull();
  });
});
