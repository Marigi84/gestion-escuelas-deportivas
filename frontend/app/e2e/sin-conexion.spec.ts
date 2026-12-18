import { expect, test, type Page } from '@playwright/test';

// Criterios de #39 (pagos sin conexión) con la aplicación compilada, su service worker y la red cortada de verdad.
// El servidor simulado (e2e/servidor-simulado.mjs) corre en el puerto 4174 y se maneja con rutas /__control.
const CONTROL = 'http://localhost:4174/__control';

interface EstadoServidor {
  operaciones: number;
  pedidosDePago: number;
  cierresDeSesion: number;
}

test.beforeEach(async ({ request }) => {
  await request.post(`${CONTROL}/reiniciar`);
});

async function estadoDelServidor(request: import('@playwright/test').APIRequestContext): Promise<EstadoServidor> {
  return (await request.get(`${CONTROL}/estado`)).json();
}

/** Abre la aplicación con conexión y espera a que el service worker la controle (necesita una recarga). */
async function abrirYEsperarServiceWorker(page: Page) {
  await page.goto('/');
  await expect(page.getByText('En línea', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Datos actualizados el \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expect(page.getByText(/^Datos actualizados el/)).toBeVisible();
}

/** Carga un cobro desde "Registrar pago": busca al alumno, pone el importe de la cuota y confirma. */
async function cargarCuota(page: Page, busqueda: string, importe: string) {
  await page.getByRole('link', { name: 'Registrar pago' }).click();
  await page.getByLabel('Buscar alumno').fill(busqueda);
  await page.getByRole('button', { name: new RegExp(busqueda, 'i') }).first().click();
  await page.getByLabel('Importe a cobrar de Cuota diciembre 2026').fill(importe);
  await page.getByLabel('Forma de pago').selectOption({ label: 'Efectivo' });
  await page.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(page.getByText(/guardado en la bandeja/)).toBeVisible();
}

test('(a) con la red cortada la aplicación abre desde el service worker y muestra "Sin conexión" y la fecha de la copia', async ({ page, context }) => {
  await abrirYEsperarServiceWorker(page);
  const fecha = await page.getByText(/^Datos actualizados el/).textContent();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await expect(page.getByText(fecha!)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menú de administración' })).toBeVisible();

  // Se puede navegar sin red, por el menú y entrando directo a una dirección.
  await page.getByRole('link', { name: 'Registrar pago' }).click();
  await expect(page.getByRole('heading', { name: 'Registrar pago' })).toBeVisible();
  await page.goto('/cobros/pendientes');
  await expect(page.getByRole('heading', { name: 'Pagos pendientes de envío' })).toBeVisible();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
});

test('(b) sin conexión un pago queda Pendiente en la bandeja y la deuda mostrada no cambia', async ({ page, context }) => {
  await abrirYEsperarServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();

  await cargarCuota(page, 'Quiroga', '15000');
  await expect(page.getByText('Se enviará cuando vuelva la conexión.')).toBeVisible();

  // Sigue pendiente y no se mandó nada.
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  const pago = page.getByRole('list', { name: 'Pagos por enviar' }).getByRole('listitem');
  await expect(pago).toHaveCount(1);
  await expect(pago).toContainText('Quiroga, Sofía');
  await expect(pago).toContainText('$ 15.000,00');
  await expect(pago).toContainText('Estado: Pendiente');
  await expect(page.getByRole('link', { name: '1 pago pendiente' })).toBeVisible();

  // La deuda de la copia no se descuenta; los pendientes se muestran aparte.
  await page.getByRole('link', { name: 'Registrar pago' }).click();
  await page.getByLabel('Buscar alumno').fill('Quiroga');
  await page.getByRole('button', { name: /Quiroga/ }).click();
  await expect(page.getByRole('row', { name: /Cuota diciembre 2026 \$ 15\.000,00/ })).toBeVisible();
  await expect(page.getByText('Pagos pendientes de envío: $ 15.000,00')).toBeVisible();

  // Sobrevive a cerrar y volver a abrir la aplicación.
  await page.reload();
  await page.goto('/cobros/pendientes');
  await expect(pago).toContainText('Estado: Pendiente');
});

test('(c) al volver la conexión, con el corte a mitad del envío, el servidor queda con UNA sola operación y la bandeja la confirma', async ({ page, context, request }) => {
  await abrirYEsperarServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await cargarCuota(page, 'Paredes', '7500.50');
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  await expect(page.getByText('Estado: Pendiente')).toBeVisible();
  expect((await estadoDelServidor(request)).pedidosDePago).toBe(0);

  // El servidor guardará el pago pero la respuesta se perderá: la aplicación tiene que reintentar con el mismo id.
  await request.post(`${CONTROL}/cortar-proxima-respuesta`);
  await context.setOffline(false);

  const confirmados = page.getByRole('list', { name: 'Últimos confirmados' });
  await expect(confirmados).toContainText('Paredes, Joaquín · $ 7.500,50 · Confirmado', { timeout: 20_000 });
  await expect(page.getByRole('list', { name: 'Pagos por enviar' })).toHaveCount(0);
  await expect(page.getByText('En línea', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '0 pagos pendientes' })).toBeVisible();

  const servidor = await estadoDelServidor(request);
  expect(servidor.operaciones).toBe(1);
  expect(servidor.pedidosDePago).toBe(2); // el original (respuesta perdida) y el reintento con el mismo id
});

test('(d) el pago con una forma de pago deshabilitada queda Rechazado con su motivo y sigue ahí después de recargar', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  // Mientras la aplicación estaba abierta, la escuela dejó de aceptar efectivo (RN-11, S-18).
  await request.post(`${CONTROL}/deshabilitar-forma-pago`, { data: { formaPagoId: 1 } });

  await cargarCuota(page, 'Ferreyra', '15000');
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  const pago = page.getByRole('list', { name: 'Pagos por enviar' }).getByRole('listitem');
  await expect(pago).toContainText('Estado: Rechazado');
  await expect(pago).toContainText('Motivo: La forma de pago no está habilitada en la escuela. (RN-11)');
  await expect(pago.getByRole('button', { name: 'Corregir y reenviar' })).toBeVisible();

  await page.reload();
  await expect(pago).toContainText('Estado: Rechazado');
  await expect(pago).toContainText('(RN-11)');
  expect((await estadoDelServidor(request)).operaciones).toBe(0);

  // Descartar pide confirmación.
  await pago.getByRole('button', { name: 'Descartar' }).click();
  const dialogo = page.getByRole('dialog', { name: '¿Descartar este pago?' });
  await expect(dialogo).toContainText('Es plata que la familia ya entregó');
  await dialogo.getByRole('button', { name: 'No, conservarlo' }).click();
  await expect(pago).toHaveCount(1);
  await pago.getByRole('button', { name: 'Descartar' }).click();
  await page.getByRole('button', { name: 'Sí, descartar' }).click();
  await expect(page.getByText('No hay pagos por enviar.')).toBeVisible();
});

test('(e) con un pago pendiente "Cerrar sesión" no cierra y avisa con un enlace a la bandeja', async ({ page, context, request }) => {
  await abrirYEsperarServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await cargarCuota(page, 'Ruiz', '15000');

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  const aviso = page.getByRole('alert');
  await expect(aviso).toContainText('No se puede cerrar la sesión: hay 1 pago sin enviar.');
  await aviso.getByRole('link', { name: 'Pagos pendientes de envío' }).click();
  await expect(page.getByRole('heading', { name: 'Pagos pendientes de envío' })).toBeVisible();

  await context.setOffline(false);
  // Con conexión el pago se envía y recién entonces se puede cerrar la sesión.
  await expect(page.getByRole('list', { name: 'Últimos confirmados' })).toContainText('Ruiz, Valentina', { timeout: 20_000 });
  expect((await estadoDelServidor(request)).cierresDeSesion).toBe(0);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/ingreso$/);
  expect((await estadoDelServidor(request)).cierresDeSesion).toBe(1);
});
