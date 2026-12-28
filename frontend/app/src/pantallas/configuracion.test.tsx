import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

/** Pantallas de #53 y #54 (P-20) y de #55 (P-27 y P-28), con la API simulada. */
const ESCUELA: Esquemas['Escuela'] = {
  codigo: 'rojas-fc', nombre: 'Rojas FC', telefono: null, mail: null, direccion: null, colorPrimario: '#3D982C', colorSecundario: null, escudo: null,
  diaVencimiento: 10, descuentoHermanos: 12.5, recargos: [{ porcentaje: 10, dia: null }],
};
const CLUB: Esquemas['DetalleDeEscuela'] = {
  id: '7', codigo: 'club-vecino', nombre: 'Club Vecino', estado: 'activa', fechaAlta: '2026-12-24', fechaBaja: null, fechaLimite: null,
  telefono: null, mail: null, direccion: null, puedeReactivarse: false, fechaAnonimizacion: null,
};
const DE_BAJA = { ...CLUB, estado: 'baja' as const, fechaBaja: '2026-12-24', fechaLimite: '2027-06-24', puedeReactivarse: true };

type Respuesta = object | ((cuerpo: unknown) => object);
let respuestas: Record<string, Respuesta>;
let pedidos: { ruta: string; cuerpo: unknown }[];
let sesion: Sesion | null;

async function api(pedido: Request): Promise<Response> {
  const url = new URL(pedido.url);
  const ruta = `${pedido.method} ${url.pathname.replace('/api/v1', '')}${url.search}`;
  if (ruta === 'GET /csrf') return Response.json({ token: 't' });
  const esArchivo = pedido.headers.get('content-type')?.startsWith('multipart/');
  const cuerpo: unknown = esArchivo ? 'archivo' : await pedido.clone().json().catch(() => undefined);
  if (pedido.method !== 'GET') pedidos.push({ ruta, cuerpo });
  const respuesta = respuestas[ruta];
  if (!respuesta) return Response.json({ detail: `Sin respuesta para ${ruta}` }, { status: 500 });
  const datos = typeof respuesta === 'function' ? (respuesta as (c: unknown) => object)(cuerpo) : respuesta;
  return Response.json(datos, { status: 'status' in datos ? (datos.status as number) : 200 });
}

async function abrir(ruta: string, como: 'admin' | 'superadmin') {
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
  respuestas = { 'GET /escuela': ESCUELA };
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('datos y escudo (P-20)', () => {
  it('guarda los datos y la aplicación toma el nombre y el color nuevos', async () => {
    respuestas['PUT /escuela'] = (cuerpo) => {
      const { nombre, colorPrimario } = cuerpo as Esquemas['DatosDeEscuela'];
      sesion = { ...sesion!, escuela: { ...sesion!.escuela!, nombre, color: colorPrimario } };
      return { ...ESCUELA, nombre, colorPrimario };
    };
    await abrir('/configuracion', 'admin');
    await escribir('Nombre de la escuela', '');
    await escribir('Mail de contacto', 'sin-arroba');
    await tocar('Guardar datos');
    expect(screen.getByText('Escribí el nombre.')).toBeTruthy();
    expect(screen.getByText(/Escribí un mail válido/)).toBeTruthy();
    expect(pedidos).toEqual([]);

    await escribir('Nombre de la escuela', ' Rojas Fútbol ');
    await escribir('Mail de contacto', '');
    await escribir('Teléfono', '2474 555');
    fireEvent.change(screen.getByLabelText('Color principal'), { target: { value: '#1f3fa8' } });
    await tocar('Guardar datos');
    expect(await screen.findByText('Los datos quedaron guardados.')).toBeTruthy();
    expect(pedidos).toEqual([
      { ruta: 'PUT /escuela', cuerpo: { nombre: 'Rojas Fútbol', telefono: '2474 555', mail: null, direccion: null, colorPrimario: '#1F3FA8', colorSecundario: null } },
    ]);
    expect(screen.getByText('Rojas Fútbol', { selector: '.marco__titulo' })).toBeTruthy();
  });

  it('avisa sin subirlo si el archivo no es una imagen o pesa más de 2 MB, y sube el correcto', async () => {
    const escudo = '/api/v1/publico/escudos/rojas-fc/abc.png';
    respuestas['PUT /escuela/logo'] = { escudo };
    await abrir('/configuracion', 'admin');
    const selector = await screen.findByLabelText('Archivo del escudo');
    const elegir = (archivo: File) => fireEvent.change(selector, { target: { files: [archivo] } });
    elegir(new File(['x'], 'escudo.pdf', { type: 'application/pdf' }));
    expect(screen.getByRole('alert').textContent).toBe('El escudo tiene que ser una imagen JPG o PNG.');
    elegir(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'grande.png', { type: 'image/png' }));
    expect(screen.getByRole('alert').textContent).toMatch(/pesa más de 2 MB/);
    expect(pedidos).toEqual([]);

    elegir(new File(['x'], 'escudo.png', { type: 'image/png' }));
    expect(await screen.findByText('El escudo quedó guardado.')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'PUT /escuela/logo', cuerpo: 'archivo' }]);
    expect(document.querySelector<HTMLImageElement>('.carga-escudo img')?.src).toBe(`${window.location.origin}${escudo}`);
  });
});

describe('cobro y disciplinas (P-20)', () => {
  beforeEach(() => {
    respuestas['GET /formas-pago'] = { formasPago: [{ id: 1, nombre: 'Efectivo', habilitada: true }, { id: 2, nombre: 'Transferencia', habilitada: true }] };
  });

  it('revisa los valores y guarda uno o dos recargos', async () => {
    respuestas['PUT /escuela/cobro'] = ESCUELA;
    await abrir('/configuracion/cobro', 'admin');
    expect((await screen.findByLabelText<HTMLInputElement>('Descuento por hermanos (%)')).value).toBe('12,5');
    await escribir('Día de vencimiento', '32');
    await escribir('Recargo (%)', '0');
    await tocar('Guardar reglas');
    expect(screen.getByText('Escribí un día del mes, de 1 a 31.')).toBeTruthy();
    expect(screen.getByText('Escribí un porcentaje mayor que 0 y hasta 100.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Día de vencimiento')));
    expect(pedidos).toEqual([]);

    await escribir('Día de vencimiento', '12');
    await escribir('Recargo (%)', '10,5');
    await userEvent.click(screen.getByLabelText(/Agregar un segundo recargo/));
    await escribir('Segundo recargo (%)', '5');
    await escribir('Día del segundo recargo', '20');
    await tocar('Guardar reglas');
    expect(await screen.findByText('Las reglas de cobro quedaron guardadas.')).toBeTruthy();
    expect(pedidos[0]?.cuerpo).toEqual({ diaVencimiento: 12, descuentoHermanos: 12.5, recargos: [{ porcentaje: 10.5, dia: null }, { porcentaje: 5, dia: 20 }] });
  });

  it('muestra la regla que no se cumple y conserva lo escrito', async () => {
    respuestas['PUT /escuela/cobro'] = { status: 422, codigo: 'RN-09', detail: 'El recargo tiene que aplicarse después del día de vencimiento.' };
    await abrir('/configuracion/cobro', 'admin');
    await userEvent.click(await screen.findByLabelText('Un día fijo'));
    await escribir('Día del recargo', '5');
    await tocar('Guardar reglas');
    expect((await screen.findByRole('alert')).textContent).toMatch(/después del día de vencimiento. \(RN-09\)/);
    expect(screen.getByLabelText<HTMLInputElement>('Día del recargo').value).toBe('5');
  });

  it('una forma de pago se guarda al tocarla; si falla, vuelve a como estaba', async () => {
    await abrir('/configuracion/cobro', 'admin');
    const casilla = await screen.findByLabelText<HTMLInputElement>('Transferencia');
    await userEvent.click(casilla);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(casilla.checked).toBe(true);

    respuestas['PUT /formas-pago/2'] = { formasPago: [{ id: 1, nombre: 'Efectivo', habilitada: true }, { id: 2, nombre: 'Transferencia', habilitada: false }] };
    await userEvent.click(casilla);
    await waitFor(() => expect(casilla.checked).toBe(false));
    expect(pedidos.at(-1)).toEqual({ ruta: 'PUT /formas-pago/2', cuerpo: { habilitada: false } });
  });

  it('elige las disciplinas', async () => {
    respuestas['GET /disciplinas'] = { disciplinas: [{ id: 1, nombre: 'Fútbol', ofrecida: true }, { id: 2, nombre: 'Hockey', ofrecida: false }] };
    respuestas['PUT /escuela/disciplinas'] = { disciplinas: [] };
    await abrir('/configuracion/disciplinas', 'admin');
    await userEvent.click(await screen.findByLabelText('Hockey'));
    await userEvent.click(screen.getByLabelText('Fútbol'));
    await tocar('Guardar disciplinas');
    expect(await screen.findByText('Las disciplinas quedaron guardadas.')).toBeTruthy();
    expect(pedidos).toEqual([{ ruta: 'PUT /escuela/disciplinas', cuerpo: { disciplinas: [2] } }]);
  });
});

describe('escuelas de la plataforma (P-27 y P-28)', () => {
  const listado = (datos: object[], total = datos.length) => ({ datos, pagina: 0, tamano: 50, total });

  it('crea una escuela con su administrador: el código sale del nombre', async () => {
    respuestas['GET /plataforma/escuelas?pagina=0'] = listado([]);
    respuestas['POST /plataforma/escuelas'] = { escuela: { ...CLUB, nombre: 'Club Atlético Ñandú' }, mailEnviado: true };
    await abrir('/plataforma', 'superadmin');
    expect(await screen.findByText('Todavía no hay escuelas')).toBeTruthy();
    await tocar('Nueva escuela');
    await tocar('Crear escuela');
    expect(screen.getAllByText('Falta completar este dato.')).toHaveLength(3);
    await escribir('Nombre de la escuela', 'Club Atlético Ñandú');
    expect(screen.getByLabelText<HTMLInputElement>('Código').value).toBe('club-atletico-nandu');
    await escribir('Nombre', 'Ana');
    await escribir('Apellido', 'Ejemplo');
    await escribir('Mail', 'ana@club.test');
    respuestas['GET /plataforma/escuelas?pagina=0'] = listado([CLUB]);
    await tocar('Crear escuela');
    expect(await screen.findByText(/Le enviamos un mail a ana@club.test/)).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Club Vecino' })).toBeTruthy();
    expect(pedidos).toEqual([
      {
        ruta: 'POST /plataforma/escuelas',
        cuerpo: { nombre: 'Club Atlético Ñandú', codigo: 'club-atletico-nandu', administrador: { nombre: 'Ana', apellido: 'Ejemplo', mail: 'ana@club.test' } },
      },
    ]);
  });

  it('filtra por estado y cambia de página', async () => {
    respuestas['GET /plataforma/escuelas?pagina=0'] = listado([CLUB], 60);
    respuestas['GET /plataforma/escuelas?pagina=1'] = { ...listado([{ ...CLUB, id: '8', nombre: 'Otro Club' }], 60), pagina: 1 };
    respuestas['GET /plataforma/escuelas?pagina=0&estado=baja'] = listado([]);
    await abrir('/plataforma', 'superadmin');
    await tocar('Siguiente');
    expect(await screen.findByRole('link', { name: 'Otro Club' })).toBeTruthy();
    expect(screen.getByText('Página 2 de 2')).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'baja');
    expect(await screen.findByText('No hay escuelas con ese estado')).toBeTruthy();
  });

  it('da de baja con confirmación, muestra la fecha límite y la reactiva', async () => {
    respuestas['GET /plataforma/escuelas/7'] = CLUB;
    respuestas['POST /plataforma/escuelas/7/baja'] = DE_BAJA;
    respuestas['POST /plataforma/escuelas/7/reactivacion'] = CLUB;
    await abrir('/plataforma/escuelas/7', 'superadmin');
    await tocar('Dar de baja');
    const dialogo = screen.getByRole('dialog', { name: '¿Dar de baja Club Vecino?' });
    expect(pedidos).toEqual([]);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Dar de baja' }));
    expect(await screen.findByText(/Se puede reactivar antes del 24\/06\/2027/)).toBeTruthy();
    await tocar('Reactivar escuela');
    expect(await screen.findByText(/está activa otra vez/)).toBeTruthy();
    expect(pedidos.map((p) => p.ruta)).toEqual(['POST /plataforma/escuelas/7/baja', 'POST /plataforma/escuelas/7/reactivacion']);
  });

  it('pasado el plazo no ofrece reactivarla', async () => {
    respuestas['GET /plataforma/escuelas/7'] = { ...DE_BAJA, puedeReactivarse: false };
    await abrir('/plataforma/escuelas/7', 'superadmin');
    expect(await screen.findByText('El plazo para reactivarla terminó el 24/06/2027. Sus datos personales se borran en la próxima tarea diaria.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reactivar escuela' })).toBeNull();
  });
});
