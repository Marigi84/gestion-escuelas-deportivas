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
import { ProveedorSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Preinscripciones (P-03, #63, #64), con la API simulada. */
type Preinscripcion = Esquemas['Preinscripcion'];
const RESUMEN = { id: '7', estado: 'pendiente', recibidaEn: '2026-12-31T15:00:00Z', alumno: { nombre: 'Sofía', apellido: 'Inventada', categoria: 2015 }, alumnoId: null, resuelta: null } as const;
const ELENA = { dni: '30123456', nombre: 'Elena', apellido: 'Inventada', parentesco: 'Madre', telefono: '1155550101', mail: null, telefonoEmergencia: null };
const DATOS = {
  alumno: { dni: '55123456', nombre: 'Sofía', apellido: 'Inventada', fechaNacimiento: '2015-08-19', domicilio: 'Calle Falsa 123', escuelaAsiste: null },
  salud: { alergias: 'Penicilina', condicionesMedicas: null },
  tutores: [ELENA],
};
const SOFIA: Preinscripcion = { ...RESUMEN, datos: DATOS };
const SIN_DUPLICADOS: Esquemas['Duplicados'] = { alumno: null, tutores: [], pendientes: [] };
const PLANILLA = { enlace: 'https://docs.google.com/spreadsheets/d/abc', cuenta: 'lectura@proyecto.iam.gserviceaccount.com' };
const listado = (datos: object[], pendientes = datos.length) => ({ datos, pagina: 0, tamano: 50, total: datos.length, pendientes });

let respuestas: Record<string, object>;
let pedidos: { ruta: string; cuerpo: unknown }[];

async function api(pedido: Request): Promise<Response> {
  const url = new URL(pedido.url);
  const ruta = `${pedido.method} ${url.pathname.replace('/api/v1', '')}${url.search}`;
  if (ruta === 'GET /csrf') return Response.json({ token: 't' });
  if (pedido.method !== 'GET') pedidos.push({ ruta, cuerpo: await pedido.clone().json().catch(() => undefined) });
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
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  olvidarTokenCsrf();
  respuestas = {
    'GET /preinscripciones/planilla': PLANILLA,
    'GET /preinscripciones?estado=pendiente&pagina=0': listado([RESUMEN]),
    'GET /preinscripciones/7': SOFIA,
    'GET /preinscripciones/7/duplicados': SIN_DUPLICADOS,
  };
  pedidos = [];
  vi.stubGlobal('fetch', vi.fn(api));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('listado e importación', () => {
  it('muestra las pendientes y, al importar, cuántas entraron y cuáles hay que corregir', async () => {
    respuestas['POST /preinscripciones/importacion'] = { importadas: 1, conProblemas: [{ fila: 4, alumno: 'Bruno Prueba', problemas: ['DNI del alumno: el DNI tiene 7 u 8 números.'] }] };
    await abrir('/preinscripciones');
    expect(await screen.findByRole('link', { name: /Sofía Inventada.*Categoría 2015 · Recibida el 31\/12\/2026 12:00/ })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Pendientes (1)', current: 'page' })).toBeDefined();

    respuestas['GET /preinscripciones?estado=pendiente&pagina=0'] = listado([RESUMEN, { ...RESUMEN, id: '8', alumno: { nombre: 'Nueva', apellido: 'Respuesta', categoria: 2014 } }]);
    await tocar('Importar respuestas nuevas');
    expect(await screen.findByText('Entró 1 preinscripción nueva.')).toBeDefined();
    expect(screen.getByText('Fila 4, Bruno Prueba. DNI del alumno: el DNI tiene 7 u 8 números.')).toBeDefined();
    expect(await screen.findByRole('link', { name: /Nueva Respuesta/ })).toBeDefined();
  });

  it('si no hay nada nuevo o falla, lo dice', async () => {
    respuestas['POST /preinscripciones/importacion'] = { importadas: 0, conProblemas: [] };
    await abrir('/preinscripciones');
    await tocar('Importar respuestas nuevas');
    expect(await screen.findByText('No hay respuestas nuevas para sumar.')).toBeDefined();
    respuestas['POST /preinscripciones/importacion'] = { status: 409, detail: 'No tenemos permiso para ver la planilla.' };
    await tocar('Importar respuestas nuevas');
    expect((await screen.findByRole('alert')).textContent).toContain('No tenemos permiso');
    expect(screen.queryByText('No hay respuestas nuevas para sumar.')).toBeNull();
  });

  it('sin planilla conectada, lleva a conectarla en lugar de importar', async () => {
    respuestas['GET /preinscripciones/planilla'] = { ...PLANILLA, enlace: null };
    respuestas['GET /preinscripciones?estado=pendiente&pagina=0'] = listado([]);
    await abrir('/preinscripciones');
    expect((await screen.findByRole('link', { name: 'Conectar la planilla' })).getAttribute('href')).toBe('/preinscripciones/planilla');
    expect(await screen.findByText('No hay preinscripciones para revisar')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Importar respuestas nuevas' })).toBeNull();
  });

  it('las rechazadas con los datos ya borrados se ven igual', async () => {
    const borrada = { ...RESUMEN, estado: 'rechazada', alumno: null, resuelta: { en: '2026-11-01T15:00:00Z', por: 'Marcos Prueba' } };
    respuestas['GET /preinscripciones?estado=rechazada&pagina=0'] = listado([borrada], 3);
    respuestas['GET /preinscripciones/7'] = { ...borrada, datos: null };
    await abrir('/preinscripciones?estado=rechazada');
    await userEvent.click(await screen.findByRole('link', { name: /Datos borrados/ }));
    expect(await screen.findByText('La resolvió Marcos Prueba el 01/11/2026 12:00.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Rechazadas', current: 'page' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Corregir datos' })).toBeNull();
  });
});

describe('revisión', () => {
  it('muestra los datos y avisa los duplicados (RN-29)', async () => {
    respuestas['GET /preinscripciones/7/duplicados'] = {
      alumno: { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', estado: 'baja', deuda: '15000.00' },
      tutores: [{ dni: '30123456', nombre: 'Rosa', apellido: 'Vecina', enLaEscuela: false }],
      pendientes: [{ id: '9', nombre: 'Sofi', apellido: 'Inventada', recibidaEn: '2026-12-30T15:00:00Z' }],
    };
    await abrir('/preinscripciones/7');
    const panel = await screen.findByRole('region', { name: 'Preinscripción elegida' });
    expect(await within(panel).findByText('55.123.456')).toBeDefined();
    expect(within(panel).getByText('Penicilina')).toBeDefined();
    expect((await within(panel).findByText(/Ya hay un alumno con ese DNI/)).textContent).toMatch(/Tomás Ejemplo, dado de baja\. Al aprobar, vuelve .* deuda anterior de \$\s15\.000,00: vos decidís/);
    expect(within(panel).getByRole('link', { name: 'Ver la ficha' }).getAttribute('href')).toBe('/alumnos/1');
    expect(within(panel).getByRole('link', { name: 'Ver la otra' }).getAttribute('href')).toBe('/preinscripciones/9');
    expect(within(panel).getByText(/ya existe/).textContent).toBe('El tutor con DNI 30.123.456 ya existe: Rosa Vecina. Se va a vincular, con los datos de contacto que ya tenía.');
  });

  it('se corrigen los datos, con los del segundo tutor, y se vuelven a buscar duplicados', async () => {
    const raul = { ...ELENA, dni: '29000111', nombre: 'Raúl', parentesco: 'Padre' };
    respuestas['GET /preinscripciones/7'] = { ...SOFIA, datos: { ...DATOS, tutores: [ELENA, raul] } };
    await abrir('/preinscripciones/7');
    await tocar('Corregir datos');
    const alumno = within(screen.getByRole('group', { name: 'Alumno' }));
    const segundo = within(screen.getByRole('group', { name: 'Tutor 2' }));
    fireEvent.change(alumno.getByLabelText('DNI'), { target: { value: '123' } });
    fireEvent.change(segundo.getByLabelText('DNI'), { target: { value: '30.123.456' } });
    await tocar('Guardar correcciones');
    expect(alumno.getByText('El DNI tiene 7 u 8 números.')).toBeDefined();
    expect(segundo.getByText('Es el mismo DNI que el del primer tutor.')).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(alumno.getByLabelText('DNI')));
    expect(pedidos).toEqual([]);

    fireEvent.change(alumno.getByLabelText('DNI'), { target: { value: '55.000.111' } });
    fireEvent.change(segundo.getByLabelText('DNI'), { target: { value: '29000112' } });
    respuestas['PUT /preinscripciones/7'] = SOFIA;
    respuestas['GET /preinscripciones/7/duplicados'] = { ...SIN_DUPLICADOS, alumno: { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', estado: 'activo', deuda: '0.00' } };
    await tocar('Guardar correcciones');
    expect(await screen.findByText('Los datos quedaron corregidos.')).toBeDefined();
    expect(pedidos).toEqual([{ ruta: 'PUT /preinscripciones/7', cuerpo: { ...DATOS, alumno: { ...DATOS.alumno, dni: '55000111' }, tutores: [ELENA, { ...raul, dni: '29000112' }] } }]);
    expect(await screen.findByText(/que está activo/)).toBeDefined();
  });

  it('en modo soporte solo se consulta, sin los datos de salud', async () => {
    respuestas['GET /preinscripciones/7'] = { ...SOFIA, datos: { ...DATOS, salud: null } };
    await abrir('/preinscripciones/7', 'soporte');
    expect(await screen.findByText('55.123.456')).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Salud' })).toBeNull();
    for (const boton of ['Aprobar', 'Rechazar', 'Corregir datos', 'Importar respuestas nuevas']) expect(screen.queryByRole('button', { name: boton })).toBeNull();
  });
});

describe('aprobación y rechazo (#64)', () => {
  const RESUELTA = { en: '2026-12-31T18:00:00Z', por: 'Marcos Prueba' };
  const APROBADA = { ...SOFIA, estado: 'aprobada', alumnoId: '40', resuelta: RESUELTA, datos: null };

  it('al aprobar se crea el alumno, lleva a su ficha y sale de las pendientes', async () => {
    respuestas['POST /preinscripciones/7/aprobacion'] = APROBADA;
    await abrir('/preinscripciones/7');
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Aprobar' }).disabled).toBe(false));
    respuestas['GET /preinscripciones?estado=pendiente&pagina=0'] = listado([]);
    await tocar('Aprobar');
    expect(await screen.findByText('Sofía ya está en el listado de alumnos. Si tiene hermanos acá, agregalos en su ficha.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Ver la ficha del alumno' }).getAttribute('href')).toBe('/alumnos/40');
    expect(pedidos).toEqual([{ ruta: 'POST /preinscripciones/7/aprobacion', cuerpo: { reactivar: null, tutoresExistentes: [] } }]);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Sofía Inventada' }));
    expect(await screen.findByText('No hay preinscripciones para revisar')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Aprobar' })).toBeNull();
  });

  it('si el alumno estaba dado de baja lo reactiva, y vincula a los tutores que ya existen', async () => {
    respuestas['GET /preinscripciones/7/duplicados'] = {
      alumno: { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', estado: 'baja', deuda: '0.00' },
      tutores: [{ dni: '30123456', nombre: 'Elena', apellido: 'Inventada', enLaEscuela: true }],
      pendientes: [],
    };
    respuestas['POST /preinscripciones/7/aprobacion'] = { ...APROBADA, alumnoId: '1' };
    await abrir('/preinscripciones/7');
    await tocar('Aprobar y reactivar');
    expect(await screen.findByText(/Sofía volvió a la escuela, con su historial/)).toBeDefined();
    expect(pedidos).toEqual([{ ruta: 'POST /preinscripciones/7/aprobacion', cuerpo: { reactivar: '1', tutoresExistentes: ['30123456'] } }]);
  });

  it('si el alumno ya está activo no se puede aprobar', async () => {
    respuestas['GET /preinscripciones/7/duplicados'] = { ...SIN_DUPLICADOS, alumno: { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', estado: 'activo', deuda: '0.00' } };
    await abrir('/preinscripciones/7');
    expect(await screen.findByText(/que está activo. Corregí el DNI si está mal, o rechazala/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Aprobar/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rechazar' })).toBeDefined();
  });

  it('rechazar se confirma antes', async () => {
    respuestas['POST /preinscripciones/7/rechazo'] = { ...SOFIA, estado: 'rechazada', resuelta: RESUELTA };
    await abrir('/preinscripciones/7');
    await tocar('Rechazar');
    expect(pedidos).toEqual([]);
    const dialogo = screen.getByRole('dialog', { name: '¿Rechazar la preinscripción de Sofía Inventada?' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Rechazar' }));
    expect(await screen.findByText('La preinscripción quedó rechazada.')).toBeDefined();
    expect(screen.getByText('La resolvió Marcos Prueba el 31/12/2026 15:00.')).toBeDefined();
    expect(screen.getByText('Sus datos se borran solos a los 30 días del rechazo.')).toBeDefined();
  });

  it('si otra persona la resolvió primero, muestra cómo quedó', async () => {
    respuestas['POST /preinscripciones/7/aprobacion'] = { status: 409, detail: 'La preinscripción ya está rechazada. Actualizá la página.' };
    await abrir('/preinscripciones/7');
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Aprobar' }).disabled).toBe(false));
    respuestas['GET /preinscripciones/7'] = { ...SOFIA, estado: 'rechazada', resuelta: RESUELTA };
    await tocar('Aprobar');
    expect(await screen.findByText('Otra persona la resolvió mientras la revisabas. Así quedó.')).toBeDefined();
    expect(screen.getByText('La resolvió Marcos Prueba el 31/12/2026 15:00.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Aprobar' })).toBeNull();
  });

  it('si los datos cambiaron, dice por qué no se aprobó y vuelve a buscar duplicados', async () => {
    respuestas['POST /preinscripciones/7/aprobacion'] = { status: 409, detail: 'Los datos cambiaron mientras la revisabas. Volvé a mirarlos antes de aprobar.' };
    await abrir('/preinscripciones/7');
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Aprobar' }).disabled).toBe(false));
    respuestas['GET /preinscripciones/7/duplicados'] = { ...SIN_DUPLICADOS, tutores: [{ dni: '30123456', nombre: 'Rosa', apellido: 'Vecina', enLaEscuela: false }] };
    await tocar('Aprobar');
    expect((await screen.findByRole('alert')).textContent).toContain('Los datos cambiaron mientras la revisabas');
    expect(await screen.findByText(/Rosa Vecina/)).toBeDefined();
  });
});

describe('planilla del formulario', () => {
  it('dice con quién compartirla y la conecta', async () => {
    respuestas['GET /preinscripciones/planilla'] = { ...PLANILLA, enlace: null };
    await abrir('/preinscripciones/planilla');
    expect(await screen.findByText(PLANILLA.cuenta)).toBeDefined();
    const campo = screen.getByLabelText('Enlace de la planilla');
    fireEvent.change(campo, { target: { value: 'https://docs.google.com/forms/d/abc' } });
    await tocar('Conectar planilla');
    expect(screen.getByText(/Pegá el enlace de la planilla, que empieza/)).toBeDefined();
    expect(pedidos).toEqual([]);

    fireEvent.change(campo, { target: { value: PLANILLA.enlace } });
    respuestas['PUT /preinscripciones/planilla'] = { status: 422, codigo: 'RN-26', detail: 'A la planilla le falta la columna “DNI del tutor”.' };
    await tocar('Conectar planilla');
    expect((await screen.findByRole('alert')).textContent).toContain('le falta la columna “DNI del tutor”');
    respuestas['PUT /preinscripciones/planilla'] = PLANILLA;
    await tocar('Conectar planilla');
    expect(await screen.findByText(/Quedó conectada/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'su planilla conectada' }).getAttribute('href')).toBe(PLANILLA.enlace);
  });

  it('si la plataforma todavía no tiene la cuenta, lo explica', async () => {
    respuestas['GET /preinscripciones/planilla'] = { enlace: null, cuenta: null };
    await abrir('/preinscripciones/planilla');
    expect(await screen.findByText('Todavía no está disponible')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Conectar planilla' })).toBeNull();
  });
});
