import { execFileSync } from 'node:child_process';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import type { OperacionBandeja, RegistroCopia } from '../src/sin-conexion/tipos.ts';
import { abrirYEsperarServiceWorker, cargarImporte, elegirEnElMenu, tocarCerrarSesion } from './ayudas-sin-conexion.ts';

// Criterios de #39 contra el backend REAL (datos ficticios V100, escuela 1) a través de e2e/proxy-con-cortes.mjs.
// Requiere el backend y la base levantados: ver playwright.sin-conexion-real.config.ts.
// La base se consulta (y a veces se cambia) por SQL con `docker exec` como gestion_owner.
const CONTROL = 'http://localhost:4176/__control';
const BACKEND = process.env.BACKEND_URL ?? 'http://localhost:3000';
const CONTENEDOR = process.env.CONTENEDOR_BASE ?? 'gestion-e2e-base';

interface EstadoProxy {
  pedidosDePago: number;
  respuestasCortadas: number;
  cierresDeSesion: number;
}

/** Corre una consulta SQL en la base de la prueba y devuelve las filas como texto, columnas separadas por "|". */
function sql(consulta: string): string[] {
  const salida = execFileSync('docker', ['exec', CONTENEDOR, 'psql', '-U', 'gestion_owner', '-d', 'gestion', '-At', '-v', 'ON_ERROR_STOP=1', '-c', consulta], { encoding: 'utf8' });
  return salida.split('\n').filter((linea) => linea !== '' && !/^(UPDATE|INSERT|DELETE) /.test(linea));
}

const estadoDelProxy = async (request: APIRequestContext): Promise<EstadoProxy> => (await request.get(`${CONTROL}/estado`)).json();

/** Lo que el navegador tiene guardado en IndexedDB: la bandeja de salida y la copia de la escuela. */
async function indexedDb(page: Page): Promise<{ bandeja: OperacionBandeja[]; copia: RegistroCopia[] }> {
  return page.evaluate(
    () =>
      new Promise<{ bandeja: never[]; copia: never[] }>((resolver, rechazar) => {
        const abrir = indexedDB.open('sportgestor');
        abrir.onerror = () => rechazar(abrir.error);
        abrir.onsuccess = () => {
          const base = abrir.result;
          const leer = (almacen: string) =>
            new Promise<unknown[]>((ok, no) => {
              const pedido = base.transaction(almacen).objectStore(almacen).getAll();
              pedido.onsuccess = () => ok(pedido.result);
              pedido.onerror = () => no(pedido.error);
            });
          Promise.all([leer('bandeja'), leer('copia')]).then(([bandeja, copia]) => {
            base.close();
            resolver({ bandeja, copia } as { bandeja: never[]; copia: never[] });
          }, rechazar);
        };
      }),
  );
}

test.beforeAll(async ({ request }) => {
  const salud = await request.get(`${BACKEND}/api/v1/salud`).catch(() => null);
  if (!salud?.ok()) throw new Error(`El backend real no responde en ${BACKEND}. Levantá la base y el backend antes (ver playwright.sin-conexion-real.config.ts).`);
  expect(sql("select count(*) from alumno where escuela_id = 1")).toEqual(['6']); // los datos ficticios V100
});

test.beforeEach(async ({ request }) => {
  await request.post(`${CONTROL}/reiniciar`);
  sql('update escuela_forma_pago set habilitada = true where escuela_id = 1');
});
test.afterEach(() => {
  sql('update escuela_forma_pago set habilitada = true where escuela_id = 1');
});

test('(a) la copia real llega al dispositivo con los alumnos activos, los dados de baja que deben y sin datos de salud, y abre sin conexión', async ({ page, context }) => {
  await abrirYEsperarServiceWorker(page, { conIngreso: true });
  const { copia } = await indexedDb(page);
  expect(copia).toHaveLength(1);
  expect(copia[0].escuela).toBe('escuela-demo');
  const datos = copia[0].datos;
  // Lucas (5) está dado de baja pero debe: la copia lo trae para que pueda pagar (RN-32).
  expect(datos.alumnos.map((a) => a.nombre).sort()).toEqual(['Bruno', 'Camila', 'Julia', 'Lucas', 'Mía', 'Tomás']);
  expect(datos.alumnos.filter((a) => !a.activo).map((a) => a.nombre)).toEqual(['Lucas']);
  expect(datos.formasPago).toEqual([{ id: 1, nombre: 'Efectivo' }, { id: 2, nombre: 'Transferencia' }]);
  const texto = JSON.stringify(copia).toLowerCase();
  for (const prohibido of ['alergia', 'penicilina', 'salud', 'dni', 'domicilio']) expect(texto).not.toContain(prohibido);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await elegirEnElMenu(page, 'Registrar pago');
  await page.getByLabel('Buscar alumno').fill('Prueba');
  await page.getByRole('button', { name: /Prueba, Camila/ }).click();
  await expect(page.getByRole('row', { name: /Cuota febrero 2027 \$ 30\.000,00/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Torneo de otoño \$ 10\.000,00/ })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/alergia/i);
});

test('(b) sin conexión un pago queda Pendiente, no llega al servidor y la deuda de la copia no cambia', async ({ page, context, request }) => {
  await abrirYEsperarServiceWorker(page, { conIngreso: true });
  await context.setOffline(true);
  await page.reload();
  await cargarImporte(page, 'Muestra', 'Cuota marzo 2027', '5000', 'Transferencia');

  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  const pago = page.getByRole('list', { name: 'Pagos por enviar' }).getByRole('listitem');
  await expect(pago).toContainText('Estado: Pendiente');
  expect((await estadoDelProxy(request)).pedidosDePago).toBe(0);

  await elegirEnElMenu(page, 'Registrar pago');
  await page.getByLabel('Buscar alumno').fill('Bruno');
  await page.getByRole('button', { name: /Muestra, Bruno/ }).click();
  await expect(page.getByRole('row', { name: /Cuota marzo 2027 \$ 27\.000,00/ })).toBeVisible();
  await expect(page.getByText('Pagos pendientes de envío: $ 5.000,00')).toBeVisible();
});

test('(c) con el corte a mitad del envío, la base queda con UNA sola operación y la auditoría guarda cargadoEn', async ({ page, context, request }) => {
  await abrirYEsperarServiceWorker(page, { conIngreso: true });
  await context.setOffline(true);
  await page.reload();
  await cargarImporte(page, 'Prueba', 'Cuota marzo 2027', '1234.56');
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  await expect(page.getByText('Estado: Pendiente')).toBeVisible();

  const [enBandeja] = (await indexedDb(page)).bandeja;
  const { id: uuid, cargadoEn } = enBandeja;
  expect(sql(`select count(*) from operacion where id = '${uuid}'`)).toEqual(['0']);

  // El próximo POST /pagos llega al backend y se guarda, pero la respuesta se pierde.
  await request.post(`${CONTROL}/cortar-proxima-respuesta-de-pagos`);
  await context.setOffline(false);

  await expect(page.getByRole('list', { name: 'Últimos confirmados' })).toContainText('Prueba, Camila · $ 1.234,56 · Confirmado', { timeout: 30_000 });
  await expect(page.getByRole('list', { name: 'Pagos por enviar' })).toHaveCount(0);

  const proxy = await estadoDelProxy(request);
  expect(proxy.respuestasCortadas).toBe(1);
  expect(proxy.pedidosDePago).toBe(2); // el original (respuesta perdida) y el reintento con el mismo uuid

  // En la base: una sola operación con ese uuid, marcada sin conexión, con su pago y su recibo.
  expect(sql(`select count(*), bool_and(sin_conexion), max(importe), max(fecha_pago), max(estado) from operacion where id = '${uuid}'`)).toEqual([`1|t|1234.56|${hoy()}|confirmada`]);
  expect(sql(`select alumno_id, concepto, importe, estado from pago where operacion_id = '${uuid}'`)).toEqual(['4|cuotas|1234.56|vigente']);
  expect(sql(`select count(*) from recibo r join pago p on p.id = r.pago_id where p.operacion_id = '${uuid}'`)).toEqual(['1']);
  // La auditoría: una sola fila, con la hora en que se cargó en el dispositivo.
  expect(sql(`select count(*) from auditoria where entidad_id = '${uuid}'`)).toEqual(['1']);
  expect(sql(`select detalle->>'cargadoEn', detalle->>'sinConexion', accion from auditoria where entidad_id = '${uuid}'`)).toEqual([`${cargadoEn}|true|registrar_pago`]);

  // El reintento recibió la operación existente (200, repetida: true) y no creó otra.
  const [confirmado] = (await indexedDb(page)).bandeja;
  expect(confirmado).toMatchObject({ id: uuid, estado: 'confirmado', respuesta: { repetida: true, operacion: { id: uuid, sinConexion: true } } });
});

test('(d) un 422 real (forma de pago deshabilitada, RN-11) queda Rechazado con su motivo y código, y se corrige y reenvía', async ({ page, context }) => {
  await abrirYEsperarServiceWorker(page, { conIngreso: true });
  await context.setOffline(true);
  await page.reload();
  await cargarImporte(page, 'Mía', 'Camiseta talle 10', '25000', 'Efectivo');
  const [enBandeja] = (await indexedDb(page)).bandeja;
  const rechazadaId = enBandeja.id;

  // Antes de que vuelva la red, la escuela deja de aceptar efectivo.
  sql('update escuela_forma_pago set habilitada = false where escuela_id = 1 and forma_pago_id = 1');
  await context.setOffline(false);

  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  const pago = page.getByRole('list', { name: 'Pagos por enviar' }).getByRole('listitem');
  await expect(pago).toContainText('Estado: Rechazado', { timeout: 30_000 });
  await expect(pago).toContainText('Motivo: La forma de pago no está habilitada en la escuela. (RN-11)');
  expect(sql(`select count(*) from operacion where id = '${rechazadaId}'`)).toEqual(['0']);

  await page.reload();
  await expect(pago).toContainText('(RN-11)');

  // Se corrige con otra forma de pago: sale como una operación nueva y la rechazada desaparece.
  await pago.getByRole('button', { name: 'Corregir y reenviar' }).click();
  await page.getByLabel('Forma de pago').selectOption({ label: 'Transferencia' });
  await page.getByRole('button', { name: 'Reenviar corregido' }).click();
  await expect(page.getByRole('list', { name: 'Últimos confirmados' })).toContainText('Muestra, Mía · $ 25.000,00 · Confirmado', { timeout: 30_000 });
  expect(sql(`select count(*) from operacion where id = '${rechazadaId}'`)).toEqual(['0']);
  expect(sql("select forma_pago_id, sin_conexion, importe from operacion where importe = 25000 and sin_conexion order by registrada_en desc limit 1")).toEqual(['2|t|25000.00']);
});

test('(e) con un pago pendiente "Cerrar sesión" no cierra; con el pago confirmado por el backend real sí', async ({ page, context, request }) => {
  await abrirYEsperarServiceWorker(page, { conIngreso: true });
  await context.setOffline(true);
  await page.reload();
  await cargarImporte(page, 'Ejemplo', 'Cuota marzo 2027', '777.77');

  await tocarCerrarSesion(page);
  await expect(page.getByRole('alert')).toContainText('No se puede cerrar la sesión: hay 1 pago sin enviar.');
  expect((await estadoDelProxy(request)).cierresDeSesion).toBe(0);

  await context.setOffline(false);
  await expect(page.getByRole('link', { name: '0 pagos pendientes' })).toBeVisible({ timeout: 30_000 });
  expect(sql("select count(*) from operacion where importe = 777.77 and sin_conexion")).toEqual([expect.stringMatching(/^[1-9]\d*$/)]);
  await tocarCerrarSesion(page);
  await expect(page).toHaveURL(/\/ingreso$/);
  expect((await estadoDelProxy(request)).cierresDeSesion).toBe(1);
});

/** La fecha de hoy en Argentina, como la propone la aplicación (AAAA-MM-DD). */
function hoy(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
